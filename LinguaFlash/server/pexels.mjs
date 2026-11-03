import { selectPhoto } from '../src/lib/pexels.js';
import { englishImageQuery } from './image-query.mjs';

export default async function pexelsHandler(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', status === 200 ? 'public, max-age=3600, s-maxage=86400' : 'no-store');
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(405, { error: 'Only GET requests are supported.' });
  }
  const params = new URL(req.url, 'http://localhost').searchParams;
  const query = (params.get('query') || '').trim();
  const locale = params.get('locale') || 'en-US';
  if (!query || query.length > 200 || !['en-US', 'es-ES'].includes(locale)) {
    return send(400, { error: 'Enter a search phrase of 1–200 characters and a supported language.' });
  }
  const key = process.env.PEXELS_API_KEY?.trim();
  if (!key) return send(503, { error: 'Image search is not configured yet. You can continue without images.' });
  try {
    const englishQuery = await englishImageQuery(query, locale);
    const search = new URLSearchParams({ query: englishQuery, locale: 'en-US', per_page: '3', orientation: 'landscape' });
    const response = await fetch(`https://api.pexels.com/v1/search?${search}`, {
      headers: { Authorization: key }, signal: AbortSignal.timeout(10000), redirect: 'error',
    });
    if (response.status === 429) return send(429, { error: 'Pexels search limit reached. You can continue with the images already found.' });
    if (!response.ok) return send(502, { error: 'Image search is unavailable right now. You can continue without images.' });
    const photo = selectPhoto((await response.json()).photos);
    return send(200, { photo });
  } catch {
    return send(502, { error: 'Image search is unavailable right now. You can continue without images.' });
  }
}
