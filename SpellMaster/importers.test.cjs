// Plugga text import: text out of Word, OpenDocument, PowerPoint and PDF lines, and the zip reader.
const assert = require('node:assert');
const zlib = require('node:zlib');
const I = require('./importers.js');

// Word: paragraphs, tabs, breaks, entities; deleted text and field codes dropped.
const docx = '<w:document><w:body><w:p><w:r><w:t>Vikingarna</w:t></w:r><w:r><w:t xml:space="preserve"> reste &amp; handlade.</w:t></w:r></w:p>'
  + '<w:p><w:r><w:delText>borttaget</w:delText><w:instrText> PAGE </w:instrText><w:t>Rad ett</w:t><w:br/><w:t>rad två</w:t><w:tab/><w:t>slut</w:t></w:r></w:p></w:body></w:document>';
assert.strictEqual(I.docxText(docx), 'Vikingarna reste & handlade.\n\nRad ett\nrad två slut');

// OpenDocument: repeated spaces, headings, footnotes left out.
const odt = '<office:text><text:h>Rubrik</text:h><text:p>Ett<text:s text:c="3"/>två<text:note><text:note-body>fotnot</text:note-body></text:note> tre</text:p></office:text>';
assert.strictEqual(I.odtText(odt), 'Rubrik\n\nEtt två tre');

assert.strictEqual(I.slideText('<p:sld><a:p><a:r><a:t>Titel</a:t></a:r></a:p><a:p><a:r><a:t>Punkt 1</a:t></a:r></a:p></p:sld>'), 'Titel\nPunkt 1');

// PDF lines: joined into paragraphs, hyphenated words mended, page numbers dropped.
assert.strictEqual(I.reflowLines([
  { text: 'Vikingarna reste långt och han-' }, { text: 'dlade med päls.', gap: 1 },
  { text: 'Ett nytt stycke.', gap: 2.2 }, { text: '' }, { text: '12' }, { text: '' }, { text: 'Sista raden' },
]), 'Vikingarna reste långt och handlade med päls.\n\nEtt nytt stycke.\n\nSista raden');

assert.strictEqual(I.tidyTitle('Vikingatiden – Wikipedia'), 'Vikingatiden');
assert.strictEqual(I.tidyTitle('Nyheter | SVT'), 'Nyheter');
assert.strictEqual(I.titleFromFile('kapitel_3 vikingar.pdf'), 'kapitel 3 vikingar');
assert.strictEqual(I.cleanText('  a \u00a0 b \n\n\n\n c\u00ad '), 'a b\n\nc');
assert.strictEqual(I.decodeEntities('&#229;&#xE4;&ouml;&amp;'), 'åä&ouml;&');
assert.ok(I.isLink(' https://sv.wikipedia.org/wiki/Viking ') && !I.isLink('läs https://x.se') && !I.isLink('ftp://x'));

const long = ('Mening nummer ett. '.repeat(10) + '\n\n').repeat(500);
const cut = I.limit(long, 1000);
assert.ok(cut.cut && cut.text.length <= 1000 && cut.text.endsWith('.'));
assert.deepStrictEqual(I.limit('kort', 1000), { text: 'kort', cut: false });

// Zip reader on a real zip: one stored and one deflated file.
function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, text, deflate] of entries) {
    const raw = Buffer.from(text);
    const data = deflate ? zlib.deflateRawSync(raw) : raw;
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, n, data);
    centrals.push(central, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...locals, cd, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}

(async () => {
  const buf = zip([['[Content_Types].xml', '<Types/>', false], ['word/document.xml', docx, true], ['word/styles.xml', '<x/>', true]]);
  const files = await I.unzip(buf, (n) => n.startsWith('word/document'));
  assert.deepStrictEqual([...files.keys()], ['word/document.xml']);
  assert.strictEqual(I.docxText(files.get('word/document.xml')), 'Vikingarna reste & handlade.\n\nRad ett\nrad två slut');
  await assert.rejects(I.unzip(new ArrayBuffer(40), () => true), /skadad/);
  console.log('Import tests passed');
})().catch((err) => { console.error(err); process.exit(1); });
