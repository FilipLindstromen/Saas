/*
 * Skriv: the hard mode. The Swedish word is shown and the whole foreign word is
 * typed. Lives, timer, multiplier and levels work like Stavning, with double
 * points. Right apart from accents (lapiz for lápiz) counts, at normal points.
 */
(function () {
  const UI = window.SpellUI;
  const G = window.SpellGame;
  const R = window.SpellProgress;
  const Meta = window.SpellMeta;
  const { $ } = UI;
  const HEART = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.1 0 3.5 1.1 4.3 2.4.8-1.3 2.2-2.4 4.3-2.4 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z" fill="currentColor"/></svg>';

  let t = null;
  let raf = 0;
  let power = null;

  function start({ pairs, lang, settings, count = 0 }) {
    t = {
      lang, queue: count ? pairs.slice(0, count) : pairs, index: -1, timer: settings.timer,
      score: 0, streak: 0, bestStreak: 0, lives: G.LIVES, correct: 0, answered: 0, missed: [],
      level: 1, locked: true, shield: false, frozenUntil: 0, hint: 0,
    };
    power = power || Meta.createPowerBar($('type-powerups'), {
      fifty: () => {
        // In Skriv, 50/50 shows the first half of the word.
        if (!t || t.locked) return false;
        const half = Math.ceil([...t.current.en].length / 2);
        if (t.hint >= half) return false;
        t.hint = half;
        renderHint();
        $('type-input').focus();
        return true;
      },
      freeze: () => {
        if (!t || t.locked || t.timer === 'off' || performance.now() < t.frozenUntil) return false;
        t.frozenUntil = performance.now() + 5000;
        UI.banner('❄ Frys', 'Klockan står still i 5 sekunder.');
        $('type-input').focus();
        return true;
      },
      second: () => {
        if (!t || t.shield) return false;
        t.shield = true;
        $('type-shield').hidden = false;
        $('type-input').focus();
        return true;
      },
    });
    power.reset();
    $('type-shield').hidden = true;
    $('type-card').classList.remove('is-hot');
    $('type-label').textContent = `Skriv ordet på ${UI.LANGUAGES[lang].swedishName.toLowerCase()}`;
    $('type-input').lang = lang;
    renderHud();
    UI.show('type');
    next();
  }

  function next() {
    t.index++;
    if (t.index >= t.queue.length || t.lives <= 0) return finish();
    t.current = t.queue[t.index];
    t.locked = false;
    t.hint = 0;
    t.frozenUntil = 0;
    t.timeLimit = (G.timeForLevel(t.level) + 6) * (UI.TIMERS[t.timer].factor || 1);
    t.timeLeft = t.timeLimit;
    t.shownAt = performance.now();
    $('type-sv').textContent = t.current.sv;
    $('type-sv').classList.toggle('is-long', t.current.sv.length > 14);
    $('type-answer').textContent = '';
    $('type-answer').className = 'type-answer';
    $('type-revenge').hidden = !Meta.isRevenge(t.lang, t.current.en);
    renderHint();
    const input = $('type-input');
    input.value = '';
    input.disabled = false;
    input.classList.remove('is-right', 'is-wrong');
    $('type-submit').disabled = false;
    const card = $('type-card');
    card.classList.remove('is-correct', 'is-wrong', 'shake', 'enter');
    void card.offsetWidth;
    card.classList.add('enter');
    power.lock(false);
    input.focus();
    startTimer();
  }

  /** Letters given away by 50/50, the rest as blanks: "LÁ_ _ _". */
  function renderHint() {
    const el = $('type-hint');
    const chars = [...t.current.en];
    el.lang = t.lang;
    el.textContent = t.hint ? chars.map((c, i) => (c === ' ' ? '  ' : i < t.hint ? c.toLocaleUpperCase() : '_')).join(' ') : '';
  }

  function startTimer() {
    cancelAnimationFrame(raf);
    const fill = $('type-timer');
    $('type-card').classList.toggle('no-timer', t.timer === 'off');
    if (t.timer === 'off') return;
    t.lastTick = performance.now();
    const tick = (now) => {
      if (!t || t.locked) return;
      const frozen = now < t.frozenUntil;
      if (!document.hidden && !frozen) t.timeLeft -= (now - t.lastTick) / 1000;
      t.lastTick = now;
      const frac = Math.max(0, t.timeLeft / t.timeLimit);
      fill.style.transform = `scaleX(${frac})`;
      fill.classList.toggle('is-low', frac < 0.3 && !frozen);
      fill.classList.toggle('is-frozen', frozen);
      if (t.timeLeft <= 0) return answer(null);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function answer(typed) {
    if (!t || t.locked) return;
    t.locked = true;
    cancelAnimationFrame(raf);
    power.lock(true);
    t.answered++;
    const cur = t.current;
    const result = typed == null ? 'wrong' : R.checkTyped(typed, cur.en);
    const ok = result !== 'wrong';
    Meta.answer({ lang: t.lang, word: cur.en, ok, ms: performance.now() - t.shownAt });
    const shielded = !ok && t.shield;
    if (shielded) { t.shield = false; $('type-shield').hidden = true; }
    const card = $('type-card');
    const input = $('type-input');
    input.disabled = true;
    $('type-submit').disabled = true;
    const shown = $('type-answer');
    shown.lang = t.lang;
    let delay;
    if (ok) {
      const prevMult = G.multiplierFor(t.streak);
      const multiplier = G.multiplierFor(t.streak + 1);
      const base = G.pointsFor({ multiplier, timeLeftFraction: t.timer === 'off' ? 0 : t.timeLeft / t.timeLimit, level: t.level });
      // Double points for typing; a missing accent halves that back to normal.
      const gained = Math.round(base * (result === 'exact' ? 2 : 1) * (t.hint ? 0.5 : 1));
      t.streak++;
      t.bestStreak = Math.max(t.bestStreak, t.streak);
      t.correct++;
      t.score += gained;
      input.classList.add('is-right');
      card.classList.add('is-correct');
      shown.textContent = result === 'exact' ? cur.en : `Nästan! Med accent: ${cur.en}`;
      shown.classList.add(result === 'exact' ? 'is-right' : 'is-accent');
      UI.popPoints($('type-pop'), '+' + gained.toLocaleString('sv-SE'));
      UI.sfx.correct();
      UI.buzz(12);
      const newLevel = G.levelFor(t.correct);
      if (newLevel > t.level) {
        t.level = newLevel;
        UI.banner(`Nivå ${t.level}`, t.timer === 'off' ? 'Bra jobbat' : 'Snabbare nu');
        UI.sfx.level();
      } else if (multiplier > prevMult) {
        UI.banner(`×${multiplier}`, multiplier >= 3 ? 'I farten!' : 'Multiplikator');
        UI.sfx.combo();
      }
      UI.bumpMult($('type-mult'), multiplier > prevMult);
      card.classList.toggle('is-hot', multiplier >= 3);
      delay = result === 'exact' ? 1100 : 2000;
    } else {
      if (!shielded) { t.streak = 0; t.lives--; card.classList.remove('is-hot'); }
      t.missed.push({ word: cur.en, note: cur.sv });
      input.classList.add('is-wrong');
      card.classList.add('is-wrong', 'shake');
      shown.textContent = `Rätt svar: ${cur.en}`;
      shown.classList.add('is-wrong');
      UI.popPoints($('type-pop'), shielded ? '🛡 Skyddad!' : typed == null ? 'Tiden ute' : 'Fel', true);
      UI.sfx.wrong();
      UI.buzz([30, 40, 30]);
      delay = 2400;
    }
    renderHud();
    UI.speak(cur.en, t.lang);
    const run = t;
    if (t.lives <= 0 || t.index + 1 >= t.queue.length) setTimeout(() => { if (t === run) next(); }, delay);
    else UI.scrollNext('type', () => { if (t === run) next(); });
  }

  function renderHud() {
    $('type-score').textContent = t.score.toLocaleString('sv-SE');
    const mult = G.multiplierFor(t.streak);
    $('type-mult').textContent = '×' + mult;
    $('type-mult').dataset.level = mult;
    $('type-level').textContent = 'Nivå ' + t.level;
    $('type-streak').textContent = t.streak >= 2 ? `🔥 ${t.streak} i rad` : '';
    const lives = $('type-lives');
    lives.innerHTML = '';
    for (let i = 0; i < Math.max(G.LIVES, t.lives); i++) {
      const h = document.createElement('span');
      h.className = 'heart' + (i < t.lives ? '' : ' is-lost');
      h.innerHTML = HEART;
      lives.appendChild(h);
    }
    lives.setAttribute('aria-label', `${t.lives} liv kvar`);
  }

  function finish() {
    cancelAnimationFrame(raf);
    if (!t) return;
    const g = t;
    t = null;
    UI.showResults({
      score: g.score,
      stats: [
        [g.correct, 'Rätt'],
        [(g.answered ? Math.round((g.correct / g.answered) * 100) : 0) + '%', 'Träffsäkerhet'],
        [g.bestStreak, 'Längsta svit'],
        [g.level, 'Nivå'],
      ],
      missed: g.missed,
    });
  }

  $('type-form').onsubmit = (e) => {
    e.preventDefault();
    const value = $('type-input').value;
    if (!t || t.locked || !value.trim()) return;
    answer(value);
  };
  $('type-input').addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(); });
  $('type-quit').onclick = finish;

  window.SpellModes.type = {
    start,
    onKey(e) {
      if (!t) return;
      if (e.key === 'Escape') return finish();
      // Typing anywhere goes into the answer field.
      if (!t.locked && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) $('type-input').focus();
    },
  };
})();
