// Optimal Recognition Point: the letter a reader's eye naturally fixates on.
// Keeping this one letter pinned to a fixed screen position (see WordDisplay)
// is what makes RSVP reading fast — the eye never has to move.
export function getOrpIndex(word) {
  const len = word.length;
  if (len <= 1) return 0;
  if (len <= 5) return 1;
  if (len <= 9) return 2;
  if (len <= 13) return 3;
  return 4;
}

export function splitAtOrp(word) {
  let idx = getOrpIndex(word);
  // A phrase must anchor on a visible character, never an intervening space
  // or leading punctuation such as the inverted Spanish question mark.
  if (!/[\p{L}\p{N}]/u.test(word[idx] || '')) {
    let nearest = -1;
    let distance = Infinity;
    for (let i = 0; i < word.length; i++) {
      if (/[\p{L}\p{N}]/u.test(word[i]) && Math.abs(i - idx) < distance) {
        nearest = i;
        distance = Math.abs(i - idx);
      }
    }
    if (nearest >= 0) idx = nearest;
  }
  return {
    pre: word.slice(0, idx),
    focus: word.slice(idx, idx + 1),
    post: word.slice(idx + 1),
  };
}
