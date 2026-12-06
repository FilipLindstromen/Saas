/*
 * Lär dig modes, calm and without lives or score:
 *  - Lyssna: the foreign word is read aloud, pick how it is written.
 *  - Bygg ordet: the Swedish word is shown, put the letter tiles in order.
 *  - Memory: flip two cards at a time and match Swedish with the translation.
 * Words arrive ordered by app.js: missed and due words first.
 */
(function () {
  const UI = window.SpellUI;
  const P = window.SpellPairs;
  const Meta = window.SpellMeta;
  const { $ } = UI;
  const ROUND = 10; // words per Lyssna / Bygg ordet round
  const lower = (t) => t.toLocaleLowerCase();
  const stripAccents = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');

  function results(name, { correct, answered, missed, extra = [] }) {
    UI.showResults({
      score: correct,
      scoreLabel: 'Rätt svar',
      title: correct === answered && answered ? 'Felfritt!' : 'Bra tränat!',
      message: 'Orden du missade kommer först nästa gång – det är så de fastnar.',
      stats: [
        [correct, 'Rätt'],
        [(answered ? Math.round((correct / answered) * 100) : 0) + '%', 'Träffsäkerhet'],
        ...extra,
      ],
      missed,
    });
  }

  /** Up to three wrong options with a different translation. */
  function distractors(pairs, pair, count = 3) {
    const seen = new Set([lower(pair.en)]);
    const out = [];
    for (const p of P.shuffle(pairs)) {
      const k = lower(p.en);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(p);
      if (out.length === count) break;
    }
    return out;
  }

  // =================== Lyssna ===================
  let L = null;
  let speechCtrl = null;

  function startListen({ pairs, lang, settings }) {
    L = { pairs, lang, settings, items: pairs.slice(0, Math.min(ROUND, pairs.length)), pos: -1, correct: 0, answered: 0, missed: [], locked: true, noVoice: false };
    UI.show('listen');
    nextListen();
  }

  function nextListen() {
    L.pos++;
    if (L.pos >= L.items.length) return finishListen();
    const pair = L.items[L.pos];
    L.pair = pair;
    L.options = P.shuffle([pair, ...distractors(L.pairs, pair)]);
    L.locked = false;
    L.shownAt = performance.now();
    $('listen-progress').textContent = `${L.pos + 1} / ${L.items.length}`;
    $('listen-right').textContent = `${L.correct} rätt`;
    $('listen-revenge').hidden = !Meta.isRevenge(L.lang, pair.en);
    $('listen-hint').textContent = L.noVoice ? pair.sv : '';
    $('listen-hint').classList.toggle('is-fallback', L.noVoice);
    const card = $('listen-card');
    card.classList.remove('is-correct', 'is-wrong', 'shake', 'enter');
    void card.offsetWidth;
    card.classList.add('enter');
    const wrap = $('listen-options');
    wrap.innerHTML = '';
    wrap.dataset.count = L.options.length;
    L.options.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice';
      b.lang = L.lang;
      b.innerHTML = `<span class="option-key">${i + 1}</span><span class="choice-text"></span>`;
      b.lastChild.textContent = p.en;
      b.onclick = () => answerListen(p, b);
      wrap.appendChild(b);
    });
    setTimeout(() => { if (L && L.pair === pair) play(); }, 250);
  }

  async function play() {
    if (!L) return;
    const { pair, lang, settings } = L;
    const btn = $('listen-play');
    btn.classList.remove('is-playing');
    void btn.offsetWidth;
    btn.classList.add('is-playing');
    if (settings.voice === 'elevenlabs') {
      speechCtrl?.abort();
      speechCtrl = new AbortController();
      try { await window.SpellMedia.speakWord(pair.en, lang, 'elevenlabs', speechCtrl.signal); return; } catch (err) { if (err.name === 'AbortError') return; }
    }
    if (!UI.speak(pair.en, lang)) {
      // No voice for this language: fall back to reading the Swedish word.
      L.noVoice = true;
      $('listen-hint').textContent = pair.sv;
      $('listen-hint').classList.add('is-fallback');
      $('listen-hint').title = 'Ingen röst hittades i webbläsaren – välj översättningen till det svenska ordet.';
    }
  }

  function answerListen(choice, btn) {
    if (!L || L.locked) return;
    L.locked = true;
    L.answered++;
    const pair = L.pair;
    const ok = choice === pair;
    Meta.answer({ lang: L.lang, word: pair.en, ok, ms: performance.now() - L.shownAt });
    [...$('listen-options').children].forEach((b, i) => {
      b.disabled = true;
      const p = L.options[i];
      b.classList.add(p === pair ? 'is-right' : b === btn ? 'is-wrong' : 'is-dim');
    });
    $('listen-hint').textContent = `${pair.en} = ${pair.sv}`;
    $('listen-hint').classList.remove('is-fallback');
    const card = $('listen-card');
    if (ok) {
      L.correct++;
      card.classList.add('is-correct');
      UI.popPoints($('listen-pop'), 'Rätt!');
      UI.sfx.correct();
      UI.buzz(12);
    } else {
      L.missed.push({ word: pair.en, note: pair.sv });
      card.classList.add('is-wrong', 'shake');
      UI.popPoints($('listen-pop'), 'Lyssna igen', true);
      UI.sfx.wrong();
      UI.buzz([30, 40, 30]);
      setTimeout(() => { if (L && L.pair === pair) play(); }, 500);
    }
    $('listen-right').textContent = `${L.correct} rätt`;
    const run = L;
    if (L.pos + 1 >= L.items.length) setTimeout(() => { if (L === run) nextListen(); }, ok ? 1100 : 2400);
    else UI.scrollNext('listen', () => { if (L === run) nextListen(); });
  }

  function finishListen() {
    if (!L) return;
    const g = L;
    L = null;
    speechCtrl?.abort();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    results('Lyssna', { correct: g.correct, answered: g.answered, missed: g.missed, extra: [[g.answered, 'Ord']] });
  }

  $('listen-quit').onclick = finishListen;
  $('listen-play').onclick = play;

  window.SpellModes.listen = {
    start: startListen,
    onKey(e) {
      if (!L) return;
      if (e.key === 'Escape') return finishListen();
      if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); return play(); }
      const n = Number(e.key);
      const btn = $('listen-options').children[n - 1];
      if (!L.locked && n >= 1 && btn) btn.click();
    },
  };

  // =================== Bygg ordet ===================
  let B = null;

  function startBuild({ pairs, lang }) {
    // Short words build best; fall back to everything if the list only has long ones.
    let usable = pairs.filter((p) => p.en.length <= 14 && p.enWords.length <= 2);
    if (!usable.length) usable = pairs;
    B = { lang, items: usable.slice(0, Math.min(ROUND, usable.length)), pos: -1, correct: 0, answered: 0, missed: [], hints: 0 };
    UI.show('build');
    nextBuild();
  }

  function nextBuild() {
    B.pos++;
    if (B.pos >= B.items.length) return finishBuild();
    const pair = B.items[B.pos];
    const chars = [...pair.en];
    B.pair = pair;
    B.chars = chars;
    B.slots = chars.map((c, i) => (c === ' ' ? null : i)).filter((i) => i !== null); // positions to fill
    B.tiles = P.shuffle(B.slots.map((i) => ({ ch: chars[i], used: false })));
    // Never start already solved.
    if (B.tiles.length > 1 && B.tiles.every((t, k) => t.ch === chars[B.slots[k]])) B.tiles.push(B.tiles.shift());
    B.placed = [];
    B.mistakes = 0;
    B.hinted = false;
    B.locked = false;
    B.recorded = false;
    B.shownAt = performance.now();
    $('build-progress').textContent = `${B.pos + 1} / ${B.items.length}`;
    $('build-right').textContent = `${B.correct} rätt`;
    $('build-sv').textContent = pair.sv;
    $('build-revenge').hidden = !Meta.isRevenge(B.lang, pair.en);
    $('build-note').textContent = '';
    const card = $('build-card');
    card.classList.remove('is-correct', 'is-wrong', 'shake', 'enter');
    void card.offsetWidth;
    card.classList.add('enter');
    renderBuild();
  }

  function renderBuild() {
    const slots = $('build-slots');
    slots.innerHTML = '';
    slots.lang = B.lang;
    let k = 0;
    B.chars.forEach((c) => {
      if (c === ' ') { slots.appendChild(Object.assign(document.createElement('span'), { className: 'build-gap' })); return; }
      const tileIndex = B.placed[k++];
      const el = document.createElement('span');
      el.className = 'build-slot' + (tileIndex != null ? ' is-filled' : '');
      el.textContent = tileIndex != null ? B.tiles[tileIndex].ch.toLocaleUpperCase() : '';
      slots.appendChild(el);
    });
    const wrap = $('build-tiles');
    wrap.innerHTML = '';
    B.tiles.forEach((t, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'build-tile';
      b.lang = B.lang;
      b.textContent = t.ch.toLocaleUpperCase();
      b.disabled = t.used || B.locked;
      b.setAttribute('aria-label', `Bokstav ${t.ch}`);
      b.onclick = () => placeTile(i);
      wrap.appendChild(b);
    });
    $('build-undo').disabled = !B.placed.length || B.locked;
    $('build-hint').disabled = B.locked;
    $('build-skip').disabled = B.locked;
  }

  function placeTile(i) {
    if (!B || B.locked || B.tiles[i].used) return;
    B.tiles[i].used = true;
    B.placed.push(i);
    UI.sfx.tile();
    if (B.placed.length === B.slots.length) return checkBuild();
    renderBuild();
  }
  function undo() {
    if (!B || B.locked || !B.placed.length) return;
    B.tiles[B.placed.pop()].used = false;
    renderBuild();
  }
  const built = () => B.placed.map((i) => B.tiles[i].ch).join('');
  const target = () => B.slots.map((i) => B.chars[i]).join('');

  function checkBuild() {
    if (lower(built()) === lower(target())) return solved(true);
    B.mistakes++;
    if (!B.recorded) { B.recorded = true; Meta.answer({ lang: B.lang, word: B.pair.en, ok: false }); }
    B.locked = true;
    renderBuild();
    $('build-card').classList.add('shake');
    $('build-note').textContent = 'Inte riktigt – prova igen.';
    UI.sfx.wrong();
    UI.buzz([30, 40, 30]);
    const run = B;
    setTimeout(() => {
      if (B !== run) return;
      $('build-card').classList.remove('shake');
      // Keep the correct beginning, take back the rest.
      const goal = target();
      let keep = 0;
      while (keep < B.placed.length && lower(B.tiles[B.placed[keep]].ch) === lower(goal[keep])) keep++;
      for (const i of B.placed.splice(keep)) B.tiles[i].used = false;
      B.locked = false;
      renderBuild();
    }, 700);
  }

  function hint() {
    if (!B || B.locked) return;
    B.hinted = true;
    B.hints++;
    const goal = target();
    let keep = 0;
    while (keep < B.placed.length && lower(B.tiles[B.placed[keep]].ch) === lower(goal[keep])) keep++;
    for (const i of B.placed.splice(keep)) B.tiles[i].used = false;
    const want = lower(goal[B.placed.length]);
    const i = B.tiles.findIndex((t) => !t.used && lower(t.ch) === want);
    if (i >= 0) placeTile(i);
    else renderBuild();
  }

  function skip() {
    if (!B || B.locked) return;
    if (!B.recorded) { B.recorded = true; Meta.answer({ lang: B.lang, word: B.pair.en, ok: false }); }
    solved(false);
  }

  function solved(byPlayer) {
    B.locked = true;
    B.answered++;
    const clean = byPlayer && !B.mistakes && !B.hinted;
    if (clean) Meta.answer({ lang: B.lang, word: B.pair.en, ok: true, ms: performance.now() - B.shownAt });
    else if (!B.recorded) Meta.seen({ lang: B.lang, word: B.pair.en });
    if (clean) B.correct++;
    else B.missed.push({ word: B.pair.en, note: B.pair.sv });
    // Show the whole word in the slots.
    B.placed = [];
    B.tiles.forEach((t) => { t.used = false; });
    for (const pos of B.slots) {
      const i = B.tiles.findIndex((t) => !t.used && lower(t.ch) === lower(B.chars[pos]));
      if (i >= 0) { B.tiles[i].used = true; B.placed.push(i); }
    }
    renderBuild();
    const card = $('build-card');
    card.classList.add(byPlayer ? 'is-correct' : 'is-wrong');
    $('build-note').textContent = byPlayer ? (clean ? 'Perfekt!' : 'Rätt till slut!') : `Ordet är ${B.pair.en}.`;
    UI.popPoints($('build-pop'), byPlayer ? 'Rätt!' : 'Nästa gång!', !byPlayer);
    if (byPlayer) { UI.sfx.correct(); UI.buzz(12); }
    UI.speak(B.pair.en, B.lang);
    $('build-right').textContent = `${B.correct} rätt`;
    const run = B;
    if (B.pos + 1 >= B.items.length) setTimeout(() => { if (B === run) nextBuild(); }, byPlayer ? 1200 : 2200);
    else UI.scrollNext('build', () => { if (B === run) nextBuild(); });
  }

  function finishBuild() {
    if (!B) return;
    const g = B;
    B = null;
    results('Bygg ordet', { correct: g.correct, answered: g.answered, missed: g.missed, extra: [[g.hints, 'Ledtrådar']] });
  }

  $('build-quit').onclick = finishBuild;
  $('build-undo').onclick = undo;
  $('build-hint').onclick = hint;
  $('build-skip').onclick = skip;

  window.SpellModes.build = {
    start: startBuild,
    onKey(e) {
      if (!B) return;
      if (e.key === 'Escape') return finishBuild();
      if (e.key === 'Backspace') { e.preventDefault(); return undo(); }
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = lower(e.key);
      let i = B.tiles.findIndex((t) => !t.used && lower(t.ch) === k);
      if (i < 0) i = B.tiles.findIndex((t) => !t.used && stripAccents(lower(t.ch)) === stripAccents(k));
      if (i >= 0) { e.preventDefault(); placeTile(i); }
    },
  };

  // =================== Memory ===================
  const MEMORY_PAIRS = 6;
  let M = null;

  function startMemory({ pairs, lang }) {
    const chosen = [];
    const seenEn = new Set();
    const seenSv = new Set();
    for (const p of pairs) {
      if (seenEn.has(lower(p.en)) || seenSv.has(lower(p.sv))) continue;
      seenEn.add(lower(p.en));
      seenSv.add(lower(p.sv));
      chosen.push(p);
      if (chosen.length === MEMORY_PAIRS) break;
    }
    const cards = P.shuffle(chosen.flatMap((p, id) => [
      { id, text: p.sv, lang: 'sv', side: 'sv' },
      { id, text: p.en, lang, side: 'en' },
    ]));
    M = { lang, pairs: chosen, cards, open: [], matched: 0, moves: 0, started: performance.now(), locked: false };
    UI.show('memory');
    renderMemory();
  }

  function renderMemory() {
    const grid = $('memory-grid');
    grid.innerHTML = '';
    grid.dataset.count = M.cards.length;
    M.cards.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'memory-card' + (c.done ? ' is-done' : '') + (M.open.includes(i) || c.done ? ' is-open' : '') + ' is-' + c.side;
      b.disabled = Boolean(c.done);
      b.innerHTML = '<span class="memory-inner"><span class="memory-back" aria-hidden="true">?</span><span class="memory-front"></span></span>';
      const front = b.querySelector('.memory-front');
      front.textContent = c.text;
      front.lang = c.lang;
      // Long single words shrink instead of breaking in the middle.
      front.classList.toggle('is-long', Math.max(...c.text.split(/\s+/).map((w) => w.length)) > 8);
      b.setAttribute('aria-label', M.open.includes(i) || c.done ? c.text : `Kort ${i + 1}, dolt`);
      b.onclick = () => flip(i);
      grid.appendChild(b);
    });
    $('memory-progress').textContent = `${M.matched} / ${M.pairs.length} par`;
    $('memory-right').textContent = `${M.moves} drag`;
  }

  function flip(i) {
    if (!M || M.locked || M.open.includes(i) || M.cards[i].done) return;
    M.open.push(i);
    UI.sfx.tile();
    if (M.open.length < 2) return renderMemory();
    M.moves++;
    const [a, b] = M.open.map((k) => M.cards[k]);
    if (a.id === b.id) {
      a.done = b.done = true;
      M.open = [];
      M.matched++;
      Meta.seen({ lang: M.lang, word: M.pairs[a.id].en });
      UI.sfx.correct();
      UI.buzz(12);
      renderMemory();
      if (M.matched === M.pairs.length) setTimeout(finishMemory, 700);
      return;
    }
    M.locked = true;
    renderMemory();
    const run = M;
    setTimeout(() => {
      if (M !== run) return;
      M.open = [];
      M.locked = false;
      renderMemory();
    }, 950);
  }

  function finishMemory() {
    if (!M) return;
    const g = M;
    M = null;
    const seconds = Math.round((performance.now() - g.started) / 1000);
    UI.showResults({
      score: g.matched,
      scoreLabel: 'Par hittade',
      title: g.matched === g.pairs.length ? (g.moves <= g.pairs.length + 3 ? 'Vilket minne!' : 'Alla par hittade!') : 'Bra tränat!',
      message: 'Ju färre drag, desto bättre minne. Prova igen och slå dig själv.',
      stats: [
        [g.moves, 'Drag'],
        [`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, 'Tid'],
      ],
      missed: [],
    });
  }

  $('memory-quit').onclick = finishMemory;

  window.SpellModes.memory = {
    start: startMemory,
    onKey(e) { if (M && e.key === 'Escape') finishMemory(); },
  };
})();
