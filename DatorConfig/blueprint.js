// Dator Config – isometrisk blueprint av datorn, ritad som SVG.
// Chassit står upprätt med mått från det valda chassit (H × B × D). Sidoglaset är lyft ut mot
// betraktaren som en sprängdel så att man ser in. Alla komponenter sitter på sina riktiga platser.
// Världskoordinater i mm: X = bak → fram, Y = moderkortsbrickan → glassidan, Z = golv → tak.
(function (root) {
  const C = 0.866;
  const NS = 'vector-effect="non-scaling-stroke"';
  const P = (x, y, z) => [(x - y) * C, (x + y) * 0.5 - z];
  const pt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const poly = (pts, cls, extra = '') => `<polygon class="${cls}" points="${pts.map(pt).join(' ')}" ${NS} ${extra}/>`;
  const f1 = (n) => n.toFixed(1);

  // Detaljplan: top (Z-max, u→X, v→Y), front (Y-max, u→X, v nedåt), side (X-max, u→Y, v nedåt)
  const mTop = (o) => `matrix(${C},0.5,${-C},0.5,${f1(o[0])},${f1(o[1])})`;
  const mFront = (o) => `matrix(${C},0.5,0,1,${f1(o[0])},${f1(o[1])})`;
  const mSide = (o) => `matrix(${-C},0.5,0,1,${f1(o[0])},${f1(o[1])})`;

  function box(b) {
    const { x, y, z, w, d, h } = b;
    const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const front = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const side = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
    return poly(side, 'face face-side') + poly(front, 'face face-front') + poly(top, 'face face-top')
      + (b.top ? `<g class="detail" transform="${mTop(P(x, y, z + h))}">${b.top}</g>` : '')
      + (b.front ? `<g class="detail" transform="${mFront(P(x, y + d, z + h))}">${b.front}</g>` : '')
      + (b.side ? `<g class="detail" transform="${mSide(P(x + w, y, z + h))}">${b.side}</g>` : '');
  }

  // --- 2D-ritprimitiver ---
  const rect = (x, y, w, h, cls = '', extra = '') => `<rect class="${cls}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" ${NS} ${extra}/>`;
  const circ = (cx, cy, r, cls = '', extra = '') => `<circle class="${cls}" cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" ${NS} ${extra}/>`;
  const line = (x1, y1, x2, y2, cls = '') => `<line class="${cls}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" ${NS}/>`;
  const swap = (s) => `<g transform="matrix(0,1,1,0,0,0)">${s}</g>`; // byter u/v

  function fan(cx, cy, r) {
    let s = circ(cx, cy, r) + circ(cx, cy, r * 0.28);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      s += `<path d="M${f1(cx + Math.cos(a) * r * 0.3)},${f1(cy + Math.sin(a) * r * 0.3)} Q${f1(cx + Math.cos(a + 0.5) * r * 0.75)},${f1(cy + Math.sin(a + 0.5) * r * 0.75)} ${f1(cx + Math.cos(a + 0.6) * r * 0.92)},${f1(cy + Math.sin(a + 0.6) * r * 0.92)}" ${NS}/>`;
    }
    return s;
  }
  // RGB-ring runt en fläkt (ritas i ljuslagret)
  const ring = (cx, cy, r, i) => circ(cx, cy, r * 0.96, `rgb-ring c${i % 6}`) + circ(cx, cy, r * 0.32, `rgb-ring c${(i + 3) % 6}`);
  function stripes(w, h, n, vertical) {
    let s = '';
    for (let i = 1; i < n; i++) s += vertical ? line((w / n) * i, 2, (w / n) * i, h - 2) : line(2, (h / n) * i, w - 2, (h / n) * i);
    return s;
  }
  // Placering av sockel (s), RAM (r), PCIe (p) och M.2 (m) på kortet, per formfaktor.
  const LAYOUT = {
    ATX: { BW: 244, L: 305, sx: 100, sy: 40, rx: 168, ry: 18, py: 168, mx: 40, my: 134 },
    mATX: { BW: 244, L: 244, sx: 100, sy: 40, rx: 168, ry: 18, py: 168, mx: 40, my: 134 },
    ITX: { BW: 170, L: 170, sx: 40, sy: 30, rx: 125, ry: 10, py: 150, mx: 20, my: 116 },
  };

  function moboDetail(LY, slots) {
    const { BW, L } = LY;
    let s = rect(0, 0, BW, L) + rect(LY.sx, LY.sy, 44, 44, 'hl') + rect(LY.sx + 6, LY.sy + 6, 32, 32);
    for (let i = 0; i < slots; i++) s += rect(LY.rx + i * 13, LY.ry, 6, 133);
    s += rect(LY.sx - 26, 6, Math.min(70, LY.sx + 20), 14) + rect(6, LY.sy - 22, 16, 60);                    // VRM
    s += rect(18, LY.py, BW - 39, 8, 'hl');                                                                  // PCIe x16
    if (L > 200) s += rect(18, LY.py + 42, 110, 6);
    if (L > 260) s += rect(18, LY.py + 82, 205, 6);
    s += rect(LY.mx, LY.my, 82, 16);                                                                         // M.2
    if (L > 200) s += rect(160, L - 78, 52, 52) + line(160, L - 52, 212, L - 52);                            // chipset
    s += rect(0, 10, 6, Math.min(150, L - 20));                                                              // I/O
    for (let i = 0; i < 6; i++) s += circ(i % 2 ? BW - 8 : 8, 10 + Math.floor(i / 2) * (L - 20) / 2, 3);
    return s;
  }

  const DEFAULT_DIMS = { ATX: [470, 225, 450], mATX: [420, 210, 400], ITX: [340, 185, 330] };

  function scene(build) {
    const form = build.form ? build.form.ff : 'ATX';
    const LY = LAYOUT[form] || LAYOUT.ATX;
    const { L, BW } = LY;
    const [H, W, D] = (build.case && build.case.dims) || DEFAULT_DIMS[form];
    const out = [];
    const add = (cat, b) => out.push(Object.assign({ cat }, b));
    const lights = [];   // { kind, html } – ritas i ljuslagret ovanpå

    // Moderkortet: I/O-kanten mot bakpanelen, toppen en bit under taket.
    const BX = 18, BY = 14;
    const Zt = Math.min(H - 45, Math.max(L + 110, H - 60));
    // Lägg en låda relativt moderkortet: u längs kortets bredd, v nedåt från kortets topp, t ut från kortet.
    const onBoard = (cat, u, v, t, wu, dv, ht, det = {}) => add(cat, {
      x: BX + u, y: BY + t, z: Zt - v - dv, w: wu, d: ht, h: dv,
      front: det.face, side: det.edge ? swap(det.edge) : undefined, top: det.top,
    });

    // --- Moderkortsbricka (chassits högra sidopanel) ---
    let tray = rect(10, 10, D - 20, H - 20) + rect(BX + LY.sx - 15, H - Zt + LY.sy - 15, 74, 74);
    for (let i = 0; i < 3; i++) if (BX + BW + 32 < D - 40) tray += rect(BX + BW + 18, H - Zt + 30 + i * Math.min(80, L / 3), 14, Math.min(46, L / 4), 'hl');
    add('case', { x: 0, y: -10, z: 0, w: D, d: 10, h: H, front: tray, key: -1e6 });

    // --- Moderkort ---
    onBoard('mobo', 0, 0, 0, BW, L, 4, { face: moboDetail(LY, build.mobo ? build.mobo.ramSlots : (form === 'ITX' ? 2 : 4)) });

    // --- Nätaggregat: nere bak om det får plats, annars nere fram ---
    const sfx = (build.psu && build.psu.sfx) || (build.case && build.case.psu === 'SFX');
    const pw = sfx ? 125 : 150, pd = Math.min(sfx ? 100 : 150, W - 40), ph = sfx ? 63 : 86;
    const psuBelow = Zt - L >= ph + 14;
    const psuX = psuBelow ? 12 : D - pw - 25;
    add('psu', { x: psuX, y: 14, z: 6, w: pw, d: pd, h: ph,
      top: fan(pw / 2, pd / 2, Math.min(52, pd / 2 - 6)) + rect(4, 4, pw - 8, pd - 8),
      front: rect(6, 8, pw - 12, ph - 16) + rect(14, 18, 60, 12, 'hl') });

    // --- Lagring ---
    const st = build.storage;
    if (st && st.kind === 'SATA') {
      add('storage', { x: psuBelow ? Math.min(pw + 35, D - 140) : 30, y: 20, z: 6, w: 100, d: 70, h: 7, top: rect(5, 5, 90, 60) + rect(80, 25, 15, 20, 'hl') });
    } else {
      let chips = rect(0, 0, 80, 22) + rect(70, 6, 8, 10, 'hl');
      for (let i = 0; i < 3; i++) chips += rect(6 + i * 20, 4, 15, 14);
      onBoard('storage', LY.mx, LY.my, 10, 80, 22, 3, { face: chips });
    }

    // --- Processor ---
    onBoard('cpu', LY.sx + 2, LY.sy + 2, 12, 40, 40, 5, { face: rect(3, 3, 34, 34) + rect(9, 9, 22, 22, 'hl') });

    // --- RAM ---
    const sticks = build.ram ? build.ram.sticks : 2;
    const ramRgb = build.ram && build.ram.rgb;
    for (let i = 0; i < sticks; i++) {
      let chips = '';
      for (let c = 0; c < 8; c++) chips += rect(6 + c * 16, 6, 12, 18);
      onBoard('ram', LY.rx + i * 13, LY.ry, 8, 6, 133, 34, { edge: rect(0, 0, 133, 34) + chips, face: rect(0, 0, 6, 133) + (ramRgb ? rect(0, 0, 6, 133, 'hl') : '') });
      if (ramRgb) lights.push({ x: BX + LY.rx + i * 13, y: BY + 8 + 34, z: Zt - LY.ry - 133, w: 6, d: 1, h: 133, kind: 'bar', i });
    }

    // --- Grafikkort (backplaten uppåt, fläktarna nedåt, kanten mot glaset) ---
    const g = build.gpu;
    if (g && g.integrated) {
      onBoard('gpu', 18, LY.py, 4, BW - 39, 8, 2, { face: '' });
    } else {
      const glen = Math.min(g ? g.length : 290, D - BX - 40);
      let edge = rect(0, 0, glen, 50) + rect(glen * 0.08, 18, glen * 0.5, 8, 'hl');
      onBoard('gpu', 0, LY.py + 4, 14, glen, 50, 120, {
        face: edge,
        top: rect(0, 0, glen, 120) + stripes(glen * 0.6, 120, 10, true) + rect(glen * 0.65, 20, glen * 0.3, 80),
        edge: rect(0, 0, 50, 120),
      });
    }

    // --- CPU-kylare ---
    const co = build.cooler;
    if (co && co.kind === 'aio') {
      onBoard('cooler', LY.sx - 3, LY.sy - 3, 22, 50, 50, 26, { face: circ(25, 25, 20) + circ(25, 25, 10, 'hl'), edge: rect(0, 0, 50, 26) });
      // Pumpens topp (mot glaset) – RGB-ring
      if (co.rgb) lights.push({ kind: 'ring', plane: 'front', o: [BX + LY.sx - 3, BY + 22 + 26, Zt - (LY.sy - 3)], cx: 25, cy: 25, r: 20, i: 0 });
      const rw = Math.min(co.rad, D - 60);
      let rt = rect(0, 0, rw, 120) + stripes(rw, 120, 30, true);
      for (let i = 0; i < Math.round(rw / 120); i++) rt += fan(60 + i * 120, 60, 52);
      const ry = Math.max(14, (W - 120) / 2);
      add('cooler', { x: 30, y: ry, z: H - 34, w: rw, d: 120, h: 27, top: rt, front: rect(0, 0, rw, 27) });
      if (co.rgb) for (let i = 0; i < Math.round(rw / 120); i++) lights.push({ kind: 'ring', plane: 'top', o: [30, ry, H - 7], cx: 60 + i * 120, cy: 60, r: 52, i: i + 1 });
    } else {
      const hh = Math.min(co ? co.height : 150, W - 40);
      onBoard('cooler', LY.sx - 8, Math.max(0, LY.sy - 40), 22, 60, Math.min(124, LY.py - 4), hh, {
        face: rect(0, 0, 60, Math.min(124, LY.py - 4)) + stripes(60, Math.min(124, LY.py - 4), 16, false),
        edge: rect(0, 0, Math.min(124, LY.py - 4), hh) + (hh > 60 ? fan(Math.min(124, LY.py - 4) / 2, hh / 2, Math.min(56, hh / 2 - 4)) : ''),
        top: stripes(60, hh, 6, true),
      });
      // Luftkylarens fläkt (framåt) – RGB-ring
      const dd = Math.min(124, LY.py - 4);
      if (co && co.rgb && hh > 60) lights.push({ kind: 'ring', plane: 'side', o: [BX + LY.sx - 8 + 60, BY + 22, Zt - Math.max(0, LY.sy - 40)], cx: hh / 2, cy: dd / 2, r: Math.min(56, hh / 2 - 4), i: 2 });
    }

    // --- Chassifläktar i fronten ---
    const fsz = build.fans && build.fans.size === 140 ? 140 : 120;
    const fanCount = build.fans ? Math.min(Math.floor((H - 40) / (fsz + 8)), build.fans.count || 0, 3) : 3;
    const fanArgb = build.fans && build.fans.argb;
    const fy = Math.max(6, (W - fsz) / 2);
    for (let i = 0; i < fanCount; i++) {
      const fz = H - 30 - fsz - i * (fsz + 8);
      add('fans', { x: D - 32, y: fy, z: fz, w: 25, d: fsz, h: fsz, side: rect(0, 0, fsz, fsz) + fan(fsz / 2, fsz / 2, fsz * 0.44), top: rect(0, 0, 25, fsz) });
      if (fanArgb) lights.push({ kind: 'fan', x: D - 7, y: fy, z: fz + fsz, s: fsz, i });
    }
    if (!fanCount) add('fans', { x: D - 32, y: fy, z: H - 30 - 120, w: 2, d: 120, h: 120, side: rect(0, 0, 120, 120) + line(0, 0, 120, 120) + line(120, 0, 0, 120) });

    // --- RGB-list längs fronten, på glassidan ---
    const rgbOn = build.rgb && build.rgb.price;
    add('rgb', { x: D - 48, y: W - 16, z: 30, w: 8, d: 6, h: H - 60, front: (() => {
      let s = rect(0, 0, 8, H - 60);
      for (let i = 0; i < 18; i++) s += circ(4, 8 + i * (H - 76) / 17, 2.4, `led c${i % 6}`);
      return s;
    })() });
    if (rgbOn) lights.push({ kind: 'bar', x: D - 48, y: W - 10, z: 30, w: 8, d: 1, h: H - 60, i: 0 });

    // --- Sidoglas (sprängt ut mot betraktaren) ---
    add('case', { x: 0, y: W + 130, z: 0, w: D, d: 5, h: H, glass: true,
      front: rect(14, 14, D - 28, H - 28) + line(40, H * 0.55, D * 0.5, 40, 'glare') + line(70, H * 0.75, D * 0.7, 70, 'glare')
        + circ(16, 16, 3) + circ(D - 16, 16, 3) + circ(16, H - 16, 3) + circ(D - 16, H - 16, 3), key: 1e6 });

    out.forEach((b) => { if (b.key === undefined) b.key = (b.x + b.w / 2) + (b.y + b.d / 2) + (b.z + b.h / 2); });
    return { boxes: out, lights, K: { H, W, D } };
  }

  // Bortre väggar: bakpanel (X=0) och golv (Z=0). Närmre: front (X=D) och tak (Z=H) – svagt fyllda så man ser in.
  function caseBack(K) {
    const { H, W, D } = K;
    const rear = [P(0, 0, 0), P(0, W, 0), P(0, W, H), P(0, 0, H)];
    const floor = [P(0, 0, 0), P(D, 0, 0), P(D, W, 0), P(0, W, 0)];
    const rearDet = rect(18, 30, 40, 160) + fan(W / 2, 100, Math.min(55, W / 2 - 12)) + rect(W / 2 - 60, 40, 120, 120)
      + [0, 1, 2, 3, 4, 5, 6].map((i) => rect(20, 210 + i * 18, W - 40, 10)).join('');
    return poly(rear, 'wall') + poly(floor, 'wall')
      + `<g class="detail" transform="${mSide(P(0, 0, H))}">${rearDet}</g>`;
  }
  function caseFront(K) {
    const { H, W, D } = K;
    const seg = (a, b) => `<line class="edge" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" ${NS}/>`;
    const c = P;
    const front = [c(D, 0, 0), c(D, W, 0), c(D, W, H), c(D, 0, H)];
    const roof = [c(0, 0, H), c(D, 0, H), c(D, W, H), c(0, W, H)];
    let mesh = '';
    for (let i = 1; i < 16; i++) mesh += line(8, i * (H / 16), W - 8, i * (H / 16), 'mesh');
    let roofMesh = '';
    for (let i = 1; i < 10; i++) roofMesh += line(30 + i * ((D - 60) / 10), 12, 30 + i * ((D - 60) / 10), W - 12, 'mesh');
    return poly(front, 'wall wall-near') + poly(roof, 'wall wall-near')
      + `<g class="detail" transform="${mSide(c(D, 0, H))}">${mesh}</g>`
      + `<g class="detail" transform="${mTop(c(0, 0, H))}">${roofMesh}</g>`
      + seg(c(0, 0, H), c(D, 0, H)) + seg(c(D, 0, H), c(D, W, H)) + seg(c(D, W, H), c(0, W, H)) + seg(c(0, W, H), c(0, 0, H))
      + seg(c(D, 0, 0), c(D, 0, H)) + seg(c(D, W, 0), c(D, W, H)) + seg(c(0, W, 0), c(0, W, H))
      + seg(c(D, 0, 0), c(D, W, 0)) + seg(c(D, W, 0), c(0, W, 0));
  }

  // Ljuslager: färgade LED:ar + utstrålande sken
  function lightLayer(lights) {
    if (!lights.length) return '';
    let s = '';
    lights.forEach((l) => {
      if (l.kind === 'ring') {
        const m = { side: mSide, front: mFront, top: mTop }[l.plane];
        s += `<g transform="${m(P(l.o[0], l.o[1], l.o[2]))}">${ring(l.cx, l.cy, l.r, l.i)}</g>`;
      } else if (l.kind === 'fan') {
        const r = l.s * 0.44;
        s += `<g transform="${mSide(P(l.x, l.y, l.z))}">${ring(l.s / 2, l.s / 2, r, l.i)}</g>`;
      } else {
        const n = 12;
        for (let k = 0; k < n; k++) {
          const a = P(l.x + l.w / 2, l.y, l.z + l.h - (l.h / n) * k), b = P(l.x + l.w / 2, l.y, l.z + l.h - (l.h / n) * (k + 1));
          s += `<line class="rgb-bar c${(k + (l.i || 0)) % 6}" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/>`;
        }
      }
    });
    // Sken: samma former, breda och suddiga
    return `<g class="rgb-light" aria-hidden="true">
      <g class="rgb-glow" filter="url(#rgb-blur)">${s}</g>
      <g class="rgb-sharp">${s}</g>
    </g>`;
  }

  // names[cat] = { cat, item, url }
  function render(svg, build, activeCat, names, onPick, opts = {}) {
    const { boxes, lights, K } = scene(build);
    boxes.sort((a, b) => a.key - b.key);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const grow = (q) => { minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]); };
    boxes.forEach((b) => [0, 1].forEach((i) => [0, 1].forEach((j) => [0, 1].forEach((k) => grow(P(b.x + i * b.w, b.y + j * b.d, b.z + k * b.h))))));

    const anchors = {};
    boxes.forEach((b) => {
      if (b.cat === 'case') return;
      if (!anchors[b.cat]) anchors[b.cat] = P(b.x + b.w / 2, b.y + b.d, b.z + b.h / 2);
    });
    anchors.case = P(K.D * 0.25, K.W + 132, K.H * 0.8);

    const cx = (minX + maxX) / 2;
    const labelW = 300;
    const lx = minX - 40, rx = maxX + 40;
    const labels = Object.keys(anchors).map((cat) => ({ cat, a: anchors[cat], side: anchors[cat][0] < cx ? 'L' : 'R', y: anchors[cat][1] }));
    ['L', 'R'].forEach((side) => {
      const list = labels.filter((l) => l.side === side).sort((a, b) => a.y - b.y);
      for (let i = 1; i < list.length; i++) if (list[i].y - list[i - 1].y < 78) list[i].y = list[i - 1].y + 78;
      list.forEach((l) => { maxY = Math.max(maxY, l.y + 40); minY = Math.min(minY, l.y - 30); });
    });

    const vb = [lx - labelW - 10, minY - 30, rx - lx + labelW * 2 + 20, maxY - minY + 60];
    svg.setAttribute('viewBox', vb.map((n) => n.toFixed(0)).join(' '));

    const rgbMode = opts.rgb || 'rainbow';
    const cls = (cat) => ['part', build[cat] ? 'is-selected' : 'is-ghost', cat === activeCat || (activeCat === 'form' && (cat === 'mobo' || cat === 'case')) ? 'is-active' : ''].join(' ');
    const mount = (x, y, z, y2) => { const a = P(x, y, z), b = P(x, y2, z); return `<line class="mount" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/>`; };

    let out = `<defs>
      <pattern id="grid-s" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" class="grid-line"/></pattern>
      <pattern id="grid-l" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#grid-s)"/><path d="M100 0H0V100" class="grid-line grid-major"/></pattern>
      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <filter id="rgb-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
    </defs>
    <rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="url(#grid-l)"/>
    <g class="scene rgb-${rgbMode}">`;

    out += `<g class="${cls('case')} case-shell" data-cat="case">${caseBack(K)}</g>`;
    let frontDone = false;
    const front = () => {
      out += `<g class="${cls('case')} case-shell" data-cat="case">${caseFront(K)}</g>`;
      out += lightLayer(lights);
      out += [[0, 0], [K.D, 0], [K.D, K.H], [0, K.H]].map(([x, z]) => mount(x, K.W, z, K.W + 130)).join('');
      frontDone = true;
    };
    boxes.forEach((b) => {
      if (b.glass && !frontDone) front();
      out += `<g class="${cls(b.cat)}${b.glass ? ' glass' : ''}" data-cat="${b.cat}" tabindex="0" role="button" aria-label="${escapeXml(names[b.cat].cat)}">${box(b)}</g>`;
    });
    if (!frontDone) front();
    out += '</g>';

    labels.forEach((l) => {
      const { cat, side, a } = l;
      const active = cat === activeCat;
      const x = side === 'L' ? lx : rx;
      const sel = names[cat];
      const ta = side === 'L' ? 'end' : 'start';
      const tx = x + (side === 'L' ? -6 : 6);
      const name = sel.item.length > 34 ? sel.item.slice(0, 33) + '…' : sel.item;
      out += `<g class="callout ${active ? 'is-active' : ''} ${build[cat] ? 'is-selected' : ''}" data-cat="${cat}">
        <polyline points="${f1(a[0])},${f1(a[1])} ${f1(x + (side === 'L' ? 18 : -18))},${f1(l.y)} ${f1(x)},${f1(l.y)}" />
        <circle class="anchor-dot" cx="${f1(a[0])}" cy="${f1(a[1])}" r="${active ? 5 : 3}"/>
        ${active ? `<circle class="anchor-pulse" cx="${f1(a[0])}" cy="${f1(a[1])}" r="5"/>` : ''}
        <text x="${tx}" y="${f1(l.y - 8)}" text-anchor="${ta}" class="lbl-cat">${escapeXml(sel.cat.toUpperCase())}</text>
        <text x="${tx}" y="${f1(l.y + 14)}" text-anchor="${ta}" class="lbl-name">${escapeXml(name)}</text>
        ${sel.url ? `<a class="lbl-link" href="${escapeXml(sel.url)}" target="_blank" rel="noopener"><text x="${tx}" y="${f1(l.y + 36)}" text-anchor="${ta}">${escapeXml(sel.shop || 'Proshop')} ↗</text></a>` : ''}
      </g>`;
    });

    svg.innerHTML = out;
    svg.querySelectorAll('[data-cat]').forEach((el) => {
      el.addEventListener('click', (e) => { if (e.target.closest('a')) return; onPick(el.dataset.cat); });
      el.addEventListener('keydown', (e) => { if (e.target.closest('a')) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(el.dataset.cat); } });
    });
  }

  function escapeXml(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  root.DC_BLUEPRINT = { render };
})(window);
