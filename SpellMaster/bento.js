/* Bento (from LinguaFlash): a Swedish word, tap the photo tile with its translation. */
(function () {
  const UI = window.SpellUI;
  const P = window.SpellPairs;
  const { $ } = UI;

  let b = null;

  function start({ pairs, photos, lang, settings }) {
    stop();
    const unique = P.uniqueTranslations(pairs);
    b = {
      pairs: unique, photos, lang,
      colors: settings.colors === 'rainbow' ? P.rainbowColors(unique.length) : P.wordColors(unique.length),
      language: settings.colors === 'language',
      round: P.createBentoRound(unique.length),
      timed: Boolean(settings.session),
      remaining: (settings.session || 0) * 60000,
      score: 0, attempts: 0, errors: [], missed: new Map(), time: 0,
      paused: false, locked: false, asked: 0, last: performance.now(),
    };
    $('bento-paused').hidden = true;
    UI.show('bento');
    b.clock = setInterval(tick, 200);
    nextQuestion();
  }

  function focusWord(el, text, color) {
    const { pre, focus, post } = P.splitAtOrp(text);
    el.textContent = '';
    el.append(pre);
    const span = document.createElement('span');
    span.className = 'focus';
    span.style.color = color;
    span.textContent = focus;
    el.append(span, post);
  }

  function nextQuestion() {
    if (b.round.target === null) return finish();
    b.errors = [];
    b.locked = false;
    b.elapsed = 0;
    focusWord($('bento-target'), b.pairs[b.round.target].sv, P.LANGUAGE_COLORS.sv);
    $('bento-feedback').textContent = 'Välj rutan med rätt översättning.';
    $('bento-feedback').className = 'bento-feedback';
    renderBoard();
    renderHud();
  }

  function renderBoard() {
    const grid = $('bento-grid');
    grid.innerHTML = '';
    grid.dataset.count = b.round.board.length;
    b.round.board.forEach((index, slot) => {
      const pair = b.pairs[index];
      const photo = b.photos[pair.originalIndex];
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile' + (photo ? ' has-photo' : '');
      tile.dataset.index = index;
      tile.style.setProperty('--tile', b.colors[index]);
      if (photo) {
        const img = document.createElement('img');
        img.src = photo.src;
        img.alt = '';
        img.onerror = () => { img.remove(); tile.classList.remove('has-photo'); };
        tile.appendChild(img);
      }
      const key = document.createElement('span');
      key.className = 'tile-key';
      key.textContent = slot + 1;
      const word = document.createElement('span');
      word.className = 'tile-word';
      word.lang = b.lang;
      focusWord(word, pair.en, b.language ? P.LANGUAGE_COLORS.en : b.colors[index]);
      tile.append(key, word);
      tile.onclick = () => choose(index, tile);
      grid.appendChild(tile);
    });
  }

  function tick() {
    if (!b) return;
    const now = performance.now();
    const dt = document.hidden ? 0 : now - b.last;
    b.last = now;
    if (document.hidden && !b.paused) pause();
    if (b.paused) return;
    if (!b.locked) b.elapsed += dt;
    if (b.timed) {
      b.remaining -= dt;
      renderHud();
      if (b.remaining <= 0) finish();
    }
  }

  function choose(index, tile) {
    if (!b || b.paused || b.locked || b.errors.includes(index)) return;
    b.attempts++;
    const pair = b.pairs[b.round.target];
    if (index !== b.round.target) {
      if (!b.errors.length) window.SpellMeta.answer({ lang: b.lang, word: pair.en, ok: false });
      b.errors.push(index);
      b.missed.set(pair.en, pair.sv);
      b.score = Math.max(0, b.score - 100);
      tile.classList.add('is-wrong');
      tile.disabled = true;
      $('bento-feedback').textContent = 'Inte riktigt. −100 poäng. Prova en annan ruta.';
      $('bento-feedback').className = 'bento-feedback is-bad';
      UI.sfx.wrong();
      UI.buzz([30, 40, 30]);
      renderHud();
      return;
    }
    b.locked = true;
    if (!b.errors.length) window.SpellMeta.answer({ lang: b.lang, word: pair.en, ok: true, ms: b.elapsed });
    const earned = P.bentoPoints(b.elapsed, b.errors.length);
    b.time += b.elapsed;
    b.score += earned;
    tile.classList.add('is-right');
    $('bento-feedback').textContent = `Rätt! +${earned.toLocaleString('sv-SE')} poäng`;
    $('bento-feedback').className = 'bento-feedback is-good';
    UI.sfx.correct();
    UI.buzz(12);
    renderHud();
    const run = b;
    setTimeout(() => {
      if (b !== run) return;
      b.round = P.advanceBento(b.round, b.timed, b.pairs.length);
      nextQuestion();
    }, 450);
  }

  function renderHud() {
    $('bento-score').textContent = b.score.toLocaleString('sv-SE');
    if (b.timed) {
      const sec = Math.max(0, Math.ceil(b.remaining / 1000));
      $('bento-meta').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    } else {
      $('bento-meta').textContent = `${b.round.correct} / ${b.pairs.length}`;
    }
  }

  function pause() {
    if (!b || b.paused) return;
    b.paused = true;
    $('bento-paused').hidden = false;
    $('bento-resume').focus();
  }
  function resume() {
    if (!b) return;
    b.paused = false;
    b.last = performance.now();
    $('bento-paused').hidden = true;
  }

  function finish() {
    if (!b) return;
    const g = b;
    stop();
    UI.showResults({
      score: g.score,
      stats: [
        [g.round.correct, 'Matchade'],
        [(g.attempts ? Math.round((g.round.correct / g.attempts) * 100) : 0) + '%', 'Träffsäkerhet'],
        [(g.round.correct ? (g.time / g.round.correct / 1000).toFixed(1) : '0') + ' s', 'Snittid'],
        [g.attempts - g.round.correct, 'Fel'],
      ],
      missed: [...g.missed].map(([word, note]) => ({ word, note })),
    });
  }

  function stop() {
    if (!b) return;
    clearInterval(b.clock);
    b = null;
  }

  $('bento-quit').onclick = finish;
  $('bento-pause').onclick = pause;
  $('bento-resume').onclick = resume;

  window.SpellModes.bento = {
    start,
    onKey(e) {
      if (!b) return;
      if (e.key === 'Escape') return finish();
      if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); return b.paused ? resume() : pause(); }
      const n = Number(e.key);
      const tiles = $('bento-grid').children;
      if (n >= 1 && n <= tiles.length) tiles[n - 1].click();
    },
  };
})();
