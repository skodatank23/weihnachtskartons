'use strict';
// Gemeinsamer Speicher für die Familie (Supabase). Ohne Zusatzbibliothek, nur fetch.
// Bietet dieselben "Routen" wie früher (api('/boxes') usw.), damit die Oberfläche gleich bleibt.

const Store = (() => {
  const CFG = window.KARTONS_CONFIG || {};
  const BASE = (CFG.url || '').replace(/\/+$/, '');
  const KEY = CFG.key || '';
  const BUCKET = 'photos';
  const configured = !!(BASE && KEY);

  const fail = msg => { throw new Error(msg); };
  const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const qtyOf = v => Math.max(1, Math.min(9999, parseInt(v, 10) || 1));

  // ---------- Anmeldung ----------
  const SESSION_KEY = 'kartons-session';
  let session = null;
  try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { session = null; }
  const saveSession = s => { session = s; s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); };
  const fromAuth = d => ({ access: d.access_token, refresh: d.refresh_token, expiresAt: Date.now() + (d.expires_in || 3600) * 1000, email: d.user?.email || '' });

  async function authCall(grant, body) {
    let res;
    try {
      res = await fetch(`${BASE}/auth/v1/token?grant_type=${grant}`, {
        method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch { fail('Keine Internetverbindung.'); }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (grant === 'password') fail(res.status === 400 ? 'E-Mail oder Passwort stimmt nicht.' : 'Anmeldung fehlgeschlagen.');
      fail('Bitte neu anmelden.');
    }
    return fromAuth(d);
  }
  async function signIn(email, password) { saveSession(await authCall('password', { email: email.trim(), password })); }
  async function signOut() {
    if (session) fetch(`${BASE}/auth/v1/logout`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${session.access}` } }).catch(() => {});
    saveSession(null); cache = null;
  }
  let refreshing = null;
  async function token() {
    if (!session) throw Object.assign(new Error('Bitte anmelden.'), { auth: true });
    if (Date.now() < session.expiresAt - 60000) return session.access;
    refreshing = refreshing || authCall('refresh_token', { refresh_token: session.refresh })
      .then(s => { saveSession({ ...s, email: s.email || session.email }); return s; })
      .catch(err => { if (navigator.onLine) saveSession(null); throw Object.assign(err, { auth: !session }); })
      .finally(() => { refreshing = null; });
    return (await refreshing).access;
  }

  // ---------- HTTP ----------
  async function http(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
    const h = { apikey: KEY, Authorization: `Bearer ${await token()}`, ...headers };
    if (body !== undefined && !(body instanceof Blob)) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    let res;
    try { res = await fetch(BASE + path, { method, headers: h, body }); }
    catch { fail('Keine Internetverbindung. Die Kartons liegen online, dafür braucht das Handy Netz.'); }
    if (res.status === 401) { saveSession(null); throw Object.assign(new Error('Bitte neu anmelden.'), { auth: true }); }
    if (raw) { if (!res.ok) fail(`Fehler ${res.status}`); return res; }
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      if (data && data.code === '23505') fail('DUPLICATE');
      if (res.status === 403 || (data && /row-level security/i.test(data.message || ''))) fail('Kein Zugriff. Ist deine E-Mail-Adresse in der Familienliste eingetragen?');
      fail((data && (data.message || data.error)) || `Fehler ${res.status}`);
    }
    return data;
  }
  const rest = (path, opts) => http('/rest/v1/' + path, opts);

  // ---------- Daten laden (alles auf einmal; für Hunderte Kartons klein genug) ----------
  let cache = null;            // { boxes, items, at }
  const toBox = r => ({ id: r.id, number: r.number, title: r.title, location: r.location, note: r.note, createdAt: r.created_at });
  const toItem = r => ({ id: r.id, boxId: r.box_id, name: r.name, note: r.note, qty: r.qty, photos: r.photos || [], createdAt: r.created_at });
  async function fetchAll(table) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const page = await rest(`${table}?select=*&order=created_at.asc,id.asc&offset=${from}&limit=1000`);
      out.push(...page);
      if (page.length < 1000) return out;
    }
  }
  async function load(force) {
    if (!force && cache && Date.now() - cache.at < 3000) return cache;
    const [boxes, items] = await Promise.all([fetchAll('boxes'), fetchAll('items')]);
    cache = { boxes: boxes.map(toBox), items: items.map(toItem), at: Date.now() };
    return cache;
  }
  const touch = () => { if (cache) cache.at = 0; };

  function boxSummary(b, items) {
    const own = items.filter(i => i.boxId === b.id);
    const cover = own.find(i => i.photos.length);
    return { ...b, itemCount: own.length, cover: cover ? cover.photos[0] : null, preview: own.slice(0, 4).map(i => i.name).filter(Boolean) };
  }
  function sortBoxes(a, b) {
    const na = parseFloat(a.number), nb = parseFloat(b.number);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return String(a.number).localeCompare(String(b.number), 'de', { numeric: true });
  }

  // ---------- Fotos ----------
  // Ein Foto heißt "itemId/zufall"; gespeichert als "<name>.jpg" (groß) und "<name>_t.jpg" (Vorschau).
  const fileOf = (name, size) => `${name}${size === 'full' ? '.jpg' : '_t.jpg'}`;
  async function makeThumb(blob) {
    const bmp = await createImageBitmap(blob);
    const s = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
  }
  const upload = (path, blob) => http(`/storage/v1/object/${BUCKET}/${path}`, { method: 'POST', body: blob, headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' } });
  const removeFiles = paths => paths.length ? http(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: paths } }) : null;
  const filesOfItems = items => items.flatMap(i => i.photos.flatMap(n => [fileOf(n, 'full'), fileOf(n, 'thumb')]));

  // Signierte Links (1 Stunde gültig), gesammelt in einem Aufruf je Bildschirm
  const urlCache = new Map();      // path -> { url, until }
  let queue = new Map();           // path -> [resolve]
  let queued = false;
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
  async function flushSign() {
    const batch = queue; queue = new Map(); queued = false;
    const paths = [...batch.keys()];
    try {
      const res = await http(`/storage/v1/object/sign/${BUCKET}`, { method: 'POST', body: { expiresIn: 3600, paths } });
      for (const r of res) {
        const url = r.signedURL ? `${BASE}/storage/v1${r.signedURL}` : '';
        if (url) urlCache.set(r.path, { url, until: Date.now() + 50 * 60000 });
        (batch.get(r.path) || []).forEach(fn => fn(url));
        batch.delete(r.path);
      }
    } catch { /* Bilder bleiben leer */ }
    for (const fns of batch.values()) fns.forEach(fn => fn(''));
  }

  // ---------- Routen ----------
  async function api(path, opts = {}) {
    const m = opts.method || 'GET', body = opts.json || {};
    const [p, query] = path.split('?');
    const parts = p.split('/').filter(Boolean);
    const dupMsg = n => `Karton ${n} gibt es schon.`;

    if (parts[0] === 'boxes' && parts.length === 1) {
      if (m === 'GET') { const { boxes, items } = await load(true); return boxes.slice().sort(sortBoxes).map(b => boxSummary(b, items)); }
      if (m === 'POST') {
        const number = str(body.number, 20) || fail('Bitte eine Kartonnummer angeben.');
        let row;
        try { [row] = await rest('boxes', { method: 'POST', headers: { Prefer: 'return=representation' },
          body: { number, title: str(body.title, 120), location: str(body.location, 120), note: str(body.note, 2000) } }); }
        catch (e) { if (e.message === 'DUPLICATE') fail(dupMsg(number)); throw e; }
        touch(); return { ...toBox(row), itemCount: 0, cover: null, preview: [] };
      }
    }
    if (parts[0] === 'boxes' && parts.length === 2) {
      const { boxes, items } = await load(m === 'GET');
      const box = boxes.find(b => b.id === parts[1]) || fail('Karton nicht gefunden. Vielleicht hat ihn jemand gelöscht.');
      if (m === 'GET') {
        return { ...boxSummary(box, items), items: items.filter(i => i.boxId === box.id) };
      }
      if (m === 'PUT') {
        const patch = {};
        if (body.number !== undefined) patch.number = str(body.number, 20) || fail('Bitte eine Kartonnummer angeben.');
        for (const k of ['title', 'location']) if (body[k] !== undefined) patch[k] = str(body[k], 120);
        if (body.note !== undefined) patch.note = str(body.note, 2000);
        let row;
        try { [row] = await rest(`boxes?id=eq.${box.id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: patch }); }
        catch (e) { if (e.message === 'DUPLICATE') fail(dupMsg(patch.number)); throw e; }
        touch(); return boxSummary(toBox(row), items);
      }
      if (m === 'DELETE') {
        await removeFiles(filesOfItems(items.filter(i => i.boxId === box.id)));
        await rest(`boxes?id=eq.${box.id}`, { method: 'DELETE' });   // Gegenstände werden mitgelöscht
        touch(); return { ok: true };
      }
    }
    if (parts[0] === 'items' && parts.length === 1 && m === 'POST') {
      const [row] = await rest('items', { method: 'POST', headers: { Prefer: 'return=representation' },
        body: { id: body.id || crypto.randomUUID(), box_id: body.boxId, name: str(body.name, 200), note: str(body.note, 2000), qty: qtyOf(body.qty) } });
      touch(); return toItem(row);
    }
    if (parts[0] === 'items' && parts.length >= 2) {
      const id = parts[1];
      const getRow = async () => { const [r] = await rest(`items?id=eq.${id}&select=*`); return r ? toItem(r) : fail('Gegenstand nicht gefunden. Vielleicht hat ihn jemand gelöscht.'); };
      if (parts.length === 2) {
        if (m === 'GET') {
          const item = await getRow();
          const [b] = await rest(`boxes?id=eq.${item.boxId}&select=*`);
          return { ...item, box: b ? toBox(b) : null };
        }
        if (m === 'PUT') {
          const patch = {};
          if (body.name !== undefined) patch.name = str(body.name, 200);
          if (body.note !== undefined) patch.note = str(body.note, 2000);
          if (body.qty !== undefined) patch.qty = qtyOf(body.qty);
          if (body.boxId !== undefined) patch.box_id = body.boxId;
          const [row] = await rest(`items?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: patch });
          touch(); return toItem(row);
        }
        if (m === 'DELETE') {
          const item = await getRow();
          await removeFiles(filesOfItems([item]));
          await rest(`items?id=eq.${id}`, { method: 'DELETE' });
          touch(); return { ok: true };
        }
      }
      if (parts[2] === 'photos' && parts.length === 3 && m === 'POST') {
        const full = opts.blob || fail('Kein Bild.');
        const thumb = opts.thumb || await makeThumb(full);
        const name = `${id}/${crypto.randomUUID()}`;
        await upload(fileOf(name, 'full'), full);
        await upload(fileOf(name, 'thumb'), thumb);
        const item = await getRow();   // aktuell lesen, falls jemand anderes gleichzeitig ein Foto ergänzt
        const [row] = await rest(`items?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: { photos: [...item.photos, name] } });
        touch(); return toItem(row);
      }
      if (parts[2] === 'photos' && parts.length === 4 && m === 'DELETE') {
        const name = decodeURIComponent(parts[3]);
        const item = await getRow();
        await removeFiles([fileOf(name, 'full'), fileOf(name, 'thumb')]);
        const [row] = await rest(`items?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: { photos: item.photos.filter(n => n !== name) } });
        touch(); return toItem(row);
      }
    }
    if (parts[0] === 'search') {
      const q = (new URLSearchParams(query).get('q') || '').trim().toLowerCase();
      if (!q) return { items: [], boxes: [] };
      const { boxes, items } = await load(true);
      const words = q.split(/\s+/);
      const hit = text => words.every(w => text.toLowerCase().includes(w));
      const boxById = Object.fromEntries(boxes.map(b => [b.id, b]));
      return {
        items: items.filter(i => hit(`${i.name} ${i.note}`)).map(i => ({ ...i, box: boxById[i.boxId] })).slice(0, 200),
        boxes: boxes.filter(b => hit(`${b.number} ${b.title} ${b.location} ${b.note}`)).sort(sortBoxes).map(b => boxSummary(b, items)),
      };
    }
    if (parts[0] === 'pantry') return pantry(m, parts.slice(1), body, opts);
    fail('Unbekannte Anfrage.');
  }

  // ---------- Vorrat ----------
  const LOCATIONS = ['Vorratskammer', 'Kühlschrank', 'Gefriertruhe'];
  const toProduct = r => ({ ean: r.ean, name: r.name, brand: r.brand, quantity: r.quantity, imageUrl: r.image_url, photo: r.photo, createdAt: r.created_at });
  const toLot = r => ({ id: r.id, ean: r.ean, bestBefore: r.best_before, qty: r.qty, location: r.location, createdAt: r.created_at });
  const isoDate = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const byBestBefore = (a, b) => (a.bestBefore || '9999-12-31').localeCompare(b.bestBefore || '9999-12-31') || a.createdAt.localeCompare(b.createdAt);

  async function pantry(m, parts, body, opts) {
    // GET /pantry  -> { products, items } (Posten nach MHD sortiert)
    if (!parts.length && m === 'GET') {
      const [products, items] = await Promise.all([fetchAll('pantry_products'), fetchAll('pantry_items')]);
      return { products: products.map(toProduct), items: items.map(toLot).sort(byBestBefore) };
    }
    // GET /pantry/products/:ean  -> Artikel samt seinen Posten, oder null
    if (parts[0] === 'products' && parts[1] && m === 'GET') {
      const ean = decodeURIComponent(parts[1]);
      const [p] = await rest(`pantry_products?ean=eq.${encodeURIComponent(ean)}&select=*`);
      if (!p) return null;
      const lots = await rest(`pantry_items?ean=eq.${encodeURIComponent(ean)}&select=*`);
      return { ...toProduct(p), items: lots.map(toLot).sort(byBestBefore) };
    }
    // POST /pantry/products  -> anlegen oder ändern (nach EAN)
    if (parts[0] === 'products' && !parts[1] && m === 'POST') {
      const ean = str(body.ean, 64) || `ohne-${crypto.randomUUID().slice(0, 8)}`;
      const row = { ean, name: str(body.name, 200) || fail('Bitte einen Namen angeben.'), brand: str(body.brand, 120), quantity: str(body.quantity, 60) };
      if (body.imageUrl !== undefined) row.image_url = /^https:\/\//.test(body.imageUrl || '') ? body.imageUrl.slice(0, 500) : '';
      if (opts.blob) {
        const name = `pantry/${ean.replace(/[^\w-]/g, '_')}/${crypto.randomUUID()}`;
        await upload(fileOf(name, 'full'), opts.blob);
        await upload(fileOf(name, 'thumb'), await makeThumb(opts.blob));
        row.photo = name;
      }
      const [r] = await rest('pantry_products?on_conflict=ean', { method: 'POST', headers: { Prefer: 'return=representation,resolution=merge-duplicates' }, body: row });
      return toProduct(r);
    }
    // POST /pantry/items  -> einlagern
    if (parts[0] === 'items' && !parts[1] && m === 'POST') {
      const loc = LOCATIONS.includes(body.location) ? body.location : 'Vorratskammer';
      const [r] = await rest('pantry_items', { method: 'POST', headers: { Prefer: 'return=representation' },
        body: { ean: body.ean, best_before: isoDate(body.bestBefore), qty: qtyOf(body.qty), location: loc } });
      return toLot(r);
    }
    // PUT/DELETE /pantry/items/:id
    if (parts[0] === 'items' && parts[1]) {
      const id = parts[1];
      if (m === 'PUT') {
        const patch = {};
        if (body.bestBefore !== undefined) patch.best_before = isoDate(body.bestBefore);
        if (body.qty !== undefined) patch.qty = qtyOf(body.qty);
        if (body.location !== undefined && LOCATIONS.includes(body.location)) patch.location = body.location;
        const [r] = await rest(`pantry_items?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: patch });
        return r ? toLot(r) : fail('Posten nicht gefunden.');
      }
      if (m === 'DELETE') { await rest(`pantry_items?id=eq.${id}`, { method: 'DELETE' }); return { ok: true }; }
    }
    // POST /pantry/take {ean} oder {id}  -> eine Packung entnehmen, älteste zuerst (FEFO)
    if (parts[0] === 'take' && m === 'POST') {
      let lot;
      if (body.id) { const [r] = await rest(`pantry_items?id=eq.${body.id}&select=*`); lot = r && toLot(r); }
      else { lot = (await rest(`pantry_items?ean=eq.${encodeURIComponent(body.ean)}&select=*`)).map(toLot).sort(byBestBefore)[0]; }
      if (!lot) fail('Davon ist nichts mehr im Vorrat.');
      if (lot.qty > 1) { await rest(`pantry_items?id=eq.${lot.id}`, { method: 'PATCH', body: { qty: lot.qty - 1 } }); return { ...lot, qty: lot.qty - 1 }; }
      await rest(`pantry_items?id=eq.${lot.id}`, { method: 'DELETE' });
      return { ...lot, qty: 0 };
    }
    fail('Unbekannte Anfrage.');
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
    const { boxes: existing } = await load(true);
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
    touch();
    return { boxes: source.boxes.length, items: total, photos };
  }

  // ---------- Sicherungsdatei (dasselbe Format wie die Handy-Fassung) ----------
  const MAGIC = 'KARTONS1';
  async function exportBackup(onProgress) {
    const { boxes, items } = await load(true);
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
    configured, api, photoURL, signIn, signOut, lookupProduct, LOCATIONS,
    signedIn: () => !!session, email: () => session?.email || '',
    importData, exportBackup, readBackupFile, localData,
  };
})();
