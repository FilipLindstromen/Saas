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
    (b) => b.platform && b.mobo && b.mobo.socket !== b.platform.socket &&
      { level: 'error', cats: ['platform', 'mobo'], msg: `Moderkortet har sockel ${b.mobo.socket}, du har valt ${b.platform.name}` },
    (b) => b.platform && b.cpu && b.cpu.socket !== b.platform.socket &&
      { level: 'error', cats: ['platform', 'cpu'], msg: `Processorn är för ${b.cpu.socket}, du har valt ${b.platform.name}` },
    (b) => b.platform && b.cooler && !b.cooler.sockets.includes(b.platform.socket) &&
      { level: 'error', cats: ['platform', 'cooler'], msg: `Kylaren saknar fäste för ${b.platform.socket}` },
    (b) => b.platform && b.ram && !b.platform.ram.includes(b.ram.type) &&
      { level: 'error', cats: ['platform', 'ram'], msg: `${b.platform.name} använder ${b.platform.ram.join('/')}, minnet är ${b.ram.type}` },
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
    const gp = b.gpu ? (b.gpu.integrated ? 0 : GPU_PERF[b.gpu.id] || 50) : 0;
    const gpuTier = !b.gpu || b.gpu.integrated || gp < 15 ? 0 : gp >= 140 ? 5 : gp >= 115 ? 4 : gp >= 90 ? 3 : gp >= 60 ? 2 : 1;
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
  // ---- Prestanda (kalibrerat nov 2026) ----
  // GPU: relativ prestanda i 1440p raster, RTX 5070 = 100 (ComputerBase grafikkortsranking okt 2026, 22 spel).
  // gt1030, rtx3050-6/-8, rtx5050, rx9060xt-8 och rx9070gre är interpolerade från närliggande kort (uppskattning);
  // rtx5060ti-8 = 68 enligt ComputerBase.
  const GPU_PERF = { igpu: 5, gt1030: 7, 'rtx3050-6': 24, 'rtx3050-8': 32, rtx5050: 47, 'rx9060xt-8': 68, 'rtx5060ti-8': 68, rx9070gre: 92, rtx4060: 49, rtx5060: 58, 'arc-b580': 50, rx9060xt: 72, rtx5060ti: 75, rx7800xt: 83, rtx5070: 100,
    rx9070: 105, rx9070xt: 119, rtx5070ti: 126, rtx5080: 141, rtx5090: 190 };
  // CPU: relativ spelprestanda (CPU-begränsat), Ryzen 7 9800X3D = 100 (ComputerBase CPU-ranking aug 2026;
  // 5600/5700X3D/7600/9950X/12100F/12400F interpolerade från äldre CB- och TechSpot-tester).
  const CPU_PERF = { 'r5-5500': 49, 'r5-5500f': 49, 'r5-5600': 54, 'r7-5700x3d': 67, 'r5-7600': 65, 'r5-9600x': 69, 'r7-7800x3d': 88, 'r7-9800x3d': 100, 'r9-9950x': 74,
    'i3-12100f': 49, 'i5-12400f': 56, 'i5-14600kf': 73, 'i7-14700k': 78, 'cu5-245k': 71, 'cu7-265k': 73, 'cu9-285k': 76 };

  // Referens: RTX 5070 (gpu) och 9800X3D-tak (cpu) i 1080p, höga inställningar, utan uppskalning/frame gen/RT.
  // res = hur GPU-delen skalar i 1440p/4K jämfört med 1080p. Källor: Notebookcheck RTX 5070-tester (Cyberpunk,
  // BG3, Black Ops 6), Wccftech Black Ops 7, TechSpot/GN för CPU-taken; CS2/Valorant/Fortnite delvis uppskattade.
  const GAMES = [
    { name: 'Counter-Strike 2', gpu: 380, cpu: 600, res: [1, 0.78, 0.45] },
    { name: 'Valorant', gpu: 650, cpu: 800, res: [1, 0.85, 0.5] },
    { name: 'Fortnite', gpu: 200, cpu: 350, res: [1, 0.75, 0.4] },
    { name: 'CoD: Warzone', gpu: 145, cpu: 260, res: [1, 0.72, 0.45] },
    { name: 'Cyberpunk 2077', gpu: 185, cpu: 225, res: [1, 0.62, 0.28] },
    { name: "Baldur's Gate 3", gpu: 195, cpu: 175, res: [1, 0.71, 0.38] },
  ];
  const RES = [{ id: '1080p', i: 0 }, { id: '1440p', i: 1 }, { id: '4K', i: 2 }];
  // 8 GB VRAM i tunga spel (5060 Ti 8 vs 16 GB enligt CB, TechSpot och Tom's Hardware)
  const VRAM8 = [0.95, 0.85, 0.6];

  function estimateFps(b) {
    if (!b.cpu || !b.gpu) return null;
    const g = (GPU_PERF[b.gpu.id] || 60) / 100;
    let c = (CPU_PERF[b.cpu.id] || 70) / 100;
    if (b.ram) { if (b.ram.size < 32) c *= 0.95; if (b.ram.type === 'DDR4' && b.cpu.socket !== 'AM4') c *= 0.9; }
    if (b.cooler && b.cooler.tdpMax < b.cpu.tdp) c *= 0.9;
    const heavy = (game) => game.gpu < 250;
    return GAMES.map((game) => ({
      name: game.name,
      fps: RES.map((r) => {
        const vram = b.gpu.vram && b.gpu.vram <= 8 && heavy(game) ? VRAM8[r.i] : 1;
        return Math.max(1, Math.round(Math.min(game.gpu * g * game.res[r.i] * vram, game.cpu * c)));
      }),
    }));
  }

  // ---- Jämförelse med konsoler (uppskattning) ----
  // Samma skalor som ovan (RTX 5070 = 100, 9800X3D = 100). PS5 ≈ RX 6700 (strax under RTX 4060), Series X lite
  // snabbare, Series S ≈ 40 % av Series X. Alla tre: 8-kärnig Zen 2 (~3,5 GHz, liten cache) ≈ nedklockad Ryzen 7 3700X.
  const CONSOLES = [
    { id: 'ps5', name: 'PlayStation 5', gpu: 45, cpu: 36, typical: '1440p–4K med uppskalning, oftast 30–60 fps' },
    { id: 'xsx', name: 'Xbox Series X', gpu: 48, cpu: 37, typical: '1440p–4K med uppskalning, oftast 30–60 fps' },
    { id: 'xss', name: 'Xbox Series S', gpu: 19, cpu: 35, typical: '1080p–1440p med uppskalning, oftast 30–60 fps' },
  ];
  function consoleCompare(b) {
    if (!b.cpu || !b.gpu) return null;
    const pcGpu = GPU_PERF[b.gpu.id] || 50, pcCpu = CPU_PERF[b.cpu.id] || 60;
    return {
      pc: { gpu: pcGpu, cpu: pcCpu },
      consoles: CONSOLES.map((k) => {
        const g = pcGpu / k.gpu, cpu = pcCpu / k.cpu;
        const overall = Math.pow(g, 0.7) * Math.pow(cpu, 0.3);   // spel väger mest på grafiken
        const verdict = overall >= 2.5 ? 'Mycket snabbare' : overall >= 1.6 ? 'Klart snabbare' : overall >= 1.15 ? 'Snabbare' : overall >= 0.87 ? 'Ungefär lika snabb' : 'Långsammare';
        return { id: k.id, name: k.name, typical: k.typical, conGpu: k.gpu, conCpu: k.cpu, gpuX: Math.round(g * 10) / 10, cpuX: Math.round(cpu * 10) / 10, overallX: Math.round(overall * 10) / 10, verdict };
      }),
    };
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
      const order = ['form', 'platform', 'cpu', 'mobo', 'ram', 'gpu', 'case', 'cooler', 'storage', 'psu', 'fans', 'rgb'];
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
        if (c === 'form' || c === 'platform') continue;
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
  const SWAP_ORDER = ['form', 'platform', 'cpu', 'mobo', 'ram', 'gpu', 'case', 'cooler', 'storage', 'psu', 'fans', 'rgb'];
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

  const api = { issues, conflicts, conflictCats, powerDraw, recommendedWatt, usedPrice, analyze, estimateFps, consoleCompare, autoFill, swapIn, upgradeOptions, RES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DC_COMPAT = api;
})(typeof window !== 'undefined' ? window : globalThis);
