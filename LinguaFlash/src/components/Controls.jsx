import { useEffect, useRef, useState } from 'react';
import SpeechSettings from './SpeechSettings';

const COLOR_MODES = [
  { id: 'language', label: 'Language' }, { id: 'word', label: 'Word' },
  { id: 'wordSequence', label: 'Rainbow' }, { id: 'colorBg', label: 'Color BG' },
];

export default function Controls({
  isPlaying, onPlayPause, onRestart, onBack, wpm, onWpmChange,
  colorMode, onColorModeChange, svHint, onSvHintChange,
  currentPairIndex, totalPairs, timeLabel, hintDisabled = false,
  fontSize = 72, onFontSizeChange, language = 'en', training = {}, onTrainingChange,
  speechProvider, onSpeechProviderChange,
}) {
  const [panel, setPanel] = useState(null);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);
  const languageName = language === 'es' ? 'Spanish' : 'English';
  const close = () => { setPanel(null); triggerRef.current?.focus(); };
  const open = (name, event) => {
    if (panel === name) { close(); return; }
    triggerRef.current = event.currentTarget;
    if (isPlaying) onPlayPause();
    setPanel(name);
  };
  useEffect(() => {
    if (!panel) return undefined;
    panelRef.current?.querySelector('button, input, select')?.focus();
    const escape = event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [panel]);
  const toggleTraining = key => onTrainingChange?.({ ...training, [key]: !training[key] });

  return (
    <div className="practice-controls">
      <div className="practice-progress" aria-live="off">
        {totalPairs > 0 ? `Pair ${Math.min(currentPairIndex + 1, totalPairs)} / ${totalPairs}` : ''}
        {timeLabel && ` · ${timeLabel}`}
      </div>
      {panel && (
        <section ref={panelRef} className="practice-panel controls" role="dialog" aria-labelledby="practice-panel-title">
          <header className="practice-panel-header">
            <h2 id="practice-panel-title">{panel === 'speed' ? 'Reading speed' : panel === 'learning' ? 'Adjust learning' : 'Practice settings'}</h2>
            <button type="button" className="practice-action" onClick={close} aria-label="Close practice controls">Close</button>
          </header>
          <p className="setup-hint">Practice is paused while you adjust. Press Play when ready.</p>
          {panel === 'speed' && (
            <div className="speed-row">
              <label className="speed-label" htmlFor="practice-speed">{wpm} WPM</label>
              <input id="practice-speed" type="range" min="100" max="600" step="10" value={wpm}
                onChange={event => onWpmChange(Number(event.target.value))} className="speed-slider"
                style={{ '--fill': `${(wpm - 100) / 500 * 100}%` }} aria-label="Reading speed in words per minute" />
            </div>
          )}
          {panel === 'settings' && (
            <>
              <div className="color-mode-row" role="radiogroup" aria-label="Color mode">
                {COLOR_MODES.map(option => <button key={option.id} type="button" role="radio"
                  aria-checked={colorMode === option.id} className={`chip ${colorMode === option.id ? 'chip-active' : ''}`}
                  onClick={() => onColorModeChange(option.id)}>{option.label}</button>)}
              </div>
              <div className="speed-row font-size-row">
                <label className="speed-label" htmlFor="reading-font-size">{languageName}: {fontSize}px</label>
                <input id="reading-font-size" type="range" min="24" max="200" step="4" value={fontSize}
                  onChange={event => onFontSizeChange(Number(event.target.value))} className="speed-slider"
                  style={{ '--fill': `${(fontSize - 24) / 176 * 100}%` }} aria-label={`${languageName} font size`} />
                <span className="font-size-help">Shrinks to fit</span>
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => {
                if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                else document.documentElement.requestFullscreen?.().catch(() => {});
              }}>Toggle fullscreen</button>
              <button type="button" className="btn btn-secondary" onClick={() => { close(); onRestart(); }}>Restart practice</button>
            </>
          )}
          {panel === 'learning' && (
            <>
              <p className="setup-hint">Changing these learning options restarts the word sequence.</p>
              <div className="chip-row" role="radiogroup" aria-label="Language order">
                {[[true, 'Swedish first'], [false, 'Swedish last']].map(([value, label]) =>
                  <button key={label} type="button" role="radio" aria-checked={training.swedishFirst === value}
                    className={`chip ${training.swedishFirst === value ? 'chip-active' : ''}`}
                    onClick={() => onTrainingChange?.({ ...training, swedishFirst: value })}>{label}</button>)}
              </div>
              {[
                ['recallGap', 'Recall gap'], ['phraseChunks', 'Phrase chunks'],
                ['repeatPairs', 'Repeat each pair 10 times'], ['accelerate', 'Gradually increase speed'],
                ['pairFlash', 'Color flash between pairs'],
                ['speech', 'Speak translated words'],
              ].map(([key, label]) => <button key={key} type="button" role="switch" aria-checked={Boolean(training[key])}
                disabled={key === 'accelerate' && !training.repeatPairs} className="switch-row" onClick={() => toggleTraining(key)}>
                <span>{label}</span><span className="switch-track"><span className="switch-thumb" /></span>
              </button>)}
              {training.speech && <SpeechSettings provider={speechProvider} onChange={onSpeechProviderChange} id="practice-speech-provider" />}
              <button type="button" role="switch" aria-checked={svHint} disabled={hintDisabled} className="switch-row" onClick={() => onSvHintChange(!svHint)}>
                <span>{hintDisabled ? 'Swedish hint off for this exercise' : 'Swedish hint above'}</span>
                <span className="switch-track"><span className="switch-thumb" /></span>
              </button>
            </>
          )}
        </section>
      )}
      <nav className="practice-dock" aria-label="Practice controls">
        <button type="button" className="practice-action practice-action--play" onClick={() => { if (panel) close(); onPlayPause(); }}>{isPlaying ? 'Pause' : 'Play'}</button>
        <button type="button" className="practice-action" aria-expanded={panel === 'speed'} onClick={event => open('speed', event)}>Speed</button>
        <button type="button" className="practice-action" aria-expanded={panel === 'learning'} onClick={event => open('learning', event)}>Learning</button>
        <button type="button" className="practice-action" aria-expanded={panel === 'settings'} onClick={event => open('settings', event)}>Settings</button>
        <button type="button" className="practice-action" onClick={onBack}>Exit</button>
      </nav>
    </div>
  );
}
