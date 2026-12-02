/*
 * Flöde (Lär dig): learn by scrolling a full-screen feed, one card per screen.
 *
 * The scrolling itself enforces the learning:
 *  - "Nytt ord" cards must be looked at for a moment. Flick past one too fast
 *    and the feed bounces you back to it.
 *  - "Minns du?" cards are gates. The feed ends there until you answer, so
 *    there is nothing to scroll to. Answering unlocks the next stretch.
 *  - A miss puts the word back into the feed a few cards later, as a new
 *    card and a new question, so you meet it again before the end.
 *  - After every three words a milestone card shows how far you've come.
 */
(function () {
  const UI = window.SpellUI;
  const P = window.SpellPairs;
  const Meta = window.SpellMeta;
  const { $ } = UI;
  const WORDS = 9;
  const BATCH = 3;
  const DWELL_MS = 1200; // time a new word must stay on screen
  const lower = (t) => t.toLocaleLowerCase();

  let F = null;
  let observer = null;
  let toastTimer = 0;

  function start({ pairs, lang }) {
    stop();
    const words = [];
    const seen = new Set();
    for (const p of pairs) {
      if (seen.has(lower(p.en)) || seen.has('sv:' + lower(p.sv))) continue;
      seen.add(lower(p.en));
      seen.add('sv:' + lower(p.sv));
      words.push(p);
      if (words.length === WORDS) break;
    }
    const queue = [];
    for (let i = 0; i < words.length; i += BATCH) {
      const batch = words.slice(i, i + BATCH);
      batch.forEach((pair) => queue.push({ type: 'intro', pair }));
      P.shuffle(batch).forEach((pair) => queue.push({ type: 'recall', pair }));
      queue.push({ type: 'milestone', upTo: Math.min(i + BATCH, words.length) });
    }
    queue[queue.length - 1] = { type: 'done' };
    F = {
      lang, pairs, words, queue, rendered: 0, cards: [], active: 0, enteredAt: performance.now(),
      learned: new Set(), firstTry: 0, retries: 0, answered: 0, missed: [], started: performance.now(), bouncing: false,
    };
    const feed = $('feed');
    feed.innerHTML = '';
    feed.scrollTop = 0;
    UI.show('scroll');
    observer = new IntersectionObserver(onIntersect, { root: feed, threshold: 0.6 });
    renderUntilGate();
    activate(0);
    renderProgress();
    feed.focus({ preventScroll: true });
  }

  // ---------- Building the feed ----------
  /** Add cards up to and including the next unanswered question, so the feed ends there. */
  function renderUntilGate() {
    const feed = $('feed');
    while (F.rendered < F.queue.length) {
      const item = F.queue[F.rendered];
      const el = card(item, F.rendered);
      item.el = el;
      F.cards.push(el);
      feed.appendChild(el);
      observer.observe(el);
      F.rendered++;
      if (item.type === 'recall' && !item.answered) break;
    }
  }

  function card(item, index) {
    const el = document.createElement('article');
    el.className = 'feed-card is-' + item.type;
    el.dataset.index = index;
    const { pair } = item;
    if (item.type === 'intro') {
      el.innerHTML = `
        <span class="feed-tag"></span>
        <div class="feed-word" lang="${F.lang}"></div>
        <button class="feed-speak" type="button" aria-label="Lyssna på ordet">🔊</button>
        <div class="feed-line" aria-hidden="true"></div>
        <div class="feed-sv" lang="sv"></div>
        <div class="feed-next" aria-hidden="true"><span class="feed-dwell"><i></i></span><span class="feed-next-text">Läs ordet…</span></div>`;
      el.querySelector('.feed-tag').textContent = item.again ? '↺ En gång till' : '✦ Nytt ord';
      el.querySelector('.feed-word').textContent = pair.en;
      el.querySelector('.feed-sv').textContent = pair.sv;
      el.querySelector('.feed-speak').onclick = () => UI.speak(pair.en, F.lang);
      el.setAttribute('aria-label', `Nytt ord: ${pair.en} betyder ${pair.sv}`);
    } else if (item.type === 'recall') {
      const others = P.shuffle(F.pairs.filter((p) => lower(p.sv) !== lower(pair.sv)));
      const wrong = others[0] || { sv: '—' };
      item.options = P.shuffle([pair.sv, wrong.sv]);
      el.innerHTML = `
        <span class="feed-tag">${item.retry ? '↺ Revansch' : '? Minns du?'}</span>
        <div class="feed-word" lang="${F.lang}"></div>
        <p class="feed-ask">Vad betyder ordet?</p>
        <div class="feed-options"></div>
        <p class="feed-gate" role="status">🔒 Svara för att låsa upp nästa ord</p>`;
      el.querySelector('.feed-word').textContent = pair.en;
      const wrap = el.querySelector('.feed-options');
      item.options.forEach((sv, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'choice feed-option';
        b.lang = 'sv';
        b.innerHTML = `<span class="option-key">${i + 1}</span><span class="choice-text"></span>`;
        b.lastChild.textContent = sv;
        b.onclick = () => answer(item, sv);
        wrap.appendChild(b);
      });
    } else if (item.type === 'milestone') {
      const done = F.words.slice(0, item.upTo);
      el.innerHTML = `
        <span class="feed-tag">★ Delmål</span>
        <div class="feed-ring" role="img"><span></span></div>
        <h3 class="feed-title"></h3>
        <ul class="feed-list"></ul>
        <div class="feed-next is-ready" aria-hidden="true"><span class="feed-next-text">↓ Fortsätt</span></div>`;
      const pct = Math.round((item.upTo / F.words.length) * 100);
      el.querySelector('.feed-ring').style.setProperty('--pct', pct);
      el.querySelector('.feed-ring span').textContent = `${item.upTo}/${F.words.length}`;
      el.querySelector('.feed-ring').setAttribute('aria-label', `${item.upTo} av ${F.words.length} ord`);
      el.querySelector('.feed-title').textContent = item.upTo === BATCH ? 'Bra start! Tre ord i bagaget.' : `${item.upTo} ord avklarade!`;
      const list = el.querySelector('.feed-list');
      for (const p of done.slice(-BATCH)) {
        const li = document.createElement('li');
        li.innerHTML = '<b></b><span></span>';
        li.firstChild.textContent = p.en;
        li.firstChild.lang = F.lang;
        li.lastChild.textContent = p.sv;
        list.appendChild(li);
      }
    } else {
      el.innerHTML = `
        <span class="feed-tag">🏁 Klart</span>
        <div class="feed-ring is-full" role="img"><span>✓</span></div>
        <h3 class="feed-title">Flödet är klart!</h3>
        <p class="feed-ask"></p>
        <button class="btn btn-primary feed-finish" type="button">Se resultat</button>`;
      el.querySelector('.feed-ask').textContent = `Du har gått igenom ${F.words.length} ord. Missade ord kommer först nästa gång.`;
      el.querySelector('.feed-finish').onclick = finish;
    }
    return el;
  }

  // ---------- Answering a gate ----------
  function answer(item, sv) {
    if (item.answered) return;
    item.answered = true;
    const ok = sv === item.pair.sv;
    F.answered++;
    if (!item.retry) Meta.answer({ lang: F.lang, word: item.pair.en, ok });
    const el = item.el;
    el.querySelectorAll('.feed-option').forEach((b) => {
      b.disabled = true;
      const value = b.lastChild.textContent;
      b.classList.add(value === item.pair.sv ? 'is-right' : value === sv ? 'is-wrong' : 'is-dim');
    });
    const gate = el.querySelector('.feed-gate');
    if (ok) {
      F.learned.add(item.pair.en);
      if (!item.retry) F.firstTry++;
      gate.textContent = '↓ Rätt! Scrolla vidare';
      el.classList.add('is-correct');
      UI.sfx.correct();
      UI.buzz(12);
    } else {
      F.missed.push({ word: item.pair.en, note: item.pair.sv });
      F.retries++;
      gate.textContent = `${item.pair.en} = ${item.pair.sv}. Det kommer tillbaka strax ↓`;
      el.classList.add('is-wrong', 'shake');
      UI.sfx.wrong();
      UI.buzz([30, 40, 30]);
      // Meet it again soon: a fresh card right away, the question a few cards later.
      const at = F.rendered;
      F.queue.splice(at, 0, { type: 'intro', pair: item.pair, again: true });
      F.queue.splice(Math.min(at + 3, F.queue.length - 1), 0, { type: 'recall', pair: item.pair, retry: true });
    }
    gate.classList.add('is-open');
    renderUntilGate();
    renderProgress();
  }

  // ---------- Scroll behaviour ----------
  function onIntersect(entries) {
    if (!F) return;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const index = Number(e.target.dataset.index);
      if (index === F.active || F.bouncing) continue;
      const prev = F.queue[F.active];
      // Flicked past a new word without reading it: bounce back.
      if (prev && prev.type === 'intro' && !prev.ready && index > F.active) {
        bounceBack(prev);
        return;
      }
      activate(index);
    }
  }

  function bounceBack(item) {
    F.bouncing = true;
    item.el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    item.el.classList.remove('is-nudged');
    void item.el.offsetWidth;
    item.el.classList.add('is-nudged');
    toast('För snabbt! Ge ordet en sekund 👀');
    UI.buzz([20, 30, 20]);
    setTimeout(() => {
      if (!F) return;
      F.bouncing = false;
      activate(F.cards.indexOf(item.el));
    }, 550);
  }

  function activate(index) {
    const item = F.queue[index];
    if (!item) return;
    F.cards.forEach((c, i) => c.classList.toggle('is-active', i === index));
    F.active = index;
    F.enteredAt = performance.now();
    if (item.type === 'intro' && !item.ready) {
      const el = item.el;
      el.classList.add('is-reading');
      clearTimeout(item.timer);
      item.timer = setTimeout(() => {
        if (!F || F.active !== index) return;
        item.ready = true;
        el.classList.remove('is-reading');
        el.classList.add('is-ready');
        el.querySelector('.feed-next-text').textContent = '↓ Scrolla vidare';
        Meta.seen({ lang: F.lang, word: item.pair.en });
      }, DWELL_MS);
    }
    renderProgress();
  }

  function go(delta) {
    const target = F.cards[F.active + delta];
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (delta > 0 && F.queue[F.active]?.type === 'recall' && !F.queue[F.active].answered) {
      toast('Svara först – då låses nästa ord upp 🔒');
      F.cards[F.active].classList.remove('is-nudged');
      void F.cards[F.active].offsetWidth;
      F.cards[F.active].classList.add('is-nudged');
    }
  }

  function renderProgress() {
    const total = F.words.length;
    const learned = F.learned.size;
    $('feed-fill').style.transform = `scaleX(${learned / total})`;
    $('scroll-right').textContent = `${learned}/${total} ord`;
    $('scroll-progress').textContent = F.queue[F.active]?.type === 'recall' ? 'Minns du?' : '';
  }

  function toast(text) {
    const t = $('feed-toast');
    t.textContent = text;
    t.classList.remove('is-on');
    void t.offsetWidth;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 1800);
  }

  function stop() {
    observer?.disconnect();
    observer = null;
    if (F) F.queue.forEach((i) => clearTimeout(i.timer));
  }

  function finish() {
    if (!F) return;
    const g = F;
    stop();
    F = null;
    const seconds = Math.round((performance.now() - g.started) / 1000);
    UI.showResults({
      score: g.learned.size,
      scoreLabel: 'Ord lärda',
      title: g.learned.size === g.words.length ? 'Flödet klart!' : 'Bra scrollat!',
      message: 'Orden du missade kommer först nästa gång – så fastnar de.',
      stats: [
        [g.firstTry, 'Rätt direkt'],
        [g.retries, 'Repeterade'],
        [`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, 'Tid'],
      ],
      missed: g.missed,
    });
  }

  $('scroll-quit').onclick = finish;

  window.SpellModes.scroll = {
    start,
    onKey(e) {
      if (!F) return;
      if (e.key === 'Escape') return finish();
      if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); return go(1); }
      if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); return go(-1); }
      const item = F.queue[F.active];
      const n = Number(e.key);
      if (item?.type === 'recall' && !item.answered && (n === 1 || n === 2)) answer(item, item.options[n - 1]);
    },
  };
})();
