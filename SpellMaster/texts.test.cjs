// Plugga text: sentence splitting, reading chunks, language guess and study-material checks.
const assert = require('node:assert');
const T = require('./texts.js');

const text = 'Vikingatiden\n\nVikingarna reste långt, t.ex. till Bagdad. De handlade med päls! Varför? "Därför" sa J. Smith. År 793 anföll de Lindisfarne.\n\nEtt nytt stycke utan punkt';
const s = T.splitSentences(text);
assert.deepStrictEqual(s, [
  'Vikingatiden',
  'Vikingarna reste långt, t.ex. till Bagdad.',
  'De handlade med päls!',
  'Varför?',
  '"Därför" sa J. Smith.',
  'År 793 anföll de Lindisfarne.',
  'Ett nytt stycke utan punkt',
]);
assert.deepStrictEqual(T.splitSentences('¿Dónde está? Está aquí. ¡Hola! Mr. Brown came.'), ['¿Dónde está?', 'Está aquí.', '¡Hola!', 'Mr. Brown came.']);
assert.deepStrictEqual(T.splitSentences(''), []);
// A line break inside a paragraph does not end a sentence.
assert.deepStrictEqual(T.splitSentences('The cat sat\non the mat. It slept.'), ['The cat sat on the mat.', 'It slept.']);

// Chunks count from where the reader starts.
const tokens = T.readingTokens(s, { size: 3, from: 1 });
assert.strictEqual(tokens[0].text, 'Vikingarna');
assert.strictEqual(tokens[0].sentence, 1);
assert.deepStrictEqual(tokens.filter((t) => t.chunkEnd).map((t) => [t.text, t.chunk]), [['Varför?', 0], ['punkt', 1]]);
assert.ok(tokens.every((t, i) => i === 0 || t.chunk >= tokens[i - 1].chunk));
assert.strictEqual(T.readingTokens(s, { size: 2, from: 0 })[0].chunk, 0);
assert.strictEqual(T.readingTokens(s, { size: 3, from: 99 })[0].sentence, s.length - 1); // clamps to the last sentence
assert.strictEqual(T.readingTokens([], {}).length, 0);
assert.deepStrictEqual(T.chunkRanges(7, 3), [{ start: 0, end: 3 }, { start: 3, end: 6 }, { start: 6, end: 7 }]);

// Punctuation and sentence ends hold the word longer; faster wpm is shorter.
const plain = { text: 'hus', sentenceEnd: false, pause: null };
assert.ok(T.wordMs({ ...plain, sentenceEnd: true }, 300) > T.wordMs(plain, 300));
assert.ok(T.wordMs({ ...plain, pause: 'comma' }, 300) > T.wordMs(plain, 300));
assert.ok(T.wordMs(plain, 600) < T.wordMs(plain, 200));

assert.strictEqual(T.guessLanguage('The cat is on the mat and it was happy'), 'en');
assert.strictEqual(T.guessLanguage('El perro de la casa es grande y no come'), 'es');
assert.strictEqual(T.guessLanguage('Det är en katt som sitter på mattan och den är glad'), 'sv');
assert.strictEqual(T.guessLanguage('hej'), null);

const study = T.cleanStudy({
  facts: [
    { title: 'Lindisfarne', text: 'År 793 anföll vikingarna klostret.', question: 'När anföll de?', answer: '793', wrong: '893' },
    { title: 'Same', text: 'x', question: 'q', answer: 'A', wrong: 'a' }, // answer = wrong
    { title: '', text: 'x', question: 'q', answer: 'a', wrong: 'b' },
  ],
  statements: [{ text: 'Vikingarna reste till Bagdad.', true: true, why: '' }, { text: 'Ingen', true: 'yes' }, { text: '' }],
  questions: [
    { question: 'Vad handlade de med?', answer: 'Päls', wrong: ['Guld', 'päls', 'Salt', 'Silke'] },
    { question: 'För få', answer: 'a', wrong: ['b', 'c'] },
  ],
});
assert.strictEqual(study.facts.length, 1);
assert.deepStrictEqual(study.statements.map((x) => x.true), [true, false]);
assert.deepStrictEqual(study.questions, [{ question: 'Vad handlade de med?', answer: 'Päls', wrong: ['Guld', 'Salt', 'Silke'] }]);
assert.deepStrictEqual(T.cleanStudy(null), { facts: [], statements: [], questions: [], sequences: [] });
assert.deepStrictEqual(T.cleanStudy({ sequences: [{ title: 'Ordna', steps: ['a', 'b', 'B', 'c'] }, { title: 'Kort', steps: ['a', 'b'] }] }).sequences, [{ title: 'Ordna', steps: ['a', 'b', 'c'] }]);
assert.strictEqual(T.cleanStudy({ facts: [{ title: 'T', hook: 'Visste du? 🤯', text: 'x', question: 'q', answer: 'a', wrong: 'b' }] }).facts[0].hook, 'Visste du? 🤯');

// ---------- Study pool ----------
// Parts: about 1100 words each at paragraph breaks; a short tail joins the last part.
const para = (n) => Array.from({ length: n }, (_, i) => 'ord' + i).join(' ') + '.';
const NL2 = String.fromCharCode(10, 10);
assert.strictEqual(T.studyParts([para(600), para(600), para(600)].join(NL2)).length, 3);
assert.strictEqual(T.studyParts([para(500), para(500), para(500)].join(NL2)).length, 2);
assert.strictEqual(T.studyParts(para(200)).length, 1);
assert.strictEqual(T.studyParts([para(1000), para(100)].join(NL2)).length, 1);
assert.ok(T.studyParts(Array.from({ length: 300 }, () => 'En mening med sex ord här.').join(' ')).length >= 1);

// Old saves get ids; a batch adds only new items.
const fact = (n) => ({ title: 'T' + n, hook: 'H', text: 'x', question: 'Fråga ' + n, answer: 'a', wrong: 'b' });
const q = (n) => ({ question: 'Q' + n, answer: 'a', wrong: ['b', 'c', 'd'] });
const pool = T.normalizeStudy({ facts: [fact(1), fact(2)], statements: [], questions: [q(1), q(2), q(3), q(4)] }, 'h');
assert.deepStrictEqual(pool.facts.map((f) => f.id), ['f1', 'f2']);
assert.strictEqual(pool.sequences.length, 0);
pool.parts = 2;
assert.strictEqual(T.mergeBatch(pool, { facts: [fact(2), fact(3)], questions: [q(1), q(5)] }, 1), 2);
assert.deepStrictEqual(pool.questions.map((x) => x.part), [0, 0, 0, 0, 1]);

// A round: never shown first, then missed, then mastered (shown longest ago first), every part in turn.
const qid = (n) => pool.questions.find((x) => x.question === 'Q' + n).id;
T.record(pool, qid(1), true, 1); T.record(pool, qid(2), true, 2); T.record(pool, qid(3), false, 3);
const round = T.pickItems(pool, 'questions', 4);
assert.deepStrictEqual(round.map((x) => x.question), ['Q4', 'Q5', 'Q3', 'Q1']);
// Facts from both parts, in text order.
assert.deepStrictEqual(T.pickItems(pool, 'facts', 2).map((f) => f.title), ['T1', 'T3']);

// New batches: right away while a part of the text has no questions yet…
assert.strictEqual(T.wantsMore(pool, 'questions'), true);
assert.deepStrictEqual(T.nextRequest(pool), { part: 1, avoid: ['Fråga 3', 'Q5'] });
T.afterBatch(pool, 1, 6);
assert.strictEqual(pool.nextPart, 2);
// …then once most questions have been shown (here 3 of 5).
assert.strictEqual(T.wantsMore(pool, 'questions'), true);
const small = T.normalizeStudy({ questions: [1, 2, 3, 4, 5].map(q) }, 'h');
T.record(small, small.questions[0].id, false); T.record(small, small.questions[1].id, true);
assert.strictEqual(T.wantsMore(small, 'questions'), false);
T.record(small, small.questions[2].id, false);
assert.strictEqual(T.seenShare(small, 'questions'), 0.6);
assert.strictEqual(T.wantsMore(small, 'questions'), true);
// A small pool gives a shorter round, so two rounds in a row differ.
assert.strictEqual(T.pickItems(small, 'questions', 10).length, 5);
assert.strictEqual(T.pickItems(T.normalizeStudy({ questions: Array.from({ length: 12 }, (_, i) => q(i)) }, 'h'), 'questions', 12).length, 9);
// When all parts have had a batch: the same parts again, avoiding what was asked.
assert.strictEqual(T.nextRequest(pool).part, 0);
assert.ok(T.nextRequest(pool).avoid.includes('Q1'));
T.afterBatch(pool, 0, 1); // almost nothing new: the text is used up
assert.strictEqual(pool.exhausted, true);
assert.strictEqual(T.wantsMore(pool, 'questions'), false);

// Rounds in a row don't repeat, and each round covers every part of the text.
const st = (n) => ({ text: 'Påstående ' + n, true: n % 2 === 0, why: '' });
const big = T.normalizeStudy({ statements: [] }, 'h');
for (const part of [0, 1, 2]) T.mergeBatch(big, { statements: Array.from({ length: 10 }, (_, i) => st(part * 10 + i)) }, part);
let clock = 10;
const rounds = [];
for (let r = 0; r < 3; r++) {
  const items = T.pickItems(big, 'statements', 12, (list) => list.slice().reverse());
  assert.strictEqual(items.length, 12);
  assert.deepStrictEqual([0, 1, 2].map((part) => items.filter((i) => i.part === part).length), [4, 4, 4]);
  for (const i of items) T.record(big, i.id, true, clock++);
  rounds.push(new Set(items.map((i) => i.id)));
}
for (let r = 1; r < 3; r++) assert.ok([...rounds[r]].every((id) => !rounds[r - 1].has(id)), 'round ' + r + ' repeats the one before');

// Order tasks fall back on the facts in text order.
const facts8 = T.normalizeStudy({ facts: [1, 2, 3, 4, 5, 6, 7, 8].map(fact) }, 'h');
const tasks = T.orderTasks(facts8, 4);
assert.strictEqual(tasks.length, 2);
assert.deepStrictEqual(tasks[0].steps, ['T1', 'T2', 'T3', 'T4']);
facts8.sequences = [{ id: 'o1', title: 'Ordna', steps: ['a', 'b', 'c'], part: 0 }];
assert.deepStrictEqual(T.orderTasks(facts8, 4).map((t) => t.id), ['o1']);

assert.notStrictEqual(T.textHash('a b'), T.textHash('a c'));
assert.strictEqual(T.textHash('abc'), T.textHash('abc'));
assert.strictEqual(T.wordCount(' två  ord '), 2);
assert.strictEqual(T.autoTitle('En kort mening. Och en till.'), 'En kort mening');
assert.strictEqual(T.autoTitle('Ett två tre fyra fem sex sju åtta.'), 'Ett två tre fyra fem sex…');

// The API's own cleaner agrees with the browser's.
import('./api/study.mjs').then(({ cleanStudy, default: handler }) => {
  assert.deepStrictEqual(cleanStudy({ questions: [{ question: 'Q', answer: 'A', wrong: ['B', 'C', 'D'] }] }).questions.length, 1);
  // Without a key the endpoint says so instead of failing.
  delete process.env.OPENAI_API_KEY;
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = body; } };
  return handler({ method: 'POST', body: { action: 'study', text: 'x' }, headers: { host: 'localhost:4181', origin: 'http://localhost:4181' } }, res).then(() => {
    assert.strictEqual(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /OPENAI_API_KEY/);
    console.log('Text study tests passed');
  });
}).catch((err) => { console.error(err); process.exit(1); });
