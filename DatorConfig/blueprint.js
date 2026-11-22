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

  // Chassits layout (från data.js `layout`, annars rimliga standardvärden):
  //   psu:   'bottom' (bak nere, under shroud) | 'rear-chamber' (bakom moderkortsbrickan) | 'front' (fram nere) | 'top' (fram uppe)
  //   fans:  intagsplatser i prioritetsordning: 'front' | 'side' (lodrät kolumn mot glaset) | 'bottom' | 'top'
  //   rad:   'top' | 'side' | 'front' – var en AIO-radiator monteras
  //   front: 'mesh' | 'glass' | 'solid'
  //   gpu:   'normal' | 'riser' (parallellt med moderkortet, t.ex. sandwich-ITX)
  //   chamber: bakre kammarens djup i mm (för 'rear-chamber')
  function caseLayout(pc, H, L) {
    const lay = Object.assign({ fans: ['front'], rad: 'top', front: 'mesh', gpu: 'normal' }, (pc && pc.layout) || {});
    if (!lay.psu) lay.psu = H - L - 60 >= 100 ? 'bottom' : 'front';
    if (lay.psu === 'rear-chamber' && !lay.chamber) lay.chamber = 80;
    return lay;
  }

  function scene(build) {
    const form = build.form ? build.form.ff : 'ATX';
    const LY = LAYOUT[form] || LAYOUT.ATX;
    const { L, BW } = LY;
    const [H, W, D] = (build.case && build.case.dims) || DEFAULT_DIMS[form];
    const lay = caseLayout(build.case, H, L);
    const out = [];
    const add = (cat, b) => out.push(Object.assign({ cat }, b));
    const lights = [];

    // Bakre kammare (dual chamber): moderkortsbrickan flyttas in, nätaggregatet hamnar bakom den.
    const CH = lay.psu === 'rear-chamber' ? Math.min(lay.chamber, W * 0.45) : 0;
    const BX = 18, BY = CH + 14;
    const Zt = Math.min(H - 45, Math.max(L + 110, H - 60));
    const onBoard = (cat, u, v, t, wu, dv, ht, det = {}) => add(cat, {
      x: BX + u, y: BY + t, z: Zt - v - dv, w: wu, d: ht, h: dv,
      front: det.face, side: det.edge ? swap(det.edge) : undefined, top: det.top,
    });

    // --- Moderkortsbricka ---
    let tray = rect(10, 10, D - 20, H - 20) + rect(BX + LY.sx - 15, H - Zt + LY.sy - 15, 74, 74);
    for (let i = 0; i < 3; i++) if (BX + BW + 32 < D - 40) tray += rect(BX + BW + 18, H - Zt + 30 + i * Math.min(80, L / 3), 14, Math.min(46, L / 4), 'hl');
    add('case', { x: 0, y: CH - 10, z: 0, w: D, d: 10, h: H, front: tray, tray: true, key: -1e6 });

    // --- Moderkort ---
    onBoard('mobo', 0, 0, 0, BW, L, 4, { face: moboDetail(LY, build.mobo ? build.mobo.ramSlots : (form === 'ITX' ? 2 : 4)) });

    // --- Nätaggregat ---
    const sfx = (build.psu && build.psu.sfx) || (build.case && build.case.psu === 'SFX');
    const pw = sfx ? 125 : 150, ph = sfx ? 63 : 86;
    let psuBox;
    if (lay.psu === 'rear-chamber') {
      // Stående bakom brickan: 86 mm tjockt mot sidopanelen
      psuBox = { x: 20, y: Math.max(2, CH - 10 - ph - 2), z: 10, w: pw, d: Math.min(ph, CH - 12), h: sfx ? 100 : 150, key: -2e6 };
    } else {
      const pd = Math.min(sfx ? 100 : 150, W - CH - 30);
      const px = lay.psu === 'bottom' ? 12 : D - pw - 30;
      const pz = lay.psu === 'top' ? H - ph - 12 : 6;
      psuBox = { x: px, y: CH + 14, z: pz, w: pw, d: pd, h: ph };
    }
    add('psu', Object.assign(psuBox, {
      top: fan(psuBox.w / 2, psuBox.d / 2, Math.max(10, Math.min(52, psuBox.d / 2 - 6))) + rect(4, 4, psuBox.w - 8, psuBox.d - 8),
      front: rect(6, 8, psuBox.w - 12, psuBox.h - 16) + rect(14, 18, 60, 12, 'hl'),
    }));

    // --- Lagring ---
    const st = build.storage;
    if (st && st.kind === 'SATA') {
      const sx = lay.psu === 'bottom' ? Math.min(pw + 35, D - 140) : 30;
      add('storage', { x: sx, y: CH + 20, z: 6, w: 100, d: 70, h: 7, top: rect(5, 5, 90, 60) + rect(80, 25, 15, 20, 'hl') });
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

    // --- Grafikkort ---
    const g = build.gpu;
    if (g && g.integrated) {
      onBoard('gpu', 18, LY.py, 4, BW - 39, 8, 2, { face: '' });
    } else if (lay.gpu === 'riser') {
      // Sandwich: kortet står parallellt med moderkortet på glassidan, fläktarna mot sidopanelen
      const glen = g ? g.length : 300;
      const along = glen <= D - 30;            // längs djupet om det får plats, annars på höjden
      const gw = along ? glen : 125, gh = along ? 125 : Math.min(glen, H - 20);
      const gy = Math.max(BY + 60, W - 52);
      let ff = rect(0, 0, gw, gh);
      const n = (along ? glen : gh) >= 285 ? 3 : 2;
      for (let i = 0; i < n; i++) ff += along ? fan((gw / n) * (i + 0.5), gh / 2, Math.min(50, gw / n / 2 - 4)) : fan(gw / 2, (gh / n) * (i + 0.5), Math.min(50, gh / n / 2 - 4));
      add('gpu', { x: along ? 12 : D - gw - 15, y: gy, z: along ? 10 : 10, w: gw, d: 45, h: gh, front: ff, top: rect(0, 0, gw, 45) });
    } else {
      const glen = Math.min(g ? g.length : 290, D - BX - 40);
      let edge = rect(0, 0, glen, 50) + rect(glen * 0.08, 18, glen * 0.5, 8, 'hl');
      onBoard('gpu', 0, LY.py + 4, 14, glen, 50, 120, {
        face: edge,
        top: rect(0, 0, glen, 120) + stripes(glen * 0.6, 120, 10, true) + rect(glen * 0.65, 20, glen * 0.3, 80),
        edge: rect(0, 0, 50, 120),
      });
    }

    // --- Fläktplatser: välj intagsplats, radiatorn får företräde ---
    const co = build.cooler;
    const aio = co && co.kind === 'aio';
    let fanPos = lay.fans[0] || 'front';
    if (aio && lay.rad === fanPos) fanPos = lay.fans[1] || (fanPos === 'front' ? 'bottom' : 'front');

    // En "fläktkolumn": n fläktar i en plats. Returnerar lådor + ljusplan.
    function fanSlots(pos, n, s, thick = 25) {
      const res = [];
      for (let i = 0; i < n; i++) {
        if (pos === 'front') {
          const z = H - 12 - s - i * (s + 6);
          if (z < 2) break;
          res.push({ b: { x: D - thick - 7, y: Math.max(CH + 6, CH + (W - CH - s) / 2), z, w: thick, d: s, h: s }, face: 'side' });
        } else if (pos === 'side') {
          const z = H - 12 - s - i * (s + 6);
          if (z < 2) break;
          res.push({ b: { x: D - s - 14, y: CH + 2, z, w: s, d: thick, h: s }, face: 'front' });
        } else {                                  // bottom / top: liggande rad från fronten och bakåt
          const x = D - 14 - (s + 8) * (i + 1);
          if (x < 10) break;
          const z = pos === 'top' ? H - thick - 6 : 4;
          res.push({ b: { x, y: Math.max(CH + 6, CH + (W - CH - s) / 2), z, w: s, d: s, h: thick }, face: 'top' });
        }
      }
      return res;
    }
    const faceOrigin = (b, face) => (face === 'side' ? [b.x + b.w, b.y, b.z + b.h] : face === 'front' ? [b.x, b.y + b.d, b.z + b.h] : [b.x, b.y, b.z + b.h]);

    // --- CPU-kylare ---
    if (aio) {
      onBoard('cooler', LY.sx - 3, LY.sy - 3, 22, 50, 50, 26, { face: circ(25, 25, 20) + circ(25, 25, 10, 'hl'), edge: rect(0, 0, 50, 26) });
      if (co.rgb) lights.push({ kind: 'ring', plane: 'front', o: [BX + LY.sx - 3, BY + 22 + 26, Zt - (LY.sy - 3)], cx: 25, cy: 25, r: 20, i: 0 });
      // Radiatorn = en fläktkolumn med 27 mm tjocklek
      const n = Math.round(co.rad / 120);
      const radPos = lay.rad || 'top';
      const slots = fanSlots(radPos, n, 120, 27);
      if (slots.length) {
        const f = slots[0].face;
        // slå ihop till en lång radiator
        const xs = slots.map((s) => s.b), b0 = xs[0];
        const rb = Object.assign({}, b0);
        if (f === 'top') { rb.x = Math.min(...xs.map((b) => b.x)); rb.w = Math.max(...xs.map((b) => b.x + b.w)) - rb.x; }
        else { rb.z = Math.min(...xs.map((b) => b.z)); rb.h = Math.max(...xs.map((b) => b.z + b.h)) - rb.z; }
        const stride = xs.length > 1 ? (f === 'top' ? rb.w - 120 : rb.h - 120) / (xs.length - 1) : 0;
        let det = '';
        const len = f === 'top' ? rb.w : rb.h;
        for (let i = 0; i < xs.length; i++) det += f === 'top' ? fan(60 + i * stride, 60, 52) : fan(60, 60 + i * stride, 52);
        const plate = f === 'top' ? rect(0, 0, len, 120) + stripes(len, 120, 30, true) : rect(0, 0, 120, len) + stripes(120, len, 30, false);
        add('cooler', Object.assign(rb, { [f]: plate + det }));
        if (co.rgb) xs.forEach((b, i) => {
          const o = faceOrigin(rb, f);
          lights.push({ kind: 'ring', plane: f, o, cx: f === 'top' ? 60 + i * stride : 60, cy: f === 'top' ? 60 : 60 + i * stride, r: 52, i: i + 1 });
        });
      }
    } else {
      const hh = Math.min(co ? co.height : 150, W - CH - 40);
      const dd = Math.min(124, LY.py - 4);
      onBoard('cooler', LY.sx - 8, Math.max(0, LY.sy - 40), 22, 60, dd, hh, {
        face: hh > 60 ? rect(0, 0, 60, dd) + stripes(60, dd, 16, false) : rect(0, 0, 60, dd) + fan(30, dd / 2, Math.min(28, dd / 2 - 2)),
        edge: rect(0, 0, dd, hh) + (hh > 60 ? fan(dd / 2, hh / 2, Math.min(56, hh / 2 - 4)) : stripes(dd, hh, 10, true)),
        top: stripes(60, hh, 6, true),
      });
      if (co && co.rgb && hh > 60) lights.push({ kind: 'ring', plane: 'side', o: [BX + LY.sx - 8 + 60, BY + 22, Zt - Math.max(0, LY.sy - 40)], cx: hh / 2, cy: dd / 2, r: Math.min(56, hh / 2 - 4), i: 2 });
    }

    // --- Chassifläktar ---
    const fsz = build.fans && build.fans.size === 140 ? 140 : 120;
    const want = build.fans ? Math.min(build.fans.count || 0, 3) : 3;
    const fanArgb = build.fans && build.fans.argb;
    const slots = want ? fanSlots(fanPos, want, fsz) : [];
    slots.forEach(({ b, face }, i) => {
      const det = rect(0, 0, fsz, fsz) + fan(fsz / 2, fsz / 2, fsz * 0.44);
      const edgeDet = face === 'side' ? { side: det, top: rect(0, 0, b.w, fsz) } : face === 'front' ? { front: det, top: rect(0, 0, fsz, b.d) } : { top: det };
      add('fans', Object.assign({}, b, edgeDet));
      if (fanArgb) lights.push({ kind: 'ring', plane: face, o: faceOrigin(b, face), cx: fsz / 2, cy: fsz / 2, r: fsz * 0.44, i });
    });
    if (!slots.length) {
      const g0 = fanSlots(fanPos, 1, 120)[0] || fanSlots('front', 1, 120)[0];
      const x = line(0, 0, 120, 120) + line(120, 0, 0, 120) + rect(0, 0, 120, 120);
      add('fans', Object.assign({}, g0.b, g0.face === 'side' ? { w: 2, side: x } : g0.face === 'front' ? { d: 2, front: x } : { h: 2, top: x }));
    }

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
    return { boxes: out, lights, K: { H, W, D, front: lay.front, CH } };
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
    if (K.front === 'glass') mesh = line(20, H * 0.3, W * 0.6, 20, 'glare') + rect(6, 6, W - 12, H - 12);
    else if (K.front !== 'solid') for (let i = 1; i < 16; i++) mesh += line(8, i * (H / 16), W - 8, i * (H / 16), 'mesh');
    let roofMesh = '';
    for (let i = 1; i < 10; i++) roofMesh += line(30 + i * ((D - 60) / 10), 12, 30 + i * ((D - 60) / 10), W - 12, 'mesh');
    return poly(front, K.front === 'glass' ? 'wall wall-near wall-glass' : 'wall wall-near') + poly(roof, 'wall wall-near')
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
    [0, 1].forEach((i) => [0, 1].forEach((j) => [0, 1].forEach((k) => grow(P(i * K.D, j * K.W, k * K.H)))));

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
    const cls = (cat) => ['part', build[cat] ? 'is-selected' : 'is-ghost', cat === activeCat || (activeCat === 'form' && (cat === 'mobo' || cat === 'case')) || (activeCat === 'platform' && (cat === 'mobo' || cat === 'cpu')) ? 'is-active' : ''].join(' ');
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
      out += `<g class="${cls(b.cat)}${b.glass ? ' glass' : ''}${b.tray ? ' tray' : ''}" data-cat="${b.cat}" tabindex="0" role="button" aria-label="${escapeXml(names[b.cat].cat)}">${box(b)}</g>`;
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
        ${(sel.links || []).length ? `<text x="${tx}" y="${f1(l.y + 36)}" text-anchor="${ta}" class="lbl-links">${(side === 'L' ? sel.links.slice().reverse() : sel.links).map((lk, i) => `${i ? '<tspan class="lbl-sep"> · </tspan>' : ''}<a class="lbl-link" href="${escapeXml(lk.url)}" target="_blank" rel="noopener"><tspan>${escapeXml(lk.shop)} ↗</tspan></a>`).join('')}</text></a>` : ''}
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
