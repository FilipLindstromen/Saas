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
      title: str(f?.title, 80), hook: str(f?.hook, 90), text: str(f?.text, 400), question: str(f?.question, 200), answer: str(f?.answer, 120), wrong: str(f?.wrong, 120),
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
    const sequences = (Array.isArray(raw?.sequences) ? raw.sequences : []).map((q) => {
      const seen = new Set();
      const steps = (Array.isArray(q?.steps) ? q.steps : []).map((x) => str(x, 120))
        .filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
      return { title: str(q?.title, 120), steps: steps.slice(0, 6) };
    }).filter((q) => q.title && q.steps.length >= 3);
    return { facts, statements, questions, sequences };
  }

  // ---------- Study pool: batches of questions that don't repeat ----------
  // A long text is studied part by part. Each batch of material from the server is
  // added to one pool per kind, each item with an id. What the student got right is
  // kept per item, so a round picks items not yet mastered first, and when most of a
  // kind is mastered a new batch is made: from the next part of the text, or (once
  // every part has had one) new questions about a part that avoid the old ones.
  const KINDS = ['facts', 'statements', 'questions', 'sequences'];
  const ID_PREFIX = { facts: 'f', statements: 's', questions: 'q', sequences: 'o' };
  const PART_WORDS = 1100;
  const MORE_AT = 0.75; // make a new batch when this share of a kind is mastered
  const MORE_SEEN = 0.6; // … or when this share has been shown, so rounds keep getting new questions

  /** Split a text into study parts of about PART_WORDS words at paragraph (or sentence) breaks. */
  function studyParts(text, maxWords = PART_WORDS) {
    const paras = String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    const pieces = [];
    for (const p of paras) {
      if (wordCount(p) <= maxWords) { pieces.push(p); continue; }
      let cur = [];
      for (const sentence of splitSentences(p)) {
        if (cur.length && wordCount(cur.join(' ') + ' ' + sentence) > maxWords) { pieces.push(cur.join(' ')); cur = []; }
        cur.push(sentence);
      }
      if (cur.length) pieces.push(cur.join(' '));
    }
    const parts = [];
    let cur = '';
    for (const piece of pieces) {
      if (cur && wordCount(cur) + wordCount(piece) > maxWords) { parts.push(cur); cur = ''; }
      cur = cur ? cur + '\n\n' + piece : piece;
    }
    if (cur) {
      // A short tail joins the part before it.
      if (parts.length && wordCount(cur) < maxWords * 0.3) parts[parts.length - 1] += '\n\n' + cur;
      else parts.push(cur);
    }
    return parts;
  }

  /** The words that identify an item, to spot the same question twice. */
  function itemKey(kind, item) {
    const raw = kind === 'facts' ? item.question + ' ' + item.title
      : kind === 'statements' ? item.text
      : kind === 'questions' ? item.question
      : (item.steps || []).join(' ');
    return String(raw || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  /** A study pool, or an old save ({ facts, statements, questions }) brought up to date. */
  function normalizeStudy(study, hash) {
    if (!study) return null;
    const out = {
      hash: study.hash || hash, parts: study.parts || 1, nextPart: study.nextPart ?? 1, batches: study.batches || 1,
      exhausted: Boolean(study.exhausted), progress: study.progress || {}, seq: study.seq || 0,
    };
    for (const kind of KINDS) {
      out[kind] = (study[kind] || []).map((item) => (item.id ? item : { ...item, id: ID_PREFIX[kind] + ++out.seq, part: item.part ?? 0 }));
    }
    return out;
  }

  /** Add a batch to the pool. Returns how many new items it brought. */
  function mergeBatch(study, batch, part = 0) {
    let added = 0;
    for (const kind of KINDS) {
      const known = new Set(study[kind].map((item) => itemKey(kind, item)));
      for (const item of batch[kind] || []) {
        const key = itemKey(kind, item);
        if (!key || known.has(key)) continue;
        known.add(key);
        study[kind].push({ ...item, id: ID_PREFIX[kind] + ++study.seq, part });
        added++;
      }
    }
    return added;
  }

  /** What to ask the server for next: { part (index), avoid (what was already asked about that part) }. */
  function nextRequest(study) {
    const part = study.nextPart < study.parts ? study.nextPart : study.batches % study.parts;
    const avoid = [];
    for (const kind of KINDS) {
      for (const item of study[kind]) {
        if (item.part !== part) continue;
        avoid.push(kind === 'statements' ? item.text : kind === 'sequences' ? item.title : item.question);
      }
    }
    return { part, avoid: avoid.slice(-80) };
  }

  /** After a batch arrives: step to the next part, and stop asking when the text has nothing new left. */
  function afterBatch(study, part, added) {
    study.batches++;
    if (part >= study.nextPart) study.nextPart = part + 1;
    if (study.nextPart >= study.parts && added < 4) study.exhausted = true;
  }

  const mastered = (study, id) => (study.progress[id]?.right || 0) > 0;
  const seenItem = (study, id) => (study.progress[id]?.seen || 0) > 0;

  /** Share of a kind already answered right (0–1). */
  function coverage(study, kind) {
    const items = study[kind] || [];
    return items.length ? items.filter((i) => mastered(study, i.id)).length / items.length : 0;
  }

  /** Share of a kind already shown at least once (0–1). */
  function seenShare(study, kind) {
    const items = study[kind] || [];
    return items.length ? items.filter((i) => seenItem(study, i.id)).length / items.length : 0;
  }

  /**
   * True when a new batch should be made in the background, so rounds keep getting new
   * questions: while parts of the text have no questions yet, or once most questions of a
   * kind have been shown (or mastered), as long as the text may still give new ones.
   */
  const wantsMore = (study, kind) => !study.exhausted && (study[kind] || []).length > 0
    && (study.nextPart < study.parts || seenShare(study, kind) >= MORE_SEEN || coverage(study, kind) >= MORE_AT);

  /**
   * Items for one round, so each round is different and covers the whole text:
   * never-shown items first, then not-yet-mastered ones, then mastered ones; within each,
   * the ones shown longest ago first. The round takes items from every part of the text in
   * turn. A small pool gives a shorter round, so two rounds in a row are not the same.
   * Facts and sequences are put back in text order.
   */
  function pickItems(study, kind, size, shuffle = (a) => a) {
    const items = study[kind] || [];
    const p = (id) => study.progress[id] || { seen: 0, right: 0, at: 0 };
    const rank = (i) => (!seenItem(study, i.id) ? 0 : mastered(study, i.id) ? 2 : 1);
    const sorted = shuffle(items.slice()).sort((a, b) => rank(a) - rank(b) || p(a.id).at - p(b.id).at);
    const cap = items.length >= size * 1.5 ? size : Math.min(size, Math.max(Math.min(5, items.length), Math.ceil(items.length * 0.7)));
    // One from each part in turn, best first within the part.
    const byPart = new Map();
    for (const item of sorted) {
      const k = item.part ?? 0;
      if (!byPart.has(k)) byPart.set(k, []);
      byPart.get(k).push(item);
    }
    const groups = [...byPart.values()];
    const picked = [];
    while (picked.length < cap && groups.some((g) => g.length)) {
      for (const g of groups) if (g.length && picked.length < cap) picked.push(g.shift());
    }
    if (kind === 'facts' || kind === 'sequences') picked.sort((a, b) => (a.part ?? 0) - (b.part ?? 0) || items.indexOf(a) - items.indexOf(b));
    return picked;
  }

  /** Remember one answer. */
  function record(study, id, ok, now = Date.now()) {
    const p = study.progress[id] || { seen: 0, right: 0, at: 0 };
    study.progress[id] = { seen: p.seen + 1, right: p.right + (ok ? 1 : 0), at: now };
  }

  /** Order tasks: the server's, or (for a text without a process) facts in the order the text tells them. */
  function orderTasks(study, size, shuffle = (a) => a) {
    const own = pickItems(study, 'sequences', size, shuffle);
    if (own.length) return own;
    const facts = study.facts || [];
    const out = [];
    for (let i = 0; i + 3 < facts.length && out.length < size; i += 4) {
      out.push({ id: 'fo' + facts[i].id, title: 'I vilken ordning kommer det i texten?', steps: facts.slice(i, i + 4).map((f) => f.title), fromFacts: true });
    }
    return out;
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

  const api = {
    LANGS, splitSentences, chunkRanges, readingTokens, wordMs, guessLanguage, cleanStudy, textHash, wordCount, autoTitle,
    KINDS, studyParts, normalizeStudy, mergeBatch, nextRequest, afterBatch, coverage, seenShare, wantsMore, pickItems, record, orderTasks,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellTexts = api;
})(typeof window !== 'undefined' ? window : globalThis);
