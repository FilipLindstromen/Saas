/*
 * Flerval (multiple choice, from LinguaFlash): a Swedish word, pick the right translation of four.
 * Also runs the daily challenge: 60 seconds, the same words for everyone, no power-ups.
 * Plugga text passes `questions` ({ question, answer, wrong[3] }) instead of word pairs.
 */
(function () {
  const UI = window.SpellUI;
  const G = window.SpellGame;
  const P = window.SpellPairs;
  const { $ } = UI;
  const BONUS_MS = 10000; // speed bonus shrinks to zero over 10 seconds

  let q = null;
  let raf = 0;
  let power = null;

  function start({ pairs, lang, settings, ordered = false, daily = false, count = 0, questions, run, onItem }) {
    const sessionMs = daily || questions ? (daily ? 60000 : null) : settings.session && !count ? settings.session * 60000 : null;
    if (questions) pairs = questions;
    q = {
      pairs, lang, daily, run, onItem, questions: Boolean(questions), bonusMs: questions ? 2 * BONUS_MS : BONUS_MS,
      // Ordered: the caller already put missed/due words first (or fixed the daily order).
      queue: (ordered ? pairs.map((_, i) => i) : P.shuffle(pairs.map((_, i) => i))).slice(0, count || Infinity),
      pos: -1,
      score: 0, streak: 0, bestStreak: 0, correct: 0, answered: 0, missed: [], log: [],
      sessionMs, remaining: sessionMs,
      elapsed: 0, last: 0, locked: true, shield: false, frozenUntil: 0,
    };
    $('quiz-card').classList.remove('is-hot');
    $('quiz-daily').hidden = !daily;
    document.querySelector('#quiz-card .card-lang').textContent = questions ? '❓ Fråga om texten' : '🇸🇪 Svenska';
    power = power || window.SpellMeta.createPowerBar($('quiz-powerups'), {
      fifty: () => {
        if (!q || q.locked) return false;
        const wrong = [...document.querySelectorAll('#quiz-options .choice:not(.is-gone)')].filter((b) => Number(b.dataset.index) !== q.target);
        if (!wrong.length) return false;
        P.shuffle(wrong).slice(0, Math.min(2, wrong.length)).forEach((b) => { b.classList.add('is-gone'); b.disabled = true; });
        return true;
      },
      freeze: () => {
        if (!q || q.locked || performance.now() < q.frozenUntil) return false;
        q.frozenUntil = performance.now() + 5000;
        UI.banner('❄ Frys', 'Bonusklockan står still i 5 sekunder.');
        return true;
      },
      second: () => {
        if (!q || q.shield) return false;
        q.shield = true;
        $('quiz-shield').hidden = false;
        return true;
      },
    });
    $('quiz-powerups').hidden = daily;
    $('quiz-shield').hidden = true;
    power.reset();
    renderHud();
    UI.show('quiz');
    next();
    q.last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function next() {
    q.pos++;
    if (q.pos >= q.queue.length) {
      if (!q.sessionMs) return finish();
      q.queue = P.shuffle(q.queue);
      q.pos = 0;
    }
    const target = q.queue[q.pos];
    const pair = q.pairs[target];
    if (q.questions) return nextQuestion(pair);
    // Wrong options never share the right translation.
    const others = P.shuffle(q.pairs.map((_, i) => i).filter((i) => i !== target && q.pairs[i].en.toLowerCase() !== pair.en.toLowerCase()));
    const seen = new Set([pair.en.toLowerCase()]);
    const wrong = [];
    for (const i of others) {
      const k = q.pairs[i].en.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      wrong.push(i);
      if (wrong.length === 3) break;
    }
    q.target = target;
    q.options = P.shuffle([target, ...wrong]);
    q.elapsed = 0;
    q.frozenUntil = 0;
    q.locked = false;
    $('quiz-revenge').hidden = q.daily || !window.SpellMeta.isRevenge(q.lang, pair.en);
    power.lock(false);

    const card = $('quiz-card');
    card.classList.remove('is-correct', 'is-wrong', 'shake', 'enter');
    void card.offsetWidth;
    card.classList.add('enter');
    $('quiz-word').textContent = pair.sv;
    $('quiz-word').lang = 'sv';
    $('quiz-word').classList.remove('is-question');
    $('quiz-options').classList.remove('is-text');
    $('quiz-word').classList.toggle('is-long', pair.sv.length > 14);

    const wrap = $('quiz-options');
    wrap.innerHTML = '';
    wrap.dataset.count = q.options.length;
    q.options.forEach((index, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice';
      b.lang = q.lang;
      b.dataset.index = index;
      b.innerHTML = `<span class="option-key">${i + 1}</span><span class="choice-text"></span>`;
      b.lastChild.textContent = q.pairs[index].en;
      if (q.pairs[index].en.length > 18) b.classList.add('is-long');
      b.onclick = () => answer(index);
      wrap.appendChild(b);
    });
    renderHud();
  }

  /** A question about a text: option 0 is the right answer. */
  function nextQuestion(item) {
    q.item = item;
    q.optionTexts = [item.answer, ...item.wrong];
    q.target = 0;
    q.options = P.shuffle([0, 1, 2, 3]);
    q.elapsed = 0;
    q.frozenUntil = 0;
    q.locked = false;
    $('quiz-revenge').hidden = true;
    power.lock(false);
    const card = $('quiz-card');
    card.classList.remove('is-correct', 'is-wrong', 'shake', 'enter');
    void card.offsetWidth;
    card.classList.add('enter');
    $('quiz-word').textContent = item.question;
    $('quiz-word').lang = q.lang;
    $('quiz-word').classList.add('is-long', 'is-question');
    const wrap = $('quiz-options');
    wrap.innerHTML = '';
    wrap.dataset.count = 4;
    wrap.classList.add('is-text');
    q.options.forEach((index, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice is-long';
      b.lang = q.lang;
      b.dataset.index = index;
      b.innerHTML = `<span class="option-key">${i + 1}</span><span class="choice-text"></span>`;
      b.lastChild.textContent = q.optionTexts[index];
      b.onclick = () => answer(index);
      wrap.appendChild(b);
    });
    renderHud();
  }

  function tick(now) {
    if (!q) return;
    const dt = document.hidden ? 0 : now - q.last;
    q.last = now;
    const frozen = now < q.frozenUntil;
    if (!q.locked && !frozen) q.elapsed += dt;
    $('quiz-timer').classList.toggle('is-frozen', frozen);
    if (q.sessionMs) {
      q.remaining -= dt;
      $('quiz-clock').textContent = clock(q.remaining);
      if (q.remaining <= 0 && !q.locked) return finish();
    }
    const frac = Math.max(0, 1 - q.elapsed / q.bonusMs);
    const fill = $('quiz-timer');
    fill.style.transform = `scaleX(${frac})`;
    fill.classList.toggle('is-low', frac < 0.3);
    raf = requestAnimationFrame(tick);
  }

  const clock = (ms) => {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  };

  function answer(index) {
    if (!q || q.locked) return;
    q.locked = true;
    q.answered++;
    power.lock(true);
    const pair = q.questions ? { en: q.item.question, sv: q.item.answer } : q.pairs[q.target];
    const ok = index === q.target;
    q.log.push(ok);
    if (!q.questions) window.SpellMeta.answer({ lang: q.lang, word: pair.en, ok, ms: q.elapsed });
    else q.onItem?.(q.item, ok);
    const shielded = !ok && q.shield;
    if (shielded) { q.shield = false; $('quiz-shield').hidden = true; }
    document.querySelectorAll('#quiz-options .choice').forEach((b) => {
      b.disabled = true;
      const i = Number(b.dataset.index);
      if (i === q.target) b.classList.add('is-right');
      else if (i === index) b.classList.add('is-wrong');
      else b.classList.add('is-dim');
    });
    const card = $('quiz-card');
    if (ok) {
      const prevMult = G.multiplierFor(q.streak);
      const multiplier = G.multiplierFor(q.streak + 1);
      const gained = G.pointsFor({ multiplier, timeLeftFraction: 1 - q.elapsed / q.bonusMs, level: 1 });
      q.streak++;
      q.bestStreak = Math.max(q.bestStreak, q.streak);
      q.correct++;
      q.score += gained;
      card.classList.add('is-correct');
      UI.popPoints($('quiz-pop'), '+' + gained.toLocaleString('sv-SE'));
      UI.sfx.correct();
      UI.buzz(12);
      if (multiplier > prevMult) { UI.banner(`×${multiplier}`, multiplier >= 3 ? 'I farten!' : 'Multiplikator'); UI.sfx.combo(); }
      UI.bumpMult($('quiz-mult'), multiplier > prevMult);
      card.classList.toggle('is-hot', multiplier >= 3);
    } else {
      if (!shielded) { q.streak = 0; card.classList.remove('is-hot'); }
      q.missed.push({ word: pair.en, note: pair.sv });
      card.classList.add('is-wrong', 'shake');
      UI.popPoints($('quiz-pop'), shielded ? '🛡 Sviten räddad!' : 'Fel', true);
      UI.sfx.wrong();
      UI.buzz([30, 40, 30]);
    }
    renderHud();
    const game = q;
    const go = () => {
      if (q !== game) return;
      if (q.sessionMs && q.remaining <= 0) finish(); else next();
    };
    // The clock ran out or this was the last question: no next card to scroll to.
    if ((q.sessionMs && q.remaining <= 0) || (!q.sessionMs && q.pos + 1 >= q.queue.length)) setTimeout(go, ok ? 800 : 1600);
    else UI.scrollNext('quiz', go);
  }

  function renderHud() {
    $('quiz-score').textContent = q.score.toLocaleString('sv-SE');
    const mult = G.multiplierFor(q.streak);
    $('quiz-mult').textContent = '×' + mult;
    $('quiz-mult').dataset.level = mult;
    $('quiz-streak').textContent = q.streak >= 2 ? `🔥 ${q.streak} i rad` : '';
    $('quiz-progress').textContent = q.sessionMs ? `${q.correct} rätt` : `${Math.min(q.pos + 1, q.queue.length)} / ${q.queue.length}`;
    if (!q.sessionMs) $('quiz-clock').textContent = '';
  }

  function finish() {
    cancelAnimationFrame(raf);
    const g = q;
    q = null;
    UI.showResults({
      score: g.score,
      stats: [
        [g.correct, 'Rätt'],
        [(g.answered ? Math.round((g.correct / g.answered) * 100) : 0) + '%', 'Träffsäkerhet'],
        [g.bestStreak, 'Längsta svit'],
        [g.answered, 'Frågor'],
      ],
      missed: g.missed,
      daily: g.daily ? { log: g.log, correct: g.correct, answered: g.answered, lang: g.lang } : null,
      ...(g.run || {}),
    });
  }

  $('quiz-quit').onclick = () => { if (q) finish(); };

  window.SpellModes.quiz = {
    start,
    onKey(e) {
      if (!q) return;
      if (e.key === 'Escape') return finish();
      const n = Number(e.key);
      const btn = $('quiz-options').children[n - 1];
      if (!q.locked && n >= 1 && n <= q.options.length && btn && !btn.disabled) answer(q.options[n - 1]);
    },
  };
})();
