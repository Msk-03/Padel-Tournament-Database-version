// Accounts: password hashing and login sessions. Passwords and phone numbers are never stored,
// only a salted scrypt hash; a session is stored as a hash of its token.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
export const SESSION_DAYS = 90;
export const MAX_FAILS = 5;
export const LOCK_MINUTES = 15;

// A phone number typed with spaces, dashes or brackets is the same password as without them.
export function normalizePassword(value) {
  const s = String(value ?? '').trim();
  return /^\+?[\d\s()-]+$/.test(s) ? s.replace(/[\s()-]/g, '') : s;
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = (await derive(normalizePassword(password), salt, 32)).toString('hex');
  return `${salt}:${hash}`;
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || 'none:' + '0'.repeat(64)).split(':');
  const given = await derive(normalizePassword(password), salt, 32);
  return timingSafeEqual(given, Buffer.from(hash, 'hex')) && Boolean(stored);
}

export const tokenHash = token => createHash('sha256').update(String(token)).digest('hex');

export async function startSession(sql, accountId) {
  const token = randomBytes(32).toString('base64url');
  await sql`DELETE FROM sessions WHERE expires_at < now()`;
  await sql`INSERT INTO sessions (token_hash, account_id, expires_at)
            VALUES (${tokenHash(token)}, ${accountId}, now() + make_interval(days => ${SESSION_DAYS}))`;
  return token;
}
