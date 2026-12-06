/*
 * Svep (Utmaning): a card with a foreign word, a Swedish word on each side.
 * Swipe the card towards the right translation. The card follows the finger,
 * tilts, and the side it leans towards lights up; let go past the line (or
 * flick it) and it flies off. Arrow keys and the two buttons work too.
 * Plugga text passes `statements`: swipe right for true, left for false.
 */
(function () {
  const UI = window.SpellUI;
  const G = window.SpellGame;
  const P = window.SpellPairs;
  const Meta = window.SpellMeta;
  const { $ } = UI;
  const TURN_MS = 6000;
  const ROUND = 20;          // cards per round
  const COMMIT_PX = 110;     // drag this far to commit
  const FLICK_SPEED = 0.6;   // or flick faster than this (px/ms)
  const HEART = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.1 0 3.5 1.1 4.3 2.4.8-1.3 2.2-2.4 4.3-2.4 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z" fill="currentColor"/></svg>';
  const lower = (t) => t.toLocaleLowerCase();
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let w = null;
  let raf = 0;
  let drag = null;

  function start({ pairs, lang, count = 0, statements, run, onItem }) {
    w = {
      pairs, lang, run, onItem, statements: Boolean(statements),
      queue: statements ? statements.slice(0, ROUND) : pairs.slice(0, count || ROUND), index: -1, turnMs: TURN_MS,
      score: 0, streak: 0, bestStreak: 0, lives: G.LIVES, correct: 0, answered: 0, missed: [], times: [],
      locked: true,
    };
    $('swipe-deck').innerHTML = '';
    UI.show('swipe');
    renderHud();
    next();
  }

  function next() {
    w.index++;
    if (w.index >= w.queue.length || w.lives <= 0) return finish();
    if (w.statements) {
      // A statement: false on the left, true on the right. Longer ones get more time to read.
      const st = w.queue[w.index];
      w.pair = { en: st.text, sv: st.true ? 'Sant' : 'Falskt', st };
      w.sides = ['Falskt', 'Sant'];
      w.correctSide = st.true ? 1 : -1;
      w.turnMs = Math.max(7000, Math.min(16000, 4000 + st.text.length * 80));
    } else {
      const pair = w.queue[w.index];
      const wrong = P.shuffle(w.pairs.filter((p) => lower(p.sv) !== lower(pair.sv)))[0];
      const rightOnLeft = Math.random() < 0.5;
      w.pair = pair;
      w.sides = rightOnLeft ? [pair.sv, wrong.sv] : [wrong.sv, pair.sv];
      w.correctSide = rightOnLeft ? -1 : 1;
    }
    const pair = w.pair;
    $('swipe-left-word').textContent = w.sides[0];
    $('swipe-right-word').textContent = w.sides[1];
    for (const id of ['swipe-left', 'swipe-right']) $(id).classList.remove('is-right', 'is-wrong');
    $('swipe-arena').style.setProperty('--lean', 0);
    $('swipe-answer').textContent = '';
    renderHud();

    const deck = $('swipe-deck');
    const card = document.createElement('div');
    card.className = 'swipe-card is-entering';
    card.innerHTML = '<div class="timer"><div class="timer-fill"></div></div><span class="revenge" hidden>Revansch!</span><span class="swipe-q">Vad betyder</span><div class="swipe-word"></div><span class="swipe-hint" aria-hidden="true">← svep →</span>';
    card.querySelector('.swipe-word').textContent = pair.en;
    card.querySelector('.swipe-word').lang = w.lang;
    card.querySelector('.swipe-word').classList.toggle('is-long', pair.en.length > 12);
    card.querySelector('.swipe-word').classList.toggle('is-sentence', w.statements);
    if (w.statements) card.querySelector('.swipe-q').textContent = 'Sant eller falskt?';
    card.querySelector('.revenge').hidden = w.statements || !Meta.isRevenge(w.lang, pair.en);
    card.setAttribute('aria-label', w.statements
      ? `Sant eller falskt: ${pair.en}. Vänster: falskt. Höger: sant.`
      : `Vad betyder ${pair.en}? Vänster: ${w.sides[0]}. Höger: ${w.sides[1]}.`);
    deck.appendChild(card);
    requestAnimationFrame(() => card.classList.remove('is-entering'));
    card.addEventListener('pointerdown', onDown);
    w.card = card;
    w.locked = false;
    w.elapsed = 0;
    w.last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (!w || w.locked) return;
    if (!document.hidden && !drag) w.elapsed += now - w.last; // the clock waits while you hold the card
    w.last = now;
    const frac = Math.max(0, 1 - w.elapsed / w.turnMs);
    const fill = w.card.querySelector('.timer-fill');
    fill.style.transform = `scaleX(${frac})`;
    fill.classList.toggle('is-low', frac < 0.3);
    if (frac <= 0) return choose(0);
    raf = requestAnimationFrame(tick);
  }

  // ---------- Dragging ----------
  function onDown(e) {
    if (!w || w.locked || e.button > 0) return;
    const card = w.card;
    card.setPointerCapture(e.pointerId);
    card.classList.add('is-dragging');
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, samples: [{ x: e.clientX, t: performance.now() }], crossed: false };
    card.addEventListener('pointermove', onMove);
    card.addEventListener('pointerup', onUp);
    card.addEventListener('pointercancel', onUp);
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dx = e.clientX - drag.x0;
    drag.dy = e.clientY - drag.y0;
    const now = performance.now();
    drag.samples.push({ x: e.clientX, t: now });
    while (drag.samples.length > 2 && now - drag.samples[0].t > 100) drag.samples.shift();
    place(drag.dx, drag.dy);
    const crossed = Math.abs(drag.dx) > COMMIT_PX;
    if (crossed !== drag.crossed) { drag.crossed = crossed; if (crossed) UI.buzz(8); }
  }

  /** Card follows the finger and tilts; the side it leans towards lights up. */
  function place(dx, dy) {
    const lean = Math.max(-1, Math.min(1, dx / COMMIT_PX));
    w.card.style.transform = `translate(${dx}px, ${dy * 0.25}px) rotate(${dx / 14}deg)`;
    $('swipe-arena').style.setProperty('--lean', lean.toFixed(3));
    w.card.style.setProperty('--lean', lean.toFixed(3));
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const card = w.card;
    card.removeEventListener('pointermove', onMove);
    card.removeEventListener('pointerup', onUp);
    card.removeEventListener('pointercancel', onUp);
    card.classList.remove('is-dragging');
    const s = drag.samples;
    const speed = s.length > 1 ? (s[s.length - 1].x - s[0].x) / Math.max(1, s[s.length - 1].t - s[0].t) : 0;
    const { dx, dy } = drag;
    drag = null;
    w.last = performance.now();
    if (Math.abs(dx) > COMMIT_PX || (Math.abs(speed) > FLICK_SPEED && Math.abs(dx) > 30)) {
      choose(Math.sign(Math.abs(dx) > COMMIT_PX ? dx : speed), { dx, dy, speed });
    } else {
      // Not far enough: spring back to the middle.
      card.classList.add('is-returning');
      card.style.transform = '';
      card.style.setProperty('--lean', 0);
      $('swipe-arena').style.setProperty('--lean', 0);
      setTimeout(() => card.classList.remove('is-returning'), 450);
    }
  }

  // ---------- Answering ----------
  /** side: -1 left, 1 right, 0 time ran out. */
  function choose(side, from = { dx: 0, dy: 0, speed: 0 }) {
    if (!w || w.locked) return;
    w.locked = true;
    cancelAnimationFrame(raf);
    w.answered++;
    const ok = side === w.correctSide;
    const card = w.card;
    if (!w.statements) Meta.answer({ lang: w.lang, word: w.pair.en, ok, ms: w.elapsed });
    else w.onItem?.(w.pair.st, ok);

    // Fly off in the swipe direction, keeping the momentum of the flick.
    if (side !== 0) {
      const distance = window.innerWidth * 0.9 + Math.abs(from.dx);
      const time = reduced() ? 0 : Math.max(180, Math.min(380, 420 - Math.abs(from.speed) * 120));
      card.style.transition = `transform ${time}ms cubic-bezier(.3,.6,.4,1), opacity ${time}ms`;
      card.style.transform = `translate(${side * distance}px, ${from.dy * 0.25 + 40}px) rotate(${side * 32}deg)`;
      card.style.opacity = '0';
    } else {
      card.classList.add('is-timeout');
    }
    $('swipe-arena').style.setProperty('--lean', side);

    const chosenEl = side === -1 ? $('swipe-left') : side === 1 ? $('swipe-right') : null;
    const rightEl = w.correctSide === -1 ? $('swipe-left') : $('swipe-right');
    if (ok) {
      const prevMult = G.multiplierFor(w.streak);
      const multiplier = G.multiplierFor(w.streak + 1);
      const gained = G.pointsFor({ multiplier, timeLeftFraction: 1 - w.elapsed / w.turnMs, level: 1 });
      w.streak++;
      w.bestStreak = Math.max(w.bestStreak, w.streak);
      w.correct++;
      w.score += gained;
      w.times.push(w.elapsed);
      chosenEl.classList.add('is-right');
      UI.popPoints($('swipe-pop'), '+' + gained.toLocaleString('sv-SE'));
      UI.sfx.correct();
      UI.buzz(14);
      if (multiplier > prevMult) { UI.banner(`×${multiplier}`, multiplier >= 3 ? 'I farten!' : 'Multiplikator'); UI.sfx.combo(); }
      UI.bumpMult($('swipe-mult'), multiplier > prevMult);
      $('swipe-arena').classList.toggle('is-hot', multiplier >= 3);
    } else {
      w.streak = 0;
      w.lives--;
      const why = w.pair.st?.why ? ` – ${w.pair.st.why}` : '';
      w.missed.push({ word: w.pair.en, note: w.pair.sv + why });
      if (chosenEl) chosenEl.classList.add('is-wrong');
      rightEl.classList.add('is-right');
      $('swipe-answer').textContent = w.statements ? `${w.pair.sv}${why}` : `${w.pair.en} = ${w.pair.sv}`;
      UI.popPoints($('swipe-pop'), side ? 'Fel' : 'Tiden ute', true);
      UI.sfx.wrong();
      UI.buzz([30, 40, 30]);
      $('swipe-arena').classList.remove('is-hot');
      $('swipe-arena').classList.add('shake');
      setTimeout(() => $('swipe-arena').classList.remove('shake'), 450);
    }
    renderHud();
    const run = w;
    setTimeout(() => {
      card.remove();
      if (w === run) next();
    }, ok ? 420 : w.statements ? 2600 : 1300);
  }

  function renderHud() {
    $('swipe-score').textContent = w.score.toLocaleString('sv-SE');
    const mult = G.multiplierFor(w.streak);
    $('swipe-mult').textContent = '×' + mult;
    $('swipe-mult').dataset.level = mult;
    $('swipe-streak').textContent = w.streak >= 2 ? `🔥 ${w.streak} i rad` : '';
    $('swipe-progress').textContent = `${Math.min(w.index + 1, w.queue.length)} / ${w.queue.length}`;
    const lives = $('swipe-lives');
    lives.innerHTML = '';
    for (let i = 0; i < Math.max(G.LIVES, w.lives); i++) {
      const h = document.createElement('span');
      h.className = 'heart' + (i < w.lives ? '' : ' is-lost');
      h.innerHTML = HEART;
      lives.appendChild(h);
    }
    lives.setAttribute('aria-label', `${w.lives} liv kvar`);
  }

  function finish() {
    cancelAnimationFrame(raf);
    if (!w) return;
    const g = w;
    w = null;
    drag = null;
    $('swipe-arena').classList.remove('is-hot');
    const avg = g.times.length ? g.times.reduce((a, b) => a + b, 0) / g.times.length / 1000 : 0;
    UI.showResults({
      score: g.score,
      stats: [
        [g.correct, 'Rätt'],
        [(g.answered ? Math.round((g.correct / g.answered) * 100) : 0) + '%', 'Träffsäkerhet'],
        [g.bestStreak, 'Längsta svit'],
        [avg.toFixed(1) + ' s', 'Snittid'],
      ],
      missed: g.missed,
      ...(g.run || {}),
    });
  }

  $('swipe-quit').onclick = finish;
  $('swipe-left').onclick = () => choose(-1);
  $('swipe-right').onclick = () => choose(1);

  window.SpellModes.swipe = {
    start,
    onKey(e) {
      if (!w) return;
      if (e.key === 'Escape') return finish();
      if (e.key === 'ArrowLeft') { e.preventDefault(); choose(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); choose(1); }
    },
  };
})();
