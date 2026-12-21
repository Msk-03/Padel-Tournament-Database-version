// /api/stream — where the "Watch live" page finds the two Cloudflare Stream videos.
//   GET  → { enabled, views: { court, player } }  (public; the video IDs are only given out while
//          streaming is switched on, or to a device with the organiser or master key)
//   PUT  { enabled, court, player } → save (organiser or master key). court / player is the live
//          input's playback link (iframe, HLS or DASH link from the Cloudflare dashboard) or ''.
// Only the public playback IDs are stored. Stream keys stay in the streaming apps.
import { getSql, json, route, requireAuth, roleOf, HttpError } from './_lib/db.js';

const VIEWS = ['court', 'player'];
const LINK_RE = /^https:\/\/customer-([a-z0-9]{1,64})\.cloudflarestream\.com\/([a-f0-9]{32})(?:[/?#]|$)/i;

export function parseLink(value) {
  const m = LINK_RE.exec(String(value ?? '').trim());
  return m ? { code: m[1].toLowerCase(), id: m[2].toLowerCase() } : null;
}

const none = () => ({ court: null, player: null });

async function load(sql) {
  const [row] = await sql`SELECT value FROM app_settings WHERE key = 'stream'`;
  const value = row ? (typeof row.value === 'string' ? JSON.parse(row.value) : row.value) : {};
  return { enabled: Boolean(value.enabled), views: { ...none(), ...(value.views || {}) } };
}

async function save(sql, request) {
  let body;
  try { body = await request.json(); } catch { throw new HttpError(400, 'Body must be JSON.'); }
  const views = none();
  for (const name of VIEWS) {
    const link = String(body?.[name] ?? '').trim();
    if (!link) continue;
    views[name] = parseLink(link);
    if (!views[name]) throw new HttpError(400, `The ${name} view link is not a Cloudflare Stream playback link (https://customer-….cloudflarestream.com/…).`);
  }
  const value = { enabled: Boolean(body?.enabled), views };
  if (value.enabled && !views.court && !views.player) throw new HttpError(400, 'Add at least one video link before switching streaming on.');
  await sql`
    INSERT INTO app_settings (key, value) VALUES ('stream', ${JSON.stringify(value)}::jsonb)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  return value;
}

export default {
  fetch: route(async request => {
    switch (request.method) {
      case 'GET': {
        const settings = await load(await getSql());
        const organiser = roleOf(request) !== null;
        return json({ enabled: settings.enabled, views: settings.enabled || organiser ? settings.views : none(), canEdit: organiser });
      }
      case 'PUT':
        requireAuth(request);
        return json(await save(await getSql(), request));
      default:
        return json({ error: 'Method not allowed' }, 405);
    }
  })
};
