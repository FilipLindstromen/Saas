// Plugga text: fetch a public web page so its text can become a study text.
// Browsers can't fetch other sites (CORS), so this proxy gets the HTML and the
// browser picks out the readable text (importers.js).
//
// Guards, since this fetches an address the visitor types:
//  - only pages on this site (or localhost) may call it, like api/study
//  - http/https on the normal ports, no user:password@ in the link
//  - the host must resolve to public addresses only (no localhost, LAN or cloud metadata);
//    redirects are followed by hand and every hop is checked again
//  - HTML or plain text only, at most 3 MB, 12 s
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { fromOwnSite } from './study.mjs';

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 12000;
/** An error whose message can be shown to the visitor as is. */
const fail = (message) => Object.assign(new Error(message), { user: true });

/** True for addresses a public web page can't live on. */
export function isPrivateAddress(ip) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) ||            // link-local, cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19));
  }
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || /^ff/.test(v6) || v6.startsWith('64:ff9b:') || v6.startsWith('2001:db8');
}

/** Parse and check a link typed by the visitor. Throws an Error with a Swedish message. */
export function checkUrl(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw fail('Klistra in en hel länk, t.ex. https://sv.wikipedia.org/wiki/Vikingatiden'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw fail('Länken måste börja med http:// eller https://');
  if (url.username || url.password) throw fail('Länkar med användarnamn eller lösenord går inte att hämta.');
  if (url.port && !['80', '443'].includes(url.port)) throw fail('Den länken går inte att hämta.');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || (isIP(host) && isPrivateAddress(host))) {
    throw fail('Det går bara att hämta offentliga webbsidor.');
  }
  url.hash = '';
  return url;
}

async function assertPublicHost(url, resolve) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await resolve(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw fail('Det går bara att hämta offentliga webbsidor.');
}

/** Fetch a page, following redirects by hand so every hop is checked. */
export async function fetchPage(link, { fetchImpl = fetch, resolve = lookup } = {}) {
  let url = checkUrl(link);
  for (let hop = 0; ; hop++) {
    await assertPublicHost(url, resolve);
    const response = await fetchImpl(url.href, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9', 'User-Agent': 'Mozilla/5.0 (compatible; SkrollSkola text import)' },
    });
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      if (hop >= MAX_REDIRECTS) throw fail('Sidan skickar vidare för många gånger.');
      url = checkUrl(new URL(response.headers.get('location'), url).href);
      continue;
    }
    if (!response.ok) throw fail(response.status === 404 ? 'Sidan finns inte (404).' : `Sidan svarade med fel ${response.status}. Den kanske kräver inloggning.`);
    const type = (response.headers.get('content-type') || '').toLowerCase();
    if (type.includes('application/pdf')) throw fail('Länken går till en PDF. Ladda ner den och välj den med "Välj fil".');
    if (type && !/text\/html|application\/xhtml|text\/plain/.test(type)) throw fail('Länken går inte till en webbsida med text.');
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) { await reader.cancel(); throw fail('Sidan är för stor att hämta.'); }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks);
    const charset = (type.match(/charset=([\w-]+)/) || [])[1] || (bytes.subarray(0, 2048).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html;
    try { html = new TextDecoder(charset).decode(bytes); } catch { html = new TextDecoder('utf-8').decode(bytes); }
    return { html, url: url.href, plain: type.includes('text/plain') };
  }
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
  if (!fromOwnSite(req.headers || {})) return send(403, { error: 'Den här tjänsten kan bara användas från SkrollSkola.' });
  try {
    const link = new URL(req.url, 'http://localhost').searchParams.get('url');
    return send(200, await fetchPage(link));
  } catch (error) {
    const timeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    const notFound = error?.code === 'ENOTFOUND' || error?.code === 'EAI_AGAIN';
    const message = timeout ? 'Sidan svarade inte i tid. Försök igen.'
      : error?.user ? error.message
      : notFound ? 'Hittar inte webbplatsen. Kontrollera länken.'
      : 'Kunde inte hämta sidan. Kontrollera länken.';
    return send(timeout ? 504 : error?.user || notFound ? 400 : 502, { error: message });
  }
}
