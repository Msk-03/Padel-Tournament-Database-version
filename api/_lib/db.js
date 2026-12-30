import { createHash, timingSafeEqual } from 'node:crypto';
import { SCHEMA } from './schema.js';
import '../../safe.js'; // sets globalThis.cleanRecord
import { tokenHash } from './auth.js';

/* ---------- connection ---------- */

let sqlPromise = null;
let schemaReady = null;

// Returns the Neon query function. Tests can swap in another driver with setSql().
export async function getSql() {
  if (!sqlPromise) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new HttpError(503, 'Database is not configured: set DATABASE_URL in your Vercel project.');
    sqlPromise = import('@neondatabase/serverless').then(({ neon }) => neon(url));
  }
  const sql = await sqlPromise;
  if (!schemaReady) {
    schemaReady = (async () => { for (const stmt of SCHEMA) await sql.query(stmt); })();
    schemaReady.catch(() => { schemaReady = null; }); // retry on the next request
  }
  await schemaReady;
  return sql;
}

export function setSql(sql) { sqlPromise = Promise.resolve(sql); schemaReady = null; }

/* ---------- HTTP helpers ---------- */

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

// Wraps a handler so thrown errors become JSON responses.
export function route(handler) {
  return async request => {
    try {
      await identify(request);
      return await handler(request);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      if (err && (err.code === '42P01' || /relation .* does not exist/.test(err.message))) schemaReady = null; // tables dropped: recreate next time
      console.error(err);
      return json({ error: 'Server error' }, 500);
    }
  };
}

/* ---------- keys ----------
   ADMIN_KEY  (organiser key): create tournaments, play and save rounds, record past
              tournaments, add a photo for a player who has none.
   MASTER_KEY (master key):    everything above, plus deleting tournaments or matches and
              changing or removing player photos. Keep this one to yourself.
   If MASTER_KEY is not set, the organiser key can do everything (how earlier versions worked). */

const digest = s => createHash('sha256').update(String(s)).digest();
const same = (expected, given) => Boolean(expected && given) && timingSafeEqual(digest(expected), digest(given));

export function writeEnabled() { return Boolean(process.env.ADMIN_KEY || process.env.MASTER_KEY); }
export function masterEnabled() { return Boolean(process.env.MASTER_KEY); }

// What the database says about this request: the logged-in account, and whether accounts exist.
const who = new WeakMap();
async function identify(request) {
  const token = request.headers.get('x-session');
  if (!token && !request.headers.get('x-admin-key')) return;
  const info = { account: null, accounts: false };
  try {
    const sql = await getSql();
    if (token) {
      const [a] = await sql`SELECT a.id, a.name, a.role, a.must_change FROM sessions s JOIN accounts a ON a.id = s.account_id
                             WHERE s.token_hash = ${tokenHash(token)} AND s.expires_at > now()`;
      info.account = a || null;
    }
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM accounts`;
    info.accounts = n > 0;
  } catch (err) {
    console.error(err);   // database unreachable: health says so, and nothing can be saved
    info.accounts = true;
    info.failed = true;
  }
  who.set(request, info);
}
// The database could not be asked who this is: the login may well be fine.
export const identityUnknown = request => Boolean((who.get(request) || {}).failed);
export const accountOf = request => (who.get(request) || {}).account || null;

// 'master' | 'organiser' | null. A login counts once its first password has been replaced.
// The master key always works. The shared organiser key stops working once accounts exist
// (when there is no MASTER_KEY it is the master key, and keeps working).
export function roleOf(request) {
  const account = accountOf(request);
  if (account && !account.must_change) return account.role;
  const given = request.headers.get('x-admin-key');
  if (!given) return null;
  if (same(process.env.MASTER_KEY, given)) return 'master';
  if (same(process.env.ADMIN_KEY, given)) {
    if (!process.env.MASTER_KEY) return 'master';
    return (who.get(request) || {}).accounts ? null : 'organiser';
  }
  return null;
}

export function isAuthorized(request) { return roleOf(request) !== null; }

// Returns the caller's role; throws unless the organiser or master key was sent.
export function requireAuth(request) {
  if (!writeEnabled()) throw new HttpError(503, 'Saving is turned off: set ADMIN_KEY in your Vercel project.');
  const role = roleOf(request);
  if (!role && identityUnknown(request)) throw new HttpError(503, 'Database is not reachable.');
  if (!role) throw new HttpError(401, 'Log in to make changes.');
  return role;
}

export function requireMaster(request) {
  if (requireAuth(request) !== 'master') throw new HttpError(403, 'Only the master key can delete or change this.');
  return 'master';
}

/* ---------- record → table rows ---------- */

const FORMATS = new Set(['super-mexicano', 'mexicano', 'americano', 'team-mexicano', 'team-americano', 'beat-the-box', 'hybrid']);
const TEAM_FORMATS = new Set(['team-mexicano', 'team-americano', 'beat-the-box']);
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

export const isValidId = id => typeof id === 'string' && ID_RE.test(id);
export const nameKey = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();

const int = v => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
// Points are stored exactly (court multipliers make decimals such as 14.8); the app only
// rounds them for display. 4 decimal places, the same precision the app keeps.
const pts = v => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10000) / 10000 : 0);
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);

// Same ordering as the app (cloud.js standingsComparator): average actual points per match,
// then win %, then titles won before this tournament, then actual difference. Beat the Box keeps its box order first.
export function rankParticipants(participants, format) {
  const won = p => Number(typeof p.rawPoints === 'number' ? p.rawPoints : p.points) || 0;
  const lost = p => Number(typeof p.rawPointsLost === 'number' ? p.rawPointsLost : p.pointsLost) || 0;
  const played = p => p.roundsPlayed || ((p.wins || 0) + (p.ties || 0) + (p.losses || 0));
  const avg = p => (played(p) ? won(p) / played(p) : 0);
  const rate = p => (played(p) ? (p.wins || 0) / played(p) : 0);
  return [...participants].sort((a, b) => {
    if (format === 'beat-the-box' && a.currentBox && b.currentBox && a.currentBox !== b.currentBox) return a.currentBox - b.currentBox;
    if (Math.abs(avg(b) - avg(a)) > 1e-9) return avg(b) - avg(a);
    if (Math.abs(rate(b) - rate(a)) > 1e-9) return rate(b) - rate(a);
    if ((b.titles || 0) !== (a.titles || 0)) return (b.titles || 0) - (a.titles || 0);
    const diff = (won(b) - lost(b)) - (won(a) - lost(a));
    if (Math.abs(diff) > 1e-4) return diff;
    return ((b.points || 0) - (a.points || 0)) || String(a.name).localeCompare(String(b.name));
  });
}

// Positions in a sorted table: equal average points share one (1, 1, 3). Same rule as rating.js places().
export function rankPlaces(sorted, format) {
  const played = p => p.roundsPlayed || ((p.wins || 0) + (p.ties || 0) + (p.losses || 0));
  const avg = p => Number(typeof p.rawPoints === 'number' ? p.rawPoints : p.points || 0) / played(p);
  const tied = (a, b) => played(a) > 0 && played(b) > 0 && Math.abs(avg(a) - avg(b)) < 1e-9
    && !(format === 'beat-the-box' && a.currentBox !== b.currentBox);
  const out = [];
  sorted.forEach((p, i) => out.push(i && tied(sorted[i - 1], p) ? out[i - 1] : i + 1));
  return out;
}

// What each participant did in a list of logged rounds.
function tally(history, names, isTeam) {
  const out = new Map(names.map(n => [nameKey(n), { roundsPlayed: 0, wins: 0, ties: 0, losses: 0, rawPoints: 0, rawPointsLost: 0 }]));
  for (const round of Array.isArray(history) ? history : []) {
    for (const m of Array.isArray(round?.matches) ? round.matches : []) {
      for (const [side, mine, theirs] of [[m.team1, m.score1, m.score2], [m.team2, m.score2, m.score1]]) {
        const s = nameKey(side ?? '');
        for (const n of names) {
          const k = nameKey(n);
          if (!(s === k || (!isTeam && (s.startsWith(k + ' & ') || s.endsWith(' & ' + k))))) continue;
          const t = out.get(k);
          t.roundsPlayed++;
          t.rawPoints += Number(mine) || 0;
          t.rawPointsLost += Number(theirs) || 0;
          if (mine > theirs) t.wins++; else if (mine < theirs) t.losses++; else t.ties++;
        }
      }
    }
  }
  return out;
}

// The standings must follow from the match scores: new totals = saved totals + what changed in the
// match log. Stops a saved table being rewritten without the matches to back it up.
export function standingsFollowMatches(record, saved) {
  const isTeam = TEAM_FORMATS.has(record.format);
  const people = record.participants || [];
  const names = people.map(p => p.name);
  if (!saved && !(record.matchHistory || []).length) return true; // e.g. a recorded past tournament
  const now = tally(record.matchHistory, names, isTeam);
  const before = tally(saved?.matchHistory, names, isTeam);
  const old = new Map((saved?.participants || []).map(p => [nameKey(p.name), p]));
  return people.every(p => {
    const k = nameKey(p.name), o = old.get(k) || {};
    return ['roundsPlayed', 'wins', 'ties', 'losses', 'rawPoints', 'rawPointsLost'].every(f => {
      if (old.has(k) && o[f] === undefined) return true; // saved by an older version
      return Math.abs((Number(p[f]) || 0) - ((Number(o[f]) || 0) + now.get(k)[f] - before.get(k)[f])) < 0.01;
    });
  });
}

// Checks a saved tournament from the app and splits it into table rows.
export function normalizeRecord(record) {
  if (!record || typeof record !== 'object') throw new HttpError(400, 'Body must be a tournament object.');
  if (!isValidId(record.id)) throw new HttpError(400, 'Invalid tournament id.');
  if (!FORMATS.has(record.format)) throw new HttpError(400, 'Unknown tournament format.');
  const participants = record.participants;
  if (!Array.isArray(participants) || participants.length > 256) throw new HttpError(400, 'Invalid participants list.');
  if (participants.some(p => !p || typeof p.name !== 'string' || !p.name.trim())) throw new HttpError(400, 'Every participant needs a name.');

  const updatedAt = new Date(record.updatedAt);
  if (Number.isNaN(updatedAt.getTime())) throw new HttpError(400, 'Invalid updatedAt.');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(record.date || '') ? record.date : null;
  const isTeam = TEAM_FORMATS.has(record.format);

  // Entries: one per distinct name, ranked like the app's leaderboard.
  const seen = new Set();
  const entries = [];
  const table = rankParticipants(participants, record.format), at = rankPlaces(table, record.format);
  // final_rank feeds the all-time figures, so it follows the listed order; the winner field
  // belongs to the tournament and names everyone who shares first place.
  const champions = table.filter((p, i) => at[i] === 1).map(p => text(p.name, 120));
  table.forEach((p, i) => {
    const key = nameKey(p.name);
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({
      key, name: text(p.name, 120), rank: i + 1,
      points: pts(p.points), points_lost: pts(p.pointsLost), played: int(p.roundsPlayed),
      wins: int(p.wins), ties: int(p.ties), losses: int(p.losses), byes: int(p.byeCount)
    });
  });

  // Matches: flatten the round-by-round history log.
  const matches = [];
  const matchSeen = new Set();
  for (const round of Array.isArray(record.matchHistory) ? record.matchHistory : []) {
    for (const m of Array.isArray(round?.matches) ? round.matches : []) {
      const k = `${int(round.round)}:${int(m.court)}`;
      if (matchSeen.has(k)) continue;
      matchSeen.add(k);
      matches.push({
        round: int(round.round), court: int(m.court), team1: text(m.team1, 250), team2: text(m.team2, 250),
        score1: int(m.score1), score2: int(m.score2), weighted1: pts(m.wScore1), weighted2: pts(m.wScore2),
        multiplier: Number(m.mUsed) || 1
      });
    }
  }

  return {
    tournament: {
      id: record.id,
      name: text(record.name) || 'Untitled tournament',
      date,
      format: record.format,
      isTeam,
      maxPoints: int(record.maxPoints),
      courts: int(record.totalCourts),
      roundsPlayed: int(record.totalRoundsPlayed),
      participantCount: participants.length,
      isFinished: Boolean(record.isFinished),
      winner: (record.isFinished && champions.join(', ')) || null,
      updatedAt: updatedAt.toISOString()
    },
    kind: isTeam ? 'team' : 'player',
    entries,
    matches
  };
}
