/*
 * Duell: two players share one device and take turns, ten questions each.
 * A Swedish word, four translations; right answers score 100 plus up to 100
 * for speed. The phone is passed between turns behind a "ready" screen.
 */
(function () {
  const UI = window.SpellUI;
  const P = window.SpellPairs;
  const Meta = window.SpellMeta;
  const { $ } = UI;
  const ROUNDS = 10;
  const TURN_MS = 10000;
  const NAMES = ['Spelare 1', 'Spelare 2'];
  const AVATARS = ['🦊', '🐼'];

  let d = null;
  let raf = 0;

  function start({ pairs, lang }) {
    // 20 questions; a short list is repeated in a new order.
    let queue = [];
    while (queue.length < ROUNDS * 2) queue = queue.concat(P.shuffle(pairs));
    d = {
      pairs, lang, queue: queue.slice(0, ROUNDS * 2), turn: -1,
      scores: [0, 0], correct: [0, 0], locked: true, elapsed: 0, missed: [],
    };
    UI.show('duel');
    renderBoard();
    nextTurn();
  }

  const player = () => d.turn % 2;
  const roundNo = () => Math.floor(d.turn / 2) + 1;

  function nextTurn() {
    d.turn++;
    if (d.turn >= d.queue.length) return finish();
    d.locked = true;
    cancelAnimationFrame(raf);
    const p = player();
    $('duel-avatar').textContent = AVATARS[p];
    $('duel-handoff-title').textContent = `${NAMES[p]}s tur`;
    $('duel-handoff-text').textContent = d.turn === 0
      ? `${NAMES[0]} börjar. Tio frågor var – flest poäng vinner.`
      : `Lämna över till ${NAMES[p]}. Runda ${roundNo()} av ${ROUNDS}.`;
    $('duel-handoff').hidden = false;
    $('duel-handoff').dataset.player = p;
    $('duel-card').style.visibility = 'hidden';
    $('duel-options').style.visibility = 'hidden';
    renderBoard();
    $('duel-ready').focus();
  }

  function ask() {
    if (!d || $('duel-handoff').hidden) return;
    $('duel-handoff').hidden = true;
    $('duel-card').style.visibility = '';
    $('duel-options').style.visibility = '';
    const pair = d.queue[d.turn];
    const seen = new Set([pair.en.toLocaleLowerCase()]);
    const wrong = [];
    for (const q of P.shuffle(d.pairs)) {
      const k = q.en.toLocaleLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      wrong.push(q);
      if (wrong.length === 3) break;
    }
    d.pair = pair;
    d.options = P.shuffle([pair, ...wrong]);
    d.elapsed = 0;
    d.locked = false;
    const p = player();
    $('duel-turn').textContent = `${AVATARS[p]} ${NAMES[p]}`;
    $('duel-turn').dataset.player = p;
    $('duel-word').textContent = pair.sv;
    $('duel-word').classList.toggle('is-long', pair.sv.length > 14);
    const card = $('duel-card');
    card.classList.remove('is-correct', 'is-wrong', 'shake', 'enter');
    void card.offsetWidth;
    card.classList.add('enter');
    const wrap = $('duel-options');
    wrap.innerHTML = '';
    wrap.dataset.count = d.options.length;
    d.options.forEach((o, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice';
      b.lang = d.lang;
      b.innerHTML = `<span class="option-key">${i + 1}</span><span class="choice-text"></span>`;
      b.lastChild.textContent = o.en;
      b.onclick = () => answer(o, b);
      wrap.appendChild(b);
    });
    d.last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (!d || d.locked) return;
    if (!document.hidden) d.elapsed += now - d.last;
    d.last = now;
    const frac = Math.max(0, 1 - d.elapsed / TURN_MS);
    const fill = $('duel-timer');
    fill.style.transform = `scaleX(${frac})`;
    fill.classList.toggle('is-low', frac < 0.3);
    if (frac <= 0) return answer(null, null);
    raf = requestAnimationFrame(tick);
  }

  function answer(choice, btn) {
    if (!d || d.locked) return;
    d.locked = true;
    cancelAnimationFrame(raf);
    const p = player();
    const ok = choice === d.pair;
    Meta.answer({ ok, ms: d.elapsed });
    [...$('duel-options').children].forEach((b, i) => {
      b.disabled = true;
      const o = d.options[i];
      b.classList.add(o === d.pair ? 'is-right' : b === btn ? 'is-wrong' : 'is-dim');
    });
    const card = $('duel-card');
    if (ok) {
      const gained = 100 + Math.round(100 * Math.max(0, 1 - d.elapsed / TURN_MS));
      d.scores[p] += gained;
      d.correct[p]++;
      card.classList.add('is-correct');
      UI.popPoints($('duel-pop'), '+' + gained);
      UI.sfx.correct();
      UI.buzz(12);
    } else {
      d.missed.push({ word: d.pair.en, note: d.pair.sv });
      card.classList.add('is-wrong', 'shake');
      UI.popPoints($('duel-pop'), choice ? 'Fel' : 'Tiden ute', true);
      UI.sfx.wrong();
      UI.buzz([30, 40, 30]);
    }
    renderBoard();
    const run = d;
    if (d.turn + 1 >= d.queue.length) setTimeout(() => { if (d === run) nextTurn(); }, ok ? 1000 : 1800);
    else UI.scrollNext('duel', () => { if (d === run) nextTurn(); }, { label: 'Scrolla – nästa spelare' });
  }

  function renderBoard() {
    for (const p of [0, 1]) {
      $('duel-s' + p).textContent = d.scores[p].toLocaleString('sv-SE');
      $('duel-p' + p).classList.toggle('is-turn', d.turn >= 0 && player() === p);
    }
    $('duel-round').textContent = d.turn < 0 ? '' : `Runda ${Math.min(roundNo(), ROUNDS)}/${ROUNDS}`;
  }

  function finish() {
    cancelAnimationFrame(raf);
    if (!d) return;
    const g = d;
    d = null;
    $('duel-handoff').hidden = true;
    const [a, b] = g.scores;
    const winner = a === b ? null : a > b ? 0 : 1;
    UI.showResults({
      score: Math.max(a, b),
      modeName: 'Duell',
      scoreLabel: winner === null ? 'Lika poäng' : `${NAMES[winner]}s poäng`,
      title: winner === null ? 'Oavgjort!' : `${AVATARS[winner]} ${NAMES[winner]} vinner!`,
      message: winner === null ? 'Helt jämnt. Det kräver en returmatch!' : `${NAMES[1 - winner]}, dags för revansch?`,
      stats: [
        [a.toLocaleString('sv-SE'), NAMES[0]],
        [b.toLocaleString('sv-SE'), NAMES[1]],
        [`${g.correct[0]}/${ROUNDS}`, `Rätt · ${NAMES[0]}`],
        [`${g.correct[1]}/${ROUNDS}`, `Rätt · ${NAMES[1]}`],
      ],
      missed: g.missed,
    });
  }

  $('duel-ready').onclick = ask;
  $('duel-quit').onclick = finish;

  window.SpellModes.duel = {
    start,
    onKey(e) {
      if (!d) return;
      if (e.key === 'Escape') return finish();
      if (!$('duel-handoff').hidden) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ask(); }
        return;
      }
      const n = Number(e.key);
      const btn = $('duel-options').children[n - 1];
      if (!d.locked && n >= 1 && btn) btn.click();
    },
  };
})();
