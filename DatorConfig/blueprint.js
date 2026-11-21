// Dator Config – isometrisk sprängskiss (blueprint) ritad som SVG.
// Varje del är en eller flera lådor i ett 3D-koordinatsystem (mm-ish) som projiceras isometriskt.
(function (root) {
  const C = 0.866, S = 1;
  const P = (x, y, z) => [(x - y) * C * S, (x + y) * 0.5 * S - z * S];
  const pt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const NS = 'vector-effect="non-scaling-stroke"';

  function box(b) {
    const { x, y, z, w, d, h } = b;
    const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const front = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const side = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
    const [ox, oy] = P(x, y, z + h);
    const m = `matrix(${C * S},${0.5 * S},${-C * S},${0.5 * S},${ox.toFixed(1)},${oy.toFixed(1)})`;
    return `
      <polygon class="face face-side" points="${side.map(pt).join(' ')}" ${NS}/>
      <polygon class="face face-front" points="${front.map(pt).join(' ')}" ${NS}/>
      <polygon class="face face-top" points="${top.map(pt).join(' ')}" ${NS}/>
      <g class="detail" transform="${m}">${b.detail || ''}</g>`;
  }

  // --- detaljritningar i lokala koordinater (u = bredd, v = djup) ---
  const rect = (x, y, w, h, cls = '') => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" ${NS}/>`;
  const circ = (cx, cy, r, cls = '') => `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${r}" ${NS}/>`;
  const line = (x1, y1, x2, y2, cls = '') => `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${NS}/>`;

  function fan(cx, cy, r) {
    let s = circ(cx, cy, r) + circ(cx, cy, r * 0.28);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const a2 = a + 0.6;
      s += `<path d="M${cx + Math.cos(a) * r * 0.3},${cy + Math.sin(a) * r * 0.3} Q${cx + Math.cos(a + 0.5) * r * 0.75},${cy + Math.sin(a + 0.5) * r * 0.75} ${cx + Math.cos(a2) * r * 0.92},${cy + Math.sin(a2) * r * 0.92}" ${NS}/>`;
    }
    return s;
  }

  function moboDetail(L, slots) {
    let s = rect(100, 40, 44, 44, 'hl') + rect(106, 46, 32, 32);               // sockel
    for (let i = 0; i < slots; i++) s += rect(168 + i * 13, 18, 6, 133);       // RAM-platser
    s += rect(20, 18, 70, 16) + rect(20, 18, 16, 70);                           // VRM-kylflänsar
    s += rect(18, 168, 205, 8, 'hl') + rect(18, 210, 110, 6);                   // PCIe
    if (L > 260) s += rect(18, 250, 205, 6);
    s += rect(40, 134, 82, 16);                                                 // M.2
    s += rect(160, L - 78, 52, 52) + line(160, L - 52, 212, L - 52);           // chipset
    s += rect(0, 10, 6, 150);                                                   // I/O
    for (let i = 0; i < 6; i++) s += circ(i % 2 ? 236 : 8, 10 + Math.floor(i / 2) * (L - 20) / 2, 3);
    return s;
  }

  function finLines(w, d, n) {
    let s = '';
    for (let i = 1; i < n; i++) s += line(4, (d / n) * i, w - 4, (d / n) * i);
    return s;
  }

  // Bygger scenens delar utifrån bygget. Ej valda delar ritas som standardformer (spöken).
  function scene(build) {
    const form = build.form ? build.form.ff : 'ATX';
    const L = form === 'mATX' ? 244 : 305;
    const parts = [];
    const add = (cat, boxes, anchor) => parts.push({ cat, boxes, anchor });

    // Nätaggregat
    add('psu', [{ x: 70, y: L + 30, z: -300, w: 150, d: 140, h: 86,
      detail: rect(6, 6, 138, 128) + fan(75, 70, 55) + rect(118, 108, 22, 22) }]);

    // Chassi (bricka/låda)
    const cw = form === 'mATX' ? 290 : 320, cd = L + 200;
    let cdet = rect(10, 10, cw - 20, cd - 20) + rect(cw - 120, cd - 150, 105, 135, 'hl');
    for (let i = 0; i < 4; i++) cdet += circ(cw - 30, 40 + i * 45, 9);
    for (let i = 0; i < 3; i++) cdet += rect(20 + i * 55, cd - 30, 40, 10);
    add('case', [{ x: -40, y: -40, z: -200, w: cw, d: cd, h: 34, detail: cdet }]);

    // Chassifläktar
    const fanCount = build.fans ? Math.min(3, build.fans.count || 0) : 3;
    const fsz = build.fans && build.fans.size === 140 ? 140 : 120;
    const fboxes = [];
    for (let i = 0; i < Math.max(fanCount, build.fans ? 0 : 3); i++) {
      fboxes.push({ x: -230, y: -20 + i * (fsz + 18), z: -110, w: fsz, d: fsz, h: 25,
        detail: rect(0, 0, fsz, fsz) + fan(fsz / 2, fsz / 2, fsz * 0.45) });
    }
    if (!fboxes.length) fboxes.push({ x: -230, y: 0, z: -110, w: 120, d: 120, h: 2, detail: line(0, 0, 120, 120) + line(120, 0, 0, 120) });
    add('fans', fboxes);

    // RGB-list
    let dots = '';
    for (let i = 0; i < 14; i++) dots += circ(5, 12 + i * ((L - 20) / 14), 2.6, `led led-${i % 6}`);
    add('rgb', [{ x: 300, y: 0, z: -90, w: 10, d: L, h: 4, detail: dots }]);

    // Moderkort
    const slots = build.mobo ? build.mobo.ramSlots : 4;
    add('mobo', [{ x: 0, y: 0, z: 0, w: 244, d: L, h: 4, detail: moboDetail(L, slots) }]);

    // Lagring
    const st = build.storage;
    if (st && st.kind === 'SATA') {
      add('storage', [{ x: 330, y: 170, z: -40, w: 100, d: 70, h: 7, detail: rect(5, 5, 90, 60) + rect(80, 25, 15, 20, 'hl') }]);
    } else {
      let chips = rect(0, 0, 80, 22) + rect(70, 6, 8, 10, 'hl');
      for (let i = 0; i < 3; i++) chips += rect(6 + i * 20, 4, 15, 14);
      add('storage', [{ x: 40, y: 134, z: 30, w: 80, d: 22, h: 3, detail: chips }]);
    }

    // Grafikkort
    const g = build.gpu;
    if (g && g.integrated) {
      add('gpu', [{ x: 18, y: 168, z: 40, w: 205, d: 8, h: 1, detail: '' }]);
    } else {
      const glen = g ? g.length : 290;
      const nf = glen >= 285 ? 3 : 2;
      let gd = rect(4, 4, glen - 8, 107) + rect(0, 112, glen * 0.75, 3, 'hl');
      for (let i = 0; i < nf; i++) gd += fan((glen / nf) * (i + 0.5), 56, Math.min(46, glen / nf / 2 - 4));
      add('gpu', [{ x: -20, y: 150, z: 60, w: glen, d: 115, h: 40, detail: gd }]);
    }

    // Processor
    let cpuDet = rect(3, 3, 34, 34) + rect(9, 9, 22, 22, 'hl');
    add('cpu', [{ x: 102, y: 42, z: 70, w: 40, d: 40, h: 5, detail: cpuDet }]);

    // RAM
    const sticks = build.ram ? build.ram.sticks : 2;
    const rboxes = [];
    for (let i = 0; i < sticks; i++) {
      let chips = '';
      for (let c = 0; c < 8; c++) chips += rect(1, 6 + c * 16, 4, 12);
      rboxes.push({ x: 168 + i * 13, y: 18, z: 90, w: 6, d: 133, h: 34, detail: chips + (build.ram && build.ram.rgb ? rect(0, 0, 6, 133, 'hl') : '') });
    }
    add('ram', rboxes);

    // Kylare
    const co = build.cooler;
    if (co && co.kind === 'aio') {
      const rw = co.rad;
      let rd = rect(0, 0, rw, 120) + finLines(rw, 120, 14);
      for (let i = 0; i < rw / 120; i++) rd += fan(60 + i * 120, 60, 52);
      add('cooler', [
        { x: 97, y: 37, z: 150, w: 50, d: 50, h: 26, detail: circ(25, 25, 20) + circ(25, 25, 10, 'hl') },
        { x: -60, y: -230, z: 260, w: rw, d: 120, h: 27, detail: rd },
      ]);
    } else {
      const hh = co ? Math.max(14, co.height * 0.55) : 85;
      add('cooler', [{ x: 72, y: 28, z: 150, w: 100, d: 72, h: hh,
        detail: finLines(100, 72, 12) + (hh > 30 ? fan(50, 36, 34) : '') }]);
    }

    // Formfaktor – markeras via moderkortets kontur
    parts.forEach((p) => {
      const b0 = p.boxes[0];
      p.z = b0.z;
      p.anchor = P(b0.x + b0.w / 2, b0.y + b0.d / 2, b0.z + b0.h);
    });
    return { parts, L };
  }

  function render(svg, build, activeCat, names, onPick) {
    const { parts } = scene(build);
    parts.sort((a, b) => a.z - b.z);

    // bbox
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    parts.forEach((p) => p.boxes.forEach((b) => {
      [[b.x, b.y, b.z], [b.x + b.w, b.y, b.z], [b.x, b.y + b.d, b.z], [b.x + b.w, b.y + b.d, b.z],
       [b.x, b.y, b.z + b.h], [b.x + b.w, b.y + b.d, b.z + b.h], [b.x + b.w, b.y, b.z + b.h], [b.x, b.y + b.d, b.z + b.h]]
        .forEach(([x, y, z]) => { const q = P(x, y, z); minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]); });
    }));

    const cx = (minX + maxX) / 2;
    const labelW = 290;
    const lx = minX - 50, rx = maxX + 50;

    // Etiketter – vänster/höger, utspridda vertikalt
    const labels = parts.filter((p) => p.cat !== 'form').map((p) => ({ p, side: p.anchor[0] < cx ? 'L' : 'R', y: p.anchor[1] }));
    ['L', 'R'].forEach((side) => {
      const list = labels.filter((l) => l.side === side).sort((a, b) => a.y - b.y);
      const gap = 62;
      for (let i = 1; i < list.length; i++) if (list[i].y - list[i - 1].y < gap) list[i].y = list[i - 1].y + gap;
      maxY = Math.max(maxY, ...list.map((l) => l.y + 20));
      minY = Math.min(minY, ...list.map((l) => l.y - 30));
    });

    const vb = [lx - labelW - 10, minY - 40, rx - lx + labelW * 2 + 20, maxY - minY + 80];
    svg.setAttribute('viewBox', vb.map((n) => n.toFixed(0)).join(' '));

    let out = `<defs>
      <pattern id="grid-s" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" class="grid-line"/></pattern>
      <pattern id="grid-l" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#grid-s)"/><path d="M100 0H0V100" class="grid-line grid-major"/></pattern>
      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="url(#grid-l)"/>`;

    // Lodräta monteringslinjer (streckade) mellan delarna
    const mount = (x, y, z1, z2) => { const a = P(x, y, z1), b = P(x, y, z2); return `<line class="mount" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`; };
    out += mount(122, 62, 9, 70) + mount(122, 62, 75, 150) + mount(80, 145, 4, 30) + mount(-20, 150, 4, 60)
      + mount(0, 0, -166, 0) + mount(244, 0, -166, 0) + mount(160, 300, -270, -166);

    parts.forEach((p) => {
      const selected = !!build[p.cat];
      const cls = ['part', selected ? 'is-selected' : 'is-ghost', p.cat === activeCat ? 'is-active' : '', activeCat === 'form' && p.cat === 'mobo' ? 'is-active' : ''].join(' ');
      out += `<g class="${cls}" data-cat="${p.cat}" tabindex="0" role="button" aria-label="${names[p.cat].cat}">${p.boxes.map(box).join('')}</g>`;
    });

    labels.forEach((l) => {
      const { p, side } = l;
      const active = p.cat === activeCat;
      const x = side === 'L' ? lx : rx;
      const a = p.anchor;
      const sel = names[p.cat];
      const anchorTxt = side === 'L' ? 'end' : 'start';
      out += `<g class="callout ${active ? 'is-active' : ''} ${build[p.cat] ? 'is-selected' : ''}" data-cat="${p.cat}">
        <polyline points="${a[0]},${a[1]} ${x + (side === 'L' ? 18 : -18)},${l.y} ${x},${l.y}" />
        <circle class="anchor-dot" cx="${a[0]}" cy="${a[1]}" r="${active ? 5 : 3}"/>
        ${active ? `<circle class="anchor-pulse" cx="${a[0]}" cy="${a[1]}" r="5"/>` : ''}
        <text x="${x + (side === 'L' ? -6 : 6)}" y="${l.y - 8}" text-anchor="${anchorTxt}" class="lbl-cat">${sel.cat.toUpperCase()}</text>
        <text x="${x + (side === 'L' ? -6 : 6)}" y="${l.y + 14}" text-anchor="${anchorTxt}" class="lbl-name">${escapeXml(sel.item.length > 34 ? sel.item.slice(0, 33) + "…" : sel.item)}</text>
      </g>`;
    });

    svg.innerHTML = out;
    svg.querySelectorAll('[data-cat]').forEach((el) => {
      el.addEventListener('click', () => onPick(el.dataset.cat));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(el.dataset.cat); } });
    });
  }

  function escapeXml(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  root.DC_BLUEPRINT = { render };
})(window);
