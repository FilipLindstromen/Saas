// Dator Config – kompatibilitetsregler, prisberäkning och byggsammanfattning.
// build = { form, case, mobo, cpu, cooler, ram, gpu, storage, psu, fans, rgb } (varje värde är ett item eller undefined)
(function (root) {
  const ff = (b) => b.form && b.form.ff;

  // Ström: CPU + GPU + ~100 W för resten. Rekommenderat = 30 % marginal, avrundat uppåt till 50 W.
  function powerDraw(b) {
    return (b.cpu ? b.cpu.tdp : 0) + (b.gpu ? b.gpu.tdp : 0) + 100;
  }
  function recommendedWatt(b) {
    return Math.ceil((powerDraw(b) * 1.3) / 50) * 50;
  }

  // Varje regel returnerar null eller { level: 'error'|'warn', cats: [...], msg }
  const rules = [
    (b) => b.case && ff(b) && b.case.ff !== ff(b) &&
      { level: 'error', cats: ['form', 'case'], msg: `Chassit är för ${b.case.ff}, du har valt ${ff(b)}` },
    (b) => b.mobo && ff(b) && b.mobo.ff !== ff(b) &&
      { level: 'error', cats: ['form', 'mobo'], msg: `Moderkortet är ${b.mobo.ff}, du har valt ${ff(b)}` },
    (b) => b.mobo && b.cpu && b.mobo.socket !== b.cpu.socket &&
      { level: 'error', cats: ['mobo', 'cpu'], msg: `Sockel ${b.cpu.socket} passar inte moderkortets ${b.mobo.socket}` },
    (b) => b.mobo && b.ram && b.mobo.ram !== b.ram.type &&
      { level: 'error', cats: ['mobo', 'ram'], msg: `Moderkortet tar ${b.mobo.ram}, minnet är ${b.ram.type}` },
    (b) => b.cpu && b.ram && !b.cpu.ram.includes(b.ram.type) &&
      { level: 'error', cats: ['cpu', 'ram'], msg: `Processorn stöder inte ${b.ram.type}` },
    (b) => b.mobo && b.ram && b.ram.sticks > b.mobo.ramSlots &&
      { level: 'error', cats: ['mobo', 'ram'], msg: `${b.ram.sticks} stickor men bara ${b.mobo.ramSlots} RAM-platser` },
    (b) => b.cooler && b.cpu && b.cooler.boxed && !b.cpu.boxCooler &&
      { level: 'error', cats: ['cooler', 'cpu'], msg: `${b.cpu.name} säljs utan kylare – välj en CPU-kylare` },
    (b) => b.cooler && b.cpu && !b.cooler.sockets.includes(b.cpu.socket) &&
      { level: 'error', cats: ['cooler', 'cpu'], msg: `Kylaren saknar fäste för ${b.cpu.socket}` },
    (b) => b.cooler && b.mobo && !b.cooler.sockets.includes(b.mobo.socket) &&
      { level: 'error', cats: ['cooler', 'mobo'], msg: `Kylaren saknar fäste för ${b.mobo.socket}` },
    (b) => b.cooler && b.case && b.cooler.kind === 'air' && b.cooler.height > b.case.maxCooler &&
      { level: 'error', cats: ['cooler', 'case'], msg: `Kylaren är ${b.cooler.height} mm, chassit klarar ${b.case.maxCooler} mm` },
    (b) => b.cooler && b.case && b.cooler.kind === 'aio' && b.cooler.rad > b.case.maxRad &&
      { level: 'error', cats: ['cooler', 'case'], msg: `${b.cooler.rad} mm-radiator får inte plats (max ${b.case.maxRad} mm)` },
    (b) => b.gpu && b.case && b.gpu.length > b.case.maxGpu &&
      { level: 'error', cats: ['gpu', 'case'], msg: `Kortet är ${b.gpu.length} mm, chassit klarar ${b.case.maxGpu} mm` },
    (b) => b.gpu && b.cpu && b.gpu.integrated && !b.cpu.igpu &&
      { level: 'error', cats: ['gpu', 'cpu'], msg: 'Processorn saknar integrerad grafik – du behöver ett grafikkort' },
    (b) => b.psu && (b.cpu || b.gpu) && b.psu.watt < powerDraw(b) &&
      { level: 'error', cats: ['psu', 'cpu', 'gpu'].filter((c) => c === 'psu' || b[c]), msg: `${b.psu.watt} W räcker inte (minst ${powerDraw(b)} W)` },
    (b) => b.psu && b.case && b.case.psu === 'SFX' && !b.psu.sfx &&
      { level: 'error', cats: ['psu', 'case'], msg: 'Chassit kräver ett SFX-nätaggregat' },
    (b) => b.storage && b.mobo && b.storage.gen === 5 && b.mobo.m2gen < 5 &&
      { level: 'error', cats: ['storage', 'mobo'], msg: 'Moderkortet saknar PCIe 5.0 M.2' },
    (b) => b.fans && b.case && b.fans.size && !b.case.fanSizes.includes(b.fans.size) &&
      { level: 'error', cats: ['fans', 'case'], msg: `Chassit tar inte ${b.fans.size} mm-fläktar` },
    (b) => b.fans && b.mobo && b.fans.argb && !b.mobo.argb &&
      { level: 'error', cats: ['fans', 'mobo'], msg: 'Moderkortet saknar ARGB-header' },
    (b) => b.rgb && b.mobo && b.rgb.argb && !b.mobo.argb &&
      { level: 'error', cats: ['rgb', 'mobo'], msg: 'Moderkortet saknar ARGB-header' },
    // Varningar – filtrerar inte bort, men visas
    (b) => b.cpu && b.mobo && b.mobo.maxTdp && b.cpu.tdp > b.mobo.maxTdp &&
      { level: 'warn', cats: ['mobo', 'cpu'], msg: `Moderkortets strömsteg är dimensionerade för ~${b.mobo.maxTdp} W – processorn (${b.cpu.tdp} W) kan throttla` },
    (b) => b.cooler && b.ram && b.cooler.dualTower && b.ram.rgb &&
      { level: 'warn', cats: ['cooler', 'ram'], msg: 'Höga RGB-minnen kan krocka med kylarens fläkt – flytta upp fläkten eller välj lägre RAM' },
    (b) => b.cpu && b.mobo && /Ryzen \d 9\d{3}/.test(b.cpu.name) && /\b(A620|B650|X670)/.test(b.mobo.name) &&
      { level: 'warn', cats: ['mobo', 'cpu'], msg: 'Ryzen 9000 kan kräva BIOS-uppdatering på 600-seriens moderkort – kolla att kortet stödjer den (eller har BIOS Flashback)' },
    (b) => b.cooler && b.cpu && b.cooler.tdpMax < b.cpu.tdp &&
      { level: 'warn', cats: ['cooler', 'cpu'], msg: `Kylaren klarar ~${b.cooler.tdpMax} W, processorn kan dra ${b.cpu.tdp} W – den throttlar` },
    (b) => b.psu && (b.cpu || b.gpu) && b.psu.watt >= powerDraw(b) && b.psu.watt < recommendedWatt(b) &&
      { level: 'warn', cats: ['psu'], msg: `Snålt tilltaget – ${recommendedWatt(b)} W rekommenderas` },
    (b) => b.cpu && !b.cpu.boxCooler && b.mobo && !b.cooler &&
      { level: 'warn', cats: ['cooler'], msg: 'Processorn har ingen kylare med sig' },
  ];

  function issues(b) {
    return rules.map((r) => r(b)).filter(Boolean);
  }

  // Varför passar inte `item` i kategori `cat` med nuvarande bygge? Tom lista = passar.
  function conflicts(cat, item, build) {
    const b = Object.assign({}, build, { [cat]: item });
    return issues(b).filter((i) => i.level === 'error' && i.cats.includes(cat)).map((i) => i.msg);
  }

  // Vilka andra kategorier gör att en del inte passar? (för att förklara filtreringen)
  function conflictCats(cat, item, build) {
    const b = Object.assign({}, build, { [cat]: item });
    const out = new Set();
    issues(b).filter((i) => i.level === 'error' && i.cats.includes(cat)).forEach((i) => i.cats.forEach((c) => { if (c !== cat && b[c]) out.add(c); }));
    return [...out];
  }

  // Begagnatpris – avrundat till närmaste 50 kr, så som det brukar se ut på Blocket/Tradera.
  function usedPrice(item, category) {
    if (!item.price) return 0;
    return Math.max(50, Math.round((item.price * category.usedFactor) / 50) * 50);
  }

  // ---- Byggsammanfattning: 3 styrkor och 3 svagheter ----
  function analyze(b) {
    const pros = []; const cons = [];
    const add = (list, score, text) => list.push({ score, text });
    const gpuTier = b.gpu ? (b.gpu.integrated ? 0 : b.gpu.price >= 13000 ? 5 : b.gpu.price >= 9000 ? 4 : b.gpu.price >= 6500 ? 3 : b.gpu.price >= 4000 ? 2 : 1) : 0;
    const cores = b.cpu ? parseInt(b.cpu.cores, 10) : 0;
    const x3d = b.cpu && /X3D/.test(b.cpu.name);
    const ramGb = b.ram ? b.ram.size : 0;

    if (gpuTier >= 5) add(pros, 10, '4K-gaming med höga inställningar och ray tracing');
    else if (gpuTier === 4) add(pros, 9, 'Spel i 1440p–4K med höga inställningar');
    else if (gpuTier === 3) add(pros, 8, 'Smidigt 1440p-gaming i höga inställningar');
    else if (gpuTier === 2) add(pros, 6, 'Bra 1080p-gaming, klarar 1440p i medel');
    else if (gpuTier === 1) add(pros, 4, 'Spelar populära e-sportspel (CS2, Valorant, Fortnite) i 1080p');
    if (gpuTier === 0) add(cons, 10, 'Ingen riktig spelprestanda – bara lätta spel med integrerad grafik');
    else if (gpuTier === 1) add(cons, 7, 'Tunga AAA-spel kräver låga inställningar');
    if (b.gpu && !b.gpu.integrated && b.gpu.vram <= 8) add(cons, 6, 'Bara 8 GB VRAM kan begränsa nya spel');

    if (x3d) add(pros, 9, 'Extremt hög och stabil FPS tack vare X3D-cache');
    if (cores >= 16) add(pros, 9, 'Rendering, kodkompilering och videoredigering går blixtsnabbt');
    else if (cores >= 12) add(pros, 7, 'Bra på streaming och multitasking samtidigt som du spelar');
    if (cores && cores <= 4) add(cons, 7, 'Bara 4 kärnor – begränsar nya spel och multitasking');
    if (b.cpu && (b.cpu.socket === 'AM4')) add(cons, 5, 'AM4-plattformen har ingen uppgraderingsväg framåt');
    if (b.cpu && b.cpu.socket === 'LGA1700') add(cons, 4, 'Intels LGA1700 är en återvändsgränd för CPU-uppgraderingar');
    if (b.cpu && b.cpu.socket === 'AM5') add(pros, 5, 'AM5 ger möjlighet att uppgradera processorn senare');

    if (ramGb >= 64) add(pros, 7, `${ramGb} GB RAM – perfekt för tunga projekt, AI och virtuella maskiner`);
    else if (ramGb >= 32) add(pros, 4, '32 GB RAM räcker för allt från spel till redigering');
    else if (ramGb && ramGb < 32) add(cons, 6, '16 GB RAM börjar bli i minsta laget');

    if (b.storage) {
      if (b.storage.gen === 5) add(pros, 6, 'Extremt snabba laddtider med PCIe 5.0-SSD');
      if (b.storage.kind === 'SATA') add(cons, 6, 'SATA-SSD ger långsammare laddtider än NVMe');
      if (b.storage.size >= 2000) add(pros, 4, `${b.storage.size / 1000} TB lagring rymmer ett stort spelbibliotek`);
      else add(cons, 5, '1 TB fylls snabbt med moderna spel (ofta 100+ GB styck)');
    }

    if (b.cooler && b.cpu) {
      if (b.cooler.tdpMax >= b.cpu.tdp * 1.4) add(pros, 5, 'Gott om kylmarginal – svalt och tyst');
      if (b.cooler.tdpMax < b.cpu.tdp) add(cons, 8, 'Kylaren räcker inte – processorn kommer att throttla');
    }
    const draw = powerDraw(b);
    if (b.psu) {
      if (b.psu.watt < recommendedWatt(b)) add(cons, 7, 'Nätaggregatet har liten marginal');
      if (/Titanium|Platinum/.test(b.psu.rating)) add(pros, 4, 'Mycket strömsnålt och tyst nätaggregat');
      if (/Bronze/.test(b.psu.rating)) add(cons, 3, 'Enklare Bronze-nätaggregat');
    }
    if (draw > 650) add(cons, 5, `Drar mycket ström (~${draw} W under last) – värme och elräkning`);
    if (draw < 350) add(pros, 4, 'Strömsnål dator med låg elförbrukning');

    if (ff(b) === 'ITX') { add(pros, 5, 'Superkompakt – får plats nästan var som helst'); add(cons, 4, 'Trångt och varmare – svårare att uppgradera'); }
    else if (ff(b) === 'mATX') { add(pros, 3, 'Kompakt bygge som tar lite plats'); add(cons, 3, 'Färre expansionsplatser än ATX'); }
    else if (ff(b) === 'ATX') add(cons, 2, 'Stort chassi tar plats på eller under skrivbordet');
    if (b.mobo && /WiFi/i.test(b.mobo.name)) add(pros, 2, 'Inbyggt WiFi – ingen nätverkskabel behövs');
    else if (b.mobo) add(cons, 3, 'Inget inbyggt WiFi – kräver kabel eller USB-adapter');
    const rgbCount = (b.rgb && b.rgb.price ? 1 : 0) + (b.fans && b.fans.argb ? 1 : 0) + (b.ram && b.ram.rgb ? 1 : 0) + (b.cooler && b.cooler.rgb ? 1 : 0);
    if (rgbCount >= 2) add(pros, 3, 'Ordentligt med RGB – ser riktigt bra ut');
    if (b.fans && b.fans.count === 0) add(cons, 2, 'Inga extra fläktar – luftflödet beror helt på chassit');

    const total = Object.entries(b).reduce((s, [k, v]) => s + (k === 'form' ? 0 : v.price || 0), 0);
    if (total && total < 10000) add(pros, 6, 'Mycket prisvärd dator för pengarna');
    if (total > 30000) add(cons, 6, 'Hög totalkostnad – mycket pengar för datorn');
    if (b.storage && b.storage.kind === 'NVMe' && b.storage.gen === 4) add(pros, 3, 'Snabb NVMe-SSD – Windows och spel startar snabbt');
    if (b.cooler && b.cpu && b.cpu.boxCooler && !b.cooler.boxed) add(pros, 3, 'Svalare och tystare än med den medföljande kylaren');
    if (b.cooler && b.cooler.boxed) add(cons, 4, 'Den medföljande kylaren blir högljudd under full last');
    if (b.psu && /Gold/.test(b.psu.rating)) add(pros, 2, 'Pålitligt nätaggregat med 80+ Gold');
    if (cores >= 6) add(pros, 1, 'Klarar skola, kontor, surf och film utan problem');
    if (b.gpu && !b.gpu.integrated && b.gpu.tdp <= 160) add(pros, 3, 'Strömsnålt och tyst grafikkort');
    if (b.gpu && !b.gpu.integrated && b.gpu.brand === 'AMD') add(cons, 2, 'Svagare ray tracing än motsvarande NVIDIA-kort');
    if (b.gpu && b.gpu.brand === 'Intel') add(cons, 3, 'Intel Arc kan ha ojämn prestanda i äldre spel');
    add(cons, 0, 'Komponenterna kräver att du bygger själv – räkna med ett par timmar');
    add(cons, 0, 'Priserna svänger – jämför på Prisjakt innan du köper');

    const by = (a, c) => c.score - a.score;
    return { pros: pros.sort(by).slice(0, 3).map((p) => p.text), cons: cons.sort(by).slice(0, 3).map((p) => p.text) };
  }

  // ---- Prestanda: relativa index (RTX 5070 = 100 för GPU, Ryzen 7 9800X3D = 100 för CPU i spel) ----
  const GPU_PERF = { igpu: 5, rtx4060: 55, rtx5060: 62, 'arc-b580': 60, rx9060xt: 70, rtx5060ti: 75, rx7800xt: 88, rtx5070: 100,
    rx9070: 108, rx9070xt: 122, rtx5070ti: 128, rtx5080: 145, rtx5090: 205 };
  const CPU_PERF = { 'r5-5600': 62, 'r7-5700x3d': 75, 'r5-7600': 78, 'r5-9600x': 82, 'r7-7800x3d': 92, 'r7-9800x3d': 100, 'r9-9950x': 88,
    'i3-12100f': 55, 'i5-12400f': 62, 'i5-14600kf': 82, 'i7-14700k': 87, 'cu5-245k': 78, 'cu7-265k': 84, 'cu9-285k': 88 };

  // Referens-FPS med RTX 5070 + 9800X3D i 1080p, höga inställningar, utan uppskalning/frame gen.
  // gpu = hur snabbt grafikkortet orkar, cpu = processorns tak. Upplösning skalar bara GPU-delen.
  const GAMES = [
    { name: 'Counter-Strike 2', gpu: 480, cpu: 560 },
    { name: 'Valorant', gpu: 720, cpu: 800 },
    { name: 'Fortnite', gpu: 190, cpu: 280 },
    { name: 'CoD: Warzone', gpu: 175, cpu: 230 },
    { name: 'Cyberpunk 2077', gpu: 120, cpu: 170 },
    { name: "Baldur's Gate 3", gpu: 140, cpu: 150 },
  ];
  const RES = [{ id: '1080p', f: 1 }, { id: '1440p', f: 0.7 }, { id: '4K', f: 0.4 }];

  function estimateFps(b) {
    if (!b.cpu || !b.gpu) return null;
    const g = (GPU_PERF[b.gpu.id] || 60) / 100;
    let c = (CPU_PERF[b.cpu.id] || 70) / 100;
    if (b.ram) { if (b.ram.size < 32) c *= 0.93; if (b.ram.type === 'DDR4') c *= 0.97; }
    if (b.cooler && b.cooler.tdpMax < b.cpu.tdp) c *= 0.9;
    // 8 GB VRAM tappar i tunga spel på högre upplösning
    const vramHit = (game, r) => (b.gpu.vram && b.gpu.vram <= 8 && game.gpu < 200 && r.f < 1 ? 0.85 : 1);
    return GAMES.map((game) => ({
      name: game.name,
      fps: RES.map((r) => Math.max(1, Math.round(Math.min(game.gpu * g * r.f * vramHit(game, r), game.cpu * c)))),
    }));
  }

  // ---- Automatval: bästa möjliga delar inom budget ----
  const WEIGHT = { form: 0, gpu: 10, cpu: 9, ram: 1.5, storage: 1, mobo: 0.3, cooler: 0.25, psu: 0.25, case: 0.3, fans: 0.15, rgb: 0.05 };
  function itemScore(cat, it, all) {
    const maxPrice = Math.max(1, ...all.map((i) => i.price));
    switch (cat) {
      case 'gpu': return GPU_PERF[it.id] || 50;
      case 'cpu': return (CPU_PERF[it.id] || 60) + parseInt(it.cores, 10) * 0.6;
      case 'ram': return Math.min(it.size, 32) * 2 + (it.size > 32 ? 8 : 0) + it.speed / 400;
      case 'cooler': return Math.min(it.tdpMax, 300) / 3 + (it.rgb ? 3 : 0);
      case 'storage': return Math.min(it.size, 2000) / 40 + (it.size > 2000 ? 10 : 0) + (it.kind === 'NVMe' ? 20 : 0) + it.gen * 3;
      default: return (100 * it.price) / maxPrice;
    }
  }
  // Strängare än vanlig kompatibilitet för automatval: inga fel och inga varningar alls,
  // plus minst 15 % kylmarginal.
  function valid(b) {
    if (issues(b).length) return false;
    return !(b.cooler && b.cpu && b.cooler.tdpMax < b.cpu.tdp * 1.15);
  }

  // locked = användarens val (ändras aldrig). price(cat, item) = aktuellt pris (nytt/begagnat).
  // Returnerar { build, total, ok } där ok=false betyder att även billigaste bygget går över budget.
  function autoFill(items, categories, locked, budget, price) {
    const free = categories.map((c) => c.id).filter((c) => !locked[c]);
    const b = Object.assign({}, locked);
    const cost = (x) => Object.keys(x).reduce((s, c) => s + (c === 'form' ? 0 : price(c, x[c])), 0);
    const value = (x) => free.reduce((s, c) => s + (x[c] ? WEIGHT[c] * itemScore(c, x[c], items[c]) : 0), 0);
    const byPrice = (c) => items[c].slice().sort((a, z) => price(c, a) - price(c, z));

    // Fyll fria kategorier med billigaste giltiga alternativ, i beroendeordning.
    function repair(x, keep) {
      const order = ['form', 'cpu', 'mobo', 'ram', 'gpu', 'case', 'cooler', 'storage', 'psu', 'fans', 'rgb'];
      for (const c of order) {
        if (!free.includes(c) || c === keep) continue;
        const bad = !x[c] || conflicts(c, x[c], x).length;
        if (!bad) continue;
        delete x[c];
        const ok = (it) => !conflicts(c, it, x).length && (c !== 'psu' || valid(Object.assign({}, x, { psu: it })))
          && (c !== 'cooler' || !x.cpu || it.tdpMax >= x.cpu.tdp * 1.15);
        // Helst en del som inte heller ger någon varning ihop med det som redan är valt
        const clean = (it) => issues(Object.assign({}, x, { [c]: it })).every((i) => !i.cats.includes(c));
        const list = byPrice(c);
        const pick = list.find((it) => ok(it) && clean(it)) || list.find(ok);
        if (!pick) return false;
        x[c] = pick;
      }
      // Nätaggregat/kylare kan behöva bytas när CPU/GPU byts
      for (const c of ['cooler', 'psu']) {
        if (valid(x) || !free.includes(c) || c === keep) continue;
        const pick = byPrice(c).find((it) => valid(Object.assign({}, x, { [c]: it })));
        if (pick) x[c] = pick;
      }
      return valid(x) && categories.every((c) => x[c.id]);
    }

    if (!b.form) b.form = items.form[0];
    if (!repair(b)) return { build: b, total: cost(b), ok: false, impossible: true };
    if (cost(b) > budget) return { build: b, total: cost(b), ok: false };

    // Välj först bästa CPU + GPU-par vars billigaste kompletta bygge ryms (med ~12 % kvar till kvalitetsdelar).
    const cpus = free.includes('cpu') ? items.cpu : [b.cpu];
    const gpus = free.includes('gpu') ? items.gpu : [b.gpu];
    let bestPair = null;
    for (const reserve of [0.88, 1]) {
      for (const cpu of cpus) for (const gpu of gpus) {
        const x = Object.assign({}, locked, { form: b.form, cpu, gpu });
        free.forEach((c) => { if (c !== 'cpu' && c !== 'gpu' && c !== 'form') delete x[c]; });
        if (!repair(x, null) || x.cpu !== cpu || x.gpu !== gpu) continue;
        if (cost(x) > budget * reserve) continue;
        // Värde = snitt-FPS i 1440p (flaskhalsar räknas in automatiskt) + lite extra för fler kärnor
        const v = estimateFps({ cpu, gpu }).reduce((t, g) => t + Math.log(g.fps[1]), 0) + parseInt(cpu.cores, 10) * 0.004;
        if (!bestPair || v > bestPair.v || (v === bestPair.v && cost(x) < bestPair.c)) bestPair = { v, x, c: cost(x) };
      }
      if (bestPair) break;
    }
    if (bestPair) Object.keys(bestPair.x).forEach((c) => { b[c] = bestPair.x[c]; });

    // Girig uppgradering: ta den uppgradering som ger mest värde per krona tills budgeten tar slut.
    for (let guard = 0; guard < 200; guard++) {
      const base = value(b), baseCost = cost(b);
      let best = null;
      for (const c of free) {
        if (c === 'form') continue;
        for (const it of items[c]) {
          if (it === b[c]) continue;
          if (itemScore(c, it, items[c]) <= itemScore(c, b[c], items[c])) continue;
          const x = Object.assign({}, b, { [c]: it });
          if (!repair(x, c)) continue;
          const nc = cost(x);
          if (nc > budget) continue;
          const gain = value(x) - base;
          if (gain <= 0) continue;
          const ratio = gain / Math.max(50, nc - baseCost);
          if (!best || ratio > best.ratio) best = { x, ratio };
        }
      }
      if (!best) break;
      Object.assign(b, best.x);
    }
    return { build: b, total: cost(b), ok: true };
  }

  // ---- Uppgraderingar: vad kostar det att byta in en del, och vad mer måste bytas? ----
  const SWAP_ORDER = ['form', 'cpu', 'mobo', 'ram', 'gpu', 'case', 'cooler', 'storage', 'psu', 'fans', 'rgb'];
  // Byter in `item` i `cat` och ersätter delar som då krockar med billigaste delen som passar.
  function swapIn(items, build, cat, item, price) {
    const b = Object.assign({}, build, { [cat]: item });
    const changed = [];
    const replace = (c, ok) => {
      const pick = items[c].slice().sort((p, q) => price(c, p) - price(c, q)).find((it) => !conflicts(c, it, b).length && (!ok || ok(it)));
      if (!pick) return false;
      changed.push({ cat: c, from: b[c], to: pick });
      b[c] = pick;
      return true;
    };
    for (let pass = 0; pass < 3; pass++) {
      for (const c of SWAP_ORDER) {
        if (c === cat || !b[c] || c === 'form') continue;
        if (conflicts(c, b[c], b).length && !replace(c)) return null;
      }
    }
    // Kylaren och nätaggregatet ska också räcka (inte bara "passa")
    if (cat !== 'cooler' && b.cooler && b.cpu && b.cooler.tdpMax < b.cpu.tdp && !replace('cooler', (it) => it.tdpMax >= b.cpu.tdp * 1.15)) return null;
    if (cat !== 'psu' && b.psu && (b.cpu || b.gpu) && b.psu.watt < recommendedWatt(b) && !replace('psu', (it) => it.watt >= recommendedWatt(b))) return null;
    if (issues(b).some((i) => i.level === 'error')) return null;
    const buy = price(cat, item) + changed.reduce((s, x) => s + price(x.cat, x.to), 0);
    return { build: b, changed, buy };
  }

  const avgFps = (b, r) => { const f = estimateFps(b); return f ? Math.round(f.reduce((s, g) => s + g.fps[r], 0) / f.length) : 0; };

  // Rangordnade uppgraderingar för de viktigaste kategorierna. `price` = aktuellt pris (nytt/begagnat).
  function upgradeOptions(items, build, price, limit = 5) {
    const out = {};
    const base = { fps1080: avgFps(build, 0), fps1440: avgFps(build, 1) };
    for (const cat of ['gpu', 'cpu', 'ram', 'storage', 'cooler', 'psu']) {
      const cur = build[cat];
      const list = [];
      for (const it of items[cat]) {
        if (cur && it.id === cur.id) continue;
        if (cat === 'ram' && cur && !(it.size > cur.size || (it.size === cur.size && it.speed > cur.speed))) continue;
        if (cat === 'storage' && cur && !(it.size > cur.size || it.gen > cur.gen || (cur.kind === 'SATA' && it.kind === 'NVMe'))) continue;
        if (cat === 'cooler' && cur && !(it.tdpMax > cur.tdpMax)) continue;
        if (cat === 'psu' && cur && !(it.watt > cur.watt || /Gold|Platinum|Titanium/.test(it.rating) && /Bronze/.test(cur.rating))) continue;
        const s = swapIn(items, build, cat, it, price);
        if (!s) continue;
        const f1080 = avgFps(s.build, 0), f1440 = avgFps(s.build, 1);
        list.push({
          cat, name: it.name, price: price(cat, it), buy: s.buy,
          alsoReplace: s.changed.map((x) => ({ cat: x.cat, from: x.from ? x.from.name : null, to: x.to.name, price: price(x.cat, x.to) })),
          fpsGain1080: f1080 - base.fps1080, fpsGain1440: f1440 - base.fps1440,
        });
      }
      if (cat === 'gpu' || cat === 'cpu') {
        // Grafikkort mäts i 1440p, processorer i 1080p (där processorn begränsar mest)
        const k = cat === 'gpu' ? 'fpsGain1440' : 'fpsGain1080';
        list.sort((p, q) => q[k] - p[k]);
        const gains = list.filter((x) => x[k] > 0);
        // bästa absolut + bästa per krona
        const perKr = gains.slice().sort((p, q) => q[k] / q.buy - p[k] / p.buy);
        const pickIds = new Set([...gains.slice(0, limit), ...perKr.slice(0, limit)].map((x) => x.name));
        out[cat] = gains.filter((x) => pickIds.has(x.name)).map((x) => Object.assign(x, { fpsPer1000kr: Math.round((x[k] / x.buy) * 1000 * 10) / 10, measuredAt: k === 'fpsGain1440' ? '1440p' : '1080p' }));
      } else {
        out[cat] = list.sort((p, q) => p.buy - q.buy).slice(0, 3);
      }
    }
    return { base, options: out };
  }

  const api = { issues, conflicts, conflictCats, powerDraw, recommendedWatt, usedPrice, analyze, estimateFps, autoFill, swapIn, upgradeOptions, RES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DC_COMPAT = api;
})(typeof window !== 'undefined' ? window : globalThis);
