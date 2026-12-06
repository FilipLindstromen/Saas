/*
 * Säg det (Lär dig): the Swedish word is shown, say the word in the other
 * language out loud. The browser's speech recognition listens in that language
 * and SpellGame.spokenMatch() decides: right, close (try again) or wrong.
 * Two tries, then the word is shown and read aloud. Scroll to the next word.
 *
 * Without speech recognition (Firefox, some phones) or without microphone
 * permission it turns into a self-check: say the word, tap to see it, and tell
 * the app whether you said it right.
 */
(function () {
  const UI = window.SpellUI;
  const G = window.SpellGame;
  const Meta = window.SpellMeta;
  const { $ } = UI;
  const ROUND = 10;
  const TRIES = 2;
  const lower = (t) => t.toLocaleLowerCase();
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  let V = null;
  let rec = null;

  function start({ pairs, lang }) {
    const seen = new Set();
    const items = [];
    for (const p of pairs) {
      if (seen.has(lower(p.en))) continue;
      seen.add(lower(p.en));
      items.push(p);
      if (items.length === ROUND) break;
    }
    V = { lang, items, pos: -1, correct: 0, answered: 0, missed: [], selfCheck: !Recognition, started: performance.now() };
    UI.show('voice');
    next();
  }

  function next() {
    stopListening();
    V.pos++;
    if (V.pos >= V.items.length) return finish();
    V.pair = V.items[V.pos];
    V.tries = 0;
    V.done = false;
    $('voice-progress').textContent = `${V.pos + 1} / ${V.items.length}`;
    $('voice-right').textContent = `${V.correct} rätt`;
    $('voice-sv').textContent = V.pair.sv;
    $('voice-ask').textContent = `Säg ordet på ${UI.LANGUAGES[V.lang].swedishName.toLowerCase()}`;
    $('voice-heard').textContent = '';
    $('voice-heard').className = 'voice-heard';
    $('voice-answer').textContent = '';
    $('voice-answer').lang = V.lang;
    $('voice-card').classList.remove('is-correct', 'is-wrong', 'is-close', 'shake');
    renderControls();
  }

  function renderControls() {
    const self = V.selfCheck;
    $('voice-mic').hidden = self || V.done;
    $('voice-reveal').hidden = !self || V.done || V.revealed;
    $('voice-self').hidden = !self || V.done || !V.revealed;
    $('voice-skip').hidden = V.done || self;
    $('voice-mic').classList.toggle('is-listening', Boolean(rec));
    $('voice-mic-label').textContent = rec ? 'Lyssnar… säg ordet' : V.tries ? 'Tryck och försök igen' : 'Tryck och säg ordet';
    $('voice-note').textContent = self
      ? (V.selfWhy || 'Din webbläsare kan inte lyssna.') + ' Du rättar själv: säg ordet högt, visa svaret och var ärlig!'
      : '';
  }

  // ---------- Listening ----------
  function listen() {
    if (!V || V.done || rec) return;
    try {
      rec = new Recognition();
    } catch {
      return switchToSelfCheck();
    }
    rec.lang = UI.LANGUAGES[V.lang].speech;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.continuous = false;
    const run = V;
    const pair = V.pair;
    let final = false;
    rec.onresult = (e) => {
      if (V !== run || V.pair !== pair) return;
      const result = e.results[e.results.length - 1];
      const alts = [...result].map((a) => a.transcript);
      $('voice-heard').textContent = `”${alts[0]}”`;
      if (result.isFinal) { final = true; judge(alts); }
    };
    rec.onerror = (e) => {
      if (V !== run) return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') switchToSelfCheck('Mikrofonen är avstängd. ');
      else if (e.error === 'no-speech') $('voice-heard').textContent = 'Jag hörde inget – tryck och prata lite högre.';
      else if (e.error === 'network') switchToSelfCheck('Taligenkänningen kräver internet. ');
    };
    rec.onend = () => {
      rec = null;
      if (V === run && !final && !V.done) renderControls();
    };
    try {
      rec.start();
      UI.buzz(8);
    } catch {
      rec = null;
      return switchToSelfCheck();
    }
    renderControls();
  }

  function stopListening() {
    if (!rec) return;
    try { rec.abort(); } catch { /* already stopped */ }
    rec = null;
  }

  function judge(alternatives) {
    const { result, heard } = G.spokenMatch(alternatives, V.pair.en, V.lang);
    V.tries++;
    const card = $('voice-card');
    card.classList.remove('is-close', 'shake');
    $('voice-heard').textContent = `Du sa: ”${heard}”`;
    if (result === 'right') return settle(true);
    if (V.tries >= TRIES) return settle(false);
    // Close or wrong: one more try.
    $('voice-heard').className = 'voice-heard ' + (result === 'close' ? 'is-close' : 'is-wrong');
    $('voice-heard').textContent += result === 'close' ? ' – nästan! Försök igen.' : ' – inte riktigt. Försök igen.';
    void card.offsetWidth;
    card.classList.add(result === 'close' ? 'is-close' : 'shake');
    UI.buzz([20, 30, 20]);
    renderControls();
  }

  function settle(ok) {
    stopListening();
    V.done = true;
    V.answered++;
    Meta.answer({ lang: V.lang, word: V.pair.en, ok });
    const card = $('voice-card');
    $('voice-answer').textContent = V.pair.en;
    if (ok) {
      V.correct++;
      card.classList.add('is-correct');
      $('voice-heard').className = 'voice-heard is-right';
      if (!V.selfCheck) $('voice-heard').textContent += ' ✓';
      UI.popPoints($('voice-pop'), 'Rätt!');
      UI.sfx.correct();
      UI.buzz(12);
    } else {
      V.missed.push({ word: V.pair.en, note: V.pair.sv });
      card.classList.add('is-wrong');
      UI.popPoints($('voice-pop'), 'Lyssna här', true);
      UI.sfx.wrong();
    }
    UI.speak(V.pair.en, V.lang);
    $('voice-right').textContent = `${V.correct} rätt`;
    renderControls();
    const run = V;
    if (V.pos + 1 >= V.items.length) setTimeout(() => { if (V === run) next(); }, 1800);
    else UI.scrollNext('voice', () => { if (V === run) next(); });
  }

  // ---------- Self-check ----------
  function switchToSelfCheck(why = '') {
    stopListening();
    if (!V) return;
    V.selfCheck = true;
    if (why) V.selfWhy = why.trim();
    renderControls();
  }

  function reveal() {
    if (!V || V.done) return;
    V.revealed = true;
    $('voice-answer').textContent = V.pair.en;
    UI.speak(V.pair.en, V.lang);
    renderControls();
  }

  function selfAnswer(ok) {
    if (!V || V.done) return;
    V.revealed = false;
    settle(ok);
  }

  function finish() {
    if (!V) return;
    const g = V;
    stopListening();
    V = null;
    UI.showResults({
      score: g.correct,
      scoreLabel: 'Rätt uttalade',
      title: g.answered && g.correct === g.answered ? 'Klockrent uttal!' : 'Bra pratat!',
      message: 'Orden du missade kommer först nästa gång – säg dem högt några gånger till.',
      stats: [
        [g.correct, 'Rätt'],
        [(g.answered ? Math.round((g.correct / g.answered) * 100) : 0) + '%', 'Träffsäkerhet'],
        [g.answered, 'Ord'],
      ],
      missed: g.missed,
    });
  }

  $('voice-mic').onclick = listen;
  $('voice-skip').onclick = () => { if (V && !V.done) { V.tries = TRIES; settle(false); } };
  $('voice-reveal').onclick = reveal;
  $('voice-yes').onclick = () => selfAnswer(true);
  $('voice-no').onclick = () => selfAnswer(false);
  $('voice-quit').onclick = finish;
  $('voice-speak').onclick = () => { if (V?.done || V?.revealed) UI.speak(V.pair.en, V.lang); };

  window.SpellModes.voice = {
    start,
    onKey(e) {
      if (!V) return;
      if (e.key === 'Escape') return finish();
      if (V.done) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (e.target.closest('button')) return;
        e.preventDefault();
        if (V.selfCheck) { if (!V.revealed) reveal(); } else listen();
      }
      if (V.selfCheck && V.revealed && (e.key === '1' || e.key === '2')) selfAnswer(e.key === '1');
    },
  };
})();
