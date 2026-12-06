// Gångertabellen: facts, wrong answers, statements, grid options and mastery.
const assert = require('node:assert');
const M = require('./times.js');

// A fixed "random" so the tests don't flicker.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

assert.strictEqual(M.key(7, 3), '3x7');
assert.strictEqual(M.key(3, 7), '3x7');

const f = M.fact(7, 3);
assert.strictEqual(f.hook, '7 × 3 = 21');
assert.strictEqual(f.answer, '21');
assert.notStrictEqual(f.wrong, '21');
assert.deepStrictEqual(f.dots, { rows: 7, cols: 3 });
assert.strictEqual(f.label, '7:ans tabell');
assert.match(M.tip(7, 8), /56/);
assert.match(M.tip(9, 4), /40 − 4 = 36/);
assert.match(M.tip(9, 4), /3 \+ 6 = 9/);
assert.match(M.tip(10, 6), /60/);

// Wrong answers: never the answer, unique, positive, nearest (neighbouring facts) first.
for (const [a, b] of M.factsFor(M.TABLES)) {
  const w = M.wrongAnswers(a, b, 8, rand);
  assert.strictEqual(w.length, 8, `${a}×${b}`);
  assert.ok(!w.includes(a * b) && new Set(w).size === 8 && w.every((n) => n > 0), `${a}×${b}`);
}
const near = M.wrongAnswers(6, 7, 4, rand);
assert.deepStrictEqual(near.slice().sort((x, y) => x - y), [35, 36, 48, 49]); // 6×6, 5×7, 6×8, 7×7
assert.ok(M.wrongAnswers(7, 8, 10, rand).includes(65)); // swapped digits of 56

// Statements: about half true, false ones show a wrong product.
let trues = 0;
for (let i = 0; i < 200; i++) {
  const s = M.statement(6, 8, rand);
  if (s.true) { trues++; assert.strictEqual(s.text, '6 × 8 = 48'); } else assert.notStrictEqual(s.text, '6 × 8 = 48');
  assert.strictEqual(s.why, '6 × 8 = 48');
}
assert.ok(trues > 70 && trues < 130, String(trues));

const grid = M.gridOptions(4, 6, 9, rand);
assert.strictEqual(grid.length, 9);
assert.ok(grid.includes(24) && new Set(grid).size === 9);
assert.strictEqual(M.gridPoints(0), 1000);
assert.strictEqual(M.gridPoints(8000), 100);
assert.strictEqual(M.gridPoints(20000), 100);

// Mastery: right twice in a row; a miss starts over. 3×7 and 7×3 are one fact.
const progress = {};
M.record(progress, 3, 7, true, 1);
assert.strictEqual(M.mastered(progress, 7, 3), false);
M.record(progress, 7, 3, true, 2);
assert.strictEqual(M.mastered(progress, 3, 7), true);
M.record(progress, 3, 7, false, 3);
assert.strictEqual(M.mastered(progress, 3, 7), false);

// A round: missed facts first, mastered ones last; ordered rounds follow the table.
const p2 = {};
M.record(p2, 2, 5, false, 1);
for (const b of [1, 2, 3, 4]) { M.record(p2, 2, b, true, b); M.record(p2, 2, b, true, b); }
const round = M.pick([2], p2, 10, { random: rand });
assert.deepStrictEqual(round[0], [2, 5]);
assert.deepStrictEqual(round.slice(-4).map(([, b]) => b), [1, 2, 3, 4]);
const three = M.pick([2], p2, 3, { ordered: true, random: rand }).map(([, b]) => b);
assert.strictEqual(three[0], 5); // the missed fact is in, and the round is in table order
assert.deepStrictEqual(three, three.slice().sort((x, y) => x - y));
assert.ok(three.every((b) => b >= 5));
const ordered = M.pick([3, 2], {}, 20, { ordered: true, random: rand });
assert.deepStrictEqual(ordered.slice(0, 3), [[2, 1], [2, 2], [2, 3]]);

// Mastery count: distinct facts (2×3 and 3×2 once).
assert.deepStrictEqual(M.masteryCount([2, 3], {}), { done: 0, total: 19 });
assert.deepStrictEqual(M.masteryCount([2], p2), { done: 4, total: 10 });

console.log('Times table tests passed');
