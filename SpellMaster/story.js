/*
 * Story: learn in short stories, the way social apps show them.
 * Three slides, then a poll about one of them. Bars at the top fill while a
 * slide is shown and it moves on by itself. Tap the right side to go on, the left
 * side to go back, hold anywhere to pause. The poll waits for your answer.
 *
 * Words (Lär dig): each slide is a word and its Swedish meaning.
 * Plugga text passes `facts`: each slide is a bite with its hook as the headline,
 * and the poll is the bite's own question.
 */
(function () {
  const UI = window.SpellUI;
  const P = window.SpellPairs;
  const Meta = window.SpellMeta;
  const { $ } = UI;
  const PER_STORY = 3;
  const WORDS = 9;
  const HOLD_MS = 220;
  const lower = (t) => t.toLocaleLowerCase();
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let S = null;
  let raf = 0;

  /** Reading time: about 260 ms a word, 3.5–9 s for a bite; 3 s for a word. */
  const slideMs = (slide) => (slide.fact ? Math.max(3500, Math.min(9000, 2200 + (slide.fact.hook + ' ' + slide.fact.text).split(/\s+/).length * 260)) : 3200);

  function start({ pairs, lang, facts, run, onItem }) {
    stop();
    let items;
    if (facts) items = facts.map((fact) => ({ fact }));
    else {
      const seen = new Set();
      items = [];
      for (const p of pairs) {
        if (seen.has(lower(p.en))) continue;
        seen.add(lower(p.en));
        items.push({ pair: p });
        if (items.length === WORDS) break;
      }
    }
    // Stories of three slides and a poll about one of them.
    const stories = [];
    for (let i = 0; i < items.length; i += PER_STORY) {
      const slides = items.slice(i, i + PER_STORY);
      const asked = slides[Math.floor(Math.random() * slides.length)];
      stories.push([...slides, { poll: true, of: asked }]);
    }
    S = {
      lang, pairs, run, onItem, facts: Boolean(facts), stories, story: 0, slide: -1,
      elapsed: 0, last: 0, paused: false, held: false, right: 0, answered: 0, missed: [], started: performance.now(),
    };
    UI.show('story');
    show(0, 0);
    S.last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  const current = () => S.stories[S.story][S.slide];

  function show(story, slide) {
    if (story >= S.stories.length) return finish();
    if (story < 0) { story = 0; slide = 0; }
    const newStory = story !== S.story || S.slide < 0;
    S.story = story;
    S.slide = slide;
    S.elapsed = 0;
    renderBars();
    if (newStory) $('story-who').textContent = `${S.facts ? 'Bitar' : 'Nya ord'} · story ${story + 1} av ${S.stories.length}`;
    const s = current();
    const stage = $('story-stage');
    stage.innerHTML = '';
    stage.className = 'story-stage' + (s.poll ? ' is-poll' : '');
    if (s.poll) renderPoll(stage, s);
    else if (s.fact) {
      stage.innerHTML = `
        <span class="story-tag"></span>
        <h2 class="story-hook"></h2>
        <div class="fact-dots" aria-hidden="true"></div>
        <p class="story-text"></p>
        <span class="story-title"></span>`;
      stage.querySelector('.story-tag').textContent = `✦ Bit ${S.story * PER_STORY + slide + 1}`;
      UI.setHook(stage.querySelector('.story-hook'), s.fact.hook || s.fact.title);
      stage.querySelector('.story-text').textContent = s.fact.text;
      stage.querySelector('.story-title').textContent = s.fact.label || (s.fact.hook ? s.fact.title : '');
      UI.renderDots(stage.querySelector('.fact-dots'), s.fact.dots);
      stage.querySelectorAll('h2, p').forEach((el) => { el.lang = S.lang; });
    } else {
      stage.innerHTML = `
        <span class="story-tag">✦ Nytt ord</span>
        <h2 class="story-word"></h2>
        <span class="story-line" aria-hidden="true"></span>
        <p class="story-sv" lang="sv"></p>`;
      stage.querySelector('.story-word').textContent = s.pair.en;
      stage.querySelector('.story-word').lang = S.lang;
      stage.querySelector('.story-sv').textContent = s.pair.sv;
      UI.speak(s.pair.en, S.lang);
      Meta.seen?.({ lang: S.lang, word: s.pair.en });
    }
    if (!reduced()) stage.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
    $('story').classList.toggle('is-poll', Boolean(s.poll));
  }

  function renderPoll(stage, s) {
    const of = s.of;
    const question = of.fact ? of.fact.question : `Vad betyder ”${of.pair.en}”?`;
    const right = of.fact ? of.fact.answer : of.pair.sv;
    let wrong = of.fact ? of.fact.wrong : null;
    if (!wrong) wrong = (P.shuffle(S.pairs.filter((p) => lower(p.sv) !== lower(right)))[0] || { sv: '—' }).sv;
    s.options = P.shuffle([right, wrong]);
    s.right = right;
    stage.innerHTML = `
      <span class="story-tag">📊 Omröstning</span>
      <h2 class="story-question"></h2>
      <div class="story-poll" role="group" aria-label="Svar"></div>
      <p class="story-result" role="status"></p>`;
    stage.querySelector('.story-question').textContent = question;
    stage.querySelector('.story-question').lang = of.fact ? S.lang : 'sv';
    const wrap = stage.querySelector('.story-poll');
    s.options.forEach((text, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'story-option';
      b.innerHTML = '<span class="story-option-fill" aria-hidden="true"></span><span class="story-option-key"></span><span class="story-option-text"></span><span class="story-option-mark" aria-hidden="true"></span>';
      b.querySelector('.story-option-key').textContent = i + 1;
      b.querySelector('.story-option-text').textContent = text;
      b.onclick = (e) => { e.stopPropagation(); vote(s, text); };
      wrap.appendChild(b);
    });
  }

  function vote(s, text) {
    if (s.voted) return;
    s.voted = text;
    const ok = text === s.right;
    S.answered++;
    if (ok) S.right++;
    const of = s.of;
    if (of.fact) S.onItem?.(of.fact, ok);
    else Meta.answer({ lang: S.lang, word: of.pair.en, ok });
    if (!ok) S.missed.push(of.fact ? { word: of.fact.question, note: of.fact.answer } : { word: of.pair.en, note: of.pair.sv });
    $('story-stage').querySelectorAll('.story-option').forEach((b) => {
      const value = b.querySelector('.story-option-text').textContent;
      b.disabled = true;
      b.classList.add(value === s.right ? 'is-right' : value === text ? 'is-wrong' : 'is-other');
      b.querySelector('.story-option-mark').textContent = value === s.right ? '✓' : value === text ? '✗' : '';
    });
    $('story-stage').querySelector('.story-result').textContent = ok ? 'Rätt! 🎉' : `Rätt svar: ${s.right}`;
    if (ok) { UI.sfx.correct(); UI.buzz(12); } else { UI.sfx.wrong(); UI.buzz([30, 40, 30]); }
    S.elapsed = 0;
    S.pollDone = performance.now();
  }

  function renderBars() {
    const bars = $('story-bars');
    const slides = S.stories[S.story];
    if (bars.children.length !== slides.length) {
      bars.innerHTML = '';
      slides.forEach(() => { const b = document.createElement('span'); b.className = 'story-bar'; b.innerHTML = '<i></i>'; bars.appendChild(b); });
    }
    [...bars.children].forEach((b, i) => { b.firstChild.style.transform = `scaleX(${i < S.slide ? 1 : 0})`; });
  }

  function tick(now) {
    if (!S) return;
    const dt = now - S.last;
    S.last = now;
    const s = current();
    if (!S.paused && !S.held && !document.hidden) S.elapsed += dt;
    // A poll waits for the vote, then shows the result for a moment.
    const total = s.poll ? (s.voted ? 2200 : Infinity) : slideMs(s);
    const frac = s.poll ? (s.voted ? Math.min(1, S.elapsed / total) : 0) : Math.min(1, S.elapsed / total);
    const bar = $('story-bars').children[S.slide];
    if (bar) bar.firstChild.style.transform = `scaleX(${frac})`;
    if (S.elapsed >= total) next();
    raf = requestAnimationFrame(tick);
  }

  function next() {
    const s = current();
    if (s.poll && !s.voted) return nudge();
    if (S.slide + 1 < S.stories[S.story].length) show(S.story, S.slide + 1);
    else show(S.story + 1, 0);
  }

  function prev() {
    if (S.slide > 0) show(S.story, S.slide - 1);
    else if (S.story > 0) show(S.story - 1, S.stories[S.story - 1].length - 1);
    else show(0, 0);
  }

  function nudge() {
    const poll = $('story-stage').querySelector('.story-poll');
    if (!poll || reduced()) return;
    poll.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 300 });
  }

  function setPaused(on) {
    S.paused = on;
    $('story-pause').textContent = on ? '▶' : '❚❚';
    $('story-pause').setAttribute('aria-label', on ? 'Spela' : 'Pausa');
    $('story').classList.toggle('is-paused', on);
  }

  // Tap zones: a quick tap moves, a long press holds the slide.
  let press = null;
  function bindZone(id, action) {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => {
      if (!S) return;
      press = { at: performance.now(), id: e.pointerId };
      press.timer = setTimeout(() => { if (S && press) { S.held = true; $('story').classList.add('is-held'); } }, HOLD_MS);
    });
    const end = (e, cancel) => {
      if (!S || !press || press.id !== e.pointerId) return;
      clearTimeout(press.timer);
      const tap = performance.now() - press.at < HOLD_MS;
      press = null;
      S.held = false;
      $('story').classList.remove('is-held');
      if (tap && !cancel) action();
    };
    el.addEventListener('pointerup', (e) => end(e, false));
    el.addEventListener('pointercancel', (e) => end(e, true));
    el.addEventListener('pointerleave', (e) => end(e, true));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action(); } });
  }
  bindZone('story-next', () => S && next());
  bindZone('story-prev', () => S && prev());
  $('story-pause').onclick = () => S && setPaused(!S.paused);

  function stop() {
    cancelAnimationFrame(raf);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  function finish() {
    if (!S) return;
    const g = S;
    stop();
    S = null;
    setPausedClass();
    const seconds = Math.round((performance.now() - g.started) / 1000);
    UI.showResults({
      score: g.right,
      scoreLabel: 'Rätt i omröstningarna',
      title: g.answered && g.right === g.answered ? 'Alla rätt!' : 'Stories klara!',
      message: g.facts ? 'Bitarna du missade kommer först nästa gång.' : 'Orden du missade kommer först nästa gång.',
      stats: [
        [g.stories.length, 'Stories'],
        [`${g.right}/${g.answered}`, 'Omröstningar'],
        [`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, 'Tid'],
      ],
      missed: g.missed,
      ...(g.run || {}),
    });
  }
  const setPausedClass = () => $('story').classList.remove('is-paused', 'is-held', 'is-poll');

  $('story-quit').onclick = finish;

  window.SpellModes.story = {
    start,
    onKey(e) {
      if (!S) return;
      if (e.key === 'Escape') return finish();
      if (e.key === 'ArrowRight') { e.preventDefault(); return next(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); return prev(); }
      if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); return setPaused(!S.paused); }
      const s = current();
      const n = Number(e.key);
      if (s.poll && !s.voted && (n === 1 || n === 2)) vote(s, s.options[n - 1]);
    },
  };
})();
