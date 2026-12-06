/*
 * Text study (Plugga text) through OpenAI:
 *   POST { action: 'transcribe', image: 'data:image/jpeg;base64,…' } → { text, language, title }
 *   POST { action: 'study', text, language, avoid?, part? }          → { facts, statements, questions, sequences }
 * A long text is sent one part at a time (texts.js studyParts); "avoid" lists what the
 * student already has from that part, so a new batch brings new questions.
 * One photo per request keeps each body well under Vercel's 4.5 MB limit.
 *
 * Cost guards, since the endpoint spends the server's OpenAI key:
 *  - Only pages on the same site (or localhost in development) may call it (Origin/Referer check).
 *  - A daily spend cap (STUDY_DAILY_BUDGET_USD, default 3), counted from the token usage
 *    OpenAI reports for each call. The count is shared across server instances when a
 *    Redis REST store is configured (Vercel's Upstash integration sets KV_REST_API_URL and
 *    KV_REST_API_TOKEN); without one it is kept per instance, which still caps each instance.
 */
const MODEL = () => process.env.OPENAI_STUDY_MODEL?.trim() || 'gpt-4.1-mini';
const MAX_BODY = 4 * 1024 * 1024;
const MAX_TEXT = 60000;
const LANGS = ['sv', 'en', 'es'];
const LANG_NAMES = { sv: 'Swedish', en: 'English', es: 'Spanish' };
const requests = new Map();

// USD per million tokens [input, output]. Unknown models are priced high so the cap stays safe.
const PRICES = {
  'gpt-4.1-nano': [0.1, 0.4], 'gpt-4.1-mini': [0.4, 1.6], 'gpt-4.1': [2, 8],
  'gpt-4o-mini': [0.15, 0.6], 'gpt-4o': [2.5, 10],
};
const FALLBACK_PRICE = [5, 20];

/** Cost of one call in micro-dollars (tokens × USD per million tokens). */
export function costMicros(model, usage) {
  const [input, output] = PRICES[model] || FALLBACK_PRICE;
  const tin = Number(usage?.prompt_tokens) || 0;
  const tout = Number(usage?.completion_tokens) || 0;
  return Math.ceil(tin * input + tout * output);
}

const budgetMicros = () => {
  const usd = Number(process.env.STUDY_DAILY_BUDGET_USD);
  return Math.round((Number.isFinite(usd) && usd >= 0 ? usd : 3) * 1e6);
};

// Spend counter: Redis over REST when configured, else memory in this instance.
const memory = new Map();
export function resetSpend() { memory.clear(); }
function spendStore() {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  const local = {
    async get(key) { return memory.get(key) || 0; },
    async add(key, n) { memory.set(key, (memory.get(key) || 0) + n); },
  };
  if (!url || !token) return local;
  const redis = async (commands) => {
    const response = await fetch(`${url}/pipeline`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands), signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error('redis ' + response.status);
    return response.json();
  };
  return {
    async get(key) {
      try { return Number((await redis([['GET', key]]))[0]?.result) || 0; } catch { return local.get(key); }
    },
    async add(key, n) {
      try { await redis([['INCRBY', key, n], ['EXPIRE', key, 172800]]); } catch { await local.add(key, n); }
    },
  };
}
const spendKey = () => 'spellmaster:study:spend:' + new Date().toISOString().slice(0, 10);

/** True when the request comes from a page on this site (or localhost while developing). */
export function fromOwnSite(headers = {}) {
  const source = headers.origin || headers.referer;
  if (!source) return false;
  let from;
  try { from = new URL(source).host.toLowerCase(); } catch { return false; }
  const host = String(headers['x-forwarded-host'] || headers.host || '').split(',')[0].trim().toLowerCase();
  if (from === host) return true;
  const extra = (process.env.STUDY_ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (extra.includes(from)) return true;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
  return local.test(from) && local.test(host);
}

const TRANSCRIBE_PROMPT = `You transcribe photos of book or school pages for a student.
Return JSON: {"title": string, "language": "sv" | "en" | "es" | "other", "text": string}.
- "text": every word of the running text on the page, exactly as printed. Keep paragraph breaks as blank lines.
  Join words split by a hyphen at a line end, and join lines inside a paragraph with spaces.
  Leave out page numbers, running headers/footers and image credits. Keep headings as their own paragraph.
  Do not translate, summarise or correct anything. If a word is unreadable, write your best guess.
- "title": the page's heading if it has one, else a short title (max 6 words) in the text's language.
- If there is no readable text, return an empty "text".`;

function studyPrompt(language) {
  const name = LANG_NAMES[language] || 'the same language as the text';
  return `You make bite-sized study material for kids and teens from a text they need to learn. Write everything in ${name}.
Return JSON with exactly these keys:
{"facts": [{"title": string, "hook": string, "text": string, "question": string, "answer": string, "wrong": string}],
 "statements": [{"text": string, "true": boolean, "why": string}],
 "questions": [{"question": string, "answer": string, "wrong": [string, string, string]}],
 "sequences": [{"title": string, "steps": [string]}]}
- facts: the most important things in the text, in the order they appear, as short fact blocks.
  6–12 of them (fewer for a short text). "title" max 6 words, "text" one or two sentences, max 35 words.
  "question" checks the fact; "answer" is right (max 8 words), "wrong" is a believable wrong answer of similar length.
  "hook": a scroll-stopping headline for the fact, the way the first line of a viral post opens (max 10 words).
  Pick the most surprising, concrete detail of the fact and lead with it: a bold number, a "wait, what?" contrast,
  a question that itches, or a you-angle ("Du dricker vatten som dinosaurier drack"). At most one emoji, at the start, only if it fits.
  Vary the style between facts; avoid generic openers like "Did you know" / "Visste du" more than once, and never "Fun fact".
  It must be true to the text and must not give away the answer to "question". No fake drama, no lies.
- statements: 10–20 short true/false statements about the text (max 20 words each), about half of them false.
  False ones must sound believable (a changed name, number, cause or order). "why" (max 20 words) gives the correct fact.
- questions: 8–15 multiple-choice questions on the key content. "answer" is correct; the three "wrong" are believable,
  clearly wrong given the text, and similar in length and style to the answer. Max 12 words per option.
- sequences: 0–3 ordering tasks, only where the text has a real order: a process, steps, a timeline or a cause-and-effect chain.
  {"title": an instruction such as "Sätt stegen i rätt ordning", "steps": 3–6 short steps (max 10 words each) in the correct order}.
  Use an empty array if the text has no such order.
Spread facts, statements and questions evenly over the whole text: the beginning, the middle and the end, not just the first paragraphs.
Ask about many different details; never ask the same thing twice in different words.
Base everything only on the text. No questions about page numbers, layout or the author unless the text is about them.`;
}

async function readBody(req) {
  if (req.body) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_BODY) throw Object.assign(new Error('too large'), { status: 413 });
    chunks.push(bytes);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function askOpenAI(key, messages, maxTokens) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL(), messages, response_format: { type: 'json_object' }, temperature: 0.2, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(55000),
    redirect: 'error',
  });
  if (!response.ok) {
    const status = response.status === 429 ? 429 : 502;
    throw Object.assign(new Error(status === 429 ? 'OpenAI är överbelastat just nu. Försök igen om en stund.' : 'OpenAI kunde inte läsa förfrågan. Kontrollera API-nyckeln.'), { status });
  }
  const data = await response.json();
  await spendStore().add(spendKey(), costMicros(MODEL(), data?.usage));
  const content = data?.choices?.[0]?.message?.content;
  try { return JSON.parse(content); } catch { throw Object.assign(new Error('Svaret från OpenAI gick inte att läsa. Försök igen.'), { status: 502 }); }
}

const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Keep only well-formed items; the browser checks again in texts.js. */
export function cleanStudy(raw) {
  const facts = (Array.isArray(raw?.facts) ? raw.facts : []).map((f) => ({
    title: str(f?.title, 80), hook: str(f?.hook, 90), text: str(f?.text, 400), question: str(f?.question, 200), answer: str(f?.answer, 120), wrong: str(f?.wrong, 120),
  })).filter((f) => f.title && f.text && f.question && f.answer && f.wrong && f.answer.toLowerCase() !== f.wrong.toLowerCase()).slice(0, 15);
  const statements = (Array.isArray(raw?.statements) ? raw.statements : []).map((s) => ({
    text: str(s?.text, 200), true: s?.true === true, why: str(s?.why, 200),
  })).filter((s) => s.text && typeof s.true === 'boolean').slice(0, 25);
  const questions = (Array.isArray(raw?.questions) ? raw.questions : []).map((q) => {
    const answer = str(q?.answer, 120);
    const seen = new Set([answer.toLowerCase()]);
    const wrong = (Array.isArray(q?.wrong) ? q.wrong : []).map((w) => str(w, 120)).filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()));
    return { question: str(q?.question, 240), answer, wrong: wrong.slice(0, 3) };
  }).filter((q) => q.question && q.answer && q.wrong.length === 3).slice(0, 20);
  const sequences = (Array.isArray(raw?.sequences) ? raw.sequences : []).map((q) => {
    const seen = new Set();
    const steps = (Array.isArray(q?.steps) ? q.steps : []).map((x) => str(x, 120)).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
    return { title: str(q?.title, 120), steps: steps.slice(0, 6) };
  }).filter((q) => q.title && q.steps.length >= 3).slice(0, 4);
  return { facts, statements, questions, sequences };
}

export default async function studyHandler(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  const error = (status, message) => send(status, { error: message });
  if (req.method !== 'POST') return error(405, 'Use POST.');
  if (!fromOwnSite(req.headers || {})) return error(403, 'Den här tjänsten kan bara användas från SkrollSkola.');
  let body;
  try { body = await readBody(req); } catch (err) { return error(err.status || 400, err.status === 413 ? 'Bilden är för stor.' : 'Ogiltig förfrågan.'); }

  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return error(503, 'Textläsning är inte inställd på servern (OPENAI_API_KEY saknas).');

  const ip = String(req.headers?.['x-forwarded-for'] || 'local').split(',')[0];
  const now = Date.now();
  const usage = requests.get(ip);
  const bucket = usage && now - usage.start < 3600000 ? usage : { start: now, count: 0 };
  if (++bucket.count > 80) return error(429, 'Du har läst in många sidor den senaste timmen. Vänta en stund.');
  requests.set(ip, bucket);
  if (requests.size > 1000) requests.delete(requests.keys().next().value);

  if (await spendStore().get(spendKey()) >= budgetMicros()) {
    return error(503, 'Dagens kvot för textläsning är slut. Försök igen i morgon – att klistra in text och snabbläsa fungerar ändå.');
  }

  try {
    if (body?.action === 'transcribe') {
      const image = body.image;
      if (typeof image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > MAX_BODY) {
        return error(400, 'Skicka en bild (JPEG, PNG eller WebP).');
      }
      const out = await askOpenAI(key, [
        { role: 'system', content: TRANSCRIBE_PROMPT },
        { role: 'user', content: [{ type: 'text', text: 'Transcribe this page.' }, { type: 'image_url', image_url: { url: image, detail: 'high' } }] },
      ], 4000);
      const language = LANGS.includes(out?.language) ? out.language : null;
      const text = typeof out?.text === 'string' ? out.text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '';
      return send(200, { text, language, title: str(out?.title, 80) });
    }
    if (body?.action === 'study') {
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (text.length < 80) return error(400, 'Texten är för kort för att göra frågor av.');
      const language = LANGS.includes(body.language) ? body.language : null;
      const avoid = (Array.isArray(body.avoid) ? body.avoid : []).map((a) => str(a, 160)).filter(Boolean).slice(0, 80);
      const part = str(body.part, 40);
      const messages = [{ role: 'system', content: studyPrompt(language) }];
      if (avoid.length) {
        const list = avoid.map((a) => '- ' + a).join('\n');
        messages.push({ role: 'system', content: `The student has already practised these. Make new items about other details and angles of the text; do not repeat or rephrase any of them:\n${list}` });
      }
      messages.push({ role: 'user', content: (part ? `(${part} of a longer text)\n\n` : '') + text.slice(0, MAX_TEXT) });
      const out = await askOpenAI(key, messages, 7000);
      const study = cleanStudy(out);
      if (!study.facts.length && !study.questions.length && !study.statements.length && !study.sequences.length) return error(502, 'Kunde inte skapa frågor av texten. Försök igen.');
      return send(200, study);
    }
    return error(400, 'Okänd åtgärd.');
  } catch (err) {
    return error(err.status || 502, err.status ? err.message : 'Tidsgränsen nåddes. Försök igen.');
  }
}
