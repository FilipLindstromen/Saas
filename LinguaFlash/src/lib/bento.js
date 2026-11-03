import { shuffleArray } from './parse.js';
export const normalizeAnswer = text => text.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
export function uniqueBentoPairs(pairs) {
  const seen = new Set();
  return pairs.filter(pair => { const key = normalizeAnswer(pair.en); if (seen.has(key)) return false; seen.add(key); return true; });
}
export function answerPoints(milliseconds, mistakes = 0) {
  const bonus = mistakes ? 0 : Math.round(900 * Math.max(0, 1 - Math.max(0, milliseconds) / 10000));
  return 100 + bonus;
}
export function createBentoRound(count) {
  const deck = shuffleArray(Array.from({ length: count }, (_, i) => i));
  const visible = count > 2 ? Math.min(6, count - 1) : count;
  const board = deck.slice(0, visible);
  return { board, queue: deck.slice(visible), target: board[0] ?? null, correct: 0 };
}
export function advanceBento(round, timed, count) {
  const slot = round.board.indexOf(round.target);
  if (slot < 0) return round;
  const board = [...round.board], queue = [...round.queue];
  let replacement = queue.shift();
  if (replacement === undefined && timed) {
    replacement = shuffleArray(Array.from({ length: count }, (_, i) => i).filter(i => !board.includes(i)))[0] ?? round.target;
  }
  if (replacement === undefined) board.splice(slot, 1);
  else board[slot] = replacement;
  // Give another visible word priority over the one just answered.
  const choices = board.filter(i => i !== round.target);
  const target = shuffleArray(choices.length ? choices : board)[0] ?? null;
  return { board, queue, target, correct: round.correct + 1 };
}
