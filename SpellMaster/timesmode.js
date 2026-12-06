/*
 * Gångertabellen: the screen (pick tables, see the mastery map) and four ways to practise:
 *  - Flöde: scroll through the facts with a dot picture and a tip; a question gate every few cards (scroll.js)
 *  - Svep: "6 × 8 = 42?" swipe right for true, left for false (swipe.js)
 *  - Story: the facts as stories with a poll (story.js)
 *  - Rutnät: tap the answer among nine tiles, against the clock (here)
 * Every answer updates the mastery map; rounds take missed and new facts first.
 */
(function () {
  const UI = window.SpellUI;
  const M = window.SpellTimes;
  const { $, store } = UI;
  const KEY = 'spellmaster.times';
  const ROUND = { scroll: 9, story: 9, swipe: 15 };
  const GRID_MS = 60000;

  const saved = store.json(KEY) || {};
  const state = {
    tables: Array.isArray(saved.tables) && saved.tables.length ? saved.tables.filter((t) => M.TABLES.includes(t)) : [2, 3],
    progress: saved.progress && typeof saved.progress === 'object' ? saved.progress : {},
  };
  const save = () => store.set(KEY, JSON.stringify(state));

  /** Save one answer on its fact. */
  function onItem(item, ok) {
    if (!item || item.a == null) return;
    M.record(state.progress, item.a, item.b, ok);
    save();
  }

  // ---------- The screen ----------
  function open() {
    UI.show('times');
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    const chips = $('times-tables');
    chips.innerHTML = '';
    for (const t of M.TABLES) {
      const on = state.tables.includes(t);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'times-chip' + (on ? ' is-on' : '');
      b.setAttribute('aria-pressed', String(on));
      b.textContent = `${t}:an`;
      b.onclick = () => {
        state.tables = on ? state.tables.filter((x) => x !== t) : [...state.tables, t].sort((x, y) => x - y);
        if (!state.tables.length) state.tables = [t]; // at least one table
        save();
        render();
      };
      chips.appendChild(b);
    }
    // The map: every fact 1–10 × 1–10, lit when mastered; the chosen tables stand out.
    const map = $('times-map');
    map.innerHTML = '';
    for (let a = 1; a <= 10; a++) {
      for (let b = 1; b <= 10; b++) {
        const cell = document.createElement('span');
        const p = M.progressOf(state.progress, a, b);
        cell.className = 'times-cell' + (M.mastered(state.progress, a, b) ? ' is-done' : p.seen ? ' is-seen' : '') + (state.tables.includes(a) || state.tables.includes(b) ? ' is-chosen' : '');
        cell.title = `${a} × ${b} = ${a * b}`;
        map.appendChild(cell);
      }
    }
    const { done, total } = M.masteryCount(state.tables, state.progress);
    const all = M.masteryCount(M.TABLES, state.progress);
    $('times-count').textContent = `${done} av ${total} klara i ${state.tables.map((t) => t + ':an').join(', ')}`;
    $('times-map').setAttribute('aria-label', `Du kan ${all.done} av ${all.total} gångerfakta.`);
    $('times-sub').textContent = `${all.done}/${all.total} ⭐`;
  }

  // ---------- Starting an activity ----------
  function startAct(act) {
    const names = { scroll: 'Flöde', swipe: 'Svep', story: 'Story', grid: 'Rutnät' };
    const label = state.tables.map((t) => t + ':an').join(' + ');
    const run = {
      modeName: `${names[act]} · ${label}`,
      noRecord: true,
      homeLabel: 'Till gångertabellen',
      onHome: open,
      onAgain: () => startAct(act),
    };
    if (act === 'grid') return startGrid(run);
    const round = M.pick(state.tables, state.progress, ROUND[act], { ordered: act !== 'swipe', random: Math.random });
    if (act === 'scroll') window.SpellModes.scroll.start({ facts: round.map(([a, b]) => M.fact(a, b)), lang: 'sv', run, onItem });
    if (act === 'story') window.SpellModes.story.start({ facts: round.map(([a, b]) => M.fact(a, b)), lang: 'sv', run, onItem });
    if (act === 'swipe') window.SpellModes.swipe.start({ statements: round.map(([a, b]) => M.statement(a, b)), lang: 'sv', run, onItem });
  }

  document.querySelectorAll('#times-acts .text-act').forEach((b) => { b.onclick = () => startAct(b.dataset.act); });
  $('times-back').onclick = () => UI.goTitle();

  // =================== Rutnät ===================
  let R = null;
  let raf = 0;

  function startGrid(run) {
    R = {
      run, queue: [], score: 0, correct: 0, answered: 0, streak: 0, bestStreak: 0, missed: [],
      remaining: GRID_MS, last: performance.now(), locked: false,
    };
    UI.show('grid');
    nextGrid();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tickGrid);
  }

  function nextGrid() {
    if (!R.queue.length) R.queue = M.pick(state.tables, state.progress, 12, { random: Math.random });
    const [a, b] = R.queue.shift();
    R.fact = { a, b };
    R.options = M.gridOptions(a, b);
    R.shownAt = performance.now();
    R.misses = 0;
    R.locked = false;
    $('grid-question').textContent = `${a} × ${b}`;
    const wrap = $('grid-tiles');
    wrap.innerHTML = '';
    R.options.forEach((n, i) => {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = 'grid-tile';
      t.innerHTML = '<span class="grid-key" aria-hidden="true"></span><span class="grid-num"></span>';
      t.querySelector('.grid-key').textContent = i + 1;
      t.querySelector('.grid-num').textContent = n;
      t.onclick = () => tap(t, n);
      wrap.appendChild(t);
    });
    const card = $('grid-card');
    card.classList.remove('enter');
    void card.offsetWidth;
    card.classList.add('enter');
    renderGridHud();
  }

  function tap(tile, n) {
    if (!R || R.locked || tile.disabled) return;
    const { a, b } = R.fact;
    if (n === a * b) {
      R.locked = true;
      const firstTry = R.misses === 0;
      const gained = firstTry ? M.gridPoints(performance.now() - R.shownAt) : 100;
      R.score += gained;
      R.correct++;
      R.answered++;
      R.streak = firstTry ? R.streak + 1 : 0;
      R.bestStreak = Math.max(R.bestStreak, R.streak);
      onItem(R.fact, firstTry);
      tile.classList.add('is-right');
      UI.popPoints($('grid-pop'), '+' + gained.toLocaleString('sv-SE'));
      UI.sfx.correct();
      UI.buzz(10);
      renderGridHud();
      // A grid game keeps the pace: the next question comes by itself.
      const run = R;
      setTimeout(() => { if (R === run && R.remaining > 0) nextGrid(); }, 380);
      return;
    }
    R.misses++;
    R.score = Math.max(0, R.score - 100);
    R.streak = 0;
    tile.disabled = true;
    tile.classList.add('is-wrong');
    UI.popPoints($('grid-pop'), '−100', true);
    UI.sfx.wrong();
    UI.buzz([25, 30, 25]);
    if (R.misses === 1) R.missed.push({ word: `${a} × ${b}`, note: `= ${a * b}` });
    // Two misses: show the answer so the tap teaches something.
    if (R.misses >= 2) [...$('grid-tiles').children].forEach((t) => { if (Number(t.querySelector('.grid-num').textContent) === a * b) t.classList.add('is-hint'); });
    renderGridHud();
  }

  function tickGrid(now) {
    if (!R) return;
    if (!document.hidden) R.remaining -= now - R.last;
    R.last = now;
    const frac = Math.max(0, R.remaining / GRID_MS);
    $('grid-timer').style.transform = `scaleX(${frac})`;
    $('grid-timer').classList.toggle('is-low', frac < 0.2);
    $('grid-clock').textContent = `0:${String(Math.max(0, Math.ceil(R.remaining / 1000))).padStart(2, '0')}`;
    if (R.remaining <= 0) return finishGrid();
    raf = requestAnimationFrame(tickGrid);
  }

  function renderGridHud() {
    $('grid-score').textContent = R.score.toLocaleString('sv-SE');
    $('grid-streak').textContent = R.streak >= 2 ? `🔥 ${R.streak} i rad` : '';
    $('grid-progress').textContent = `${R.correct} rätt`;
  }

  function finishGrid() {
    cancelAnimationFrame(raf);
    if (!R) return;
    const g = R;
    R = null;
    UI.showResults({
      score: g.score,
      title: g.correct >= 20 ? 'Blixtsnabbt!' : g.correct >= 10 ? 'Snyggt räknat!' : 'Bra kämpat!',
      message: 'Talen du missade kommer först nästa gång.',
      stats: [
        [g.correct, 'Rätt'],
        [g.bestStreak, 'Längsta svit'],
        [g.missed.length, 'Missade'],
      ],
      missed: g.missed,
      ...g.run,
    });
  }

  $('grid-quit').onclick = finishGrid;
  window.SpellModes.grid = {
    onKey(e) {
      if (!R) return;
      if (e.key === 'Escape') return finishGrid();
      const n = Number(e.key);
      const tile = $('grid-tiles').children[n - 1];
      if (n >= 1 && n <= 9 && tile) tile.click();
    },
  };
  window.SpellModes.times = { onKey(e) { if (e.key === 'Escape') $('times-back').click(); } };

  window.SpellTimesMode = { open };
})();
