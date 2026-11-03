const clips = new Map();
const requests = new Map();

export default async function speechHandler(req, res) {
  const error = (status, message) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: message }));
  };
  if (req.method !== 'POST') return error(405, 'Use POST to generate speech.');
  let body;
  try {
    if (req.body) body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    else {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 4096) return error(413, 'Speech request is too large.');
        chunks.push(bytes);
      }
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }
  } catch { return error(400, 'Invalid speech request.'); }
  const { text, language } = body || {};
  if (typeof text !== 'string' || !text.trim() || text.length > 300 || !['en', 'es'].includes(language)) return error(400, 'Use English or Spanish text of 1–300 characters.');
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return error(503, 'ElevenLabs is not configured. Choose Browser voice or add the server API key.');
  const voice = process.env[`ELEVENLABS_VOICE_ID_${language.toUpperCase()}`]?.trim() || process.env.ELEVENLABS_VOICE_ID?.trim() || 'JBFqnCBsd6RMkjVDRZzb';
  if (!/^[a-zA-Z0-9_-]+$/.test(voice)) return error(503, 'The ElevenLabs voice configuration is invalid.');
  const cacheKey = JSON.stringify([voice, language, text.trim()]);
  let audio = clips.get(cacheKey);
  if (!audio) {
    const ip = String(req.headers?.['x-forwarded-for'] || 'local').split(',')[0];
    const now = Date.now();
    const usage = requests.get(ip);
    const bucket = usage && now - usage.start < 60000 ? usage : { start: now, count: 0 };
    if (++bucket.count > 120) return error(429, 'Speech request limit reached. Try Browser voice.');
    requests.set(ip, bucket);
    if (requests.size > 1000) requests.delete(requests.keys().next().value);
    try {
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
        method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({ text: text.trim(), model_id: 'eleven_flash_v2_5', language_code: language }),
        signal: AbortSignal.timeout(20000), redirect: 'error',
      });
      if (!response.ok) return error(response.status === 429 ? 429 : 502, 'ElevenLabs could not generate speech. Check the API key, voice access, and credits, or use Browser voice.');
      if (!response.headers.get('content-type')?.startsWith('audio/')) return error(502, 'ElevenLabs did not return audio.');
      audio = Buffer.from(await response.arrayBuffer());
      if (!audio.length || audio.length > 1024 * 1024) return error(502, 'The generated speech clip is unavailable.');
      clips.set(cacheKey, audio);
      if (clips.size > 200) clips.delete(clips.keys().next().value);
    } catch { return error(502, 'Speech generation timed out. Try again or choose Browser voice.'); }
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.end(audio);
}
