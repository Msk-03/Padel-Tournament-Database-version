// Service worker: installable + works offline (network first, cached fallback)
const CACHE = 'padel-center-v79';
const SCRIPTS = 'safe art rating kit cloud pairings app bgremove analysis players profile names record xlsx backup night roster games join home setup live board picture tournaments watch account ui view';
const FONTS = ['rubik-latin-wght-normal', 'rubik-latin-ext-wght-normal', 'rubik-arabic-wght-normal', 'barlow-condensed-latin-800-italic', 'barlow-condensed-latin-ext-800-italic'];
const DRAWINGS = ['mix', 'steps', 'super', 'ladder', 'hybrid', 'rotate', 'pair', 'cup', 'ball'];
const ASSETS = ['./', './index.html', './view.html', './join.html', './week.html', './watch.html', './style.css', './manifest.json', './favicon.svg', './padel_app_icon.png', './padel_app_icon_512.png', './padel_app_icon_maskable.png',
  ...SCRIPTS.split(' ').map(n => `./${n}.js`), ...FONTS.map(n => `./assets/fonts/${n}.woff2`), ...DRAWINGS.flatMap(n => [`./assets/art/day-${n}.svg`, `./assets/art/night-${n}.svg`])];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(a).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // analytics/fonts pass through
  if (url.pathname.includes('/api/')) return;                         // database calls always go to the network
  e.respondWith(
    fetch(req).then(res => {
      // An error page (e.g. a 404 after a bad deploy) must never replace the good offline copy.
      if (!res.ok) return caches.match(req).then(r => r || res);
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
