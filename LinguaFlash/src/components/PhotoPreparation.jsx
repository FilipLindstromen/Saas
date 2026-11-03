import { useEffect, useRef, useState } from 'react';
import { parseText } from '../lib/parse';
import { findPairPhoto, readPhotoCache, writePhotoCache, preloadPhoto } from '../lib/pexels';

export default function PhotoPreparation({ rawText, separator, language, onReady, onBack }) {
  const [progress, setProgress] = useState({ done: 0, total: 0, found: 0 });
  const [error, setError] = useState('');
  const photos = useRef({});
  const controller = useRef(null);
  const callbacks = useRef({ onReady, onBack });
  callbacks.current = { onReady, onBack };

  useEffect(() => {
    const abort = new AbortController();
    controller.current = abort;
    photos.current = {};
    const { pairs } = parseText(rawText, separator);
    const cache = readPhotoCache();
    let failed = false;
    let done = 0;
    setProgress({ done: 0, total: pairs.length, found: 0 });
    const prepare = async () => {
      // Sequential requests avoid a burst against the image search service.
      for (const pair of pairs) {
        if (abort.signal.aborted) return;
        const timeout = setTimeout(() => abort.abort('timeout'), 25000);
        try {
          const photo = await findPairPhoto(pair, language, { signal: abort.signal, cache });
          const loaded = photo && await preloadPhoto(photo.src, abort.signal);
          if (abort.signal.aborted) return;
          if (loaded) photos.current[pair.originalIndex] = photo;
          done++;
          setProgress({ done, total: pairs.length, found: Object.keys(photos.current).length });
        } catch (failure) {
          if (!abort.signal.aborted || abort.signal.reason === 'timeout') {
            failed = true;
            setError(abort.signal.reason === 'timeout' ? 'Pexels took too long to respond. You can continue with the images already found.' : failure.message);
          }
          return;
        } finally {
          clearTimeout(timeout);
          writePhotoCache(cache);
        }
      }
      if (!abort.signal.aborted && !failed) callbacks.current.onReady({ ...photos.current });
    };
    prepare();
    return () => abort.abort();
  }, [rawText, separator, language]);

  return (
    <div className="input-screen">
      <h1>Finding background images</h1>
      <p role="status">{progress.done} / {progress.total} pairs checked · {progress.found} images found</p>
      <progress value={progress.done} max={progress.total || 1} aria-label="Image search progress" />
      <p className="setup-hint">Each pair keeps its image in both languages and on every repetition. Pairs without a match use the normal background.</p>
      {error && <p role="alert">{error}</p>}
      <div className="button-row">
        <button type="button" className="btn btn-secondary" onClick={() => { controller.current?.abort(); onBack(); }}>Back</button>
        <button type="button" className="btn btn-play" onClick={() => { controller.current?.abort(); onReady({ ...photos.current }); }}>Start with images found so far</button>
      </div>
      <p><a href="https://www.pexels.com" target="_blank" rel="noreferrer">Photos provided by Pexels</a></p>
    </div>
  );
}
