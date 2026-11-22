// Dator Config – app-logik: vänsterpanel, filtrering, info-ruta, budget och sammanfattning.
(function () {
  const { categories, items } = window.DC_DATA;
  const C = window.DC_COMPAT;
  const BP = window.DC_BLUEPRINT;
  const catById = Object.fromEntries(categories.map((c) => [c.id, c]));
  const STEP = new Set(['form', 'platform']);   // grundval utan pris som styr resten
  const STORE = 'datorconfig:v1';

  const state = {
    sel: {},            // catId -> itemId
    used: false,
    open: 'form',       // utfälld kategori
    active: 'form',     // aktiv kategori i blueprinten
    query: {},          // catId -> söktext
    sort: 'price',
    budget: 20000,      // max budget (kr)
    rgb: 'rainbow',     // RGB-färg i blueprinten
    showHidden: {},     // catId -> bool
    hover: null,        // { cat, id }
    summaryClosed: false,
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved) Object.assign(state, { sel: saved.sel || {}, used: !!saved.used, sort: saved.sort || 'price', budget: saved.budget || 20000, rgb: saved.rgb || 'rainbow' });
    if (state.sel.cpu && !state.sel.cooler && items.cpu.find((c) => c.id === state.sel.cpu)?.boxCooler) state.sel.cooler = 'boxed';
    if (!state.sel.platform) {
      const sock = (items.cpu.find((c) => c.id === state.sel.cpu) || items.mobo.find((m) => m.id === state.sel.mobo) || {}).socket;
      const pf = sock && items.platform.find((p) => p.socket === sock);
      if (pf) state.sel.platform = pf.id;
    }
    if (state.sel.form) state.open = state.active = nextOpenCat() || 'form';
  } catch { /* privat läge */ }

  const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ sel: state.sel, used: state.used, sort: state.sort, budget: state.budget, rgb: state.rgb })); } catch { /* ignore */ } };

  const $ = (id) => document.getElementById(id);
  const kr = (n) => `${new Intl.NumberFormat('sv-SE').format(n)} kr`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const itemOf = (cat, id) => items[cat].find((i) => i.id === id);
  function build(sel = state.sel) {
    const b = {};
    for (const [cat, id] of Object.entries(sel)) { const it = itemOf(cat, id); if (it) b[cat] = it; }
    return b;
  }
  // Butiker: direktlänkar + pris från Proshop/Webhallen, annars sökningar i båda butikerna
  const searchName = (item) => item.name.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  const storesOf = (cat, item) => {
    if (cat === 'form' || !item.price) return [];
    if (item.stores && item.stores.length) return item.stores.slice().sort((a, b) => a.price - b.price);
    if (item.url && /proshop\.se\/[A-Z]/.test(item.url)) return [{ shop: 'Proshop', url: item.url }];
    return [
      { shop: 'Proshop', url: `https://www.proshop.se/?s=${encodeURIComponent(searchName(item))}`, search: true },
      { shop: 'Webhallen', url: `https://www.webhallen.com/se/search?searchString=${encodeURIComponent(searchName(item))}`, search: true },
    ];
  };
  const priceOf = (cat, item) => (state.used ? C.usedPrice(item, catById[cat]) : item.price);
  function nextOpenCat() { return categories.find((c) => !state.sel[c.id])?.id; }

  // --- specifikationsrad per kategori ---
  const specs = {
    platform: (i) => [i.socket, i.ram.join(' / '), i.cpus],
    form: (i) => ({ ATX: ['305 × 244 mm moderkort', 'Mellan-/fulltower'], mATX: ['244 × 244 mm moderkort', 'Kompakt chassi'], ITX: ['170 × 170 mm moderkort', 'Small form factor'] }[i.ff]),
    case: (i) => [i.ff, i.dims ? `${i.dims.join(' × ')} mm (H×B×D)` : null, `GPU ≤ ${i.maxGpu} mm`, `Kylare ≤ ${i.maxCooler} mm`, i.maxRad ? `Radiator ≤ ${i.maxRad} mm` : 'Ingen radiator', i.psu === 'SFX' ? 'Kräver SFX-nätagg.' : null],
    mobo: (i) => [i.socket, i.ram, `${i.ramSlots} RAM-platser`, `M.2 Gen${i.m2gen}`, i.ff],
    cpu: (i) => [i.socket, `${i.cores} kärnor/trådar`, `${i.tdp} W`, i.igpu ? 'Integrerad grafik' : 'Ingen iGPU', i.boxCooler ? 'Kylare ingår' : null],
    cooler: (i) => i.boxed ? ['Ingår med processorn', `~${i.tdpMax} W`, 'Bara för CPU med kylare i kartongen'] : [i.kind === 'aio' ? `AIO ${i.rad} mm` : `Luft · ${i.height} mm`, `~${i.tdpMax} W`, i.rgb ? 'ARGB' : null, i.sockets.length === 4 ? 'AMD + Intel' : i.sockets.join('/')],
    ram: (i) => [i.type, `${i.size} GB`, `${i.sticks} st`, `${i.speed} MT/s`, i.rgb ? 'RGB' : null],
    gpu: (i) => (i.integrated ? ['Kräver CPU med grafik'] : [`${i.vram} GB VRAM`, `${i.length} mm`, `${i.tdp} W`]),
    storage: (i) => [i.kind === 'SATA' ? 'SATA 2,5"' : `NVMe PCIe ${i.gen}.0`, i.size >= 1000 ? `${i.size / 1000} TB` : `${i.size} GB`],
    psu: (i) => [`${i.watt} W`, i.sfx ? 'SFX' : 'ATX', i.rating, i.modular ? 'Modulärt' : 'Fasta kablar'],
    fans: (i) => (i.count ? [`${i.size} mm`, `${i.count} st`, i.argb ? 'ARGB' : 'Utan RGB'] : ['—']),
    rgb: (i) => (i.price ? [i.argb ? 'ARGB-header' : 'Egen kontroller'] : ['—']),
  };
  const specList = (cat, i) => specs[cat](i).filter(Boolean);

  const usedTips = {
    case: 'Chassin är billiga på Blocket men otympliga att frakta – hämta lokalt.',
    mobo: 'Kolla att sockeln inte har böjda pins och att I/O-skölden följer med.',
    cpu: 'Processorer håller i princip för evigt – ett av de tryggaste begagnatköpen.',
    cooler: 'Se till att rätt monteringskit för din sockel följer med.',
    ram: 'Tryggt begagnatköp – kör MemTest86 när du fått hem stickorna.',
    gpu: 'Be om kvittot (garantin följer ofta med) och fråga om kortet använts till mining.',
    storage: 'Be om en skärmdump från CrystalDiskInfo som visar hälsa och skriven data.',
    psu: 'Köp helst nytt – ett slitet nätaggregat kan ta med sig resten av datorn.',
    fans: 'Billigt begagnat – kontrollera att alla kablar och hubbar följer med.',
    rgb: 'Kontrollera att kontroller och kablar följer med.',
  };

  // ---------------- Vänsterpanel ----------------
  function issuesByCat(b) {
    const map = {};
    for (const i of C.issues(b)) for (const c of i.cats) {
      if (!b[c] && c !== 'cooler') continue;
      const cur = map[c];
      if (!cur || (cur.level === 'warn' && i.level === 'error')) map[c] = { level: i.level, msgs: [i.msg] };
      else if (cur.level === i.level) cur.msgs.push(i.msg);
    }
    return map;
  }

  function renderList() {
    const b = build();
    const probs = issuesByCat(b);
    const lockMsg = !state.sel.form ? 'Välj ATX eller mATX först' : 'Välj plattform (AM4, AM5 eller Intel) först';
    const html = categories.map((cat) => {
      const selItem = b[cat.id];
      const isOpen = state.open === cat.id;
      const isLocked = cat.id === 'form' ? false : cat.id === 'platform' ? !state.sel.form : (!state.sel.form || !state.sel.platform);
      const all = items[cat.id];
      const q = (state.query[cat.id] || '').trim().toLowerCase();
      const scored = all.map((it) => ({ it, why: STEP.has(cat.id) ? [] : C.conflicts(cat.id, it, b) }));
      const ok = scored.filter((s) => !s.why.length);
      const hidden = scored.filter((s) => s.why.length);
      const match = (s) => { if (!q) return true; const hay = `${s.it.name} ${s.it.brand} ${specList(cat.id, s.it).join(' ')}`.toLowerCase(); return hay.includes(q) || hay.replace(/[\s-]/g, '').includes(q.replace(/[\s-]/g, '')); };
      const sorter = (a, c) => (state.sort === 'name' ? a.it.name.localeCompare(c.it.name, 'sv') : state.sort === 'price-desc' ? priceOf(cat.id, c.it) - priceOf(cat.id, a.it) : priceOf(cat.id, a.it) - priceOf(cat.id, c.it));
      const shown = ok.filter(match).sort(sorter);
      const hiddenShown = state.showHidden[cat.id] ? hidden.filter(match).sort(sorter) : [];

      const row = (s, disabled) => {
        const it = s.it; const p = priceOf(cat.id, it); const sel = state.sel[cat.id] === it.id;
        return `<li>
          <button type="button" class="item ${sel ? 'is-selected' : ''} ${disabled ? 'is-conflict' : ''}" data-cat="${cat.id}" data-id="${it.id}" aria-pressed="${sel}" ${disabled ? `title="Välj för att byta ut: ${esc(C.conflictCats(cat.id, it, b).map((c) => b[c].name).join(', '))}"` : ''}>
            <span class="item-main">
              <span class="item-name">${esc(it.name)}</span>
              <span class="item-specs">${specList(cat.id, it).map(esc).join(' · ')}</span>
              ${disabled ? `<span class="item-why">⚠ ${esc(s.why[0])} – välj för att byta</span>` : ''}
            </span>
            <span class="item-price">${STEP.has(cat.id) ? '' : p ? `ca ${kr(p)}` : '0 kr'}
              ${state.used && it.price && !STEP.has(cat.id) ? `<s>${kr(it.price)}</s>` : ''}</span>
          </button></li>`;
      };

      const body = isOpen && !isLocked ? `
        <div class="cat-body">
          ${all.length > 3 ? `<div class="search-row">
            <input type="search" class="search" data-cat="${cat.id}" placeholder="Sök ${cat.name.toLowerCase()}…" value="${esc(state.query[cat.id] || '')}" aria-label="Sök ${esc(cat.name)}" />
            <select class="sort" aria-label="Sortera">
              <option value="price" ${state.sort === 'price' ? 'selected' : ''}>Pris ↑</option>
              <option value="price-desc" ${state.sort === 'price-desc' ? 'selected' : ''}>Pris ↓</option>
              <option value="name" ${state.sort === 'name' ? 'selected' : ''}>Namn</option>
            </select></div>` : ''}
          <ul class="items">${shown.map((s) => row(s, false)).join('') || `<li class="empty">Inget matchar "${esc(q)}"</li>`}
            ${hiddenShown.map((s) => row(s, true)).join('')}</ul>
          ${hidden.length ? `<button type="button" class="hidden-toggle" data-cat="${cat.id}">${state.showHidden[cat.id] ? 'Dölj' : 'Visa'} ${hidden.length} som inte passar ditt bygge</button><p class="filter-why">Filtreras av ditt val av ${esc(Object.entries(hidden.flatMap((h) => C.conflictCats(cat.id, h.it, b)).reduce((m, c) => ((m[c] = (m[c] || 0) + 1), m), {})).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([c]) => c).map((c) => catById[c].name.toLowerCase()).join(', '))} – visa dem och välj ett för att byta ut de delar som krockar.</p>` : ''}
        </div>` : '';

      return `<section class="cat ${isOpen ? 'is-open' : ''} ${isLocked ? 'is-locked' : ''} ${selItem ? 'has-sel' : ''} ${state.active === cat.id ? 'is-active' : ''}">
        <div class="cat-row"><button type="button" class="cat-head" data-cat="${cat.id}" aria-expanded="${isOpen}" ${isLocked ? `aria-disabled="true" title="${lockMsg}"` : ''}>
          <span class="cat-icon" aria-hidden="true">${cat.icon}</span>
          <span class="cat-text">
            <span class="cat-name">${esc(cat.name)}${cat.required ? ' <em>välj först</em>' : ''}</span>
            <span class="cat-sel">${selItem ? esc(selItem.name) : isLocked ? lockMsg : `${ok.length} alternativ`}</span>
          </span>
          <span class="cat-price">${probs[cat.id] ? `<span class="cat-warn ${probs[cat.id].level}" title="${esc(probs[cat.id].msgs.join(' • '))}" aria-label="${probs[cat.id].level === 'error' ? 'Fel' : 'Varning'}: ${esc(probs[cat.id].msgs.join('. '))}">⚠</span>` : ''}${selItem && cat.id !== 'form' ? kr(priceOf(cat.id, selItem)) : ''}</span>
          <span class="chev" aria-hidden="true">${isLocked ? '🔒' : '›'}</span>
        </button>${selItem && !STEP.has(cat.id) ? `<button type="button" class="cat-clear" data-cat="${cat.id}" title="Rensa ${esc(cat.name.toLowerCase())}" aria-label="Rensa ${esc(cat.name)}">×</button>` : ''}</div>${body}</section>`;
    }).join('');
    const list = $('cat-list');
    const focused = document.activeElement && document.activeElement.classList.contains('search') ? document.activeElement.dataset.cat : null;
    const pos = focused ? document.activeElement.selectionStart : 0;
    const scroll = list.scrollTop;
    list.innerHTML = html;
    list.scrollTop = scroll;
    if (focused) { const el = list.querySelector(`.search[data-cat="${focused}"]`); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }
  }

  // ---------------- Val ----------------
  function choose(cat, id) {
    const before = Object.assign({}, state.sel);
    if (state.sel[cat] === id && !STEP.has(cat)) { delete state.sel[cat]; }
    else {
      state.sel[cat] = id;
      // Processor med kylare i kartongen: välj den medföljande kylaren om ingen kylare är vald
      if (cat === 'cpu' && itemOf('cpu', id).boxCooler && !state.sel.cooler) {
        state.sel.cooler = 'boxed';
        setTimeout(() => toast('Processorn har en kylare i kartongen – den är vald som CPU-kylare. Byt om du vill ha en tystare.'), 0);
      }
      // Ändrad formfaktor kan göra tidigare val ogiltiga – ta bort dem
      const removed = [];
      let changed = true;
      while (changed) {
        changed = false;
        const b = build();
        for (const c of Object.keys(state.sel)) {
          if (c === cat) continue;
          if (C.conflicts(c, b[c], b).length) { removed.push(b[c].name); delete state.sel[c]; changed = true; break; }
        }
      }
      if (removed.length) toast(`Togs bort eftersom de inte passar ihop med ${itemOf(cat, id).name}: ${removed.join(', ')}`, () => { state.sel = before; save(); renderAll(); });
      const nxt = nextOpenCat();
      if (nxt && cat !== nxt) { state.open = nxt; }
    }
    state.active = cat;
    state.hover = null;
    state.summaryClosed = false;
    save();
    renderAll();
  }

  function openCat(cat) {
    if (!state.sel.form && cat !== 'form') { toast('Välj ATX eller mATX först'); state.open = 'form'; state.active = 'form'; renderAll(); return; }
    if (!state.sel.platform && !STEP.has(cat)) { toast('Välj plattform (AM4, AM5 eller Intel) först'); state.open = state.active = 'platform'; renderAll(); return; }
    state.open = state.open === cat ? null : cat;
    state.active = cat;
    renderAll();
  }

  // ---------------- Info-ruta ----------------
  function renderInfo() {
    const b = build();
    const cat = catById[state.active] || catById.form;
    const hov = state.hover && state.hover.cat === cat.id ? itemOf(cat.id, state.hover.id) : null;
    const it = hov || b[cat.id];
    const box = $('info-box');
    if (!it) {
      box.innerHTML = `<div class="ib-kicker">${cat.icon} ${esc(cat.name.toUpperCase())}</div>
        <h2>Ingen vald</h2><p class="ib-desc">${esc(cat.desc)}</p>
        <p class="ib-hint">Välj i listan till vänster – för musen över ett alternativ för att förhandsgranska.</p>`;
      return;
    }
    const warns = C.issues(Object.assign({}, b, { [cat.id]: it })).filter((i) => i.cats.includes(cat.id));
    const used = C.usedPrice(it, cat);
    box.innerHTML = `<div class="ib-kicker">${cat.icon} ${esc(cat.name.toUpperCase())}${hov && b[cat.id] !== it ? ' · FÖRHANDSVISNING' : ''}</div>
      <h2>${esc(it.name)}</h2>
      <div class="ib-brand">${esc(it.brand)}</div>
      ${STEP.has(cat.id) ? '' : `<div class="ib-prices">
        <div class="${!state.used ? 'is-on' : ''}"><span>Nytt</span><b>${it.price ? `ca ${kr(it.price)}` : '0 kr'}</b></div>
        <div class="${state.used ? 'is-on' : ''}"><span>Begagnat</span><b>${it.price ? `ca ${kr(used)}` : '0 kr'}</b></div>
      </div>`}
      <div class="chips">${specList(cat.id, it).map((s) => `<span>${esc(s)}</span>`).join('')}</div>
      <div class="ib-cols">
        <div><h3 class="good">Bra på</h3><ul>${it.good.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>
        <div><h3 class="bad">Mindre bra</h3><ul>${it.bad.filter((x) => x !== '—').map((g) => `<li>${esc(g)}</li>`).join('') || '<li>Inget att anmärka</li>'}</ul></div>
      </div>
      ${warns.map((w) => `<p class="ib-warn ${w.level}">⚠ ${esc(w.msg)}</p>`).join('')}
      ${storesOf(cat.id, it).length ? `<div class="ib-stores">
        ${it.priceEstimated ? '<p class="ib-est">Uppskattat pris – varken Proshop eller Webhallen har den här just nu. Sök i butikerna:</p>' : ''}
        ${storesOf(cat.id, it).map((st, i) => `<a class="ib-store ${i === 0 && !st.search && storesOf(cat.id, it).length > 1 ? 'is-best' : ''}" href="${esc(st.url)}" target="_blank" rel="noopener">
          <span>${esc(st.shop)}${st.search ? ' – sök' : ''}</span>
          <b>${st.price ? kr(st.price) : ''}${st.campaign ? ' <em>kampanj</em>' : ''}${st.stock === false ? ' <em class="oos">ej i lager</em>' : ''}</b>
          <i aria-hidden="true">↗</i></a>`).join('')}
      </div>` : ''}
      ${state.used && usedTips[cat.id] ? `<p class="ib-tip">💡 ${esc(usedTips[cat.id])}</p>` : ''}`;
  }

  // ---------------- Budget ----------------
  function renderBudget() {
    const b = build();
    const priced = categories.filter((c) => !STEP.has(c.id));
    const total = priced.reduce((s, c) => s + (b[c.id] ? priceOf(c.id, b[c.id]) : 0), 0);
    const totalNew = priced.reduce((s, c) => s + (b[c.id] ? b[c.id].price : 0), 0);
    const count = priced.filter((c) => b[c.id]).length;
    const segs = priced.filter((c) => b[c.id] && priceOf(c.id, b[c.id]) > 0)
      .map((c, i) => `<span class="seg seg-${i % 6}" style="flex:${priceOf(c.id, b[c.id])}" title="${esc(c.name)}: ${kr(priceOf(c.id, b[c.id]))}"></span>`).join('');
    const over = total > state.budget;
    const all = C.issues(b);
    const errs = all.filter((i) => i.level === 'error'), warns = all.filter((i) => i.level === 'warn');
    const st = $('compat-status');
    const picked = categories.filter((c) => b[c.id]).length;
    st.className = 'compat-status ' + (errs.length ? 'is-error' : warns.length ? 'is-warn' : picked > 1 ? 'is-ok' : 'is-idle');
    st.innerHTML = errs.length || warns.length
      ? `<details ${errs.length ? 'open' : ''}><summary>⚠ ${errs.length ? `${errs.length} fel` : ''}${errs.length && warns.length ? ' och ' : ''}${warns.length ? `${warns.length} varning${warns.length > 1 ? 'ar' : ''}` : ''} i bygget</summary>
          <ul>${all.map((i) => `<li class="${i.level}"><button type="button" class="compat-jump" data-cat="${i.cats.find((c) => !STEP.has(c)) || i.cats[0]}">${esc(i.cats.filter((c) => c !== 'form').map((c) => catById[c].name).join(' + '))}</button> ${esc(i.msg)}</li>`).join('')}</ul></details>`
      : picked > 1 ? '✓ Kompatibilitetskontroll: alla valda delar fungerar ihop' : '';
    st.querySelectorAll('.compat-jump').forEach((btn) => btn.addEventListener('click', () => {
      state.open = state.active = btn.dataset.cat; renderAll();
      document.querySelector(`.cat-head[data-cat="${btn.dataset.cat}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }));
    $('budget-max').textContent = kr(state.budget);
    $('budget-info').innerHTML = `
      <div class="budget-row"><span>Total budget ${state.used ? '(begagnat)' : '(nytt)'}</span><span>${count}/${priced.length} delar</span></div>
      <div class="budget-total ${over ? 'is-over' : ''}">ca ${kr(total)} <small>${over ? `${kr(total - state.budget)} över` : `${kr(state.budget - total)} kvar`}</small></div>
      <div class="budget-bar" style="--fill:${Math.min(100, (total / state.budget) * 100)}%">${segs || '<span class="seg seg-empty" style="flex:1"></span>'}</div>
      ${state.used && totalNew > total ? `<div class="budget-save">Du sparar ca ${kr(totalNew - total)} jämfört med nytt (${kr(totalNew)})</div>` : '<div class="budget-save muted">Priserna är ungefärliga svenska butikspriser inkl. moms</div>'}`;

    const draw = (b.cpu || b.gpu) ? C.powerDraw(b) : 0;
    $('bp-meta').innerHTML = [
      draw ? `≈ ${draw} W last` : null,
      draw ? `rek. nätaggregat ${C.recommendedWatt(b)} W` : null,
      errs.length ? `<span class="err">⚠ ${errs.length} fel</span>` : null,
      warns.length ? `<span class="warn">⚠ ${warns.length} varning${warns.length > 1 ? 'ar' : ''}</span>` : null,
      `<b>ca ${kr(total)}</b>`,
    ].filter(Boolean).join(' · ');
    $('bp-ff').textContent = b.form ? b.form.ff : '—';
  }

  // ---------------- Sammanfattning ----------------
  function renderSummary() {
    const b = build();
    const done = categories.every((c) => b[c.id]);
    const box = $('summary-box');
    box.hidden = !done || state.summaryClosed;
    if (box.hidden) return;
    const { pros, cons } = C.analyze(b);
    const total = categories.reduce((s, c) => s + (STEP.has(c.id) ? 0 : priceOf(c.id, b[c.id])), 0);
    box.innerHTML = `<button type="button" class="sb-close" aria-label="Stäng sammanfattning">×</button>
      <div class="ib-kicker">✓ BYGGET ÄR KOMPLETT</div>
      <h2>Din dator · ca ${kr(total)}</h2>
      <div class="ib-cols">
        <div><h3 class="good">Bra på</h3><ol>${pros.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div>
        <div><h3 class="bad">Nackdelar</h3><ol>${cons.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div>
      </div>`;
    box.querySelector('.sb-close').addEventListener('click', () => { state.summaryClosed = true; renderSummary(); });
  }

  // ---------------- FPS ----------------
  function renderFps() {
    const b = build();
    const rows = C.estimateFps(b);
    const box = $('fps-box');
    box.hidden = !rows || state.fpsClosed;
    if (box.hidden) return;
    const tier = (f) => (f >= 144 ? 'hi' : f >= 60 ? 'ok' : f >= 30 ? 'lo' : 'bad');
    box.innerHTML = `<button type="button" class="sb-close" aria-label="Stäng FPS-rutan">×</button>
      <div class="ib-kicker">▶ UNGEFÄRLIG FPS</div>
      <table class="fps"><thead><tr><th>Spel</th>${C.RES.map((r) => `<th>${r.id}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${esc(r.name)}</td>${r.fps.map((f) => `<td class="fps-${tier(f)}">${f}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p class="fps-note">Höga inställningar, utan DLSS/FSR och frame generation. Grov uppskattning.</p>`;
    box.querySelector('.sb-close').addEventListener('click', () => { state.fpsClosed = true; renderFps(); });
  }

  // ---------------- Jämfört med konsoler ----------------
  function renderConsole() {
    const cmp = C.consoleCompare(build());
    const box = $('console-box');
    box.hidden = !cmp || state.consoleClosed;
    if (box.hidden) return;
    const x = (n) => String(n).replace('.', ',');
    const bar = (label, pc, con) => {
      const max = Math.max(pc, con);
      return `<div class="cmp-bar"><span class="cmp-lbl">${label}</span>
        <span class="cmp-track"><i class="cmp-pc" style="width:${(pc / max) * 100}%"></i></span>
        <span class="cmp-track"><i class="cmp-con" style="width:${(con / max) * 100}%"></i></span></div>`;
    };
    box.innerHTML = `<button type="button" class="sb-close" aria-label="Stäng konsoljämförelsen">×</button>
      <div class="ib-kicker">🎮 JÄMFÖRT MED KONSOLER</div>
      <div class="cmp-legend"><span><i class="cmp-pc"></i>Din dator</span><span><i class="cmp-con"></i>Konsolen</span></div>
      ${cmp.consoles.map((k) => {
        const cls = k.overallX >= 1.15 ? 'up' : k.overallX >= 0.87 ? 'eq' : 'down';
        return `<div class="cmp-row">
          <div class="cmp-head"><b>${esc(k.name)}</b><span class="cmp-verdict ${cls}">${esc(k.verdict)} · ≈${x(k.overallX)}×</span></div>
          ${bar('Grafik', cmp.pc.gpu, k.conGpu)}${bar('Processor', cmp.pc.cpu, k.conCpu)}
          <div class="cmp-sub">Grafik ${x(k.gpuX)}× · processor ${x(k.cpuX)}× · konsolen kör ${esc(k.typical)}</div>
        </div>`;
      }).join('')}
      <p class="fps-note">Uppskattning utifrån konsolernas hårdvara (PS5 ≈ RX 6700, Series S ≈ 40 % av Series X, Zen 2-processor). Konsolspel är ofta extra optimerade.</p>`;
    box.querySelector('.sb-close').addEventListener('click', () => { state.consoleClosed = true; renderConsole(); });
  }

  // ---------------- Automatval ----------------
  function autoPick() {
    const locked = build();
    const free = categories.filter((c) => !locked[c.id]);
    if (!free.length) { toast('Alla delar är redan valda – rensa någon kategori för att låta mig välja.'); return; }
    const res = C.autoFill(items, categories, locked, state.budget, priceOf);
    if (res.impossible) { toast('Hittar ingen kombination som passar dina låsta val.'); return; }
    if (!res.ok) { toast(`Budgeten räcker inte – billigaste kompletta bygget kostar ca ${kr(res.total)}.`); return; }
    for (const c of free) state.sel[c.id] = res.build[c.id].id;
    state.summaryClosed = false; state.fpsClosed = false;
    state.active = 'gpu'; state.open = null;
    save(); renderAll();
    toast(`Valde ${free.length} delar · totalt ca ${kr(res.total)} av ${kr(state.budget)}`);
  }

  // ---------------- Generera bild ----------------
  const gen = { busy: false, cache: new Map() };
  async function generateImage(force) {
    const dlg = $('gen-dialog'), stage = $('gen-stage'), dl = $('gen-download');
    if (!state.sel.form || !state.sel.case) { toast('Välj formfaktor och chassi först'); return; }
    if (!dlg.open) dlg.showModal();
    const anyRgb = (() => { const b = build(); return (b.rgb && b.rgb.price) || (b.fans && b.fans.argb) || (b.ram && b.ram.rgb) || (b.cooler && b.cooler.rgb); })();
    const key = JSON.stringify([state.sel, anyRgb ? state.rgb : null]);
    const show = (src) => {
      stage.innerHTML = `<img src="${src}" alt="AI-genererad bild av den valda datorn" />`;
      dl.href = src; dl.hidden = false;
    };
    if (!force && gen.cache.has(key)) { show(gen.cache.get(key)); return; }
    if (gen.busy) return;
    gen.busy = true; dl.hidden = true; $('gen-again').disabled = true;
    stage.innerHTML = '<div class="gen-loading"><span class="spinner" aria-hidden="true"></span><p>Genererar bild … det brukar ta 20–60 sekunder.</p></div>';
    try {
      const r = await fetch('api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sel: state.sel, rgb: state.rgb }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.image) throw new Error(data.error || 'Bildgenereringen misslyckades.');
      gen.cache.set(key, data.image);
      show(data.image);
    } catch (e) {
      stage.innerHTML = `<div class="gen-loading gen-error"><p>⚠ ${esc(e.message || 'Något gick fel.')}</p></div>`;
    } finally {
      gen.busy = false; $('gen-again').disabled = false;
    }
  }

  // ---------------- Fråga om bygget ----------------
  const chat = { history: [], busy: false };
  // Enkel och säker markdown: fet text, punkt- och nummerlistor, stycken
  function md(text) {
    const lines = esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split(/\n/);
    let html = '', list = null;
    const close = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const raw of lines) {
      const line = raw.trim();
      const ul = line.match(/^[-*•]\s+(.*)/), ol = line.match(/^\d+[.)]\s+(.*)/);
      if (ul || ol) {
        const want = ul ? 'ul' : 'ol';
        if (list !== want) { close(); html += `<${want}>`; list = want; }
        html += `<li>${(ul || ol)[1]}</li>`;
      } else { close(); if (line) html += `<p>${line.replace(/^#+\s*/, '')}</p>`; }
    }
    close();
    return html;
  }
  function addMsg(role, html) {
    const log = $('chat-log');
    const el = document.createElement('div');
    el.className = `chat-msg ${role}`;
    el.innerHTML = html;
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  function openChat(open) {
    $('chat').hidden = !open;
    $('ask-btn').setAttribute('aria-expanded', String(open));
    document.querySelector('.panel-right').classList.toggle('chat-open', open);
    if (open) {
      if (!$('chat-log').children.length) addMsg('assistant', md(state.sel.form ? 'Hej! Fråga mig vad du vill om bygget – t.ex. vilken uppgradering som ger mest FPS för pengarna.' : 'Hej! Välj formfaktor och några delar först, så kan jag svara på frågor om bygget.'));
      $('chat-input').focus();
    }
  }
  async function ask(q) {
    q = q.trim();
    if (!q || chat.busy) return;
    chat.busy = true;
    $('chat-input').value = '';
    addMsg('user', esc(q));
    const wait = addMsg('assistant typing', '<span class="dots"><i></i><i></i><i></i></span>');
    $('chat-form').querySelector('button').disabled = true;
    try {
      const r = await fetch('api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sel: state.sel, used: state.used, budget: state.budget, question: q, history: chat.history }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.answer) throw new Error(data.error || 'Kunde inte få något svar.');
      wait.className = 'chat-msg assistant';
      wait.innerHTML = md(data.answer);
      chat.history.push({ role: 'user', content: q }, { role: 'assistant', content: data.answer });
      chat.history = chat.history.slice(-8);
    } catch (e) {
      wait.className = 'chat-msg assistant error';
      wait.textContent = '⚠ ' + (e.message || 'Något gick fel.');
    } finally {
      chat.busy = false;
      $('chat-form').querySelector('button').disabled = false;
      $('chat-log').scrollTop = $('chat-log').scrollHeight;
    }
  }

  // ---------------- Blueprint ----------------
  function renderBlueprint() {
    const b = build();
    const names = Object.fromEntries(categories.map((c) => [c.id, { cat: c.name, item: b[c.id] ? b[c.id].name : 'Ej vald', links: b[c.id] ? storesOf(c.id, b[c.id]).map((st) => ({ shop: st.shop, url: st.url })) : [] }]));
    if (state.hover) {
      const h = itemOf(state.hover.cat, state.hover.id);
      if (h) { b[state.hover.cat] = h; names[state.hover.cat].item = h.name; }
    }
    BP.render($('blueprint'), b, state.active, names, (cat) => {
      state.open = cat; state.active = cat;
      if (!state.sel.form) state.open = state.active = 'form';
      else if (!state.sel.platform && !STEP.has(cat)) state.open = state.active = 'platform';
      renderAll();
      const el = document.querySelector(`.cat-head[data-cat="${state.open}"]`);
      if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, { rgb: state.rgb });
    const anyRgb = b.rgb && b.rgb.price || b.fans && b.fans.argb || b.ram && b.ram.rgb || b.cooler && b.cooler.rgb;
    $('rgb-picker').hidden = !anyRgb;
    $('gen-btn').disabled = !(state.sel.form && state.sel.case);
    $('gen-btn').title = $('gen-btn').disabled ? 'Välj formfaktor och chassi först' : 'Skapa en realistisk AI-bild av bygget';
  }

  function renderAll() { renderList(); renderInfo(); renderBudget(); renderBlueprint(); renderSummary(); renderFps(); renderConsole(); }

  let toastTimer;
  function toast(msg, undo) {
    const t = $('toast');
    t.textContent = msg;
    if (undo) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-undo'; b.textContent = 'Ångra';
      b.addEventListener('click', () => { t.classList.remove('is-on'); undo(); });
      t.append(' ', b);
    }
    t.classList.add('is-on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('is-on'), undo ? 7000 : 3800);
  }

  // ---------------- Händelser ----------------
  const list = $('cat-list');
  list.addEventListener('click', (e) => {
    const clr = e.target.closest('.cat-clear');
    if (clr) {
      const c = clr.dataset.cat;
      const name = itemOf(c, state.sel[c])?.name;
      delete state.sel[c]; state.active = c; state.hover = null;
      save(); renderAll();
      if (name) toast(`Rensade ${name}`);
      return;
    }
    const head = e.target.closest('.cat-head');
    if (head) return openCat(head.dataset.cat);
    const item = e.target.closest('.item');
    if (item) {
      if (item.classList.contains('is-conflict')) {
        const c = item.dataset.cat, it = itemOf(c, item.dataset.id);
        const cc = C.conflictCats(c, it, build());
        if (cc.includes('form')) { toast(`${it.name} kräver en annan formfaktor – byt formfaktor först.`); return; }
        if (cc.includes('platform')) { toast(`${it.name} passar inte ${build().platform.name} – byt plattform först.`); return; }
      }
      return choose(item.dataset.cat, item.dataset.id);
    }
    const ht = e.target.closest('.hidden-toggle');
    if (ht) { state.showHidden[ht.dataset.cat] = !state.showHidden[ht.dataset.cat]; renderList(); }
  });
  list.addEventListener('input', (e) => {
    if (e.target.classList.contains('search')) { state.query[e.target.dataset.cat] = e.target.value; renderList(); }
  });
  list.addEventListener('change', (e) => {
    if (e.target.classList.contains('sort')) { state.sort = e.target.value; save(); renderList(); }
  });
  let hoverTimer;
  const setHover = (h) => {
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      const same = (state.hover && h && state.hover.id === h.id && state.hover.cat === h.cat) || (!state.hover && !h);
      if (same) return;
      state.hover = h; if (h) state.active = h.cat;
      renderInfo(); renderBlueprint();
    }, 40);
  };
  list.addEventListener('mouseover', (e) => {
    const item = e.target.closest('.item');
    setHover(item ? { cat: item.dataset.cat, id: item.dataset.id } : null);
  });
  list.addEventListener('mouseleave', () => setHover(null));
  list.addEventListener('focusin', (e) => { const item = e.target.closest('.item'); if (item) setHover({ cat: item.dataset.cat, id: item.dataset.id }); });

  const slider = $('budget-slider');
  slider.value = state.budget;
  slider.addEventListener('input', () => { state.budget = Number(slider.value); save(); renderBudget(); });
  $('auto-btn').addEventListener('click', autoPick);
  const picker = $('rgb-picker');
  picker.querySelectorAll('button').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.rgb === state.rgb);
    btn.addEventListener('click', () => {
      state.rgb = btn.dataset.rgb; save();
      picker.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === btn));
      renderBlueprint();
    });
  });

  $('ask-btn').addEventListener('click', () => openChat($('chat').hidden));
  $('chat-close').addEventListener('click', () => openChat(false));
  $('chat-form').addEventListener('submit', (e) => { e.preventDefault(); ask($('chat-input').value); });
  $('chat-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask($('chat-input').value); } });
  $('chat-suggest').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) ask(b.textContent); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('chat').hidden && !$('gen-dialog').open) openChat(false); });
  $('gen-btn').addEventListener('click', () => generateImage(false));
  $('gen-again').addEventListener('click', () => generateImage(true));
  $('gen-close').addEventListener('click', () => $('gen-dialog').close());
  $('gen-dialog').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  $('used-toggle').checked = state.used;
  $('used-toggle').addEventListener('change', (e) => { state.used = e.target.checked; save(); renderAll(); });
  $('reset-btn').addEventListener('click', () => {
    if (!Object.keys(state.sel).length) return;
    state.sel = {}; state.open = state.active = 'form'; state.query = {}; save(); renderAll(); toast('Bygget är rensat');
  });

  renderAll();
})();
