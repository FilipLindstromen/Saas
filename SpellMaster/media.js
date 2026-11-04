/* Speech (browser voice or ElevenLabs via /api/speech) and Pexels photos (via /api/pexels). */
(function (root) {
  const aborted = () => new DOMException('Avbrutet', 'AbortError');
  const clips = new Map();

  /** Speak a word and resolve when it has finished. `signal` stops it at once. */
  async function speakWord(text, language, provider, signal) {
    if (signal.aborted) throw aborted();
    if (provider !== 'elevenlabs') {
      if (!root.speechSynthesis || !root.SpeechSynthesisUtterance) throw new Error('Webbläsarens röst saknas.');
      return new Promise((resolve, reject) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = language === 'es' ? 'es-ES' : 'en-US';
        const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(language));
        if (voice) u.voice = voice;
        const finish = (error) => {
          clearTimeout(timeout);
          signal.removeEventListener('abort', cancel);
          u.onend = u.onerror = null;
          if (error) reject(error); else resolve();
        };
        const cancel = () => { finish(aborted()); speechSynthesis.cancel(); };
        const timeout = setTimeout(() => { finish(new Error('Uppläsningen tog för lång tid.')); speechSynthesis.cancel(); }, 45000);
        u.onend = () => finish();
        u.onerror = () => finish(new Error('Webbläsaren kunde inte läsa upp ordet.'));
        signal.addEventListener('abort', cancel, { once: true });
        speechSynthesis.speak(u);
      });
    }
    const key = language + '|' + text;
    let blob = clips.get(key);
    if (!blob) {
      const response = await fetch('api/speech', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, language }), signal,
      });
      if (!response.ok) {
        let message = 'ElevenLabs är inte tillgängligt.';
        try { message = (await response.json()).error || message; } catch { /* not JSON */ }
        throw new Error(message);
      }
      blob = await response.blob();
      clips.set(key, blob);
      if (clips.size > 300) clips.delete(clips.keys().next().value);
    }
    if (signal.aborted) throw aborted();
    const url = URL.createObjectURL(blob);
    try {
      await new Promise((resolve, reject) => {
        const audio = new Audio(url);
        const finish = (error) => {
          signal.removeEventListener('abort', cancel);
          audio.onended = audio.onerror = null;
          audio.pause();
          if (error) reject(error); else resolve();
        };
        const cancel = () => finish(aborted());
        signal.addEventListener('abort', cancel, { once: true });
        audio.onended = () => finish();
        audio.onerror = () => finish(new Error('Ljudet kunde inte spelas upp.'));
        audio.play().catch(() => finish(new Error('Ljudet blockerades av webbläsaren.')));
      });
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- Pexels ----------
  const CACHE_KEY = 'spellmaster.photos.v1';
  const DAY = 24 * 60 * 60 * 1000;
  function safeUrl(value, hosts) {
    try { const u = new URL(value); return u.protocol === 'https:' && hosts.includes(u.hostname) ? u.href : null; } catch { return null; }
  }
  function cleanPhoto(p) {
    if (!p) return null;
    const src = safeUrl(p.src, ['images.pexels.com']);
    const url = safeUrl(p.url, ['www.pexels.com', 'pexels.com']);
    return src && url ? { src, url, photographer: String(p.photographer || 'Pexels') } : null;
  }
  function readCache() {
    try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); return c && typeof c === 'object' ? c : {}; } catch { return {}; }
  }
  function writeCache(cache) {
    try {
      const keep = Object.entries(cache).filter(([, e]) => e && (e.photo || Date.now() - e.time < DAY));
      localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(keep.slice(-800))));
    } catch { /* storage full: practice still works */ }
  }
  /** Find a photo for one pair, searching on the foreign word. */
  async function findPhoto(pair, language, signal, cache) {
    const query = pair.en.split(/[,;/]/)[0].trim().slice(0, 200);
    const locale = language === 'es' ? 'es-ES' : 'en-US';
    const key = locale + '|' + query;
    const hit = cache[key];
    if (hit && (hit.photo || Date.now() - hit.time < DAY)) return cleanPhoto(hit.photo);
    const response = await fetch(`api/pexels?${new URLSearchParams({ query, locale })}`, { signal });
    if (!response.ok) {
      if (response.status === 429) throw new Error('Pexels sökgräns nådd. Du kan fortsätta med bilderna som hittats.');
      if (response.status === 503) throw new Error('Bildsökning är inte inställd på servern. Du kan fortsätta utan bilder.');
      throw new Error('Bildsökningen fungerar inte just nu. Du kan fortsätta utan bilder.');
    }
    if (!(response.headers.get('content-type') || '').includes('application/json')) {
      throw new Error('Bilder kräver Spell Master-servern. Du kan fortsätta utan bilder.');
    }
    const photo = cleanPhoto((await response.json()).photo);
    cache[key] = { time: Date.now(), photo };
    return photo;
  }
  function preload(src, signal) {
    return new Promise((resolve) => {
      if (signal.aborted) return resolve(false);
      const img = new Image();
      const finish = (ok) => { clearTimeout(t); img.onload = img.onerror = null; signal.removeEventListener('abort', cancel); resolve(ok); };
      const cancel = () => finish(false);
      const t = setTimeout(cancel, 6000);
      img.onload = () => finish(true);
      img.onerror = cancel;
      signal.addEventListener('abort', cancel, { once: true });
      img.src = src;
    });
  }
  /**
   * Fetch photos for all pairs one by one (no burst against Pexels).
   * onProgress({ done, total, found }); resolves to { photos, error }.
   */
  async function preparePhotos(pairs, language, signal, onProgress, photos = {}) {
    const cache = readCache();
    let done = 0;
    let next = 0;
    // Three requests at a time: quicker than one by one, without a burst against Pexels.
    const worker = async () => {
      while (next < pairs.length && !signal.aborted) {
        const pair = pairs[next++];
        const photo = await findPhoto(pair, language, signal, cache);
        if (photo && await preload(photo.src, signal)) photos[pair.originalIndex] = photo;
        done++;
        onProgress({ done, total: pairs.length, found: Object.keys(photos).length });
      }
    };
    try {
      await Promise.all([worker(), worker(), worker()]);
      return { photos, error: null };
    } catch (error) {
      return { photos, error: signal.aborted ? null : error.message };
    } finally {
      writeCache(cache);
    }
  }

  root.SpellMedia = { speakWord, preparePhotos };
})(window);
