// node DatorConfig/compat.test.cjs
const assert = require('assert');
const { items, categories } = require('./data.js');
const C = require('./compat.js');
const get = (cat, id) => items[cat].find((i) => i.id === id);
const fits = (cat, b) => items[cat].filter((i) => !C.conflicts(cat, i, b).length).map((i) => i.id);

// mATX filtrerar bort ATX-chassin och -moderkort
const m = { form: get('form', 'matx') };
assert(fits('case', m).every((id) => get('case', id).ff === 'mATX'));
assert(fits('mobo', m).every((id) => get('mobo', id).ff === 'mATX'));

// Intel-moderkort filtrerar bort AMD-processorer
const intel = { form: get('form', 'atx'), mobo: get('mobo', 'msi-z790p') };
assert(fits('cpu', intel).every((id) => get('cpu', id).socket === 'LGA1700'));
// DDR4-kort -> bara DDR4-minne
assert(fits('ram', { mobo: get('mobo', 'gb-b760x') }).every((id) => get('ram', id).type === 'DDR4'));
// 4 stickor på kort med 2 platser
assert(!fits('ram', { mobo: get('mobo', 'asr-a620m') }).includes('kf-64-d4'));
// GPU-längd mot chassi, iGPU kräver processor med grafik
assert(!fits('gpu', { case: get('case', 'mt-air100') }).includes('rtx5090'));
assert(!fits('gpu', { cpu: get('cpu', 'i5-12400f') }).includes('igpu'));
// Nätaggregat räcker inte för 5090 + 285K
assert(!fits('psu', { cpu: get('cpu', 'cu9-285k'), gpu: get('gpu', 'rtx5090') }).includes('cs-rm750e'));
// Begagnatpris avrundat till 50 kr
assert.strictEqual(C.usedPrice(get('gpu', 'rtx5070'), categories.find((c) => c.id === 'gpu')) % 50, 0);

// Fullt bygge ger 3 + 3 i sammanfattningen
const full = { form: get('form', 'atx'), case: get('case', 'll-216'), mobo: get('mobo', 'msi-b650t'), cpu: get('cpu', 'r7-9800x3d'),
  cooler: get('cooler', 'tr-pa120'), ram: get('ram', 'kf-32-d5'), gpu: get('gpu', 'rx9070xt'), storage: get('storage', 'ss-990pro-2'),
  psu: get('psu', 'bq-pp12-850'), fans: get('fans', 'ar-p12-5'), rgb: get('rgb', 'none') };
assert.deepStrictEqual(C.issues(full).filter((i) => i.level === 'error'), []);
const a = C.analyze(full);
assert.strictEqual(a.pros.length, 3); assert.strictEqual(a.cons.length, 3);
// Även ett budgetbygge ska få 3 + 3
const cheap = { form: get('form', 'matx'), case: get('case', 'mt-air100'), mobo: get('mobo', 'asr-b550m'), cpu: get('cpu', 'r5-5600'),
  cooler: get('cooler', 'tr-ax120'), ram: get('ram', 'kf-16-d4'), gpu: get('gpu', 'rtx4060'), storage: get('storage', 'kn-nv3-1'),
  psu: get('psu', 'bq-sp10-550'), fans: get('fans', 'none'), rgb: get('rgb', 'none') };
const a2 = C.analyze(cheap);
assert.strictEqual(a2.pros.length, 3); assert.strictEqual(a2.cons.length, 3);
// FPS: CPU-flaskhals – RTX 5090 med i3 ska inte slå 5090 med 9800X3D i 1080p
const f1 = C.estimateFps({ cpu: get('cpu', 'i3-12100f'), gpu: get('gpu', 'rtx5090') });
const f2 = C.estimateFps({ cpu: get('cpu', 'r7-9800x3d'), gpu: get('gpu', 'rtx5090') });
assert(f1[0].fps[0] < f2[0].fps[0]);
assert.strictEqual(C.estimateFps({ cpu: get('cpu', 'r5-7600') }), null);

// Automatval: håller budget, ger giltigt bygge, rör inte låsta val
const priceFn = (c, i) => i.price;
for (const budget of [12000, 20000, 35000]) {
  const locked = { form: get('form', 'matx'), case: get('case', 'dc-cg380') };
  const r = C.autoFill(items, categories, locked, budget, priceFn);
  assert(r.ok, 'autofill ' + budget);
  assert(r.total <= budget);
  assert.strictEqual(r.build.case.id, 'dc-cg380');
  assert.deepStrictEqual(C.issues(r.build).filter((i) => i.level === 'error'), []);
  assert(categories.every((c) => r.build[c.id]));
}
assert(!C.autoFill(items, categories, {}, 3000, priceFn).ok);
// NH-L9a-AM5 är bara AM5 (noctua.at) – får inte erbjudas till AM4
assert(C.conflicts('cooler', get('cooler', 'nc-l9a'), { cpu: get('cpu', 'r5-5600') }).length > 0);

// Medföljande kylare: bara för processorer med kylare i kartongen
assert.deepStrictEqual(C.issues({ cpu: get('cpu', 'r5-5600'), cooler: get('cooler', 'boxed') }), []);
assert(C.conflicts('cooler', get('cooler', 'boxed'), { cpu: get('cpu', 'r7-5700x3d') }).length > 0);

// Uppgraderingsförslag: varje förslag (inkl. delar som måste bytas) ska ge ett fungerande bygge
{
  const up = C.upgradeOptions(items, full, priceFn);
  for (const [cat, list] of Object.entries(up.options)) for (const o of list) {
    const it = items[cat].find((i) => i.name === o.name);
    const s = C.swapIn(items, full, cat, it, priceFn);
    assert(s, 'swapIn misslyckades: ' + o.name);
    assert.deepStrictEqual(C.issues(s.build).filter((i) => i.level === 'error'), [], o.name);
  }
  assert(up.options.gpu.every((o) => o.fpsGain1440 > 0));
}

// Dubbelkoll: slumpade automatval ska aldrig ge fel eller varningar
let seed = 42; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
let checked = 0;
for (let k = 0; k < 120; k++) {
  const locked = { form: pick(items.form) };
  if (rnd() < 0.5) locked.cpu = pick(items.cpu);
  if (rnd() < 0.3) locked.gpu = pick(items.gpu.filter((g) => !g.integrated));
  if (Object.keys(locked).some((c) => c !== 'form' && C.conflicts(c, locked[c], locked).length)) continue;
  const r = C.autoFill(items, categories, locked, 5000 + rnd() * 60000, priceFn);
  if (!r.ok) continue;
  checked++;
  assert.deepStrictEqual(C.issues(r.build).map((i) => i.msg), [], 'autofill gav problem: ' + JSON.stringify(Object.fromEntries(Object.entries(r.build).map(([c, i]) => [c, i.id]))));
}
assert(checked > 50);
console.log('ok', checked, 'slumpade automatval utan problem');
