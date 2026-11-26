// Offline-Fähigkeit: Die App-Dateien werden auf dem Handy zwischengespeichert.
// Bei jeder Änderung an den Dateien VERSION hochzählen, damit Handys die neue Fassung holen.
const VERSION = 'kartons-v10';
const SHELL = ['./', './index.html', './app.css', './tokens.css', './base.css', './config.js', './store.js', './vorrat.js', './app.js',
  './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Schriften von Google: einmal laden, dann aus dem Zwischenspeicher
  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(caches.open(VERSION).then(async c => (await c.match(req)) ||
      fetch(req).then(r => { c.put(req, r.clone()); return r; }).catch(() => new Response('', { status: 504 }))));
    return;
  }
  if (url.origin !== location.origin) return;
  // Eigene Dateien: zuerst aus dem Netz (damit Updates ankommen), offline aus dem Zwischenspeicher
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return r;
  }).catch(async () => (await caches.match(req)) || caches.match('./index.html')));
});
