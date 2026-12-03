'use strict';
// Bereich "Vorrat": einlagern per EAN-Scan mit MHD, Übersicht nach MHD, entnehmen (älteste Packung zuerst).
// Nutzt die Hilfsfunktionen aus app.js (esc, api, toast, photoAttr, shrink, skeletonList).

// ---------- Datum ----------
const DAY = 864e5;
const todayISO = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return toISO(d); };
const toISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDate = s => s ? parseISO(s).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'ohne MHD';
const daysLeft = s => s ? Math.round((parseISO(s) - parseISO(todayISO())) / DAY) : null;
function addTo(iso, { days = 0, months = 0, years = 0 }) {
  const d = parseISO(iso || todayISO());
  if (days) d.setDate(d.getDate() + days);
  if (months || years) { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + months + years * 12); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
  return toISO(d);
}
const openedText = iso => { if (!iso) return ''; const n = -daysLeft(iso); return n <= 0 ? 'heute geöffnet' : n === 1 ? 'seit gestern offen' : `seit ${n} Tagen offen`; };
function status(iso) {
  const n = daysLeft(iso);
  if (n === null) return { cls: 'none', text: 'Ohne MHD' };
  if (n < 0) return { cls: 'expired', text: n === -1 ? 'Seit gestern abgelaufen' : `Seit ${-n} Tagen abgelaufen` };
  if (n === 0) return { cls: 'soon', text: 'Läuft heute ab' };
  if (n <= 7) return { cls: 'soon', text: n === 1 ? 'Noch 1 Tag' : `Noch ${n} Tage` };
  return { cls: 'ok', text: `Bis ${fmtDate(iso)}` };
}

// ---------- GS1 (DataMatrix / GS1-128): GTIN (01) und MHD (15/17) auslesen ----------
function parseGS1(raw) {
  let s = String(raw || '').replace(/^\][A-Za-z]\d/, '');     // Symbologie-Kennung wie "]d2" entfernen
  const GS = '\u001d';
  if (!/^(01|02|10|11|13|15|17|21)\d/.test(s.replace(/^\u001d/, ''))) return null;
  s = s.replace(/^\u001d/, '');
  const fixed = { '00': 18, '01': 14, '02': 14, '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6, '20': 2 };
  const out = {}; let i = 0, guard = 0;
  while (i < s.length && guard++ < 20) {
    const ai = s.slice(i, i + 2);
    if (fixed[ai]) { out[ai] = s.slice(i + 2, i + 2 + fixed[ai]); i += 2 + fixed[ai]; }
    else if (/^(10|21|22|30|37|90|91|92|93|94|95|96|97|98|99)$/.test(ai)) { const end = s.indexOf(GS, i); out[ai] = s.slice(i + 2, end < 0 ? s.length : end); i = end < 0 ? s.length : end + 1; }
    else break;
    if (s[i] === GS) i++;
  }
  if (!out['01'] && !out['17'] && !out['15']) return null;
  const date = v => {
    if (!v || !/^\d{6}$/.test(v)) return null;
    const y = 2000 + +v.slice(0, 2), m = +v.slice(2, 4); let d = +v.slice(4, 6);
    if (m < 1 || m > 12) return null;
    if (d === 0) d = new Date(y, m, 0).getDate();               // "00" = Monatsende
    return toISO(new Date(y, m - 1, d));
  };
  const gtin = out['01'] || out['02'] || '';
  return { ean: gtin.length === 14 && gtin[0] === '0' ? gtin.slice(1) : gtin, bestBefore: date(out['17']) || date(out['15']) };
}
function readCode(raw) {
  const gs1 = parseGS1(raw);
  if (gs1 && gs1.ean) return gs1;
  const digits = String(raw || '').trim();
  return { ean: /^\d{8,14}$/.test(digits) ? digits : digits.slice(0, 64), bestBefore: gs1 ? gs1.bestBefore : null };
}

// ---------- Kamera-Scanner (BarcodeDetector, auf Android-Chrome eingebaut) ----------
const Scanner = (() => {
  let stream = null, timer = null, detector = null;
  const supported = () => 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
  async function start(video, onCode) {
    stop();
    if (!supported()) throw new Error('Dieser Browser kann keine Codes mit der Kamera lesen. Tipp die Nummer unter dem Strichcode ein.');
    const wanted = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'data_matrix', 'qr_code'];
    const formats = (await BarcodeDetector.getSupportedFormats()).filter(f => wanted.includes(f));
    detector = new BarcodeDetector({ formats });
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Kein Zugriff auf die Kamera. Erlaube ihn in den Browser-Einstellungen oder tipp die Nummer ein.' : 'Kamera konnte nicht gestartet werden.'); }
    video.srcObject = stream; await video.play().catch(() => {});
    let last = '', lastAt = 0;
    timer = setInterval(async () => {
      if (!stream || video.readyState < 2) return;
      try {
        const codes = await detector.detect(video);
        if (!codes.length) return;
        const raw = codes[0].rawValue;
        if (raw === last && Date.now() - lastAt < 2500) return;   // denselben Code nicht doppelt zählen
        last = raw; lastAt = Date.now();
        if (navigator.vibrate) navigator.vibrate(60);
        onCode(raw);
      } catch { /* nächstes Bild */ }
    }, 250);
  }
  function stop() {
    clearInterval(timer); timer = null;
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
  return { start, stop, supported };
})();

// ---------- Darstellung ----------
// Katalogbild aus der Einkaufsliste (z. B. „Milch“, auch „Vollmilch“), wenn ein Produkt kein eigenes Foto hat
const catalogImg = name => {
  const c = typeof catalogItem === 'function' ? catalogItem(name) : null;
  return c && typeof SHOP_BILDER !== 'undefined' && SHOP_BILDER.has(shopKey(c.name)) ? `<img ${photoAttr('katalog/' + shopKey(c.name))} alt="">` : '';
};
const productImg = p => p.photo ? `<img ${photoAttr(p.photo)} alt="">` : p.imageUrl ? `<img src="${esc(p.imageUrl)}" alt="" referrerpolicy="no-referrer">` : catalogImg([p.brand, p.name].filter(Boolean).join(' '));
const productLine = p => [p.brand, p.quantity].filter(Boolean).map(esc).join(', ');
const locationChoices = (name, current) => `<fieldset class="segmented"><legend class="visually-hidden">Ort</legend>
  ${Store.LOCATIONS.map(l => `<label><input type="radio" name="${name}" value="${esc(l)}"${l === current ? ' checked' : ''}><span>${esc(l)}</span></label>`).join('')}</fieldset>`;
const lastLocation = () => localStorage.getItem('pantry-location') || 'Vorratskammer';

// Lagerort nach Art des Artikels: Kühlware in den Kühlschrank, TK in die Gefriertruhe, sonst Vorratskammer
function guessLocation(x, fallback = 'Vorratskammer') {
  const cat = x.cat || (typeof catOf === 'function' ? catOf(x.name) : '');
  if (cat === 'Tiefkühl' || /^TK-/.test(x.name)) return 'Gefriertruhe';
  if (cat === 'Milch & Käse' || cat === 'Fleisch & Fisch') return 'Kühlschrank';
  return cat ? 'Vorratskammer' : fallback;
}
// ohne Foto: Anfangsbuchstabe statt leerem Kästchen
const ersatzBild = name => `<span class="ph-initial" aria-hidden="true">${esc(String(name || '?').trim().charAt(0).toUpperCase() || '?')}</span>`;
function inboxImg(x, products) {
  const p = products.find(p => (x.ean && p.ean === x.ean) || p.name.toLowerCase() === x.name.toLowerCase());
  if (p && (p.photo || p.imageUrl)) return productImg(p);
  return catalogImg(x.name) || ersatzBild(x.name);
}

// ---------- Übersicht ----------
async function viewPantry(query) {
  document.title = 'Vorrat';
  const params = new URLSearchParams(query || '');
  const ort = params.get('ort') || '', q = params.get('q') || '';
  app.innerHTML = `<div class="page-head"><div><h1 class="page-title">Vorrat</h1><p class="sub" id="pantry-count">&nbsp;</p></div>
      <div class="actions"><a class="btn" href="#/vorrat/entnehmen">Entnehmen</a><a class="btn btn-primary" href="#/vorrat/neu">Einlagern</a></div></div>
    <div class="pantry-tools"><a class="btn btn-quiet" href="#/vorrat/bon">Kassenbon einlesen</a><a class="btn btn-quiet cook-btn" href="#/vorrat/kochen" id="cook-link" hidden>Was kann ich kochen?</a></div>
    <section class="inbox" id="inbox" hidden></section>
    <div class="pantry-filter">
      <label class="visually-hidden" for="pq">Im Vorrat suchen</label>
      <input id="pq" type="search" placeholder="Im Vorrat suchen, z. B. Nudeln" value="${esc(q)}" autocomplete="off" enterkeyhint="search">
      <nav class="chips" aria-label="Ort">
        ${['', ...Store.LOCATIONS].map(l => `<a class="chip" href="#/vorrat${l ? '?ort=' + encodeURIComponent(l) : ''}"${l === ort ? ' aria-current="true"' : ''}>${l || 'Alle'}</a>`).join('')}
      </nav>
    </div>
    <div id="pantry-list">${skeletonList(4)}</div>
    <p class="pantry-foot"><a href="#/vorrat/bilanz">Monatsbilanz: verbraucht und weggeworfen</a> · <a href="#/vorrat/ausgaben">Ausgaben aus den Kassenbons</a></p>`;
  const { products, items, inbox = [] } = await api('/pantry');
  app.querySelector('#cook-link').hidden = !items.length;
  // Gekauft, noch verräumen: kommt von der Einkaufsliste, sobald dort etwas abgehakt wird
  const inboxEl = app.querySelector('#inbox');
  const INBOX_KURZ = 6;                  // mehr erst auf Wunsch zeigen, damit der Vorrat darunter sichtbar bleibt
  const ORT_IN = { Vorratskammer: 'in die Vorratskammer', Kühlschrank: 'in den Kühlschrank', Gefriertruhe: 'in die Gefriertruhe' };
  let inboxAlle = false, inboxOffen = null;
  // nach üblichem Platz gruppiert; pro Artikel ein Knopf „Einräumen“, alles Weitere hinter „…“
  const renderInbox = () => {
    inboxEl.hidden = !inbox.length;
    if (!inbox.length) { inboxEl.innerHTML = ''; return; }
    const sortiert = Store.LOCATIONS.flatMap(l => inbox.filter(x => guessLocation(x) === l));
    const shown = new Set(inboxAlle ? sortiert : sortiert.slice(0, INBOX_KURZ));
    const zeile = (x, ort) => {
      const offen = inboxOffen === x.id;
      return `<li class="lot inbox-row inbox-item">
        <span class="lot-img">${inboxImg(x, products)}</span>
        <span class="lot-info"><span class="lot-name">${x.qty > 1 ? `${x.qty}× ` : ''}${esc(x.name)}</span>
          <span class="lot-meta">${x.spec ? esc(x.spec) + ' · ' : ''}${esc(shortDate(x.boughtAt))}${x.boughtBy ? `, ${esc(displayName(x.boughtBy))}` : ''}</span></span>
        <span class="inbox-acts">
          <button class="btn btn-sm" type="button" data-quick="${esc(x.id)}" data-ort="${esc(ort)}" aria-label="${esc(x.name)} ${esc(ORT_IN[ort] || ort)} räumen">Einräumen</button>
          <button class="btn btn-sm btn-quiet inbox-mehr" type="button" data-mehr="${esc(x.id)}" aria-expanded="${offen}" aria-label="Weitere Möglichkeiten für ${esc(x.name)}">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button></span>
        ${offen ? `<div class="inbox-anders">
          <span class="inbox-anders-label">Woandershin:</span>
          <span class="inbox-anders-orte">${Store.LOCATIONS.filter(l => l !== ort).map(l => `<button class="btn btn-sm" type="button" data-quick="${esc(x.id)}" data-ort="${esc(l)}">${esc(l)}</button>`).join('')}</span>
          <span class="inbox-links"><a href="#/vorrat/neu?verraeumen=${encodeURIComponent(x.id)}">Scannen, mit MHD</a>
            <button type="button" data-skip="${esc(x.id)}" aria-label="${esc(x.name)} kommt nicht in den Vorrat">Nicht einlagern</button></span></div>` : ''}
      </li>`;
    };
    const gruppen = Store.LOCATIONS.map(l => {
      const alle = inbox.filter(x => guessLocation(x) === l), sicht = alle.filter(x => shown.has(x));
      if (!sicht.length) return '';
      return `<div class="inbox-group"><div class="inbox-group-head"><h3 class="inbox-ort">${esc(l)} <span class="inbox-n">${alle.length}</span></h3>
          ${alle.length > 1 ? `<button class="btn btn-quiet btn-sm" type="button" data-group="${esc(l)}">Alle ${esc(ORT_IN[l] || l)}</button>` : ''}</div>
        <ul class="lot-list">${sicht.map(x => zeile(x, l)).join('')}</ul></div>`;
    }).join('');
    inboxEl.innerHTML = `<div class="inbox-head"><h2 class="section-title">Noch verräumen <span class="count">${inbox.length}</span></h2>
        ${inbox.length > 1 ? '<button class="btn btn-primary btn-sm" type="button" data-all>Alle einräumen</button>' : ''}</div>
      ${gruppen}
      ${inbox.length > INBOX_KURZ ? `<button class="btn btn-quiet btn-sm inbox-more" type="button" data-more>${inboxAlle ? 'Weniger zeigen' : `Alle ${inbox.length} zeigen`}</button>` : ''}`;
  };
  renderInbox();
  // mehrere auf einmal an ihren üblichen Platz (MHD wird geschätzt und lässt sich an der Packung nachtragen)
  const einraeumen = async (liste, knopf) => {
    knopf.disabled = true;
    const done = [];
    try {
      for (const x of liste) done.push({ x, r: await api(`/pantry/inbox/${encodeURIComponent(x.id)}/store`, { method: 'POST', json: { location: guessLocation(x) } }) });
    } catch (err) { toast(err.message, true); }
    toast(`${done.length} Artikel eingeräumt`, false, async () => {
      for (const { x, r } of done) await api('/pantry/inbox/restore', { method: 'POST', json: { entry: x, lot: r.lot.id, qty: r.lot.qty } });
      viewPantry(query);
    });
    viewPantry(query);
  };
  inboxEl.addEventListener('click', async e => {
    if (e.target.closest('[data-more]')) { inboxAlle = !inboxAlle; renderInbox(); return; }
    const mehr = e.target.closest('[data-mehr]');
    if (mehr) {
      inboxOffen = inboxOffen === mehr.dataset.mehr ? null : mehr.dataset.mehr;
      renderInbox();
      inboxEl.querySelector(`[data-mehr="${CSS.escape(mehr.dataset.mehr)}"]`)?.focus();
      return;
    }
    const all = e.target.closest('[data-all]');
    if (all) { await einraeumen(inbox.slice(), all); return; }
    const grp = e.target.closest('[data-group]');
    if (grp) { await einraeumen(inbox.filter(x => guessLocation(x) === grp.dataset.group), grp); return; }
    const q = e.target.closest('[data-quick]');
    if (q) {        // ein Tipp: einlagern ohne Scan und ohne MHD
      const x = inbox.find(i => i.id === q.dataset.quick); if (!x) return;
      q.disabled = true;
      try {
        const r = await api(`/pantry/inbox/${encodeURIComponent(x.id)}/store`, { method: 'POST', json: { location: q.dataset.ort || guessLocation(x) } });
        toast(`${x.name} eingeräumt (${q.dataset.ort || guessLocation(x)})`, false, async () => {
          await api('/pantry/inbox/restore', { method: 'POST', json: { entry: x, lot: r.lot.id, qty: r.lot.qty } }); viewPantry(query);
        });
        viewPantry(query);
      } catch (err) { toast(err.message, true); q.disabled = false; }
      return;
    }
    const b = e.target.closest('[data-skip]'); if (!b) return;
    const i = inbox.findIndex(x => x.id === b.dataset.skip); if (i < 0) return;
    const [x] = inbox.splice(i, 1); renderInbox();
    try {
      await api('/pantry/inbox/' + encodeURIComponent(x.id), { method: 'DELETE' });
      toast(`${x.name} erledigt`, false, async () => { await api('/pantry/inbox/restore', { method: 'POST', json: { entry: x } }); viewPantry(query); });
    }
    catch (err) { inbox.splice(i, 0, x); renderInbox(); toast(err.message, true); }
  });
  const byEan = Object.fromEntries(products.map(p => [p.ean, p]));
  const listEl = app.querySelector('#pantry-list');
  const pantryOffen = new Set();        // aufgeklappte Produkte (Packungen einzeln sehen)
  const render = () => {
    const term = app.querySelector('#pq').value.trim().toLowerCase();
    const words = term.split(/\s+/).filter(Boolean);
    const rows = items.filter(it => (!ort || it.location === ort) && byEan[it.ean] &&
      words.every(w => `${byEan[it.ean].name} ${byEan[it.ean].brand} ${it.ean}`.toLowerCase().includes(w)));
    const expired = rows.filter(r => daysLeft(r.bestBefore) !== null && daysLeft(r.bestBefore) < 0).length;
    const soon = rows.filter(r => { const n = daysLeft(r.bestBefore); return n !== null && n >= 0 && n <= 7; }).length;
    const total = rows.reduce((s, r) => s + r.qty, 0);
    app.querySelector('#pantry-count').textContent = items.length
      ? `${total} ${total === 1 ? 'Packung' : 'Packungen'}${expired ? `, ${expired} abgelaufen` : ''}${soon ? `, ${soon} bald fällig` : ''}` : '';
    if (!items.length) {
      listEl.innerHTML = `<div class="state"><h2>Der Vorrat ist noch leer</h2><p>Scanne den Strichcode einer Packung, trag das Mindesthaltbarkeitsdatum ein, fertig. Die App kennt die meisten Produkte schon.</p>
        <a class="btn btn-primary" href="#/vorrat/neu">Erste Packung einlagern</a></div>`;
      return;
    }
    if (!rows.length) { listEl.innerHTML = `<div class="state"><h2>Nichts gefunden</h2><p>${term ? `Nichts passt zu „${esc(term)}“` : 'An diesem Ort ist nichts eingelagert'}.</p></div>`; return; }
    // gleiches Produkt = eine Zeile; die Packung mit dem frühesten MHD bestimmt Hinweis und Knopf
    const gruppen = [], nachEan = new Map();
    for (const it of rows) {
      let g = nachEan.get(it.ean);
      if (!g) { g = { ean: it.ean, p: byEan[it.ean], lots: [] }; nachEan.set(it.ean, g); gruppen.push(g); }
      g.lots.push(it);
    }
    for (const g of gruppen) g.lots.sort((a, b) => (a.bestBefore || '9999').localeCompare(b.bestBefore || '9999'));
    listEl.innerHTML = `<ul class="lot-list">${gruppen.map(g => {
      const { p, lots } = g, first = lots[0], st = status(first.bestBefore);
      const qty = lots.reduce((s, l) => s + l.qty, 0), mehrere = lots.length > 1, offen = pantryOffen.has(g.ean);
      const orte = [...new Set(lots.map(l => l.location || 'Ort offen'))].map(esc).join(', ');
      const geoeffnet = lots.find(l => l.openedAt);
      const inhalt = `<span class="lot-img">${productImg(p) || ersatzBild(p.name)}</span>
          <span class="lot-info"><span class="lot-name">${qty > 1 ? `${qty}× ` : ''}${esc(p.name)}</span>
            <span class="lot-meta">${productLine(p) ? productLine(p) + '. ' : ''}${orte}${mehrere ? ` · ${lots.length} Packungen` : ''}</span>
            ${st.cls !== 'none' || geoeffnet ? `<span class="badges">${st.cls !== 'none' ? `<span class="badge ${st.cls}">${st.text}</span>` : ''}${geoeffnet ? `<span class="badge opened">${openedText(geoeffnet.openedAt)}</span>` : ''}</span>` : ''}</span>`;
      return `<li class="lot ${st.cls}">
        ${mehrere
          ? `<button class="lot-main" type="button" data-open="${esc(g.ean)}" aria-expanded="${offen}">${inhalt}
              <span class="lot-more" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></button>`
          : `<a class="lot-main" href="#/vorrat/posten/${first.id}">${inhalt}<span></span></a>`}
        ${st.cls === 'expired'
          ? `<button class="btn btn-sm lot-take" type="button" data-take="${first.id}" data-kind="wasted" aria-label="Eine Packung ${esc(p.name)} wegwerfen">Wegwerfen</button>`
          : `<button class="btn btn-sm lot-take" type="button" data-take="${first.id}" aria-label="Eine Packung ${esc(p.name)} entnehmen">1 nehmen</button>`}
        ${mehrere && offen ? `<ul class="lot-sub">${lots.map(l => { const s = status(l.bestBefore); return `<li><a href="#/vorrat/posten/${l.id}">
            <span class="lot-sub-qty">${l.qty}×</span><span>${l.location ? esc(l.location) : 'Ort offen'}</span>
            ${s.cls !== 'none' ? `<span class="badge ${s.cls}">${s.text}</span>` : '<span class="lot-meta">ohne MHD</span>'}${l.openedAt ? `<span class="badge opened">${openedText(l.openedAt)}</span>` : ''}</a></li>`; }).join('')}</ul>` : ''}
      </li>`;
    }).join('')}</ul>`;
  };
  render();
  let t;
  app.querySelector('#pq').addEventListener('input', e => {
    clearTimeout(t);
    t = setTimeout(() => {
      const p = new URLSearchParams(); if (ort) p.set('ort', ort); if (e.target.value.trim()) p.set('q', e.target.value.trim());
      history.replaceState(null, '', '#/vorrat' + (p.toString() ? '?' + p : '')); render();
    }, 150);
  });
  listEl.addEventListener('click', async e => {
    const auf = e.target.closest('[data-open]');
    if (auf) {
      const k = auf.dataset.open; pantryOffen.has(k) ? pantryOffen.delete(k) : pantryOffen.add(k);
      render(); listEl.querySelector(`[data-open="${CSS.escape(k)}"]`)?.focus(); return;
    }
    const b = e.target.closest('[data-take]'); if (!b) return;
    b.disabled = true;
    try {
      const lot = await api('/pantry/take', { method: 'POST', json: { id: b.dataset.take, kind: b.dataset.kind || 'used' } });
      const it = items.find(i => i.id === lot.id);
      if (lot.qty === 0) items.splice(items.indexOf(it), 1); else it.qty = lot.qty;
      const before = items.find(i => i.id === lot.id) || { ...lot };
      const rest = items.filter(i => i.ean === lot.ean).reduce((s, i) => s + i.qty, 0);     // über alle Packungen des Produkts
      toast(`${byEan[lot.ean].name} ${b.dataset.kind === 'wasted' ? 'weggeworfen' : 'entnommen'}${rest ? `, noch ${rest}` : ', alle aufgebraucht'}`, false, async () => {
        await api('/pantry/untake', { method: 'POST', json: { lot: { ...before, ...lot } } }); viewPantry(query);
      });
      render();
    } catch (err) { toast(err.message, true); b.disabled = false; }
  });
}

// ---------- Was kann ich kochen? ----------
// Der Server schickt den Bestand an Claude (über den n8n-Workflow wie bei der Taktik-App) und liefert Gerichte zurück.
async function viewCook() {
  document.title = 'Was kann ich kochen?';
  const saved = JSON.parse(localStorage.getItem('cook-prefs') || '{}');
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">Was kann ich kochen?</h1>
      <p class="sub">Vorschläge aus allem, was in Vorratskammer, Kühlschrank und Gefriertruhe liegt. Was bald abläuft, kommt zuerst dran.</p></div></div>
    <form class="form cook-form" id="cook-form">
      <div class="form-row">
        <label class="field" ><span>Personen</span><input type="number" name="personen" min="1" max="12" inputmode="numeric" value="${saved.personen || 3}"></label>
        <label class="check"><input type="checkbox" name="schnell"${saved.schnell ? ' checked' : ''}> Schnell (bis 30 Min.)</label>
        <label class="check"><input type="checkbox" name="vegetarisch"${saved.vegetarisch ? ' checked' : ''}> Vegetarisch</label>
      </div>
      <label class="field"><span>Worauf habt ihr Lust? (optional)</span><input type="text" name="wunsch" maxlength="200" placeholder="z. B. etwas Warmes, Pasta, für die Brotdose"></label>
      <div class="actions"><button class="btn btn-primary" type="submit">Vorschläge holen</button></div>
    </form>
    <section class="cook-stock" id="cook-stock">${skeletonList(2)}</section>
    <div id="cook-out" aria-live="polite"></div>`;
  const form = app.querySelector('#cook-form'), outEl = app.querySelector('#cook-out');
  // Alles, was da ist: je Produkt zusammengefasst, bald Ablaufendes zuerst. Antippen = für die Vorschläge ab-/anwählen.
  const stockEl = app.querySelector('#cook-stock');
  const { products, items } = await api('/pantry');
  const byEan = Object.fromEntries(products.map(p => [p.ean, p]));
  const stock = Object.values(items.reduce((acc, it) => {
    const p = byEan[it.ean]; if (!p) return acc;
    const a = acc[it.ean] ??= { ean: it.ean, p, qty: 0, mhd: null };
    a.qty += it.qty; if (it.bestBefore && (!a.mhd || it.bestBefore < a.mhd)) a.mhd = it.bestBefore;
    return acc;
  }, {})).sort((a, b) => (a.mhd || '9999') .localeCompare(b.mhd || '9999') || a.p.name.localeCompare(b.p.name, 'de'));
  const off = new Set();
  const renderStock = () => {
    if (!stock.length) { stockEl.innerHTML = `<div class="state"><h2>Der Vorrat ist leer</h2><p>Erst einlagern, dann kommen hier die Vorschläge.</p></div>`; form.querySelector('[type=submit]').disabled = true; return; }
    const n = stock.length - off.size;
    stockEl.innerHTML = `<h2 class="section-title">Das habt ihr da <span class="lot-meta">${n} von ${stock.length} ausgewählt. Antippen zum Abwählen.</span></h2>
      <ul class="stock-grid">${stock.map(s => { const st = status(s.mhd); return `<li><button class="stock-item${off.has(s.ean) ? ' off' : ''}" type="button" data-ean="${esc(s.ean)}" aria-pressed="${!off.has(s.ean)}">
        <span class="lot-img">${productImg(s.p) || ersatzBild(s.p.name)}</span>
        <span class="stock-info"><span class="lot-name">${s.qty > 1 ? s.qty + '× ' : ''}${esc(s.p.name)}</span>${s.mhd ? `<span class="badge ${st.cls}">${st.text}</span>` : ''}</span>
      </button></li>`; }).join('')}</ul>`;
    form.querySelector('[type=submit]').disabled = n === 0;
  };
  renderStock();
  stockEl.addEventListener('click', e => {
    const b = e.target.closest('[data-ean]'); if (!b) return;
    off.has(b.dataset.ean) ? off.delete(b.dataset.ean) : off.add(b.dataset.ean); renderStock();
  });
  let dishes = [];
  // Gekocht: verwendete Packungen bestätigen und ausbuchen. Fehlendes: auf die gemeinsame Einkaufsliste.
  outEl.addEventListener('click', async e => {
    const c = e.target.closest('[data-cooked]'), sh = e.target.closest('[data-shop]'), go = e.target.closest('[data-book]'), st = e.target.closest('[data-step]');
    if (c) {
      const gi = +c.dataset.cooked, g = dishes[gi], box = outEl.querySelector('#confirm-' + gi);
      if (!box.hidden) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = g.verbrauch.length ? `<p>Welche Packungen sind jetzt aufgebraucht? Angebrochenes bleibt im Vorrat.</p>
        <ul class="step-list">${g.verbrauch.map(v => `<li data-ean="${esc(v.ean)}" data-max="${v.stock}"><span>${esc(v.name)}</span>
          <span class="stepper"><button class="btn btn-quiet" type="button" data-step="-1" aria-label="Eine weniger">−</button><output>${v.n}</output><button class="btn btn-quiet" type="button" data-step="1" aria-label="Eine mehr">+</button></span>
          <span class="lot-meta">von ${v.stock}</span></li>`).join('')}</ul>
        <div class="actions"><button class="btn btn-primary" type="button" data-book="${gi}">Aus dem Vorrat ausbuchen</button></div>`
        : '<p>Für dieses Gericht wird keine ganze Packung aufgebraucht. Im Vorrat ändert sich nichts.</p>';
    } else if (st) {
      const li = st.closest('li'), out = li.querySelector('output');
      out.textContent = Math.max(0, Math.min(+li.dataset.max, +out.textContent + +st.dataset.step));
    } else if (go) {
      const box = outEl.querySelector('#confirm-' + go.dataset.book);
      const items = [...box.querySelectorAll('li[data-ean]')].map(li => ({ ean: li.dataset.ean, n: +li.querySelector('output').textContent })).filter(x => x.n > 0);
      go.disabled = true;
      try {
        const r = await api('/pantry/cooked', { method: 'POST', json: { items } });
        box.innerHTML = `<p>${r.taken ? `${r.taken} ${r.taken === 1 ? 'Packung' : 'Packungen'} ausgebucht. Guten Appetit!` : 'Nichts ausgebucht. Guten Appetit!'}</p>`;
      } catch (err) { toast(err.message, true); go.disabled = false; }
    } else if (sh) {
      const g = dishes[+sh.dataset.shop]; sh.disabled = true;
      try {
        await api('/shop', { method: 'POST', json: { items: g.fehlt.map(name => ({ name, spec: `für ${g.titel}`.slice(0, 80) })) } });
        sh.textContent = 'Steht auf der Einkaufsliste'; toast(`${g.fehlt.length} ${g.fehlt.length === 1 ? 'Sache' : 'Sachen'} auf der Einkaufsliste`);
      } catch (err) { toast(err.message, true); sh.disabled = false; }
    }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(form);
    const prefs = { personen: +f.get('personen') || 3, schnell: f.has('schnell'), vegetarisch: f.has('vegetarisch') };
    localStorage.setItem('cook-prefs', JSON.stringify(prefs));
    const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = 'Claude überlegt …';
    outEl.innerHTML = skeletonList(3);
    try {
      const eans = off.size ? stock.filter(s => !off.has(s.ean)).map(s => s.ean) : undefined;
      const r = await api('/pantry/kochen', { method: 'POST', json: { ...prefs, wunsch: f.get('wunsch') || '', eans } });
      dishes = r.gerichte;
      outEl.innerHTML = `<ul class="cook-list">${r.gerichte.map((g, gi) => `<li class="cook">
          <h2>${esc(g.titel)}</h2>
          <p class="lot-meta">${g.dauer ? `ca. ${g.dauer} Min.` : ''}${g.vegetarisch ? `${g.dauer ? ' · ' : ''}vegetarisch` : ''}</p>
          ${g.baldAblaufend.length ? `<p><span class="badge soon">Verbraucht bald Ablaufendes: ${g.baldAblaufend.map(esc).join(', ')}</span></p>` : ''}
          <div class="cook-cols"><div><h3>Aus dem Vorrat</h3><ul>${g.zutaten.map(z => `<li>${esc(z)}</li>`).join('')}</ul></div>
          <div><h3>Fehlt noch</h3>${g.fehlt.length ? `<ul>${g.fehlt.map(z => `<li>${esc(z)}</li>`).join('')}</ul>` : '<p class="lot-meta">Nichts, alles da.</p>'}</div></div>
          <details><summary>So geht’s</summary><ol>${g.schritte.map(s => `<li>${esc(s)}</li>`).join('')}</ol></details>
          <div class="actions cook-actions">
            <button class="btn btn-primary" type="button" data-cooked="${gi}">Gekocht!</button>
            ${g.fehlt.length ? `<button class="btn" type="button" data-shop="${gi}">Fehlendes auf die Einkaufsliste</button>` : ''}
          </div>
          <div class="cook-confirm" id="confirm-${gi}" hidden></div>
        </li>`).join('')}</ul>
        ${r.tipp ? `<p class="sub">${esc(r.tipp)}</p>` : ''}
        <p class="field-hint">Vorschläge einer KI. Bei abgelaufenen Lebensmitteln vorher anschauen und riechen.</p>`;
    } catch (err) {
      outEl.innerHTML = `<div class="state"><h2>Gerade keine Vorschläge</h2><p>${esc(err.message)}</p></div>`;
    } finally { btn.disabled = false; btn.textContent = 'Neue Vorschläge holen'; }
  });
}

// ---------- Monatsbilanz ----------
async function viewBalance() {
  document.title = 'Monatsbilanz';
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">Monatsbilanz</h1>
      <p class="sub">Was aus dem Vorrat verbraucht und was weggeworfen wurde, gezählt in Packungen.</p></div></div>
    <div id="bal">${skeletonList(3)}</div>`;
  const months = await api('/pantry/bilanz');
  const el = app.querySelector('#bal');
  if (!months.some(m => m.used || m.wasted)) {
    el.innerHTML = `<div class="state"><h2>Noch keine Zahlen</h2><p>Sobald ihr Packungen entnehmt, kocht oder wegwerft, erscheint hier die Bilanz für jeden Monat.</p></div>`;
    return;
  }
  const name = k => new Date(k + '-01T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  el.innerHTML = `<ul class="bal-list">${months.map(m => {
    const total = m.used + m.wasted, share = total ? Math.round(m.wasted / total * 100) : 0;
    return `<li class="bal">
      <div class="bal-head"><h2>${name(m.month)}</h2><span class="lot-meta">${total ? `${share} % weggeworfen` : 'nichts erfasst'}</span></div>
      ${total ? `<div class="bal-bar" role="img" aria-label="${m.used} verbraucht, ${m.wasted} weggeworfen"><span class="bal-used" style="flex-grow:${m.used}"></span><span class="bal-wasted" style="flex-grow:${m.wasted}"></span></div>
      <p class="bal-nums"><span><b>${m.used}</b> verbraucht</span><span><b>${m.wasted}</b> weggeworfen</span></p>
      ${m.wastedItems.length ? `<p class="lot-meta">Weggeworfen: ${m.wastedItems.slice(0, 6).map(w => `${esc(w.name)}${w.qty > 1 ? ` (${w.qty}×)` : ''}`).join(', ')}</p>` : ''}` : ''}
    </li>`;
  }).join('')}</ul>`;
}

// ---------- Ausgaben (aus den gespeicherten Kassenbons) ----------
async function viewSpending() {
  document.title = 'Ausgaben';
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">Ausgaben</h1>
      <p class="sub">Was auf den Kassenbons stand, die ihr übernommen habt. Das Foto vom Bon wird nicht gespeichert.</p></div>
      <div class="actions"><a class="btn btn-sm" href="#/vorrat/bon">Bon scannen</a></div></div>
    <div id="spend">${skeletonList(3)}</div>`;
  const months = await api('/pantry/ausgaben');
  const el = app.querySelector('#spend');
  if (!months.some(m => m.bons)) {
    el.innerHTML = `<div class="state"><h2>Noch keine Bons</h2><p>Fotografiert nach dem Einkauf den Kassenbon. Danach seht ihr hier, wie viel ihr pro Monat ausgebt und wo.</p><a class="btn btn-primary" href="#/vorrat/bon">Bon scannen</a></div>`;
    return;
  }
  const eur = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const name = k => new Date(k + '-01T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const max = Math.max(...months.map(m => m.summe), 1);
  el.innerHTML = `<ul class="bal-list">${months.map(m => `<li class="bal">
    <div class="bal-head"><h2>${name(m.month)}</h2><span class="lot-meta">${m.bons ? `${m.bons} ${m.bons === 1 ? 'Einkauf' : 'Einkäufe'}` : 'kein Bon'}</span></div>
    ${m.bons ? `<div class="bal-bar" role="img" aria-label="${eur(m.summe)}"><span class="bal-used" style="flex-grow:${m.summe}"></span><span style="flex-grow:${Math.max(0, max - m.summe)}"></span></div>
    <p class="bal-nums"><span><b>${eur(m.summe)}</b> ausgegeben</span><span>Ø ${eur(m.summe / m.bons)} pro Einkauf</span></p>
    ${m.laeden.length ? `<p class="lot-meta">Geschäfte: ${m.laeden.slice(0, 4).map(l => `${esc(l.name)} ${eur(l.summe)}`).join(' · ')}</p>` : ''}
    ${m.artikel.length ? `<p class="lot-meta">Teuerste Posten: ${m.artikel.map(a => `${esc(a.name)} ${eur(a.summe)}`).join(' · ')}</p>` : ''}` : ''}
  </li>`).join('')}</ul>`;
}

// ---------- Einlagern / Entnehmen mit Scanner ----------
async function viewPantryScan(mode, query) {
  const take = mode === 'out';
  const inboxId = new URLSearchParams(query || '').get('verraeumen');
  const pantry = inboxId ? await api('/pantry') : null;
  const entry = pantry ? (pantry.inbox || []).find(x => x.id === inboxId) : null;
  // „Ohne Scannen“: gleich das Formular, ohne Kamera. Gibt es den Artikel schon (gleicher Name), wird er wiederverwendet.
  const noScan = !!entry && new URLSearchParams(query || '').get('ohne') === '1';
  const sameProduct = entry ? pantry.products.find(p => p.ean === entry.ean || p.name.toLowerCase() === entry.name.toLowerCase()) : null;
  document.title = take ? 'Entnehmen' : 'Einlagern';
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">${take ? 'Entnehmen' : 'Einlagern'}</h1>
      <p class="sub">${take ? 'Scanne die Packung. Die mit dem ältesten MHD wird ausgebucht.' : entry ? `Verräumen: <strong>${entry.qty > 1 ? entry.qty + '× ' : ''}${esc(entry.name)}</strong>.${noScan ? '' : ' Scanne den Strichcode der Packung.'}` : 'Scanne den Strichcode der Packung.'}</p></div></div>
    <div class="scan-area" id="scan-area">
      <div class="scan-view"><video id="cam" playsinline muted></video><span class="scan-frame" aria-hidden="true"></span>
        <p class="scan-msg" id="scan-msg">Kamera wird gestartet …</p></div>
      <form class="scan-manual" id="manual" novalidate>
        <label class="field"><span>Oder Nummer unter dem Strichcode eintippen</span>
          <span class="inline"><input type="text" name="code" inputmode="numeric" autocomplete="off" maxlength="64" placeholder="z. B. 4008400401621"><button class="btn" type="submit">Weiter</button></span></label>
      </form>
      ${take ? '' : '<button class="btn btn-quiet" type="button" id="no-code">Etwas ohne Strichcode einlagern</button>'}
    </div>
    <div id="step"></div>`;
  const video = app.querySelector('#cam'), msg = app.querySelector('#scan-msg'), step = app.querySelector('#step');
  let busy = false, lastEan = '', lastAt = 0;
  const handle = async raw => {
    if (busy) return;
    const code = readCode(raw);
    if (!code.ean) return;
    // dieselbe Packung noch im Bild: nicht doppelt einlagern (bewusst nochmal: nach 4 Sekunden)
    if (!take && code.ean === lastEan && Date.now() - lastAt < 4000) return;
    busy = true; lastEan = code.ean; lastAt = Date.now();
    try {
      if (take) await takeByCode(code.ean);
      else if (!(await quickStore(code))) await showStoreForm(code, step, () => { busy = false; }, entry, true);
    } catch (err) { toast(err.message, true); busy = false; }
    if (take) busy = false;
  };
  if (noScan) {          // ohne Kamera direkt zum Formular
    app.querySelector('#scan-area').hidden = true;
    busy = true; showStoreForm({ ean: sameProduct ? sameProduct.ean : '', bestBefore: null }, step, () => { busy = false; }, entry);
    return;
  }
  const startCam = () => Scanner.start(video, handle).then(() => { msg.textContent = 'Strichcode ins Bild halten'; })
    .catch(err => { msg.textContent = err.message; app.querySelector('.scan-view').classList.add('off'); });
  startCam();
  app.querySelector('#manual').addEventListener('submit', e => {
    e.preventDefault(); const v = e.target.elements.code.value.trim(); if (!v) return;
    e.target.elements.code.value = ''; busy = false; lastEan = ''; handle(v);
  });
  const nc = app.querySelector('#no-code');
  if (nc) nc.addEventListener('click', () => { busy = true; showStoreForm({ ean: '', bestBefore: null }, step, () => { busy = false; }, entry); });

  // Sofort einlagern: bekanntes oder bei Open Food Facts gefundenes Produkt, ohne Formular.
  // MHD, Marke, Ort und Menge lassen sich danach an der Packung ändern. Gibt false zurück, wenn der Code ganz unbekannt ist.
  async function quickStore(code) {
    step.innerHTML = `<div class="progress" role="status">Suche Produkt …</div>`;
    const known = await api('/pantry/products/' + encodeURIComponent(code.ean));
    let product = known;
    if (!product) {
      const found = await Store.lookupProduct(code.ean);
      // Unbekannter Code: nie still einen Namen erfinden (früher wurde hier der Name des Eintrags genommen –
      // dann hieß jede unbekannte Packung z. B. „Eier“). Stattdessen das Formular zeigen, Name vorgeschlagen.
      if (!found?.name) { step.innerHTML = ''; return false; }
      product = await api('/pantry/products', { method: 'POST', json: { ean: code.ean, name: found.name, brand: found.brand || '', quantity: found.quantity || '', imageUrl: found.imageUrl || '' } });
    }
    const lot = await api('/pantry/items', { method: 'POST', json: { ean: product.ean, bestBefore: code.bestBefore || null, qty: entry ? entry.qty || 1 : 1, location: '', inbox: entry ? entry.id : undefined } });
    showStored(product, lot);
    return true;
  }
  function showStored(product, lot) {
    step.innerHTML = `<div class="stored" role="status">
      <span class="lot-img">${productImg(product)}</span>
      <div><p class="lot-name">${lot.qty > 1 ? lot.qty + '× ' : ''}${esc(product.name)} eingelagert</p>
        <p class="lot-meta">${lot.location ? esc(lot.location) + ', ' : ''}${lot.bestBefore ? `MHD ${fmtDate(lot.bestBefore)}` : 'ohne MHD'}</p></div>
      <a class="btn" href="#/vorrat/posten/${encodeURIComponent(lot.id)}">Bearbeiten</a>
    </div>${entry ? '' : '<p class="field-hint">Nächste Packung einfach scannen.</p>'}`;
    toast(`${product.name} eingelagert`, false, async () => {
      if (entry) await api('/pantry/inbox/restore', { method: 'POST', json: { entry, lot: lot.id, qty: lot.qty } });
      else await api('/pantry/remove', { method: 'POST', json: { id: lot.id, kind: 'undo' } });
      step.innerHTML = '';
    });
    if (entry) { setTimeout(() => { if (location.hash.includes('verraeumen')) location.hash = '#/vorrat'; }, 1800); return; }
    setTimeout(() => { busy = false; }, 1500);        // kurze Pause, damit dieselbe Packung nicht doppelt zählt
  }

  async function takeByCode(ean) {
    const p = await api('/pantry/products/' + encodeURIComponent(ean));
    if (!p || !p.items.length) { toast(p ? `${p.name} ist nicht mehr im Vorrat.` : 'Diese Packung ist nicht im Vorrat.', true); return; }
    const lot = await api('/pantry/take', { method: 'POST', json: { ean } });
    const left = p.items.reduce((s, i) => s + i.qty, 0) - 1;
    toast(`${p.name} (MHD ${fmtDate(lot.bestBefore)}) entnommen${left ? `, noch ${left}` : ', alle aufgebraucht'}`);
  }
}

async function showStoreForm(code, step, done, entry = null, minimal = false) {
  step.innerHTML = `<div class="progress" role="status">Suche Produkt …</div>`;
  step.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const known = code.ean ? await api('/pantry/products/' + encodeURIComponent(code.ean)) : null;
  const found = known || (code.ean ? await Store.lookupProduct(code.ean) : null);
  const p = found || { ean: code.ean, name: entry ? entry.name : '', brand: '', quantity: '', imageUrl: '', photo: '' };
  // MHD-Vorschlag: gleicher Abstand wie beim letzten Einlagern dieses Artikels
  let suggestion = null;
  const last = known && known.items.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (last && last.bestBefore) {
    const span = Math.round((parseISO(last.bestBefore) - parseISO(last.createdAt.slice(0, 10))) / DAY);
    if (span > 0) suggestion = addTo(todayISO(), { days: span });
  }
  const mhd = code.bestBefore || '';
  step.innerHTML = `<form class="store-form" id="store" novalidate>
    <div class="product-card">
      <span class="lot-img big" id="pimg">${productImg(p)}</span>
      <div class="product-fields">
        ${known ? `<p class="lot-name">${esc(p.name)}</p><p class="lot-meta">${productLine(p)}</p>`
          : `<p class="sub">${found ? 'Gefunden bei Open Food Facts. Passt alles?'
            : code.ean && entry ? `Diesen Strichcode kennt die App noch nicht. Ist das wirklich <strong>${esc(entry.name)}</strong>? Sonst den Namen ändern – die App merkt sich den Code dann unter diesem Namen.`
            : code.ean ? 'Unbekannter Artikel. Einmal anlegen, danach erkennt die App ihn wieder.' : 'Artikel ohne Strichcode anlegen.'}</p>
          <label class="field"><span>Name</span><input type="text" name="name" maxlength="200" required value="${esc(p.name)}" placeholder="z. B. Spaghetti"></label>
          <div class="form-row"><label class="field"><span>Marke (optional)</span><input type="text" name="brand" maxlength="120" value="${esc(p.brand)}"></label>
            <label class="field"><span>Füllmenge</span><input type="text" name="quantity" maxlength="60" value="${esc(p.quantity)}" placeholder="500 g"></label></div>
          <label class="btn btn-quiet file-btn">Eigenes Foto<input type="file" accept="image/*" capture="environment" name="photo"></label>`}
      </div>
    </div>
    ${minimal ? '<details class="more"><summary>MHD, Menge und Ort (optional)</summary>' : ''}
    <label class="field"><span>Mindesthaltbar bis</span><input type="date" name="bestBefore" value="${mhd}" min="2000-01-01"></label>
    <div class="chips" role="group" aria-label="MHD schnell wählen">
      <button class="chip" type="button" data-add="days:7">+1 Woche</button>
      <button class="chip" type="button" data-add="months:1">+1 Monat</button>
      <button class="chip" type="button" data-add="years:1">+1 Jahr</button>
      ${suggestion ? `<button class="chip" type="button" data-set="${suggestion}">Wie letztes Mal: ${fmtDate(suggestion)}</button>` : ''}
    </div>
    ${code.bestBefore ? '<p class="field-hint">MHD aus dem Code übernommen.</p>' : ''}
    <label class="field" style="max-width: 10rem"><span>Menge</span><input type="number" name="qty" min="1" max="9999" inputmode="numeric" value="${entry ? entry.qty || 1 : 1}"></label>
    <div class="field"><span>Wo kommt es hin?</span>${locationChoices('location', lastLocation())}</div>
    ${minimal ? '</details>' : ''}
    <p class="field-hint" id="store-error" role="alert" hidden></p>
    <div class="actions"><button class="btn btn-primary" type="submit">Einlagern</button><button class="btn btn-quiet" type="button" id="cancel">Abbrechen</button></div>
  </form>`;
  const form = step.querySelector('#store');
  const dateIn = form.elements.bestBefore;
  form.addEventListener('click', e => {
    const a = e.target.closest('[data-add]'), s = e.target.closest('[data-set]');
    if (a) { const [k, n] = a.dataset.add.split(':'); dateIn.value = addTo(todayISO(), { [k]: +n }); }
    if (s) dateIn.value = s.dataset.set;
  });
  let photo = null;
  if (form.elements.photo) form.elements.photo.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { photo = await shrink(f, 1200); step.querySelector('#pimg').innerHTML = `<img src="${URL.createObjectURL(photo)}" alt="">`; }
    catch (err) { toast(err.message, true); }
  });
  form.querySelector('#cancel').addEventListener('click', () => { step.innerHTML = ''; done(); if (entry) location.hash = '#/vorrat'; });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const errEl = form.querySelector('#store-error');
    if (!known && !(f.name || '').trim()) { errEl.hidden = false; errEl.textContent = 'Bitte einen Namen eintragen.'; form.elements.name.focus(); return; }
    const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try {
      const product = known || await api('/pantry/products', { method: 'POST', blob: photo || undefined,
        json: { ean: p.ean, name: f.name, brand: f.brand, quantity: f.quantity, imageUrl: photo ? '' : p.imageUrl } });
      await api('/pantry/items', { method: 'POST', json: { ean: product.ean, bestBefore: f.bestBefore, qty: f.qty, location: f.location, inbox: entry ? entry.id : undefined } });
      localStorage.setItem('pantry-location', f.location);
      toast(`${product.name} eingelagert${f.bestBefore ? `, MHD ${fmtDate(f.bestBefore)}` : ''}`);
      step.innerHTML = ''; done();
      if (entry) { location.hash = '#/vorrat'; return; }      // zurück zur Liste „noch verräumen“
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { errEl.hidden = false; errEl.textContent = err.message; btn.disabled = false; btn.removeAttribute('aria-busy'); }
  });
}

// ---------- Einzelner Posten ----------
async function viewPantryLot(id) {
  app.innerHTML = skeletonList(2);
  const { products, items } = await api('/pantry');
  const lot = items.find(i => i.id === id);
  if (!lot) { app.innerHTML = `<div class="state"><h2>Nicht mehr im Vorrat</h2><p>Diese Packung wurde schon entnommen.</p><a class="btn" href="#/vorrat">Zum Vorrat</a></div>`; return; }
  const p = products.find(x => x.ean === lot.ean);
  const others = items.filter(i => i.ean === lot.ean && i.id !== lot.id);
  const stock = items.filter(i => i.ean === lot.ean).reduce((n, i) => n + i.qty, 0);
  const st = status(lot.bestBefore);
  document.title = p.name;
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="product-card">
      <span class="lot-img big">${productImg(p)}</span>
      <div><h1 class="page-title">${esc(p.name)}</h1><p class="lot-meta">${productLine(p)}</p>
        <span class="badges"><span class="badge ${st.cls}">${st.text}${lot.mhdGeschaetzt ? ' (geschätzt)' : ''}</span>${lot.openedAt ? `<span class="badge opened">${openedText(lot.openedAt)}</span>` : ''}</span></div>
    </div>
    ${p.photo ? `<div class="actions photo-actions">
      <button class="btn btn-quiet" type="button" data-photo="original">Original-Foto zurückholen</button>
      <button class="btn btn-quiet" type="button" data-photo="cutout">Neu freistellen</button></div>` : ''}
    <section class="lot-section" aria-labelledby="where-title">
      <h2 class="section-title" id="where-title">Wo steht es?</h2>
      ${lot.qty > 1 ? `<div class="sheet-qty"><span id="move-label">Wie viele umlagern?</span>
        <span class="stepper" role="group" aria-labelledby="move-label"><button class="btn btn-quiet" type="button" data-mq="-1" aria-label="Eine weniger">−</button><output id="move-n">${lot.qty}</output><button class="btn btn-quiet" type="button" data-mq="1" aria-label="Eine mehr">+</button></span>
        <span class="lot-meta">von ${lot.qty}</span></div>` : ''}
      ${locationChoices('move-location', lot.location)}
      <p class="field-hint">Ort antippen, dann ist es sofort umgelagert.</p>
    </section>
    <section class="lot-section" aria-labelledby="open-title">
      <h2 class="section-title" id="open-title">Geöffnet</h2>
      ${lot.openedAt
        ? `<p>Geöffnet am <strong>${fmtDate(lot.openedAt)}</strong> (${openedText(lot.openedAt)}).</p>`
        : `<p class="lot-meta">${lot.qty > 1 ? 'Gilt für eine der Packungen; die anderen bleiben zu.' : 'Noch zu.'}</p>`}
      <div class="actions open-row">
        ${lot.openedAt ? '' : '<button class="btn btn-primary" type="button" data-open="today">Heute geöffnet</button>'}
        <label class="field open-date"><span>${lot.openedAt ? 'Datum ändern' : 'Anderes Datum'}</span><input type="date" id="open-date" value="${lot.openedAt || ''}" max="${todayISO()}"></label>
        ${lot.openedAt ? '<button class="btn btn-quiet" type="button" data-open="none">Doch nicht geöffnet</button>' : ''}
      </div>
    </section>
    <form class="form" id="lot" novalidate>
      <h2 class="section-title">Haltbarkeit und Menge</h2>
      <label class="field"><span>Mindesthaltbar bis</span><input type="date" name="bestBefore" value="${lot.bestBefore || ''}"></label>
      ${lot.mhdGeschaetzt ? '<p class="field-hint">Geschätzt nach üblicher Haltbarkeit. Trag das echte MHD von der Packung ein, wenn du es ablesen kannst.</p>' : ''}
      <label class="field" style="max-width: 10rem"><span>Menge</span><input type="number" name="qty" min="1" max="9999" inputmode="numeric" value="${lot.qty}"></label>
      <div class="actions"><button class="btn btn-primary" type="submit">Speichern</button></div>
    </form>
    <div class="lot-out">
      <h2 class="section-title">Raus aus dem Vorrat</h2>
      <p class="lot-meta">Alle ${lot.qty} ${lot.qty === 1 ? 'Packung' : 'Packungen'} mit diesem MHD.</p>
      <div class="actions"><button class="btn" type="button" data-remove="used">Verbraucht</button>
        <button class="btn btn-danger" type="button" data-remove="wasted">Weggeworfen</button></div>
    </div>
    <form class="form min-form" id="min" novalidate>
      <h2 class="section-title">Immer im Haus haben</h2>
      <p class="lot-meta">Fällt der Vorrat von ${esc(p.name)} unter diese Zahl, kommt es von selbst auf die Einkaufsliste. Gerade da: ${stock} ${stock === 1 ? 'Packung' : 'Packungen'}.</p>
      <div class="inline min-row"><label class="field"><span>Mindestens (Packungen, 0 = aus)</span><input type="number" name="minQty" min="0" max="99" inputmode="numeric" value="${p.minQty || 0}"></label>
        <button class="btn" type="submit">Übernehmen</button></div>
    </form>
    ${others.length ? `<h2 class="section-title">Weitere Packungen davon</h2><ul class="lot-list">${others.map(o => `<li class="lot ${status(o.bestBefore).cls}"><a class="lot-main" href="#/vorrat/posten/${o.id}">
      <span class="lot-info"><span class="lot-name">${o.qty}× ${o.location ? esc(o.location) : 'Ort offen'}</span><span class="badges"><span class="badge ${status(o.bestBefore).cls}">${status(o.bestBefore).text}</span>${o.openedAt ? `<span class="badge opened">${openedText(o.openedAt)}</span>` : ''}</span></span></a></li>`).join('')}</ul>` : ''}
    <p class="field-hint" style="margin-top: var(--space-lg)">${/^\d+$/.test(p.ean) ? `Strichcode ${esc(p.ean)}` : 'Ohne Strichcode'}</p>`;
  // Produktfoto: Original zurück oder neu freistellen (dauert ein paar Sekunden)
  app.querySelectorAll('[data-photo]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      const r = await api(`/pantry/products/${encodeURIComponent(p.ean)}/photo`, { method: 'POST', json: { action: b.dataset.photo } });
      const refresh = () => { Store.forgetPhoto(p.photo); if (location.hash.includes(id)) viewPantryLot(id); };
      if (r.state === 'original') { toast('Original-Foto ist zurück'); refresh(); }
      else { toast('Wird freigestellt, gleich fertig …'); setTimeout(refresh, 15000); }
    } catch (err) { toast(err.message, true); b.disabled = false; }
  }));
  // Umlagern: Ort antippen = sofort (bei mehreren Packungen die gewählte Anzahl)
  let moveN = lot.qty;
  app.querySelectorAll('[data-mq]').forEach(b => b.addEventListener('click', () => {
    moveN = Math.max(1, Math.min(lot.qty, moveN + +b.dataset.mq)); app.querySelector('#move-n').textContent = moveN;
  }));
  app.querySelectorAll('input[name="move-location"]').forEach(r => r.addEventListener('change', async () => {
    if (r.value === lot.location && moveN === lot.qty) return;
    const from = lot.location;
    try {
      const res = await api('/pantry/move', { method: 'POST', json: { id, qty: moveN, location: r.value } });
      toast(`${moveN > 1 ? moveN + '× ' : ''}${p.name} in ${r.value}`, false, from ? async () => {
        await api('/pantry/move', { method: 'POST', json: { id: res.id, qty: moveN, location: from } }); route();
      } : null);
      if (res.id !== id) location.hash = '#/vorrat/posten/' + res.id; else viewPantryLot(id);
    } catch (err) { toast(err.message, true); }
  }));
  // Geöffnet
  const setOpened = async date => {
    try {
      const res = await api('/pantry/open', { method: 'POST', json: { id, date } });
      toast(date ? `${p.name} als geöffnet markiert` : 'Wieder als ungeöffnet markiert');
      if (res.id !== id) location.hash = '#/vorrat/posten/' + res.id; else viewPantryLot(id);
    } catch (err) { toast(err.message, true); }
  };
  app.querySelector('[data-open="today"]')?.addEventListener('click', () => setOpened(todayISO()));
  app.querySelector('[data-open="none"]')?.addEventListener('click', () => setOpened(null));
  app.querySelector('#open-date').addEventListener('change', e => { if (e.target.value) setOpened(e.target.value); });
  const form = app.querySelector('#lot');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    try { await api('/pantry/items/' + id, { method: 'PUT', json: Object.fromEntries(new FormData(form)) }); toast('Gespeichert'); location.hash = '#/vorrat'; }
    catch (err) { toast(err.message, true); }
  });
  app.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', async () => {
    const wasted = b.dataset.remove === 'wasted';
    if (!confirm(`${lot.qty} ${lot.qty === 1 ? 'Packung' : 'Packungen'} „${p.name}“ als ${wasted ? 'weggeworfen' : 'verbraucht'} austragen?`)) return;
    try { await api('/pantry/remove', { method: 'POST', json: { id, kind: b.dataset.remove } }); toast(wasted ? 'Als weggeworfen ausgetragen' : 'Als verbraucht ausgetragen'); location.hash = '#/vorrat'; }
    catch (err) { toast(err.message, true); }
  }));
  app.querySelector('#min').addEventListener('submit', async e => {
    e.preventDefault();
    const minQty = Math.max(0, Math.min(99, +e.target.elements.minQty.value || 0));
    try {
      await api(`/pantry/products/${encodeURIComponent(p.ean)}/min`, { method: 'PUT', json: { minQty } });
      p.minQty = minQty;
      toast(minQty ? `Mindestbestand: ${minQty}${stock < minQty ? '. Steht jetzt auf der Einkaufsliste' : ''}` : 'Mindestbestand aus');
    } catch (err) { toast(err.message, true); }
  });
}

// ---------- Kassenbon einlesen: Foto -> KI liest die Artikel -> prüfen -> „Noch verräumen“ ----------
async function viewReceipt(query) {
  document.title = 'Kassenbon';
  const euro = n => n == null ? '' : n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  let bon = null;                       // { laden, datum, summe, artikel: [{name, text, menge, preis, shopId, shopName, an}] }
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">Kassenbon einlesen</h1>
      <p class="sub">Fotografiere den ganzen Bon, gerade und gut beleuchtet. Die Artikel landen danach in „Noch verräumen“, und was auf der Einkaufsliste stand, wird abgehakt.</p></div></div>
    <div id="bon-pick" class="bon-pick"><label class="btn btn-primary file-btn">Bon fotografieren<input type="file" accept="image/*" capture="environment" id="bon-file"></label>
      <label class="btn file-btn">Digitalen Bon wählen<input type="file" accept="application/pdf,image/*" id="bon-digital"></label>
      <p class="field-hint">Lange Bons in zwei Teilen fotografieren – das zweite Foto kommt dann einfach dazu. Digitale Bons (PDF oder Screenshot aus der Kassen-App) gehen auch. Der Bon wird nicht gespeichert.</p></div>
    <div id="bon-step" aria-live="polite"></div>`;
  const step = app.querySelector('#bon-step'), pick = app.querySelector('#bon-pick');

  async function read(file) {
    pick.hidden = true;
    step.insertAdjacentHTML('beforeend', `<div class="progress" role="status" id="bon-wait">Bon wird gelesen … das dauert meist 10 bis 30 Sekunden.</div>`);
    try {
      const pdf = file.type === 'application/pdf' || /.pdf$/i.test(file.name || '');
      if (pdf && file.size > 8 * 1024 * 1024) throw new Error('Das PDF ist zu groß (mehr als 8 MB).');
      const r = await api('/pantry/receipt', { blob: pdf ? file : await shrink(file, 2000) });
      if (!bon) bon = { laden: r.laden, datum: r.datum, summe: r.summe, artikel: [] };
      else { bon.laden = bon.laden || r.laden; bon.datum = bon.datum || r.datum; bon.summe = r.summe ?? bon.summe; }
      const vergeben = new Set(bon.artikel.map(a => a.shopId).filter(Boolean));
      r.artikel.forEach(a => { if (a.shopId && vergeben.has(a.shopId)) { a.shopId = null; a.shopName = null; } bon.artikel.push({ ...a, an: true }); });
      render();
    } catch (err) {
      step.querySelector('#bon-wait')?.remove(); pick.hidden = false;
      toast(err.message, true);
      if (bon) render();
    }
  }
  function render() {
    const n = bon.artikel.filter(a => a.an).length, liste = bon.artikel.filter(a => a.an && a.shopId).length;
    const kopf = [bon.laden, bon.datum ? fmtDate(bon.datum) : '', bon.summe != null ? euro(bon.summe) : ''].filter(Boolean).map(esc).join(' · ');
    step.innerHTML = `<form class="bon-form" id="bon-form" novalidate>
      ${kopf ? `<p class="bon-head">${kopf}</p>` : ''}
      <p class="field-hint">Haken weg bei allem, was nicht in den Vorrat soll. Namen und Mengen kannst du ändern.</p>
      <ul class="bon-list">${bon.artikel.map((a, i) => `<li class="bon-row${a.an ? '' : ' off'}">
        <input type="checkbox" data-i="${i}" data-f="an" aria-label="${esc(a.name)} übernehmen"${a.an ? ' checked' : ''}>
        <span class="bon-main"><input type="text" data-i="${i}" data-f="name" value="${esc(a.name)}" maxlength="80" aria-label="Name">
          <span class="bon-meta">${a.shopName ? `<span class="bon-tag">auf der Liste</span>${a.text ? ' · ' : ''}` : ''}${a.text ? esc(a.text) : ''}</span></span>
        <input type="number" data-i="${i}" data-f="menge" value="${a.menge}" min="1" max="99" inputmode="numeric" aria-label="Menge" class="bon-qty">
        <span class="bon-price">${euro(a.preis)}</span></li>`).join('')}</ul>
      <div class="actions"><button class="btn btn-primary" type="submit"${n ? '' : ' disabled'}>${n} ${n === 1 ? 'Artikel' : 'Artikel'} übernehmen</button>
        <label class="btn file-btn">Weiteres Foto oder PDF<input type="file" accept="application/pdf,image/*" id="bon-more"></label></div>
      ${liste ? `<p class="field-hint">${liste} davon ${liste === 1 ? 'steht' : 'stehen'} auf der Einkaufsliste und ${liste === 1 ? 'wird' : 'werden'} abgehakt.</p>` : ''}
    </form>`;
  }
  // Geteilt aus einer anderen App (Android „Teilen“): die Datei liegt kurz im Zwischenspeicher des Service Workers
  if (new URLSearchParams(query || '').get('geteilt')) {
    history.replaceState(null, '', '#/vorrat/bon');
    (async () => {
      try {
        const c = await caches.open('inventar-share'), r = await c.match('bon');
        if (!r) throw new Error('Es ist kein Bon angekommen. Wähle ihn bitte unten aus.');
        await c.delete('bon');
        if (Date.now() - Number(r.headers.get('X-Zeit') || 0) > 30 * 60 * 1000) throw new Error('Der geteilte Bon ist zu alt. Wähle ihn bitte unten aus.');
        read(new File([await r.blob()], decodeURIComponent(r.headers.get('X-Name') || 'bon'), { type: r.headers.get('Content-Type') || '' }));
      } catch (err) { toast(err.message, true); }
    })();
  }
  for (const id of ['#bon-file', '#bon-digital']) app.querySelector(id).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) read(f); });
  step.addEventListener('change', e => {
    if (e.target.id === 'bon-more') { const f = e.target.files[0]; e.target.value = ''; if (f) read(f); return; }
    const i = e.target.dataset.i; if (i == null) return;
    const a = bon.artikel[+i], f = e.target.dataset.f;
    if (f === 'an') { a.an = e.target.checked; render(); }
    else if (f === 'menge') a.menge = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1));
    else if (f === 'name') a.name = e.target.value.trim() || a.name;
  });
  step.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
    const artikel = bon.artikel.filter(a => a.an && a.name).map(({ name, menge, preis, shopId }) => ({ name, menge, preis, shopId }));
    try {
      const r = await api('/pantry/receipt/apply', { method: 'POST', json: { laden: bon.laden, datum: bon.datum, summe: bon.summe, artikel } });
      toast(`${r.abgehakt + r.neu} Artikel in „Noch verräumen“${r.abgehakt ? `, ${r.abgehakt} auf der Einkaufsliste abgehakt` : ''}`);
      location.hash = '#/vorrat';
    } catch (err) { btn.disabled = false; toast(err.message, true); }
  });
}

// ---------- Im Laden: beim Einlegen in den Korb scannen ----------
// Jede Packung wandert sofort nach „Noch verräumen“ (und wird auf der Einkaufsliste abgehakt, falls sie dort stand).
// Auch Sachen, die nicht auf der Liste stehen, und Sachen ohne Strichcode (Namen eintippen). Zuhause fehlt nur noch der Ort.
async function viewCart() {
  document.title = 'Im Laden';
  const korb = [];                                    // { id, name, qty, liste, ean }
  app.innerHTML = `<a class="back" href="#/einkauf">Einkauf</a>
    <div class="page-head"><div><h1 class="page-title">Im Laden scannen</h1>
      <p class="sub">Scanne jede Packung, wenn du sie in den Korb legst. Zuhause wählst du nur noch den Ort.</p></div></div>
    <div class="scan-area" id="scan-area">
      <div class="scan-view"><video id="cam" playsinline muted></video><span class="scan-frame" aria-hidden="true"></span>
        <p class="scan-msg" id="scan-msg">Kamera wird gestartet …</p></div>
      <form class="scan-manual" id="manual" novalidate>
        <label class="field"><span>Ohne Strichcode? Name oder Nummer eintippen</span>
          <span class="inline"><input type="text" name="code" autocomplete="off" maxlength="80" enterkeyhint="done" placeholder="z. B. Bananen"><button class="btn" type="submit">Hinzufügen</button></span></label>
      </form>
    </div>
    <div id="cart-new"></div>
    <section class="cart" id="cart" hidden></section>`;
  const video = app.querySelector('#cam'), msg = app.querySelector('#scan-msg'), cartEl = app.querySelector('#cart'), neuEl = app.querySelector('#cart-new');
  let busy = false;
  // Die anderen sehen auf der Einkaufsliste, dass jemand im Laden ist (endet beim Verlassen der Seite, spätestens nach 3 Stunden)
  const imLaden = an => api('/shop/laden', { method: 'POST', json: { aktiv: an } }).catch(() => {});
  imLaden(true);
  window.addEventListener('hashchange', () => imLaden(false), { once: true });
  const render = () => {
    cartEl.hidden = !korb.length;
    const n = korb.reduce((s, x) => s + x.qty, 0);
    cartEl.innerHTML = korb.length ? `<div class="inbox-head"><h2 class="section-title">Im Korb <span class="count">${n}</span></h2></div>
      <ul class="lot-list">${korb.map(x => `<li class="lot inbox-row">
        <span class="lot-img">${x.img || ersatzBild(x.name)}</span>
        <span class="lot-info"><span class="lot-name">${x.qty > 1 ? x.qty + '× ' : ''}${esc(x.name)}</span>
          <span class="lot-meta">${x.liste ? 'von der Einkaufsliste abgehakt' : 'nicht auf der Liste'}</span></span>
        <button class="btn btn-quiet btn-sm" type="button" data-weg="${esc(x.id)}" aria-label="${esc(x.name)} wieder aus dem Korb nehmen">${x.qty > 1 ? '−1' : 'Entfernen'}</button>
      </li>`).join('')}</ul>
      <div class="actions"><a class="btn btn-primary" href="#/vorrat">Fertig, zuhause einlagern</a></div>` : '';
  };
  cartEl.addEventListener('click', async e => {
    const b = e.target.closest('[data-weg]'); if (!b) return;
    const x = korb.find(k => k.id === b.dataset.weg); if (!x) return;
    b.disabled = true;
    try {
      await api('/pantry/cart/' + encodeURIComponent(x.id), { method: 'DELETE' });
      if (x.qty > 1) x.qty--; else korb.splice(korb.indexOf(x), 1);
      render();
    } catch (err) { toast(err.message, true); b.disabled = false; }
  });
  async function einlegen(body, img) {
    const r = await api('/pantry/cart', { method: 'POST', json: body });
    const e = r.entry, have = korb.find(k => k.id === e.id);
    if (have) { have.qty = e.qty; korb.splice(korb.indexOf(have), 1); korb.unshift(have); }
    else korb.unshift({ id: e.id, name: e.name, qty: e.qty, liste: r.liste, img: img || catalogImg(e.name) });
    render(); toast(`${e.name} im Korb${r.liste ? ' · von der Liste abgehakt' : ''}`);
  }
  // unbekannte Packung: Name abfragen und einmal anlegen, danach erkennt die App den Code wieder
  function frageName(ean) {
    return new Promise(resolve => {
      neuEl.innerHTML = `<form class="store-form" id="neu" novalidate><p class="sub">Diese Packung kennt die App noch nicht. Wie heißt sie?</p>
        <label class="field"><span>Name</span><input type="text" name="name" maxlength="200" required placeholder="z. B. Spaghetti"></label>
        <p class="field-hint" id="neu-err" role="alert" hidden></p>
        <div class="actions"><button class="btn btn-primary" type="submit">In den Korb</button><button class="btn btn-quiet" type="button" id="neu-no">Überspringen</button></div></form>`;
      const f = neuEl.querySelector('#neu'); f.elements.name.focus();
      f.addEventListener('submit', async ev => {
        ev.preventDefault(); const name = f.elements.name.value.trim();
        if (!name) { const er = f.querySelector('#neu-err'); er.hidden = false; er.textContent = 'Bitte einen Namen eintragen.'; return; }
        try { await api('/pantry/products', { method: 'POST', json: { ean, name, brand: '', quantity: '', imageUrl: '' } }); neuEl.innerHTML = ''; resolve(true); }
        catch (err) { toast(err.message, true); }
      });
      f.querySelector('#neu-no').addEventListener('click', () => { neuEl.innerHTML = ''; resolve(false); });
    });
  }
  const handle = async raw => {
    if (busy) return;
    const code = readCode(raw);
    if (!code.ean) return;
    busy = true;
    try {
      let img = '';
      if (/^\d{8,14}$/.test(code.ean)) {
        let p = await api('/pantry/products/' + encodeURIComponent(code.ean));
        if (!p) {
          const found = await Store.lookupProduct(code.ean);
          if (found?.name) p = await api('/pantry/products', { method: 'POST', json: { ean: code.ean, name: found.name, brand: found.brand || '', quantity: found.quantity || '', imageUrl: found.imageUrl || '' } });
          else if (!(await frageName(code.ean))) { busy = false; return; }
        }
        if (p) img = productImg(p);
        await einlegen({ ean: code.ean }, img);
      } else await einlegen({ name: String(raw).trim().slice(0, 80) });
    } catch (err) { toast(err.message, true); }
    setTimeout(() => { busy = false; }, 1200);         // kurze Pause, damit dieselbe Packung nicht doppelt zählt
  };
  Scanner.start(video, handle).then(() => { msg.textContent = 'Strichcode ins Bild halten'; })
    .catch(err => { msg.textContent = err.message; app.querySelector('.scan-view').classList.add('off'); });
  app.querySelector('#manual').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target.elements.code, v = f.value.trim(); if (!v) return;
    f.value = ''; busy = false;
    if (/^\d{8,14}$/.test(v)) handle(v);
    else { busy = true; einlegen({ name: v }).catch(err => toast(err.message, true)).finally(() => { busy = false; }); }
  });
}
