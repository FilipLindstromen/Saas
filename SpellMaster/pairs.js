/*
 * Word-pair logic for the modes that came from LinguaFlash (Flash, Flerval, Mix, Bento).
 * A pair is { sv, en, svWords, enWords, isSentence, originalIndex } where `en` is the
 * foreign word (English or Spanish). Pure functions, so they can be tested in Node.
 */
(function (root) {
  function shuffle(list, random = Math.random) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // ---------- Own word list ----------
  // One pair per line, Swedish on the left: "hus - house". The first separator
  // found on a line wins, so sentences with commas still work.
  const SEPARATORS = ['\t', ' - ', ' – ', ' = ', ' : ', ';'];
  /** Returns { pairs: [[foreign, swedish]], skipped } in the same shape as the built-in lists. */
  function parseOwnList(text) {
    const pairs = [];
    let skipped = 0;
    for (const raw of String(text || '').split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const sep = SEPARATORS.find((s) => line.includes(s));
      if (!sep) { skipped++; continue; }
      const i = line.indexOf(sep);
      const sv = line.slice(0, i).trim();
      const foreign = line.slice(i + sep.length).trim();
      if (!sv || !foreign) { skipped++; continue; }
      pairs.push([foreign, sv]);
    }
    return { pairs, skipped };
  }

  /** [foreign, swedish] → pair objects used by the practice modes. */
  function toPairs(list) {
    return list.map(([foreign, sv], i) => {
      const svWords = sv.split(/\s+/);
      const enWords = foreign.split(/\s+/);
      return { sv, en: foreign, svWords, enWords, isSentence: svWords.length > 1 || enWords.length > 1, originalIndex: i };
    });
  }

  // ---------- Flash (RSVP) streams ----------
  // Short phrase chunks, at most three words, split before prepositions.
  function chunkWords(words) {
    const chunks = [];
    let current = [];
    const boundary = /^(?:in|on|at|with|from|to|for|under|after|before|en|con|de|para|por|i|på|med|från|till|för|efter|före)$/i;
    for (const word of words) {
      if (current.length >= 3 || (current.length >= 2 && boundary.test(word))) {
        chunks.push(current.join(' '));
        current = [];
      }
      current.push(word);
      if (/[,;:.!?]$/.test(word)) {
        chunks.push(current.join(' '));
        current = [];
      }
    }
    if (current.length) chunks.push(current.join(' '));
    return chunks;
  }

  function buildTokenStream(pairs, options = {}) {
    const tokens = [];
    pairs.forEach((pair, arrayIndex) => {
      const pairIndex = pair.originalIndex ?? arrayIndex;
      const svUnits = options.phraseChunks ? chunkWords(pair.svWords) : pair.svWords;
      const enUnits = options.phraseChunks ? chunkWords(pair.enWords) : pair.enWords;
      const firstLang = options.swedishFirst === false ? 'en' : 'sv';
      const secondLang = firstLang === 'sv' ? 'en' : 'sv';
      const firstUnits = firstLang === 'sv' ? svUnits : enUnits;
      const secondUnits = secondLang === 'sv' ? svUnits : enUnits;
      const totalWords = svUnits.length + enUnits.length + (options.recallGap ? 1 : 0);
      let position = 0;
      let repetition = 0;
      const pushWord = (text, lang) => {
        tokens.push({
          text, lang, svText: pair.sv, pairIndex, repetition,
          speedFactor: options.repeatPairs && options.accelerate ? Math.pow(0.9, repetition) : 1,
          wordIndexInPair: position,
          isPairEnd: position === totalWords - 1,
          isLangSwitch: lang === secondLang && position === firstUnits.length + (options.recallGap ? 1 : 0),
        });
        position++;
      };
      for (repetition = 0; repetition < (options.repeatPairs ? 10 : 1); repetition++) {
        position = 0;
        firstUnits.forEach((w) => pushWord(w, firstLang));
        if (options.recallGap) tokens.push({ type: 'gap', pairIndex, wordIndexInPair: position++, durationMs: 600 });
        secondUnits.forEach((w) => pushWord(w, secondLang));
        if (options.recallGap) tokens.push({ type: 'gap', pairIndex, wordIndexInPair: position++, durationMs: 600 });
      }
    });
    return tokens;
  }

  /** Timed sessions: the same pairs in a new order each lap, long enough to outlast the clock. */
  function buildTimedTokenStream(pairs, minTokens, options = {}) {
    const tokens = [];
    if (!pairs.length) return tokens;
    while (tokens.length < minTokens) tokens.push(...buildTokenStream(shuffle(pairs), options));
    return tokens;
  }

  /** Mix: a multiple-choice question after every three pairs (and after a shorter last batch). */
  function buildMixedTokenStream(pairs, minTokens = null, options = {}) {
    if (pairs.length < 2) return [];
    const stream = [];
    let pending = [];
    let flashTokens = 0;
    const addQuestion = () => {
      const pair = pending[Math.floor(Math.random() * pending.length)];
      stream.push({ type: 'quiz', pairIndex: pair.originalIndex });
      pending = [];
    };
    do {
      const lap = minTokens == null ? pairs : shuffle(pairs);
      for (const pair of lap) {
        const tokens = buildTokenStream([pair], options);
        stream.push(...tokens);
        flashTokens += tokens.length;
        pending.push(pair);
        if (pending.length === 3) addQuestion();
      }
    } while (minTokens != null && flashTokens < minTokens);
    if (pending.length) addQuestion();
    return stream;
  }

  /** How long a word stays up: longer words, language switches and pair ends get more time. */
  function durationMs(token, wpm) {
    if (token.type === 'gap') return token.durationMs;
    const base = 60000 / wpm;
    let d = base * Math.min(2, 0.6 + token.text.length / 8);
    if (token.isLangSwitch) d += base * 0.6;
    if (token.isPairEnd) d += base * 0.9;
    const wordCount = token.text.trim().split(/\s+/).length;
    return Math.max(60, d * Math.max(1, wordCount * 0.65) * (token.speedFactor ?? 1));
  }

  // Optimal Recognition Point: the letter the eye fixes on. It stays in one place on screen.
  function orpIndex(word) {
    const len = word.length;
    if (len <= 1) return 0;
    if (len <= 5) return 1;
    if (len <= 9) return 2;
    if (len <= 13) return 3;
    return 4;
  }
  function splitAtOrp(word) {
    let idx = orpIndex(word);
    const letter = /[\p{L}\p{N}]/u;
    if (!letter.test(word[idx] || '')) {
      let nearest = -1;
      let distance = Infinity;
      for (let i = 0; i < word.length; i++) {
        if (letter.test(word[i]) && Math.abs(i - idx) < distance) { nearest = i; distance = Math.abs(i - idx); }
      }
      if (nearest >= 0) idx = nearest;
    }
    return { pre: word.slice(0, idx), focus: word.slice(idx, idx + 1), post: word.slice(idx + 1) };
  }

  // ---------- Colors ----------
  const LANGUAGE_COLORS = { sv: '#4da6ff', en: '#ff5c5c' };
  const PALETTE = ['#f472b6', '#34d399', '#fb923c', '#a78bfa', '#2dd4bf', '#facc15', '#22d3ee', '#fb7185', '#a3e635', '#818cf8', '#fbbf24', '#e879f9'];
  /** One color per pair, never the same as the pair before. */
  function wordColors(count) {
    const colors = [];
    let deck = shuffle(PALETTE);
    let prev = null;
    for (let i = 0; i < count; i++) {
      if (!deck.length) deck = shuffle(PALETTE);
      if (deck[0] === prev && deck.length > 1) [deck[0], deck[1]] = [deck[1], deck[0]];
      prev = deck.shift();
      colors.push(prev);
    }
    return colors;
  }
  function rainbowColors(count) {
    if (count <= 1) return count ? ['hsl(0, 75%, 62%)'] : [];
    return Array.from({ length: count }, (_, i) => `hsl(${((i / (count - 1)) * 300).toFixed(0)}, 75%, 62%)`);
  }
  /** A dark tint of a pair color, used as the whole background. */
  function mutedBackground(hex) {
    const ch = hex.replace('#', '').match(/../g).map((c) => parseInt(c, 16));
    const base = [16, 21, 30];
    return '#' + ch.map((c, i) => Math.round(base[i] * 0.85 + c * 0.15).toString(16).padStart(2, '0')).join('');
  }

  // ---------- Bento ----------
  const normalize = (text) => text.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  /** Two pairs with the same translation would make two right tiles, so keep the first. */
  function uniqueTranslations(pairs) {
    const seen = new Set();
    return pairs.filter((p) => { const k = normalize(p.en); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  /** 100 points plus up to 900 for answering within 10 s without a mistake. */
  function bentoPoints(ms, mistakes = 0) {
    return 100 + (mistakes ? 0 : Math.round(900 * Math.max(0, 1 - Math.max(0, ms) / 10000)));
  }
  function createBentoRound(count) {
    const deck = shuffle(Array.from({ length: count }, (_, i) => i));
    const visible = count > 2 ? Math.min(6, count - 1) : count;
    const board = deck.slice(0, visible);
    return { board, queue: deck.slice(visible), target: board[0] ?? null, correct: 0 };
  }
  /** Swap the answered tile for a new word and pick a new target (not the one just answered). */
  function advanceBento(round, timed, count) {
    const slot = round.board.indexOf(round.target);
    if (slot < 0) return round;
    const board = round.board.slice();
    const queue = round.queue.slice();
    let next = queue.shift();
    if (next === undefined && timed) {
      next = shuffle(Array.from({ length: count }, (_, i) => i).filter((i) => !board.includes(i)))[0] ?? round.target;
    }
    if (next === undefined) board.splice(slot, 1);
    else board[slot] = next;
    const choices = board.filter((i) => i !== round.target);
    const target = shuffle(choices.length ? choices : board)[0] ?? null;
    return { board, queue, target, correct: round.correct + 1 };
  }

  const api = {
    shuffle, parseOwnList, toPairs, chunkWords, buildTokenStream, buildTimedTokenStream, buildMixedTokenStream,
    durationMs, splitAtOrp, LANGUAGE_COLORS, wordColors, rainbowColors, mutedBackground,
    uniqueTranslations, bentoPoints, createBentoRound, advanceBento,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellPairs = api;
})(typeof window !== 'undefined' ? window : globalThis);
