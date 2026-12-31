// /api/games — sign-up lists that turn into tournaments.
//   GET                        → games that are coming up, with how many are in (public)
//   GET ?id=x [&names=1]       → one game with its list; names=1 adds the players known here (public, by link)
//   POST {action, id, …}
//     join {name, self}        → put a name on the list (public, by link)
//     leave {name}             → take a name off: the device that put it there, or an organiser
//     create, edit {…}         → organiser: format, points, courts, places, name, place, startsAt, closesAt, tz
//     draw                     → organiser: close the list now and draw the matches
//     cancel                   → organiser: call the game off
// A cookie recognises the device, so a name can only be taken off where it was put on, and next time the
// page knows who is there. It holds a random number and nothing else.
import { randomBytes } from 'node:crypto';
import { getSql, json, route, requireAuth, roleOf, accountOf, nameKey, HttpError } from './_lib/db.js';
import { FORMATS, isTeam, perCourt, mostNames, newId, deviceHash, getGame, getNames, getTournament, drawGame, drawDue, redraw } from './_lib/games.js';
import '../rating.js';   // titleCaseName

const POINTS = [8, 16, 20, 24, 32], MAX_COURTS = 8, MAX_LIST = 64, PER_DEVICE = 6, MAX_OPEN = 30;
const COOKIE = /(?:^|;\s*)padel_device=([A-Za-z0-9_-]{22,64})(?:;|$)/;

const clean = (v, max) => globalThis.cleanText(String(v ?? '')).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const person = v => globalThis.titleCaseName(clean(v, 60).replace(/^[#\d]+[.):\-\s]+\s*/, ''));

// One name, or in the pair formats two: "Ali & Omar".
function readName(g, raw) {
  const people = String(raw ?? '').split('&').map(person);
  if (people.length !== (isTeam(g.format) ? 2 : 1)) throw new HttpError(400, isTeam(g.format) ? 'Choose both partners.' : 'One name at a time.');
  if (people.some(n => n.length < 2 || n.length > 40)) throw new HttpError(400, 'A name has 2 to 40 letters.');
  if (people.length === 2 && nameKey(people[0]) === nameKey(people[1])) throw new HttpError(400, 'Partners need two different names.');
  return people;
}
const inside = row => row.name.split(/\s*&\s*/).map(nameKey);

async function coming(sql) {
  const rows = await sql`
    SELECT g.id, g.tournament_id, g.name, g.format, g.points, g.courts, g.places, to_char(g.date, 'YYYY-MM-DD') AS date, g.starts_at, g.closes_at, g.tz, g.place, g.status,
           (SELECT count(*)::int FROM game_players p WHERE p.game_id = g.id) AS n
      FROM games g LEFT JOIN tournaments t ON t.id = g.tournament_id
     WHERE g.starts_at > now() - interval '6 hours'
       AND (g.status = 'open' OR (g.status = 'drawn' AND NOT t.is_finished AND t.rounds_played = 0))
     ORDER BY g.starts_at LIMIT 20`;
  return rows.map(g => ({ ...g, starts_at: new Date(g.starts_at).toISOString(), closes_at: new Date(g.closes_at).toISOString() }));
}

// Everything the page of one game shows.
async function show(sql, request, id, device, withNames) {
  const g = await getGame(sql, id), names = await getNames(sql, id), mark = device && deviceHash(device);
  const t = g.status === 'drawn' ? await getTournament(sql, g.tournament_id) : null;
  const [me] = mark ? await sql`SELECT name FROM devices WHERE device = ${mark}` : [];
  const { past, ...game } = g;
  const out = {
    game: { ...game, closed: g.status !== 'open' || (past && names.length >= perCourt(g.format)), deleted: g.status === 'drawn' && !t, started: Boolean(t && t.started) },
    players: names.map(p => ({ name: p.name, mine: Boolean(mark && p.device === mark) })),
    me: me ? me.name : (accountOf(request) || {}).name || null, can: roleOf(request) !== null
  };
  if (withNames) {
    const rows = await sql`SELECT p.display_name AS name, max(t.date) AS last FROM players p JOIN tournament_entries e ON e.player_id = p.id
                             JOIN tournaments t ON t.id = e.tournament_id GROUP BY p.id, p.display_name ORDER BY last DESC NULLS LAST, p.display_name LIMIT 500`;
    const seen = new Set();
    out.names = rows.flatMap(r => { const two = r.name.split(/\s*&\s*/); return two.length > 2 ? [] : two; })
      .filter(n => n && !seen.has(nameKey(n)) && seen.add(nameKey(n)));
  }
  return out;
}

// What an organiser fills in. old: the game being changed.
function readGame(b, old) {
  const pick = (k, name = k) => (b[k] === undefined && old ? old[name] : b[k]);
  const format = pick('format'), points = Number(pick('points')), courts = Number(pick('courts')), places = Number(pick('places'));
  if (!FORMATS.includes(format)) throw new HttpError(400, 'Choose a format.');
  if (!POINTS.includes(points)) throw new HttpError(400, 'Choose the points in each match.');
  if (!Number.isInteger(courts) || courts < 1 || courts > MAX_COURTS) throw new HttpError(400, 'Choose 1 to 8 courts.');
  const per = perCourt(format), most = format === 'hybrid' ? Math.min(32, courts * 4 + 3) : mostNames(format);
  if (!Number.isInteger(places) || places < per || places > most) throw new HttpError(400, `Choose ${per} to ${most} places.`);
  let tz = String(pick('tz') || '');
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'Asia/Riyadh'; }
  const starts = new Date(pick('startsAt', 'starts_at')), closes = new Date(pick('closesAt', 'closes_at')), now = Date.now();
  if (Number.isNaN(starts.getTime()) || starts.getTime() > now + 370 * 864e5) throw new HttpError(400, 'Choose a date within the next year.');
  if (starts.getTime() < now && !(old && starts.toISOString() === old.starts_at)) throw new HttpError(400, 'Choose a start in the future.');
  if (Number.isNaN(closes.getTime()) || closes > starts) throw new HttpError(400, 'The list has to close before the game starts.');
  if (closes.getTime() < now && !(old && closes.toISOString() === old.closes_at)) throw new HttpError(400, 'Choose a closing time in the future.');
  // The calendar day at the club, whatever the time zone of the server.
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(starts);
  const name = clean(pick('name'), 80);
  if (!name) throw new HttpError(400, 'Give the game a name.');
  return { format, points, courts, places, tz, starts: starts.toISOString(), closes: closes.toISOString(), date, name, place: clean(pick('place') ?? '', 80) };
}

async function create(sql, request, b) {
  const g = readGame(b), id = newId(), by = accountOf(request);
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM games WHERE status = 'open' AND starts_at > now()`;
  if (n >= MAX_OPEN) throw new HttpError(409, 'There are too many open games. Cancel one first.');
  await sql`INSERT INTO games (id, tournament_id, name, format, points, courts, places, date, starts_at, closes_at, tz, place, created_by)
            VALUES (${id}, ${'tourney_' + Date.now()}, ${g.name}, ${g.format}, ${g.points}, ${g.courts}, ${g.places}, ${g.date}, ${g.starts}, ${g.closes}, ${g.tz}, ${g.place}, ${by ? by.name : null})`;
  return id;
}

async function edit(sql, g, b) {
  const n = readGame(b, g), names = await getNames(sql, g.id);
  if (isTeam(n.format) !== isTeam(g.format) && names.length) throw new HttpError(409, 'People have signed up already, so it can’t change between single players and pairs. Make a new game for that.');
  await sql`UPDATE games SET name = ${n.name}, format = ${n.format}, points = ${n.points}, courts = ${n.courts}, places = ${n.places}, date = ${n.date},
                   starts_at = ${n.starts}, closes_at = ${n.closes}, tz = ${n.tz}, place = ${n.place} WHERE id = ${g.id}`;
}

async function join(sql, g, b, mark, organiser) {
  let people = readName(g, b.name);
  // Known players keep the spelling they already have.
  const known = await sql`SELECT name_key, display_name FROM players WHERE kind = 'player' AND name_key IN (SELECT jsonb_array_elements_text(${JSON.stringify(people.map(nameKey))}::jsonb))`;
  people = people.map(p => (known.find(k => k.name_key === nameKey(p)) || { display_name: p }).display_name);
  const names = await getNames(sql, g.id), taken = people.find(p => names.some(r => inside(r).includes(nameKey(p))));
  if (taken) throw new HttpError(409, `${taken} is on the list already.`);
  if (names.length >= MAX_LIST) throw new HttpError(409, 'The waiting list is full too.');
  if (!organiser && names.filter(r => r.device === mark).length >= PER_DEVICE) throw new HttpError(429, `One phone can sign up ${PER_DEVICE} names. Ask the organiser for more.`);
  const name = people.join(' & ');
  const [row] = await sql`
    INSERT INTO game_players (game_id, name_key, name, device)
    SELECT id, ${nameKey(name)}, ${name}, ${mark} FROM games
     WHERE id = ${g.id} AND status = ${g.status} AND (drawing IS NULL OR drawing < now() - interval '30 seconds')
    ON CONFLICT DO NOTHING RETURNING name`;
  if (!row) throw new HttpError(409, 'The list has just changed. Look again.');
  if (b.self) await sql`INSERT INTO devices (device, name) VALUES (${mark}, ${people[0]}) ON CONFLICT (device) DO UPDATE SET name = EXCLUDED.name, used_at = now()`;
}

async function leave(sql, g, b, mark, organiser) {
  const k = nameKey(b.name ?? ''), row = (await getNames(sql, g.id)).find(r => r.name_key === k);
  if (!row) return;
  if (!organiser && row.device !== mark) throw new HttpError(403, `${row.name.replace(' & ', ' and ')} was signed up on another phone. Ask the organiser.`);
  await sql`DELETE FROM game_players WHERE game_id = ${g.id} AND name_key = ${k}`;
}

async function change(sql, request, b, device) {
  const organiser = roleOf(request) !== null, act = b.action, mark = deviceHash(device);
  if (!['join', 'leave'].includes(act)) requireAuth(request);
  if (act === 'create') return create(sql, request, b);
  const id = String(b.id || ''), g = await getGame(sql, id);
  if (g.status === 'cancelled') throw new HttpError(409, 'This game is cancelled.');

  if (g.status === 'open' && g.past) { await drawDue(sql); Object.assign(g, await getGame(sql, id)); }
  if (g.status === 'open') {
    if (act === 'join') await join(sql, g, b, mark, organiser);
    else if (act === 'leave') await leave(sql, g, b, mark, organiser);
    else if (act === 'edit') await edit(sql, g, b);
    else if (act === 'draw') await drawGame(sql, id);
    else if (act === 'cancel') await sql`UPDATE games SET status = 'cancelled' WHERE id = ${id} AND status = 'open'`;
    else throw new HttpError(400, 'Unknown action.');
    // The list was already past its closing time and has just reached the number needed.
    if (act !== 'cancel') await drawDue(sql);
    return id;
  }

  // Drawn: only organisers can still change something, and only until the first score.
  if (!organiser) throw new HttpError(409, 'The list is closed and the matches are made. Tell the organiser.');
  const t = await getTournament(sql, g.tournament_id);
  if (!t) throw new HttpError(409, 'The tournament of this game was deleted.');
  if (t.started) throw new HttpError(409, 'The tournament has started. Change it on its own page.');
  if (act === 'cancel') {
    await sql.transaction([
      sql`UPDATE games SET status = 'cancelled' WHERE id = ${id}`,
      sql`DELETE FROM tournaments WHERE id = ${g.tournament_id}`,
      sql`INSERT INTO deleted_tournaments (id) VALUES (${g.tournament_id}) ON CONFLICT (id) DO UPDATE SET deleted_at = now()`
    ]);
    return id;
  }
  const playing = async x => (await getNames(sql, id)).slice(0, x.places).map(p => p.name_key).join('|');
  const facts = x => [x.name, x.format, x.points, x.courts, x.date].join('|');
  const before = await playing(g), old = await getNames(sql, id);
  if (act === 'leave' && old.length - 1 < perCourt(g.format)) throw new HttpError(409, `At least ${isTeam(g.format) ? '2 pairs' : '4 players'} are needed. Add someone first, or cancel the game.`);
  if (act === 'join') await join(sql, g, b, mark, organiser);
  else if (act === 'leave') await leave(sql, g, b, mark, organiser);
  else if (act === 'edit') await edit(sql, g, b);
  else if (act !== 'draw') throw new HttpError(400, 'Unknown action.');
  const now = await getGame(sql, id);
  if (act === 'draw' || facts(now) !== facts(g) || await playing(now) !== before) await redraw(sql, id);
  return id;
}

export default {
  fetch: route(async request => {
    const url = new URL(request.url), sql = await getSql();
    const known = (COOKIE.exec(request.headers.get('cookie') || '') || [])[1], device = known || randomBytes(18).toString('base64url');
    const reply = data => {
      const res = json(data);
      if (!known) res.headers.append('set-cookie', `padel_device=${device}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`);
      return res;
    };
    if (request.method === 'GET') {
      await drawDue(sql);
      const id = url.searchParams.get('id');
      if (!id) return json({ games: await coming(sql) });
      return reply(await show(sql, request, id, device, url.searchParams.get('names') === '1'));
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    // Only this site's own pages send JSON here.
    if (!/^application\/json/i.test(request.headers.get('content-type') || '')) throw new HttpError(415, 'Send JSON.');
    let b;
    try { b = JSON.parse((await request.text()).slice(0, 5000)); } catch { throw new HttpError(400, 'Body must be JSON.'); }
    if (!b || typeof b !== 'object') throw new HttpError(400, 'Body must be JSON.');
    return reply(await show(sql, request, await change(sql, request, b, device), device, false));
  })
};
