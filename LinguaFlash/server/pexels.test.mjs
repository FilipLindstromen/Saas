import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './pexels.mjs';

test('Pexels proxy validates input, keeps credentials server-side and sanitizes failures', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.PEXELS_API_KEY;
  const request = async (url, method = 'GET') => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(value) { this.body = JSON.parse(value); } };
    await handler({ url, method }, res);
    return res;
  };
  try {
    let calls = 0;
    process.env.PEXELS_API_KEY = 'server-test-secret';
    globalThis.fetch = async (url, options) => {
      calls++;
      assert.equal(new URL(url).origin, 'https://api.pexels.com');
      assert.equal(options.headers.Authorization, 'server-test-secret');
      assert.ok(!url.includes('server-test-secret'));
      return Response.json({ photos: [{ id: 42, photographer: 'Artist', url: 'https://www.pexels.com/photo/42/', src: { large: 'https://images.pexels.com/photos/42/photo.jpg' }, secret: 'discard' }] });
    };
    assert.equal((await request('/api/pexels?query=house', 'POST')).statusCode, 405);
    assert.equal((await request('/api/pexels?query=')).statusCode, 400);
    assert.equal((await request('/api/pexels?query=house&locale=invalid')).statusCode, 400);
    assert.equal(calls, 0);
    const result = await request('/api/pexels?query=house&locale=en-US');
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.photo.id, 42);
    assert.equal(result.body.photo.secret, undefined);
    assert.ok(!JSON.stringify(result).includes('server-test-secret'));
    assert.match(result.headers['Cache-Control'], /s-maxage=86400/);
    globalThis.fetch = async () => new Response('private upstream detail', { status: 401 });
    const rejected = await request('/api/pexels?query=house');
    assert.equal(rejected.statusCode, 502);
    assert.ok(!JSON.stringify(rejected).includes('private upstream detail'));
    globalThis.fetch = async () => new Response('', { status: 429 });
    assert.equal((await request('/api/pexels?query=house')).statusCode, 429);
    delete process.env.PEXELS_API_KEY;
    assert.equal((await request('/api/pexels?query=house')).statusCode, 503);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.PEXELS_API_KEY;
    else process.env.PEXELS_API_KEY = originalKey;
  }
});

test('Spanish is translated before Pexels search and the translation stays private', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.PEXELS_API_KEY;
  const request = async query => {
    const res = { setHeader() {}, end(value) { this.body = JSON.parse(value); } };
    await handler({ method: 'GET', url: `/api/pexels?query=${encodeURIComponent(query)}&locale=es-ES` }, res);
    return res;
  };
  try {
    process.env.PEXELS_API_KEY = 'server-test-secret';
    let translationCalls = 0;
    let photoCalls = 0;
    globalThis.fetch = async (url, options) => {
      const endpoint = new URL(url);
      if (endpoint.hostname === 'api.mymemory.translated.net') {
        translationCalls++;
        assert.equal(endpoint.searchParams.get('q'), 'vivo en una casa');
        assert.equal(endpoint.searchParams.get('langpair'), 'es|en');
        assert.equal(options.headers, undefined);
        return Response.json({ responseStatus: 200, responseData: { translatedText: 'I live in a house' } });
      }
      photoCalls++;
      assert.equal(endpoint.hostname, 'api.pexels.com');
      assert.equal(endpoint.searchParams.get('query'), 'I live in a house');
      assert.equal(endpoint.searchParams.get('locale'), 'en-US');
      assert.equal(options.headers.Authorization, 'server-test-secret');
      return Response.json({ photos: [] });
    };
    const result = await request('vivo en una casa');
    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.body, { photo: null });
    assert.ok(!JSON.stringify(result).includes('I live in a house'));
    await request('vivo en una casa');
    assert.equal(translationCalls, 1);
    assert.equal(photoCalls, 2);

    globalThis.fetch = async url => {
      assert.equal(new URL(url).hostname, 'api.mymemory.translated.net');
      return Response.json({ responseStatus: 429, responseData: { translatedText: 'Translation quota reached' } });
    };
    const failed = await request('otra frase para traducir');
    assert.equal(failed.statusCode, 502);
    assert.ok(!JSON.stringify(failed.body).includes('Translation quota reached'));
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.PEXELS_API_KEY;
    else process.env.PEXELS_API_KEY = originalKey;
  }
});
