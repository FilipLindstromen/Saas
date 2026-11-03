const audioCache = new Map();
const aborted = () => new DOMException('Speech cancelled', 'AbortError');

export async function speakWord(text, language, provider, signal) {
  if (signal.aborted) throw aborted();
  if (provider === 'browser') {
    if (!globalThis.speechSynthesis || !globalThis.SpeechSynthesisUtterance) throw new Error('Browser voice is unavailable. Choose ElevenLabs or turn off speech.');
    return new Promise((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'es' ? 'es-ES' : 'en-US';
      const voice = speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith(language));
      if (voice) utterance.voice = voice;
      const finish = error => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', cancel);
        utterance.onend = null;
        utterance.onerror = null;
        error ? reject(error) : resolve();
      };
      const cancel = () => { finish(aborted()); speechSynthesis.cancel(); };
      const timeout = setTimeout(() => { finish(new Error('Voice playback timed out. Press Play to try again.')); speechSynthesis.cancel(); }, 45000);
      utterance.onend = () => finish();
      utterance.onerror = () => finish(new Error('Voice playback was blocked or unavailable. Turn speech off or try another engine.'));
      signal.addEventListener('abort', cancel, { once: true });
      speechSynthesis.speak(utterance);
    });
  }
  const cacheKey = JSON.stringify([language, text]);
  let blob = audioCache.get(cacheKey);
  if (!blob) {
    const request = new AbortController();
    const cancel = () => request.abort();
    signal.addEventListener('abort', cancel, { once: true });
    const timeout = setTimeout(cancel, 25000);
    try {
      const response = await fetch('/api/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, language }), signal: request.signal });
      if (!response.ok) throw new Error((await response.json()).error || 'ElevenLabs speech is unavailable.');
      blob = await response.blob();
      audioCache.set(cacheKey, blob);
      if (audioCache.size > 500) audioCache.delete(audioCache.keys().next().value);
    } finally { clearTimeout(timeout); signal.removeEventListener('abort', cancel); }
  }
  if (signal.aborted) throw aborted();
  const url = URL.createObjectURL(blob);
  try {
    await new Promise((resolve, reject) => {
      const audio = new Audio(url);
      const finish = error => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', cancel);
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        error ? reject(error) : resolve();
      };
      const cancel = () => finish(aborted());
      const timeout = setTimeout(() => finish(new Error('Audio playback timed out.')), 45000);
      signal.addEventListener('abort', cancel, { once: true });
      audio.onended = () => finish();
      audio.onerror = () => finish(new Error('The speech clip could not be played.'));
      audio.play().catch(() => finish(new Error('Audio was blocked. Turn speech off and on, then press Play.')));
    });
  } finally { URL.revokeObjectURL(url); }
}
