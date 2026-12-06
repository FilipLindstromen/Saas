(function () {
  const { LANGUAGES, parseEntry } = window.SpellWords;
  const { VOCAB } = window.SpellVocab;
  const { makeChallenge } = window.SpellBlanks;
  const { fetchGlosor } = window.SpellGlosor;
  const G = window.SpellGame;
  const P = window.SpellPairs;
  const $ = (id) => document.getElementById(id);

  const VOCAB_LANGS = ['en', 'es'];
  // Every mode is picked on the home screen. Flash, Flerval, Mix and Bento came from LinguaFlash.
  // Two tracks: Lär dig (calm, no score) and Utmaning (scored games). Learn gets more modes later.
  const MODES = {
    flash: { name: 'Flash', icon: '⚡', desc: 'Ett ord i taget', track: 'learn' },
    listen: { name: 'Lyssna', icon: '🎧', desc: 'Hör ordet, välj rätt', track: 'learn' },
    build: { name: 'Bygg ordet', icon: '🧱', desc: 'Lägg bokstäverna i ordning', track: 'learn' },
    memory: { name: 'Memory', icon: '🃏', desc: 'Vänd och hitta paren', track: 'learn' },
    scroll: { name: 'Flöde', icon: '📜', desc: 'Scrolla dig till nya ord', track: 'learn' },
    story: { name: 'Story', icon: '📱', desc: 'Korta stories med omröstning', track: 'learn' },
    voice: { name: 'Säg det', icon: '🎙️', desc: 'Säg ordet högt', track: 'learn' },
    spell: { name: 'Stavning', icon: '✏️', desc: 'Välj rätt stavning', track: 'challenge' },
    vocab: { name: 'Glosor', icon: '📚', desc: 'Fyll i glosan', track: 'challenge' },
    type: { name: 'Skriv', icon: '⌨️', desc: 'Skriv hela ordet · ×2 poäng', track: 'challenge' },
    quiz: { name: 'Flerval', icon: '☑️', desc: 'Välj översättningen', track: 'challenge' },
    mix: { name: 'Mix', icon: '🔀', desc: 'Alla utmaningar i en runda', track: 'challenge' },
    bento: { name: 'Bento', icon: '🍱', desc: 'Matcha bildrutor', track: 'challenge' },
    swipe: { name: 'Svep', icon: '👉', desc: 'Svep åt rätt översättning', track: 'challenge' },
    duel: { name: 'Duell', icon: '🤝', desc: 'Två spelare, en skärm', track: 'challenge' },
  };
  const TRACKS = {
    learn: {
      name: 'Lär dig', desc: 'Utan poäng, i din egen takt.',
      path: 'M2 5h7a3 3 0 013 3v13a2 2 0 00-2-2H2zM22 5h-7a3 3 0 00-3 3v13a2 2 0 012-2h8z',
      eyebrow: 'Välj hur du vill lära dig', title: ['Dags att ', 'lära dig.'], cta: 'Börja lära dig',
    },
    challenge: {
      name: 'Utmaning', desc: 'Poäng, liv och rekord.',
      path: 'M7 4h10v6a5 5 0 01-10 0zM7 6H3v2a4 4 0 004 4M17 6h4v2a4 4 0 01-4 4M12 15v4M8 21h8',
      eyebrow: 'Välj din utmaning', title: ['Dags att ', 'levla upp.'], cta: 'Anta utmaningen',
    },
  };
  // The first choice on the start screen: what to study. Each opens its own page.
  const SUBJECTS = {
    lang: {
      name: 'Språk', desc: 'Glosor och stavning. Dina egna ord eller en övning från Glosor.eu.',
      path: 'M3 5h12M9 3v2M5 5c0 4 3 7 7 8M13 5c-1 4-4 7-9 9M13 21l4-9 4 9M14.5 18h5',
      modes: ['Lär dig', 'Utmaning'],
      open: () => openLanguage(),
    },
    // Plugga text (textmode.js): its own screens, not a list of word modes.
    text: {
      name: 'Plugga text', desc: 'Fota, klistra in, hämta en webbsida eller välj en fil. Snabbläs och testa dig.',
      path: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6',
      modes: ['Snabbläs', 'Bitar', 'Story', 'Svep', 'Flerval', 'Ordna'],
      open: () => window.SpellTextMode.open(),
    },
    // Gångertabellen (timesmode.js): pick tables, four ways to practise.
    math: {
      name: 'Matte', desc: 'Gångertabellen i små bitar: scrolla, svep och tryck.',
      path: 'M4 4l6 6M10 4l-6 6M14 7h6M17 4v6M4 17h6M14 15h6M14 19h6',
      modes: ['Flöde', 'Svep', 'Story', 'Rutnät'],
      open: () => window.SpellTimesMode.open(),
    },
  };
  const modesIn = (track) => Object.keys(MODES).filter((id) => MODES[id].track === track);
  const MODE_PATHS = {
    spell: 'M5 19l3-7L19 1l4 4L12 16zM8 12l4 4M4 22h17',
    vocab: 'M3 4h7l2 3 2-3h7v16h-7l-2 2-2-2H3zM12 7v15',
    flash: 'M14 2L4 14h7l-1 8 10-12h-7z',
    quiz: 'M4 4h16v16H4zM8 12l3 3 6-7',
    mix: 'M3 6h4l10 12h4m-4-4 4 4-4 4M3 18h4L17 6h4m-4-4 4 4-4 4',
    bento: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    listen: 'M3 14v-2a9 9 0 0118 0v2M3 14h3v6H4a1 1 0 01-1-1zM21 14h-3v6h2a1 1 0 001-1z',
    build: 'M3 15h8v6H3zM13 15h8v6h-8zM8 8h8v6H8zM10 3h4v4h-4z',
    memory: 'M4 5h9v14H4zM11 3h9v14',
    type: 'M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10',
    scroll: 'M7 3h10v18H7zM12 7v6M9.5 10.5 12 13l2.5-2.5',
    story: 'M3 3h5M10 3h4M16 3h5M6 7h12v14H6zM10 12h4M10 16h4',
    voice: 'M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zM19 11a7 7 0 01-14 0M12 18v3M8 21h8',
    swipe: 'M8 6h8v12H8zM3 12h3M18 12h3M4.5 10.5 3 12l1.5 1.5M19.5 10.5 21 12l-1.5 1.5',
    duel: 'M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM2 20a6 6 0 0112 0M10 20a6 6 0 0112 0',
  };
  const PAIR_MODES = ['vocab', 'flash', 'quiz', 'mix', 'bento', 'listen', 'build', 'memory', 'type', 'duel', 'scroll', 'swipe', 'story', 'voice']; // use a word list
  const MIN_PAIRS = { quiz: 2, mix: 2, bento: 2, listen: 2, memory: 2, duel: 2, scroll: 2, swipe: 2, story: 2, voice: 1 };
  // These modes put missed and due words first (spaced repetition).
  const ORDERED_MODES = ['quiz', 'listen', 'build', 'memory', 'type', 'scroll', 'swipe', 'mix', 'story', 'voice'];

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
    json(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  };

  const TRAINING = { swedishFirst: true, pairFlash: true, recallGap: false, phraseChunks: false, repeatPairs: true, accelerate: true, photos: false, speech: false };
  // Settings survive reloads. Old saves only had a spelling language.
  const saved = store.json('spellmaster.settings') || {};
  const settings = {
    mode: MODES[saved.mode] ? saved.mode : 'spell',
    spellLang: LANGUAGES[saved.spellLang] ? saved.spellLang : (LANGUAGES[store.get('spellmaster.lang')] ? store.get('spellmaster.lang') : 'sv'),
    vocabLang: VOCAB_LANGS.includes(saved.vocabLang) ? saved.vocabLang : 'en',
    source: ['builtin', 'glosor', 'own'].includes(saved.source) ? saved.source : 'builtin',
    textSize: ['s', 'm', 'l', 'xl'].includes(saved.textSize) ? saved.textSize : 'm',
    timer: ['quick', 'slow', 'off'].includes(saved.timer) ? saved.timer : 'quick',
    session: [1, 2, 3, 4, 5].includes(saved.session) ? saved.session : null, // minutes, null = whole list
    wpm: Number(saved.wpm) >= 100 && Number(saved.wpm) <= 600 ? Number(saved.wpm) : 300,
    colors: ['language', 'word', 'rainbow', 'tint'].includes(saved.colors) ? saved.colors : 'tint',
    svHint: saved.svHint === true,
    voice: saved.voice === 'elevenlabs' ? 'elevenlabs' : 'browser',
    training: Object.fromEntries(Object.entries(TRAINING).map(([k, v]) => [k, typeof saved.training?.[k] === 'boolean' ? saved.training[k] : v])),
  };
  settings.track = TRACKS[saved.track] ? saved.track : MODES[settings.mode].track;
  // The last mode picked in each track, so switching track brings it back.
  settings.modeByTrack = Object.fromEntries(Object.keys(TRACKS).map((t) => {
    const m = saved.modeByTrack?.[t];
    return [t, MODES[m]?.track === t ? m : (MODES[settings.mode].track === t ? settings.mode : modesIn(t)[0])];
  }));
  settings.mode = settings.modeByTrack[settings.track];
  settings.training.repeatPairs = true;
  settings.training.accelerate = true;
  // Seconds per word are multiplied by this; 0 means no timer (and no speed bonus).
  const TIMERS = { quick: { name: 'Snabb', factor: 1 }, slow: { name: 'Lugn', factor: 2 }, off: { name: 'Ingen', factor: 0 } };
  const TEXT_SIZES = { s: 0.85, m: 1, l: 1.2, xl: 1.4 };
  const SIZE_NAMES = { s: 'Liten', m: 'Normal', l: 'Stor', xl: 'Störst' };
  const COLORS = { tint: 'Bakgrund', word: 'Ord', rainbow: 'Regnbåge', language: 'Språk' };
  function applyTextSize() {
    document.documentElement.style.setProperty('--scale', TEXT_SIZES[settings.textSize]);
  }
  applyTextSize();
  const saveSettings = () => store.set('spellmaster.settings', JSON.stringify(settings));
  function cycleTextSize() {
    const keys = Object.keys(TEXT_SIZES);
    settings.textSize = keys[(keys.indexOf(settings.textSize) + 1) % keys.length];
    applyTextSize();
    saveSettings();
    banner('Aa', SIZE_NAMES[settings.textSize]);
  }

  const glosorKey = (lang) => 'spellmaster.glosor.' + lang;
  const ownKey = (lang) => 'spellmaster.own.' + lang;
  const importedList = () => store.json(glosorKey(settings.vocabLang));
  const ownText = () => store.get(ownKey(settings.vocabLang)) || '';
  const isPairMode = () => PAIR_MODES.includes(settings.mode);
  const activeLang = () => (isPairMode() ? settings.vocabLang : settings.spellLang);
  /** The word list for the chosen language and source, as [foreign, Swedish] pairs. */
  function vocabList() {
    if (settings.source === 'glosor') return importedList()?.pairs || [];
    if (settings.source === 'own') return P.parseOwnList(ownText()).pairs;
    return VOCAB[settings.vocabLang];
  }

  // Spelling Swedish keeps the original key so earlier records stay.
  // Records are kept per timer setting; "quick" keeps the original keys.
  function bestKey() {
    const m = settings.mode;
    if (m === 'spell' || m === 'vocab') {
      return (m === 'spell'
        ? 'spellmaster.best.' + settings.spellLang
        : `spellmaster.best.vocab.${settings.vocabLang}.${settings.source}`) +
        (settings.timer === 'quick' ? '' : '.' + settings.timer);
    }
    if (m === 'mix') return `spellmaster.best.mix.${settings.vocabLang}.${settings.source}.${settings.timer}`;
    if (m === 'swipe') return `spellmaster.best.swipe.${settings.vocabLang}.${settings.source}`;
    if (m === 'type') return `spellmaster.best.type.${settings.vocabLang}.${settings.source}.${settings.timer}`;
    if (m === 'quiz' || m === 'bento') return `spellmaster.best.${m}.${settings.vocabLang}.${settings.source}.${settings.session || 'all'}`;
    return null; // Learn modes, Mix and Duell have no record
  }
  const bestScore = (key = bestKey()) => (key ? Number(store.get(key)) || 0 : 0);

  let s = null; // current spelling/vocab game
  let raf = 0;
  let preview = null; // fetched Glosor exercise awaiting confirmation
  let photoJob = null; // photo search in progress

  // ---------- Screens ----------
  function show(id) {
    window.SpellUI?.scrollNext?.cancel();
    document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('is-active', el.id === id));
    document.body.dataset.screen = id;
  }

  function segmented(wrapId, items, current, onPick) {
    const wrap = $(wrapId);
    wrap.innerHTML = '';
    for (const [value, label] of items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(value === current));
      b.className = 'segment' + (value === current ? ' is-on' : '');
      b.textContent = label;
      b.onclick = () => onPick(value);
      wrap.appendChild(b);
    }
  }
  /** Re-render whichever setup screen is showing. */
  function refresh() {
    if (document.body.dataset.screen === 'title-screen') renderTitle();
    else renderHome();
  }
  const pick = (apply) => (v) => { apply(v); saveSettings(); refresh(); };

  /** A big card button: icon, name, description and a small line of modes. */
  function cardButton(cls, data, t, modes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.dataset.track = data;
    b.innerHTML = '<span class="track-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path/></svg></span><strong></strong><small></small><span class="track-modes"></span>';
    b.querySelector('path').setAttribute('d', t.path);
    b.querySelector('strong').textContent = t.name;
    b.querySelector('small').textContent = t.desc;
    b.querySelector('.track-modes').textContent = modes;
    return b;
  }

  // ---------- Start screen: what do you want to study? ----------
  function renderTitle() {
    const wrap = $('subjects');
    wrap.innerHTML = '';
    for (const [id, t] of Object.entries(SUBJECTS)) {
      const b = cardButton('track subject', id, t, t.modes.join(' · '));
      b.setAttribute('aria-label', `${t.name}: ${t.desc} ${t.modes.join(', ')}.`);
      b.onclick = () => { store.set('spellmaster.subject', id); t.open(); };
      wrap.appendChild(b);
    }
    window.SpellMeta?.renderHub();
  }

  /** The language page: language, words, then learning style and mode. */
  function openLanguage() {
    renderHome();
    window.scrollTo(0, 0);
    $('home-title').setAttribute('tabindex', '-1');
    $('home-title').focus({ preventScroll: true });
  }

  /** A note under the word sources when the chosen list is empty. */
  function updateTitleNote() {
    const empty = vocabList().length === 0;
    $('title-note').textContent = !empty ? ''
      : settings.source === 'own' ? 'Skriv in några ordpar för att använda din egen lista.'
        : settings.source === 'glosor' ? 'Hämta en övning från Glosor.eu för att använda den.' : '';
  }

  /** Step 3 on the language page: Lär dig or Utmaning. */
  function renderStyles() {
    const wrap = $('tracks');
    wrap.innerHTML = '';
    for (const [id, t] of Object.entries(TRACKS)) {
      const on = id === settings.track;
      const names = modesIn(id).map((m) => MODES[m].name);
      const b = cardButton('track' + (on ? ' is-on' : ''), id, t, `${names.length} lägen`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(on));
      b.title = names.join(' · ');
      b.setAttribute('aria-label', `${t.name}: ${t.desc} ${names.length} lägen: ${names.join(', ')}.`);
      b.onclick = pick(() => { settings.track = id; settings.mode = settings.modeByTrack[id]; });
      wrap.appendChild(b);
    }
  }

  // ---------- Sheets (dialogs) on the start screen ----------
  function openSheet(id) {
    const d = $(id);
    if (d.open) return;
    d.showModal();
    if (id === 'sheet-today') window.SpellMeta?.renderHub();
  }
  document.querySelectorAll('dialog.sheet').forEach((d) => {
    d.addEventListener('click', (e) => {
      // A click on the backdrop lands on the dialog itself.
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    });
    d.addEventListener('close', () => { if (document.body.dataset.screen === 'title-screen') renderTitle(); });
  });
  $('nav-today').onclick = () => openSheet('sheet-today');
  $('player-chip').onclick = () => openSheet('sheet-today');

  function renderModes() {
    const wrap = $('modes');
    wrap.innerHTML = '';
    const ids = modesIn(settings.track);
    for (const id of ids) {
      const m = MODES[id];
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(id === settings.mode));
      b.className = 'mode' + (id === settings.mode ? ' is-on' : '');
      b.innerHTML = '<span class="mode-icon" aria-hidden="true"></span><strong></strong><small></small>';
      b.dataset.mode = id;
      b.querySelector('.mode-icon').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + MODE_PATHS[id] + '"/></svg>';
      const badge = document.createElement('span');
      badge.className = 'mode-badge';
      badge.textContent = id === settings.mode ? 'VALT ✓' : String(ids.indexOf(id) + 1).padStart(2, '0');
      b.appendChild(badge);
      b.querySelector('strong').textContent = m.name;
      b.querySelector('small').textContent = m.desc;
      b.onclick = pick(() => { settings.mode = id; settings.modeByTrack[settings.track] = id; });
      wrap.appendChild(b);
    }
  }

  const BLURBS = {
    spell: () => 'Ett ord visas med en svår del borttagen. Välj rätt stavning.',
    vocab: () => `Fyll i bokstäverna som saknas i ordet på ${langName()} och lär dig vad det betyder.`,
    flash: () => 'Snabbläsning: svenska och ' + langName() + ' blinkar förbi ett ord i taget. Bara titta och läs.',
    quiz: () => `Ett svenskt ord visas. Välj rätt ord på ${langName()} bland fyra.`,
    mix: () => 'Fyra utmaningar i en runda: Glosor, Flerval, Svep och Skriv i slumpad ordning, fem ord var. Poängen räknas ihop.',
    bento: () => `Hitta bildrutan med ordet på ${langName()} som betyder samma sak som det svenska ordet.`,
    listen: () => `Ordet läses upp på ${langName()}. Välj rätt stavning bland fyra – träna örat och ögat samtidigt.`,
    build: () => `Det svenska ordet visas. Tryck på bokstäverna i rätt ordning och bygg ordet på ${langName()}.`,
    memory: () => 'Vänd två kort i taget och hitta paren: det svenska ordet och översättningen.',
    type: () => `Det svenska ordet visas. Skriv hela ordet på ${langName()} – svårast, så du får dubbla poäng.`,
    scroll: () => 'Scrolla genom nya ord som i ett flöde. Stanna en sekund vid varje ord – flödet släpper dig vidare först när du svarat rätt.',
    swipe: () => `Ett ord på ${langName()} visas. Svep kortet åt det håll där rätt svensk översättning står.`,
    duel: () => 'Två spelare turas om på samma skärm. Tio frågor var – flest poäng vinner.',
    story: () => 'Nya ord som stories: tre ord i taget och sen en omröstning. Tryck för nästa, håll in för att pausa.',
    voice: () => `Det svenska ordet visas. Säg ordet på ${langName()} högt – appen lyssnar och säger om det blev rätt.`,
  };
  const langName = () => LANGUAGES[settings.vocabLang].swedishName.toLowerCase();

  function renderHome() {
    stopPhotos();
    if (MODES[settings.mode].track !== settings.track) settings.mode = settings.modeByTrack[settings.track];
    const mode = settings.mode;
    const pairMode = isPairMode();
    segmented('languages', VOCAB_LANGS.map((c) => [c, `${LANGUAGES[c].flag} ${LANGUAGES[c].swedishName}`]),
      settings.vocabLang, pick((v) => { settings.vocabLang = v; settings.spellLang = v; preview = null; }));
    segmented('sources', [['builtin', 'Inbyggd'], ['glosor', 'Glosor.eu'], ['own', 'Egen lista']], settings.source, pick((v) => { settings.source = v; }));
    renderGlosorPanel();
    renderOwnPanel();
    updateTitleNote();
    renderStyles();
    renderModes();
    document.querySelectorAll('#home-settings [data-for]').forEach((el) => { el.hidden = !el.dataset.for.split(' ').includes(mode); });
    const sourceName = { builtin: 'Inbyggd ordlista', glosor: importedList()?.title || 'Glosor.eu', own: 'Egen ordlista' }[settings.source];
    $('loadout-summary').textContent = pairMode
      ? `${LANGUAGES[settings.vocabLang].flag} ${LANGUAGES[settings.vocabLang].swedishName} · ${sourceName}`
      : `${LANGUAGES[settings.spellLang].flag} Stavning på ${LANGUAGES[settings.spellLang].swedishName.toLowerCase()}`;
    $('sheet-settings-title').textContent = `Inställningar · ${MODES[mode].name}`;

    segmented('spell-langs', Object.keys(LANGUAGES).map((c) => [c, `${LANGUAGES[c].flag} ${LANGUAGES[c].name}`]),
      settings.spellLang, pick((v) => { settings.spellLang = v; }));
    segmented('timers', Object.entries(TIMERS).map(([k, t]) => [k, t.name]), settings.timer, pick((v) => { settings.timer = v; }));
    segmented('sessions', [[null, 'Hela'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5 min']], settings.session, pick((v) => { settings.session = v; }));
    segmented('colors', Object.entries(COLORS), settings.colors, pick((v) => { settings.colors = v; }));
    segmented('voices', [['browser', 'Webbläsare'], ['elevenlabs', 'ElevenLabs']], settings.voice, pick((v) => { settings.voice = v; }));
    segmented('orders', [[true, 'Svenska först'], [false, 'Svenska sist']], settings.training.swedishFirst, pick((v) => { settings.training.swedishFirst = v; }));
    segmented('sizes', Object.keys(TEXT_SIZES).map((k) => [k, 'A']), settings.textSize, pick((v) => { settings.textSize = v; applyTextSize(); }));
    document.querySelectorAll('#sizes .segment').forEach((b, i) => {
      b.style.fontSize = 11 + i * 3 + 'px';
      b.setAttribute('aria-label', SIZE_NAMES[Object.keys(TEXT_SIZES)[i]]);
    });

    $('wpm').value = settings.wpm;
    $('wpm-value').textContent = settings.wpm + ' ord/min';
    const t = settings.training;
    const hintBlocked = hintDisabled();
    setSwitch('t-hint', settings.svHint && !hintBlocked, hintBlocked);
    $('t-hint-note').textContent = 'Svenska står kvar ovanför medan översättningen blinkar.';
    setSwitch('t-speech', t.speech);
    $('speech-row').hidden = !t.speech;
    setSwitch('t-photos', t.photos);
    for (const k of ['pairFlash', 'recallGap', 'phraseChunks']) setSwitch('t-' + k, t[k]);
    const active = ['recallGap', 'phraseChunks'].filter((k) => t[k]).length + (t.swedishFirst ? 0 : 1);
    $('more-count').textContent = active ? `· ${active} på` : '';

    $('selected-mode').textContent = MODES[mode].name;
    $('mode-blurb').textContent = BLURBS[mode]();
    $('best-box').hidden = !bestKey();
    $('best').textContent = bestScore().toLocaleString('sv-SE');
    $('bank-label').textContent = pairMode ? 'Ordpar' : 'Ord i banken';
    $('play').textContent = mode === 'flash' ? 'Starta' : 'Spela';
    updatePlayState();
    show('home');
    window.SpellMeta?.renderHub();
  }

  /** Bank size and whether Play works; also called while typing an own list. */
  function updatePlayState() {
    const count = isPairMode() ? vocabList().length : LANGUAGES[settings.spellLang].words.length;
    $('bank-size').textContent = count;
    const need = MIN_PAIRS[settings.mode] || 1;
    $('play').disabled = count < need;
    $('play-note').textContent = count === 0
      ? (settings.source === 'own' ? 'Skriv in några ordpar under Dina ord först.' : settings.source === 'glosor' ? 'Hämta en övning från Glosor.eu under Dina ord först.' : '')
      : count < need ? `${MODES[settings.mode].name} behöver minst ${need} ordpar.` : '';
  }

  function hintDisabled() {
    return false;
  }
  function setSwitch(id, on, disabled = false) {
    const b = $(id);
    b.setAttribute('aria-checked', String(Boolean(on)));
    b.disabled = disabled;
  }
  $('t-hint').onclick = pick(() => { settings.svHint = !settings.svHint; });
  $('t-speech').onclick = pick(() => { settings.training.speech = !settings.training.speech; });
  $('t-photos').onclick = pick(() => { settings.training.photos = !settings.training.photos; });
  for (const k of ['pairFlash', 'recallGap', 'phraseChunks']) {
    $('t-' + k).onclick = pick(() => { settings.training[k] = !settings.training[k]; });
  }
  $('wpm').oninput = () => {
    settings.wpm = Number($('wpm').value);
    $('wpm-value').textContent = settings.wpm + ' ord/min';
    saveSettings();
  };

  function renderGlosorPanel() {
    const panel = $('glosor-panel');
    panel.hidden = settings.source !== 'glosor';
    if (panel.hidden) return;
    const list = importedList();
    const lang = langName();
    $('glosor-current').innerHTML = '';
    if (list) {
      const p = document.createElement('p');
      p.className = 'glosor-current';
      p.innerHTML = '<span class="label">Aktuell lista</span><strong></strong><span></span>';
      p.querySelector('strong').textContent = list.title;
      p.querySelector('span:last-child').textContent = `${list.pairs.length} ord · ${lang}`;
      $('glosor-current').appendChild(p);
    }
    $('glosor-hint').textContent = `Klistra in en offentlig övning från glosor.eu med ${lang} och svenska.`;
    const box = $('glosor-preview');
    box.hidden = !preview;
    if (!preview) return;
    $('glosor-title').textContent = `${preview.title} · ${preview.pairs.length} ordpar`;
    const rows = $('glosor-rows');
    rows.innerHTML = '';
    for (const pair of preview.pairs.slice(0, 3)) {
      const tr = document.createElement('tr');
      for (const v of pair) { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); }
      rows.appendChild(tr);
    }
    $('glosor-col-label').textContent = `Vilken kolumn är ${lang}?`;
    $('glosor-use').textContent = `Använd ${preview.pairs.length} ord`;
  }

  // ---------- Own word list ----------
  const EXAMPLES = {
    en: 'hus - house\nbil - car\njag bor i ett hus - I live in a house\nhund - dog\nkatt - cat\njag har en hund och en katt - I have a dog and a cat\näpple - apple\nvatten - water',
    es: 'hus - casa\nbil - coche\njag bor i ett hus - vivo en una casa\nhund - perro\nkatt - gato\njag har en hund och en katt - tengo un perro y un gato\näpple - manzana\nvatten - agua',
  };
  function renderOwnPanel() {
    const panel = $('own-panel');
    panel.hidden = settings.source !== 'own';
    if (panel.hidden) return;
    const area = $('own-list');
    if (document.activeElement !== area) area.value = ownText();
    area.placeholder = EXAMPLES[settings.vocabLang].split('\n').slice(0, 3).join('\n');
    $('own-hint').textContent = `Ett ordpar per rad: svenska till vänster, ${langName()} till höger, med " - " emellan. Hela meningar går också bra.`;
    ownStatus();
  }
  function ownStatus() {
    const { pairs, skipped } = P.parseOwnList(ownText());
    $('own-status').textContent = `${pairs.length} ordpar` + (skipped ? ` · ${skipped} rader saknar " - "` : '');
  }
  $('own-list').oninput = () => {
    store.set(ownKey(settings.vocabLang), $('own-list').value);
    ownStatus();
    updateTitleNote();
    updatePlayState();
  };
  $('own-example').onclick = () => {
    store.set(ownKey(settings.vocabLang), EXAMPLES[settings.vocabLang]);
    $('own-list').value = EXAMPLES[settings.vocabLang];
    ownStatus();
    updateTitleNote();
    updatePlayState();
  };

  $('glosor-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('glosor-fetch');
    const status = $('glosor-status');
    status.textContent = 'Hämtar från Glosor.eu…';
    status.classList.remove('is-error');
    btn.disabled = true;
    preview = null;
    try {
      preview = await fetchGlosor($('glosor-url').value);
      // Guess the column: the one with fewer Swedish letters is likely the foreign language.
      const swedishish = (i) => preview.pairs.filter((p) => /[åäö]/i.test(p[i])).length;
      $('glosor-col').value = swedishish(0) > swedishish(1) ? 'second' : 'first';
      status.textContent = '';
    } catch (err) {
      status.textContent = err.message || 'Kunde inte hämta övningen.';
      status.classList.add('is-error');
    } finally {
      btn.disabled = false;
      renderGlosorPanel();
    }
  };

  $('glosor-use').onclick = () => {
    if (!preview) return;
    const foreignFirst = $('glosor-col').value === 'first';
    const pairs = preview.pairs.map((p) => (foreignFirst ? [p[0], p[1]] : [p[1], p[0]]));
    store.set(glosorKey(settings.vocabLang), JSON.stringify({ title: preview.title, url: preview.url, pairs }));
    $('glosor-status').textContent = `${pairs.length} ord importerade.`;
    $('glosor-url').value = '';
    preview = null;
    refresh();
  };

  // ---------- Sound & haptics ----------
  let audio = null;
  // Sound packs from the shop change the waveform, pitch and loudness of every tone.
  const SOUND_PACKS = {
    classic: { type: null, pitch: 1, gain: 1 },
    retro: { type: 'square', pitch: 1, gain: 0.45 },
    soft: { type: 'triangle', pitch: 0.5, gain: 1.3 },
  };
  let packOverride = null;
  function tone(freq, start, dur, type = 'sine', gain = 0.06) {
    try {
      const pack = SOUND_PACKS[packOverride || window.SpellMeta?.sound()] || SOUND_PACKS.classic;
      type = pack.type || type;
      freq *= pack.pitch;
      gain *= pack.gain;
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + start;
      const osc = audio.createOscillator();
      const g = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* audio unavailable */ }
  }
  const sfx = {
    correct() { tone(880, 0, 0.12); tone(1318.5, 0.07, 0.18); },
    wrong() { tone(220, 0, 0.25, 'triangle', 0.08); },
    level() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.08, 0.2)); },
    /** Player level-up, achievements: a longer, brighter run. */
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.09, i === 6 ? 0.5 : 0.18, 'sine', 0.07));
    },
    combo() { tone(1046.5, 0, 0.1); tone(1568, 0.06, 0.16); },
    power() { tone(660, 0, 0.08, 'sine', 0.05); tone(990, 0.05, 0.12, 'sine', 0.05); },
    coin() { tone(988, 0, 0.08); tone(1318.5, 0.07, 0.22); },
    tile() { tone(740, 0, 0.06, 'sine', 0.04); },
    preview(pack) { packOverride = pack; sfx.correct(); packOverride = null; setTimeout(() => { packOverride = pack; sfx.level(); packOverride = null; }, 350); },
  };
  let touched = false;
  window.addEventListener('pointerdown', () => { touched = true; }, { once: true });
  const buzz = (pattern) => { try { if (touched && navigator.vibrate) navigator.vibrate(pattern); } catch { /* ignore */ } };

  function voiceFor(code) {
    if (!('speechSynthesis' in window)) return null;
    const prefix = code.slice(0, 2);
    const voices = speechSynthesis.getVoices();
    return voices.find((v) => v.lang && v.lang.replace('_', '-') === code) ||
      voices.find((v) => v.lang && v.lang.startsWith(prefix)) || null;
  }
  /** Read a word aloud with the browser voice. Returns false when no voice is available. */
  function speak(word, lang = s ? s.lang : activeLang()) {
    const code = LANGUAGES[lang].speech;
    const voice = voiceFor(code);
    if (!voice) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.voice = voice;
    u.lang = code;
    u.rate = 0.9;
    speechSynthesis.speak(u);
    return true;
  }

  // ---------- Starting a mode ----------
  function start() {
    const mode = settings.mode;
    if (mode === 'spell' || mode === 'vocab') return startGame();
    let pairs = P.toPairs(vocabList());
    if (pairs.length < (MIN_PAIRS[mode] || 1)) return renderHome();
    if (ORDERED_MODES.includes(mode)) pairs = window.SpellMeta.order(settings.vocabLang, P.shuffle(pairs), (p) => p.en);
    const run = (photos) => {
      window.SpellMeta.beginRound({ mode });
      window.SpellModes[mode].start({ pairs, photos, lang: settings.vocabLang, settings, ordered: ORDERED_MODES.includes(mode) });
    };
    const wantsPhotos = mode === 'bento' || (mode === 'flash' && settings.training.photos);
    if (wantsPhotos) loadPhotos(pairs, run);
    else run({});
  }

  /** Fetch Pexels photos first; the player can start early with what has been found. */
  function loadPhotos(pairs, run) {
    stopPhotos();
    const job = { controller: new AbortController(), photos: {}, started: false };
    photoJob = job;
    const progress = ({ done, total, found }) => {
      $('photos-count').textContent = `${done} / ${total}`;
      $('photos-bar').max = total || 1;
      $('photos-bar').value = done;
      $('photos-status').textContent = `${found} bilder hittade`;
    };
    progress({ done: 0, total: pairs.length, found: 0 });
    $('photos-error').textContent = '';
    show('photos');
    // job.photos keeps filling up after an early start, so later words still get photos.
    const go = () => { if (job.started || photoJob !== job) return; job.started = true; run(job.photos); };
    $('photos-go').onclick = go;
    window.SpellMedia.preparePhotos(pairs, settings.vocabLang, job.controller.signal, progress, job.photos)
      .then(({ error }) => {
        if (photoJob !== job || job.started) return;
        if (error) $('photos-error').textContent = error;
        else go();
      });
  }
  function stopPhotos() { photoJob?.controller.abort(); photoJob = null; }
  $('photos-back').onclick = renderHome;

  // ---------- Spelling & Glosor game ----------
  function buildQueue(mode = settings.mode) {
    const lang = activeLang();
    if (mode === 'spell') return LANGUAGES[lang].words.map(parseEntry);
    const pairs = vocabList();
    // Wrong options must not spell another word the student knows.
    const avoid = new Set([
      ...pairs.map((p) => p[0].toLowerCase()),
      ...LANGUAGES[lang].words.map((w) => parseEntry(w).word.toLowerCase()),
    ]);
    return pairs
      .map(([word, translation]) => {
        const c = makeChallenge(word, lang, avoid);
        return c && { ...c, translation };
      })
      .filter(Boolean);
  }

  /** opts (used by Mix): { mode, only: foreign words to use, count, keepRound } */
  function startGame(opts = {}) {
    const mode = opts.mode || settings.mode;
    let queue = buildQueue(mode);
    if (opts.only) {
      const only = opts.only.map((w) => w.toLowerCase());
      const picked = queue.filter((c) => only.includes(c.word.toLowerCase()));
      if (picked.length) queue = picked;
    }
    if (!queue.length) {
      renderHome();
      $('play-note').textContent = 'Inga ord i listan gick att göra uppgifter av. Prova Flash eller Flerval.';
      return;
    }
    const lang = activeLang();
    if (!opts.keepRound) window.SpellMeta.beginRound({ mode });
    s = {
      mode,
      lang,
      // Missed and due words come first: spaced repetition.
      queue: window.SpellMeta.order(lang, G.shuffle(queue), (c) => c.word).slice(0, opts.count || Infinity),
      shield: false,
      frozenUntil: 0,
      index: -1,
      score: 0,
      streak: 0,
      bestStreak: 0,
      lives: G.LIVES,
      correct: 0,
      answered: 0,
      missed: [],
      level: 1,
      locked: false,
      timer: settings.timer,
      timeLimit: G.timeForLevel(1),
      timeLeft: 0,
      lastTick: 0,
      paused: false,
    };
    const l = LANGUAGES[s.lang];
    $('card-lang').textContent = `${l.flag} ${l.name}`;
    $('card').classList.toggle('is-vocab', s.mode === 'vocab');
    $('card').classList.remove('is-hot');
    gamePower.reset();
    renderHud();
    show('game');
    next();
  }

  function next() {
    s.index++;
    if (s.index >= s.queue.length || s.lives <= 0) return finish();
    s.current = s.queue[s.index];
    s.choices = G.shuffle(s.current.options);
    s.locked = false;
    s.timeLimit = (G.timeForLevel(s.level) + (s.mode === 'vocab' ? 2 : 0)) * (TIMERS[s.timer].factor || 1);
    s.timeLeft = s.timeLimit;
    s.frozenUntil = 0;
    s.shownAt = performance.now();
    $('speak').hidden = true;
    $('revenge').hidden = !window.SpellMeta.isRevenge(s.lang, s.current.word);
    gamePower.lock(false);
    const t = $('translation');
    // Glosor: the Swedish word is always shown, above the foreign word.
    if (s.current.translation) {
      t.textContent = s.current.translation;
      t.classList.add('is-on');
    } else {
      t.classList.remove('is-on');
      t.textContent = '';
    }

    const card = $('card');
    card.classList.remove('is-correct', 'is-wrong', 'shake', 'enter');
    void card.offsetWidth; // restart entry animation
    card.classList.add('enter');

    renderWord();
    renderOptions();
    startTimer();
  }

  function renderWord(filled, status) {
    const { before, after, word: full } = s.current;
    const word = $('word');
    word.innerHTML = '';
    word.classList.toggle('is-long', full.length > 11);
    // Each space-separated word is one unbreakable chunk, so a phrase only
    // wraps at spaces and the blank never gets split from its word.
    const pieces = [...before.toUpperCase()].concat([null], [...after.toUpperCase()]);
    let chunk = null;
    const newChunk = () => { chunk = document.createElement('span'); chunk.className = 'chunk'; word.appendChild(chunk); };
    for (const p of pieces) {
      if (p === ' ') { word.appendChild(document.createTextNode(' ')); chunk = null; continue; }
      if (!chunk) newChunk();
      if (p === null) {
        const slot = document.createElement('span');
        slot.className = 'slot' + (status ? ' is-' + status : '');
        slot.textContent = filled ? filled.toUpperCase() : '···';
        chunk.appendChild(slot);
      } else if (chunk.lastChild && chunk.lastChild.nodeType === 3) {
        chunk.lastChild.textContent += p;
      } else {
        chunk.appendChild(document.createTextNode(p));
      }
    }
    fitWord();
  }

  /** Shrink the word until its widest chunk fits the card. */
  function fitWord() {
    const word = $('word');
    word.style.fontSize = '';
    const max = word.clientWidth;
    let size = parseFloat(getComputedStyle(word).fontSize);
    const widest = () => Math.max(0, ...[...word.querySelectorAll('.chunk')].map((c) => c.offsetWidth));
    while (max > 0 && widest() > max && size > 14) {
      size *= 0.92;
      word.style.fontSize = size + 'px';
    }
  }
  window.addEventListener('resize', () => { if (s && s.current) fitWord(); });

  function renderOptions() {
    const wrap = $('options');
    wrap.innerHTML = '';
    wrap.style.setProperty('--cols', s.choices.length);
    wrap.dataset.count = s.choices.length;
    s.choices.forEach((opt, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'option';
      b.dataset.value = opt;
      b.innerHTML = `<span class="option-key">${i + 1}</span><span class="option-text"></span>`;
      b.querySelector('.option-text').textContent = opt.toUpperCase();
      b.onclick = () => answer(opt);
      wrap.appendChild(b);
    });
  }

  function renderHud() {
    $('score').textContent = s.score.toLocaleString('sv-SE');
    const mult = G.multiplierFor(s.streak);
    const m = $('mult');
    m.textContent = '×' + mult;
    m.dataset.level = mult;
    $('level').textContent = 'Nivå ' + s.level;
    $('streak').textContent = s.streak >= 2 ? `🔥 ${s.streak} i rad` : '';
    const lives = $('lives');
    lives.innerHTML = '';
    for (let i = 0; i < Math.max(G.LIVES, s.lives); i++) {
      const h = document.createElement('span');
      h.className = 'heart' + (i < s.lives ? '' : ' is-lost');
      h.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.1 0 3.5 1.1 4.3 2.4.8-1.3 2.2-2.4 4.3-2.4 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z" fill="currentColor"/></svg>';
      lives.appendChild(h);
    }
    lives.setAttribute('aria-label', `${s.lives} liv kvar`);
  }

  // ---------- Timer ----------
  function startTimer() {
    cancelAnimationFrame(raf);
    const fill = $('timer');
    $('card').classList.toggle('no-timer', s.timer === 'off');
    if (s.timer === 'off') return;
    s.lastTick = performance.now();
    const tick = (now) => {
      if (!s || s.locked) return;
      const frozen = now < s.frozenUntil;
      if (!s.paused && !frozen) s.timeLeft -= (now - s.lastTick) / 1000;
      s.lastTick = now;
      const frac = Math.max(0, s.timeLeft / s.timeLimit);
      fill.style.transform = `scaleX(${frac})`;
      fill.classList.toggle('is-low', frac < 0.3 && !frozen);
      fill.classList.toggle('is-frozen', frozen);
      if (s.timeLeft <= 0) return answer(null);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  document.addEventListener('visibilitychange', () => {
    if (!s) return;
    s.paused = document.hidden;
    s.lastTick = performance.now();
  });

  // ---------- Answering ----------
  function answer(choice) {
    if (!s || s.locked) return;
    s.locked = true;
    cancelAnimationFrame(raf);
    s.answered++;
    gamePower.lock(true);
    const { answer: right, word, translation } = s.current;
    const ok = choice === right;
    const card = $('card');
    window.SpellMeta.answer({ lang: s.lang, word, ok, ms: performance.now() - s.shownAt });
    // Andra chans: this miss costs neither a life nor the streak.
    const shielded = !ok && s.shield;
    if (shielded) { s.shield = false; renderShield(); }

    document.querySelectorAll('#options .option').forEach((b) => {
      b.disabled = true;
      if (b.dataset.value === right) b.classList.add('is-right');
      else if (b.dataset.value === choice) b.classList.add('is-wrong');
      else b.classList.add('is-dim');
    });

    if (translation) {
      const t = $('translation');
      t.textContent = translation;
      t.classList.add('is-on');
    }

    let delay;
    if (ok) {
      const multiplier = G.multiplierFor(s.streak + 1);
      const gained = G.pointsFor({ multiplier, timeLeftFraction: s.timer === 'off' ? 0 : s.timeLeft / s.timeLimit, level: s.level });
      const prevMult = G.multiplierFor(s.streak);
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      s.correct++;
      s.score += gained;
      renderWord(right, 'correct');
      card.classList.add('is-correct');
      popPoints($('pop'), '+' + gained.toLocaleString('sv-SE'));
      sfx.correct();
      buzz(12);

      const newLevel = G.levelFor(s.correct);
      if (newLevel > s.level) {
        const earnedHeart = G.earnsHeart(s.mode, s.level, newLevel);
        if (earnedHeart) s.lives++;
        s.level = newLevel;
        banner(`Nivå ${s.level}`, earnedHeart ? '+1 hjärta! Ett extra liv.' : s.timer === 'off' ? 'Bra jobbat' : 'Snabbare nu');
        sfx.level();
      } else if (multiplier > prevMult) {
        banner(`×${multiplier}`, multiplier >= 3 ? 'I farten!' : 'Multiplikator');
        sfx.combo();
      }
      bumpMult($('mult'), multiplier > prevMult);
      card.classList.toggle('is-hot', multiplier >= 3);
      delay = translation ? 1500 : 900;
    } else {
      if (!shielded) { s.streak = 0; s.lives--; card.classList.remove('is-hot'); }
      s.missed.push({ word, note: translation || (choice ? 'du valde ' + choice : 'tiden tog slut') });
      renderWord(right, 'wrong');
      card.classList.add('is-wrong', 'shake');
      popPoints($('pop'), shielded ? '🛡 Skyddad!' : choice ? 'Fel' : 'Tiden ute', true);
      sfx.wrong();
      buzz([30, 40, 30]);
      delay = translation ? 2400 : 1900;
    }
    renderHud();
    if (voiceFor(LANGUAGES[s.lang].speech)) { $('speak').hidden = false; speak(word); }
    const game = s;
    // Out of lives or out of words: no next card to scroll to, so go straight to the results.
    if (s.lives <= 0 || s.index + 1 >= s.queue.length) setTimeout(() => { if (s === game) next(); }, delay);
    else window.SpellUI.scrollNext('game', () => { if (s === game) next(); });
  }

  // ---------- Power-ups in Stavning & Glosor ----------
  function renderShield() {
    $('shield').hidden = !(s && s.shield);
  }
  const gamePower = {
    bar: null,
    ensure() {
      this.bar = this.bar || window.SpellMeta.createPowerBar($('powerups'), {
        fifty: () => {
          if (!s || s.locked) return false;
          const wrong = [...document.querySelectorAll('#options .option:not(.is-gone)')].filter((b) => b.dataset.value !== s.current.answer);
          if (!wrong.length) return false;
          G.shuffle(wrong).slice(0, Math.ceil(wrong.length / 2)).forEach((b) => { b.classList.add('is-gone'); b.disabled = true; });
          return true;
        },
        freeze: () => {
          if (!s || s.locked || s.timer === 'off' || performance.now() < s.frozenUntil) return false;
          s.frozenUntil = performance.now() + 5000;
          banner('❄ Frys', 'Klockan står still i 5 sekunder.');
          return true;
        },
        second: () => {
          if (!s || s.shield) return false;
          s.shield = true;
          renderShield();
          return true;
        },
      });
      return this.bar;
    },
    reset() { this.ensure().reset(); renderShield(); },
    lock(on) { this.ensure().lock(on); },
  };

  function popPoints(pop, text, bad) {
    pop.textContent = text;
    pop.className = 'pop' + (bad ? ' is-bad' : '');
    void pop.offsetWidth;
    pop.classList.add('is-on');
  }

  function bumpMult(m, big) {
    m.classList.remove('bump', 'bump-big');
    void m.offsetWidth;
    m.classList.add(big ? 'bump-big' : 'bump');
  }

  let bannerTimer;
  function banner(title, sub) {
    const b = $('banner');
    b.innerHTML = '<strong></strong><span></span>';
    b.querySelector('strong').textContent = title;
    b.querySelector('span').textContent = sub;
    b.classList.remove('is-on');
    void b.offsetWidth;
    b.classList.add('is-on');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.remove('is-on'), 1300);
  }

  // ---------- Results ----------
  function finish() {
    cancelAnimationFrame(raf);
    const g = s;
    s = null;
    showResults({
      score: g.score,
      stats: [
        [g.correct, 'Rätt'],
        [(g.answered ? Math.round((g.correct / g.answered) * 100) : 0) + '%', 'Träffsäkerhet'],
        [g.bestStreak, 'Längsta svit'],
        [g.level, 'Nivå'],
      ],
      missed: g.missed,
    });
  }

  /**
   * Shared results screen. Saves a new record when the mode keeps one, closes the
   * round for XP, quests and achievements, and shows what the round earned.
   * `daily` = { log, correct, answered, lang } for the daily challenge.
   */
  let resultsHook = null; // Mix takes each stage's results and starts the next stage
  function showResults(result) {
    if (resultsHook && resultsHook(result)) return;
    const { score, stats, missed = [], practice = false, daily = null, title, message, modeName, scoreLabel, onAgain, onHome, homeLabel, noRecord } = result;
    const Meta = window.SpellMeta;
    const key = daily ? 'spellmaster.best.daily' : noRecord ? null : bestKey();
    const isBest = Boolean(key) && score > bestScore(key);
    if (isBest) store.set(key, String(score));
    if (daily) Meta.saveDaily({ ...daily, score });
    $('new-best').hidden = !isBest;
    $('result-mode').textContent = (modeName || (daily ? 'Dagens utmaning' : MODES[settings.mode].name)) + ' / Rundan klar';
    $('results-title').textContent = title || (isBest ? 'Nytt high score!' : 'Snyggt spelat!');
    $('result-message').textContent = message || (daily ? 'Kom tillbaka i morgon för nya ord. Dela gärna ditt resultat!'
      : isBest ? 'Du slog ditt rekord. Redo för nästa utmaning?' : 'Varje runda gör dig lite vassare. Kör en till!');
    $('score-label').textContent = scoreLabel || (practice ? 'Ordpar lästa' : 'Din poäng');
    $('share-daily').hidden = !daily;
    $('again').hidden = Boolean(daily);
    $('home-btn').textContent = homeLabel || (daily ? 'Till startskärmen' : 'Välj spelläge');
    $('home-btn').onclick = onHome || (daily ? goTitle : renderHome);
    $('again').onclick = onAgain || start;
    const summary = Meta.inRound() ? Meta.endRound() : null;
    Meta.renderRewards(summary);
    if (isBest && !(summary && summary.levelUp)) setTimeout(() => { Meta.confetti(); sfx.fanfare(); }, 400);

    const wrap = $('stats');
    wrap.innerHTML = '';
    for (const [value, label] of stats) {
      const d = document.createElement('div');
      d.className = 'stat';
      d.innerHTML = '<span class="stat-value"></span><span class="label"></span>';
      d.firstChild.textContent = value;
      d.lastChild.textContent = label;
      wrap.appendChild(d);
    }

    const list = $('review');
    list.innerHTML = '';
    for (const m of missed) {
      const li = document.createElement('li');
      li.innerHTML = '<strong></strong><span></span>';
      li.querySelector('strong').textContent = m.word;
      li.querySelector('span').textContent = m.note;
      list.appendChild(li);
    }
    $('review-wrap').hidden = missed.length === 0;
    $('review-count').textContent = noRecord ? `Se ${missed.length} missade frågor` : `Öva på ${missed.length} missade ord`;

    show('results');
    countUp($('final-score'), score);
    (daily ? $('share-daily') : $('again')).focus();
  }

  function countUp(el, target) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = target.toLocaleString('sv-SE'); return; }
    const t0 = performance.now();
    const dur = Math.min(1200, 300 + target / 10);
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString('sv-SE');
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- Wiring ----------
  /** Back to the start screen, with the last subject focused. */
  function goTitle() {
    stopPhotos();
    show('title-screen');
    renderTitle();
    window.scrollTo(0, 0);
    const last = store.get('spellmaster.subject');
    ($('subjects').querySelector(`[data-track="${last}"]`) || $('subjects').firstElementChild)?.focus();
  }
  $('title-back').onclick = goTitle;
  $('settings-open').onclick = () => openSheet('sheet-settings');
  $('review-wrap').onclick = () => openSheet('sheet-review');
  $('share-daily').onclick = () => window.SpellMeta.shareDaily();
  $('play').onclick = start;
  $('home-btn').onclick = renderHome;
  $('quit').onclick = () => { if (s) { s.locked = true; finish(); } };
  // In-game "Aa" cycles through the sizes.
  $('size-btn').onclick = () => { cycleTextSize(); if (s && s.current) fitWord(); };
  $('speak').onclick = () => { if (s && s.current) speak(s.current.word); };

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea') || document.querySelector('dialog[open]')) return;
    const active = document.querySelector('.screen.is-active').id;
    if (active === 'title-screen' && /^[1-3]$/.test(e.key)) $('subjects').children[Number(e.key) - 1]?.click();
    else if (active === 'home' && e.key === 'Escape') $('title-back').click();
    else if (active === 'game' && s && !s.locked) {
      const n = Number(e.key);
      const btn = $('options').children[n - 1];
      if (n >= 1 && n <= s.choices.length && btn && !btn.disabled) answer(s.choices[n - 1]);
      else if (e.key === 'Escape') $('quit').click();
    } else if (window.SpellModes[active]?.onKey) {
      window.SpellModes[active].onKey(e);
    } else if (e.key === 'Enter' && active === 'results' && !$('again').hidden && !e.target.closest('button, a, summary')) {
      e.preventDefault();
      $('again').click();
    } else if (e.key === 'Enter' && active === 'home' && !$('play').disabled && !e.target.closest('button, a, summary')) {
      e.preventDefault();
      start();
    }
  });

  if ('speechSynthesis' in window) speechSynthesis.getVoices();

  // Shared helpers for the other modes (quiz.js, flash.js, bento.js).
  window.SpellModes = {};
  window.SpellUI = {
    $, show, store, settings, saveSettings, renderHome, showResults, setResultsHook: (fn) => { resultsHook = fn; }, startGame, sfx, buzz, banner, popPoints, bumpMult,
    cycleTextSize, hintDisabled, LANGUAGES, MODES, TIMERS, vocabList, speak, voiceFor, goTitle,
  };
  // Wait for meta.js and the mode files, which load after this one.
  document.addEventListener('DOMContentLoaded', () => {
    show('title-screen');
    renderTitle();
  });
})();
