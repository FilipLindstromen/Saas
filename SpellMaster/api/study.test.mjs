// Cost guards on /api/study: same-site check, daily spend cap from OpenAI's reported usage.
import assert from 'node:assert';
import handler, { fromOwnSite, costMicros, resetSpend } from './study.mjs';

// Same-site check
const site = { host: 'spellmaster-three.vercel.app' };
assert.ok(fromOwnSite({ ...site, origin: 'https://spellmaster-three.vercel.app' }));
assert.ok(fromOwnSite({ ...site, referer: 'https://spellmaster-three.vercel.app/' }));
assert.ok(fromOwnSite({ host: 'localhost:4181', origin: 'http://127.0.0.1:4181' }));
assert.ok(!fromOwnSite({ ...site, origin: 'https://evil.example' }));
assert.ok(!fromOwnSite({ ...site })); // curl without Origin/Referer
assert.ok(!fromOwnSite({ ...site, origin: 'http://localhost:3000' })); // localhost only counts locally
assert.ok(!fromOwnSite({ ...site, origin: 'not a url' }));
process.env.STUDY_ALLOWED_HOSTS = 'spellmaster.example.se';
assert.ok(fromOwnSite({ ...site, origin: 'https://spellmaster.example.se' }));
delete process.env.STUDY_ALLOWED_HOSTS;

// Cost: 1M input + 1M output tokens of gpt-4.1-mini = $0.40 + $1.60
assert.strictEqual(costMicros('gpt-4.1-mini', { prompt_tokens: 1e6, completion_tokens: 1e6 }), 2e6);
assert.strictEqual(costMicros('some-new-model', { prompt_tokens: 1000, completion_tokens: 0 }), 5000); // unknown = priced high
assert.strictEqual(costMicros('gpt-4.1-mini', undefined), 0);

// Handler with OpenAI mocked
const realFetch = globalThis.fetch;
let calls = 0;
globalThis.fetch = async (url) => {
  assert.match(String(url), /api\.openai\.com/);
  calls++;
  // Each call costs $0.40 + $1.60 = $2.
  return new Response(JSON.stringify({
    usage: { prompt_tokens: 1e6, completion_tokens: 1e6 },
    choices: [{ message: { content: JSON.stringify({ text: 'Hello there.', language: 'en', title: 'Hi' }) } }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
process.env.OPENAI_API_KEY = 'test-key';
process.env.OPENAI_STUDY_MODEL = 'gpt-4.1-mini';
process.env.STUDY_DAILY_BUDGET_USD = '3';
delete process.env.KV_REST_API_URL;
delete process.env.UPSTASH_REDIS_REST_URL;
resetSpend();

const image = 'data:image/jpeg;base64,' + Buffer.from('x').toString('base64');
async function call(headers, ip) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = body; } };
  await handler({ method: 'POST', body: { action: 'transcribe', image }, headers: { 'x-forwarded-for': ip, ...headers } }, res);
  return { status: res.statusCode, body: JSON.parse(res.body) };
}
const own = { host: 'spellmaster-three.vercel.app', origin: 'https://spellmaster-three.vercel.app' };

let r = await call({ host: own.host }, '1.1.1.1');
assert.strictEqual(r.status, 403);
assert.strictEqual(calls, 0, 'a refused request never reaches OpenAI');

r = await call(own, '1.1.1.2');
assert.strictEqual(r.status, 200);
assert.strictEqual(r.body.text, 'Hello there.');
r = await call(own, '1.1.1.3'); // $2 spent so far, under $3: allowed, now $4
assert.strictEqual(r.status, 200);
r = await call(own, '1.1.1.4'); // over the cap: refused before calling OpenAI
assert.strictEqual(r.status, 503);
assert.match(r.body.error, /kvot/);
assert.strictEqual(calls, 2);

// A budget of 0 turns AI features off.
resetSpend();
process.env.STUDY_DAILY_BUDGET_USD = '0';
r = await call(own, '1.1.1.5');
assert.strictEqual(r.status, 503);
assert.strictEqual(calls, 2);

globalThis.fetch = realFetch;
console.log('Study API guard tests passed');
