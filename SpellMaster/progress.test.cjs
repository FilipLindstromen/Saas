const assert = require('node:assert');
const R = require('./progress.js');

// Levels
assert.deepStrictEqual(R.levelInfo(0), { level: 1, into: 0, need: 100, title: 'Nybörjare' });
assert.strictEqual(R.levelInfo(100).level, 2);
assert.strictEqual(R.levelInfo(249).level, 2);
assert.strictEqual(R.levelInfo(250).level, 3);
assert.strictEqual(R.levelInfo(250).title, 'Ordletare');
assert.strictEqual(R.xpForRound({ correct: 0, answered: 0 }), 10);
assert.strictEqual(R.xpForRound({ correct: 5, answered: 5 }), 10 + 25 + 25);
assert.strictEqual(R.xpForRound({ correct: 4, answered: 5 }), 30);
assert.strictEqual(R.xpForRound({ correct: 500, answered: 500 }), 400);

// Mastery: first two right answers reach "learned", then the word must be due to climb.
let t = 0;
let rec = R.recordAnswer(null, true, t);
assert.strictEqual(R.stateOf(rec), 'seen');
rec = R.recordAnswer(rec, true, t);
assert.strictEqual(R.stateOf(rec), 'learned');
const early = R.recordAnswer(rec, true, t + 1000);
assert.strictEqual(early.box, rec.box, 'not due yet: no climb');
t += 5 * 60000;
rec = R.recordAnswer(rec, true, t);
assert.strictEqual(rec.box, 3);
t += 60 * 60000;
rec = R.recordAnswer(rec, true, t);
assert.strictEqual(R.stateOf(rec), 'mastered');
assert.ok(rec.masteredAt);
const missed = R.recordAnswer(rec, false, t);
assert.strictEqual(missed.box, 1);
assert.strictEqual(missed.lastWrong, true);
assert.strictEqual(R.stateOf(undefined), 'new');
assert.strictEqual(R.stateOf(R.recordSeen(null)), 'seen');

// Prioritize: missed first, then due reviews, then new, then the rest.
const recs = { a: { box: 3, due: 10, lastWrong: false }, b: { box: 1, due: 0, lastWrong: true }, d: { box: 3, due: 999, lastWrong: false } };
assert.deepStrictEqual(R.prioritize(['d', 'c', 'a', 'b'], (k) => recs[k], 100), ['b', 'a', 'c', 'd']);

// Streak
let s = R.touchStreak({}, '2026-12-01').streak;
assert.strictEqual(s.count, 1);
assert.strictEqual(R.touchStreak(s, '2026-12-01').events.extended, false);
s = R.touchStreak(s, '2026-12-02').streak;
assert.strictEqual(s.count, 2);
s = R.touchStreak({ ...s, freezes: 1 }, '2026-12-04').streak; // one missed day, covered
assert.strictEqual(s.count, 3);
assert.strictEqual(s.freezes, 0);
s = R.touchStreak(s, '2026-12-07').streak; // two missed, no freezes
assert.strictEqual(s.count, 1);
let week = {};
for (let d = 1; d <= 7; d++) week = R.touchStreak(week, `2026-11-0${d}`).streak;
assert.strictEqual(week.count, 7);
assert.strictEqual(week.freezes, 1);
assert.strictEqual(R.currentStreak(week, '2026-11-08'), 7);
assert.strictEqual(R.currentStreak(week, '2026-11-09'), 7, 'freeze covers one day');
assert.strictEqual(R.currentStreak(week, '2026-11-10'), 0);
assert.strictEqual(R.daysBetween('2026-12-31', '2027-01-01'), 1);

// Seeded: same day, same order.
assert.deepStrictEqual(R.seededShuffle([1, 2, 3, 4, 5, 6], 'x'), R.seededShuffle([1, 2, 3, 4, 5, 6], 'x'));
assert.deepStrictEqual(R.questsFor('2026-12-02'), R.questsFor('2026-12-02'));
assert.strictEqual(R.questsFor('2026-12-02').length, 3);

// Quest progress
const quests = [{ id: 'streak', counter: 'bestStreak', goal: 8, progress: 5, done: false }, { id: 'rounds', counter: 'rounds', goal: 3, progress: 2, done: false }];
const qp = R.questProgress(quests, { bestStreak: 4, rounds: 1 });
assert.strictEqual(qp.quests[0].progress, 5, 'streak is a max, not a sum');
assert.strictEqual(qp.completed.length, 1);
assert.strictEqual(qp.completed[0].id, 'rounds');

// Typing
assert.strictEqual(R.checkTyped(' Lápiz ', 'lápiz'), 'exact');
assert.strictEqual(R.checkTyped('lapiz', 'lápiz'), 'accent');
assert.strictEqual(R.checkTyped('lapis', 'lápiz'), 'wrong');
assert.strictEqual(R.checkTyped('', 'a'), 'wrong');

console.log('Progress tests passed');
