// Games people sign up for with a link: the list, the waiting list, drawing the tournament from it, and
// the weekly game that starts again by itself.
import { createHash, randomInt } from 'node:crypto';
import { HttpError } from './db.js';
import { current, saveRecord } from './records.js';
import { drawTournament } from './engine.js';
import { nowMs, nowIso, readSettings, weekAt } from './week.js';

export const TEAMS = ['team-mexicano', 'team-americano', 'beat-the-box'];
export const FORMATS = ['americano', 'mexicano', 'super-mexicano', 'hybrid', ...TEAMS];
export const POINTS = [8, 16, 20, 24, 32];
const SHORT = { americano: 'Americano', mexicano: 'Mexicano', 'super-mexicano': 'Super Mexicano', hybrid: 'Hybrid', 'team-mexicano': 'Team Mexicano', 'team-americano': 'Team Americano', 'beat-the-box': 'Beat the Box' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const isTeam = format => TEAMS.includes(format);
export const perCourt = format => (isTeam(format) ? 2 : 4);          // names that fill one court
// courts 0: automatic. Hybrid takes three more than the courts hold.
export const mostNames = (format, courts = 0) => (format === 'hybrid' ? Math.min(32, (courts || 8) * 4 + 3) : isTeam(format) ? 16 : 32);
// How many names of the list play; the others wait.
export const seats = g => g.places || mostNames(g.format, g.courts);
export const autoName = (format, date) => { const [, m, d] = date.split('-').map(Number); return `${SHORT[format]}, ${d} ${MONTHS[m - 1]}`; };

// Hard to guess, easy to read: no letters and digits that look alike.
export const newId = () => Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('');
let lastStamp = 0;
export const newTournamentId = () => 'tourney_' + (lastStamp = Math.max(Date.now(), lastStamp + 1));
export const deviceHash = token => createHash('sha256').update('padel ' + token).digest('hex').slice(0, 32);

const HOURS = 36e5, NIGHT = 3.5 * HOURS;      // without an end of its own, a night lasts until 3.5 hours after the start
const iso = v => new Date(v).toISOString();
function fields(g) {
  const more = typeof g.more === 'string' ? JSON.parse(g.more) : g.more || [];
  return { ...g, more, starts_at: iso(g.starts_at), closes_at: iso(g.closes_at), ends_at: iso(g.ends_at || new Date(g.starts_at).getTime() + NIGHT), over_at: g.over_at ? iso(g.over_at) : null,
    past: new Date(g.closes_at).getTime() <= nowMs() };
}
export async function getGame(sql, id) {
  const [g] = await sql`SELECT id, tournament_id, name, format, points, courts, places, to_char(date, 'YYYY-MM-DD') AS date, starts_at, closes_at, ends_at, tz, place, status,
                               to_char(week, 'YYYY-MM-DD') AS week, more, over_at
                          FROM games WHERE id = ${id}`;
  if (!g) throw new HttpError(404, 'This game isn’t here. Ask the organiser for a new link.');
  return fields(g);
}
export const getNames = (sql, id) => sql`SELECT name, name_key, device FROM game_players WHERE game_id = ${id} ORDER BY seat`;

// The tournaments with these ids that still exist, in the same order.
export async function getTours(sql, ids) {
  if (!ids.length) return [];
  const rows = await sql`
    SELECT id, is_finished AS finished, updated_at, to_char(date, 'YYYY-MM-DD') AS date,
           (is_finished OR jsonb_array_length(coalesce(state->'matchHistory', '[]'::jsonb)) > 0 OR state->>'draft' IS NOT NULL OR state->>'drafts' IS NOT NULL) AS started
      FROM tournaments WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`;
  return ids.map(id => rows.find(r => r.id === id)).filter(Boolean).map(r => ({ ...r, updated_at: iso(r.updated_at) }));
}
export const toursOf = g => (g.status === 'drawn' ? [g.tournament_id, ...g.more] : []);

// Finished tournaments, without what is only needed to play on. Matches only as far back as the rating looks.
async function history(sql) {
  const heavy = JSON.stringify(['fullPrecomputedSchedule', 'partnerCountMatrix', 'lastPartnerRound', 'teamOpponentCount', 'lastTeamOpponentRound',
    'roundActiveMatches', 'sittingOutThisRound', 'beatTheBoxPositions', 'roundSnapshots', 'flowQueue']);
  const rows = await sql`
    SELECT CASE WHEN date >= current_date - 130 THEN s ELSE s - 'matchHistory' END AS state
      FROM (SELECT date, state - ARRAY(SELECT jsonb_array_elements_text(${heavy}::jsonb)) AS s FROM tournaments WHERE is_finished) t`;
  return rows.map(r => globalThis.cleanRecord(typeof r.state === 'string' ? JSON.parse(r.state) : r.state));
}

const needed = format => `At least ${isTeam(format) ? '2 pairs' : '4 players'} are needed for the matches.`;
// Makes a tournament and saves it. x: { id, format, points, courts (0: automatic), name, date }.
// base: the saved version it replaces, when the matches are made again.
export async function drawFrom(sql, x, names, base) {
  const per = perCourt(x.format);
  if (names.length < per) throw new HttpError(409, needed(x.format));
  const { record, problem } = await drawTournament({ ...x, courts: Math.min(x.courts || 8, Math.floor(names.length / per)), names }, await history(sql));
  if (problem) throw new HttpError(409, problem);
  if (base) record.baseVersion = base;
  const saved = await saveRecord(sql, record, 'master');
  if (saved instanceof Response) throw new HttpError(409, 'The tournament was changed at the same moment. Try again.');
}
async function draw(sql, g, base) {
  const names = (await getNames(sql, g.id)).slice(0, seats(g)).map(p => p.name);
  await drawFrom(sql, { id: g.tournament_id, format: g.format, points: g.points, courts: g.courts, name: g.name, date: g.date }, names, base);
}

// Closes the list and draws the tournament. Only one request does it; false: another one is busy with it.
export async function drawGame(sql, id) {
  const [mine] = await sql`UPDATE games SET drawing = now() WHERE id = ${id} AND status = 'open'
                              AND (drawing IS NULL OR drawing < now() - interval '30 seconds') RETURNING id`;
  if (!mine) return false;
  try {
    await draw(sql, await getGame(sql, id));
    await sql`UPDATE games SET status = 'drawn', drawing = NULL WHERE id = ${id}`;
    return true;
  } catch (err) {
    await sql`UPDATE games SET drawing = NULL WHERE id = ${id}`;
    throw err;
  }
}

// After a change to who plays or how: draws the matches again, as long as nothing has been played.
export async function redraw(sql, id) {
  const g = await getGame(sql, id), cur = await current(sql, g.tournament_id), [t] = await getTours(sql, [g.tournament_id]);
  if (!t || t.started) throw new HttpError(409, 'The tournament has started. Change it on its own page.');
  await draw(sql, g, cur.updated);
}
// The tournament goes, and the list is open again (status: or cancelled).
export async function undraw(sql, g, status) {
  await sql.transaction([
    sql`UPDATE games SET status = ${status}, tournament_id = ${newTournamentId()}, more = '[]'::jsonb, over_at = NULL WHERE id = ${g.id}`,
    sql`DELETE FROM tournaments WHERE id = ${g.tournament_id}`,
    sql`INSERT INTO deleted_tournaments (id) VALUES (${g.tournament_id}) ON CONFLICT (id) DO UPDATE SET deleted_at = now()`
  ]);
}

// Every game whose list has closed with enough names on it. Runs whenever someone opens the app or a link,
// and once a day. A problem here must not stop the request it runs in.
export async function drawDue(sql) {
  try {
    const due = await sql`
      SELECT g.id FROM games g
       WHERE g.status = 'open' AND g.closes_at <= ${nowIso()}::timestamptz AND (g.drawing IS NULL OR g.drawing < now() - interval '30 seconds')
         AND (SELECT count(*) FROM game_players p WHERE p.game_id = g.id)
             >= CASE WHEN g.format IN ('team-mexicano', 'team-americano', 'beat-the-box') THEN 2 ELSE 4 END
       ORDER BY g.closes_at LIMIT 3`;
    for (const { id } of due) await drawGame(sql, id);
  } catch (err) { console.error('Drawing a game failed:', err); }
}

/* ---------- the weekly game ---------- */
export async function addWeek(sql, s, w, status = 'open') {
  await sql`INSERT INTO games (id, tournament_id, name, format, points, courts, places, date, starts_at, closes_at, ends_at, tz, place, status, week)
            VALUES (${newId()}, ${newTournamentId()}, ${autoName(s.format, w.play)}, ${s.format}, ${s.points}, ${s.courts}, ${s.places}, ${w.play}, ${iso(w.starts)}, ${iso(w.closes)}, ${iso(w.ends)}, ${s.tz}, ${s.place}, ${status}, ${w.play})
            ON CONFLICT DO NOTHING`;
}
export const weekId = async (sql, play) => ((await sql`SELECT id FROM games WHERE week = ${play}`)[0] || {}).id || null;

// This week's game, made by the first request after the sign-up opens. { s: settings, w: the week, id }
export async function thisWeek(sql) {
  const s = await readSettings(sql);
  if (!s.on) return { s, w: null, id: null };
  const w = weekAt(s);
  let id = await weekId(sql, w.play);
  if (!id && nowMs() < w.ends.getTime()) { await addWeek(sql, s, w); id = await weekId(sql, w.play); }
  // The list never got full enough, but someone made the evening's tournament by hand: that is the game then.
  if (id && nowMs() >= w.closes.getTime()) {
    const g = await getGame(sql, id);
    if (g.status === 'open' && (await getNames(sql, id)).length < perCourt(g.format)) {
      const made = await sql`SELECT id FROM tournaments WHERE date = ${w.play} ORDER BY created_at, id LIMIT 6`;
      if (made.length) await sql`UPDATE games SET status = 'drawn', tournament_id = ${made[0].id}, more = ${JSON.stringify(made.slice(1).map(r => r.id))}::jsonb WHERE id = ${id} AND status = 'open'`;
    }
  }
  return { s, w, id };
}
// The tournaments of the last evening with results.
export async function lastNight(sql) {
  const rows = await sql`SELECT id FROM tournaments WHERE is_finished AND date = (SELECT max(date) FROM tournaments WHERE is_finished) ORDER BY created_at, id LIMIT 6`;
  return getTours(sql, rows.map(r => r.id));
}
