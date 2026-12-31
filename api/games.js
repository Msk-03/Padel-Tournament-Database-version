// /api/games — sign-up lists that turn into tournaments, and the weekly game behind the one link.
//   GET                        → games that are coming up, with how many are in (public)
//   GET ?week=1                → this week's game: sign-up, matches or results (public)
//   GET ?id=x or ?t=x          → one game, by its id or by one of its tournaments (public)
//       &names=1               → adds the players known here
//   GET ?names=1               → only those names
//   POST {action, id, …}
//     join {name, self}        → put a name on the list (public, by link)
//     leave {name}             → take a name off: the device that put it there, or an organiser
//     create, edit {…}         → organiser: format, points, courts, places, name, place, startsAt, closesAt, tz
//                                (courts 0: as many as the players fill; places 0: no limit)
//     draw                     → organiser: close the list now and make the matches, or make them again
//     cancel                   → organiser: call the game off
//     more {names, format, points, courts}, over → organiser: one more tournament tonight, or the night is over
//     week {settings}          → organiser: the weekly settings
//     skip {next}, unskip {next} → organiser: no game this week (or next week), or after all
// A cookie recognises the device, so a name can only be taken off where it was put on, and next time the
// page knows who is there. It holds a random number and nothing else.
import { randomBytes } from 'node:crypto';
import { getSql, json, route, requireAuth, roleOf, accountOf, nameKey, HttpError } from './_lib/db.js';
import { FORMATS, POINTS, isTeam, perCourt, mostNames, seats, autoName, newId, newTournamentId, deviceHash, getGame, getNames, getTours, toursOf, drawFrom, drawGame, drawDue, redraw, undraw, addWeek, weekId, thisWeek, lastNight } from './_lib/games.js';
import { nowMs, nowIso, readSettings, checkSettings, weekAt, weekAfter } from './_lib/week.js';
import '../rating.js';   // titleCaseName

const MAX_COURTS = 8, MAX_LIST = 64, PER_DEVICE = 6, MAX_OPEN = 30, MAX_MORE = 5;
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
  const { s, w } = await thisWeek(sql);
  const rows = await sql`
    SELECT g.id, g.tournament_id, g.name, g.format, g.points, g.courts, g.places, to_char(g.date, 'YYYY-MM-DD') AS date, g.starts_at, g.closes_at, g.tz, g.place, g.status, (g.week IS NOT NULL) AS week,
           (SELECT count(*)::int FROM game_players p WHERE p.game_id = g.id) AS n, coalesce(t.participant_count, 0) AS playing, coalesce(t.rounds_played, 0) AS rounds
      FROM games g LEFT JOIN tournaments t ON t.id = g.tournament_id
     WHERE g.starts_at > ${nowIso()}::timestamptz - interval '6 hours'
       AND (g.status = 'open' OR (g.status = 'drawn' AND NOT t.is_finished))
     ORDER BY g.starts_at LIMIT 20`;
  const games = rows.map(g => ({ ...g, starts_at: new Date(g.starts_at).toISOString(), closes_at: new Date(g.closes_at).toISOString() }));
  return { games, week: w ? { on: true, next: weekAfter(s, w).opens.toISOString(), tz: s.tz } : { on: false } };
}

async function allNames(sql) {
  const rows = await sql`SELECT p.display_name AS name, max(t.date) AS last FROM players p JOIN tournament_entries e ON e.player_id = p.id
                           JOIN tournaments t ON t.id = e.tournament_id GROUP BY p.id, p.display_name ORDER BY last DESC NULLS LAST, p.display_name LIMIT 500`;
  const seen = new Set();
  return rows.flatMap(r => { const two = r.name.split(/\s*&\s*/); return two.length > 2 ? [] : two; }).filter(n => n && !seen.has(nameKey(n)) && seen.add(nameKey(n)));
}

// Everything the page of one game shows. phase: signup | drawing | matches | results | cancelled | deleted, and
// for the weekly game idle (nothing played this week) and off (no weekly game).
async function show(sql, request, { id, week }, device, withNames) {
  const mark = device && deviceHash(device), can = roleOf(request) !== null;
  const wk = week ? await thisWeek(sql) : null;
  if (wk) { await drawDue(sql); id = wk.id; }
  const [me] = mark ? await sql`SELECT name FROM devices WHERE device = ${mark}` : [];
  const out = { now: nowIso(), can, me: me ? me.name : (accountOf(request) || {}).name || null, phase: wk && !wk.w ? 'off' : 'idle', final: true, late: false, game: null, players: [], tours: [], week: null };
  if (id) {
    const g = await getGame(sql, id), names = await getNames(sql, id), tours = await getTours(sql, toursOf(g));
    const { past, ...game } = g, over = nowMs() >= new Date(g.ends_at).getTime();
    out.phase = g.status === 'cancelled' ? 'cancelled'
      : g.status === 'open' ? (past && names.length >= perCourt(g.format) ? 'drawing' : g.week && over ? 'idle' : 'signup')
        : !tours.length ? 'deleted' : tours.some(t => !t.finished) ? 'matches' : 'results';
    out.final = Boolean(g.over_at) || over;
    out.late = out.phase === 'matches' && over;
    out.game = { ...game, seats: seats(g), closed: g.status !== 'open' || out.phase === 'drawing', deleted: out.phase === 'deleted', started: tours.some(t => t.started) || g.more.length > 0 };
    out.players = names.map(p => ({ name: p.name, mine: Boolean(mark && p.device === mark) }));
    out.tours = tours;
  }
  if (wk) {
    out.week = { on: wk.s.on };
    if (wk.w) {
      // The next sign-up, past the weeks that are skipped.
      let next = weekAfter(wk.s, wk.w);
      const nextSkipped = Boolean((await sql`SELECT 1 AS x FROM games WHERE week = ${next.play} AND status = 'cancelled'`).length), skipped = [];
      for (let i = 0; i < 8 && (await sql`SELECT 1 AS x FROM games WHERE week = ${next.play} AND status = 'cancelled'`).length; i++) { skipped.push(next.play); next = weekAfter(wk.s, next); }
      const { openDay, openTime, playDay, closeTime, endTime, tz } = wk.s;
      Object.assign(out.week, { play: wk.w.play, starts: wk.w.starts.toISOString(), next: next.opens.toISOString(), skipped, nextSkipped, openDay, openTime, playDay, closeTime, endTime, tz });
    }
    if (can) out.week.settings = wk.s;
    // Nothing of this week to show: the last results.
    if (['idle', 'cancelled', 'deleted', 'off'].includes(out.phase)) { out.tours = await lastNight(sql); out.last = true; }
  }
  if (withNames) out.names = await allNames(sql);
  return out;
}

// What an organiser fills in. old: the game being changed.
function readGame(b, old) {
  const pick = (k, name = k) => (b[k] === undefined && old ? old[name] : b[k]);
  const format = pick('format'), points = Number(pick('points')), courts = Number(pick('courts') ?? 0), places = Number(pick('places') ?? 0);
  if (!FORMATS.includes(format)) throw new HttpError(400, 'Choose a format.');
  if (!POINTS.includes(points)) throw new HttpError(400, 'Choose the points in each match.');
  if (!Number.isInteger(courts) || courts < 0 || courts > MAX_COURTS) throw new HttpError(400, 'Choose 1 to 8 courts, or automatic.');
  const per = perCourt(format), most = mostNames(format, courts);
  if (!Number.isInteger(places) || (places && (places < per || places > most))) throw new HttpError(400, `Choose ${per} to ${most} places, or no limit.`);
  let tz = String(pick('tz') || '');
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'Asia/Riyadh'; }
  const starts = new Date(pick('startsAt', 'starts_at')), closes = new Date(pick('closesAt', 'closes_at')), now = nowMs();
  if (Number.isNaN(starts.getTime()) || starts.getTime() > now + 370 * 864e5) throw new HttpError(400, 'Choose a date within the next year.');
  if (starts.getTime() < now && !(old && starts.toISOString() === old.starts_at)) throw new HttpError(400, 'Choose a start in the future.');
  if (Number.isNaN(closes.getTime()) || closes > starts) throw new HttpError(400, 'The list has to close before the game starts.');
  if (closes.getTime() < now && !(old && closes.toISOString() === old.closes_at)) throw new HttpError(400, 'Choose a closing time in the future.');
  // The calendar day at the club, whatever the time zone of the server.
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(starts);
  const name = clean(pick('name'), 80);
  if (!name) throw new HttpError(400, 'Give the game a name.');
  // The night ends as long after the start as before.
  const ends = new Date(starts.getTime() + (old ? new Date(old.ends_at) - new Date(old.starts_at) : 3.5 * 36e5)).toISOString();
  return { format, points, courts, places, tz, ends, starts: starts.toISOString(), closes: closes.toISOString(), date, name, place: clean(pick('place') ?? '', 80) };
}

async function create(sql, request, b) {
  const g = readGame(b), id = newId(), by = accountOf(request);
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM games WHERE status = 'open' AND starts_at > ${nowIso()}::timestamptz`;
  if (n >= MAX_OPEN) throw new HttpError(409, 'There are too many open games. Cancel one first.');
  await sql`INSERT INTO games (id, tournament_id, name, format, points, courts, places, date, starts_at, closes_at, ends_at, tz, place, created_by)
            VALUES (${id}, ${newTournamentId()}, ${g.name}, ${g.format}, ${g.points}, ${g.courts}, ${g.places}, ${g.date}, ${g.starts}, ${g.closes}, ${g.ends}, ${g.tz}, ${g.place}, ${by ? by.name : null})`;
  return id;
}

async function edit(sql, g, b) {
  const n = readGame(b, g), names = await getNames(sql, g.id);
  if (isTeam(n.format) !== isTeam(g.format) && names.length) throw new HttpError(409, 'People have signed up already, so it can’t change between single players and pairs. Make a new game for that.');
  await sql`UPDATE games SET name = ${n.name}, format = ${n.format}, points = ${n.points}, courts = ${n.courts}, places = ${n.places}, date = ${n.date},
                   starts_at = ${n.starts}, closes_at = ${n.closes}, ends_at = ${n.ends}, tz = ${n.tz}, place = ${n.place} WHERE id = ${g.id}`;
}

// Known players keep the spelling they already have.
async function spelled(sql, people) {
  const known = await sql`SELECT name_key, display_name FROM players WHERE kind = 'player' AND name_key IN (SELECT jsonb_array_elements_text(${JSON.stringify(people.map(nameKey))}::jsonb))`;
  return people.map(p => (known.find(k => k.name_key === nameKey(p)) || { display_name: p }).display_name);
}
async function join(sql, g, b, mark, organiser) {
  const people = await spelled(sql, readName(g, b.name));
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

// One more tournament for the same night, with whoever stays.
async function more(sql, g, b) {
  const tours = await getTours(sql, toursOf(g));
  if (!tours.length || tours.some(t => !t.finished)) throw new HttpError(409, 'Finish the tournament that is on first.');
  if (g.more.length >= MAX_MORE) throw new HttpError(409, 'That is enough for one night.');
  const format = b.format ?? g.format, points = Number(b.points ?? g.points), courts = Number(b.courts ?? g.courts);
  if (!FORMATS.includes(format) || !POINTS.includes(points) || !Number.isInteger(courts) || courts < 0 || courts > MAX_COURTS) throw new HttpError(400, 'Check the format, the points and the courts.');
  const names = [];
  for (const raw of Array.isArray(b.names) ? b.names.slice(0, 64) : []) names.push((await spelled(sql, readName({ format }, raw))).join(' & '));
  const people = names.flatMap(n => inside({ name: n }));
  if (new Set(people).size !== people.length) throw new HttpError(400, 'Someone is on the list twice.');
  if (names.length > mostNames(format, courts)) throw new HttpError(400, `This format takes at most ${mostNames(format, courts)}${isTeam(format) ? ' pairs' : ''}.`);
  const id = newTournamentId();
  // Two organisers may press at the same moment: only one of them gets the next place in the night.
  const [mine] = await sql`UPDATE games SET more = more || ${JSON.stringify([id])}::jsonb, over_at = NULL WHERE id = ${g.id} AND jsonb_array_length(more) = ${g.more.length} RETURNING id`;
  if (!mine) throw new HttpError(409, 'Another organiser has just started the next game.');
  try { await drawFrom(sql, { id, format, points, courts, name: g.name === autoName(g.format, g.date) ? autoName(format, g.date) : g.name, date: g.date }, names); }
  catch (err) { await sql`UPDATE games SET more = more - ${id}::text WHERE id = ${g.id}`; throw err; }
}

// A tournament that was made by hand for the evening is never changed or deleted from here.
async function fromList(sql, g) {
  if ((await getNames(sql, g.id)).length < perCourt(g.format)) throw new HttpError(409, 'This tournament was not made from the list. Change it on its own page.');
}

// The weekly settings. This week's list follows them for as long as it is open.
async function setWeek(sql, b) {
  const old = await readSettings(sql), s = checkSettings(b, old, { FORMATS, POINTS, perCourt, mostNames });
  await sql`INSERT INTO app_settings (key, value, updated_at) VALUES ('week', ${JSON.stringify(s)}::jsonb, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  const id = old.on ? await weekId(sql, weekAt(old).play) : null;
  if (id && !s.on) await sql`UPDATE games SET status = 'cancelled' WHERE id = ${id} AND status = 'open'`;
  if (!id || !s.on) return;
  const g = await getGame(sql, id), w = weekAt(s), names = await getNames(sql, id);
  if (g.status !== 'open' || (w.play !== g.week && await weekId(sql, w.play))) return;
  const format = names.length && isTeam(s.format) !== isTeam(g.format) ? g.format : s.format;
  await sql`UPDATE games SET week = ${w.play}, date = ${w.play}, name = ${autoName(format, w.play)}, format = ${format}, points = ${s.points}, courts = ${s.courts}, places = ${s.places}, place = ${s.place},
                   starts_at = ${w.starts.toISOString()}, closes_at = ${w.closes.toISOString()}, ends_at = ${w.ends.toISOString()}, tz = ${s.tz} WHERE id = ${id}`;
}
// No game this week, or next week; or after all.
async function skip(sql, b, off) {
  const { s, w } = await thisWeek(sql);
  if (!w) throw new HttpError(409, 'There is no weekly game.');
  const which = b.next ? weekAfter(s, w) : w;
  let id = await weekId(sql, which.play);
  if (!id && off) { await addWeek(sql, s, which, 'cancelled'); return; }
  if (!id) return;
  const g = await getGame(sql, id);
  if (!off) {
    if (g.status !== 'cancelled') return;
    // A coming week starts again when its sign-up opens.
    if (b.next) await sql`DELETE FROM games WHERE id = ${id}`; else await sql`UPDATE games SET status = 'open' WHERE id = ${id}`;
    return;
  }
  if (g.status === 'cancelled') return;
  if (g.status === 'drawn') { if ((await getTours(sql, toursOf(g))).some(t => t.started)) throw new HttpError(409, 'This week’s game has started.'); await fromList(sql, g); await undraw(sql, g, 'cancelled'); }
  else await sql`UPDATE games SET status = 'cancelled' WHERE id = ${id}`;
}

// Returns what to show afterwards: { id } or { week }.
async function change(sql, request, b, device) {
  const organiser = roleOf(request) !== null, act = b.action, mark = deviceHash(device), at = b.week ? { week: true } : { id: String(b.id || '') };
  if (!['join', 'leave'].includes(act)) requireAuth(request);
  if (act === 'create') return { id: await create(sql, request, b) };
  if (act === 'week') { await setWeek(sql, b.settings || {}); return { week: true }; }
  if (act === 'skip' || act === 'unskip') { await skip(sql, b, act === 'skip'); return { week: true }; }
  const id = b.week ? (await thisWeek(sql)).id : at.id;
  if (!id) throw new HttpError(404, 'The sign-up is not open.');
  const g = await getGame(sql, id);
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
    return at;
  }

  // Drawn. After the last score: one more, or the night is over.
  if (act === 'more') { await more(sql, g, b); return at; }
  if (act === 'over') { await sql`UPDATE games SET over_at = ${nowIso()} WHERE id = ${id}`; return at; }
  // Until the first score, who plays can still change. Players can only drop out.
  if (!organiser && act === 'join') throw new HttpError(409, 'The list is closed and the matches are made. Ask the organiser.');
  const tours = await getTours(sql, toursOf(g));
  if (!tours.length) throw new HttpError(409, 'The tournament of this game was deleted.');
  if (tours[0].started || g.more.length) throw new HttpError(409, organiser ? 'The tournament has started. Change it on its own page.' : 'The tournament has started. Tell the organiser.');
  await fromList(sql, g);
  if (act === 'cancel') { await undraw(sql, g, 'cancelled'); return at; }
  const playing = async x => (await getNames(sql, id)).slice(0, seats(x)).map(p => p.name_key).join('|');
  const facts = x => [x.name, x.format, x.points, x.courts, x.date].join('|');
  const before = await playing(g);
  if (act === 'join') await join(sql, g, b, mark, organiser);
  else if (act === 'leave') await leave(sql, g, b, mark, organiser);
  else if (act === 'edit') await edit(sql, g, b);
  else if (act !== 'draw') throw new HttpError(400, 'Unknown action.');
  const now = await getGame(sql, id);
  // Too few are left: the list opens again until there are enough.
  if ((await getNames(sql, id)).length < perCourt(now.format)) await undraw(sql, now, 'open');
  else if (act === 'draw' || facts(now) !== facts(g) || await playing(now) !== before) await redraw(sql, id);
  return at;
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
      const q = url.searchParams, names = q.get('names') === '1';
      if (q.get('week') === '1') return reply(await show(sql, request, { week: true }, device, names));
      let id = q.get('id');
      if (q.get('t')) {
        const [g] = await sql`SELECT id FROM games WHERE status = 'drawn' AND (tournament_id = ${q.get('t')} OR more @> ${JSON.stringify([q.get('t')])}::jsonb)`;
        if (!g) return json({ game: null });
        id = g.id;
      }
      if (id) return reply(await show(sql, request, { id }, device, names));
      return names ? json({ names: await allNames(sql) }) : json(await coming(sql));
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
