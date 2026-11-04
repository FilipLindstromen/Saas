// Serverless Pexels search: returns one landscape photo for a word. Needs PEXELS_API_KEY.
// Spanish words are translated to English first (only for the search, never shown).
import { englishImageQuery } from './image-query.mjs';

function safeUrl(value, hosts) {
  try { const u = new URL(value); return u.protocol === 'https:' && hosts.includes(u.hostname) ? u.href : null; } catch { return null; }
}
function selectPhoto(photos = []) {
  for (const p of photos) {
    const src = safeUrl(p.src?.large || p.src?.landscape, ['images.pexels.com']);
    const url = safeUrl(p.url, ['www.pexels.com', 'pexels.com']);
    if (src && url) return { id: p.id, src, url, photographer: p.photographer || 'Pexels photographer' };
  }
  return null;
}

export default async function handler(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', status === 200 ? 'public, max-age=3600, s-maxage=86400' : 'no-store');
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(405, { error: 'Endast GET stöds.' });
  }
  const params = new URL(req.url, 'http://localhost').searchParams;
  const query = (params.get('query') || '').trim();
  const locale = params.get('locale') || 'en-US';
  if (!query || query.length > 200 || !['en-US', 'es-ES'].includes(locale)) return send(400, { error: 'Ogiltig sökning.' });
  const key = process.env.PEXELS_API_KEY?.trim();
  if (!key) return send(503, { error: 'Bildsökning är inte inställd.' });
  try {
    const search = new URLSearchParams({ query: await englishImageQuery(query, locale), locale: 'en-US', per_page: '3', orientation: 'landscape' });
    const response = await fetch(`https://api.pexels.com/v1/search?${search}`, {
      headers: { Authorization: key }, signal: AbortSignal.timeout(10000), redirect: 'error',
    });
    if (response.status === 429) return send(429, { error: 'Pexels sökgräns nådd.' });
    if (!response.ok) return send(502, { error: 'Bildsökningen fungerar inte just nu.' });
    return send(200, { photo: selectPhoto((await response.json()).photos) });
  } catch {
    return send(502, { error: 'Bildsökningen fungerar inte just nu.' });
  }
}
