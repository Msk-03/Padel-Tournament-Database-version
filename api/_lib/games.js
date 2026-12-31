// Games people sign up for with a link: the list, the waiting list, and drawing the tournament from it.
import { createHash, randomInt } from 'node:crypto';
import { HttpError } from './db.js';
import { current, saveRecord } from './records.js';
import { drawTournament } from './engine.js';

export const TEAMS = ['team-mexicano', 'team-americano', 'beat-the-box'];
export const FORMATS = ['americano', 'mexicano', 'super-mexicano', 'hybrid', ...TEAMS];
export const isTeam = format => TEAMS.includes(format);
export const perCourt = format => (isTeam(format) ? 2 : 4);          // names that fill one court
export const mostNames = format => (isTeam(format) ? 16 : 32);

// Hard to guess, easy to read: no letters and digits that look alike.
export const newId = () => Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('');
export const deviceHash = token => createHash('sha256').update('padel ' + token).digest('hex').slice(0, 32);

const fields = g => ({ ...g, starts_at: new Date(g.starts_at).toISOString(), closes_at: new Date(g.closes_at).toISOString() });

export async function getGame(sql, id) {
  const [g] = await sql`SELECT id, tournament_id, name, format, points, courts, places, to_char(date, 'YYYY-MM-DD') AS date,
                               starts_at, closes_at, tz, place, status, (closes_at <= now()) AS past
                          FROM games WHERE id = ${id}`;
  if (!g) throw new HttpError(404, 'This game isn’t here. Ask the organiser for a new link.');
  return fields(g);
}
export const getNames = (sql, id) => sql`SELECT name, name_key, device FROM game_players WHERE game_id = ${id} ORDER BY seat`;

// The tournament of a drawn game: { started, version }, or null when it was deleted.
export async function getTournament(sql, id) {
  const cur = await current(sql, id);
  if (!cur) return null;
  const r = cur.record;
  return { started: Boolean(cur.is_finished || (r.matchHistory || []).length || r.draft || r.drafts), version: cur.updated };
}

// Finished tournaments, without what is only needed to play on. Matches only as far back as the rating looks.
async function history(sql) {
  const heavy = JSON.stringify(['fullPrecomputedSchedule', 'partnerCountMatrix', 'lastPartnerRound', 'teamOpponentCount', 'lastTeamOpponentRound',
    'roundActiveMatches', 'sittingOutThisRound', 'beatTheBoxPositions', 'roundSnapshots', 'flowQueue']);
  const rows = await sql`
    SELECT CASE WHEN date >= current_date - 130 THEN s ELSE s - 'matchHistory' END AS state
      FROM (SELECT date, state - ARRAY(SELECT jsonb_array_elements_text(${heavy}::jsonb)) AS s FROM tournaments WHERE is_finished) t`;
  return rows.map(r => globalThis.cleanRecord(typeof r.state === 'string' ? JSON.parse(r.state) : r.state));
}

// Makes the tournament from the list and saves it. base: the saved version it replaces (drawing again).
async function draw(sql, g, base) {
  const names = (await getNames(sql, g.id)).slice(0, g.places).map(p => p.name), per = perCourt(g.format);
  if (names.length < per) throw new HttpError(409, `At least ${isTeam(g.format) ? '2 pairs' : '4 players'} are needed for the matches.`);
  const { record, problem } = await drawTournament({
    id: g.tournament_id, format: g.format, points: g.points, courts: Math.min(g.courts, Math.floor(names.length / per)),
    name: g.name, date: g.date, names
  }, await history(sql));
  if (problem) throw new HttpError(409, problem);
  if (base) record.baseVersion = base;
  const saved = await saveRecord(sql, record, 'master');
  if (saved instanceof Response) throw new HttpError(409, 'The tournament was changed at the same moment. Try again.');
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

// After a change by an organiser: draws the matches again, as long as nothing has been played.
export async function redraw(sql, id) {
  const g = await getGame(sql, id), t = await getTournament(sql, g.tournament_id);
  if (!t || t.started) throw new HttpError(409, 'The tournament has started. Change it on its own page.');
  await draw(sql, g, t.version);
}

// Every game whose list has closed with enough names on it. Runs whenever someone opens the app or a link,
// and once a day. A problem here must not stop the request it runs in.
export async function drawDue(sql) {
  try {
    const due = await sql`
      SELECT g.id FROM games g
       WHERE g.status = 'open' AND g.closes_at <= now() AND (g.drawing IS NULL OR g.drawing < now() - interval '30 seconds')
         AND (SELECT count(*) FROM game_players p WHERE p.game_id = g.id)
             >= CASE WHEN g.format IN ('team-mexicano', 'team-americano', 'beat-the-box') THEN 2 ELSE 4 END
       ORDER BY g.closes_at LIMIT 3`;
    for (const { id } of due) await drawGame(sql, id);
  } catch (err) { console.error('Drawing a game failed:', err); }
}
