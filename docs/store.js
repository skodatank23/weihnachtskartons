'use strict';
// Gemeinsamer Speicher für die Familie auf dem eigenen Server (api.php im selben Ordner wie die App).
// Bietet dieselben "Routen" wie früher (api('/boxes') usw.), damit die Oberfläche gleich bleibt.

const Store = (() => {
  const CFG = window.KARTONS_CONFIG || {};
  const API = CFG.api || './api.php';
  const configured = true;

  const fail = msg => { throw new Error(msg); };

  // ---------- Anmeldung ----------
  const SESSION_KEY = 'kartons-session';
  let session = null;
  try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { session = null; }
  if (session && !session.token) session = null;            // alte Supabase-Sitzung verwerfen
  const saveSession = s => { session = s; s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); };
  const authError = msg => Object.assign(new Error(msg), { auth: true });

  // ---------- HTTP ----------
  async function call(path, { method = 'GET', json, form, noAuth = false } = {}) {
    const headers = {};
    if (!noAuth) {
      // Ob die Anmeldung noch gilt, entscheidet nur der Server (er verlängert sie bei jeder Nutzung)
      if (!session) throw authError('Bitte anmelden.');
      headers.Authorization = `Bearer ${session.token}`;
    }
    let body;
    if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
    if (form) body = form;
    let res;
    const [route, query] = path.split("?");
    try { res = await fetch(`${API}?r=${encodeURIComponent(route)}${query ? "&" + query : ""}`, { method, headers, body }); }
    catch { fail('Keine Verbindung zum Server. Hat das Handy Internet?'); }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { fail(`Der Server hat unerwartet geantwortet (${res.status}).`); }
    if (res.status === 401) { saveSession(null); throw authError((data && data.error) || 'Bitte neu anmelden.'); }
    if (!res.ok) fail((data && data.error) || `Fehler ${res.status}`);
    return data;
  }

  async function signIn(email, password) {
    const d = await call('/login', { method: 'POST', json: { email: email.trim(), password }, noAuth: true });
    saveSession({ token: d.token, email: d.email, expiresAt: d.expiresAt });
  }
  async function redeem(code) {
    const d = await call('/redeem', { method: 'POST', json: { code }, noAuth: true });
    saveSession({ token: d.token, email: d.email, expiresAt: d.expiresAt });
    return d.email;
  }
  async function signOut() {
    if (session) await fetch(`${API}?r=%2Flogout`, { method: 'POST', headers: { Authorization: `Bearer ${session.token}` } }).catch(() => {});
    saveSession(null);
  }

  // ---------- Fotos ----------
  const fileOf = (name, size) => `${name}${size === 'full' ? '.jpg' : '_t.jpg'}`;
  async function makeThumb(blob) {
    const bmp = await createImageBitmap(blob);
    const s = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
  }
  async function photoForm(full, thumb, json) {
    const f = new FormData();
    f.append('full', full, 'full.jpg');
    f.append('thumb', thumb || await makeThumb(full), 'thumb.jpg');
    if (json) f.append('json', JSON.stringify(json));
    return f;
  }

  // Signierte Links (1 Stunde gültig), gesammelt in einem Aufruf je Bildschirm
  const urlCache = new Map();
  let queue = new Map(), queued = false;
  function photoURL(name, size = 'thumb') {
    const path = fileOf(name, size);
    const hit = urlCache.get(path);
    if (hit && hit.until > Date.now()) return Promise.resolve(hit.url);
    return new Promise(resolve => {
      if (!queue.has(path)) queue.set(path, []);
      queue.get(path).push(resolve);
      if (!queued) { queued = true; setTimeout(flushSign, 0); }
    });
  }
  // Foto wurde auf dem Server ersetzt (freigestellt oder Original zurück): Links neu holen
  function forgetPhoto(name) { urlCache.delete(fileOf(name, 'full')); urlCache.delete(fileOf(name, 'thumb')); }
  async function flushSign() {
    const batch = queue; queue = new Map(); queued = false;
    try {
      const res = await call('/sign', { method: 'POST', json: { paths: [...batch.keys()] } });
      const base = new URL(API, location.href);
      for (const r of res) {
        const url = r.url ? new URL(r.url, base).href : '';
        if (url) urlCache.set(r.path, { url, until: Date.now() + 10 * 60000 });
        (batch.get(r.path) || []).forEach(fn => fn(url));
        batch.delete(r.path);
      }
    } catch { /* Bilder bleiben leer */ }
    for (const fns of batch.values()) fns.forEach(fn => fn(''));
  }

  // ---------- Routen ----------
  // Fast alles geht direkt an den Server; nur Fotos werden hier als Formular verpackt.
  async function api(path, opts = {}) {
    const m = opts.method || 'GET';
    if (opts.blob && /^\/items\/[^/]+\/photos$/.test(path)) return call(path, { method: 'POST', form: await photoForm(opts.blob, opts.thumb) });
    if (opts.blob && path === '/shop/bild') return call(path, { method: 'POST', form: await photoForm(opts.blob, null, opts.json || {}) });
    if (opts.blob && path === '/pantry/products') return call(path, { method: 'POST', form: await photoForm(opts.blob, null, opts.json || {}) });
    if (opts.blob && path === '/pantry/receipt') { const f = new FormData(); f.append('full', opts.blob, 'bon.jpg'); return call(path, { method: 'POST', form: f }); }
    return call(path, { method: m, json: m === 'GET' || m === 'DELETE' ? undefined : (opts.json || {}) });
  }
  const LOCATIONS = ['Vorratskammer', 'Kühlschrank', 'Gefriertruhe'];

  // Für Übernahme und Sicherung: alles laden
  async function load() {
    const boxes = await api('/boxes');
    const full = await Promise.all(boxes.map(b => api('/boxes/' + b.id)));
    return { boxes: boxes.map(({ itemCount, cover, preview, ...b }) => b), items: full.flatMap(b => b.items) };
  }

  // Produktdaten von Open Food Facts (freie Datenbank). Gesendet wird nur die EAN.
  async function lookupProduct(ean) {
    if (!/^\d{8,14}$/.test(ean)) return null;
    try {
      const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${ean}.json?fields=product_name,product_name_de,brands,quantity,image_front_small_url,image_front_url`);
      if (!res.ok) return null;
      const d = await res.json();
      if (d.status !== 1 || !d.product) return null;
      const p = d.product;
      return { ean, name: (p.product_name_de || p.product_name || '').trim(), brand: (p.brands || '').split(',')[0].trim(),
        quantity: (p.quantity || '').trim(), imageUrl: p.image_front_small_url || p.image_front_url || '' };
    } catch { return null; }
  }

  // ---------- Übernehmen: Daten in die Familien-Datenbank einspielen ----------
  // source = { boxes, items, getPhoto(name) -> { full, thumb } }. Kartons mit gleicher Nummer werden zusammengeführt.
  async function importData(source, onProgress) {
    const { boxes: existing } = await load();
    const byNumber = new Map(existing.map(b => [b.number.toLowerCase(), b.id]));
    const boxMap = new Map();
    for (const b of source.boxes) {
      let id = byNumber.get(b.number.toLowerCase());
      if (!id) {
        const created = await api('/boxes', { method: 'POST', json: b });
        id = created.id; byNumber.set(b.number.toLowerCase(), id);
      }
      boxMap.set(b.id, id);
    }
    const total = source.items.length; let done = 0, photos = 0;
    for (const it of source.items) {
      const boxId = boxMap.get(it.boxId);
      if (!boxId) { done++; continue; }
      const created = await api('/items', { method: 'POST', json: { boxId, name: it.name, note: it.note, qty: it.qty } });
      for (const n of it.photos) {
        const ph = await source.getPhoto(n);
        if (ph && ph.full) { await api(`/items/${created.id}/photos`, { method: 'POST', blob: ph.full, thumb: ph.thumb || undefined }); photos++; }
      }
      done++; onProgress && onProgress(done, total);
    }
    return { boxes: source.boxes.length, items: total, photos };
  }

  // ---------- Sicherungsdatei (dasselbe Format wie die Handy-Fassung) ----------
  const MAGIC = 'KARTONS1';
  async function exportBackup(onProgress) {
    const { boxes, items } = await load();
    const index = [], blobs = [];
    const names = items.flatMap(i => i.photos);
    let n = 0;
    for (const name of names) {
      const get = async size => { const url = await photoURL(name, size); if (!url) return null; const r = await fetch(url); return r.ok ? r.blob() : null; };
      const full = await get('full');
      if (!full) continue;
      const thumb = await get('thumb');
      index.push({ name, full: full.size, thumb: thumb ? thumb.size : 0 });
      blobs.push(full); if (thumb) blobs.push(thumb);
      onProgress && onProgress(++n, names.length);
    }
    const meta = new TextEncoder().encode(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), boxes, items, photos: index }));
    return new Blob([MAGIC, String(meta.length).padStart(8, '0'), meta, ...blobs], { type: 'application/octet-stream' });
  }
  async function readBackupFile(file) {
    const head = await file.slice(0, 16).text();
    if (head.slice(0, 8) !== MAGIC) fail('Das ist keine Sicherungsdatei dieser App.');
    const len = parseInt(head.slice(8, 16), 10);
    const meta = JSON.parse(await file.slice(16, 16 + len).text());
    const where = new Map(); let off = 16 + len;
    for (const p of meta.photos) { where.set(p.name, { off, full: p.full, thumb: p.thumb }); off += p.full + p.thumb; }
    return {
      boxes: meta.boxes, items: meta.items,
      getPhoto: async name => {
        const w = where.get(name); if (!w) return null;
        return { full: new Blob([await file.slice(w.off, w.off + w.full).arrayBuffer()], { type: 'image/jpeg' }),
          thumb: w.thumb ? new Blob([await file.slice(w.off + w.full, w.off + w.full + w.thumb).arrayBuffer()], { type: 'image/jpeg' }) : null };
      },
    };
  }

  // ---------- Alte Daten, die nur auf diesem Handy liegen (erste Fassung der App) ----------
  function openLocal() {
    return new Promise(resolve => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open('weihnachtskartons');
      req.onupgradeneeded = () => { req.transaction.abort(); };   // gab es nicht: nichts anlegen
      req.onsuccess = () => resolve(req.result.objectStoreNames.contains('boxes') ? req.result : (req.result.close(), null));
      req.onerror = () => resolve(null);
    });
  }
  const getAll = (db, s) => new Promise((res, rej) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function localData() {
    const db = await openLocal();
    if (!db) return null;
    const [boxes, items] = await Promise.all([getAll(db, 'boxes'), getAll(db, 'items')]);
    if (!boxes.length) { db.close(); return null; }
    return {
      boxes, items, photoCount: items.reduce((s, i) => s + i.photos.length, 0),
      getPhoto: name => new Promise(res => { const r = db.transaction('photos').objectStore('photos').get(name); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }),
      clear: () => new Promise(res => { const t = db.transaction(['boxes', 'items', 'photos'], 'readwrite'); ['boxes', 'items', 'photos'].forEach(s => t.objectStore(s).clear()); t.oncomplete = res; t.onerror = res; }),
    };
  }

  return {
    configured, api, photoURL, forgetPhoto, signIn, signOut, redeem, lookupProduct, LOCATIONS,
    signedIn: () => !!session, email: () => session?.email || '',
    importData, exportBackup, readBackupFile, localData,
  };
})();
