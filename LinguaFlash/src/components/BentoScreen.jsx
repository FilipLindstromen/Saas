import { useEffect, useMemo, useRef, useState } from 'react';
import { parseText } from '../lib/parse';
import { splitAtOrp } from '../lib/orp';
import { generateWordBasedColors, generateRainbowColors, LANGUAGE_COLORS } from '../lib/colors';
import { createBentoRound, advanceBento, answerPoints, uniqueBentoPairs } from '../lib/bento';
import { formatSeconds } from '../lib/format';
import PhotoBackground from './PhotoBackground';
import PracticeIcon from './PracticeIcon';

function FocusWord({ text, color, language }) {
  const { pre, focus, post } = splitAtOrp(text);
  return <span className="bento-word" lang={language}>{pre}<span style={{color}}>{focus}</span>{post}</span>;
}
export default function BentoScreen({ rawText, separator, language, sessionMinutes, colorMode, photos, onBack }) {
  const pairs = useMemo(() => uniqueBentoPairs(parseText(rawText, separator).pairs), [rawText, separator]);
  const colors = useMemo(() => colorMode === 'wordSequence' ? generateRainbowColors(pairs.length) : generateWordBasedColors(pairs.length), [pairs.length, colorMode]);
  const [round, setRound] = useState(() => createBentoRound(pairs.length));
  const [status, setStatus] = useState('ready');
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [errors, setErrors] = useState([]);
  const [feedback, setFeedback] = useState('');
  const [remaining, setRemaining] = useState((sessionMinutes || 0) * 60000);
  const [totalTime, setTotalTime] = useState(0);
  const questionStart = useRef(0), deadline = useRef(0), pausedAt = useRef(0), locked = useRef(false), transition = useRef(null);
  const timeSpent = useRef(0);
  const timed = !!sessionMinutes;
  useEffect(() => () => clearTimeout(transition.current), []);
  useEffect(() => {
    if (status !== 'playing' || !timed) return;
    const tick = () => {
      const left = Math.max(0, deadline.current - performance.now());
      setRemaining(left);
      if (!left) { clearTimeout(transition.current); locked.current = true; setStatus('finished'); }
    };
    const id = setInterval(tick, 100); tick(); return () => clearInterval(id);
  }, [status, timed]);
  function begin() {
    const now = performance.now();
    questionStart.current = now; deadline.current = now + (sessionMinutes || 0) * 60000;
    locked.current = false; setStatus('playing');
  }
  function pause() {
    if (locked.current) return;
    pausedAt.current = performance.now(); setStatus('paused');
  }
  function resume() {
    const gap = performance.now() - pausedAt.current;
    questionStart.current += gap; deadline.current += gap; setStatus('playing');
  }
  function restart() {
    clearTimeout(transition.current); locked.current = false;
    setRound(createBentoRound(pairs.length)); setScore(0); setAttempts(0); setErrors([]); setFeedback(''); setTotalTime(0); timeSpent.current = 0;
    setRemaining((sessionMinutes || 0) * 60000); setStatus('ready');
  }
  function choose(index) {
    if (status !== 'playing' || locked.current || errors.includes(index)) return;
    if (timed && performance.now() >= deadline.current) { locked.current = true; setStatus('finished'); return; }
    setAttempts(value => value + 1);
    if (index !== round.target) {
      setErrors(previous => [...previous, index]); setScore(value => Math.max(0, value - 100));
      setFeedback('Not quite. −100 points. Try another tile.'); return;
    }
    locked.current = true;
    const elapsed = performance.now() - questionStart.current;
    const earned = answerPoints(elapsed, errors.length);
    timeSpent.current += elapsed; setTotalTime(timeSpent.current);
    setRound(previous => ({ ...previous, correct: previous.correct + 1 }));
    setScore(value => value + earned); setFeedback('Correct! +' + earned + ' points');
    transition.current = setTimeout(() => {
      const next = advanceBento(round, timed, pairs.length);
      setRound(next); setErrors([]); setFeedback(''); questionStart.current = performance.now(); locked.current = false;
      if (next.target === null) setStatus('finished');
    }, 420);
  }
  const color = index => colorMode === 'language' ? LANGUAGE_COLORS.en : colors[index];
  const finished = status === 'finished';
  return <main className="bento-screen">
    <header className="bento-nav"><button className="btn-link" onClick={onBack}>← Your words</button><span className="bento-mode-name"><PracticeIcon type="bento"/>Bento match</span><button className="btn-link" onClick={restart}>Restart</button></header>
    <div className="bento-scoreboard"><div><span>Score</span><strong>{score.toLocaleString()}</strong></div><div><span>Matched</span><strong>{round.correct}{!timed ? ' / ' + pairs.length : ''}</strong></div><div><span>{timed ? 'Time left' : 'Accuracy'}</span><strong>{timed ? formatSeconds(Math.ceil(remaining / 1000)) : attempts ? Math.round(round.correct / attempts * 100) + '%' : '—'}</strong></div></div>
    {pairs.length < 2 ? <section className="bento-intro"><h1>Add a few more words.</h1><p>Bento match needs at least two different translations.</p><button className="btn btn-play" onClick={onBack}>Edit word list</button></section> : status === 'ready' ? <section className="bento-intro"><span className="bento-intro-icon"><PracticeIcon type="bento"/></span><span className="eyebrow">LOOK. RECALL. MATCH.</span><h1>Find the word.<br/>Make the connection.</h1><p>Find the {language === 'es' ? 'Spanish' : 'English'} translation of the Swedish word. Each correct tile makes room for another word.</p><div className="bento-rules"><strong>100–1,000 points per match</strong><span>Faster answers earn more. A wrong answer costs 100 points and removes the speed bonus for that word.</span><span>{timed ? sessionMinutes + ' minutes · Words keep cycling' : 'Full list · Match each translation once'}</span></div><button className="btn btn-play" onClick={begin}>Start round →</button></section> : status === 'paused' ? <section className="bento-intro"><h1>A moment to breathe.</h1><p>Your timer and answer clock are paused.</p><button className="btn btn-play" onClick={resume}>Resume round</button></section> : finished ? <section className="bento-intro"><span className="eyebrow">SESSION COMPLETE</span><h1>{score.toLocaleString()} points.</h1><p>{round.correct} words matched · {attempts ? Math.round(round.correct / attempts * 100) : 0}% accuracy · {round.correct ? (totalTime / round.correct / 1000).toFixed(1) : '0'}s average answer</p><div className="button-row"><button className="btn btn-secondary" onClick={onBack}>Your words</button><button className="btn btn-play" onClick={restart}>Play again</button></div></section> : <>
      <section className="bento-prompt"><span className="eyebrow">FIND THE TRANSLATION</span><h1><FocusWord text={pairs[round.target].sv} color={LANGUAGE_COLORS.sv} language="sv" /></h1><p className="bento-feedback" role="status">{feedback || 'Choose the matching photo tile.'}</p><button className="btn-link bento-pause" onClick={pause} disabled={locked.current}>Pause</button></section>
      <div className="bento-game-grid" aria-label="Translation choices">{round.board.map((index, slot) => {
        const pair = pairs[index], photo = photos[pair.originalIndex];
        const wrong = errors.includes(index), correct = locked.current && index === round.target;
        return <div className={'bento-tile tile-slot-' + slot + (wrong ? ' bento-tile-wrong' : '') + (correct ? ' bento-tile-correct' : '')} key={slot}>
          <PhotoBackground key={photo?.src || index} photo={photo} />
          <button className="bento-tile-answer" onClick={() => choose(index)} disabled={wrong || locked.current} aria-label={pair.en + (wrong ? ', incorrect' : '')}>
            <span className="bento-tile-index" aria-hidden="true">{wrong ? 'Try again' : correct ? 'Correct ✓' : String(slot + 1).padStart(2, '0')}</span>
            <FocusWord text={pair.en} color={color(index)} language={language} />
          </button>
        </div>;
      })}</div>
      <p className="bento-caption">Match quickly for a bigger bonus. Only the correct tile changes.</p>
    </>}
  </main>;
}
