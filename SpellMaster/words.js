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
      swedishName: 'Svenska',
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
    en: {
      name: 'English',
      swedishName: 'Engelska',
      flag: '🇬🇧',
      speech: 'en-GB',
      words: [
        // Double letters
        'nece{ss|s|c}ary', 'acco{mm|m}odate', 'begi{nn|n}ing', 'diffe{r|rr}ent', 'di{ff|f}icult',
        'tomo{rr|r}ow', 'su{cc|c}ess', 'occa{s|ss}ion', 'emba{rr|r}ass', 'a{dd|d}ress', 'a{pp|p}ear',
        'ha{pp|p}en', 'tru{l|ll}y', 'unti{l|ll}', 'usua{ll|l}y', 'fina{ll|l}y', 'fa{m|mm}ily',
        'a{l|ll}ready', 'oppo{s|ss}ite', 'wri{tt|t}en', 'swi{mm|m}ing', 'ru{nn|n}ing', 'sto{pp|p}ed',
        'ho{bb|b}y', 'co{ff|f}ee', 'ye{ll|l}ow', 'know{l|ll}edge', 'a{cr|ccr}oss',
        // Vowels
        'bel{ie|ei}ve', 'rec{ei|ie}ve', 'w{ei|ie}rd', 'fr{ie|ei}nd', 'th{ei|ie}r', 'p{ie|ei}ce',
        'separ{a|e}te', 'defin{i|a}tely', 'cal{e|a}ndar', 'gramm{a|e}r', 'langu{a|e}ge', 'p{eo|e}ple',
        'qu{ee|ea}n', 'sp{ee|ea}ch', 'ch{ee|ea}se', 'h{ea|e}lth', 'h{ea|e}vy', 'sw{ea|e}ter',
        'b{eau|ue|ea}tiful', 'tr{ou|o}ble', 'd{ou|o}ble', 'c{ou|o}ntry', 'y{ou|o}ng', 'w{ou|oo}ld',
        'c{ou|oo}ld', 'sh{ou|oo}ld', 'thr{ou|o}gh', 'bec{au|o}se', 'sch{oo|o}l', 'b{ui|i}ld',
        'g{ue|e}ss', 'bisc{ui|i}t', 'tog{e|a}ther', 'wat{e|a}r', 'hol{i|a}day', 'pot{a|e}to',
        'tom{a|e}to', 'or{a|e}nge', 'tel{e|i}vision', 'ch{o|a}colate', 'mon{ey|y}', 'f{o|ou}rty',
        'm{y|i}stery', 'g{y|i}m', 'r{hy|y}thm', 'bic{y|i}cle', 'mu{s|z}ic',
        // Silent letters and tricky sounds
        '{kn|n}ife', '{kn|n}ock', '{wr|r}ong', '{wh|w}ich', 'thou{gh|g}t', 'dau{gh|g}ter',
        'enou{gh|f|ff}', 'lau{gh|f|ff}', 'tou{gh|f|ff}', '{ph|f}one', 'ele{ph|f}ant', 'gra{ph|f}',
        'an{sw|s}er', 'i{sl|l}and', '{sc|s}ience', 'Chri{st|s}mas', '{ho|o}nest', '{ei|ai}ght',
        'twel{ve|f}', 'Wed{nes|nse}day', 'Feb{ru|u}ary', 'bu{si|is}ness', 'envir{on|o}ment',
        'gove{rn|r}ment', 'e{xc|x|cs}ited', 'inter{es|s}ting', 'deci{si|ti}on', 'ques{ti|ch}on',
        'pic{ture|cher}', 'nin{et|t}y', 'san{dw|w}ich', 've{g|dg}etable', 'rest{au|o}rant',
      ],
    },
    es: {
      name: 'Español',
      swedishName: 'Spanska',
      flag: '🇪🇸',
      speech: 'es-ES',
      words: [
        // H muda
        '{ha|a}blar', '{he|e}rmano', '{hi|i}jo', 'a{ho|o}ra', '{hu|u}evo', '{ha|a}cer',
        '{ha|a}bitación', '{hi|i}storia',
        // B o V
        'vi{v|b}ir', '{b|v}ueno', '{v|b}erde', 'nue{v|b}o', '{b|v}onito', 'tra{b|v}ajo', 'ár{b|v}ol',
        'li{b|v}ro', 'escri{b|v}ir', 'a{v|b}ión', 'llu{v|b}ia', '{v|b}iaje', '{b|v}iblioteca',
        'a{b|v}uela', 'nie{v|b}e', 'prue{b|v}a', 'sá{b|v}ado', 'mara{v|b}illa', '{v|b}eces',
        // LL o Y
        '{ll|y}amar', 'ca{ll|y}e', '{ll|y}ave', 'si{ll|y}a', 'amari{ll|y}o', 'pla{y|ll}a', 'a{y|ll}er',
        'desa{y|ll}uno', 'e{ll|y}a', 'cuchi{ll|y}o',
        // C, S o Z
        '{z|s}apato', 'cora{z|s}ón', 'cabe{z|s}a', 'pla{z|s}a', '{c|s}iudad', 'gra{c|s}ias',
        'cerve{z|s}a', 'difí{c|s}il', 'dul{c|s}e', 've{c|s}ino', 'lápi{z|s}',
        // G o J
        'naran{j|g}a', 'ro{j|g}o', 'pá{j|g}aro', '{g|j}ente', '{g|j}irafa', 'ima{g|j}en',
        'ti{j|g}eras', 'ore{j|g}a', 'mu{j|g}er',
        // Ñ, RR, QU, GU, X
        'ma{ñ|n}ana', 'espa{ñ|n|ni}ol', 'ni{ñ|n}o', 'ba{ñ|n}o', 'monta{ñ|n}a', 'compa{ñ|n}ero',
        'tie{rr|r}a', 'guita{rr|r}a', 'a{rr|r}oz', 'co{rr|r}er', '{qu|k}eso', '{qu|c|k}iero',
        'pe{qu|k|c}eño', '{gu|g}erra', 'si{gu|g}iente', 'ver{gü|gu}enza', 'pin{gü|gu}ino',
        'e{x|cs|s}amen', 'e{xc|c|s}elente',
        // Tildes
        'tamb{ié|ie}n', 'tel{é|e}fono', 'm{ú|u}sica', 'r{á|a}pido', 'f{á|a}cil', 'mi{é|e}rcoles',
        'canci{ó|o}n', 'lecci{ó|o}n', 'ingl{é|e}s',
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
