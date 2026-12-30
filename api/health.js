// /api/health — lets the app see whether the database is reachable, whether
// saving is switched on, and whether the organiser key it holds is correct.
import { getSql, json, route, writeEnabled, masterEnabled, roleOf, accountOf, identityUnknown } from './_lib/db.js';

export default {
  fetch: route(async request => {
    let database = false;
    let error;
    try {
      const sql = await getSql();
      await sql`SELECT 1`;
      database = !identityUnknown(request);
      if (!database) error = 'Database is not reachable.';
    } catch (err) {
      error = err.status ? err.message : 'Database is not reachable.';
      if (!err.status) console.error(err);
    }
    const role = roleOf(request);
    const a = accountOf(request);
    const account = a ? { name: a.name, role: a.role, mustChange: Boolean(a.must_change) } : null;
    return json({ ok: database, database, writeEnabled: writeEnabled(), masterEnabled: masterEnabled(), authorized: role !== null, role, account, error });
  })
};
