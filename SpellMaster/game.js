/* Pure game rules for Spell Master, kept separate from the UI so they can be tested. */
(function (root) {
  const LIVES = 3;
  const WORDS_PER_LEVEL = 8;
  const MAX_MULTIPLIER = 5;
  // Streak needed to reach ×2, ×3, ×4, ×5.
  const MULTIPLIER_STEPS = [3, 6, 10, 15];

  function multiplierFor(streak) {
    let mult = 1;
    for (const step of MULTIPLIER_STEPS) if (streak >= step) mult++;
    return Math.min(mult, MAX_MULTIPLIER);
  }

  function levelFor(correct) {
    return 1 + Math.floor(correct / WORDS_PER_LEVEL);
  }

  // Starting at level 1, the second, fourth, etc. level-ups reach levels 3, 5, 7…
  function earnsHeart(mode, previousLevel, nextLevel) {
    return mode === 'vocab' && nextLevel > previousLevel && nextLevel > 1 && (nextLevel - 1) % 2 === 0;
  }

  /** Seconds to answer: 8s at level 1, half a second less per level, never below 3.5s. */
  function timeForLevel(level) {
    return Math.max(3.5, 8 - (level - 1) * 0.5);
  }

  /** Base 100 + up to 100 speed bonus + 10 per level, times the multiplier. */
  function pointsFor({ multiplier, timeLeftFraction, level }) {
    const speed = Math.round(100 * Math.max(0, Math.min(1, timeLeftFraction)));
    return (100 + speed + (level - 1) * 10) * multiplier;
  }

  function shuffle(list, random = Math.random) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  const api = { LIVES, WORDS_PER_LEVEL, MAX_MULTIPLIER, multiplierFor, levelFor, earnsHeart, timeForLevel, pointsFor, shuffle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
