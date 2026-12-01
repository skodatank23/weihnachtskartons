// Offline-Fähigkeit: Die App-Dateien werden auf dem Handy zwischengespeichert.
// Bei jeder Änderung an den Dateien VERSION hochzählen, damit Handys die neue Fassung holen.
const VERSION = 'kartons-v50';
const SHELL = ['./', './index.html', './app.css', './tokens.css', './base.css', './config.js', './store.js', './vorrat.js', './katalog.js', './einkauf.js', './app.js',
  './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './badge-96.png'];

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
  // Daten und Fotos vom Server nie zwischenspeichern (immer aktuell, kein unnötiger Speicher auf dem Handy)
  if (url.pathname.endsWith('/api.php')) return;
  // Eigene Dateien: zuerst aus dem Netz (damit Updates ankommen), offline aus dem Zwischenspeicher
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return r;
  }).catch(async () => (await caches.match(req)) || caches.match('./index.html')));
});

// Benachrichtigungen vom Server: MHD-Erinnerung (täglich) und neue Sachen auf der Einkaufsliste
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Inventar', {
    body: d.body || '', tag: d.tag || 'inventar', renotify: !!d.renotify, icon: './icon-192.png', badge: './badge-96.png',   // badge: einfarbige Silhouette (Android färbt sie), sonst weißes Viereck
    data: { url: d.url || '#/vorrat' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL('./' + (e.notification.data?.url || ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const win = list.find(c => c.url.startsWith(self.registration.scope));
    // App läuft schon: ihr sagen, welche Seite – das hat Vorrang vor „zurück zur Einkaufsliste“
    if (win) { win.postMessage({ type: 'open', hash: new URL(target).hash || '#/einkauf' }); return win.focus(); }
    return self.clients.openWindow(target);
  }));
});
