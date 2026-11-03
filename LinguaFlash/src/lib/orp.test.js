import test from 'node:test';
import assert from 'node:assert/strict';
import { getOrpIndex, splitAtOrp } from './orp.js';

test('short and long words retain their recognition letter without changing text', () => {
  for (const word of ['a', 'hus', 'house', 'understanding', 'pneumonoultramicroscopicsilicovolcanoconiosis', 'förståelse', 'español']) {
    const parts = splitAtOrp(word);
    assert.equal(parts.pre + parts.focus + parts.post, word);
    assert.equal(parts.focus, word[getOrpIndex(word)]);
    assert.equal(parts.focus.length, 1);
  }
});

test('phrases and Spanish punctuation always have a visible recognition letter', () => {
  for (const phrase of ['jag bor i ett hus', 'I live in a house', 'att vara', '¿a?', '¿cómo estás?', 'a very long sentence with a much shorter translation']) {
    const parts = splitAtOrp(phrase);
    assert.match(parts.focus, /[\p{L}\p{N}]/u);
    assert.equal(parts.pre + parts.focus + parts.post, phrase);
  }
  assert.deepEqual(splitAtOrp(''), { pre: '', focus: '', post: '' });
});
