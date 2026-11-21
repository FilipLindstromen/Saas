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
    (b) => b.storage && b.mobo && b.storage.gen === 5 && b.mobo.m2gen < 5 &&
      { level: 'error', cats: ['storage', 'mobo'], msg: 'Moderkortet saknar PCIe 5.0 M.2' },
    (b) => b.fans && b.case && b.fans.size && !b.case.fanSizes.includes(b.fans.size) &&
      { level: 'error', cats: ['fans', 'case'], msg: `Chassit tar inte ${b.fans.size} mm-fläktar` },
    (b) => b.fans && b.mobo && b.fans.argb && !b.mobo.argb &&
      { level: 'error', cats: ['fans', 'mobo'], msg: 'Moderkortet saknar ARGB-header' },
    (b) => b.rgb && b.mobo && b.rgb.argb && !b.mobo.argb &&
      { level: 'error', cats: ['rgb', 'mobo'], msg: 'Moderkortet saknar ARGB-header' },
    // Varningar – filtrerar inte bort, men visas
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

    if (ff(b) === 'mATX') { add(pros, 3, 'Kompakt bygge som tar lite plats'); add(cons, 3, 'Färre expansionsplatser än ATX'); }
    else if (ff(b) === 'ATX') add(cons, 2, 'Stort chassi tar plats på eller under skrivbordet');
    if (b.mobo && /WiFi/i.test(b.mobo.name)) add(pros, 2, 'Inbyggt WiFi – ingen nätverkskabel behövs');
    else if (b.mobo) add(cons, 3, 'Inget inbyggt WiFi – kräver kabel eller USB-adapter');
    const rgbCount = (b.rgb && b.rgb.price ? 1 : 0) + (b.fans && b.fans.argb ? 1 : 0) + (b.ram && b.ram.rgb ? 1 : 0);
    if (rgbCount >= 2) add(pros, 3, 'Ordentligt med RGB – ser riktigt bra ut');
    if (b.fans && b.fans.count === 0) add(cons, 2, 'Inga extra fläktar – luftflödet beror helt på chassit');

    const total = Object.entries(b).reduce((s, [k, v]) => s + (k === 'form' ? 0 : v.price || 0), 0);
    if (total && total < 10000) add(pros, 6, 'Mycket prisvärd dator för pengarna');
    if (total > 30000) add(cons, 6, 'Hög totalkostnad – mycket pengar för datorn');
    if (b.storage && b.storage.kind === 'NVMe' && b.storage.gen === 4) add(pros, 3, 'Snabb NVMe-SSD – Windows och spel startar snabbt');
    if (b.cooler && b.cpu && b.cpu.boxCooler) add(pros, 3, 'Svalare och tystare än med den medföljande kylaren');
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

  const api = { issues, conflicts, powerDraw, recommendedWatt, usedPrice, analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DC_COMPAT = api;
})(typeof window !== 'undefined' ? window : globalThis);
