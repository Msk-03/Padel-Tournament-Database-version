// /api/auth
//   GET                                  → who is logged in (x-session header)
//   POST {action:'login', name, password}→ {token, account}. The first password is the one-time code
//                                          that the master got when making or resetting the account
//   POST {action:'password', password}   → set my own password (needed after the first login)
//   POST {action:'logout'}
import { getSql, json, route, accountOf, nameKey, HttpError } from './_lib/db.js';
import { verifyPassword, hashPassword, normalizePassword, plainCode, startSession, tokenHash, MAX_FAILS, LOCK_MINUTES } from './_lib/auth.js';

const WRONG = 'Wrong name or password.';
const NEW_CODE = 'This first password no longer works. Ask the master for a new one-time code.';
const publicAccount = a => ({ name: a.name, role: a.role, mustChange: Boolean(a.must_change) });

async function login(sql, body) {
  const key = nameKey(body.name ?? '');
  const password = String(body.password ?? '').slice(0, 200);
  if (!key || !password) throw new HttpError(400, 'Enter your name and password.');
  const [a] = await sql`SELECT id, name, role, pass_hash, must_change, code_expires, (code_expires > now()) AS code_ok, (locked_until > now()) AS locked FROM accounts WHERE name_key = ${key}`;
  if (a && a.locked) throw new HttpError(429, `Too many wrong tries. Try again in ${LOCK_MINUTES} minutes, or ask the master to reset your password.`);
  const given = a && a.must_change && a.code_expires ? plainCode(password) : password;
  if (!(await verifyPassword(given, a && a.pass_hash))) {
    if (a) {
      await sql`UPDATE accounts
                   SET failed = CASE WHEN failed + 1 >= ${MAX_FAILS} THEN 0 ELSE failed + 1 END,
                       locked_until = CASE WHEN failed + 1 >= ${MAX_FAILS} THEN now() + make_interval(mins => ${LOCK_MINUTES}) ELSE locked_until END
                 WHERE id = ${a.id}`;
    }
    throw new HttpError(401, WRONG);
  }
  // Accounts from before one-time codes had a phone number as the first password: easy to guess, so it is closed.
  if (a.must_change && !a.code_ok) throw new HttpError(403, NEW_CODE);
  await sql`UPDATE accounts SET failed = 0, locked_until = NULL, last_login = now() WHERE id = ${a.id}`;
  return { token: await startSession(sql, a.id), account: publicAccount(a) };
}

async function setPassword(sql, request, body) {
  const me = accountOf(request);
  if (!me) throw new HttpError(401, 'Log in again.');
  const password = normalizePassword(String(body.password ?? '').slice(0, 200));
  if (password.length < 6) throw new HttpError(400, 'Use at least 6 characters.');
  if (nameKey(password) === nameKey(me.name)) throw new HttpError(400, 'The password can’t be your name.');
  const [row] = await sql`SELECT pass_hash, must_change, code_expires, (code_expires > now()) AS code_ok FROM accounts WHERE id = ${me.id}`;
  if (row.must_change && !row.code_ok) throw new HttpError(403, NEW_CODE);
  if (await verifyPassword(password, row.pass_hash) || (row.must_change && await verifyPassword(plainCode(password), row.pass_hash))) throw new HttpError(400, 'Choose a password different from the current one.');
  await sql`UPDATE accounts SET pass_hash = ${await hashPassword(password)}, must_change = false, code_expires = NULL WHERE id = ${me.id}`;
  // other devices have to log in with the new password
  await sql`DELETE FROM sessions WHERE account_id = ${me.id} AND token_hash <> ${tokenHash(request.headers.get('x-session'))}`;
  return { account: publicAccount({ ...me, must_change: false }) };
}

export default {
  fetch: route(async request => {
    const sql = await getSql();
    if (request.method === 'GET') {
      const me = accountOf(request);
      return json({ account: me ? publicAccount(me) : null });
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    let body;
    try { body = await request.json(); } catch { throw new HttpError(400, 'Body must be JSON.'); }
    if (body.action === 'login') return json(await login(sql, body));
    if (body.action === 'password') return json(await setPassword(sql, request, body));
    if (body.action === 'logout') {
      const token = request.headers.get('x-session');
      if (token) await sql`DELETE FROM sessions WHERE token_hash = ${tokenHash(token)}`;
      return json({ ok: true });
    }
    throw new HttpError(400, 'Unknown action.');
  })
};
