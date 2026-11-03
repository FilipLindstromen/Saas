const translations = new Map();
const MAX_AGE = 24 * 60 * 60 * 1000;

// Translation is for stock-photo lookup only. Never return it to the client
// or change the user's vocabulary pairs.
export async function englishImageQuery(query, locale) {
  if (locale === 'en-US') return query;
  const cached = translations.get(query);
  if (cached && Date.now() - cached.time < MAX_AGE) return cached.text;

  const params = new URLSearchParams({ q: query, langpair: 'es|en', mt: '1' });
  const response = await fetch(`https://api.mymemory.translated.net/get?${params}`, {
    signal: AbortSignal.timeout(6000), redirect: 'error',
  });
  if (!response.ok) throw new Error('Image query translation unavailable.');
  const data = await response.json();
  if (Number(data.responseStatus) !== 200 || data.quotaFinished || typeof data.responseData?.translatedText !== 'string') {
    throw new Error('Image query translation unavailable.');
  }
  const text = data.responseData.translatedText
    .replace(/&(?:amp|quot|apos|lt|gt|#39|#34);/g, entity => ({ '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&#39;': "'", '&#34;': '"' }[entity]))
    .replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!text) throw new Error('Image query translation unavailable.');
  translations.set(query, { time: Date.now(), text });
  if (translations.size > 500) translations.delete(translations.keys().next().value);
  return text;
}
