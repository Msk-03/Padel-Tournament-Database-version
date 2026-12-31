// The weekly game: when its sign-up opens and closes, and its settings. All times are times at the club.
import { HttpError } from './db.js';

export const DEFAULTS = {
  on: true, openDay: 0, openTime: '12:00', playDay: 2, closeTime: '17:00', startTime: '20:00', endTime: '23:30',
  format: 'americano', points: 16, courts: 0, places: 0, place: '', tz: 'Asia/Riyadh'
};

// What time it is. Tests move the clock with setClock().
let clock = () => Date.now();
export const nowMs = () => clock();
export const nowIso = () => new Date(clock()).toISOString();
export function setClock(fn) { clock = fn; }

/* ---------- days and times in a time zone ---------- */
function local(ms, tz) {
  const p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
  return p;
}
export const dayAt = (ms, tz) => { const p = local(ms, tz); return `${p.year}-${p.month}-${p.day}`; };
const offset = (ms, tz) => { const p = local(ms, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000; };
// "2027-01-05" and "17:00" at the club, as an instant.
export function instant(date, time, tz) {
  const [y, m, d] = date.split('-').map(Number), [h, i] = time.split(':').map(Number), wall = Date.UTC(y, m - 1, d, h, i);
  const first = wall - offset(wall, tz);
  return new Date(wall - offset(first, tz));
}
export const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();

// The week whose sign-up opened on `open` (a date).
function weekFrom(s, open) {
  const play = addDays(open, (s.playDay - s.openDay + 7) % 7 || (s.closeTime > s.openTime ? 0 : 7));
  return {
    play, opens: instant(open, s.openTime, s.tz), closes: instant(play, s.closeTime, s.tz), starts: instant(play, s.startTime, s.tz),
    ends: instant(s.endTime <= s.startTime ? addDays(play, 1) : play, s.endTime, s.tz), next: instant(addDays(open, 7), s.openTime, s.tz), open
  };
}
// The week that is on now: from one opening of the sign-up to the next.
export function weekAt(s, ms = nowMs()) {
  const today = dayAt(ms, s.tz);
  let open = addDays(today, -((weekday(today) - s.openDay + 7) % 7));
  if (instant(open, s.openTime, s.tz) > ms) open = addDays(open, -7);
  return weekFrom(s, open);
}
export const weekAfter = (s, w) => weekFrom(s, addDays(w.open, 7));

/* ---------- settings ---------- */
export async function readSettings(sql) {
  const [row] = await sql`SELECT value FROM app_settings WHERE key = 'week'`;
  const v = row ? (typeof row.value === 'string' ? JSON.parse(row.value) : row.value) : {};
  return { ...DEFAULTS, ...v };
}
export function checkSettings(b, old, { FORMATS, POINTS, perCourt, mostNames }) {
  const s = { ...old };
  for (const k of Object.keys(DEFAULTS)) if (b[k] !== undefined) s[k] = b[k];
  s.on = Boolean(s.on);
  for (const k of ['openDay', 'playDay', 'points', 'courts', 'places']) s[k] = Number(s[k]);
  if (![s.openDay, s.playDay].every(d => Number.isInteger(d) && d >= 0 && d <= 6)) throw new HttpError(400, 'Choose the days.');
  if (![s.openTime, s.closeTime, s.startTime, s.endTime].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) throw new HttpError(400, 'Fill in all the times.');
  if (s.closeTime > s.startTime) throw new HttpError(400, 'The list has to close before the game starts.');
  if (!FORMATS.includes(s.format)) throw new HttpError(400, 'Choose a format.');
  if (!POINTS.includes(s.points)) throw new HttpError(400, 'Choose the points in each match.');
  if (!Number.isInteger(s.courts) || s.courts < 0 || s.courts > 8) throw new HttpError(400, 'Choose the courts.');
  if (!Number.isInteger(s.places) || s.places < 0 || (s.places && (s.places < perCourt(s.format) || s.places > mostNames(s.format, s.courts)))) throw new HttpError(400, `Choose ${perCourt(s.format)} to ${mostNames(s.format, s.courts)} places, or no limit.`);
  try { new Intl.DateTimeFormat('en', { timeZone: s.tz }); } catch { s.tz = DEFAULTS.tz; }
  return s;
}
