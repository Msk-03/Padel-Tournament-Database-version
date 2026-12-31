// /api/maintenance — keeps the free database small.
// Runs once a day from the Vercel cron in vercel.json (or by hand with the master key).
// When the database is bigger than PURGE_AT_MB (default 300 MB of Neon's free 512 MB), the
// match-by-match history of finished tournaments played more than HISTORY_DAYS (default 60)
// days ago is removed. Final scores, standings and player stats are always kept.
//   GET              → purge if over the size limit
//   GET ?force=1     → purge now whatever the size (master key only)
//   GET ?dry=1       → only report what would be removed
import { getSql, json, route, roleOf, rankParticipants, rankPlaces, nameKey, HttpError } from './_lib/db.js';
import { drawDue } from './_lib/games.js';

const HEAVY = ['matchHistory', 'fullPrecomputedSchedule', 'partnerCountMatrix', 'lastPartnerRound', 'teamOpponentCount',
               'lastTeamOpponentRound', 'roundActiveMatches', 'sittingOutThisRound', 'beatTheBoxPositions', 'roundSnapshots', 'flowQueue'];

// Keeps the stored final ranks and winners in the same order as the app's tables (this also
// corrects tournaments saved before v1.6). Only rows that differ are written.
async function rerank(sql) {
  const rows = await sql`SELECT id, format, is_finished, winner, state->'participants' AS participants FROM tournaments`;
  let fixed = 0;
  for (const t of rows) {
    const people = (typeof t.participants === 'string' ? JSON.parse(t.participants) : t.participants) || [];
    const seen = new Set(), ranks = [];
    const table = rankParticipants(people, t.format), at = rankPlaces(table, t.format);
    table.forEach((p, i) => {
      const key = nameKey(p.name);
      if (!seen.has(key)) { seen.add(key); ranks.push({ key, rank: at[i], name: String(p.name).trim() }); }
    });
    const changed = await sql`
      UPDATE tournament_entries e SET final_rank = r.rank
        FROM jsonb_to_recordset(${JSON.stringify(ranks)}::jsonb) AS r(key text, rank int), players p
       WHERE e.tournament_id = ${t.id} AND p.id = e.player_id AND p.name_key = r.key AND e.final_rank <> r.rank
      RETURNING e.player_id`;
    const champions = table.filter((p, i) => at[i] === 1).map(p => String(p.name).trim());
    const winner = (t.is_finished && champions.join(', ')) || null;
    if (winner !== t.winner) await sql`UPDATE tournaments SET winner = ${winner} WHERE id = ${t.id}`;
    if (changed.length || winner !== t.winner) fixed++;
  }
  return fixed;
}

function allowed(request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get('authorization') || '';
  if (secret && auth === `Bearer ${secret}`) return 'cron';
  if (roleOf(request) === 'master') return 'master';
  // Without CRON_SECRET, accept Vercel's cron caller. The worst anyone can do is trigger the
  // same clean-up the schedule would run anyway.
  if (!secret && /vercel-cron/i.test(request.headers.get('user-agent') || '')) return 'cron';
  return null;
}

export default {
  fetch: route(async request => {
    if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    const who = allowed(request);
    if (!who) throw new HttpError(401, 'Master key required.');
    const url = new URL(request.url);
    const force = url.searchParams.get('force') === '1' && who === 'master';
    const dry = url.searchParams.get('dry') === '1';
    const days = Math.max(7, parseInt(process.env.HISTORY_DAYS, 10) || 60);
    const limitMb = Math.max(10, parseInt(process.env.PURGE_AT_MB, 10) || 300);

    const sql = await getSql();
    const reranked = dry ? 0 : await rerank(sql);
    if (!dry) {
      await drawDue(sql);
      // Sign-up lists are only of use around the game; the tournament itself stays.
      await sql`DELETE FROM games WHERE starts_at < now() - interval '90 days'`;
      await sql`DELETE FROM devices WHERE used_at < now() - interval '1 year'`;
    }
    const [{ bytes }] = await sql`SELECT pg_database_size(current_database())::bigint AS bytes`;
    const sizeMb = Math.round(Number(bytes) / 1048576);
    const over = sizeMb >= limitMb;

    const candidates = await sql`
      SELECT id FROM tournaments
       WHERE is_finished
         AND coalesce(date, updated_at::date) < current_date - ${days}::int
         AND (jsonb_array_length(coalesce(state->'matchHistory', '[]'::jsonb)) > 0
              OR EXISTS (SELECT 1 FROM matches m WHERE m.tournament_id = tournaments.id))`;
    const ids = candidates.map(r => r.id);

    if (dry || (!over && !force) || ids.length === 0) {
      return json({ ok: true, reranked, sizeMb, limitMb, days, wouldPurge: ids.length, purged: 0, reason: dry ? 'dry run' : (!over && !force) ? 'under the size limit' : 'nothing to purge' });
    }

    const idsJson = JSON.stringify(ids);
    // updated_at moves forward so devices download the trimmed copy (and an old full copy can't be re-uploaded over it).
    await sql.transaction([
      sql`DELETE FROM matches WHERE tournament_id IN (SELECT jsonb_array_elements_text(${idsJson}::jsonb))`,
      sql`UPDATE tournaments
             SET state = (state - ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(HEAVY)}::jsonb))) || jsonb_build_object('matchHistory', '[]'::jsonb, 'historyPurgedAt', now()),
                 updated_at = date_trunc('milliseconds', now())
           WHERE id IN (SELECT jsonb_array_elements_text(${idsJson}::jsonb))`
    ]);
    return json({ ok: true, reranked, sizeMb, limitMb, days, purged: ids.length });
  })
};
