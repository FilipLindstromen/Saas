import test from 'node:test';
import assert from 'node:assert/strict';
import { speakWord } from './speech.js';

test('browser speech uses the selected language, waits for completion, and cancels on pause', async () => {
  const oldEngine = globalThis.speechSynthesis;
  const oldUtterance = globalThis.SpeechSynthesisUtterance;
  let current;
  let cancellations = 0;
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.speechSynthesis = { getVoices: () => [{ lang: 'es-ES', name: 'Spanish' }], speak: utterance => { current = utterance; }, cancel: () => { cancellations++; } };
  try {
    let ended = false;
    const controller = new AbortController();
    const speech = speakWord('casa', 'es', 'browser', controller.signal).then(() => { ended = true; });
    assert.equal(current.text, 'casa');
    assert.equal(current.lang, 'es-ES');
    assert.equal(ended, false);
    current.onend();
    await speech;
    assert.equal(ended, true);
    const next = speakWord('house', 'en', 'browser', controller.signal);
    controller.abort();
    await assert.rejects(next, { name: 'AbortError' });
    assert.equal(cancellations, 1);
  } finally { globalThis.speechSynthesis = oldEngine; globalThis.SpeechSynthesisUtterance = oldUtterance; }
});

test('ElevenLabs audio is cached for repetitions and stopped on pause', async () => {
  const oldFetch = globalThis.fetch;
  const oldAudio = globalThis.Audio;
  let current;
  let calls = 0;
  let paused = 0;
  globalThis.Audio = class { constructor() { current = this; } play() { return Promise.resolve(); } pause() { paused++; } };
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(url, '/api/speech');
    assert.deepEqual(JSON.parse(options.body), { text: 'hello', language: 'en' });
    assert.equal(options.headers['xi-api-key'], undefined);
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } });
  };
  try {
    const controller = new AbortController();
    const first = speakWord('hello', 'en', 'elevenlabs', controller.signal);
    await new Promise(resolve => setImmediate(resolve));
    current.onended();
    await first;
    const second = speakWord('hello', 'en', 'elevenlabs', controller.signal);
    controller.abort();
    await assert.rejects(second, { name: 'AbortError' });
    assert.equal(calls, 1);
    assert.equal(paused, 2);
  } finally { globalThis.fetch = oldFetch; globalThis.Audio = oldAudio; }
});
