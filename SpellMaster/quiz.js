/* Flerval (multiple choice, from LinguaFlash): a Swedish word, pick the right translation of four. */
(function () {
  const UI = window.SpellUI;
  const G = window.SpellGame;
  const P = window.SpellPairs;
  const { $ } = UI;
  const BONUS_MS = 10000; // speed bonus shrinks to zero over 10 seconds

  let q = null;
  let raf = 0;

  function start({ pairs, lang, settings }) {
    q = {
      pairs, lang,
      queue: P.shuffle(pairs.map((_, i) => i)),
      pos: -1,
      score: 0, streak: 0, bestStreak: 0, correct: 0, answered: 0, missed: [],
      sessionMs: settings.session ? settings.session * 60000 : null,
      remaining: settings.session ? settings.session * 60000 : null,
      elapsed: 0, last: 0, locked: true,
    };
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
    q.locked = false;

    const card = $('quiz-card');
    card.classList.remove('is-correct', 'is-wrong', 'shake', 'enter');
    void card.offsetWidth;
    card.classList.add('enter');
    $('quiz-word').textContent = pair.sv;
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

  function tick(now) {
    if (!q) return;
    const dt = document.hidden ? 0 : now - q.last;
    q.last = now;
    if (!q.locked) q.elapsed += dt;
    if (q.sessionMs) {
      q.remaining -= dt;
      $('quiz-clock').textContent = clock(q.remaining);
      if (q.remaining <= 0 && !q.locked) return finish();
    }
    const frac = Math.max(0, 1 - q.elapsed / BONUS_MS);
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
    const pair = q.pairs[q.target];
    const ok = index === q.target;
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
      const gained = G.pointsFor({ multiplier, timeLeftFraction: 1 - q.elapsed / BONUS_MS, level: 1 });
      q.streak++;
      q.bestStreak = Math.max(q.bestStreak, q.streak);
      q.correct++;
      q.score += gained;
      card.classList.add('is-correct');
      UI.popPoints($('quiz-pop'), '+' + gained.toLocaleString('sv-SE'));
      UI.sfx.correct();
      UI.buzz(12);
      if (multiplier > prevMult) UI.banner(`×${multiplier}`, 'Multiplikator');
      UI.bumpMult($('quiz-mult'), multiplier > prevMult);
    } else {
      q.streak = 0;
      q.missed.push({ word: pair.en, note: pair.sv });
      card.classList.add('is-wrong', 'shake');
      UI.popPoints($('quiz-pop'), 'Fel', true);
      UI.sfx.wrong();
      UI.buzz([30, 40, 30]);
    }
    renderHud();
    const game = q;
    setTimeout(() => {
      if (q !== game) return;
      if (q.sessionMs && q.remaining <= 0) finish(); else next();
    }, ok ? 800 : 1600);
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
    });
  }

  $('quiz-quit').onclick = () => { if (q) finish(); };

  window.SpellModes.quiz = {
    start,
    onKey(e) {
      if (!q) return;
      if (e.key === 'Escape') return finish();
      const n = Number(e.key);
      if (!q.locked && n >= 1 && n <= q.options.length) answer(q.options[n - 1]);
    },
  };
})();
