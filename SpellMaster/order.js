/*
 * Ordna (Plugga text): put the steps of a process, a timeline or a chain of
 * causes in the right order. Drag a card up or down, or tap two cards to swap
 * them; with the keyboard, pick a card with Enter and move it with ↑ / ↓.
 * "Kolla" shows which cards are right. Two tries, then the right order is shown.
 * Scroll to the next task (scrollnext.js).
 */
(function () {
  const UI = window.SpellUI;
  const P = window.SpellPairs;
  const { $ } = UI;
  const TRIES = 2;

  let O = null;
  let drag = null;

  function start({ tasks, lang, run, onItem }) {
    O = { tasks, lang, run, onItem, index: -1, perfect: 0, solved: 0, missed: [], started: performance.now() };
    UI.show('order');
    next();
  }

  function next() {
    O.index++;
    if (O.index >= O.tasks.length) return finish();
    const task = O.tasks[O.index];
    // Shuffle until the order differs from the answer.
    let order = task.steps.map((_, i) => i);
    for (let n = 0; n < 6 && order.every((v, i) => v === i); n++) order = P.shuffle(order);
    O.order = order;
    O.tries = 0;
    O.picked = null;
    O.locked = false;
    $('order-title').textContent = task.title;
    $('order-title').lang = task.fromFacts ? 'sv' : O.lang;
    $('order-progress').textContent = `${O.index + 1} / ${O.tasks.length}`;
    $('order-note').textContent = 'Dra korten eller tryck på två för att byta plats.';
    $('order-note').className = 'order-note';
    $('order-check').hidden = false;
    $('order-check').disabled = false;
    render();
  }

  function render(status) {
    const list = $('order-list');
    list.innerHTML = '';
    const task = O.tasks[O.index];
    O.order.forEach((stepIndex, pos) => {
      const li = document.createElement('li');
      li.className = 'order-item';
      li.tabIndex = 0;
      li.dataset.pos = pos;
      li.lang = task.fromFacts ? O.lang : O.lang;
      li.innerHTML = '<span class="order-num" aria-hidden="true"></span><span class="order-text"></span><span class="order-grip" aria-hidden="true">⠿</span>';
      li.querySelector('.order-num').textContent = pos + 1;
      li.querySelector('.order-text').textContent = task.steps[stepIndex];
      li.setAttribute('aria-label', `${pos + 1}: ${task.steps[stepIndex]}`);
      if (status) li.classList.add(stepIndex === pos ? 'is-right' : 'is-wrong');
      if (O.picked === pos) li.classList.add('is-picked');
      li.addEventListener('pointerdown', (e) => pointerDown(e, li));
      li.addEventListener('keydown', (e) => itemKey(e, pos));
      list.appendChild(li);
    });
  }

  // ---------- Drag ----------
  function pointerDown(e, li) {
    if (O.locked || e.button > 0) return;
    const rect = li.getBoundingClientRect();
    drag = { li, pos: Number(li.dataset.pos), startY: e.clientY, y: e.clientY, moved: false, h: rect.height, id: e.pointerId };
    try { li.setPointerCapture(e.pointerId); } catch { /* no live pointer to capture: still works within the card */ }
    li.addEventListener('pointermove', pointerMove);
    li.addEventListener('pointerup', pointerUp);
    li.addEventListener('pointercancel', pointerUp);
  }

  function pointerMove(e) {
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) { drag.moved = true; drag.li.classList.add('is-dragging'); O.picked = null; }
    e.preventDefault();
    drag.li.style.transform = `translateY(${dy}px)`;
    // Slide the cards it passes out of the way.
    const items = [...$('order-list').children];
    const gap = drag.h + 8;
    const target = Math.max(0, Math.min(items.length - 1, drag.pos + Math.round(dy / gap)));
    items.forEach((el, i) => {
      if (el === drag.li) return;
      let shift = 0;
      if (target > drag.pos && i > drag.pos && i <= target) shift = -gap;
      if (target < drag.pos && i < drag.pos && i >= target) shift = gap;
      el.style.transform = shift ? `translateY(${shift}px)` : '';
    });
    drag.target = target;
  }

  function pointerUp(e) {
    if (!drag) return;
    const { li, moved, pos, target } = drag;
    li.removeEventListener('pointermove', pointerMove);
    li.removeEventListener('pointerup', pointerUp);
    li.removeEventListener('pointercancel', pointerUp);
    drag = null;
    if (moved) {
      if (target != null && target !== pos) move(pos, target);
      else render();
      UI.buzz(6);
      return;
    }
    tap(pos);
  }

  function move(from, to) {
    const [step] = O.order.splice(from, 1);
    O.order.splice(to, 0, step);
    clearMarks();
    render();
  }

  // ---------- Tap two to swap ----------
  function tap(pos) {
    if (O.locked) return;
    if (O.picked == null) { O.picked = pos; render(); return; }
    if (O.picked !== pos) {
      [O.order[O.picked], O.order[pos]] = [O.order[pos], O.order[O.picked]];
      UI.buzz(6);
    }
    O.picked = null;
    clearMarks();
    render();
  }

  function itemKey(e, pos) {
    if (O.locked) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); O.picked = O.picked === pos ? null : pos; render(); focusAt(pos); return; }
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && O.picked === pos) {
      e.preventDefault();
      e.stopPropagation();
      const to = pos + (e.key === 'ArrowUp' ? -1 : 1);
      if (to < 0 || to >= O.order.length) return;
      move(pos, to);
      O.picked = to;
      render();
      focusAt(to);
    }
  }
  const focusAt = (pos) => $('order-list').children[pos]?.focus();

  function clearMarks() {
    if ($('order-note').classList.contains('is-wrong')) {
      $('order-note').textContent = 'Dra korten eller tryck på två för att byta plats.';
      $('order-note').className = 'order-note';
    }
  }

  // ---------- Check ----------
  function check() {
    if (!O || O.locked) return;
    O.tries++;
    O.picked = null;
    const task = O.tasks[O.index];
    const right = O.order.filter((s, i) => s === i).length;
    const ok = right === O.order.length;
    if (ok || O.tries >= TRIES) {
      O.locked = true;
      if (ok) {
        O.solved++;
        if (O.tries === 1) O.perfect++;
        $('order-note').textContent = O.tries === 1 ? 'Perfekt ordning! 🎉' : 'Rätt till slut!';
        $('order-note').className = 'order-note is-right';
        UI.sfx.correct();
        UI.buzz(12);
      } else {
        O.missed.push({ word: task.title, note: task.steps.join(' → ') });
        O.order = task.steps.map((_, i) => i);
        $('order-note').textContent = 'Så här är den rätta ordningen.';
        $('order-note').className = 'order-note is-shown';
        UI.sfx.wrong();
      }
      O.onItem?.(task, ok && O.tries === 1);
      render(true);
      $('order-check').hidden = true;
      const run = O;
      if (O.index + 1 >= O.tasks.length) setTimeout(() => { if (O === run) next(); }, 1600);
      else UI.scrollNext('order', () => { if (O === run) next(); });
      return;
    }
    render(true);
    $('order-note').textContent = `${right} av ${O.order.length} på rätt plats. Försök igen!`;
    $('order-note').className = 'order-note is-wrong';
    $('order-card').classList.remove('shake');
    void $('order-card').offsetWidth;
    $('order-card').classList.add('shake');
    UI.buzz([30, 40, 30]);
  }

  function finish() {
    if (!O) return;
    const g = O;
    O = null;
    drag = null;
    const seconds = Math.round((performance.now() - g.started) / 1000);
    UI.showResults({
      score: g.solved,
      scoreLabel: 'Ordningar klara',
      title: g.perfect === g.tasks.length ? 'Allt i rätt ordning!' : 'Bra ordnat!',
      message: 'Ordningarna du missade kommer först nästa gång.',
      stats: [
        [g.perfect, 'Rätt direkt'],
        [g.solved, 'Klarade'],
        [`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, 'Tid'],
      ],
      missed: g.missed,
      ...(g.run || {}),
    });
  }

  $('order-check').onclick = check;
  $('order-quit').onclick = finish;

  window.SpellModes.order = {
    start,
    onKey(e) {
      if (!O) return;
      if (e.key === 'Escape') return finish();
      if (e.key === 'Enter' && !e.target.closest('.order-item, button')) { e.preventDefault(); check(); }
    },
  };
})();
