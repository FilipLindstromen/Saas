import test from 'node:test';
import assert from 'node:assert/strict';
import { findPairPhoto, photoSearch, selectPhoto, readPhotoCache, writePhotoCache, preloadPhoto } from './pexels.js';

const photo = { id: 42, src: { large: 'https://images.pexels.com/photos/42/photo.jpg' }, url: 'https://www.pexels.com/photo/42/', photographer: 'Example Photographer' };
const pair = { sv: 'ett hus', en: 'a house, a home' };

test('searches the selected language and retains sentence context', () => {
  assert.deepEqual(photoSearch(pair, 'en'), { query: 'a house', locale: 'en-US' });
  assert.deepEqual(photoSearch({ en: 'vivo en una casa' }, 'es'), { query: 'vivo en una casa', locale: 'es-ES' });
});

test('chooses a valid Pexels image and keeps the photographer credit', () => {
  assert.equal(selectPhoto([{ ...photo, src: { large: 'https://evil.test/image.jpg' } }]), null);
  assert.equal(selectPhoto([{ ...photo, url: 'javascript:alert(1)' }]), null);
  const result = selectPhoto([{}, photo]);
  assert.equal(result.id, 42);
  assert.equal(result.photographer, photo.photographer);
  assert.equal(result.url, photo.url);
  assert.equal(selectPhoto([]), null);
});

test('uses the same-origin server endpoint without credentials and reuses the same cached photo', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  const cache = {};
  try {
    globalThis.fetch = async (url, options) => {
      calls++;
      const endpoint = new URL(url, 'https://linguaflash.test');
      assert.equal(endpoint.origin, 'https://linguaflash.test');
      assert.equal(endpoint.pathname, '/api/pexels');
      assert.equal(endpoint.searchParams.get('query'), 'a house');
      assert.equal(endpoint.searchParams.get('locale'), 'en-US');
      assert.equal(options.headers, undefined);
      assert.ok(!url.includes('test-only-key'));
      return Response.json({ photo: { ...photo, src: photo.src.large } });
    };
    const first = await findPairPhoto(pair, 'en', { cache });
    assert.deepEqual(await findPairPhoto(pair, 'en', { cache }), first);
    assert.equal(calls, 1);
    cache[JSON.stringify(['en-US', 'a house'])].time = 0;
    const pairKey = JSON.stringify(['pair', 'en', pair.sv, pair.en]);
    cache[pairKey].time = 0;
    let stored;
    writePhotoCache(cache, { setItem: (_, value) => { stored = value; } });
    const restored = readPhotoCache({ getItem: () => stored });
    assert.deepEqual(await findPairPhoto(pair, 'en', { cache: restored }), first);
    assert.equal(calls, 1);
    delete cache[pairKey];
    assert.deepEqual(await findPairPhoto(pair, 'en', { cache }), first);
    assert.equal(calls, 1);
    delete cache[pairKey];
    delete cache[JSON.stringify(['en-US', 'a house'])];
    await findPairPhoto(pair, 'en', { cache });
    assert.equal(calls, 2);
  } finally { globalThis.fetch = original; }
});

test('configuration errors, limits and empty results have useful fallbacks', async () => {
  const original = globalThis.fetch;
  try {
    for (const [status, message] of [[503, /not configured/], [429, /limit/], [500, /unavailable/]]) {
      globalThis.fetch = async () => new Response('', { status });
      await assert.rejects(findPairPhoto(pair, 'en'), message);
    }
    globalThis.fetch = async () => Response.json({ photo: null });
    assert.equal(await findPairPhoto(pair, 'en'), null);
  } finally { globalThis.fetch = original; }
});

test('cache storage tolerates malformed or unavailable storage and excludes expired entries', () => {
  for (const value of ['null', '[]', '{bad']) assert.deepEqual(readPhotoCache({ getItem: () => value }), {});
  let saved;
  writePhotoCache({ fresh: { time: Date.now(), photo: null }, old: { time: 0 } }, { setItem: (_, value) => { saved = JSON.parse(value); } });
  assert.deepEqual(Object.keys(saved), ['fresh']);
  assert.doesNotThrow(() => writePhotoCache({}, { setItem: () => { throw new Error('full'); } }));
});

test('image preloading waits for load and allows failed or cancelled images to fall back', async () => {
  const OriginalImage = globalThis.Image;
  let current;
  globalThis.Image = class { constructor() { current = this; } };
  try {
    const abort = new AbortController();
    const loaded = preloadPhoto(photo.src.large, abort.signal);
    current.onload();
    assert.equal(await loaded, true);
    const failed = preloadPhoto(photo.src.large, abort.signal);
    current.onerror();
    assert.equal(await failed, false);
    const cancelled = preloadPhoto(photo.src.large, abort.signal);
    abort.abort();
    assert.equal(await cancelled, false);
  } finally { globalThis.Image = OriginalImage; }
});
