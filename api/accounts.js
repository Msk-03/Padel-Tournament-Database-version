// /api/accounts — master only (master key, or the one master account).
//   GET                                → every account
//   POST {name, role}                  → create; the answer holds a one-time `code` for the first login
//   PATCH {id, reset?, role?, name?}   → reset: a new one-time code (also unlocks and logs out), change the
//                                        role, or follow a player whose name changed (merged with another)
// A code is only in that one answer: the database keeps a hash of it.
//   DELETE ?id=n                       → remove the account and log it out everywhere
import { getSql, json, route, requireMaster, accountOf, nameKey, HttpError } from './_lib/db.js';
import { hashPassword, newCode, plainCode, CODE_DAYS } from './_lib/auth.js';

const ROLES = ['organiser', 'master'];
const text = v => globalThis.cleanText(String(v ?? '')).trim().replace(/\s+/g, ' ').slice(0, 120);

async function list(sql) {
  const rows = await sql`SELECT id, name, role, must_change, (must_change AND (code_expires IS NULL OR code_expires < now())) AS needs_code, last_login, (locked_until > now()) AS locked FROM accounts ORDER BY name_key`;
  return rows.map(r => ({ id: r.id, name: r.name, role: r.role, mustChange: r.must_change, needsCode: Boolean(r.needs_code), locked: Boolean(r.locked), lastLogin: r.last_login }));
}

async function checkRole(sql, role, ownId = 0) {
  if (!ROLES.includes(role)) throw new HttpError(400, 'Choose organiser or master.');
  if (role === 'master') {
    const [other] = await sql`SELECT name FROM accounts WHERE role = 'master' AND id <> ${ownId}`;
    if (other) throw new HttpError(409, `Only one person can have master access, and ${other.name} has it.`);
  }
  return role;
}

export default {
  fetch: route(async request => {
    requireMaster(request);
    const sql = await getSql();
    if (request.method === 'GET') return json({ accounts: await list(sql) });
    if (request.method === 'DELETE') {
      const id = Number(new URL(request.url).searchParams.get('id')) || 0;
      const me = accountOf(request);
      if (me && me.id === id) throw new HttpError(400, 'You can’t remove the account you are logged in with.');
      await sql`DELETE FROM accounts WHERE id = ${id}`;
      return json({ accounts: await list(sql) });
    }
    let body;
    try { body = await request.json(); } catch { throw new HttpError(400, 'Body must be JSON.'); }
    if (request.method === 'POST') {
      const name = text(body.name);
      if (!name) throw new HttpError(400, 'Choose a player.');
      const role = await checkRole(sql, body.role);
      const [there] = await sql`SELECT id FROM accounts WHERE name_key = ${nameKey(name)}`;
      if (there) throw new HttpError(409, `${name} already has an account.`);
      const code = newCode();
      await sql`INSERT INTO accounts (name_key, name, role, pass_hash, code_expires)
                VALUES (${nameKey(name)}, ${name}, ${role}, ${await hashPassword(plainCode(code))}, now() + make_interval(days => ${CODE_DAYS}))`;
      return json({ accounts: await list(sql), code });
    }
    if (request.method === 'PATCH') {
      const id = Number(body.id) || 0;
      const [a] = await sql`SELECT id FROM accounts WHERE id = ${id}`;
      if (!a) throw new HttpError(404, 'That account no longer exists.');
      if (body.role !== undefined) await sql`UPDATE accounts SET role = ${await checkRole(sql, body.role, id)} WHERE id = ${id}`;
      if (body.name !== undefined) {
        const name = text(body.name);
        if (!name) throw new HttpError(400, 'Choose a player.');
        const [there] = await sql`SELECT id FROM accounts WHERE name_key = ${nameKey(name)} AND id <> ${id}`;
        if (there) throw new HttpError(409, `${name} already has an account.`);
        await sql`UPDATE accounts SET name = ${name}, name_key = ${nameKey(name)} WHERE id = ${id}`;
      }
      let code;
      if (body.reset) {
        code = newCode();
        await sql`UPDATE accounts SET pass_hash = ${await hashPassword(plainCode(code))}, code_expires = now() + make_interval(days => ${CODE_DAYS}), must_change = true, failed = 0, locked_until = NULL WHERE id = ${id}`;
        await sql`DELETE FROM sessions WHERE account_id = ${id}`;
      }
      return json({ accounts: await list(sql), code });
    }
    return json({ error: 'Method not allowed' }, 405);
  })
};
