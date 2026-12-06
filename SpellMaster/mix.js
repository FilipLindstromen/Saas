/*
 * Mix (Utmaning): one round made of the challenge modes. Glosor, Flerval, Svep
 * and Skriv come in random order, five words each, and the score adds up.
 * Each stage is the real mode; Mix catches its results and starts the next
 * stage instead, then shows one results screen for the whole round.
 */
(function () {
  const UI = window.SpellUI;
  const P = window.SpellPairs;
  const Meta = window.SpellMeta;
  const PER_STAGE = 5;
  const STAGES = { vocab: 'Glosor', quiz: 'Flerval', swipe: 'Svep', type: 'Skriv' };
  const QUIT_BUTTONS = '#quit, #quiz-quit, #swipe-quit, #type-quit';

  let m = null;

  function start({ pairs, lang, settings }) {
    m = {
      pairs, lang, settings, order: P.shuffle(Object.keys(STAGES)), stage: -1,
      score: 0, right: 0, answered: 0, streak: 0, bestStreak: 0, missed: [], quit: false,
      started: performance.now(),
    };
    next();
  }

  function next() {
    m.stage++;
    if (m.stage >= m.order.length) return finish();
    const mode = m.order[m.stage];
    // Each stage gets the next five words; the rest of the list stays for wrong options.
    const from = (m.stage * PER_STAGE) % m.pairs.length;
    const pairs = [...m.pairs.slice(from), ...m.pairs.slice(0, from)];
    UI.banner(STAGES[mode], `Steg ${m.stage + 1} av ${m.order.length}`);
    if (mode === 'vocab') {
      UI.startGame({ mode: 'vocab', only: pairs.slice(0, PER_STAGE).map((p) => p.en), count: PER_STAGE, keepRound: true });
    } else {
      window.SpellModes[mode].start({ pairs, lang: m.lang, settings: m.settings, ordered: true, count: PER_STAGE });
    }
  }

  /** A stage ended: add it up and move on, or end the round if the player quit. */
  function onStageResults(result) {
    if (!m) return false;
    m.score += result.score || 0;
    m.missed.push(...(result.missed || []));
    if (m.quit) finish();
    else next();
    return true;
  }

  function finish() {
    const g = m;
    m = null;
    const seconds = Math.round((performance.now() - g.started) / 1000);
    UI.showResults({
      score: g.score,
      modeName: 'Mix',
      stats: [
        [g.right, 'Rätt'],
        [(g.answered ? Math.round((g.right / g.answered) * 100) : 0) + '%', 'Träffsäkerhet'],
        [g.bestStreak, 'Längsta svit'],
        [`${Math.min(g.stage, g.order.length)}/${g.order.length}`, 'Moment'],
      ],
      missed: g.missed,
      message: g.quit ? `Avbrutet efter ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.` : undefined,
    });
  }

  // Every mode reports its answers here, so the whole round's accuracy and streak add up.
  const answer = Meta.answer;
  Meta.answer = (a) => {
    if (m) {
      m.answered++;
      if (a.ok) { m.right++; m.streak++; m.bestStreak = Math.max(m.bestStreak, m.streak); } else m.streak = 0;
    }
    return answer(a);
  };
  UI.setResultsHook(onStageResults);

  // Quitting a stage ends the whole Mix round instead of skipping to the next stage.
  document.addEventListener('click', (e) => { if (m && e.target.closest?.(QUIT_BUTTONS)) m.quit = true; }, true);
  document.addEventListener('keydown', (e) => {
    if (m && e.key === 'Escape' && !document.querySelector('dialog[open]')) m.quit = true;
  }, true);

  window.SpellModes.mix = { start };
})();
