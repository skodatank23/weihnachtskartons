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
// Restmenge einer angebrochenen Packung („Rest 800 g“), von Alexa beim Abziehen von Gramm/Liter gesetzt
const restBadge = l => { if (!l || !l.rest) return ''; const g = l.restEinheit !== 'ml', v = Number(l.rest), t = v >= 1000 ? `${+(v / 1000).toFixed(2)} ${g ? 'kg' : 'l'}` : `${+v.toFixed(1)} ${g ? 'g' : 'ml'}`; return `<span class="badge rest">Rest ${t.replace('.', ',')}</span>`; };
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
// Art für den Filter im Vorrat: nach der Kategorie der Einkaufsliste; Unbekanntes zählt als Lebensmittel
const NONFOOD_CATS = new Set(['Haushalt', 'Drogerie', 'Baby', 'Tier']);
const artOf = p => NONFOOD_CATS.has(typeof catOf === 'function' ? catOf([p.brand, p.name].filter(Boolean).join(' ')) : '') ? 'hygiene' : 'essen';
const PANTRY_ARTEN = [['', 'Alles'], ['essen', 'Lebensmittel'], ['hygiene', 'Hygiene & Haushalt']];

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
  let art = sessionStorage.getItem('pantry-art') || '';
  app.innerHTML = `<div class="page-head"><div><h1 class="page-title">Vorrat</h1><p class="sub" id="pantry-count">&nbsp;</p></div>
      <div class="actions"><a class="btn" href="#/vorrat/entnehmen">Entnehmen</a><a class="btn btn-primary" href="#/vorrat/neu">Einlagern</a></div></div>
    <div class="pantry-tools"><a class="btn btn-quiet" href="#/vorrat/bon">Kassenbon einlesen</a><a class="btn btn-quiet cook-btn" href="#/vorrat/kochen" id="cook-link" hidden>Was kann ich kochen?</a></div>
    <section class="inbox" id="inbox" hidden></section>
    <div class="pantry-filter">
      <label class="visually-hidden" for="pq">Im Vorrat suchen</label>
      <input id="pq" type="search" placeholder="Im Vorrat suchen, z. B. Nudeln" value="${esc(q)}" autocomplete="off" enterkeyhint="search">
      <fieldset class="segmented" id="part"><legend class="visually-hidden">Art</legend>
        ${PANTRY_ARTEN.map(([v, t]) => `<label><input type="radio" name="part" value="${v}"${v === art ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}
      </fieldset>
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
    const rows = items.filter(it => (!ort || it.location === ort) && byEan[it.ean] && (!art || artOf(byEan[it.ean]) === art) &&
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
    if (!rows.length) { listEl.innerHTML = `<div class="state"><h2>Nichts gefunden</h2><p>${term ? `Nichts passt zu „${esc(term)}“` : art ? `Unter „${esc(PANTRY_ARTEN.find(a => a[0] === art)[1])}“ ist ${ort ? 'an diesem Ort ' : ''}nichts eingelagert` : 'An diesem Ort ist nichts eingelagert'}.</p></div>`; return; }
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
            ${st.cls !== 'none' || geoeffnet ? `<span class="badges">${st.cls !== 'none' ? `<span class="badge ${st.cls}">${st.text}</span>` : ''}${geoeffnet ? `<span class="badge opened">${openedText(geoeffnet.openedAt)}</span>` : ''}${restBadge(geoeffnet)}</span>` : ''}</span>`;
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
            ${s.cls !== 'none' ? `<span class="badge ${s.cls}">${s.text}</span>` : '<span class="lot-meta">ohne MHD</span>'}${l.openedAt ? `<span class="badge opened">${openedText(l.openedAt)}</span>` : ''}${restBadge(l)}</a></li>`; }).join('')}</ul>` : ''}
      </li>`;
    }).join('')}</ul>`;
  };
  render();
  app.querySelector('#part').addEventListener('change', e => { art = e.target.value; sessionStorage.setItem('pantry-art', art); render(); });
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
        <span class="badges"><span class="badge ${st.cls}">${st.text}${lot.mhdGeschaetzt ? ' (geschätzt)' : ''}</span>${lot.openedAt ? `<span class="badge opened">${openedText(lot.openedAt)}</span>` : ''}${restBadge(lot)}</span></div>
    </div>
    ${p.photo ? `<div class="actions photo-actions">
      <button class="btn btn-quiet" type="button" data-photo="original">Original-Foto zurückholen</button>
      <button class="btn btn-quiet" type="button" data-photo="cutout">Neu freistellen</button></div>`
      : `<div class="actions photo-actions"><label class="btn btn-quiet file-btn">Foto aufnehmen<input type="file" id="lot-foto" accept="image/*" capture="environment"></label></div>`}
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
      <span class="lot-info"><span class="lot-name">${o.qty}× ${o.location ? esc(o.location) : 'Ort offen'}</span><span class="badges"><span class="badge ${status(o.bestBefore).cls}">${status(o.bestBefore).text}</span>${o.openedAt ? `<span class="badge opened">${openedText(o.openedAt)}</span>` : ''}${restBadge(o)}</span></span></a></li>`).join('')}</ul>` : ''}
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
  // Noch kein Foto: aufnehmen (wird wie beim Einlagern verkleinert und freigestellt)
  app.querySelector('#lot-foto')?.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const blob = await shrink(f, 1200);
      await api('/pantry/products', { method: 'POST', blob, json: { ean: p.ean, name: p.name, brand: p.brand || '', quantity: p.quantity || '' } });
      toast('Foto gespeichert'); viewPantryLot(id);
    } catch (err) { toast(err.message, true); }
  });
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
