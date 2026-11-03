(function () {
  const { LANGUAGES, parseEntry } = window.SpellWords;
  const { VOCAB } = window.SpellVocab;
  const { makeChallenge } = window.SpellBlanks;
  const { fetchGlosor } = window.SpellGlosor;
  const G = window.SpellGame;
  const $ = (id) => document.getElementById(id);

  const VOCAB_LANGS = ['en', 'es'];
  const MODES = { spell: 'Stavning', vocab: 'Glosor' };

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
    json(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  };

  // Settings survive reloads. Old saves only had a spelling language.
  const saved = store.json('spellmaster.settings') || {};
  const settings = {
    mode: MODES[saved.mode] ? saved.mode : 'spell',
    spellLang: LANGUAGES[saved.spellLang] ? saved.spellLang : (LANGUAGES[store.get('spellmaster.lang')] ? store.get('spellmaster.lang') : 'sv'),
    vocabLang: VOCAB_LANGS.includes(saved.vocabLang) ? saved.vocabLang : 'en',
    source: saved.source === 'glosor' ? 'glosor' : 'builtin',
    textSize: ['s', 'm', 'l', 'xl'].includes(saved.textSize) ? saved.textSize : 'm',
    timer: ['quick', 'slow', 'off'].includes(saved.timer) ? saved.timer : 'quick',
  };
  // Seconds per word are multiplied by this; 0 means no timer (and no speed bonus).
  const TIMERS = { quick: { name: 'Snabb', factor: 1 }, slow: { name: 'Lugn', factor: 2 }, off: { name: 'Ingen', factor: 0 } };
  const TEXT_SIZES = { s: 0.85, m: 1, l: 1.2, xl: 1.4 };
  const SIZE_NAMES = { s: 'Liten', m: 'Normal', l: 'Stor', xl: 'Störst' };
  function applyTextSize() {
    document.documentElement.style.setProperty('--scale', TEXT_SIZES[settings.textSize]);
  }
  applyTextSize();
  const saveSettings = () => store.set('spellmaster.settings', JSON.stringify(settings));

  const glosorKey = (lang) => 'spellmaster.glosor.' + lang;
  const importedList = () => store.json(glosorKey(settings.vocabLang));
  const activeLang = () => (settings.mode === 'spell' ? settings.spellLang : settings.vocabLang);
  // Spelling Swedish keeps the original key so earlier records stay.
  // Records are kept per timer setting; "quick" keeps the original keys.
  const bestKey = () => (settings.mode === 'spell'
    ? 'spellmaster.best.' + settings.spellLang
    : `spellmaster.best.vocab.${settings.vocabLang}.${settings.source}`) +
    (settings.timer === 'quick' ? '' : '.' + settings.timer);
  const bestScore = () => Number(store.get(bestKey())) || 0;

  let s = null; // current game
  let raf = 0;
  let preview = null; // fetched Glosor exercise awaiting confirmation

  // ---------- Screens ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('is-active', el.id === id));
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

  function listForHome() {
    if (settings.mode === 'spell') return LANGUAGES[settings.spellLang].words;
    if (settings.source === 'glosor') return importedList()?.pairs || [];
    return VOCAB[settings.vocabLang];
  }

  function renderHome() {
    const vocab = settings.mode === 'vocab';
    segmented('modes', Object.entries(MODES), settings.mode, (v) => { settings.mode = v; saveSettings(); renderHome(); });

    const langs = vocab ? VOCAB_LANGS : Object.keys(LANGUAGES);
    segmented('languages', langs.map((c) => [c, `${LANGUAGES[c].flag} ${vocab ? LANGUAGES[c].swedishName : LANGUAGES[c].name}`]),
      activeLang(), (v) => {
        if (vocab) settings.vocabLang = v; else settings.spellLang = v;
        preview = null;
        saveSettings(); renderHome();
      });

    segmented('timers', Object.entries(TIMERS).map(([k, t]) => [k, t.name]), settings.timer, (v) => {
      settings.timer = v; saveSettings(); renderHome();
    });
    $('how-2').textContent = settings.timer === 'off'
      ? 'Ingen tidsgräns – ta den tid du behöver.'
      : 'Svara snabbt för bonuspoäng.';
    segmented('sizes', Object.keys(TEXT_SIZES).map((k) => [k, 'A']), settings.textSize, (v) => {
      settings.textSize = v; applyTextSize(); saveSettings(); renderHome();
    });
    document.querySelectorAll('#sizes .segment').forEach((b, i) => {
      b.style.fontSize = 11 + i * 3 + 'px';
      b.setAttribute('aria-label', SIZE_NAMES[Object.keys(TEXT_SIZES)[i]]);
    });

    $('vocab-options').hidden = !vocab;
    segmented('sources', [['builtin', 'Inbyggd lista'], ['glosor', 'Glosor.eu']], settings.source,
      (v) => { settings.source = v; saveSettings(); renderHome(); });
    renderGlosorPanel();

    $('mode-blurb').textContent = vocab
      ? `Fyll i ordet på ${LANGUAGES[settings.vocabLang].swedishName.toLowerCase()} och lär dig vad det betyder.`
      : 'Välj rätt stavning för den saknade delen.';
    $('best').textContent = bestScore().toLocaleString('sv-SE');
    $('bank-size').textContent = listForHome().length;
    $('bank-label').textContent = vocab ? 'Glosor' : 'Ord i banken';
    $('how-1').textContent = vocab
      ? 'Välj bokstäverna som saknas – sedan visas den svenska översättningen.'
      : 'Välj rätt stavning för den saknade delen.';
    $('play').disabled = listForHome().length === 0;
    show('home');
  }

  function renderGlosorPanel() {
    const panel = $('glosor-panel');
    panel.hidden = settings.mode !== 'vocab' || settings.source !== 'glosor';
    if (panel.hidden) return;
    const list = importedList();
    const lang = LANGUAGES[settings.vocabLang].swedishName.toLowerCase();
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
    renderHome();
  };

  // ---------- Sound & haptics ----------
  let audio = null;
  function tone(freq, start, dur, type = 'sine', gain = 0.06) {
    try {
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
  function speak(word) {
    const code = LANGUAGES[s ? s.lang : activeLang()].speech;
    const voice = voiceFor(code);
    if (!voice) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.voice = voice;
    u.lang = code;
    u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  // ---------- Game ----------
  function buildQueue() {
    const lang = activeLang();
    if (settings.mode === 'spell') return LANGUAGES[lang].words.map(parseEntry);
    const pairs = settings.source === 'glosor' ? importedList()?.pairs || [] : VOCAB[lang];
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

  function start() {
    const queue = buildQueue();
    if (!queue.length) return renderHome();
    s = {
      mode: settings.mode,
      lang: activeLang(),
      queue: G.shuffle(queue),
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
    $('card-lang').textContent = `${l.flag} ${s.mode === 'vocab' ? l.swedishName : l.name}`;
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
    $('speak').hidden = true;
    $('translation').classList.remove('is-on');
    $('translation').textContent = '';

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
    const part = (text) => { const span = document.createElement('span'); span.textContent = text.toUpperCase(); return span; };
    if (before) word.appendChild(part(before));
    const slot = document.createElement('span');
    slot.className = 'slot' + (status ? ' is-' + status : '');
    slot.textContent = filled ? filled.toUpperCase() : '···';
    word.appendChild(slot);
    if (after) word.appendChild(part(after));
  }

  function renderOptions() {
    const wrap = $('options');
    wrap.innerHTML = '';
    wrap.style.setProperty('--cols', s.choices.length);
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
    for (let i = 0; i < G.LIVES; i++) {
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
      if (!s.paused) s.timeLeft -= (now - s.lastTick) / 1000;
      s.lastTick = now;
      const frac = Math.max(0, s.timeLeft / s.timeLimit);
      fill.style.transform = `scaleX(${frac})`;
      fill.classList.toggle('is-low', frac < 0.3);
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
    const { answer: right, word, translation } = s.current;
    const ok = choice === right;
    const card = $('card');

    document.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      if (b.dataset.value === right) b.classList.add('is-right');
      else if (b.dataset.value === choice) b.classList.add('is-wrong');
      else b.classList.add('is-dim');
    });

    if (translation) {
      const t = $('translation');
      t.textContent = `🇸🇪 ${translation}`;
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
      popPoints('+' + gained.toLocaleString('sv-SE'));
      sfx.correct();
      buzz(12);

      const newLevel = G.levelFor(s.correct);
      if (newLevel > s.level) {
        s.level = newLevel;
        banner(`Nivå ${s.level}`, s.timer === 'off' ? 'Bra jobbat' : 'Snabbare nu');
        sfx.level();
      } else if (multiplier > prevMult) {
        banner(`×${multiplier}`, 'Multiplikator');
      }
      bumpMult(multiplier > prevMult);
      delay = translation ? 1500 : 900;
    } else {
      s.streak = 0;
      s.lives--;
      s.missed.push({ word, choice, translation });
      renderWord(right, 'wrong');
      card.classList.add('is-wrong', 'shake');
      popPoints(choice ? 'Fel' : 'Tiden ute', true);
      sfx.wrong();
      buzz([30, 40, 30]);
      delay = translation ? 2400 : 1900;
    }
    renderHud();
    if (voiceFor(LANGUAGES[s.lang].speech)) { $('speak').hidden = false; speak(word); }
    const game = s;
    setTimeout(() => { if (s === game) next(); }, delay);
  }

  function popPoints(text, bad) {
    const pop = $('pop');
    pop.textContent = text;
    pop.className = 'pop' + (bad ? ' is-bad' : '');
    void pop.offsetWidth;
    pop.classList.add('is-on');
  }

  function bumpMult(big) {
    const m = $('mult');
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
    const isBest = g.score > bestScore();
    if (isBest) store.set(bestKey(), String(g.score));

    $('new-best').hidden = !isBest;
    $('stat-correct').textContent = g.correct;
    $('stat-accuracy').textContent = (g.answered ? Math.round((g.correct / g.answered) * 100) : 0) + '%';
    $('stat-streak').textContent = g.bestStreak;
    $('stat-level').textContent = g.level;

    const list = $('review');
    list.innerHTML = '';
    for (const m of g.missed) {
      const li = document.createElement('li');
      li.innerHTML = '<strong></strong><span></span>';
      li.querySelector('strong').textContent = m.word;
      li.querySelector('span').textContent = m.translation || (m.choice ? 'du valde ' + m.choice : 'tiden tog slut');
      list.appendChild(li);
    }
    $('review-wrap').hidden = g.missed.length === 0;

    show('results');
    countUp($('final-score'), g.score);
  }

  function countUp(el, target) {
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
  $('play').onclick = start;
  $('again').onclick = start;
  $('home-btn').onclick = renderHome;
  $('quit').onclick = () => { if (s) { s.locked = true; finish(); } };
  // In-game "Aa" cycles through the sizes.
  $('size-btn').onclick = () => {
    const keys = Object.keys(TEXT_SIZES);
    settings.textSize = keys[(keys.indexOf(settings.textSize) + 1) % keys.length];
    applyTextSize();
    saveSettings();
    banner('Aa', SIZE_NAMES[settings.textSize]);
  };
  $('speak').onclick = () => { if (s && s.current) speak(s.current.word); };

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    const active = document.querySelector('.screen.is-active').id;
    if (active === 'game' && s && !s.locked) {
      const n = Number(e.key);
      if (n >= 1 && n <= s.choices.length) answer(s.choices[n - 1]);
      else if (e.key === 'Escape') $('quit').click();
    } else if (e.key === 'Enter' && (active === 'home' || active === 'results') && !$('play').disabled) {
      e.preventDefault();
      start();
    }
  });

  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  renderHome();
})();
