// Offline support: every file the app needs is cached on first visit,
// so it opens with no internet connection (acceptance item 1).
const VERSION = 'sc-v8';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'vendor/framework7-bundle.min.css',
  'vendor/framework7-bundle.min.js',
  'vendor/jspdf.umd.min.js',
  'js/app.js', 'js/db.js', 'js/model.js', 'js/notegen.js', 'js/notes.js', 'js/routes.js', 'js/security.js', 'js/backup.js', 'js/ui.js', 'js/util.js', 'js/export.js',
  'js/screens/archived.js', 'js/screens/case-note.js', 'js/screens/client-form.js', 'js/screens/clients.js', 'js/screens/edit-tasks.js',
  'js/screens/history.js', 'js/screens/setup.js', 'js/screens/reasons.js', 'js/screens/overview.js', 'js/screens/settings.js', 'js/screens/task-form.js',
  'js/screens/task-sheet.js', 'js/screens/day.js', 'js/screens/client-details.js',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Cache first, then network (and keep the cache fresh in the background).
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      const res = await net;
      if (res) return res;
      if (req.mode === 'navigate') return cache.match('index.html');
      return new Response('', { status: 504 });
    })
  );
});
