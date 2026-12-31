// /api/tournaments
//   GET                → summaries of every saved tournament (public)
//   GET ?ids=a,b,c     → full saved records for up to 25 tournaments (public)
//   PUT  {record}      → create or update one tournament (organiser key; removing matches or
//                        players from a saved tournament needs the master key)
//   DELETE ?id=x       → delete one tournament and its results (master key)
import { getSql, json, route, requireAuth, requireMaster, isValidId, HttpError } from './_lib/db.js';
import { versioned, saveRecord } from './_lib/records.js';
import { drawDue } from './_lib/games.js';

const MAX_BODY = 3_000_000;

async function list(sql) {
  const rows = await sql`
    SELECT id, name, to_char(date, 'YYYY-MM-DD') AS date, format, is_finished, winner,
           rounds_played, participant_count, updated_at
      FROM tournaments
     ORDER BY date DESC NULLS LAST, updated_at DESC`;
  return rows.map(r => ({ ...r, updated_at: new Date(r.updated_at).toISOString() }));
}

async function getMany(sql, idsParam) {
  const ids = [...new Set(idsParam.split(',').map(s => s.trim()).filter(Boolean))];
  if (ids.length === 0 || ids.length > 25 || !ids.every(isValidId)) throw new HttpError(400, 'Pass 1–25 valid ids.');
  const rows = await sql`
    SELECT state, updated_at FROM tournaments
     WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`;
  return rows.map(versioned);
}

async function save(sql, request, role) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY) throw new HttpError(413, 'Tournament is too large to save.');
  let record;
  try { record = await request.json(); } catch { throw new HttpError(400, 'Body must be JSON.'); }
  return saveRecord(sql, record, role);
}

async function remove(sql, url) {
  const id = url.searchParams.get('id');
  if (!isValidId(id)) throw new HttpError(400, 'Invalid tournament id.');
  const [rows] = await sql.transaction([
    sql`DELETE FROM tournaments WHERE id = ${id} RETURNING id`,
    sql`INSERT INTO deleted_tournaments (id) VALUES (${id}) ON CONFLICT (id) DO UPDATE SET deleted_at = now()`
  ]);
  return { ok: true, deleted: rows.length > 0 };
}

export default {
  fetch: route(async request => {
    const url = new URL(request.url);
    switch (request.method) {
      case 'GET': {
        const sql = await getSql();
        const ids = url.searchParams.get('ids');
        if (ids) return json({ tournaments: await getMany(sql, ids) });
        await drawDue(sql);   // games whose list has closed become tournaments
        const gone = await sql`SELECT id FROM deleted_tournaments`;
        return json({ tournaments: await list(sql), deleted: gone.map(r => r.id) });
      }
      case 'PUT':
      case 'POST': {
        const role = requireAuth(request);
        const result = await save(await getSql(), request, role);
        return result instanceof Response ? result : json(result);
      }
      case 'DELETE':
        requireMaster(request);
        return json(await remove(await getSql(), url));
      default:
        return json({ error: 'Method not allowed' }, 405);
    }
  })
};
