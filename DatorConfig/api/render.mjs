// Genererar en realistisk produktbild av det valda bygget med OpenAI (gpt-image-2, ändra med OPENAI_IMAGE_MODEL).
// POST { sel: { catId: itemId }, rgb: 'rainbow'|'blue'|... }  →  { image: 'data:image/png;base64,…', prompt }
// Prompten byggs här på servern från data.js – klienten kan bara skicka komponent-id:n.
// Kräver OPENAI_API_KEY.
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { items } = require('../data.js');

const RGB_NAMES = {
  rainbow: 'a smooth rainbow ARGB gradient (red, orange, green, cyan, blue, magenta)',
  blue: 'cool blue', purple: 'deep purple', red: 'bright red', green: 'vivid green', white: 'clean white',
};

// Enkel skydd mot att nyckeln bränns: max 8 bilder per IP och timme (per serverinstans).
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600e3);
  if (list.length >= 8) return true;
  list.push(now); hits.set(ip, list);
  return false;
}

export function buildPrompt(sel, rgbMode) {
  const get = (cat) => items[cat] && items[cat].find((i) => i.id === sel[cat]);
  const form = get('form'), pc = get('case'), mobo = get('mobo'), cpu = get('cpu'), cooler = get('cooler'), ram = get('ram');
  const gpu = get('gpu'), storage = get('storage'), psu = get('psu'), fans = get('fans'), rgb = get('rgb');
  if (!form || !pc) return null;
  const color = RGB_NAMES[rgbMode] || RGB_NAMES.rainbow;
  const hasRgb = (rgb && rgb.price) || (fans && fans.argb) || (ram && ram.rgb) || (cooler && cooler.rgb);
  const [h, w, d] = pc.dims || [];
  const lines = [
    'Photorealistic studio product photograph of a fully assembled custom gaming desktop PC.',
    `Case: ${pc.name}, a ${{ ATX: 'mid-tower ATX', mATX: 'compact micro-ATX', ITX: 'small-form-factor Mini-ITX' }[form.ff]} case, about ${h} mm tall, ${w} mm wide and ${d} mm deep, with a tempered glass side panel. Keep the real proportions of this case.`,
    'Camera: three-quarter view from the front-left, slightly above, showing the glass side panel and the whole interior. Case standing upright on a dark desk, soft studio lighting, dark background, shallow depth of field, sharp focus on the hardware.',
    mobo ? `Motherboard: ${mobo.name} (${mobo.ff}), mounted vertically.` : '',
    cooler ? (cooler.kind === 'aio'
      ? `CPU cooling: ${cooler.name}, an all-in-one liquid cooler with the pump block on the CPU and a ${cooler.rad} mm radiator mounted at the top of the case, tubes running to the pump${cooler.rgb ? ', with an RGB-lit pump head and ARGB radiator fans' : ''}.`
      : cooler.boxed ? `CPU cooling: the stock box cooler that ships with the ${cpu ? cpu.name : 'CPU'} (a small low round cooler).` : `CPU cooling: ${cooler.name}, a tower air cooler about ${cooler.height} mm tall on the CPU${cooler.rgb ? ' with an ARGB fan' : ''}.`) : '',
    cpu ? `Processor: ${cpu.name} (hidden under the cooler).` : '',
    ram ? `Memory: ${ram.sticks} sticks of ${ram.name}${ram.rgb ? ' with RGB light bars' : ' with plain heatspreaders'}.` : '',
    gpu && !gpu.integrated ? `Graphics card: ${gpu.name}, about ${gpu.length} mm long with ${gpu.length >= 285 ? 'three' : 'two'} fans, installed horizontally in the top PCIe slot.` : 'No graphics card installed – the PCIe slots are empty.',
    storage ? (storage.kind === 'SATA' ? `Storage: ${storage.name}, a 2.5" SATA SSD.` : `Storage: ${storage.name}, an M.2 NVMe SSD on the motherboard.`) : '',
    psu ? `Power supply: ${psu.name}${psu.sfx ? ', a compact SFX unit,' : ''} mounted${form.ff === 'ATX' ? ' at the bottom under a PSU shroud' : ' in its compartment'}, with tidy sleeved cables.` : '',
    fans && fans.count ? `Case fans: ${Math.min(fans.count, 3)} × ${fans.size} mm ${fans.name.replace(/\s*\(.*\)/, '')} in the front${fans.argb ? ', with glowing ARGB rings' : ' (no lighting)'}.` : '',
    rgb && rgb.price ? `Extra lighting: ${rgb.name}, an LED strip inside the case.` : '',
    hasRgb ? `All RGB lighting is set to ${color}, casting coloured light on the interior.` : 'No RGB lighting – a clean, stealthy look lit only by studio light.',
    'Clean cable management, realistic materials, no text overlays, no watermark.',
  ];
  return lines.filter(Boolean).join('\n');
}

export default async function handler(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(405, { error: 'Endast POST stöds.' }); }

  let body = req.body;
  if (!body || typeof body !== 'object') {
    let raw = '';
    for await (const chunk of req) { raw += chunk; if (raw.length > 10000) return send(413, { error: 'För stor förfrågan.' }); }
    try { body = JSON.parse(raw || '{}'); } catch { return send(400, { error: 'Ogiltig JSON.' }); }
  }
  const sel = body && typeof body.sel === 'object' ? body.sel : {};
  const prompt = buildPrompt(sel, String(body.rgb || 'rainbow'));
  if (!prompt) return send(400, { error: 'Välj minst formfaktor och chassi först.' });

  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return send(503, { error: 'Bildgenerering är inte inställd (OPENAI_API_KEY saknas på servern).' });
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'local';
  if (rateLimited(ip)) return send(429, { error: 'Max 8 bilder per timme – försök igen senare.' });

  try {
    const r = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2', prompt, size: '1024x1536', quality: 'medium', n: 1 }),
      signal: AbortSignal.timeout(150000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = data?.error?.message || '';
      console.error(`[render] OpenAI ${r.status}: ${msg.slice(0, 300)}`);
      if (/verif/i.test(msg)) return send(403, { error: 'OpenAI-kontot måste verifieras för bildgenerering (platform.openai.com → Organization → Verify).' });
      if (/billing|quota|insufficient/i.test(msg)) return send(402, { error: 'OpenAI-kontot saknar krediter för bildgenerering.' });
      if (r.status === 401) return send(503, { error: 'OpenAI-nyckeln på servern är ogiltig.' });
      if (r.status === 429) return send(429, { error: 'OpenAI:s gräns är nådd – försök igen om en stund.' });
      if (/safety|moderation/i.test(msg)) return send(422, { error: 'Bilden stoppades av OpenAI:s säkerhetsfilter.' });
      return send(502, { error: 'Bildgenereringen misslyckades.' });
    }
    const b64 = data?.data?.[0]?.b64_json;
    if (!b64) return send(502, { error: 'Fick ingen bild tillbaka.' });
    return send(200, { image: `data:image/png;base64,${b64}`, prompt });
  } catch (e) {
    console.error(`[render] ${e?.name}: ${e?.message}`);
    return send(504, { error: e?.name === 'TimeoutError' ? 'Det tog för lång tid – försök igen.' : 'Bildgenereringen misslyckades.' });
  }
}
