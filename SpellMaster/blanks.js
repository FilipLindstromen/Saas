/*
 * Makes a fill-in challenge from any word, for the Glosor mode.
 * Hides 1–3 letters inside the word and builds believable wrong options
 * from common spelling mix-ups in that language.
 */
(function (root) {
  // Tricky part -> typical misspellings. Longer, sneakier patterns are preferred.
  const PATTERNS = {
    en: {
      ie: ['ei', 'ee'], ei: ['ie', 'ee'], ee: ['ea', 'e'], ea: ['ee', 'e'], ph: ['f', 'ff'], ck: ['k', 'c'],
      gh: ['g', 'f'], ou: ['o', 'ow'], ow: ['ou', 'o'], au: ['aw', 'o'], wh: ['w'], kn: ['n'], wr: ['r'],
      qu: ['kw', 'cu'], ti: ['sh', 'ci'], ci: ['si', 'sh'], er: ['ar', 'or'], or: ['er', 'ar'], ar: ['er', 'or'],
      le: ['el', 'al'], al: ['el', 'le'], tch: ['ch'], ch: ['sh', 'tch'], oo: ['o', 'u'], ui: ['u', 'oo'],
      c: ['s', 'k'], k: ['c', 'ck'], s: ['z', 'ss'], z: ['s'], y: ['i', 'ie'], x: ['ks', 'cs'],
      i: ['y', 'e'], e: ['a', 'i'], a: ['e', 'u'], o: ['u', 'a'], u: ['o', 'a'],
    },
    es: {
      ll: ['y', 'l'], rr: ['r'], gu: ['g'], 'gü': ['gu', 'g'], qu: ['k', 'c'], cc: ['c', 'x'],
      ha: ['a'], he: ['e'], hi: ['i'], ho: ['o'], hu: ['u'],
      b: ['v'], v: ['b'], y: ['ll', 'i'], c: ['s', 'z'], z: ['s', 'c'], s: ['c', 'z'], g: ['j'], j: ['g'],
      'ñ': ['n', 'ni'], x: ['s', 'cs'], 'á': ['a'], 'é': ['e'], 'í': ['i'], 'ó': ['o'], 'ú': ['u'],
      a: ['e', 'o'], e: ['i', 'a'], i: ['e', 'y'], o: ['u', 'a'], u: ['o'],
    },
    sv: {
      stj: ['sj', 'sk'], sj: ['sk', 'stj'], sk: ['sj'], tj: ['kj', 'sj'], kj: ['tj'], ck: ['k', 'kk'],
      gj: ['j', 'g'], hj: ['j'], lj: ['j'], dj: ['j'], ng: ['gn', 'nk'], gn: ['ng'], x: ['ks', 'cks'],
      'å': ['o'], 'ä': ['e'], 'ö': ['e'], j: ['g', 'gj'], g: ['j'], k: ['c', 'ck'],
      a: ['e', 'o'], e: ['ä', 'i'], i: ['e', 'y'], o: ['å', 'u'], u: ['o', 'y'], y: ['i', 'u'],
    },
  };
  const VOWELS = /[aeiouyåäöáéíóúü]/;
  // Languages where doubling a single consonant is a typical mistake.
  const DOUBLES = { en: /[bcdfglmnprstz]/, sv: /[bdfgklmnprst]/, es: /[rlc]/ };

  function tokens(word) {
    const out = [];
    const re = /\p{L}+/gu;
    let m;
    while ((m = re.exec(word))) out.push({ start: m.index, end: m.index + m[0].length });
    return out;
  }

  function candidatesFor(lower, token, lang) {
    const patterns = PATTERNS[lang] || PATTERNS.en;
    const len = token.end - token.start;
    const minStart = len <= 3 ? token.start : token.start + 1; // keep the first letter visible
    const out = [];
    for (let s = minStart; s < token.end; s++) {
      for (let size = 1; size <= 3 && s + size <= token.end; size++) {
        const part = lower.slice(s, s + size);
        const atEnd = s + size === token.end && len > 3;
        const add = (alts, weight) => out.push({ s, e: s + size, alts, weight: atEnd ? weight / 2 : weight });
        const splitsDigraph = /[cs]$/.test(part) && lower[s + size] === 'h'; // keep "ch"/"sh" together
        if (patterns[part] && !splitsDigraph) add(patterns[part], size === 1 && VOWELS.test(part) ? 0.7 : 2 + size);
        // Double letters: "tt" -> "t"
        if (size === 2 && part[0] === part[1] && !VOWELS.test(part[0])) add([part[0]], 5);
        // Single consonant between vowels: "r" -> "rr"
        if (size === 1 && DOUBLES[lang] && DOUBLES[lang].test(part) && s > token.start && s + 1 < token.end &&
            VOWELS.test(lower[s - 1]) && VOWELS.test(lower[s + 1]) && lower[s - 1] !== part && lower[s + 1] !== part) {
          add([part + part], 2);
        }
      }
    }
    return out;
  }

  function pickWeighted(list, random) {
    const total = list.reduce((sum, c) => sum + c.weight, 0);
    let r = random() * total;
    for (const c of list) { r -= c.weight; if (r <= 0) return c; }
    return list[list.length - 1];
  }

  /**
   * @param {string} word   word or short phrase in the language being learned
   * @param {string} lang   'en' | 'es' | 'sv'
   * @param {Set<string>} avoid  lower-case words a wrong option must not spell
   * @returns {{word, before, after, answer, options}|null}
   */
  function makeChallenge(word, lang, avoid = new Set(), random = Math.random) {
    const text = String(word || '').trim();
    const lower = text.toLowerCase();
    if (lower.length !== text.length) return null; // rare letters that change length when lower-cased
    const list = tokens(lower);
    if (!list.length) return null;
    const token = list.reduce((best, t) => (t.end - t.start > best.end - best.start ? t : best));

    let pool = candidatesFor(lower, token, lang);
    while (pool.length) {
      const c = pickWeighted(pool, random);
      pool = pool.filter((x) => x !== c);
      const answer = lower.slice(c.s, c.e);
      const alts = c.alts.filter((alt) => alt && alt !== answer && !avoid.has(lower.slice(0, c.s) + alt + lower.slice(c.e)));
      if (!alts.length) continue;
      const wrong = shuffle(alts, random).slice(0, 2);
      return { word: text, before: text.slice(0, c.s), after: text.slice(c.e), answer, options: [answer, ...wrong] };
    }

    // Fallback: hide a middle letter and offer it doubled.
    const mid = token.start + Math.floor((token.end - token.start) / 2);
    const letter = lower[mid];
    return { word: text, before: text.slice(0, mid), after: text.slice(mid + 1), answer: letter, options: [letter, letter + letter] };
  }

  function shuffle(list, random) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  const api = { makeChallenge, PATTERNS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellBlanks = api;
})(typeof window !== 'undefined' ? window : globalThis);
