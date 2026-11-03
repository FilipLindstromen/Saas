const CACHE_KEY = 'linguaflash:pexelsPhotos:v1';
const CACHE_AGE = 24 * 60 * 60 * 1000;

function safeUrl(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.includes(url.hostname) ? url.href : null;
  } catch { return null; }
}

export function selectPhoto(photos = []) {
  for (const photo of photos) {
    const src = safeUrl(photo.src?.large || photo.src?.landscape, ['images.pexels.com']);
    const url = safeUrl(photo.url, ['www.pexels.com', 'pexels.com']);
    if (src && url) return { id: photo.id, src, url, photographer: photo.photographer || 'Pexels photographer' };
  }
  return null;
}

export function photoSearch(pair, language) {
  // Supply the source language for server-side English translation. Search
  // translations stay on the server, separate from the practice text.
  return { query: pair.en.split(/[,;\/]/)[0].trim().slice(0, 200), locale: language === 'es' ? 'es-ES' : 'en-US' };
}

export function readPhotoCache(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage.getItem(CACHE_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

export function writePhotoCache(cache, storage = globalThis.localStorage) {
  try {
    const recent = Object.entries(cache).filter(([, entry]) => entry && (entry.photo || Date.now() - entry.time < CACHE_AGE));
    storage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(recent)));
  } catch { /* Practice still works if browser storage is full. */ }
}

export async function findPairPhoto(pair, language, { signal, cache = {} } = {}) {
  const pairKey = JSON.stringify(['pair', language, pair.sv.trim(), pair.en.trim()]);
  const saved = cache[pairKey]?.photo;
  if (saved) {
    const photo = selectPhoto([{ ...saved, src: { large: saved.src } }]);
    if (photo) return photo;
  }
  const remember = photo => {
    if (photo) cache[pairKey] = { time: Date.now(), selection: true, photo };
    return photo;
  };
  const search = photoSearch(pair, language);
  const key = JSON.stringify([search.locale, search.query]);
  const cached = cache[key];
  // Adopt earlier versions' saved search selections even after their old TTL.
  if (cached?.photo) {
    const photo = selectPhoto([{ ...cached.photo, src: { large: cached.photo.src } }]);
    if (photo) return remember(photo);
  }
  if (cached && Date.now() - cached.time < CACHE_AGE) {
    // Revalidate persisted URLs rather than trusting browser storage.
    if (!cached.photo) return null;
    const photo = selectPhoto([{ ...cached.photo, src: { large: cached.photo.src } }]);
    if (photo) return remember(photo);
  }
  const params = new URLSearchParams(search);
  const response = await fetch(`/api/pexels?${params}`, { signal });
  if (!response.ok) {
    if (response.status === 429) throw new Error('Pexels search limit reached. You can continue with the images already found.');
    if (response.status === 503) throw new Error('Image search is not configured yet. You can continue without images.');
    throw new Error('Image search is unavailable right now. You can continue without images.');
  }
  const result = (await response.json()).photo;
  const photo = result ? selectPhoto([{ ...result, src: { large: result.src } }]) : null;
  cache[key] = { time: Date.now(), photo };
  return remember(photo);
}

export function preloadPhoto(src, signal) {
  return new Promise(resolve => {
    if (signal.aborted) { resolve(false); return; }
    const image = new Image();
    const finish = loaded => {
      clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener('abort', cancel);
      if (!loaded) image.src = '';
      resolve(loaded);
    };
    const cancel = () => finish(false);
    const timeout = setTimeout(cancel, 6000);
    image.onload = () => finish(true);
    image.onerror = cancel;
    signal.addEventListener('abort', cancel, { once: true });
    image.src = src;
  });
}
