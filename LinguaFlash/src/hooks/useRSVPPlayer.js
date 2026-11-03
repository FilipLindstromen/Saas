import { useCallback, useEffect, useRef, useState } from 'react';
import { speakWord } from '../lib/speech.js';

// Pacing: a base duration from WPM, stretched a bit for longer words and
// with extra breathing room at language switches / pair boundaries so a
// sentence pair doesn't blur into the next one.
export function getDurationMs(token, wpm) {
  if (token.type === 'gap') return token.durationMs;
  const base = 60000 / wpm;
  let duration = base * Math.min(2, 0.6 + token.text.length / 8);
  if (token.isLangSwitch) duration += base * 0.6;
  if (token.isPairEnd) duration += base * 0.9;
  // Give chunks time for each word, and complete sentences a quick but
  // readable first pass before repetition accelerates them.
  const wordCount = token.text.trim().split(/\s+/).length;
  return Math.max(60, duration * Math.max(1, wordCount * 0.65) * (token.speedFactor ?? 1));
}

// `skipLang` passes over every token of one language (e.g. Swedish while it is
// shown as a small hint instead), so it can be toggled mid-play without
// rebuilding the stream or losing the current position.
export function useRSVPPlayer(tokens, wpm, skipLang = null, { speechEnabled = false, speechProvider = 'browser', language = 'en', onSpeechError } = {}) {
  const [rawIndex, setRawIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const timerRef = useRef(null);

  let index = rawIndex;
  if (skipLang) {
    while (index < tokens.length && tokens[index].lang === skipLang) index++;
  }

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    clearTimer();
    if (!isPlaying) return undefined;

    const token = tokens[index];
    if (!token) {
      setIsPlaying(false);
      return undefined;
    }
    if (token.type === 'quiz') return undefined;

    const controller = new AbortController();
    const pacing = new Promise(resolve => { timerRef.current = setTimeout(resolve, getDurationMs(token, wpm)); });
    const speech = speechEnabled && token.lang === 'en'
      ? speakWord(token.text, language, speechProvider, controller.signal).catch(error => {
        if (!controller.signal.aborted) onSpeechError?.(error.message || 'Speech is unavailable.');
      }) : Promise.resolve();
    Promise.all([pacing, speech]).then(() => { if (!controller.signal.aborted) setRawIndex(index + 1); });
    return () => { controller.abort(); clearTimer(); };
  }, [index, isPlaying, tokens, wpm, speechEnabled, speechProvider, language, onSpeechError]);

  // Reset playback whenever the underlying text changes.
  useEffect(() => {
    clearTimer();
    setRawIndex(0);
    setIsPlaying(false);
  }, [tokens]);

  const play = useCallback(() => {
    setRawIndex((i) => (i >= tokens.length ? 0 : i));
    setIsPlaying(true);
  }, [tokens.length]);

  const pause = useCallback(() => setIsPlaying(false), []);
  const advance = useCallback(() => setRawIndex(index + 1), [index]);

  const restart = useCallback(() => {
    setRawIndex(0);
    setIsPlaying(true);
  }, []);

  return {
    currentToken: tokens[index] ?? null,
    index,
    isPlaying,
    play,
    pause,
    restart,
    advance,
    isFinished: tokens.length > 0 && index >= tokens.length,
  };
}
