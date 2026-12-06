// Offline support: every file the app needs is cached on first visit,
// so it opens with no internet connection (acceptance item 1).
// VERSION is a fingerprint of the files below. After changing any of them, run
//   node tools/stamp-sw.mjs
// (tests/sw.test.mjs fails until you do). A new fingerprint is what makes phones update.
const VERSION = 'sc-9c62a517a92e';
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

// The whole new version is downloaded before it takes over. If any file fails, the
// update is abandoned and the phone keeps the version it has (offline never half-breaks).
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// App files come only from this version's cache, so old and new files are never mixed.
// Anything not in the cache goes to the network.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const page = await cache.match('index.html');
      if (page) return page;
    }
    try { return await fetch(req); } catch (err) { return new Response('', { status: 504 }); }
  })());
});
