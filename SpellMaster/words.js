/*
 * Word banks for Spell Master.
 * Each entry marks the tricky part in braces: the first option is correct,
 * the others are common misspellings. Every wrong option must NOT form
 * another real word (e.g. "ba{ll|l}" is avoided because "bal" is a word).
 */
(function (root) {
  const LANGUAGES = {
    sv: {
      name: 'Svenska',
      flag: '🇸🇪',
      speech: 'sv-SE',
      words: [
        // Dubbelteckning
        'a{ll|l}tid', 'ko{mm|m}a', 'so{mm|m}ar', 'vä{nn|n}er', 'he{mm|m}a', 'ga{mm|m}al',
        'su{mm|m}a', 'ha{ll|l}å', 'e{ll|l}er', 'ti{ll|l}sammans', 'vi{n|nn}ter', 'bä{tt|t}re',
        'ka{ff|f}e', 'skra{tt|t}a', 'sku{ll|l}e', 'jo{bb|b}a', 'si{tt|t}a', 'ti{tt|t}a',
        'spe{l|ll}a', 'lä{s|ss}a', 'blo{mm|m}a', 'va{tt|t}en', 'mi{dd|d}ag', 'fru{k|kk}ost',
        'ä{pp|p}le', 'kvä{ll|l}', 'na{tt|t}', 'mä{nn|n}iska', 'ma{mm|m}a', 'pa{pp|p}a',
        'trö{tt|t}', 'gla{d|dd}', 'stä{ll|l}e', 'da{t|tt}or', 'intre{ss|s}ant', 'gira{ff|f}',
        'ka{tt|t}', 'so{l|ll}', 'sy{st|sst}er', 'go{d|dd}',
        // ck eller k
        'my{ck|k|kk}et', 'o{ck|k|kk}så', 'ja{ck|k}a', 'ryggsä{ck|k}', 'ly{ck|k}lig', 'pa{ck|k}a',
        // Sje-ljudet
        '{sj|sk|stj}u', '{stj|sj|sch}ärna', '{sj|sk|stj}ukhus', '{sk|sj}ola', '{sj|sk}unga',
        '{sk|sj}ägg', '{sj|sch|stj}älv', 'du{sch|sj|ch}', '{sk|sj}inka', '{sk|sj|stj}ärm',
        '{ch|sj|tj}ans', '{ch|sj|tj}oklad', '{sk|sj}ed', 'sta{ti|sj|tj}on', 'informa{ti|sj}on',
        '{j|sj}ournalist', 'kan{sk|sj|s}e', 'lun{ch|sch|sj}',
        // Tje-ljudet
        '{tj|sj|kj}ej', '{kj|tj|sj}ol', '{k|tj|ch}ärlek', '{k|tj|sj}ök', '{k|tj|sj}yrka',
        '{k|tj}yckling', '{tj|kj|sj}ugo', '{tj|kj}ock',
        // Je-ljudet
        '{gj|j|g}orde', '{hj|j}ärta', '{lj|j}us', '{dj|j}ur', '{hj|j}älpa', '{lj|j}uga',
        '{g|j}ärna', '{dj|j}up', '{lj|j}ud', '{hj|j}ul', '{g|j}enast', 'bör{j|g}a',
        'verkli{g|j}en', 'fami{lj|j|li}', 'po{j|ij}ke', 'a{rg|rj}', 'be{rg|rj}', 'fä{rg|rj}',
        'ä{lg|lj}', 'mo{rg|rj}on',
        // Å, o, ä och e
        'm{å|o}ste', 'n{å|o}gon', 's{o|å}va', '{å|o}ka', 'k{o|å}mmer', 'h{å|o}ll', 'bl{å|o}',
        'l{å|o}ng', 'm{å|o}ndag', '{ä|e}ta', 's{ä|e}ga', 'k{ä|e}nna', 'tr{ä|e}d', 'h{ö|e}st',
        'fortfar{a|e}nde',
        // x, ks och ng
        'vä{x|ks|cks}a', 'e{x|ks}empel', 'ta{x|ks}i', 'lä{x|ks}a', 'le{ks|x}ak',
        're{gn|ngn|ng}', 'pe{ng|nk|gn}ar', 'ri{ng|nk}a',
        // Lånord
        '{c|s|k}ykel', '{c|s}itron', '{z|s}ebra', '{g|j}ymnastik', 'resta{u|o}rang', 'tele{f|ph}on',
      ],
    },
  };

  /** Turn 'a{ll|l}tid' into { word, before, after, answer, options }. */
  function parseEntry(entry) {
    const match = /^([^{}]*)\{([^{}]+)\}([^{}]*)$/.exec(entry);
    if (!match) throw new Error('Bad word entry: ' + entry);
    const [, before, group, after] = match;
    const options = group.split('|');
    return { word: before + options[0] + after, before, after, answer: options[0], options };
  }

  const api = { LANGUAGES, parseEntry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellWords = api;
})(typeof window !== 'undefined' ? window : globalThis);
