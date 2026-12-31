// Accounts: password hashing, one-time codes and login sessions. Passwords and codes are never stored,
// only a salted scrypt hash; a session is stored as a hash of its token.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
export const SESSION_DAYS = 90;
export const MAX_FAILS = 5;
export const LOCK_MINUTES = 15;
export const CODE_DAYS = 7;

// The first password of an account: eight letters and digits that can't be mistaken for each other,
// written as "K7PQ-M2XD". Typing it in small letters or without the dash works too.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('').replace(/^(.{4})/, '$1-');
export const plainCode = value => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// A number typed with spaces, dashes or brackets is the same password as without them.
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
