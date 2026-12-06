/*
 * Text study logic (Plugga text): sentence splitting, reading chunks for Flash,
 * language guess for pasted text, and checks on the study material from /api/study.
 * No DOM here, so game.test.cjs can test it.
 */
(function (root) {
  const LANGS = ['sv', 'en', 'es'];

  // Abbreviations that end in a period but do not end a sentence.
  const ABBREV = /(?:^|[\s(])(?:t\.ex|bl\.a|d\.v\.s|dvs|s\.k|m\.m|o\.s\.v|osv|ca|f\.d|p\.g\.a|pga|kl|nr|st|resp|jfr|e\.g|i\.e|etc|vs|mr|mrs|ms|dr|prof|sr|sra|srta|no|fig|approx|p\.ej|ej|aprox|pág|cap|vol)\.$/i;

  /** Split a text into sentences. Paragraphs (blank lines) and headings always end a sentence. */
  function splitSentences(text) {
    const out = [];
    const paragraphs = String(text || '').replace(/\r/g, '').split(/\n\s*\n/);
    for (const para of paragraphs) {
      const flat = para.replace(/\s+/g, ' ').trim();
      if (!flat) continue;
      // Candidate breaks: end punctuation (plus closing quotes/brackets), a space, then a capital, digit or opening mark.
      const re = /[.!?…]+["'»”’)\]]*\s+(?=[\p{Lu}\p{N}"'«“‘(¡¿–—-])/gu;
      let start = 0;
      let m;
      while ((m = re.exec(flat))) {
        const end = m.index + m[0].trimEnd().length;
        const piece = flat.slice(start, end);
        if (ABBREV.test(piece) || /(?:^|\s)\p{Lu}\.$/u.test(piece)) continue; // "t.ex." or an initial like "J."
        out.push(piece.trim());
        start = m.index + m[0].length;
      }
      const rest = flat.slice(start).trim();
      if (rest) out.push(rest);
    }
    return out;
  }

  /** Groups of `size` sentences: [{ start, end }] with end exclusive. */
  function chunkRanges(count, size = 3) {
    const n = Math.max(1, Math.floor(size) || 3);
    const ranges = [];
    for (let i = 0; i < count; i += n) ranges.push({ start: i, end: Math.min(count, i + n) });
    return ranges;
  }

  /**
   * Word tokens for reading from sentence `from` onwards, in chunks of `size` sentences
   * counted from `from` (so the first chunk starts exactly where the reader chose).
   * Each token: { text, sentence, chunk, sentenceEnd, chunkEnd, pause }.
   */
  function readingTokens(sentences, { size = 3, from = 0 } = {}) {
    const tokens = [];
    const n = Math.max(1, Math.floor(size) || 3);
    const begin = Math.max(0, Math.min(sentences.length - 1, Math.floor(from) || 0));
    for (let s = begin; s < sentences.length; s++) {
      const chunk = Math.floor((s - begin) / n);
      const words = sentences[s].split(/\s+/).filter(Boolean);
      words.forEach((text, i) => {
        const sentenceEnd = i === words.length - 1;
        const chunkEnd = sentenceEnd && ((s - begin + 1) % n === 0 || s === sentences.length - 1);
        tokens.push({ text, sentence: s, chunk, sentenceEnd, chunkEnd, pause: /[,;:–—]$/.test(text) ? 'comma' : null });
      });
    }
    return tokens;
  }

  /** How long a word stays up. Longer words and punctuation get more time. */
  function wordMs(token, wpm) {
    const base = 60000 / Math.max(60, wpm);
    let d = base * Math.min(1.8, 0.75 + token.text.length / 11);
    if (token.pause === 'comma') d += base * 0.5;
    if (token.sentenceEnd) d += base * 1.1;
    return Math.round(Math.max(80, d));
  }

  const COMMON = {
    sv: ['och', 'att', 'det', 'som', 'är', 'på', 'för', 'med', 'inte', 'av', 'till', 'den', 'har', 'var', 'jag', 'om', 'ett', 'men', 'också', 'när'],
    en: ['the', 'and', 'of', 'to', 'is', 'in', 'that', 'it', 'was', 'for', 'with', 'are', 'on', 'as', 'this', 'by', 'not', 'have', 'they', 'from'],
    es: ['el', 'la', 'de', 'que', 'y', 'los', 'las', 'es', 'por', 'un', 'una', 'con', 'para', 'del', 'se', 'no', 'su', 'al', 'como', 'más'],
  };
  /** Best guess of sv/en/es from common words; null when there is too little to tell. */
  function guessLanguage(text) {
    const words = String(text || '').toLowerCase().match(/[\p{L}]+/gu) || [];
    if (words.length < 5) return null;
    const score = { sv: 0, en: 0, es: 0 };
    const sets = Object.fromEntries(LANGS.map((l) => [l, new Set(COMMON[l])]));
    for (const w of words) for (const l of LANGS) if (sets[l].has(w)) score[l]++;
    if (/[åäö]/.test(text)) score.sv += 3;
    if (/[ñ¿¡áéíóú]/.test(text)) score.es += 3;
    const best = LANGS.reduce((a, b) => (score[b] > score[a] ? b : a));
    return score[best] > 0 ? best : null;
  }

  const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  /** Keep only well-formed study items (same rules as api/study.mjs). */
  function cleanStudy(raw) {
    const facts = (Array.isArray(raw?.facts) ? raw.facts : []).map((f) => ({
      title: str(f?.title, 80), text: str(f?.text, 400), question: str(f?.question, 200), answer: str(f?.answer, 120), wrong: str(f?.wrong, 120),
    })).filter((f) => f.title && f.text && f.question && f.answer && f.wrong && f.answer.toLowerCase() !== f.wrong.toLowerCase());
    const statements = (Array.isArray(raw?.statements) ? raw.statements : []).map((s) => ({
      text: str(s?.text, 200), true: s?.true === true, why: str(s?.why, 200),
    })).filter((s) => s.text);
    const questions = (Array.isArray(raw?.questions) ? raw.questions : []).map((q) => {
      const answer = str(q?.answer, 120);
      const seen = new Set([answer.toLowerCase()]);
      const wrong = (Array.isArray(q?.wrong) ? q.wrong : []).map((w) => str(w, 120))
        .filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()));
      return { question: str(q?.question, 240), answer, wrong: wrong.slice(0, 3) };
    }).filter((q) => q.question && q.answer && q.wrong.length === 3);
    return { facts, statements, questions };
  }

  /** Short fingerprint of a text, to know when its study material is out of date. */
  function textHash(text) {
    let h = 5381;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + ':' + s.length;
  }

  const wordCount = (text) => (String(text || '').match(/\S+/g) || []).length;

  /** A title from the first sentence when none is given. */
  function autoTitle(text) {
    const first = splitSentences(text)[0] || '';
    const words = first.replace(/[.!?…:;,]+$/, '').split(/\s+/).filter(Boolean);
    if (!words.length) return 'Ny text';
    return words.slice(0, 6).join(' ') + (words.length > 6 ? '…' : '');
  }

  const api = { LANGS, splitSentences, chunkRanges, readingTokens, wordMs, guessLanguage, cleanStudy, textHash, wordCount, autoTitle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellTexts = api;
})(typeof window !== 'undefined' ? window : globalThis);
