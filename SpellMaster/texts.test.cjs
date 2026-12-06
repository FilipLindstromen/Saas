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
assert.deepStrictEqual(T.cleanStudy(null), { facts: [], statements: [], questions: [] });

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
