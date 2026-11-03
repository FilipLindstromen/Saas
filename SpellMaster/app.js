(function () {
  const { LANGUAGES, parseEntry } = window.SpellWords;
  const G = window.SpellGame;
  const $ = (id) => document.getElementById(id);
  const BEST_KEY = 'spellmaster.best.';
  const LANG_KEY = 'spellmaster.lang';

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
  };

  let lang = LANGUAGES[store.get(LANG_KEY)] ? store.get(LANG_KEY) : 'sv';
  let s = null; // current game state
  let raf = 0;

  // ---------- Screens ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('is-active', el.id === id));
  }

  function bestFor(code) { return Number(store.get(BEST_KEY + code)) || 0; }

  function renderHome() {
    const wrap = $('languages');
    wrap.innerHTML = '';
    for (const [code, l] of Object.entries(LANGUAGES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(code === lang));
      b.className = 'segment' + (code === lang ? ' is-on' : '');
      b.textContent = `${l.flag} ${l.name}`;
      b.onclick = () => { lang = code; store.set(LANG_KEY, code); renderHome(); };
      wrap.appendChild(b);
    }
    $('best').textContent = bestFor(lang).toLocaleString('sv-SE');
    $('bank-size').textContent = LANGUAGES[lang].words.length;
    show('home');
  }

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
  const buzz = (pattern) => { try { navigator.vibrate && navigator.vibrate(pattern); } catch { /* ignore */ } };

  function speak(word) {
    if (!('speechSynthesis' in window)) return;
    const code = LANGUAGES[lang].speech;
    const voice = speechSynthesis.getVoices().find((v) => v.lang && v.lang.replace('_', '-').startsWith(code.slice(0, 2)));
    if (!voice) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.voice = voice;
    u.lang = code;
    u.rate = 0.9;
    speechSynthesis.speak(u);
  }
  function hasVoice() {
    if (!('speechSynthesis' in window)) return false;
    const prefix = LANGUAGES[lang].speech.slice(0, 2);
    return speechSynthesis.getVoices().some((v) => v.lang && v.lang.startsWith(prefix));
  }

  // ---------- Game ----------
  function start() {
    const bank = LANGUAGES[lang].words.map(parseEntry);
    s = {
      queue: G.shuffle(bank),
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
      timeLimit: G.timeForLevel(1),
      timeLeft: 0,
      lastTick: 0,
      paused: false,
    };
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
    s.timeLimit = G.timeForLevel(s.level);
    s.timeLeft = s.timeLimit;
    $('speak').hidden = true;

    const card = $('card');
    card.classList.remove('is-correct', 'is-wrong', 'shake');
    card.classList.remove('enter');
    void card.offsetWidth; // restart entry animation
    card.classList.add('enter');

    renderWord();
    renderOptions();
    startTimer();
  }

  function renderWord(filled, status) {
    const { before, after } = s.current;
    const word = $('word');
    word.innerHTML = '';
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
    s.lastTick = performance.now();
    const fill = $('timer');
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
    const { answer: right, word } = s.current;
    const ok = choice === right;
    const card = $('card');

    document.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      if (b.dataset.value === right) b.classList.add('is-right');
      else if (b.dataset.value === choice) b.classList.add('is-wrong');
      else b.classList.add('is-dim');
    });

    let delay;
    if (ok) {
      const multiplier = G.multiplierFor(s.streak + 1);
      const gained = G.pointsFor({ multiplier, timeLeftFraction: s.timeLeft / s.timeLimit, level: s.level });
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
        banner(`Nivå ${s.level}`, 'Snabbare nu');
        sfx.level();
      } else if (multiplier > prevMult) {
        banner(`×${multiplier}`, 'Multiplikator');
      }
      bumpMult(multiplier > prevMult);
      delay = 900;
    } else {
      s.streak = 0;
      s.lives--;
      s.missed.push({ word, choice });
      renderWord(right, 'wrong');
      card.classList.add('is-wrong', 'shake');
      popPoints(choice ? 'Fel' : 'Tiden ute', true);
      sfx.wrong();
      buzz([30, 40, 30]);
      delay = 1900;
    }
    renderHud();
    if (hasVoice()) { $('speak').hidden = false; speak(word); }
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
    b.innerHTML = `<strong></strong><span></span>`;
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
    const prevBest = bestFor(lang);
    const isBest = g.score > prevBest;
    if (isBest) store.set(BEST_KEY + lang, String(g.score));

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
      li.querySelector('span').textContent = m.choice ? 'du valde ' + m.choice : 'tiden tog slut';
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
  $('quit').onclick = () => { if (s) { s.lives = 0; s.locked = true; finish(); } };
  $('speak').onclick = () => { if (s && s.current) speak(s.current.word); };

  document.addEventListener('keydown', (e) => {
    const active = document.querySelector('.screen.is-active').id;
    if (active === 'game' && s && !s.locked) {
      const n = Number(e.key);
      if (n >= 1 && n <= s.choices.length) answer(s.choices[n - 1]);
    } else if (e.key === 'Enter' && (active === 'home' || active === 'results')) {
      e.preventDefault();
      start();
    } else if (e.key === 'Escape' && active === 'game') {
      $('quit').click();
    }
  });

  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};
  renderHome();
})();
