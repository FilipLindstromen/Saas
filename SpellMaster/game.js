/* Pure game rules for SkrollSkola, kept separate from the UI so they can be tested. */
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

  // ---------- Säg det: was the spoken word right? ----------
  /** Lowercase, no accents, no punctuation or articles, single spaces. */
  function spokenForm(text, lang) {
    let t = String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
    const articles = { en: /^(the|a|an|to) /, es: /^(el|la|los|las|un|una|unos|unas) /, sv: /^(en|ett|att) / }[lang];
    if (articles) t = t.replace(articles, '');
    return t;
  }

  function editDistance(a, b) {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const keep = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = keep;
      }
    }
    return row[b.length];
  }

  /**
   * Compare what speech recognition heard (its alternatives) with the word.
   * 'right' when one alternative is the word (or contains it, or is off by about one letter in eight),
   * 'close' when it is near, else 'wrong'. Returns { result, heard }.
   */
  function spokenMatch(alternatives, target, lang) {
    const goal = spokenForm(target, lang);
    let best = { result: 'wrong', heard: alternatives[0] || '', score: 0 };
    for (const alt of alternatives) {
      const said = spokenForm(alt, lang);
      if (!said) continue;
      const contains = (' ' + said + ' ').includes(' ' + goal + ' ');
      const score = contains ? 1 : 1 - editDistance(said, goal) / Math.max(said.length, goal.length, 1);
      if (score > best.score) best = { result: score >= 0.86 ? 'right' : score >= 0.6 ? 'close' : 'wrong', heard: alt, score };
    }
    return { result: best.result, heard: best.heard };
  }

  const api = { LIVES, WORDS_PER_LEVEL, MAX_MULTIPLIER, multiplierFor, levelFor, earnsHeart, timeForLevel, pointsFor, shuffle, spokenForm, spokenMatch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
