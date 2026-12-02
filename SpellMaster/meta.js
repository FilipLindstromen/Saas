/*
 * The meta game around the rounds: XP and player level, coins, word mastery,
 * daily streak, quests, achievements, sticker album, shop, power-ups and the
 * daily challenge. Rules live in progress.js; this file keeps the saved state
 * and draws the hub, the reward summary and the trophy/album/shop screens.
 */
(function () {
  const R = window.SpellProgress;
  const P = window.SpellPairs;
  const UI = window.SpellUI;
  const { $, store } = UI;
  const { VOCAB } = window.SpellVocab;
  const KEY = 'spellmaster.meta';
  const today = () => R.dayString(new Date());
  const fmt = (n) => Number(n).toLocaleString('sv-SE');
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Saved state ----------
  const fresh = () => ({
    xp: 0, coins: 0, streak: {}, words: {}, achievements: {},
    quests: { day: null, list: [] },
    owned: { theme: ['classic'], sound: ['classic'] }, theme: 'classic', sound: 'classic',
    powerups: { fifty: 3, freeze: 3, second: 3 }, giftDay: today(),
    daily: {}, stats: { rounds: 0, mastered: 0, purchases: 0, modes: {} }, albumClaimed: [],
  });
  function load() {
    const d = fresh();
    const s = store.json(KEY);
    if (!s || typeof s !== 'object') return d;
    return {
      ...d, ...s,
      owned: { ...d.owned, ...s.owned },
      powerups: { ...d.powerups, ...s.powerups },
      stats: { ...d.stats, ...s.stats, modes: { ...(s.stats && s.stats.modes) } },
      quests: s.quests && Array.isArray(s.quests.list) ? s.quests : d.quests,
      albumClaimed: Array.isArray(s.albumClaimed) ? s.albumClaimed : [],
    };
  }
  let state = load();
  const save = () => store.set(KEY, JSON.stringify(state));

  /** New quests each day, and one free power-up of each kind (up to 9). */
  function ensureToday() {
    const d = today();
    if (state.quests.day !== d) state.quests = { day: d, list: R.questsFor(d) };
    if (state.giftDay !== d) {
      state.giftDay = d;
      for (const k of Object.keys(state.powerups)) state.powerups[k] = Math.min(9, state.powerups[k] + 1);
    }
  }
  ensureToday();
  save();

  // ---------- Shop catalogue ----------
  const SHOP = {
    theme: [
      { id: 'classic', name: 'Klassisk', price: 0, desc: 'Lila och lime, som vanligt.' },
      { id: 'neon', name: 'Neon', price: 150, desc: 'Glödande kanter i mörkret.' },
      { id: 'paper', name: 'Papper', price: 150, desc: 'Lugna, ljusa kort som i ett anteckningsblock.' },
      { id: 'space', name: 'Rymd', price: 250, desc: 'Spela bland stjärnorna.' },
    ],
    sound: [
      { id: 'classic', name: 'Klassiskt', price: 0, desc: 'Rena, glada toner.' },
      { id: 'retro', name: '8-bit', price: 100, desc: 'Pip som från en gammal konsol.' },
      { id: 'soft', name: 'Mjukt', price: 100, desc: 'Lägre och lugnare ljud.' },
    ],
    power: [
      { id: 'fifty', name: '50/50', icon: '½', price: 40, desc: 'Tar bort hälften av de fel svaren.' },
      { id: 'freeze', name: 'Frys', icon: '❄', price: 40, desc: 'Stoppar klockan i 5 sekunder.' },
      { id: 'second', name: 'Andra chans', icon: '🛡', price: 60, desc: 'Nästa fel kostar varken liv eller svit.' },
    ],
  };
  const POWER = Object.fromEntries(SHOP.power.map((p) => [p.id, p]));
  const applyTheme = () => { document.documentElement.dataset.theme = state.theme; };
  applyTheme();

  // ---------- Words ----------
  const recOf = (lang, word) => state.words[R.wordKey(lang, word)];
  const isRevenge = (lang, word) => Boolean(recOf(lang, word)?.lastWrong);
  /** Missed and due words first: the core of the spaced repetition. */
  const order = (lang, items, wordOf) => R.prioritize(items, (item) => recOf(lang, wordOf(item)), Date.now());
  const masteredCount = () => Object.values(state.words).filter((r) => R.stateOf(r) === 'mastered').length;
  function listMastery(lang, list) {
    const keys = [...new Set(list.map(([foreign]) => R.wordKey(lang, foreign)))];
    const counts = R.masteryCounts(keys, state.words);
    const now = Date.now();
    counts.due = keys.filter((k) => { const r = state.words[k]; return r && (r.lastWrong || (r.box >= 2 && now >= r.due)); }).length;
    return counts;
  }

  // ---------- Rounds ----------
  let round = null;
  function beginRound({ mode, daily = false }) {
    round = {
      mode, daily, track: UI.MODES[mode]?.track || 'challenge',
      correct: 0, answered: 0, streak: 0, bestStreak: 0, fast: 0, seen: 0, seenNew: 0, stickers: [],
    };
  }
  /** One answer. `lang`/`word` update mastery; duels don't, since two people share the device. */
  function answer({ lang, word, ok, ms }) {
    if (!round) return;
    round.answered++;
    if (ok) {
      round.correct++;
      round.streak++;
      round.bestStreak = Math.max(round.bestStreak, round.streak);
      if (ms != null && ms < 2000) round.fast++;
    } else {
      round.streak = 0;
    }
    if (!lang || !word || round.mode === 'duel') return;
    const k = R.wordKey(lang, word);
    const before = R.stateOf(state.words[k]);
    state.words[k] = R.recordAnswer(state.words[k], ok, Date.now());
    if (before === 'new') round.seenNew++;
    if (before !== 'mastered' && R.stateOf(state.words[k]) === 'mastered') round.stickers.push(word);
    save();
  }
  function seen({ lang, word }) {
    if (!round || !lang || !word) return;
    const k = R.wordKey(lang, word);
    if (!state.words[k]) { state.words[k] = R.recordSeen(null); round.seenNew++; }
    round.seen++;
    save();
  }

  // ---------- Album ----------
  const STICKER_EMOJI = ['🦊', '🐙', '🦉', '🐢', '🦋', '🐳', '🌵', '🍉', '🍄', '🌈', '🚀', '🎈', '🪁', '🎸', '🧩', '🍩', '🌻', '🐝', '🦄', '🐧', '⚓', '🎲', '🍒', '🦕'];
  const PAGE = 12;
  const ALBUM_BONUS = 100;
  function albumPages(lang) {
    const pages = [];
    const words = VOCAB[lang] || [];
    for (let i = 0; i < words.length; i += PAGE) pages.push({ id: `${lang}:${i / PAGE}`, words: words.slice(i, i + PAGE) });
    return pages;
  }
  const pageDone = (lang, page) => page.words.every(([w]) => R.stateOf(recOf(lang, w)) === 'mastered');
  /** Pay out pages that just got full. */
  function claimAlbumPages() {
    let pages = 0;
    for (const lang of Object.keys(VOCAB)) {
      for (const page of albumPages(lang)) {
        if (!state.albumClaimed.includes(page.id) && pageDone(lang, page)) { state.albumClaimed.push(page.id); pages++; }
      }
    }
    return { pages, coins: pages * ALBUM_BONUS };
  }

  function awardAchievements(r) {
    const ctx = { hour: new Date().getHours(), allModes: Object.keys(UI.MODES) };
    const got = R.newAchievements(state, r, ctx);
    for (const a of got) state.achievements[a.id] = Date.now();
    state.coins += got.length * R.ACHIEVEMENT_COINS;
    return got;
  }

  /** Close the round: XP, coins, streak, quests, achievements. Returns what to show on the results screen. */
  function endRound() {
    ensureToday();
    const r = round;
    round = null;
    // A round quit before anything happened earns nothing and doesn't keep the streak.
    if (!r || (!r.answered && !r.seen)) return null;
    const before = R.levelInfo(state.xp);
    let xp = R.xpForRound(r);
    state.stats.rounds++;
    state.stats.modes[r.mode] = (state.stats.modes[r.mode] || 0) + 1;
    const streak = R.touchStreak(state.streak, today());
    state.streak = streak.streak;
    const perfect = r.answered >= 5 && r.correct === r.answered ? 1 : 0;
    const qp = R.questProgress(state.quests.list, {
      bestStreak: r.bestStreak, seenNew: r.seenNew, rounds: 1, correct: r.correct, perfect, xp, fast: r.fast,
      learnRounds: r.track === 'learn' ? 1 : 0,
    });
    state.quests.list = qp.quests;
    xp += qp.completed.length * R.QUEST_REWARD.xp;
    let coins = R.coinsForXp(xp) + qp.completed.length * R.QUEST_REWARD.coins;
    state.xp += xp;
    state.stats.mastered = masteredCount();
    const album = claimAlbumPages();
    coins += album.coins;
    state.coins += coins;
    const achievements = awardAchievements(r);
    coins += achievements.length * R.ACHIEVEMENT_COINS;
    save();
    return {
      xp, coins, before, after: R.levelInfo(state.xp), achievements, quests: qp.completed,
      stickers: r.stickers, streak: streak.events, streakCount: state.streak.count, albumPages: album.pages,
    };
  }

  // ---------- Juice: confetti and fanfare ----------
  function confetti(amount = 140) {
    if (reducedMotion()) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'confetti';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const colors = ['#b8f26d', '#c5a7ff', '#ffda79', '#77d9e7', '#f6a8de', '#ffa78b'];
    const bits = Array.from({ length: amount }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.4, y: innerHeight * 0.35,
      vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3, w: 6 + Math.random() * 6, h: 8 + Math.random() * 8,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));
    const t0 = performance.now();
    const step = (now) => {
      const t = now - t0;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const b of bits) {
        b.vy += 0.45; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t / 2200);
        ctx.translate(b.x, b.y);
        ctx.rotate(b.r);
        ctx.fillStyle = b.c;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
      if (t < 2200) requestAnimationFrame(step); else canvas.remove();
    };
    requestAnimationFrame(step);
  }

  // ---------- Results: what this round earned ----------
  function renderRewards(sum) {
    const wrap = $('round-rewards');
    wrap.innerHTML = '';
    if (!sum) { wrap.hidden = true; return; }
    wrap.hidden = false;
    const head = document.createElement('div');
    head.className = 'reward-head';
    head.innerHTML = '<span class="reward-level"></span><div class="xp-track"><i></i></div><span class="reward-gain"></span>';
    head.querySelector('.reward-level').textContent = `Nivå ${sum.after.level} · ${sum.after.title}`;
    head.querySelector('.reward-gain').textContent = `+${fmt(sum.xp)} XP · +${fmt(sum.coins)} 🪙`;
    wrap.appendChild(head);
    const fill = head.querySelector('.xp-track i');
    const start = sum.levelUp ? 0 : sum.before.into / sum.before.need;
    fill.style.transform = `scaleX(${start})`;
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transform = `scaleX(${sum.after.into / sum.after.need})`; }));

    const chips = [];
    if (sum.levelUp) chips.push(['up', `⬆ Ny nivå: ${sum.after.level}!`]);
    if (sum.streak.extended) chips.push(['streak', `🔥 ${sum.streakCount} ${sum.streakCount === 1 ? 'dag' : 'dagar'} i rad`]);
    if (sum.streak.usedFreezes) chips.push(['streak', `❄ Sviten räddades av ${sum.streak.usedFreezes} frysning`]);
    if (sum.streak.earnedFreeze) chips.push(['streak', '❄ Ny frysning för sviten']);
    for (const q of sum.quests) chips.push(['quest', `✓ Uppdrag: ${q.text}`]);
    for (const a of sum.achievements) chips.push(['ach', `${a.icon} ${a.name}`]);
    if (sum.stickers.length) chips.push(['sticker', `📒 ${sum.stickers.length} ${sum.stickers.length === 1 ? 'nytt klistermärke' : 'nya klistermärken'}`]);
    if (sum.albumPages) chips.push(['sticker', `📒 Full albumsida! +${ALBUM_BONUS * sum.albumPages} 🪙`]);
    if (chips.length) {
      const list = document.createElement('div');
      list.className = 'reward-chips';
      for (const [kind, text] of chips) {
        const c = document.createElement('span');
        c.className = 'reward-chip is-' + kind;
        c.textContent = text;
        list.appendChild(c);
      }
      wrap.appendChild(list);
    }
    if (sum.levelUp || sum.achievements.length || sum.albumPages) {
      setTimeout(() => { confetti(); UI.sfx.fanfare(); }, 350);
    }
  }

  // ---------- Power-ups ----------
  const PER_ROUND = 2;
  /**
   * A row of power-up buttons. `handlers[id]()` applies the effect and returns
   * true if it did something; only then is one used up.
   */
  function createPowerBar(el, handlers) {
    let used = {};
    let locked = false;
    function render() {
      el.innerHTML = '';
      for (const p of SHOP.power) {
        if (!handlers[p.id]) continue;
        const left = state.powerups[p.id] || 0;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'power';
        b.dataset.power = p.id;
        b.disabled = locked || left <= 0 || (used[p.id] || 0) >= PER_ROUND;
        b.title = p.desc;
        b.setAttribute('aria-label', `${p.name}: ${p.desc} ${left} kvar.`);
        b.innerHTML = '<span class="power-icon" aria-hidden="true"></span><span class="power-name"></span><span class="power-count"></span>';
        b.querySelector('.power-icon').textContent = p.icon;
        b.querySelector('.power-name').textContent = p.name;
        b.querySelector('.power-count').textContent = left;
        b.onclick = () => {
          if (b.disabled || !handlers[p.id]()) return;
          state.powerups[p.id]--;
          used[p.id] = (used[p.id] || 0) + 1;
          save();
          UI.sfx.power();
          render();
        };
        el.appendChild(b);
      }
    }
    return {
      reset() { used = {}; locked = false; render(); },
      lock(on) { locked = on; render(); },
      render,
    };
  }

  // ---------- Daily challenge ----------
  const dailyId = () => today();
  const dailyResult = () => state.daily[dailyId()];
  function dailyPairs(lang) {
    return P.toPairs(R.seededShuffle(VOCAB[lang], `daily:${dailyId()}:${lang}`));
  }
  function startDaily() {
    if (dailyResult()) return;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    const lang = UI.settings.vocabLang;
    beginRound({ mode: 'quiz', daily: true });
    window.SpellModes.quiz.start({ pairs: dailyPairs(lang), lang, settings: UI.settings, ordered: true, daily: true });
  }
  function saveDaily({ score, correct, answered, log, lang }) {
    state.daily[dailyId()] = { score, correct, answered, log, lang };
    // Keep the last 30 days only.
    const days = Object.keys(state.daily).sort();
    for (const d of days.slice(0, Math.max(0, days.length - 30))) delete state.daily[d];
    save();
  }
  function shareText(d = dailyResult()) {
    if (!d) return '';
    const L = UI.LANGUAGES[d.lang];
    const grid = d.log.slice(0, 20).map((ok) => (ok ? '🟩' : '🟥')).join('');
    const date = new Date().toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });
    return `Spell Master · Dagens utmaning ${date} ${L ? L.flag : ''}\n${grid}\n${d.correct} rätt · ${fmt(d.score)} poäng`;
  }
  async function shareDaily() {
    const text = shareText();
    if (!text) return;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      UI.banner('Kopierat!', 'Klistra in resultatet var du vill.');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      UI.banner('Kunde inte dela', 'Kopiera texten för hand.');
    }
  }

  // ---------- Hub on the start screen ----------
  function renderChip() {
    const info = R.levelInfo(state.xp);
    const streak = R.currentStreak(state.streak, today());
    const chip = $('player-chip');
    chip.innerHTML = `
      <span class="chip-level" aria-hidden="true"></span>
      <span class="chip-main"><strong></strong><span class="xp-track"><i></i></span></span>
      <span class="chip-stat" data-k="coins"></span>
      <span class="chip-stat" data-k="streak"></span>`;
    chip.querySelector('.chip-level').textContent = info.level;
    chip.querySelector('strong').textContent = `Nivå ${info.level} · ${info.title}`;
    chip.querySelector('.xp-track i').style.transform = `scaleX(${info.into / info.need})`;
    chip.querySelector('[data-k=coins]').textContent = `🪙 ${fmt(state.coins)}`;
    const s = chip.querySelector('[data-k=streak]');
    s.textContent = `🔥 ${streak}` + (state.streak.freezes ? ` · ❄ ${state.streak.freezes}` : '');
    s.classList.toggle('is-cold', streak === 0);
    chip.setAttribute('aria-label', `Nivå ${info.level}, ${info.title}. ${info.into} av ${info.need} XP till nästa nivå. ${state.coins} mynt. ${streak} dagar i rad.`);
  }

  function renderHub() {
    ensureToday();
    renderChip();
    const lang = UI.settings.vocabLang;
    const L = UI.LANGUAGES[lang];

    // Daily challenge
    const d = dailyResult();
    const daily = $('hub-daily');
    daily.innerHTML = '<span class="hub-kicker">Dagens utmaning</span><strong></strong><p></p><div class="hub-actions"></div>';
    const actions = daily.querySelector('.hub-actions');
    if (d) {
      daily.querySelector('strong').textContent = `${fmt(d.score)} poäng`;
      daily.querySelector('p').textContent = `${d.correct} rätt idag. Ny utmaning i morgon.`;
      const grid = document.createElement('div');
      grid.className = 'daily-grid';
      grid.textContent = d.log.slice(0, 20).map((ok) => (ok ? '🟩' : '🟥')).join('');
      daily.insertBefore(grid, actions);
      actions.appendChild(button('Dela resultat', 'btn-small', shareDaily));
    } else {
      daily.querySelector('strong').textContent = `60 sekunder ${L.flag}`;
      daily.querySelector('p').textContent = 'Samma ord för alla idag. Ett försök – gör det räknas!';
      actions.appendChild(button('Spela dagens', 'btn-small', startDaily));
    }

    // Quests
    const quests = $('hub-quests');
    quests.innerHTML = '<span class="hub-kicker">Dagens uppdrag</span><ul class="quest-list"></ul>';
    for (const q of state.quests.list) {
      const li = document.createElement('li');
      li.className = 'quest' + (q.done ? ' is-done' : '');
      li.innerHTML = '<span class="quest-check" aria-hidden="true"></span><span class="quest-text"></span><span class="quest-bar"><i></i></span><span class="quest-num"></span>';
      li.querySelector('.quest-check').textContent = q.done ? '✓' : '';
      li.querySelector('.quest-text').textContent = q.text;
      li.querySelector('.quest-bar i').style.transform = `scaleX(${q.progress / q.goal})`;
      li.querySelector('.quest-num').textContent = q.done ? `+${R.QUEST_REWARD.coins} 🪙` : `${q.progress}/${q.goal}`;
      quests.firstElementChild.nextElementSibling.appendChild(li);
    }

    // Mastery of the chosen list
    const counts = listMastery(lang, UI.vocabList());
    const mastery = $('hub-mastery');
    const pct = (k) => (counts.total ? (counts[k] / counts.total) * 100 : 0);
    const m = pct('mastered');
    const l = m + pct('learned');
    const s2 = l + pct('seen');
    mastery.innerHTML = `
      <span class="hub-kicker">Din ordlista</span>
      <div class="mastery">
        <div class="mastery-ring" role="img"><span></span></div>
        <ul class="mastery-legend"></ul>
      </div>
      <p class="mastery-due"></p>`;
    const ring = mastery.querySelector('.mastery-ring');
    ring.style.background = `conic-gradient(#b8f26d 0 ${m}%, #77d9e7 0 ${l}%, #c5a7ff 0 ${s2}%, #2b3350 0)`;
    ring.querySelector('span').textContent = `${Math.round(m)}%`;
    ring.setAttribute('aria-label', `${counts.mastered} av ${counts.total} ord bemästrade`);
    const legend = mastery.querySelector('.mastery-legend');
    for (const [k, name] of [['mastered', 'Bemästrade'], ['learned', 'Inlärda'], ['seen', 'Sedda'], ['new', 'Nya']]) {
      const li = document.createElement('li');
      li.dataset.k = k;
      li.innerHTML = '<i></i><span></span><b></b>';
      li.querySelector('span').textContent = name;
      li.querySelector('b').textContent = counts[k];
      legend.appendChild(li);
    }
    mastery.querySelector('.mastery-due').textContent = counts.due
      ? `${counts.due} ord väntar på repetition – de kommer först i nästa runda.`
      : counts.total ? 'Inga ord att repetera just nu.' : 'Listan är tom.';

    // Level and streak at the top of the "Idag" sheet
    const info = R.levelInfo(state.xp);
    const streakNow = R.currentStreak(state.streak, today());
    const stats = $('today-stats');
    stats.innerHTML = '';
    for (const [value, label, sub] of [
      [info.level, info.title, `${info.into}/${info.need} XP`],
      [`🔥 ${streakNow}`, streakNow === 1 ? 'dag i rad' : 'dagar i rad', state.streak.freezes ? `❄ ${state.streak.freezes} frysning${state.streak.freezes > 1 ? 'ar' : ''}` : 'Spela idag!'],
      [`🪙 ${fmt(state.coins)}`, 'mynt', `${masteredCount()} ord bemästrade`],
    ]) {
      const d = document.createElement('div');
      d.className = 'today-stat';
      d.innerHTML = '<strong></strong><span></span><small></small>';
      d.querySelector('strong').textContent = value;
      d.querySelector('span').textContent = label;
      d.querySelector('small').textContent = sub;
      stats.appendChild(d);
    }

    // Navigation; the badge counts what is left to do today.
    const left = (d ? 0 : 1) + state.quests.list.filter((q) => !q.done).length;
    $('nav-today-badge').hidden = left === 0;
    $('nav-today-badge').textContent = left;
    $('nav-today-count').textContent = left ? `${left} kvar` : 'Klart ✓';
    $('nav-today').setAttribute('aria-label', left ? `Idag: ${left} saker kvar` : 'Idag: allt klart');
    const got = Object.keys(state.achievements).length;
    $('nav-trophies-count').textContent = `${got}/${R.ACHIEVEMENTS.length}`;
    $('nav-album-count').textContent = `${masteredCount()} ord`;
    $('nav-shop-count').textContent = `${fmt(state.coins)} 🪙`;
  }

  function button(text, cls, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.onclick = onClick;
    return b;
  }

  // ---------- Trophy room ----------
  function renderTrophies() {
    const wrap = $('trophies-list');
    wrap.innerHTML = '';
    const got = Object.keys(state.achievements).length;
    $('trophies-sub').textContent = `🏆 ${got}/${R.ACHIEVEMENTS.length}`;
    // A compact icon grid; tapping a trophy shows its details below.
    const tiles = R.ACHIEVEMENTS.map((a) => {
      const when = state.achievements[a.id];
      const d = button('', 'trophy' + (when ? ' is-got' : ''), () => showTrophy(a, d));
      d.setAttribute('role', 'listitem');
      d.setAttribute('aria-label', `${a.name}${when ? '' : ' (låst)'}`);
      d.textContent = when ? a.icon : '🔒';
      wrap.appendChild(d);
      return [a, d];
    });
    const first = tiles.find(([a]) => state.achievements[a.id]) || tiles[0];
    showTrophy(...first);
    UI.show('trophies');
  }
  function showTrophy(a, tile) {
    document.querySelectorAll('#trophies-list .trophy').forEach((t) => t.classList.toggle('is-on', t === tile));
    const when = state.achievements[a.id];
    const box = $('trophy-detail');
    box.className = 'trophy-detail' + (when ? ' is-got' : '');
    box.innerHTML = '<span class="trophy-icon" aria-hidden="true"></span><div><strong></strong><small></small><span class="trophy-date"></span></div>';
    box.querySelector('.trophy-icon').textContent = when ? a.icon : '🔒';
    box.querySelector('strong').textContent = a.name;
    box.querySelector('small').textContent = a.desc;
    box.querySelector('.trophy-date').textContent = when
      ? `Upplåst ${new Date(when).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}`
      : `Lås upp för ${R.ACHIEVEMENT_COINS} 🪙`;
  }

  // ---------- Sticker album ----------
  let albumLang = null;
  function sticker(lang, foreign, sv) {
    const rec = recOf(lang, foreign);
    const st = R.stateOf(rec);
    const h = R.hashString(lang + foreign);
    const el = document.createElement('div');
    el.className = 'sticker is-' + st;
    if (st === 'mastered') {
      el.style.setProperty('--hue', h % 360);
      el.innerHTML = '<span class="sticker-emoji" aria-hidden="true"></span><strong></strong><small></small>';
      el.querySelector('.sticker-emoji').textContent = STICKER_EMOJI[h % STICKER_EMOJI.length];
      el.querySelector('strong').textContent = foreign;
      el.querySelector('strong').lang = lang;
      el.querySelector('small').textContent = sv;
    } else {
      const steps = { new: 0, seen: 1, learned: 2 }[st];
      el.innerHTML = '<span class="sticker-emoji" aria-hidden="true">?</span><small></small><span class="sticker-steps" aria-hidden="true"><i></i><i></i><i></i></span>';
      el.querySelector('small').textContent = st === 'new' ? 'Okänt ord' : sv;
      el.querySelectorAll('.sticker-steps i').forEach((i, n) => i.classList.toggle('is-on', n < steps));
      el.setAttribute('aria-label', st === 'new' ? 'Låst klistermärke' : `${sv}: ${st === 'seen' ? 'sett' : 'inlärt'}, inte bemästrat än`);
    }
    return el;
  }
  function renderAlbum() {
    albumLang = albumLang || UI.settings.vocabLang;
    const tabs = $('album-tabs');
    tabs.innerHTML = '';
    for (const lang of Object.keys(VOCAB)) {
      const L = UI.LANGUAGES[lang];
      const b = button(`${L.flag} ${L.swedishName}`, 'segment' + (lang === albumLang ? ' is-on' : ''), () => { albumLang = lang; albumPage = 0; renderAlbum(); });
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(lang === albumLang));
      tabs.appendChild(b);
    }
    // One page at a time, flipped with the arrows, the dots or a swipe.
    const mastered = (w) => R.stateOf(recOf(albumLang, w)) === 'mastered';
    const pages = albumPages(albumLang).map((page, i) => {
      const done = page.words.filter(([w]) => mastered(w)).length;
      return {
        title: `Sida ${i + 1}`, words: page.words, full: done === page.words.length, done,
        status: state.albumClaimed.includes(page.id) ? `Full! +${ALBUM_BONUS} 🪙 ✓` : `${done}/${page.words.length} · full sida ger ${ALBUM_BONUS} 🪙`,
      };
    });
    const total = pages.reduce((n, p) => n + p.done, 0);
    // Words mastered from Glosor.eu or own lists get their own pages.
    const builtin = new Set((VOCAB[albumLang] || []).map(([w]) => R.wordKey(albumLang, w)));
    const extra = Object.entries(state.words)
      .filter(([k, r]) => k.startsWith(albumLang + '|') && !builtin.has(k) && R.stateOf(r) === 'mastered')
      .map(([k]) => [k.slice(albumLang.length + 1), '★']);
    for (let i = 0; i < extra.length; i += 12) {
      pages.push({ title: 'Egna ord', words: extra.slice(i, i + 12), full: false, status: `${extra.length} st` });
    }
    albumPage = Math.max(0, Math.min(albumPage, pages.length - 1));
    const page = pages[albumPage];
    const wrap = $('album-pages');
    wrap.className = 'album-page' + (page?.full ? ' is-full' : '');
    wrap.innerHTML = '<header><strong></strong><span></span></header><div class="sticker-grid"></div>';
    if (page) {
      wrap.querySelector('strong').textContent = page.title;
      wrap.querySelector('span').textContent = page.status;
      const grid = wrap.querySelector('.sticker-grid');
      for (const [foreign, sv] of page.words) grid.appendChild(sticker(albumLang, foreign, sv));
    }
    const dots = $('album-dots');
    dots.innerHTML = '';
    pages.forEach((p, i) => {
      const d = button('', 'album-dot' + (i === albumPage ? ' is-on' : '') + (p.full ? ' is-full' : ''), () => { albumPage = i; renderAlbum(); });
      d.setAttribute('aria-label', `${p.title}${i === albumPage ? ' (visas)' : ''}`);
      dots.appendChild(d);
    });
    $('album-prev').disabled = albumPage === 0;
    $('album-next').disabled = albumPage >= pages.length - 1;
    $('album-sub').textContent = `🏷 ${total}/${(VOCAB[albumLang] || []).length}`;
    $('album-sub').title = 'Bemästra ett ord för att få dess klistermärke.';
    UI.show('album');
  }
  let albumPage = 0;
  const flipAlbum = (delta) => { albumPage += delta; renderAlbum(); };
  $('album-prev').onclick = () => flipAlbum(-1);
  $('album-next').onclick = () => flipAlbum(1);
  // Swipe sideways on the page to flip it.
  (() => {
    let x0 = null;
    $('album-pages').addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    $('album-pages').addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 50) {
        const next = albumPage - Math.sign(dx);
        if (next >= 0 && next < $('album-dots').children.length) flipAlbum(-Math.sign(dx));
      }
    });
  })();

  // ---------- Shop ----------
  function buy(kind, item) {
    if (state.coins < item.price) { UI.banner('För få mynt', `Du behöver ${fmt(item.price - state.coins)} till.`); return; }
    state.coins -= item.price;
    state.stats.purchases++;
    if (kind === 'power') state.powerups[item.id] = Math.min(99, (state.powerups[item.id] || 0) + 1);
    else { state.owned[kind].push(item.id); state[kind] = item.id; }
    const got = awardAchievements(null);
    save();
    if (kind === 'theme') applyTheme();
    UI.sfx.coin();
    UI.banner('Köpt!', got.length ? `${got[0].icon} ${got[0].name} upplåst` : item.name);
    renderShop();
  }
  let shopTab = 'theme';
  const SHOP_NOTES = {
    theme: 'Byt utseende på korten och bakgrunden.',
    sound: 'Byt ljuden när du svarar rätt och fel.',
    power: 'Du får en av varje gratis varje dag. Högst två per sort och runda.',
  };
  document.querySelectorAll('#shop-tabs [data-tab]').forEach((b) => { b.onclick = () => { shopTab = b.dataset.tab; renderShop(); }; });
  function renderShop() {
    $('shop-coins').textContent = `🪙 ${fmt(state.coins)}`;
    $('shop-note').textContent = SHOP_NOTES[shopTab];
    document.querySelectorAll('#shop-tabs [data-tab]').forEach((b) => {
      const on = b.dataset.tab === shopTab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    for (const kind of ['theme', 'sound', 'power']) {
      const wrap = $('shop-' + kind);
      wrap.hidden = kind !== shopTab;
      wrap.innerHTML = '';
      for (const item of SHOP[kind]) {
        const owned = kind !== 'power' && state.owned[kind].includes(item.id);
        const active = kind !== 'power' && state[kind] === item.id;
        const card = document.createElement('div');
        card.className = 'shop-item' + (active ? ' is-active' : '');
        card.dataset.kind = kind;
        card.dataset.id = item.id;
        card.innerHTML = '<span class="shop-swatch" aria-hidden="true"></span><strong></strong><small></small><div class="shop-buy"></div>';
        card.querySelector('.shop-swatch').textContent = kind === 'power' ? item.icon : kind === 'sound' ? '♪' : '';
        card.querySelector('strong').textContent = item.name + (kind === 'power' ? ` · ${state.powerups[item.id] || 0} st` : '');
        card.querySelector('small').textContent = item.desc;
        const actions = card.querySelector('.shop-buy');
        if (kind === 'sound') actions.appendChild(button('Lyssna', 'btn-link', () => UI.sfx.preview(item.id)));
        if (active) actions.appendChild(Object.assign(document.createElement('span'), { className: 'shop-tag', textContent: 'Används' }));
        else if (owned) actions.appendChild(button('Använd', 'btn-small', () => { state[kind] = item.id; save(); applyTheme(); renderShop(); }));
        else {
          const b = button(`${fmt(item.price)} 🪙`, 'btn-small', () => buy(kind, item));
          if (state.coins < item.price) b.classList.add('is-short');
          actions.appendChild(b);
        }
        wrap.appendChild(card);
      }
    }
    UI.show('shop');
  }

  // ---------- Wiring ----------
  $('nav-trophies').onclick = renderTrophies;
  $('nav-album').onclick = () => { albumLang = UI.settings.vocabLang; albumPage = 0; renderAlbum(); };
  $('nav-shop').onclick = renderShop;
  document.querySelectorAll('[data-back]').forEach((b) => { b.onclick = () => UI.goTitle(); });
  document.addEventListener('keydown', (e) => {
    const active = document.body.dataset.screen;
    if (e.key === 'Escape' && ['trophies', 'album', 'shop'].includes(active)) UI.goTitle();
  });

  window.SpellMeta = {
    beginRound, answer, seen, endRound, inRound: () => Boolean(round),
    order, isRevenge, renderHub, renderRewards, confetti,
    createPowerBar, startDaily, saveDaily, dailyResult, shareDaily,
    sound: () => state.sound,
  };
})();
