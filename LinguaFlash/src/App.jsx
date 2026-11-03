import { useEffect, useState } from 'react';
import TextInputScreen from './components/TextInputScreen';
import ReaderScreen from './components/ReaderScreen';
import MultipleChoiceScreen from './components/MultipleChoiceScreen';
import PhotoPreparation from './components/PhotoPreparation';
import BentoScreen from './components/BentoScreen';

const STORAGE_KEY = 'linguaflash:text';
const WPM_KEY = 'linguaflash:wpm';
const FONT_SIZE_KEY = 'linguaflash:fontSize';
const COLOR_KEY = 'linguaflash:colorMode';
const PLAY_MODE_KEY = 'linguaflash:playMode';
const SESSION_MINUTES_KEY = 'linguaflash:sessionMinutes';
const SV_HINT_KEY = 'linguaflash:svHint';
const TRAINING_KEY = 'linguaflash:training';
const SEPARATOR_KEY = 'linguaflash:separator';
const LANGUAGE_KEY = 'linguaflash:language';
const SPEECH_PROVIDER_KEY = 'linguaflash:speechProvider';
const DEFAULT_TRAINING = { recallGap: false, phraseChunks: false, repeatPairs: false, accelerate: false, swedishFirst: true, pairFlash: true, imageBackground: false, speech: false };

export default function App() {
  const [screen, setScreen] = useState('input');
  const [speechProvider, setSpeechProvider] = useState(() => localStorage.getItem(SPEECH_PROVIDER_KEY) === 'elevenlabs' ? 'elevenlabs' : 'browser');
  useEffect(() => { localStorage.setItem(SPEECH_PROVIDER_KEY, speechProvider); }, [speechProvider]);
  const [fontSize, setFontSize] = useState(() => {
    const stored = Number(localStorage.getItem(FONT_SIZE_KEY));
    return Number.isFinite(stored) && stored >= 24 && stored <= 200 ? stored : 72;
  });
  useEffect(() => { localStorage.setItem(FONT_SIZE_KEY, String(fontSize)); }, [fontSize]);
  const [photos, setPhotos] = useState({});
  const [language, setLanguage] = useState(() => localStorage.getItem(LANGUAGE_KEY) === 'es' ? 'es' : 'en');
  useEffect(() => { localStorage.setItem(LANGUAGE_KEY, language); }, [language]);
  const [separator, setSeparator] = useState(() => localStorage.getItem(SEPARATOR_KEY) ?? ' - ');
  useEffect(() => { localStorage.setItem(SEPARATOR_KEY, separator); }, [separator]);
  const [training, setTraining] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TRAINING_KEY) || '{}');
      return Object.fromEntries(Object.entries(DEFAULT_TRAINING).map(([key, value]) => [key, typeof saved?.[key] === 'boolean' ? saved[key] : value]));
    } catch { return DEFAULT_TRAINING; }
  });
  useEffect(() => { localStorage.setItem(TRAINING_KEY, JSON.stringify(training)); }, [training]);
  const [rawText, setRawText] = useState(() => localStorage.getItem(STORAGE_KEY) ?? '');
  const [wpm, setWpm] = useState(() => Number(localStorage.getItem(WPM_KEY)) || 300);
  const [colorMode, setColorMode] = useState(() => localStorage.getItem(COLOR_KEY) || 'colorBg');
  const [playMode, setPlayMode] = useState(() => localStorage.getItem(PLAY_MODE_KEY) || 'flash');
  const [sessionMinutes, setSessionMinutes] = useState(() => {
    const stored = localStorage.getItem(SESSION_MINUTES_KEY);
    return stored ? Number(stored) : null;
  });

  const [svHint, setSvHint] = useState(() => localStorage.getItem(SV_HINT_KEY) === '1');

  useEffect(() => {
    localStorage.setItem(SV_HINT_KEY, svHint ? '1' : '0');
  }, [svHint]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, rawText);
  }, [rawText]);

  useEffect(() => {
    localStorage.setItem(WPM_KEY, String(wpm));
  }, [wpm]);

  useEffect(() => {
    localStorage.setItem(COLOR_KEY, colorMode);
  }, [colorMode]);

  useEffect(() => {
    localStorage.setItem(PLAY_MODE_KEY, playMode);
  }, [playMode]);

  useEffect(() => {
    localStorage.setItem(SESSION_MINUTES_KEY, sessionMinutes ? String(sessionMinutes) : '');
  }, [sessionMinutes]);

  const goBack = () => {
    setScreen('input');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };

  return (
    <div className={`app${screen !== 'input' ? ' app--practice' : ''}`}>
      {screen === 'photos' ? (
        <PhotoPreparation rawText={rawText} separator={separator} language={language}
          onBack={goBack}
          onReady={readyPhotos => { setPhotos(readyPhotos); setScreen('reader'); }} />
      ) : screen === 'input' ? (
        <TextInputScreen
          speechProvider={speechProvider}
          setSpeechProvider={setSpeechProvider}
          language={language}
          setLanguage={setLanguage}
          separator={separator}
          setSeparator={setSeparator}
          training={training}
          setTraining={setTraining}
          rawText={rawText}
          setRawText={setRawText}
          playMode={playMode}
          setPlayMode={setPlayMode}
          sessionMinutes={sessionMinutes}
          setSessionMinutes={setSessionMinutes}
          onStart={() => {
            if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
            setPhotos({});
            setScreen(playMode === 'bento' || (training.imageBackground && playMode !== 'multipleChoice') ? 'photos' : 'reader');
          }}
        />
      ) : playMode === 'bento' ? (
        <BentoScreen rawText={rawText} separator={separator} language={language} sessionMinutes={sessionMinutes} colorMode={colorMode} photos={photos} onBack={goBack} />
      ) : playMode === 'multipleChoice' ? (
        <MultipleChoiceScreen
          language={language}
          separator={separator}
          rawText={rawText}
          colorMode={colorMode}
          sessionMinutes={sessionMinutes}
          onBack={goBack}
        />
      ) : (
        <ReaderScreen
          speechProvider={speechProvider}
          setSpeechProvider={setSpeechProvider}
          fontSize={fontSize}
          setFontSize={setFontSize}
          photos={photos}
          language={language}
          separator={separator}
          training={training}
          setTraining={setTraining}
          mixed={playMode === 'mixed'}
          rawText={rawText}
          colorMode={colorMode}
          setColorMode={setColorMode}
          wpm={wpm}
          setWpm={setWpm}
          sessionMinutes={sessionMinutes}
          svHint={svHint}
          setSvHint={setSvHint}
          onBack={goBack}
        />
      )}
    </div>
  );
}
