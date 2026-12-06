/*
 * Scrolla vidare: the shared "next question" gesture.
 *
 * SkrollSkola moves from one question to the next the way a feed does: after
 * you answer, the card waits for you to scroll it away. Drag up on a phone,
 * scroll the mouse wheel or trackpad, or press ↓ / mellanslag / Enter.
 * The "↓ Scrolla vidare" pill can also be tapped.
 *
 * Before an answer the gesture does nothing, so a question can't be skipped.
 * Modes where scrolling doesn't fit keep their own flow: Svep (the swipe is
 * the answer), Flash (hands-off reading), Bento and Memory (tile grids) and
 * Flöde (a real scrolling feed already).
 *
 * Use: UI.scrollNext('quiz', () => next())  after showing the answer.
 */
(function () {
  const UI = window.SpellUI;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const GUARD_MS = 250;   // ignore wheel/drag momentum left over from answering
  const WHEEL_PX = 40;    // scroll distance that counts as "next"
  const DRAG_PX = 70;     // drag distance that counts as "next"
  const FLICK = 0.45;     // px/ms: a quick flick counts even if it is short
  const KEYS = ['ArrowDown', 'PageDown', ' ', 'Enter'];

  let armed = null;

  const stageOf = (screen) => screen.querySelector('.play-area, .build-area') || screen;

  function pillFor(screen) {
    let pill = screen.querySelector('.scroll-next');
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'scroll-next';
      pill.innerHTML = '<span class="scroll-next-arrow" aria-hidden="true">↓</span><span class="scroll-next-text"></span>';
      pill.addEventListener('click', () => advance());
      screen.appendChild(pill);
    }
    return pill;
  }

  /** Wait for the scroll gesture on screen `id`, then call `go` to show the next question. */
  function arm(id, go, { label = 'Scrolla vidare' } = {}) {
    cancel();
    const screen = document.getElementById(id);
    if (!screen) return go();
    const pill = pillFor(screen);
    pill.querySelector('.scroll-next-text').textContent = label;
    pill.setAttribute('aria-label', label + ' till nästa fråga');
    armed = { screen, stage: stageOf(screen), go, pill, wheel: 0, at: performance.now(), touch: null };
    screen.classList.add('is-scroll-ready');
    pill.classList.add('is-on');
  }

  /** Forget a waiting gesture, e.g. when the game ends or the screen changes. */
  function cancel() {
    if (!armed) return;
    const { screen, stage, pill } = armed;
    armed = null;
    screen.classList.remove('is-scroll-ready');
    pill.classList.remove('is-on');
    stage.style.transform = '';
    stage.style.opacity = '';
    stage.style.transition = '';
  }

  const live = () => armed && armed.screen.classList.contains('is-active') ? armed : (cancel(), null);
  const settled = (a) => performance.now() - a.at > GUARD_MS;

  /** Slide the answered card up and away, show the next question, slide it in from below. */
  function advance() {
    const a = live();
    if (!a) return;
    const { screen, stage, go } = a;
    const from = stage.style.transform || 'translateY(0px)';
    const fromOpacity = stage.style.opacity || '1';
    cancel();
    UI.buzz(8);
    if (reduced.matches || !stage.animate) {
      go();
      stage.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      return;
    }
    screen.classList.add('is-sliding');
    const out = stage.animate(
      [{ transform: from, opacity: fromOpacity }, { transform: 'translateY(-45vh)', opacity: 0 }],
      { duration: 190, easing: 'cubic-bezier(.5,0,1,.6)', fill: 'forwards' },
    );
    out.onfinish = () => {
      go();
      const into = stage.animate(
        [{ transform: 'translateY(45vh)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
        { duration: 340, easing: 'cubic-bezier(.15,.85,.25,1)' },
      );
      out.cancel();
      into.onfinish = () => screen.classList.remove('is-sliding');
    };
  }

  /** Pull the pill's attention when someone scrolls before answering. */
  function nudge(screen) {
    const s = screen || document.querySelector('.screen.is-active');
    if (!s || !s.dataset.scrollNext) return;
    const stage = stageOf(s);
    if (!stage.animate || reduced.matches) return;
    stage.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-14px)' }, { transform: 'translateY(0)' }], { duration: 260, easing: 'ease-out' });
  }

  // ---------- Mouse wheel and trackpad ----------
  let nudgedAt = 0;
  document.addEventListener('wheel', (e) => {
    const screen = e.target.closest?.('.screen[data-scroll-next]');
    if (!screen) return;
    const a = live();
    if (!a || a.screen !== screen) {
      // Not answered yet: a small bounce says "answer first".
      if (e.deltaY > 20 && performance.now() - nudgedAt > 900 && screen.scrollHeight <= screen.clientHeight + 4) { nudgedAt = performance.now(); nudge(screen); }
      return;
    }
    e.preventDefault();
    if (!settled(a) || e.deltaY <= 0) return;
    a.wheel += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    if (a.wheel >= WHEEL_PX) advance();
  }, { passive: false });

  // ---------- Touch: drag the card up like a feed ----------
  document.addEventListener('touchstart', (e) => {
    const a = live();
    if (!a || !a.screen.contains(e.target) || e.touches.length > 1 || e.target.closest('.scroll-next')) return;
    const t = e.touches[0];
    a.touch = { x: t.clientX, y: t.clientY, t: performance.now(), dy: 0, dragging: false };
    a.stage.style.transition = 'none';
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    const a = armed;
    if (!a || !a.touch) return;
    const t = e.touches[0];
    const dx = t.clientX - a.touch.x;
    const dy = t.clientY - a.touch.y;
    if (!a.touch.dragging) {
      if (Math.abs(dy) < 8 || Math.abs(dx) > Math.abs(dy)) return;
      a.touch.dragging = true;
    }
    e.preventDefault();
    a.touch.dy = dy;
    // Up follows the finger; down only gives a little.
    const shift = dy < 0 ? dy : dy * 0.25;
    a.stage.style.transform = `translateY(${shift}px)`;
    a.stage.style.opacity = String(Math.max(0.35, 1 + Math.min(0, dy) / 500));
  }, { passive: false });

  function touchEnd() {
    const a = armed;
    if (!a || !a.touch) return;
    const { dy, t, dragging } = a.touch;
    a.touch = null;
    if (!dragging) return;
    const speed = -dy / Math.max(1, performance.now() - t);
    if (settled(a) && (dy <= -DRAG_PX || (dy < -24 && speed > FLICK))) return advance();
    a.stage.style.transition = 'transform .28s cubic-bezier(.2,.9,.3,1.2), opacity .28s';
    a.stage.style.transform = '';
    a.stage.style.opacity = '';
  }
  document.addEventListener('touchend', touchEnd);
  document.addEventListener('touchcancel', touchEnd);

  // ---------- Keyboard: ↓, Page Down, space or Enter ----------
  // Capture on window runs before the modes' own key handlers.
  window.addEventListener('keydown', (e) => {
    if (!KEYS.includes(e.key) || !live() || e.target.closest?.('textarea, select') || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) advance();
  }, true);

  /**
   * Put a hook headline in an element. A leading emoji gets its own span so it keeps its
   * colours (the gradient text style would turn it into a flat shape).
   */
  UI.setHook = (el, text) => {
    el.textContent = '';
    const m = String(text || '').match(/^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})[\u{FE0F}\u{200D}\p{Extended_Pictographic}\p{Regional_Indicator}]*)\s*/u);
    if (m) {
      const icon = document.createElement('span');
      icon.className = 'hook-emoji';
      icon.textContent = m[1] + ' ';
      el.appendChild(icon);
    }
    const words = document.createElement('span');
    words.className = 'hook-text';
    words.textContent = m ? text.slice(m[0].length) : text;
    el.appendChild(words);
  };

  /** A times-table picture: rows × cols dots, grouped by row. Hidden when there is none. */
  UI.renderDots = (el, dots) => {
    if (!el) return;
    el.innerHTML = '';
    el.hidden = !dots;
    if (!dots) return;
    el.style.setProperty('--cols', dots.cols);
    el.classList.toggle('is-big', dots.rows * dots.cols > 40);
    for (let r = 0; r < dots.rows; r++) {
      const row = document.createElement('span');
      row.className = 'fact-dots-row';
      row.style.setProperty('--row', r);
      for (let c = 0; c < dots.cols; c++) row.appendChild(document.createElement('i'));
      el.appendChild(row);
    }
  };

  UI.scrollNext = arm;
  UI.scrollNext.cancel = cancel;
  UI.scrollNext.isWaiting = () => Boolean(live());
})();
