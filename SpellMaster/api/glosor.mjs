// Serverless proxy that fetches a public Glosor.eu exercise page (browsers can't, because of CORS).
// Only glosor.eu/ovning/ links are allowed. The page is parsed in the browser.
const MAX_BYTES = 2 * 1024 * 1024;

function validateGlosorUrl(value) {
  const url = new URL(String(value).trim());
  if (url.protocol !== 'https:' || !['glosor.eu', 'www.glosor.eu'].includes(url.hostname) ||
      url.username || url.password || url.port || !/^\/ovning\/[\w%.-]+\.\d+\.html$/.test(url.pathname)) {
    throw new Error('Använd en länk som börjar med https://glosor.eu/ovning/');
  }
  return `https://glosor.eu${url.pathname}`;
}

export default async function handler(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(405, { error: 'Endast GET stöds.' });
  }
  let url;
  try {
    url = validateGlosorUrl(new URL(req.url, 'http://localhost').searchParams.get('url') || '');
  } catch (error) {
    return send(400, { error: error instanceof TypeError ? 'Klistra in en hel länk till en övning på Glosor.eu.' : error.message });
  }
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000), headers: { Accept: 'text/html' } });
    if (!response.ok) return send(502, { error: 'Glosor.eu kunde inte öppna övningen. Kontrollera att den är offentlig.' });
    if (!response.headers.get('content-type')?.includes('text/html')) return send(502, { error: 'Glosor.eu svarade inte med en övningssida.' });
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return send(502, { error: 'Övningssidan är för stor.' });
      }
      chunks.push(value);
    }
    return send(200, { html: Buffer.concat(chunks).toString('utf8'), url });
  } catch {
    return send(502, { error: 'Kunde inte nå Glosor.eu. Försök igen om en stund.' });
  }
}
