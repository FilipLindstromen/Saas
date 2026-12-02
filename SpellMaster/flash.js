/*
 * Flash and Mix (from LinguaFlash): words flash one at a time, Swedish then the foreign word.
 * The focus letter stays in the same place so the eye never has to move.
 * Mix adds a multiple-choice question after every three pairs.
 */
(function () {
  const UI = window.SpellUI;
  const P = window.SpellPairs;
  const { $ } = UI;
  const TOKENS_PER_MINUTE = 2400; // outlasts the fastest speed, so a timed stream never runs dry
  const DARK = '#10151e';

  let f = null;
  let last = null; // arguments of the last start, for "Kör igen"

  function start(args) {
    stop();
    last = args;
    const { pairs, photos, lang, settings } = args;
    const mixed = settings.mode === 'mix';
    const opts = { ...settings.training, repeatPairs: true, accelerate: true };
    const minTokens = settings.session ? settings.session * TOKENS_PER_MINUTE : null;
    const tokens = mixed
      ? P.buildMixedTokenStream(pairs, minTokens, opts)
      : minTokens ? P.buildTimedTokenStream(pairs, minTokens, opts) : P.buildTokenStream(pairs, opts);
    const wordColors = P.wordColors(pairs.length);
    f = {
      pairs, photos, lang, mixed, tokens, settings,
      index: 0, playing: false, timer: 0, ctrl: null,
      colors: settings.colors,
      wordColors,
      rainbow: P.rainbowColors(pairs.length),
      speech: opts.speech,
      remaining: minTokens ? settings.session * 60000 : null,
      lastPairStart: null, pairCount: 0,
      asked: 0, right: 0, quizLocked: false,
    };
    $('flash-done').hidden = true;
    $('flash-error').hidden = true;
    $('flash-quiz').hidden = true;
    renderDock();
    UI.show('flash');
    f.clock = setInterval(clockTick, 250);
    f.lastClock = performance.now();
    renderClock();
    play();
  }

  const hintOn = () => f.settings.svHint && !UI.hintDisabled();

  /** The token at the current position, skipping Swedish words while they are shown as a hint. */
  function resolve() {
    if (hintOn()) while (f.index < f.tokens.length && f.tokens[f.index].lang === 'sv') f.index++;
    return f.tokens[f.index] || null;
  }

  function clear() {
    clearTimeout(f.timer);
    f.ctrl?.abort();
    f.ctrl = null;
  }

  function schedule() {
    clear();
    const token = resolve();
    if (!token) return done();
    render(token);
    if (!f.playing || token.type === 'quiz') return;
    const ctrl = new AbortController();
    f.ctrl = ctrl;
    const pacing = new Promise((r) => { f.timer = setTimeout(r, P.durationMs(token, f.settings.wpm)); });
    const speech = f.speech && token.lang === 'en'
      ? window.SpellMedia.speakWord(token.text, f.lang, f.settings.voice, ctrl.signal).catch((err) => {
        if (ctrl.signal.aborted) return;
        f.speech = false;
        showError((err.message || 'Uppläsningen fungerar inte.') + ' Övningen fortsätter utan ljud.');
      })
      : Promise.resolve();
    Promise.all([pacing, speech]).then(() => {
      if (ctrl.signal.aborted || !f) return;
      f.index++;
      if (hintOn() && token.lang === 'en') {
        $('flash-word').querySelectorAll('.pre, .focus, .post').forEach(el => { el.textContent = ''; });
        f.timer = setTimeout(() => { if (!ctrl.signal.aborted && f?.playing) schedule(); }, Math.max(60, P.durationMs(token, f.settings.wpm) * 0.25));
      } else schedule();
    });
  }

  function play() {
    if (!f) return;
    if (f.index >= f.tokens.length || (f.remaining !== null && f.remaining <= 0)) return restart();
    f.playing = true;
    $('flash-done').hidden = true;
    renderDock();
    schedule();
  }
  function pause() {
    if (!f) return;
    f.playing = false;
    clear();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    renderDock();
  }
  function restart() {
    if (!f) return;
    clear();
    f.index = 0;
    f.lastPairStart = null;
    f.pairCount = 0;
    f.asked = f.right = 0;
    if (f.remaining !== null) f.remaining = f.settings.session * 60000;
    $('flash-done').hidden = true;
    play();
  }

  // ---------- Drawing ----------
  function identity(pi) {
    if (f.colors === 'rainbow') return f.rainbow[pi];
    if (f.colors === 'language') return P.LANGUAGE_COLORS.en;
    return f.wordColors[pi];
  }

  function render(token) {
    const stage = $('flash-stage');
    const isQuiz = token.type === 'quiz';
    $('flash-quiz').hidden = !isQuiz;
    $('flash-center').hidden = isQuiz;
    const pi = token.pairIndex;
    stage.style.background = f.colors === 'tint' && pi !== undefined ? P.mutedBackground(f.wordColors[pi]) : DARK;
    setPhoto(f.settings.training.photos && !isQuiz ? f.photos[pi] : null);
    renderProgress(token);
    if (isQuiz) return renderQuiz(token);

    const word = $('flash-word');
    const hint = $('flash-hint');
    if (token.type === 'gap') {
      word.querySelector('.pre').textContent = word.querySelector('.focus').textContent = word.querySelector('.post').textContent = '';
      hint.textContent = hintOn() ? f.pairs.find(pair => (pair.originalIndex ?? f.pairs.indexOf(pair)) === pi)?.sv || '' : '';
      return;
    }
    const { pre, focus, post } = P.splitAtOrp(token.text);
    const color = f.colors === 'language' ? P.LANGUAGE_COLORS[token.lang] : identity(pi);
    word.querySelector('.pre').textContent = pre;
    word.querySelector('.focus').textContent = focus;
    word.querySelector('.focus').style.color = color;
    word.querySelector('.post').textContent = post;
    word.lang = token.lang === 'sv' ? 'sv' : f.lang;
    word.classList.toggle('is-sv', token.lang === 'sv');
    const showHint = hintOn() && token.lang === 'en';
    hint.textContent = showHint ? token.svText : '';
    hint.style.color = showHint && (f.colors === 'word' || f.colors === 'tint') ? color : '';
    fit();
  }

  /** Count pairs and flash the finished pair's color as the next one starts. */
  function renderProgress(token) {
    if (token.type !== 'quiz') {
      const pairStart = f.index - token.wordIndexInPair;
      if (pairStart !== f.lastPairStart) {
        f.lastPairStart = pairStart;
        if (token.repetition === 0 || token.repetition === undefined) {
          f.pairCount++;
          window.SpellMeta.seen({ lang: f.lang, word: f.pairs[token.pairIndex]?.en });
        }
        const prev = f.tokens[pairStart - 1];
        if (f.settings.training.pairFlash && pairStart > 0 && prev && prev.type !== 'quiz' && !token.repetition) {
          const o = $('flash-overlay');
          o.style.background = identity(prev.pairIndex);
          o.classList.remove('is-on');
          void o.offsetWidth;
          o.classList.add('is-on');
        }
      }
    }
    const shown = Math.min(f.pairCount, f.pairs.length);
    $('flash-progress').textContent = f.remaining !== null ? `${f.pairCount} par` : `Par ${shown} / ${f.pairs.length}`;
  }

  function setPhoto(photo) {
    const img = $('flash-photo');
    const credit = $('flash-credit');
    if (!photo) { img.hidden = true; credit.hidden = true; return; }
    if (img.getAttribute('src') !== photo.src) img.src = photo.src;
    img.hidden = false;
    credit.hidden = false;
    credit.href = photo.url;
    credit.textContent = `Foto: ${photo.photographer} / Pexels`;
  }

  /** Shrink the word so both sides of the focus letter fit (the letter stays centered). */
  function fit() {
    const word = $('flash-word');
    word.style.fontSize = '';
    const stage = $('flash-center');
    const width = stage.clientWidth - 8;
    const height = stage.clientHeight - ($('flash-hint').offsetHeight * 2 + 24);
    const base = parseFloat(getComputedStyle(word).fontSize);
    const measure = (sel) => {
      const r = document.createRange();
      r.selectNodeContents(word.querySelector(sel));
      return r.getBoundingClientRect();
    };
    const pre = measure('.pre');
    const focus = measure('.focus');
    const post = measure('.post');
    const natural = 2 * Math.max(pre.width, post.width) + focus.width;
    const tall = Math.max(pre.height, focus.height, post.height, 1);
    const scale = Math.min(1, width / Math.max(1, natural), Math.max(0.2, height / tall));
    if (scale < 1) word.style.fontSize = Math.max(12, Math.floor(base * scale)) + 'px';
  }
  window.addEventListener('resize', () => {
    if (f && document.body.dataset.screen === 'flash') { const t = f.tokens[f.index]; if (t && !t.type) fit(); }
  });

  // ---------- Mix question ----------
  function renderQuiz(token) {
    const pair = f.pairs[token.pairIndex];
    $('flash-quiz-word').textContent = pair.sv;
    $('flash-quiz-word').style.color = f.colors === 'language' ? P.LANGUAGE_COLORS.sv : identity(token.pairIndex);
    const others = P.shuffle(f.pairs.filter((p) => p.en.toLowerCase() !== pair.en.toLowerCase()));
    const seen = new Set();
    const wrong = others.filter((p) => { const k = p.en.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
    const options = P.shuffle([pair, ...wrong]);
    f.quizOptions = options;
    f.quizLocked = false;
    const wrap = $('flash-quiz-options');
    wrap.innerHTML = '';
    wrap.dataset.count = options.length;
    options.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice';
      b.lang = f.lang;
      b.innerHTML = `<span class="option-key">${i + 1}</span><span class="choice-text"></span>`;
      b.lastChild.textContent = p.en;
      b.onclick = () => answerQuiz(p, pair);
      wrap.appendChild(b);
    });
  }

  function answerQuiz(choice, pair) {
    if (!f || f.quizLocked) return;
    f.quizLocked = true;
    f.asked++;
    const ok = choice === pair;
    window.SpellMeta.answer({ lang: f.lang, word: pair.en, ok });
    if (ok) { f.right++; UI.sfx.correct(); UI.buzz(12); } else { UI.sfx.wrong(); UI.buzz([30, 40, 30]); }
    [...$('flash-quiz-options').children].forEach((b, i) => {
      b.disabled = true;
      const p = f.quizOptions[i];
      b.classList.add(p === pair ? 'is-right' : p === choice ? 'is-wrong' : 'is-dim');
    });
    const run = f;
    setTimeout(() => {
      if (f !== run) return;
      f.index++;
      f.playing = true;
      renderDock();
      schedule();
    }, ok ? 900 : 1600);
  }

  // ---------- Clock, end, errors ----------
  function clockTick() {
    if (!f) return;
    const now = performance.now();
    const dt = now - f.lastClock;
    f.lastClock = now;
    if (document.hidden && f.playing) pause();
    if (f.remaining === null || !f.playing) return;
    f.remaining -= dt;
    renderClock();
    if (f.remaining <= 0) done(true);
  }
  function renderClock() {
    if (f.remaining === null) { $('flash-clock').textContent = ''; return; }
    const sec = Math.max(0, Math.ceil(f.remaining / 1000));
    $('flash-clock').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  function done(timeUp) {
    f.playing = false;
    clear();
    renderDock();
    $('flash-quiz').hidden = true;
    UI.showResults({
      score: f.pairCount,
      practice: true,
      stats: f.mixed ? [[f.pairCount, 'Ordpar lästa'], [f.right + ' / ' + f.asked, 'Rätt på frågorna']]
        : [[f.settings.wpm, 'Ord / minut'], [f.pairs.length, 'Ordpar i listan']],
    });
  }

  let errorTimer;
  function showError(text) {
    const el = $('flash-error');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(errorTimer);
    errorTimer = setTimeout(() => { el.hidden = true; }, 5000);
  }

  function renderDock() {
    if (!f) return;
    $('flash-play').textContent = f.playing ? 'Paus' : 'Spela';
    $('flash-wpm').textContent = f.settings.wpm;
    const hb = $('flash-hint-btn');
    hb.disabled = UI.hintDisabled();
    hb.classList.toggle('is-on', hintOn());
    hb.setAttribute('aria-pressed', String(hintOn()));
  }

  function setWpm(delta) {
    f.settings.wpm = Math.max(100, Math.min(600, f.settings.wpm + delta));
    UI.saveSettings();
    renderDock();
  }

  function stop() {
    if (!f) return;
    clear();
    clearInterval(f.clock);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    f = null;
  }

  // ---------- Wiring ----------
  $('flash-play').onclick = () => (f?.playing ? pause() : play());
  $('flash-restart').onclick = restart;
  $('flash-faster').onclick = () => setWpm(20);
  $('flash-slower').onclick = () => setWpm(-20);
  $('flash-hint-btn').onclick = () => {
    f.settings.svHint = !f.settings.svHint;
    UI.saveSettings();
    renderDock();
    if (f.playing) schedule(); else { const t = resolve(); if (t) render(t); }
  };
  $('flash-size').onclick = () => { UI.cycleTextSize(); if (f) { const t = f.tokens[f.index]; if (t && !t.type) fit(); } };
  $('flash-quit').onclick = () => { stop(); UI.renderHome(); };
  $('flash-home').onclick = () => { stop(); UI.renderHome(); };
  $('flash-again').onclick = () => { if (last) start(last); };
  // Tap the word area to pause or play.
  $('flash-center').onclick = () => (f?.playing ? pause() : play());

  const mode = {
    start,
    onKey(e) {
      if (!f) return;
      if (e.key === 'Escape') { stop(); UI.renderHome(); return; }
      if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); return f.playing ? pause() : play(); }
      if (e.key === '+' || e.key === 'ArrowUp') { e.preventDefault(); return setWpm(20); }
      if (e.key === '-' || e.key === 'ArrowDown') { e.preventDefault(); return setWpm(-20); }
      if (e.key === 'r' || e.key === 'R') return restart();
      const n = Number(e.key);
      if (!$('flash-quiz').hidden && f.quizOptions && n >= 1 && n <= f.quizOptions.length) {
        $('flash-quiz-options').children[n - 1].click();
      }
    },
  };
  window.SpellModes.flash = mode;
  window.SpellModes.mix = mode;
})();
