/* Glosor.eu import (same format as LinguaFlash): validate the link and read word pairs from the page. */
(function (root) {
  function validateGlosorUrl(value) {
    let url;
    try { url = new URL(String(value).trim()); } catch { throw new Error('Klistra in en hel länk till en övning på Glosor.eu.'); }
    if (url.protocol !== 'https:' || !['glosor.eu', 'www.glosor.eu'].includes(url.hostname) ||
        url.username || url.password || url.port || !/^\/ovning\/[\w%.-]+\.\d+\.html$/.test(url.pathname)) {
      throw new Error('Använd en länk som börjar med https://glosor.eu/ovning/');
    }
    return `https://glosor.eu${url.pathname}`;
  }

  function parseGlosorDocument(doc) {
    const rows = [...doc.querySelectorAll('#listOfQuestions li.list-group-item')];
    const pairs = [];
    for (const row of rows) {
      const values = [...row.querySelectorAll('.exl-c2')].map((c) => c.textContent.replace(/\s+/g, ' ').trim());
      if (values.length !== 2) throw new Error('Övningen har ett format som inte stöds.');
      if (values.every(Boolean)) pairs.push(values);
    }
    if (!pairs.length) throw new Error('Inga ordpar hittades. Övningen kan vara privat eller kräva inloggning.');
    if (pairs.length > 2000) throw new Error('Övningen är för stor (max 2 000 ordpar).');
    return { title: doc.querySelector('h1')?.textContent.trim() || 'Glosor.eu-övning', pairs };
  }

  /** Fetch an exercise through this app's /api/glosor proxy. */
  async function fetchGlosor(link) {
    const source = validateGlosorUrl(link);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(`api/glosor?url=${encodeURIComponent(source)}`, { signal: controller.signal });
      if (!(response.headers.get('content-type') || '').includes('application/json')) {
        throw new Error('Import kräver Spell Master-servern. Använd appen på Vercel.');
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Kunde inte hämta övningen.');
      const doc = new DOMParser().parseFromString(data.html, 'text/html');
      return { ...parseGlosorDocument(doc), url: source };
    } catch (error) {
      if (controller.signal.aborted) throw new Error('Det tog för lång tid. Försök igen.');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  const api = { validateGlosorUrl, parseGlosorDocument, fetchGlosor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellGlosor = api;
})(typeof window !== 'undefined' ? window : globalThis);
