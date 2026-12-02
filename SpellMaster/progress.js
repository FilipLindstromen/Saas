/*
 * Pure progression rules for Spell Master: XP and player levels, word mastery
 * (a small Leitner system that also drives spaced repetition), the daily streak,
 * daily quests and achievements. No DOM, so it can be tested in Node.
 */
(function (root) {
  const MIN = 60000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  // ---------- Player level ----------
  const TITLES = [
    [1, 'Nybörjare'], [3, 'Ordletare'], [5, 'Stavare'], [8, 'Glosjägare'],
    [12, 'Ordkonstnär'], [16, 'Språkhjälte'], [21, 'Ordmästare'],
  ];
  /** XP needed to go from `level` to the next one. */
  const xpToNext = (level) => 100 + (level - 1) * 50;
  function levelInfo(xp) {
    let level = 1;
    let rest = Math.max(0, Math.floor(xp || 0));
    while (rest >= xpToNext(level)) { rest -= xpToNext(level); level++; }
    const title = TITLES.filter(([from]) => level >= from).pop()[1];
    return { level, into: rest, need: xpToNext(level), title };
  }

  /** XP for a finished round. Practice rounds count words seen, challenge rounds count right answers. */
  function xpForRound({ correct = 0, answered = 0, seen = 0, daily = false }) {
    const perfect = answered >= 5 && correct === answered;
    const xp = 10 + correct * 5 + seen * 2 + (perfect ? 25 : 0) + (daily ? 30 : 0);
    return Math.min(400, xp);
  }
  const coinsForXp = (xp) => Math.floor(xp / 5);

  // ---------- Word mastery & spaced repetition ----------
  // After reaching box b, the word is due again after INTERVALS[b].
  const INTERVALS = [0, 0, 5 * MIN, HOUR, DAY, 3 * DAY, 7 * DAY];
  const MASTERED_BOX = 4;
  const wordKey = (lang, word) => lang + '|' + String(word).trim().toLocaleLowerCase();

  function stateOf(rec) {
    if (!rec) return 'new';
    if (rec.box >= MASTERED_BOX) return 'mastered';
    if (rec.box >= 2) return 'learned';
    return 'seen';
  }

  /** Update one word after an answer. A right answer only climbs once the word is due. */
  function recordAnswer(rec, ok, now) {
    const r = rec ? { ...rec } : { box: 0, due: 0, right: 0, wrong: 0, lastWrong: false };
    if (ok) {
      r.right++;
      if (now >= r.due || r.box < 2) {
        r.box = Math.min(INTERVALS.length - 1, r.box + 1);
        r.due = now + INTERVALS[r.box];
      }
      if (r.box >= MASTERED_BOX && !r.masteredAt) r.masteredAt = now;
      r.lastWrong = false;
    } else {
      r.wrong++;
      r.box = 1;
      r.due = now;
      r.lastWrong = true;
    }
    return r;
  }
  /** Seeing a word in a learn mode creates it as "seen" without moving it. */
  const recordSeen = (rec) => rec || { box: 0, due: 0, right: 0, wrong: 0, lastWrong: false };

  /**
   * Order words for a round: missed words first ("Revansch!"), then words due for
   * review, then new ones, then the rest. Each group keeps the shuffled order it came in.
   */
  function prioritize(items, recOf, now) {
    const bucket = (rec) => {
      if (rec && rec.lastWrong) return 0;
      if (rec && rec.box >= 2 && now >= rec.due) return 1;
      if (!rec) return 2;
      return 3;
    };
    return items.map((item, i) => ({ item, i, b: bucket(recOf(item)) }))
      .sort((a, b) => a.b - b.b || a.i - b.i)
      .map((x) => x.item);
  }

  function masteryCounts(keys, words) {
    const counts = { new: 0, seen: 0, learned: 0, mastered: 0, total: keys.length };
    for (const k of keys) counts[stateOf(words[k])]++;
    return counts;
  }

  // ---------- Days & streak ----------
  const pad = (n) => String(n).padStart(2, '0');
  const dayString = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  function daysBetween(a, b) {
    const [ay, am, ad] = a.split('-').map(Number);
    const [by, bm, bd] = b.split('-').map(Number);
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / DAY);
  }
  const MAX_FREEZES = 2;
  /**
   * Playing on `today` keeps the streak alive. Missed days are covered by streak
   * freezes if there are enough; every 7th day in a row earns a new freeze.
   */
  function touchStreak(streak, today) {
    const s = { count: 0, best: 0, last: null, freezes: 0, ...streak };
    const events = { extended: false, usedFreezes: 0, earnedFreeze: false, broke: false };
    if (s.last === today) return { streak: s, events };
    const gap = s.last ? daysBetween(s.last, today) : null;
    if (gap === 1) s.count++;
    else if (gap > 1 && s.freezes >= gap - 1) { s.freezes -= gap - 1; events.usedFreezes = gap - 1; s.count++; }
    else { events.broke = s.count > 0; s.count = 1; }
    events.extended = true;
    s.last = today;
    if (s.count % 7 === 0 && s.freezes < MAX_FREEZES) { s.freezes++; events.earnedFreeze = true; }
    s.best = Math.max(s.best, s.count);
    return { streak: s, events };
  }
  /** The streak as it stands today: broken if a day was missed and freezes can't cover it. */
  function currentStreak(streak, today) {
    if (!streak || !streak.last) return 0;
    const gap = daysBetween(streak.last, today);
    if (gap <= 1) return streak.count;
    return streak.freezes >= gap - 1 ? streak.count : 0;
  }

  // ---------- Seeded randomness (daily challenge, quests) ----------
  function hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function seededRandom(seed) {
    let a = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seededShuffle(list, seed) {
    const random = seededRandom(seed);
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // ---------- Daily quests ----------
  // Each quest listens to one counter that the game bumps (see questProgress).
  const QUEST_TEMPLATES = [
    { id: 'streak', counter: 'bestStreak', goals: [8, 10, 12], text: (n) => `Få ${n} rätt i rad` },
    { id: 'learn', counter: 'seenNew', goals: [5, 8], text: (n) => `Lär dig ${n} nya ord` },
    { id: 'rounds', counter: 'rounds', goals: [3, 4], text: (n) => `Spela ${n} rundor` },
    { id: 'correct', counter: 'correct', goals: [25, 40], text: (n) => `Svara rätt ${n} gånger` },
    { id: 'perfect', counter: 'perfect', goals: [1], text: () => 'Gör en runda utan fel (minst 5 frågor)' },
    { id: 'xp', counter: 'xp', goals: [150, 250], text: (n) => `Tjäna ${n} XP` },
    { id: 'fast', counter: 'fast', goals: [10, 15], text: (n) => `Svara rätt på under 2 sekunder ${n} gånger` },
    { id: 'learnmode', counter: 'learnRounds', goals: [1, 2], text: (n) => n === 1 ? 'Kör en runda i Lär dig' : `Kör ${n} rundor i Lär dig` },
  ];
  const QUEST_REWARD = { coins: 30, xp: 20 };
  function questsFor(day) {
    const random = seededRandom('quests:' + day);
    const picked = seededShuffle(QUEST_TEMPLATES, 'quests:' + day).slice(0, 3);
    return picked.map((t) => {
      const goal = t.goals[Math.floor(random() * t.goals.length)];
      return { id: t.id, counter: t.counter, goal, text: t.text(goal), progress: 0, done: false };
    });
  }
  /**
   * Apply counters from one round (or one answer). `bestStreak` is a max, everything
   * else adds up. Returns the quests and the ones that were just completed.
   */
  function questProgress(quests, counters) {
    const completed = [];
    const next = quests.map((q) => {
      if (q.done || counters[q.counter] == null) return q;
      const value = counters[q.counter];
      const progress = q.counter === 'bestStreak' ? Math.max(q.progress, value) : q.progress + value;
      const done = progress >= q.goal;
      const updated = { ...q, progress: Math.min(progress, q.goal), done };
      if (done) completed.push(updated);
      return updated;
    });
    return { quests: next, completed };
  }

  // ---------- Achievements ----------
  // `s` is the saved state after the round, `r` the round summary.
  const ACHIEVEMENTS = [
    { id: 'first', icon: '🎮', name: 'Första rundan', desc: 'Spela klart en runda.', test: (s) => s.stats.rounds >= 1 },
    { id: 'perfect', icon: '💎', name: 'Perfekt runda', desc: 'En runda utan fel, minst 8 frågor.', test: (s, r) => r && r.answered >= 8 && r.correct === r.answered },
    { id: 'row10', icon: '🔥', name: 'Het svit', desc: '10 rätt i rad.', test: (s, r) => r && r.bestStreak >= 10 },
    { id: 'row25', icon: '☄️', name: 'Ostoppbar', desc: '25 rätt i rad.', test: (s, r) => r && r.bestStreak >= 25 },
    { id: 'speed', icon: '⚡', name: 'Blixtsnabb', desc: '10 rätt svar under 2 sekunder i samma runda.', test: (s, r) => r && r.fast >= 10 },
    { id: 'master10', icon: '🌱', name: 'Grodd', desc: 'Bemästra 10 ord.', test: (s) => s.stats.mastered >= 10 },
    { id: 'master50', icon: '🌳', name: 'Ordträd', desc: 'Bemästra 50 ord.', test: (s) => s.stats.mastered >= 50 },
    { id: 'master100', icon: '🏛️', name: 'Ordbibliotek', desc: 'Bemästra 100 ord.', test: (s) => s.stats.mastered >= 100 },
    { id: 'days3', icon: '📅', name: 'På gång', desc: 'Spela 3 dagar i rad.', test: (s) => s.streak.count >= 3 },
    { id: 'days7', icon: '🗓️', name: 'En hel vecka', desc: 'Spela 7 dagar i rad.', test: (s) => s.streak.count >= 7 },
    { id: 'days30', icon: '🏆', name: 'Månadens mästare', desc: 'Spela 30 dagar i rad.', test: (s) => s.streak.count >= 30 },
    { id: 'level5', icon: '⭐', name: 'Nivå 5', desc: 'Nå spelarnivå 5.', test: (s) => levelInfo(s.xp).level >= 5 },
    { id: 'level10', icon: '🌟', name: 'Nivå 10', desc: 'Nå spelarnivå 10.', test: (s) => levelInfo(s.xp).level >= 10 },
    { id: 'daily', icon: '☀️', name: 'Dagens hjälte', desc: 'Klara en dagens utmaning.', test: (s, r) => r && r.daily },
    { id: 'allmodes', icon: '🧭', name: 'Upptäckare', desc: 'Spela alla lägen minst en gång.', test: (s, r, ctx) => ctx && ctx.allModes.every((m) => s.stats.modes[m]) },
    { id: 'duel', icon: '🤝', name: 'Duellant', desc: 'Spela en duell.', test: (s) => s.stats.modes.duel >= 1 },
    { id: 'night', icon: '🦉', name: 'Nattuggla', desc: 'Spela mellan 22 och 04.', test: (s, r, ctx) => r && ctx && (ctx.hour >= 22 || ctx.hour < 4) },
    { id: 'morning', icon: '🐓', name: 'Morgonpigg', desc: 'Spela mellan 05 och 08.', test: (s, r, ctx) => r && ctx && ctx.hour >= 5 && ctx.hour < 8 },
    { id: 'shopper', icon: '🛍️', name: 'Första köpet', desc: 'Köp något i butiken.', test: (s) => s.stats.purchases >= 1 },
    { id: 'album', icon: '📒', name: 'Full sida', desc: 'Fyll en sida i albumet.', test: (s) => s.albumClaimed.length >= 1 },
  ];
  const ACHIEVEMENT_COINS = 50;
  function newAchievements(state, round, ctx) {
    return ACHIEVEMENTS.filter((a) => !state.achievements[a.id] && a.test(state, round, ctx));
  }

  // ---------- Typing mode ----------
  const stripAccents = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const cleanTyped = (t) => String(t).trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  /** 'exact', 'accent' (right apart from accents) or 'wrong'. */
  function checkTyped(typed, answer) {
    const a = cleanTyped(typed);
    const b = cleanTyped(answer);
    if (a === b) return 'exact';
    if (a && stripAccents(a) === stripAccents(b)) return 'accent';
    return 'wrong';
  }

  const api = {
    levelInfo, xpToNext, xpForRound, coinsForXp, TITLES,
    INTERVALS, MASTERED_BOX, wordKey, stateOf, recordAnswer, recordSeen, prioritize, masteryCounts,
    dayString, daysBetween, touchStreak, currentStreak, MAX_FREEZES,
    hashString, seededRandom, seededShuffle,
    QUEST_TEMPLATES, QUEST_REWARD, questsFor, questProgress,
    ACHIEVEMENTS, ACHIEVEMENT_COINS, newAchievements,
    checkTyped,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellProgress = api;
})(typeof window !== 'undefined' ? window : globalThis);
