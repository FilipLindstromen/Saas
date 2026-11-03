import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './speech.mjs';

test('speech validates requests, protects credentials, and reuses generated clips', async () => {
  const oldFetch = globalThis.fetch;
  const oldKey = process.env.ELEVENLABS_API_KEY;
  const oldVoice = process.env.ELEVENLABS_VOICE_ID;
  const request = async (body, method = 'POST') => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(value) { this.body = value; } };
    await handler({ method, body, headers: {} }, res);
    return res;
  };
  try {
    delete process.env.ELEVENLABS_API_KEY;
    assert.equal((await request({ text: 'house', language: 'en' })).statusCode, 503);
    process.env.ELEVENLABS_API_KEY = 'test-secret';
    process.env.ELEVENLABS_VOICE_ID = 'test_voice';
    assert.equal((await request({}, 'GET')).statusCode, 405);
    assert.equal((await request({ text: 'house', language: 'sv' })).statusCode, 400);
    assert.equal((await request({ text: 'x'.repeat(301), language: 'en' })).statusCode, 400);
    let calls = 0;
    globalThis.fetch = async (url, options) => {
      calls++;
      assert.equal(new URL(url).hostname, 'api.elevenlabs.io');
      assert.equal(options.headers['xi-api-key'], 'test-secret');
      assert.ok(!url.includes('test-secret'));
      assert.deepEqual(JSON.parse(options.body), { text: 'casa', model_id: 'eleven_flash_v2_5', language_code: 'es' });
      return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } });
    };
    const result = await request({ text: 'casa', language: 'es' });
    assert.equal(result.statusCode, 200);
    assert.equal(result.headers['Content-Type'], 'audio/mpeg');
    assert.ok(Buffer.isBuffer(result.body));
    await request({ text: 'casa', language: 'es' });
    assert.equal(calls, 1);
    globalThis.fetch = async () => new Response('private upstream detail', { status: 401 });
    const rejected = await request({ text: 'a different word', language: 'en' });
    assert.equal(rejected.statusCode, 502);
    assert.ok(!rejected.body.includes('private upstream detail'));
    assert.ok(!rejected.body.includes('test-secret'));
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.ELEVENLABS_API_KEY; else process.env.ELEVENLABS_API_KEY = oldKey;
    if (oldVoice === undefined) delete process.env.ELEVENLABS_VOICE_ID; else process.env.ELEVENLABS_VOICE_ID = oldVoice;
  }
});
