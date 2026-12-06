const assert = require('node:assert');
const { LANGUAGES, parseEntry } = require('./words.js');
const G = require('./game.js');

// Word bank: every entry parses, has 2–3 distinct options, and no duplicates.
for (const [code, lang] of Object.entries(LANGUAGES)) {
  const seen = new Set();
  for (const entry of lang.words) {
    const w = parseEntry(entry);
    assert.ok(w.options.length >= 2 && w.options.length <= 3, `${entry}: needs 2–3 options`);
    assert.strictEqual(new Set(w.options).size, w.options.length, `${entry}: duplicate option`);
    assert.ok(!seen.has(w.word), `${code}: duplicate word ${w.word}`);
    seen.add(w.word);
  }
  assert.ok(lang.words.length >= 80, `${code}: bank should have at least 80 words`);
}

const alltid = parseEntry('a{ll|l}tid');
assert.deepStrictEqual(alltid, { word: 'alltid', before: 'a', after: 'tid', answer: 'll', options: ['ll', 'l'] });
assert.throws(() => parseEntry('alltid'));

// Rules
assert.strictEqual(G.multiplierFor(0), 1);
assert.strictEqual(G.multiplierFor(3), 2);
assert.strictEqual(G.multiplierFor(6), 3);
assert.strictEqual(G.multiplierFor(10), 4);
assert.strictEqual(G.multiplierFor(99), 5);
assert.strictEqual(G.levelFor(0), 1);
assert.strictEqual(G.levelFor(8), 2);
assert.strictEqual(G.earnsHeart('vocab', 1, 2), false);
assert.strictEqual(G.earnsHeart('vocab', 2, 3), true);
assert.strictEqual(G.earnsHeart('vocab', 3, 4), false);
assert.strictEqual(G.earnsHeart('vocab', 4, 5), true);
assert.strictEqual(G.earnsHeart('vocab', 5, 5), false);
assert.strictEqual(G.earnsHeart('spell', 2, 3), false);
assert.strictEqual(G.timeForLevel(1), 8);
assert.strictEqual(G.timeForLevel(50), 3.5);
assert.strictEqual(G.pointsFor({ multiplier: 1, timeLeftFraction: 0, level: 1 }), 100);
assert.strictEqual(G.pointsFor({ multiplier: 3, timeLeftFraction: 1, level: 2 }), 630);
assert.deepStrictEqual(G.shuffle([1, 2, 3]).sort(), [1, 2, 3]);

// Glosor mode: every built-in pair gives a valid challenge whose wrong options aren't other list words
const { makeChallenge } = require('./blanks.js');
const { VOCAB } = require('./vocab.js');
const { validateGlosorUrl } = require('./glosor.js');
for (const [lang, pairs] of Object.entries(VOCAB)) {
  const avoid = new Set(pairs.map((p) => p[0].toLowerCase()));
  for (const [word] of pairs) {
    for (let i = 0; i < 20; i++) {
      const c = makeChallenge(word, lang, avoid);
      assert.ok(c, word + ': no challenge');
      assert.strictEqual(c.before + c.answer + c.after, word.toLowerCase().slice(0, c.before.length) + c.answer + c.after, word);
      assert.strictEqual((c.before + c.answer + c.after).toLowerCase(), word.toLowerCase(), word + ': answer must rebuild the word');
      assert.ok(c.answer.length >= 1 && c.answer.length <= 3, word + ': blank must be 1-3 letters');
      assert.ok(c.options.length >= 2 && new Set(c.options).size === c.options.length, word + ': options');
      for (const o of c.options.slice(1)) assert.ok(!avoid.has((c.before + o + c.after).toLowerCase()), word + ': wrong option spells a list word');
    }
  }
}
assert.strictEqual(makeChallenge('', 'en'), null);
assert.ok(makeChallenge('to run', 'en'));
assert.strictEqual(validateGlosorUrl('https://www.glosor.eu/ovning/djur.123.html?x=1'), 'https://glosor.eu/ovning/djur.123.html');
for (const bad of ['http://glosor.eu/ovning/a.1.html', 'https://evil.com/ovning/a.1.html', 'https://glosor.eu.evil.com/ovning/a.1.html', 'nonsense']) {
  assert.throws(() => validateGlosorUrl(bad), bad);
}


// Word pairs (Flash, Flerval, Mix, Bento)
const P = require('./pairs.js');
const own = P.parseOwnList('hus - house\n# comment\nbil\tcar\njag bor i ett hus - I live in a house\nbroken line\n');
assert.deepStrictEqual(own.pairs, [['house', 'hus'], ['car', 'bil'], ['I live in a house', 'jag bor i ett hus']]);
assert.strictEqual(own.skipped, 1);
const pairs = P.toPairs(own.pairs);
assert.strictEqual(pairs[2].isSentence, true);
assert.strictEqual(pairs[0].sv, 'hus');
const stream = P.buildTokenStream(pairs.slice(0, 2));
assert.deepStrictEqual(stream.map((t) => t.text), ['hus', 'house', 'bil', 'car']);
assert.ok(stream[1].isLangSwitch && stream[1].isPairEnd);
assert.deepStrictEqual(P.buildTokenStream(pairs.slice(0, 1), { swedishFirst: false }).map((t) => t.lang), ['en', 'sv']);
assert.strictEqual(P.buildTokenStream(pairs.slice(0, 1), { repeatPairs: true }).length, 20);
assert.ok(P.buildTimedTokenStream(pairs, 50).length >= 50);
assert.deepStrictEqual(P.splitAtOrp('house'), { pre: 'h', focus: 'o', post: 'use' });
assert.strictEqual(P.splitAtOrp('¿qué').focus, 'q');
assert.ok(P.durationMs(stream[0], 300) > 0);
assert.strictEqual(P.bentoPoints(0), 1000);
assert.strictEqual(P.bentoPoints(20000), 100);
assert.strictEqual(P.bentoPoints(0, 1), 100);
const round = P.createBentoRound(8);
assert.strictEqual(round.board.length, 6);
const after = P.advanceBento(round, false, 8);
assert.strictEqual(after.correct, 1);
assert.notStrictEqual(after.target, round.target);
assert.strictEqual(P.uniqueTranslations(P.toPairs([['house', 'hus'], ['House', 'villa']])).length, 1);
assert.strictEqual(P.mutedBackground('#ffffff').length, 7);

// Säg det
assert.strictEqual(G.spokenForm('The Elephant!', 'en'), 'elephant');
assert.strictEqual(G.spokenForm('¿La canción?', 'es'), 'cancion');
assert.strictEqual(G.spokenMatch(['elephant'], 'elephant', 'en').result, 'right');
assert.strictEqual(G.spokenMatch(['an elephant'], 'elephant', 'en').result, 'right');
assert.strictEqual(G.spokenMatch(['it is an elephant'], 'elephant', 'en').result, 'right');
assert.strictEqual(G.spokenMatch(['cancion'], 'canción', 'es').result, 'right');
assert.strictEqual(G.spokenMatch(['elefant'], 'elephant', 'en').result, 'close');
assert.strictEqual(G.spokenMatch(['banana', 'elephants'], 'elephant', 'en').result, 'right');
assert.deepStrictEqual(G.spokenMatch(['dog'], 'elephant', 'en'), { result: 'wrong', heard: 'dog' });
assert.strictEqual(G.spokenMatch([], 'elephant', 'en').result, 'wrong');

console.log('SkrollSkola tests passed');
