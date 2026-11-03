import { useMemo } from 'react';
import { parseText } from '../lib/parse';
import SpeechSettings from './SpeechSettings';
import GlosorImport from './GlosorImport';
import PracticeIcon from './PracticeIcon';

const SAMPLE = `hus - house
bil - car
jag bor i ett hus - I live in a house
hund - dog
katt - cat
jag har en hund och en katt - I have a dog and a cat
äpple - apple
vatten - water`;

const SPANISH_SAMPLE = `hus - casa
bil - coche
jag bor i ett hus - vivo en una casa
hund - perro
katt - gato
jag har en hund och en katt - tengo un perro y un gato
äpple - manzana
vatten - agua`;

const PLAY_MODES = [
  { id: 'flash', label: 'Flash' },
  { id: 'multipleChoice', label: 'Multiple choice' },
  { id: 'mixed', label: 'Mixed' },
  { id: 'bento', label: 'Bento match' },
];

const SESSION_OPTIONS = [
  { id: null, label: 'Full list' },
  { id: 1, label: '1 min' },
  { id: 2, label: '2 min' },
  { id: 3, label: '3 min' },
  { id: 4, label: '4 min' },
  { id: 5, label: '5 min' },
];

function Segmented({ label, value, options, onChange, name }) {
  return <div className="setup-row"><span className="setup-label">{label}</span>
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(option => <label className="segment" key={String(option.id)}>
        <input type="radio" name={name} checked={value === option.id} onChange={() => onChange(option.id)} />
        <span>{option.label}</span>
      </label>)}
    </div>
  </div>;
}
function ExerciseSwitch({ checked, onChange, label, description, disabled = false }) {
  return <div className="exercise-row"><button type="button" role="switch" aria-checked={checked} disabled={disabled} className="switch-row" onClick={onChange}>
    <span className="switch-copy"><span>{label}</span>{description && <span className="switch-description">{description}</span>}</span>
    <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
  </button></div>;
}
export default function TextInputScreen({ rawText, setRawText, playMode, setPlayMode,
  sessionMinutes, setSessionMinutes, onStart, training, setTraining, separator, setSeparator, language, setLanguage, speechProvider, setSpeechProvider }) {
  const languageName = language === 'es' ? 'Spanish' : 'English';
  const sample = language === 'es' ? SPANISH_SAMPLE : SAMPLE;
  const { pairs, skipped } = useMemo(() => parseText(rawText, separator), [rawText, separator]);
  const needsMorePairs = playMode !== 'flash' && pairs.length > 0 && pairs.length < 2;
  const ready = !!separator && pairs.length > 0 && !needsMorePairs;
  const toggle = key => setTraining(previous => ({ ...previous, [key]: !previous[key] }));
  return <main className="input-screen setup-screen">
    <nav className="studio-nav" aria-label="Application"><div className="studio-brand">
      <span className="studio-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M13.5 3 5 13h6l-.5 8L19 11h-6l.5-8Z" fill="currentColor" /></svg></span>
      <span>LinguaFlash</span></div><span className="nav-caption">A little practice, every day.</span>
    </nav>
    <header className="setup-heading"><p className="eyebrow">A MOMENT FOR YOURSELF</p><h1 className="app-title">Your daily practice.</h1>
      <p className="app-subtitle">A few words today. A little more fluent tomorrow.</p></header>
    <div className="setup-grid">
      <section className="setup-card words-card" aria-labelledby="words-heading">
        <div className="card-heading"><div><span className="step-label">YOUR VOCABULARY</span><h2 id="words-heading">Words worth remembering.</h2></div>
          <span className="count-pill" aria-live="polite">{pairs.length} {pairs.length === 1 ? 'pair' : 'pairs'}</span></div>
        <div className="language-row"><span className="source-language">Swedish <span aria-hidden="true">→</span></span>
          <label className="target-language"><span className="sr-only">Language to practice</span><select id="practice-language" value={language} onChange={event => setLanguage(event.target.value)}><option value="en">English</option><option value="es">Spanish</option></select></label></div>
        <label htmlFor="word-list" className="setup-label">Word list</label>
        <p id="word-list-help" className="setup-hint">One pair per line. Swedish on the left, {languageName} on the right.</p>
        <textarea id="word-list" className="text-input" value={rawText} onChange={event => setRawText(event.target.value)}
          placeholder={sample.split('\n').slice(0, 4).join('\n').replaceAll(' - ', separator || ' - ')}
          spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-describedby="word-list-help word-list-status" />
        <div className="input-meta"><button type="button" className="btn-link" onClick={() => setRawText(sample.replaceAll(' - ', separator || ' - '))}>Try an example <span aria-hidden="true">↗</span></button>
          <span id="word-list-status" className="parse-summary" role="status">{needsMorePairs ? 'Add at least 2 pairs for this mode' : pairs.length ? 'Ready when you are' : 'Add a few words to begin'}{skipped > 0 ? ' · ' + skipped + ' skipped' : ''}</span></div>
        <details className="instructions import-disclosure"><summary>Import from Glosor.eu</summary><div className="instructions-body"><GlosorImport onImport={({ text, separator: importedSeparator }) => { setSeparator(importedSeparator); setRawText(text); }} /></div></details>
        <details className="instructions"><summary>Word format & separator</summary><div className="instructions-body setup-row">
          <label className="setup-label" htmlFor="pair-separator">Separator between languages</label>
          <input id="pair-separator" className="separator-input" type="text" value={separator} onChange={event => setSeparator(event.target.value)} spellCheck={false} autoCapitalize="off" aria-describedby="separator-help" aria-invalid={!separator} />
          <p id="separator-help" className="setup-hint">Matches exactly, including spaces. Try <code>{' - '}</code>, <code>,</code>, or <code>|</code>.{!separator && ' Enter a separator to start.'}</p>
          <pre className="example">{sample.split('\n').slice(0, 3).join('\n').replaceAll(' - ', separator || ' - ')}</pre>
          <p className="setup-hint">Full sentences work too. Each line stays together as one learning unit.</p>
        </div></details>
      </section>
      <section className="setup-card session-card" aria-labelledby="session-heading">
        <div className="card-heading"><div><span className="step-label">MAKE IT YOURS</span><h2 id="session-heading">Practice your way.</h2></div><span className="session-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span></div>
        <div className="setup-row"><span className="setup-label">Choose an exercise</span><div className="practice-cards" role="radiogroup" aria-label="Practice mode">
          {PLAY_MODES.map(mode => <label className={'practice-card'+(playMode===mode.id?' is-selected':'')} key={mode.id}>
            <input type="radio" name="mode" checked={playMode===mode.id} onChange={()=>setPlayMode(mode.id)} />
            <span className="practice-card-icon"><PracticeIcon type={mode.id}/></span><span className="practice-check" aria-hidden="true">{playMode===mode.id?'✓':''}</span>
            <strong>{mode.label}</strong><span className="practice-card-description">{{flash:'One word at a time.',multipleChoice:'Put recall to the test.',mixed:'Read. Recall. Repeat.',bento:'Match words to images.'}[mode.id]}</span>
          </label>)}
        </div></div>
        <p className="setup-hint mode-description">{playMode === 'bento' ? 'Match photo tiles to Swedish words. Faster answers earn more points.' : playMode === 'flash' ? 'Find your focus. Read one word or phrase at a time.' : playMode === 'mixed' ? 'Read three pairs, then put your memory to the test.' : 'Build recall by choosing the matching translation.'}</p>
        <Segmented name="duration" label="Session length" value={sessionMinutes} options={SESSION_OPTIONS} onChange={setSessionMinutes} />
        <p className="setup-hint">{sessionMinutes ? 'A focused ' + sessionMinutes + '-minute session. Your words repeat in a new order.' : 'Go through your list once, at your own pace.'}</p>
        {playMode !== 'multipleChoice' && playMode !== 'bento' && <><div className="settings-divider" />
          <ExerciseSwitch checked={training.imageBackground} onChange={() => toggle('imageBackground')} label="Photo backgrounds" description="A little context for every word. Powered by Pexels." />
          <ExerciseSwitch checked={Boolean(training.speech)} onChange={() => toggle('speech')} label="Speak translated words" description="Hear the English or Spanish word as it appears. Off by default." />
          {training.speech && <SpeechSettings provider={speechProvider} onChange={setSpeechProvider} />}
          <details className="instructions exercise-disclosure"><summary>Fine-tune your practice <span className="option-count">{['pairFlash','recallGap','phraseChunks','repeatPairs','accelerate'].filter(key => training[key]).length} active</span></summary><div className="instructions-body setup-row">
            <Segmented name="order" label="Language order" value={training.swedishFirst} options={[{id:true,label:'Swedish first'},{id:false,label:'Swedish last'}]} onChange={value => setTraining(previous => ({ ...previous, swedishFirst:value }))} />
            {[
              ['pairFlash', 'Color flash', 'Mark the transition to a new pair.'],
              ['recallGap', 'Recall gap', 'Pause briefly after each language. Turns off the Swedish hint.'],
              ['phraseChunks', 'Phrase chunks', 'Break sentences into small, readable groups.'],
              ['repeatPairs', 'Repeat each pair', 'Practice each pair ten times. Words stay separate unless Phrase chunks is on.'],
              ['accelerate', 'Gradually increase speed', 'Get 10% faster with each repetition.'],
            ].map(([key,label,description]) => <ExerciseSwitch key={key} checked={training[key]} onChange={() => toggle(key)} label={label} description={description} disabled={key === 'accelerate' && !training.repeatPairs} />)}
          </div></details>
        </>}
        {playMode === 'bento' && <p className="setup-hint">Photos load automatically from Pexels. Use at least two different translations; seven or more words gives you a full six-tile board with fresh replacements. Repeated translations are combined.</p>}
        <div className="session-note"><span className="note-dot" />Your list and preferences stay on this device.</div>
      </section>
    </div>
    <div className="start-bar"><div className="session-summary"><strong>{ready ? pairs.length + ' pairs. A fresh start.' : 'Your next small step.'}</strong><span>{sessionMinutes ? sessionMinutes + ' min' : 'Full list'} · {PLAY_MODES.find(mode => mode.id === playMode)?.label} · Swedish → {languageName}</span></div>
      <button type="button" className="btn btn-play" disabled={!ready} onClick={onStart}>Start practice <span aria-hidden="true">→</span></button>
    </div><p className="setup-footer">Small sessions. Lasting progress.</p>
  </main>;
}
