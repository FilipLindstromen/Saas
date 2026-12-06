/*
 * Gångertabellen: the logic, no DOM (tested in times.test.cjs).
 *  - facts for the chosen tables, each with a tip and a dot picture
 *  - believable wrong answers (the neighbouring fact, a near number, swapped digits)
 *  - true/false statements for Svep
 *  - mastery per fact (3 × 7 and 7 × 3 count as one), so new and missed facts come first
 */
(function (root) {
  const TABLES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const key = (a, b) => `${Math.min(a, b)}x${Math.max(a, b)}`;
  const eq = (a, b) => `${a} × ${b}`;

  /** A tip for a × b, in the spirit of the a-table. */
  function tip(a, b) {
    const p = a * b;
    if ((a === 7 && b === 8) || (a === 8 && b === 7)) return '5, 6, 7, 8: 56 = 7 × 8. Siffrorna står i ordning!';
    if (a === 8 && b === 8) return 'Ett schackbräde har 8 × 8 = 64 rutor ♟️';
    if (a === b && a > 2) return `${a} × ${a} är en kvadrat: ${a} rader med ${a} prickar.`;
    switch (a) {
      case 1: return `Allt gånger 1 är sig självt: ${b} förblir ${b}.`;
      case 2: return `Gånger 2 är att dubbla: ${b} + ${b} = ${p}.`;
      case 3: return `Räkna i treor: ${Array.from({ length: b }, (_, i) => 3 * (i + 1)).slice(-3).join(', ')}.`;
      case 4: return `Gånger 4: dubbla och dubbla igen. ${b} → ${2 * b} → ${p}.`;
      case 5: return `Gånger 5 slutar alltid på 0 eller 5. Hälften av ${b} × 10 = ${10 * b}.`;
      case 6: return `Gånger 6 = gånger 5 plus en till: ${5 * b} + ${b} = ${p}.`;
      case 7: return `Gånger 7 = gånger 5 plus gånger 2: ${5 * b} + ${2 * b} = ${p}.`;
      case 8: return `Gånger 8: dubbla tre gånger. ${b} → ${2 * b} → ${4 * b} → ${p}.`;
      case 9: return `Gånger 9 = gånger 10 minus en gång: ${10 * b} − ${b} = ${p}.${p >= 10 ? ` Och ${String(p).split('').join(' + ')} = 9!` : ''}`;
      case 10: return `Gånger 10: sätt en nolla efter talet. ${b} blir ${p}.`;
      default: return `${a} grupper med ${b} är ${p}.`;
    }
  }

  /** One fact, shaped for the bite modes (Flöde, Story): the equation is the headline. */
  function fact(a, b) {
    const p = a * b;
    return {
      id: key(a, b), a, b,
      title: eq(a, b), label: `${a}:ans tabell`, hook: `${eq(a, b)} = ${p}`, text: tip(a, b),
      question: `${eq(a, b)} = ?`, answer: String(p), wrong: String(wrongAnswers(a, b, 1)[0]),
      dots: { rows: a, cols: b },
    };
  }

  /**
   * Wrong answers a student could believe, nearest first: the neighbouring fact in the
   * same table, the neighbouring table, swapped digits, one or two off, ten off.
   */
  function wrongAnswers(a, b, count = 3, random = Math.random) {
    const p = a * b;
    const tiers = [
      [a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b],
      [p >= 10 && p % 11 ? Number(String(p).split('').reverse().join('')) : null, p + 1, p - 1, p + 2, p - 2],
      [p + 10, p - 10, a * (b + 2), a * (b - 2), (a + 1) * (b - 1), p + a + b, a + b],
    ];
    const seen = new Set([p]);
    const out = [];
    for (const tier of tiers) {
      const fresh = shuffle(tier.filter((n) => n != null && n > 0 && !seen.has(n)), random);
      for (const n of fresh) if (!seen.has(n)) { seen.add(n); out.push(n); }
    }
    // Fill up with other products when a big grid needs many options.
    for (let n = 1; out.length < count && n < 200; n++) if (!seen.has(n)) { seen.add(n); out.push(n); }
    return out.slice(0, count);
  }

  /** A Svep card: about half true. A false one uses a believable wrong answer. */
  function statement(a, b, random = Math.random) {
    const p = a * b;
    const truth = random() < 0.5;
    const shown = truth ? p : wrongAnswers(a, b, 2, random)[Math.floor(random() * 2)];
    return { id: key(a, b), a, b, text: `${eq(a, b)} = ${shown}`, true: truth, why: `${eq(a, b)} = ${p}` };
  }

  /** The nine tiles for Rutnät: the answer and eight wrong ones, shuffled. */
  function gridOptions(a, b, size = 9, random = Math.random) {
    return shuffle([a * b, ...wrongAnswers(a, b, size - 1, random)], random);
  }

  /** Rutnät points: 1000 for an instant answer, down to 100 after 8 s. */
  const gridPoints = (ms) => Math.round(100 + 900 * Math.max(0, 1 - ms / 8000));

  // ---------- Mastery ----------
  const progressOf = (progress, a, b) => progress[key(a, b)] || { seen: 0, right: 0, at: 0 };
  const mastered = (progress, a, b) => progressOf(progress, a, b).right >= 2;

  function record(progress, a, b, ok, now = Date.now()) {
    const p = progressOf(progress, a, b);
    // A miss takes the fact back to "not yet": it has to be right twice again.
    progress[key(a, b)] = { seen: p.seen + 1, right: ok ? p.right + 1 : 0, at: now };
  }

  /** All facts of the chosen tables, as [a, b] with a the table. */
  const factsFor = (tables) => tables.flatMap((a) => TABLES.map((b) => [a, b]));

  /**
   * Facts for one round: missed ones first, then new ones, then mastered ones practised
   * longest ago. `ordered` (Flöde, Story) puts the round in table order for learning.
   */
  function pick(tables, progress, n, { ordered = false, random = Math.random } = {}) {
    const rank = ([a, b]) => {
      const p = progressOf(progress, a, b);
      if (mastered(progress, a, b)) return 3;
      return p.seen > 0 ? 0 : p.right > 0 ? 1 : 2;
    };
    const all = shuffle(factsFor(tables), random)
      .sort((x, y) => rank(x) - rank(y) || (rank(x) === 3 ? progressOf(progress, ...x).at - progressOf(progress, ...y).at : 0));
    const round = all.slice(0, n);
    if (ordered) round.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    return round;
  }

  /** "23 av 100": distinct facts in the chosen tables, and how many are mastered. */
  function masteryCount(tables, progress) {
    const keys = new Set(factsFor(tables).map(([a, b]) => key(a, b)));
    let done = 0;
    for (const k of keys) { const [x, y] = k.split('x').map(Number); if (mastered(progress, x, y)) done++; }
    return { done, total: keys.size };
  }

  function shuffle(list, random = Math.random) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  const api = { TABLES, key, tip, fact, wrongAnswers, statement, gridOptions, gridPoints, record, mastered, progressOf, factsFor, pick, masteryCount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellTimes = api;
})(typeof window !== 'undefined' ? window : globalThis);
