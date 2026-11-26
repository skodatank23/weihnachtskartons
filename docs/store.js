'use strict';
// Speicher auf dem Handy (IndexedDB). Bietet dieselben Routen wie früher der Server, nur lokal.
// Kartons und Gegenstände liegen zusätzlich im Arbeitsspeicher, Fotos werden erst bei Bedarf geladen.

const Store = (() => {
  const DB_NAME = 'weihnachtskartons';
  let dbp = null;
  const mem = { boxes: [], items: [] };

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('boxes', { keyPath: 'id' });
        db.createObjectStore('items', { keyPath: 'id' });
        db.createObjectStore('photos', { keyPath: 'name' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new Error('Speicher auf dem Handy konnte nicht geöffnet werden.'));
    }).then(async db => {
      const [boxes, items] = await Promise.all([all(db, 'boxes'), all(db, 'items')]);
      mem.boxes = boxes; mem.items = items;
      return db;
    });
    return dbp;
  }
  const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = (db, store) => reqP(db.transaction(store).objectStore(store).getAll());
  async function tx(stores, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(stores, 'readwrite');
      fn(t);
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Speichern abgebrochen. Ist der Handyspeicher voll?'));
    });
  }
  const put = (store, obj) => tx([store], t => t.objectStore(store).put(obj));

  const uid = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');
  const now = () => new Date().toISOString();
  const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const qtyOf = v => Math.max(1, Math.min(9999, parseInt(v, 10) || 1));
  const fail = msg => { throw new Error(msg); };
  const clone = o => JSON.parse(JSON.stringify(o));

  function boxSummary(b) {
    const items = mem.items.filter(i => i.boxId === b.id);
    const cover = items.find(i => i.photos.length);
    return { ...clone(b), itemCount: items.length, cover: cover ? cover.photos[0] : null,
      preview: items.slice(0, 4).map(i => i.name).filter(Boolean) };
  }
  function sortBoxes(a, b) {
    const na = parseFloat(a.number), nb = parseFloat(b.number);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return String(a.number).localeCompare(String(b.number), 'de', { numeric: true });
  }
  const findBox = id => mem.boxes.find(b => b.id === id) || fail('Karton nicht gefunden.');
  const findItem = id => mem.items.find(i => i.id === id) || fail('Gegenstand nicht gefunden.');
  const numberTaken = (number, exceptId) => mem.boxes.some(x => x.id !== exceptId && x.number.toLowerCase() === number.toLowerCase());

  // ---------- Fotos ----------
  async function makeThumb(blob) {
    const bmp = await createImageBitmap(blob);
    const s = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
  }
  const urlCache = new Map();
  async function photoURL(name, size = 'thumb') {
    const key = name + '|' + size;
    if (urlCache.has(key)) return urlCache.get(key);
    const db = await open();
    const rec = await reqP(db.transaction('photos').objectStore('photos').get(name));
    if (!rec) return '';
    const url = URL.createObjectURL(size === 'full' ? rec.full : (rec.thumb || rec.full));
    urlCache.set(key, url);
    return url;
  }
  function forgetPhoto(name) {
    for (const s of ['thumb', 'full']) { const k = name + '|' + s; if (urlCache.has(k)) { URL.revokeObjectURL(urlCache.get(k)); urlCache.delete(k); } }
  }

  // ---------- Routen (wie die frühere Server-API) ----------
  async function api(path, opts = {}) {
    await open();
    const m = opts.method || 'GET', body = opts.json || {};
    const [p, query] = path.split('?');
    const parts = p.split('/').filter(Boolean);

    if (parts[0] === 'boxes' && parts.length === 1) {
      if (m === 'GET') return mem.boxes.slice().sort(sortBoxes).map(boxSummary);
      if (m === 'POST') {
        const number = str(body.number, 20) || fail('Bitte eine Kartonnummer angeben.');
        if (numberTaken(number)) fail(`Karton ${number} gibt es schon.`);
        const box = { id: uid(), number, title: str(body.title, 120), location: str(body.location, 120), note: str(body.note, 2000), createdAt: now() };
        await put('boxes', box); mem.boxes.push(box);
        return boxSummary(box);
      }
    }
    if (parts[0] === 'boxes' && parts.length === 2) {
      const box = findBox(parts[1]);
      if (m === 'GET') {
        const items = mem.items.filter(i => i.boxId === box.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        return { ...boxSummary(box), items: clone(items) };
      }
      if (m === 'PUT') {
        const next = { ...box };
        if (body.number !== undefined) {
          next.number = str(body.number, 20) || fail('Bitte eine Kartonnummer angeben.');
          if (numberTaken(next.number, box.id)) fail(`Karton ${next.number} gibt es schon.`);
        }
        for (const k of ['title', 'location']) if (body[k] !== undefined) next[k] = str(body[k], 120);
        if (body.note !== undefined) next.note = str(body.note, 2000);
        await put('boxes', next); Object.assign(box, next);
        return boxSummary(box);
      }
      if (m === 'DELETE') {
        const items = mem.items.filter(i => i.boxId === box.id);
        await tx(['boxes', 'items', 'photos'], t => {
          t.objectStore('boxes').delete(box.id);
          for (const it of items) { t.objectStore('items').delete(it.id); it.photos.forEach(n => t.objectStore('photos').delete(n)); }
        });
        items.forEach(it => it.photos.forEach(forgetPhoto));
        mem.items = mem.items.filter(i => i.boxId !== box.id);
        mem.boxes = mem.boxes.filter(b => b.id !== box.id);
        return { ok: true };
      }
    }
    if (parts[0] === 'items' && parts.length === 1 && m === 'POST') {
      findBox(body.boxId);
      const item = { id: uid(), boxId: body.boxId, name: str(body.name, 200), note: str(body.note, 2000), qty: qtyOf(body.qty), photos: [], createdAt: now() };
      await put('items', item); mem.items.push(item);
      return clone(item);
    }
    if (parts[0] === 'items' && parts.length >= 2) {
      const item = findItem(parts[1]);
      if (parts.length === 2) {
        if (m === 'GET') return { ...clone(item), box: clone(findBox(item.boxId)) };
        if (m === 'PUT') {
          const next = { ...item, photos: item.photos.slice() };
          if (body.name !== undefined) next.name = str(body.name, 200);
          if (body.note !== undefined) next.note = str(body.note, 2000);
          if (body.qty !== undefined) next.qty = qtyOf(body.qty);
          if (body.boxId !== undefined) { findBox(body.boxId); next.boxId = body.boxId; }
          await put('items', next); Object.assign(item, next);
          return clone(item);
        }
        if (m === 'DELETE') {
          await tx(['items', 'photos'], t => { t.objectStore('items').delete(item.id); item.photos.forEach(n => t.objectStore('photos').delete(n)); });
          item.photos.forEach(forgetPhoto);
          mem.items = mem.items.filter(i => i.id !== item.id);
          return { ok: true };
        }
      }
      if (parts[2] === 'photos' && parts.length === 3 && m === 'POST') {
        const full = opts.blob || fail('Kein Bild.');
        const thumb = await makeThumb(full);
        const name = `${item.id}-${uid()}.jpg`;
        const next = { ...item, photos: [...item.photos, name] };
        await tx(['items', 'photos'], t => { t.objectStore('photos').put({ name, full, thumb }); t.objectStore('items').put(next); });
        Object.assign(item, next);
        return clone(item);
      }
      if (parts[2] === 'photos' && parts.length === 4 && m === 'DELETE') {
        const name = decodeURIComponent(parts[3]);
        if (!item.photos.includes(name)) fail('Foto nicht gefunden.');
        const next = { ...item, photos: item.photos.filter(n => n !== name) };
        await tx(['items', 'photos'], t => { t.objectStore('photos').delete(name); t.objectStore('items').put(next); });
        forgetPhoto(name); Object.assign(item, next);
        return clone(item);
      }
    }
    if (parts[0] === 'search') {
      const q = (new URLSearchParams(query).get('q') || '').trim().toLowerCase();
      if (!q) return { items: [], boxes: [] };
      const words = q.split(/\s+/);
      const hit = text => words.every(w => text.toLowerCase().includes(w));
      const boxById = Object.fromEntries(mem.boxes.map(b => [b.id, b]));
      const items = mem.items.filter(i => hit(`${i.name} ${i.note}`)).map(i => ({ ...clone(i), box: clone(boxById[i.boxId]) })).slice(0, 200);
      const boxes = mem.boxes.filter(b => hit(`${b.number} ${b.title} ${b.location} ${b.note}`)).sort(sortBoxes).map(boxSummary);
      return { items, boxes };
    }
    fail('Unbekannte Anfrage.');
  }

  // ---------- Sicherung: eine Datei mit allen Daten und Fotos ----------
  // Aufbau: "KARTONS1" | 8 Ziffern Länge | JSON (Kartons, Gegenstände, Foto-Liste mit Größen) | Fotos hintereinander
  const MAGIC = 'KARTONS1';
  async function exportBackup(onProgress) {
    const db = await open();
    const photos = await all(db, 'photos');
    const index = []; const blobs = [];
    for (const p of photos) {
      index.push({ name: p.name, full: p.full.size, thumb: p.thumb ? p.thumb.size : 0 });
      blobs.push(p.full); if (p.thumb) blobs.push(p.thumb);
    }
    onProgress && onProgress(photos.length);
    const meta = new TextEncoder().encode(JSON.stringify({ version: 1, exportedAt: now(), boxes: mem.boxes, items: mem.items, photos: index }));
    const len = String(meta.length).padStart(8, '0');
    return new Blob([MAGIC, len, meta, ...blobs], { type: 'application/octet-stream' });
  }
  async function importBackup(file) {
    const head = await file.slice(0, 16).text();
    if (head.slice(0, 8) !== MAGIC) fail('Das ist keine Sicherungsdatei dieser App.');
    const len = parseInt(head.slice(8, 16), 10);
    const meta = JSON.parse(await file.slice(16, 16 + len).text());
    let off = 16 + len;
    // Bestehende Daten ersetzen
    await tx(['boxes', 'items', 'photos'], t => { ['boxes', 'items', 'photos'].forEach(s => t.objectStore(s).clear()); });
    for (const k of urlCache.keys()) URL.revokeObjectURL(urlCache.get(k));
    urlCache.clear();
    await tx(['boxes', 'items'], t => { meta.boxes.forEach(b => t.objectStore('boxes').put(b)); meta.items.forEach(i => t.objectStore('items').put(i)); });
    for (const p of meta.photos) {
      const full = file.slice(off, off + p.full, 'image/jpeg'); off += p.full;
      const thumb = p.thumb ? file.slice(off, off + p.thumb, 'image/jpeg') : null; off += p.thumb;
      // Blob-Ausschnitte einer Datei in echte Blobs kopieren, damit sie unabhängig von der Datei gespeichert werden
      const rec = { name: p.name, full: new Blob([await full.arrayBuffer()], { type: 'image/jpeg' }),
        thumb: thumb ? new Blob([await thumb.arrayBuffer()], { type: 'image/jpeg' }) : null };
      await put('photos', rec);
    }
    mem.boxes = meta.boxes; mem.items = meta.items;
    return { boxes: meta.boxes.length, items: meta.items.length, photos: meta.photos.length };
  }

  async function usage() {
    await open();
    const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
    return { boxes: mem.boxes.length, items: mem.items.length, photos: mem.items.reduce((s, i) => s + i.photos.length, 0),
      used: est ? est.usage : null, quota: est ? est.quota : null, persisted };
  }
  async function persist() {
    if (navigator.storage && navigator.storage.persist) return navigator.storage.persist();
    return false;
  }

  return { api, photoURL, exportBackup, importBackup, usage, persist };
})();
