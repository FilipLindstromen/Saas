import { splitAtOrp } from '../lib/orp';
import PhotoBackground from './PhotoBackground';
import { useRef } from 'react';
import { useFittedWord } from '../hooks/useFittedWord';

export default function WordDisplay({ token, focusColor, bgColor, hint, colorHint = false, language = 'en', photo, fontSize = 72 }) {
  const rowRef = useRef(null);
  const adjustable = token?.lang === 'en';
  useFittedWord(rowRef, token?.text || '', adjustable ? fontSize : null, Boolean(token?.text), hint);
  const stageClass = `word-stage${bgColor ? ' word-stage--tinted' : ''}${photo ? ' word-stage--photo' : ''}`;
  const stageStyle = bgColor ? { backgroundColor: bgColor } : undefined;

  if (!token) {
    return (
      <div className={stageClass} style={stageStyle}>
        <div className="word-row idle">Ready</div>
      </div>
    );
  }

  if (token.type === 'gap') {
    return <div className={stageClass} style={stageStyle} aria-label="Recall the translation"><PhotoBackground photo={photo} /></div>;
  }

  const { pre, focus, post } = splitAtOrp(token.text);
  // Longest side of the word; the CSS shrinks the font so it still fits each
  // half of the row, which keeps the focus letter centered on narrow screens.
  const sideChars = Math.max(pre.length, post.length);

  return (
    <div className={stageClass} style={stageStyle}>
      <PhotoBackground photo={photo} />
      <div className="word-center">
        {hint && (
          <div className="word-hint" lang="sv" style={bgColor || colorHint ? { color: focusColor } : undefined}>
            {hint}
          </div>
        )}
        <div ref={rowRef} lang={token.lang === 'sv' ? 'sv' : language} className={`word-row${token.text.includes(' ') ? ' word-row--phrase' : ''}${adjustable ? ' word-row--adjustable' : ''}`} style={{ '--side-chars': sideChars }}>
          <span className="word-pre">{pre}</span>
          <span className="word-focus" style={{ color: focusColor }}>
            {focus}
          </span>
          <span className="word-post">{post}</span>
        </div>
      </div>
    </div>
  );
}
