export default function SpeechSettings({ provider = 'browser', onChange, id = 'speech-provider' }) {
  return <div className="setup-row">
    <label className="setup-label" htmlFor={id}>Speech engine</label>
    <select id={id} className="separator-input" value={provider} onChange={event => onChange(event.target.value)}>
      <option value="browser">Browser voice</option>
      <option value="elevenlabs">ElevenLabs</option>
    </select>
    <p className="setup-hint">Only the displayed English/Spanish word is spoken. Playback waits until speech finishes.</p>
    {provider === 'elevenlabs' && <p className="setup-hint">Requires the server’s ELEVENLABS_API_KEY. Audio is reused during repetitions.</p>}
  </div>;
}
