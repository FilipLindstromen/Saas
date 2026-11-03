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
  assert.ok(lang.words.length >= 100, `${code}: bank should have at least 100 words`);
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
assert.strictEqual(G.timeForLevel(1), 8);
assert.strictEqual(G.timeForLevel(50), 3.5);
assert.strictEqual(G.pointsFor({ multiplier: 1, timeLeftFraction: 0, level: 1 }), 100);
assert.strictEqual(G.pointsFor({ multiplier: 3, timeLeftFraction: 1, level: 2 }), 630);
assert.deepStrictEqual(G.shuffle([1, 2, 3]).sort(), [1, 2, 3]);

console.log('Spell Master tests passed');
