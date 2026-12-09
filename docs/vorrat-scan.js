// Vorrat: Einlagern und Entnehmen mit Scanner
// Teil des Vorrats (vorrat.js): wird danach geladen und nutzt dessen Hilfsfunktionen.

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
