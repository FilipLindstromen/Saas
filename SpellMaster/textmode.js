/*
 * Plugga text: learn a longer text (Swedish, English or Spanish).
 *  - Add a text by photographing pages (read by /api/study) or by pasting it,
 *    then check and fix the transcript before saving.
 *  - Texts are kept on the device (localStorage) with their study material.
 *  - Snabbläs: words flash one at a time, a few sentences per chunk with a pause
 *    between chunks, starting from the sentence the reader picks.
 *  - Flöde (fact blocks), Svep (true/false) and Flerval (questions) reuse those
 *    modes with material /api/study makes from the text.
 */
(function () {
  const UI = window.SpellUI;
  const T = window.SpellTexts;
  const I = window.SpellImport;
  const P = window.SpellPairs;
  const { $, store, LANGUAGES } = UI;
  const KEY = 'spellmaster.texts';
  const PREFS_KEY = 'spellmaster.textprefs';
  const FOCUS = '#ff6b6b';
  const MAX_SIDE = 2000; // photo long side in px before upload

  // ---------- Library ----------
  const load = () => (store.json(KEY) || []).filter((t) => t && t.id && typeof t.text === 'string');
  function saveAll(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
  }
  const get = (id) => load().find((t) => t.id === id) || null;
  /** Merge fields into a stored text (re-read first so parallel updates are kept). */
  function patch(id, fields) {
    const list = load();
    const i = list.findIndex((t) => t.id === id);
    if (i < 0) return null;
    list[i] = { ...list[i], ...fields };
    return saveAll(list) ? list[i] : null;
  }
  const savedPrefs = store.json(PREFS_KEY) || {};
  const prefs = {
    size: [2, 3, 4, 5].includes(savedPrefs.size) ? savedPrefs.size : 3,
    pause: [1, 2, 3].includes(savedPrefs.pause) ? savedPrefs.pause : 2,
    wpm: Number(savedPrefs.wpm) >= 100 && Number(savedPrefs.wpm) <= 600 ? Number(savedPrefs.wpm) : 250,
  };
  const savePrefs = () => store.set(PREFS_KEY, JSON.stringify(prefs));

  const langLabel = (code) => (LANGUAGES[code] ? `${LANGUAGES[code].flag} ${LANGUAGES[code].swedishName}` : '');
  const studyReady = (t) => Boolean(t?.study && t.study.hash === T.textHash(t.text));

  function segmented(wrapId, items, current, onPick) {
    const wrap = $(wrapId);
    wrap.innerHTML = '';
    for (const [value, label] of items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(value === current));
      b.className = 'segment' + (value === current ? ' is-on' : '');
      b.textContent = label;
      b.onclick = () => onPick(value);
      wrap.appendChild(b);
    }
  }

  async function callApi(body, signal) {
    let response;
    try {
      response = await fetch('api/study', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new Error('Ingen kontakt med servern. Kontrollera internetanslutningen.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Något gick fel. Försök igen.');
    return data;
  }

  // ---------- Library screen ----------
  function open() {
    stopReading();
    renderLibrary();
    UI.show('texts');
    window.scrollTo(0, 0);
  }

  function renderLibrary() {
    const list = load();
    const ul = $('texts-list');
    ul.innerHTML = '';
    for (const t of list) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'text-item';
      b.innerHTML = '<span class="text-item-flag" aria-hidden="true"></span><span class="text-item-main"><strong></strong><small></small></span><span class="text-item-go" aria-hidden="true">›</span>';
      b.querySelector('.text-item-flag').textContent = LANGUAGES[t.lang]?.flag || '📄';
      b.querySelector('strong').textContent = t.title;
      const sentences = T.splitSentences(t.text).length;
      const where = t.pos > 0 && t.pos < sentences ? ` · 📍 mening ${t.pos + 1}` : '';
      b.querySelector('small').textContent = `${T.wordCount(t.text)} ord${where}${studyReady(t) ? ' · ✓ frågor klara' : ''}`;
      b.onclick = () => openDetail(t.id);
      li.appendChild(b);
      ul.appendChild(li);
    }
    $('texts-empty').hidden = list.length > 0;
    $('texts-list-label').hidden = list.length === 0;
    $('texts-sub').textContent = list.length ? `${list.length} ${list.length === 1 ? 'text' : 'texter'}` : '';
  }

  // ---------- New / edit ----------
  let edit = null;

  function openEdit(id = null, { camera = false, file = false, link = false } = {}) {
    const t = id ? get(id) : null;
    edit = { id, lang: t?.lang || null, langPicked: Boolean(t), pages: [], busy: 0, original: t?.text || '', jobs: new AbortController() };
    $('edit-heading').innerHTML = t ? 'Redigera <span>text</span>' : 'Ny <span>text</span>';
    $('edit-title').value = t?.title || '';
    $('edit-text').value = t?.text || '';
    $('edit-status').textContent = '';
    $('edit-status').classList.remove('is-error');
    renderEdit();
    UI.show('text-edit');
    window.scrollTo(0, 0);
    // Must run inside the tap that opened the screen, or the browser blocks the camera.
    if (camera) $('edit-camera').click();
    else if (file) $('edit-doc').click();
    else if (link) $('edit-url').focus();
    else if (!t) $('edit-text').focus();
  }

  function renderEdit() {
    const text = $('edit-text').value;
    const guess = T.guessLanguage(text);
    if (!edit.langPicked && guess) edit.lang = guess;
    segmented('edit-langs', T.LANGS.map((c) => [c, langLabel(c)]), edit.lang, (v) => { edit.lang = v; edit.langPicked = true; renderEdit(); });
    const words = T.wordCount(text);
    $('edit-count').textContent = words ? `· ${words} ord` : '';
    $('edit-sub').textContent = edit.busy ? `Läser ${edit.busy} ${edit.busy === 1 ? 'sida' : 'sidor'}…` : '';
    const ul = $('edit-pages');
    ul.innerHTML = '';
    edit.pages.forEach((p, i) => {
      const li = document.createElement('li');
      li.className = 'text-page is-' + p.status;
      const what = p.label || `Sida ${i + 1}`;
      li.textContent = `${what}: ${p.status === 'reading' ? (p.progress || 'läser…') : p.status === 'done' ? `✓ ${p.words} ord${p.note ? ' · ' + p.note : ''}` : p.error}`;
      ul.appendChild(li);
    });
    ul.hidden = edit.pages.length === 0;
    $('edit-save').disabled = edit.busy > 0 || words < 3;
    $('edit-save').textContent = edit.busy ? 'Läser sidorna…' : 'Spara och fortsätt';
  }

  /** Scale a photo down to MAX_SIDE and encode it as JPEG (keeps uploads small). */
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('Bilden gick inte att öppna.'));
        i.src = url;
      });
      const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = 0.85;
      let data = canvas.toDataURL('image/jpeg', quality);
      while (data.length > 3200000 && quality > 0.4) { quality -= 0.15; data = canvas.toDataURL('image/jpeg', quality); }
      return data;
    } finally { URL.revokeObjectURL(url); }
  }

  /** Read photos one by one, in the order picked, adding each page's text at the end. */
  async function addPhotos(files) {
    const run = edit;
    const pages = [...files].map(() => ({ status: 'reading' }));
    run.pages.push(...pages);
    run.busy += pages.length;
    renderEdit();
    for (let i = 0; i < pages.length; i++) {
      if (edit !== run) return;
      const page = pages[i];
      try {
        const image = await shrink(files[i]);
        const out = await callApi({ action: 'transcribe', image }, run.jobs.signal);
        if (edit !== run) return;
        if (!out.text) throw new Error('Ingen text hittades på bilden.');
        const area = $('edit-text');
        area.value = area.value.trim() ? `${area.value.trim()}\n\n${out.text}` : out.text;
        if (!$('edit-title').value.trim() && out.title) $('edit-title').value = out.title;
        if (!run.langPicked && out.language && T.LANGS.includes(out.language)) { run.lang = out.language; run.langPicked = true; }
        page.status = 'done';
        page.words = T.wordCount(out.text);
      } catch (err) {
        if (edit !== run || run.jobs.signal.aborted) return;
        page.status = 'error';
        page.error = err.message || 'Kunde inte läsa sidan.';
      }
      run.busy--;
      renderEdit();
    }
  }

  /** Put imported text at the end of the text box, and use its title and language if none is set. */
  function appendText(run, { title, text, language }) {
    const area = $('edit-text');
    const joined = area.value.trim() ? `${area.value.trim()}\n\n${text}` : text;
    const { text: kept, cut } = I.limit(joined);
    area.value = kept;
    if (!$('edit-title').value.trim() && title) $('edit-title').value = title;
    if (!run.langPicked && language && T.LANGS.includes(language)) { run.lang = language; run.langPicked = true; }
    return cut;
  }

  /** Run one import (a file or a link) as a row in the list under the buttons. */
  async function importJob(label, work) {
    const run = edit;
    const page = { status: 'reading', label };
    run.pages.push(page);
    run.busy++;
    setStatus('');
    renderEdit();
    try {
      const out = await work(run, page);
      if (edit !== run) return;
      if (out) {
        const cut = appendText(run, out);
        page.words = T.wordCount(out.text);
        if (cut) page.note = 'texten kortades, den var för lång';
      }
      page.status = 'done';
    } catch (err) {
      if (edit !== run || run.jobs.signal.aborted) return;
      page.status = 'error';
      page.error = err.message || 'Kunde inte läsa in.';
    }
    run.busy--;
    renderEdit();
  }

  function setStatus(text, error = false) {
    $('edit-status').textContent = text;
    $('edit-status').classList.toggle('is-error', error);
  }

  async function importFiles(files) {
    for (const file of files) {
      await importJob(file.name, async (run, page) => {
        const out = await I.fromFile(file);
        if (!out.scanned) {
          if (T.wordCount(out.text) < 3) throw new Error('Hittade ingen text i filen.');
          return out;
        }
        // A scanned PDF: read the page pictures like photos.
        const { pages, total } = out.scanned;
        const texts = [];
        let language = null;
        for (let i = 0; i < pages; i++) {
          if (edit !== run) return null;
          page.progress = `inskannad PDF, läser sida ${i + 1} av ${pages}…`;
          renderEdit();
          const read = await callApi({ action: 'transcribe', image: await out.scanned.image(i) }, run.jobs.signal);
          if (read.text) texts.push(read.text);
          language = language || read.language;
        }
        if (!texts.length) throw new Error('Hittade ingen text i PDF:en.');
        if (total > pages) page.note = `de första ${pages} av ${total} sidor`;
        return { title: out.title, text: texts.join('\n\n'), language };
      });
    }
  }

  function importLink(link) {
    let label = link;
    try { label = new URL(link).hostname.replace(/^www\./, ''); } catch { /* shown as typed */ }
    $('edit-url').value = '';
    return importJob('🔗 ' + label, () => I.fromUrl(link));
  }

  $('edit-doc').accept = I.ACCEPT;
  $('edit-doc').onchange = (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) importFiles(files); };
  $('edit-url-form').onsubmit = (e) => {
    e.preventDefault();
    const link = $('edit-url').value.trim();
    if (!link) return $('edit-url').focus();
    importLink(/^https?:\/\//i.test(link) ? link : 'https://' + link);
  };
  // Pasting just a link into the text box fetches that page.
  $('edit-text').addEventListener('paste', (e) => {
    const pasted = e.clipboardData?.getData('text') || '';
    if (!I.isLink(pasted)) return;
    e.preventDefault();
    importLink(pasted.trim());
  });

  $('edit-camera').onchange = (e) => { if (e.target.files.length) addPhotos(e.target.files); e.target.value = ''; };
  $('edit-files').onchange = (e) => { if (e.target.files.length) addPhotos(e.target.files); e.target.value = ''; };
  $('edit-text').oninput = () => renderEdit();
  $('edit-back').onclick = () => {
    const changed = $('edit-text').value.trim() !== edit.original.trim();
    if ((changed || edit.busy) && !confirm('Vill du lämna utan att spara texten?')) return;
    edit.jobs.abort();
    const id = edit.id;
    edit = null;
    if (id) openDetail(id); else open();
  };
  $('edit-save').onclick = () => {
    const text = $('edit-text').value.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim();
    if (T.wordCount(text) < 3) return;
    const lang = edit.lang || T.guessLanguage(text) || 'sv';
    const title = $('edit-title').value.trim() || T.autoTitle(text);
    const list = load();
    const now = Date.now();
    const old = edit.id ? list.find((t) => t.id === edit.id) : null;
    const rec = old
      ? { ...old, title, lang, text, updated: now, ...(old.text !== text ? { pos: 0 } : {}) }
      : { id: 't' + now.toString(36) + Math.random().toString(36).slice(2, 6), title, lang, text, created: now, updated: now, pos: 0, study: null };
    if (old && old.lang !== lang) rec.study = null; // material is written in the text's language
    const next = old ? list.map((t) => (t.id === rec.id ? rec : t)) : [rec, ...list];
    if (!saveAll(next)) {
      $('edit-status').textContent = 'Kunde inte spara: minnet i webbläsaren är fullt. Ta bort en gammal text.';
      $('edit-status').classList.add('is-error');
      return;
    }
    edit = null;
    openDetail(rec.id);
  };

  // ---------- One text ----------
  let detailId = null;
  const making = new Map(); // text id → { promise, error }

  function openDetail(id) {
    stopReading();
    const t = get(id);
    if (!t) return open();
    detailId = id;
    renderDetail();
    UI.show('text-detail');
    window.scrollTo(0, 0);
    if (!studyReady(t) && !making.get(id)?.error) makeStudy(id);
  }

  function renderDetail() {
    const t = get(detailId);
    if (!t) return;
    const sentences = T.splitSentences(t.text).length;
    $('detail-title').textContent = t.title;
    $('detail-sub').textContent = `${langLabel(t.lang)} · ${T.wordCount(t.text)} ord`;
    const preview = t.text.replace(/\s+/g, ' ');
    $('detail-preview').textContent = preview.length > 180 ? preview.slice(0, 180) + '…' : preview;
    const ready = studyReady(t);
    const job = making.get(detailId);
    const counts = ready ? { scroll: t.study.facts.length, swipe: t.study.statements.length, quiz: t.study.questions.length } : {};
    const smalls = {
      flash: t.pos > 0 && t.pos < sentences ? `Fortsätt från mening ${t.pos + 1} av ${sentences}` : `${sentences} meningar · välj var du börjar`,
      scroll: ready ? `${counts.scroll} faktablock om det viktigaste` : 'Det viktigaste som korta faktablock',
      swipe: ready ? `${counts.swipe} påståenden: sant eller falskt?` : 'Sant eller falskt?',
      quiz: ready ? `${counts.quiz} frågor med fyra svar` : 'Fyra svar, ett är rätt',
    };
    document.querySelectorAll('#detail-acts .text-act').forEach((b) => {
      const act = b.dataset.act;
      b.querySelector('small').textContent = smalls[act];
      b.disabled = act !== 'flash' && (!ready || !counts[act]);
    });
    const status = $('detail-status');
    status.classList.toggle('is-error', Boolean(job?.error));
    status.textContent = ready ? '' : job?.error ? job.error : 'Skapar faktablock och frågor ur texten… Det tar ungefär en halv minut. Börja gärna snabbläsa så länge.';
    status.classList.toggle('is-busy', !ready && !job?.error);
    $('detail-retry').hidden = !job?.error;
  }

  function makeStudy(id) {
    if (making.get(id)?.promise) return;
    const t = get(id);
    if (!t) return;
    const hash = T.textHash(t.text);
    const job = { promise: null, error: null };
    making.set(id, job);
    job.promise = callApi({ action: 'study', text: t.text, language: t.lang })
      .then((raw) => {
        const study = T.cleanStudy(raw);
        if (!study.facts.length && !study.statements.length && !study.questions.length) throw new Error('Kunde inte skapa frågor av texten. Försök igen.');
        const now = get(id);
        if (now && T.textHash(now.text) === hash) patch(id, { study: { ...study, hash } });
        making.delete(id);
      })
      .catch((err) => {
        job.error = err.message || 'Kunde inte skapa frågor. Försök igen.';
        job.promise = null;
      })
      .finally(() => {
        if (detailId === id && document.body.dataset.screen === 'text-detail') renderDetail();
        if (document.body.dataset.screen === 'texts') renderLibrary();
      });
    renderDetail();
  }

  $('detail-retry').onclick = () => { making.delete(detailId); makeStudy(detailId); };
  $('detail-back').onclick = open;
  $('detail-edit').onclick = () => openEdit(detailId);
  $('detail-delete').onclick = () => {
    const t = get(detailId);
    if (!t || !confirm(`Ta bort "${t.title}"? Det går inte att ångra.`)) return;
    saveAll(load().filter((x) => x.id !== detailId));
    open();
  };
  document.querySelectorAll('#detail-acts .text-act').forEach((b) => {
    b.onclick = () => startActivity(b.dataset.act, detailId);
  });

  function startActivity(act, id) {
    const t = get(id);
    if (!t) return open();
    if (act === 'flash') return openStart(id);
    if (!studyReady(t)) return openDetail(id);
    const names = { scroll: 'Flöde', swipe: 'Svep', quiz: 'Flerval' };
    const run = {
      modeName: `${names[act]} · ${t.title}`,
      noRecord: true,
      homeLabel: 'Till texten',
      onHome: () => openDetail(id),
      onAgain: () => startActivity(act, id),
    };
    const { study } = t;
    if (act === 'scroll') window.SpellModes.scroll.start({ facts: study.facts, lang: t.lang, run });
    if (act === 'swipe') window.SpellModes.swipe.start({ statements: study.statements, lang: t.lang, run });
    if (act === 'quiz') window.SpellModes.quiz.start({ questions: study.questions, lang: t.lang, settings: UI.settings, run });
  }

  // ---------- Pick where to start ----------
  let pickStart = null;

  function openStart(id) {
    const t = get(id);
    if (!t) return open();
    const sentences = T.splitSentences(t.text);
    pickStart = { id, sentences, from: t.pos > 0 && t.pos < sentences.length ? t.pos : 0, bookmark: t.pos || 0 };
    $('start-sub').textContent = t.title;
    renderStart();
    UI.show('text-start');
    window.scrollTo(0, 0);
    const sel = $('start-sentences').querySelector('.is-from');
    if (sel) sel.scrollIntoView({ block: 'center' });
  }

  function renderStart() {
    const { sentences, from, bookmark } = pickStart;
    segmented('start-sizes', [2, 3, 4, 5].map((n) => [n, String(n)]), prefs.size, (v) => { prefs.size = v; savePrefs(); renderStart(); });
    segmented('start-pauses', [1, 2, 3].map((n) => [n, `${n} s`]), prefs.pause, (v) => { prefs.pause = v; savePrefs(); renderStart(); });
    $('start-wpm').value = prefs.wpm;
    $('start-wpm-value').textContent = `${prefs.wpm} ord/min`;
    const ol = $('start-sentences');
    const keep = ol.scrollTop;
    ol.innerHTML = '';
    sentences.forEach((text, i) => {
      const li = document.createElement('li');
      const rel = i - from;
      li.className = 'text-sentence' + (rel < 0 ? ' is-before' : '') + (rel === 0 ? ' is-from' : '') + (rel > 0 && rel % prefs.size === 0 ? ' is-chunk' : '');
      if (rel >= 0 && rel % prefs.size === 0) li.dataset.chunk = `Stycke ${rel / prefs.size + 1}`;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      if (i === bookmark && bookmark > 0) b.dataset.mark = '📍 Här slutade du';
      b.onclick = () => { pickStart.from = i; renderStart(); };
      b.setAttribute('aria-pressed', String(rel === 0));
      li.appendChild(b);
      ol.appendChild(li);
    });
    ol.scrollTop = keep;
    const chunks = Math.ceil((sentences.length - from) / prefs.size);
    $('start-go').textContent = from ? `Starta från mening ${from + 1} · ${chunks} stycken` : `Starta från början · ${chunks} stycken`;
  }

  $('start-wpm').oninput = (e) => { prefs.wpm = Number(e.target.value); $('start-wpm-value').textContent = `${prefs.wpm} ord/min`; savePrefs(); };
  $('start-back').onclick = () => openDetail(pickStart.id);
  $('start-go').onclick = () => startReading(pickStart.id, pickStart.from);

  // ---------- Snabbläs ----------
  let r = null;

  function startReading(id, from) {
    stopReading();
    const t = get(id);
    if (!t) return open();
    const sentences = T.splitSentences(t.text);
    const tokens = T.readingTokens(sentences, { size: prefs.size, from });
    if (!tokens.length) return openDetail(id);
    r = {
      id, sentences, tokens, from, index: 0, playing: false, timer: 0, gap: false,
      chunks: tokens[tokens.length - 1].chunk + 1, started: performance.now(), read: 0,
    };
    $('tf-done').hidden = true;
    $('tf-chunk').hidden = true;
    clearWord();
    UI.show('text-flash');
    renderDock();
    r.playing = true;
    renderDock();
    gapBefore(0); // "Stycke 1 av n", then go
  }

  const chunkStart = (c) => r.tokens.findIndex((t) => t.chunk === c);

  function clearWord() {
    const w = $('tf-word');
    w.querySelectorAll('.pre, .focus, .post').forEach((el) => { el.textContent = ''; });
  }

  function schedule() {
    clearTimeout(r.timer);
    r.gap = false;
    const token = r.tokens[r.index];
    if (!token) return done();
    render(token);
    if (!r.playing) return;
    r.timer = setTimeout(() => {
      if (!r) return;
      r.index++;
      r.read++;
      if (token.chunkEnd && r.index < r.tokens.length) gapBefore(r.tokens[r.index].chunk);
      else schedule();
    }, T.wordMs(token, prefs.wpm));
  }

  /** The pause between chunks: the word clears and the next chunk is announced. */
  function gapBefore(chunk) {
    clearTimeout(r.timer);
    r.gap = true;
    clearWord();
    $('tf-note').textContent = `Stycke ${chunk + 1} av ${r.chunks}`;
    renderProgress(r.tokens[r.index]);
    bookmark();
    const ms = r.read === 0 ? 900 : prefs.pause * 1000;
    r.timer = setTimeout(() => {
      if (!r || !r.playing) return;
      $('tf-note').textContent = '';
      schedule();
    }, ms);
  }

  function render(token) {
    const { pre, focus, post } = P.splitAtOrp(token.text);
    const w = $('tf-word');
    w.lang = get(r.id)?.lang || 'sv';
    w.querySelector('.pre').textContent = pre;
    w.querySelector('.focus').textContent = focus;
    w.querySelector('.focus').style.color = FOCUS;
    w.querySelector('.post').textContent = post;
    $('tf-note').textContent = '';
    renderProgress(token);
    fit();
  }

  function renderProgress(token) {
    if (!token) return;
    $('tf-progress').textContent = `Stycke ${token.chunk + 1} / ${r.chunks}`;
    const done = (token.sentence + 1) / r.sentences.length;
    $('tf-percent').textContent = Math.round(done * 100) + '%';
    $('tf-fill').style.transform = `scaleX(${done})`;
  }

  /** Shrink the word so both sides of the focus letter fit (same rule as Flash). */
  function fit() {
    const word = $('tf-word');
    word.style.fontSize = '';
    const stage = $('tf-center');
    const width = stage.clientWidth - 8;
    const base = parseFloat(getComputedStyle(word).fontSize);
    const measure = (sel) => {
      const range = document.createRange();
      range.selectNodeContents(word.querySelector(sel));
      return range.getBoundingClientRect().width;
    };
    const natural = 2 * Math.max(measure('.pre'), measure('.post')) + measure('.focus');
    const scale = Math.min(1, width / Math.max(1, natural));
    if (scale < 1) word.style.fontSize = Math.max(12, Math.floor(base * scale)) + 'px';
  }

  /** Remember where the reader is: the first sentence of the current chunk. */
  function bookmark() {
    const token = r.tokens[Math.min(r.index, r.tokens.length - 1)];
    const first = r.tokens[chunkStart(token.chunk)];
    patch(r.id, { pos: first.sentence });
  }

  function play() {
    if (!r) return;
    if (r.index >= r.tokens.length) return;
    r.playing = true;
    $('tf-chunk').hidden = true;
    $('tf-word').hidden = false;
    renderDock();
    if (r.gap) gapBefore(r.tokens[r.index].chunk); else schedule();
  }

  /** Pausing shows the whole chunk, so the reader can see the sentences in context. */
  function pause() {
    if (!r) return;
    r.playing = false;
    clearTimeout(r.timer);
    renderDock();
    const token = r.tokens[Math.min(r.index, r.tokens.length - 1)];
    const first = r.tokens[chunkStart(token.chunk)].sentence;
    const last = r.tokens.filter((t) => t.chunk === token.chunk).pop().sentence;
    const box = $('tf-chunk');
    box.innerHTML = '';
    for (let s = first; s <= last; s++) {
      const span = document.createElement('span');
      span.textContent = r.sentences[s] + ' ';
      if (s === token.sentence && !r.gap) span.className = 'is-now';
      box.appendChild(span);
    }
    box.lang = get(r.id)?.lang || 'sv';
    box.hidden = false;
    $('tf-word').hidden = true;
    $('tf-note').textContent = 'Pausat · tryck för att fortsätta';
    bookmark();
  }

  /** Jump a chunk back or forward. Back from mid-chunk goes to the start of this one. */
  function jump(delta) {
    if (!r) return;
    const token = r.tokens[Math.min(r.index, r.tokens.length - 1)];
    let c = token.chunk + delta;
    if (delta < 0 && r.index > chunkStart(token.chunk) && !r.gap) c = token.chunk;
    c = Math.max(0, Math.min(r.chunks - 1, c));
    r.index = chunkStart(c);
    $('tf-chunk').hidden = true;
    $('tf-word').hidden = false;
    r.playing = true;
    renderDock();
    gapBefore(c);
  }

  function done() {
    clearTimeout(r.timer);
    r.playing = false;
    patch(r.id, { pos: 0 });
    renderDock();
    const minutes = Math.max(1, Math.round((performance.now() - r.started) / 60000));
    $('tf-done-text').textContent = `Du läste ${r.read} ord på ungefär ${minutes} min. Testa nu vad du minns!`;
    $('tf-progress').textContent = 'Klart';
    $('tf-percent').textContent = '100%';
    $('tf-fill').style.transform = 'scaleX(1)';
    $('tf-done').hidden = false;
    $('tf-test').focus();
  }

  function renderDock() {
    if (!r) return;
    $('tf-play').textContent = r.playing ? 'Paus' : 'Spela';
    $('tf-wpm').textContent = prefs.wpm;
  }

  function setWpm(delta) {
    prefs.wpm = Math.max(100, Math.min(600, prefs.wpm + delta));
    savePrefs();
    renderDock();
  }

  function stopReading() {
    if (!r) return;
    clearTimeout(r.timer);
    if (r.index < r.tokens.length) bookmark();
    r = null;
  }

  const leaveReading = () => { const id = r?.id; stopReading(); if (id) openDetail(id); else open(); };
  $('tf-quit').onclick = leaveReading;
  $('tf-home').onclick = leaveReading;
  $('tf-test').onclick = () => {
    const id = r?.id;
    stopReading();
    const t = get(id);
    if (!t) return open();
    if (studyReady(t) && t.study.questions.length) startActivity('quiz', id); else openDetail(id);
  };
  $('tf-play').onclick = () => (r?.playing ? pause() : play());
  $('tf-center').onclick = () => (r?.playing ? pause() : play());
  $('tf-slower').onclick = () => setWpm(-20);
  $('tf-faster').onclick = () => setWpm(20);
  $('tf-prev').onclick = () => jump(-1);
  $('tf-next').onclick = () => jump(1);
  $('tf-size').onclick = () => { UI.cycleTextSize(); if (r) fit(); };
  window.addEventListener('resize', () => { if (r && document.body.dataset.screen === 'text-flash') fit(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && r?.playing) pause(); });

  // ---------- Wiring ----------
  $('texts-back').onclick = () => UI.goTitle();
  $('texts-camera').onclick = () => openEdit(null, { camera: true });
  $('texts-paste').onclick = () => openEdit(null);
  $('texts-file').onclick = () => openEdit(null, { file: true });
  $('texts-link').onclick = () => openEdit(null, { link: true });

  window.SpellModes['text-flash'] = {
    onKey(e) {
      if (!r) return;
      if (e.key === 'Escape') return leaveReading();
      if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); return r.playing ? pause() : play(); }
      if (e.key === '+' || e.key === 'ArrowUp') { e.preventDefault(); return setWpm(20); }
      if (e.key === '-' || e.key === 'ArrowDown') { e.preventDefault(); return setWpm(-20); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); return jump(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); return jump(1); }
    },
  };
  for (const [screen, back] of [['texts', 'texts-back'], ['text-detail', 'detail-back'], ['text-start', 'start-back']]) {
    window.SpellModes[screen] = { onKey(e) { if (e.key === 'Escape') $(back).click(); } };
  }

  window.SpellTextMode = { open, openDetail, count: () => load().length };
})();
