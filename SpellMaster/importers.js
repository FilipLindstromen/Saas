/*
 * Plugga text: get the text out of a web page or a document file.
 *
 *  - Web page: api/webpage fetches the HTML, htmlToText() keeps the readable
 *    part (headings, paragraphs, lists) and drops menus, ads and footers.
 *  - Word (.docx), OpenDocument (.odt) and PowerPoint (.pptx) are zip files of
 *    XML. A small zip reader (the browser's own DecompressionStream) opens them.
 *  - PDF: pdf.js, loaded from a CDN the first time a PDF is picked. A scanned PDF
 *    (pictures of pages, no text) is handed back as page images so the photo
 *    reader can read them.
 *  - .txt, .md, .html as they are. Old .doc files can't be read: save as .docx.
 *
 * The text helpers have no DOM, so importers.test.cjs can test them in Node.
 */
(function (root) {
  const MAX_CHARS = 60000; // the same limit api/study reads
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
  const MAX_SCAN_PAGES = 10;

  // ---------- Text helpers ----------
  const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  function decodeEntities(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
      if (e[0] === '#') {
        const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
  }

  /** Tidy whitespace: single spaces in lines, at most one blank line between paragraphs. */
  function cleanText(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\u00a0\u2007\u202f]/g, ' ')
      .replace(/[\u200b-\u200d\ufeff\u00ad]/g, '')
      .replace(/[ \t\f\v]+/g, ' ')
      .split('\n').map((l) => l.trim()).join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /** Cut very long texts at a paragraph or sentence near the limit. */
  function limit(text, max = MAX_CHARS) {
    if (text.length <= max) return { text, cut: false };
    const head = text.slice(0, max);
    const at = Math.max(head.lastIndexOf('\n\n'), head.lastIndexOf('. '));
    return { text: head.slice(0, at > max * 0.6 ? at + 1 : max).trim(), cut: true };
  }

  /** Word (document.xml): paragraphs, tabs and line breaks; deleted text and field codes are dropped. */
  function docxText(xml) {
    return cleanText(decodeEntities(xml
      .replace(/<w:(delText|instrText)\b[^>]*>[\s\S]*?<\/w:\1>/g, '')
      .replace(/<w:tab\/>/g, ' ')
      .replace(/<w:(br|cr)\b[^>]*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n\n')
      .replace(/<[^>]+>/g, '')));
  }

  /** OpenDocument (content.xml). Footnotes are left out so they don't break sentences. */
  function odtText(xml) {
    return cleanText(decodeEntities(xml
      .replace(/<text:note\b[\s\S]*?<\/text:note>/g, '')
      .replace(/<text:s\b([^>]*)\/>/g, (m, attrs) => ' '.repeat(Number((attrs.match(/text:c="(\d+)"/) || [])[1]) || 1))
      .replace(/<text:(tab|line-break)\b[^>]*\/>/g, (m, t) => (t === 'tab' ? ' ' : '\n'))
      .replace(/<\/text:(p|h)>/g, '\n\n')
      .replace(/<[^>]+>/g, '')));
  }

  /** PowerPoint slide XML: each paragraph on its own line. */
  function slideText(xml) {
    return cleanText(decodeEntities(xml
      .replace(/<a:br\b[^>]*\/>/g, '\n')
      .replace(/<\/a:p>/g, '\n')
      .replace(/<[^>]+>/g, '')));
  }

  /**
   * PDF lines back into paragraphs. Lines come as { text, gap } where gap is the
   * space above the line in line heights. A wide gap or a line ending a sentence
   * followed by a short line starts a new paragraph; a word split with a hyphen is joined.
   */
  function reflowLines(lines) {
    const paras = [];
    let cur = '';
    for (const { text, gap = 1 } of lines) {
      const t = text.replace(/\s+/g, ' ').trim();
      if (!t) { if (cur) { paras.push(cur); cur = ''; } continue; }
      if (cur && gap > 1.6) { paras.push(cur); cur = ''; }
      if (!cur) cur = t;
      else if (/[a-zåäöéüñ]-$/i.test(cur) && /^[a-zåäöéüñ]/.test(t)) cur = cur.slice(0, -1) + t;
      else cur += ' ' + t;
    }
    if (cur) paras.push(cur);
    // Drop lone page numbers.
    return paras.filter((p) => !/^\d{1,4}$/.test(p)).join('\n\n');
  }

  /** A readable title from a page title like "Vikingatiden – Wikipedia". */
  function tidyTitle(title) {
    const t = cleanText(title).replace(/\s+/g, ' ');
    const parts = t.split(/\s+[|–—·•]\s+|\s+-\s+/);
    const first = parts[0].trim();
    return (first.length >= 3 ? first : t).slice(0, 80);
  }

  const titleFromFile = (name) => tidyTitle(String(name).replace(/\.[^.]+$/, '').replace(/[_]+/g, ' '));

  // ---------- Zip (docx, odt, pptx) ----------
  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /** Read the files whose names pass `want` from a zip. Returns Map name → text. */
  async function unzip(buffer, want) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer instanceof ArrayBuffer ? buffer : bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Filen är skadad eller inte ett riktigt dokument.');
    const count = view.getUint16(eocd + 10, true);
    let p = view.getUint32(eocd + 16, true);
    const utf8 = new TextDecoder('utf-8');
    const out = new Map();
    for (let n = 0; n < count && p + 46 <= bytes.length; n++) {
      if (view.getUint32(p, true) !== 0x02014b50) break;
      const method = view.getUint16(p + 10, true);
      const size = view.getUint32(p + 20, true);
      const nameLen = view.getUint16(p + 28, true);
      const extraLen = view.getUint16(p + 30, true);
      const commentLen = view.getUint16(p + 32, true);
      const offset = view.getUint32(p + 42, true);
      const name = utf8.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      p += 46 + nameLen + extraLen + commentLen;
      if (!want(name)) continue;
      const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
      const data = bytes.subarray(start, start + size);
      if (method === 0) out.set(name, utf8.decode(data));
      else if (method === 8) out.set(name, utf8.decode(await inflate(data)));
    }
    return out;
  }

  // ---------- Web pages (browser only) ----------
  const DROP = 'script,style,noscript,template,svg,canvas,iframe,object,embed,nav,header,footer,aside,form,button,select,dialog,'
    + '[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[role=search],[aria-hidden=true],[hidden],'
    + 'sup.reference,.reference,.mw-editsection,.navbox,.toc,#toc,.infobox,.metadata,.noprint,.mw-jump-link,.catlinks,figure';
  const JUNK = /(^|[\s_-])(nav|navbar|menu|footer|sidebar|cookie|consent|banner|share|sharing|social|comments?|related|advert|ads?|promo|breadcrumbs?|subscribe|newsletter|popup|modal|skip)([\s_-]|$)/i;
  const TAIL = /^(källor|referenser|noter|fotnoter|litteratur|vidare läsning|externa länkar|se även|references|notes|sources|see also|external links|further reading|bibliography|referencias|notas|fuentes|véase también|enlaces externos|bibliografía)(\s|$)/i;
  const BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,dt,dd,figcaption,td,th';

  /** The readable text of a web page: { title, text }. */
  function htmlToText(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const meta = (sel) => doc.querySelector(sel)?.getAttribute('content') || '';
    const rawTitle = meta('meta[property="og:title"]') || doc.querySelector('h1')?.textContent || doc.title || '';
    doc.querySelectorAll(DROP).forEach((el) => el.remove());
    doc.querySelectorAll('[class],[id]').forEach((el) => {
      if (el !== doc.body && JUNK.test(`${el.className} ${el.id}`) && el.textContent.length < 4000) el.remove();
    });
    // The part of the page with the most paragraph text is the article.
    const candidates = [...doc.querySelectorAll('article, main, [role=main], #content, #mw-content-text, .content, .post, .entry-content')];
    const score = (el) => [...el.querySelectorAll('p')].reduce((n, p) => n + p.textContent.trim().length, 0);
    let main = doc.body;
    let best = candidates.length ? 0 : -1;
    for (const el of candidates) { const s = score(el); if (s > best) { best = s; main = el; } }
    if (!main || (best >= 0 && best < 200)) main = doc.body;
    const parts = [];
    for (const el of main.querySelectorAll(BLOCKS)) {
      if (el.querySelector(BLOCKS)) continue; // its inner blocks are taken one by one
      const t = el.textContent.replace(/\s+/g, ' ').trim();
      if (!t) continue;
      const heading = /^H\d$/.test(el.tagName);
      // Reference lists and link sections at the end are not part of the text.
      if (heading && parts.length > 2 && TAIL.test(t)) break;
      if (!heading && t.split(' ').length < 3 && el.tagName !== 'LI') continue;
      if (parts[parts.length - 1] !== t) parts.push(t);
    }
    let text = cleanText(parts.join('\n\n'));
    if (text.split(/\s+/).length < 20) text = cleanText((main || doc.body)?.textContent || '');
    return { title: tidyTitle(rawTitle), text };
  }

  async function fromUrl(link) {
    let response;
    try {
      response = await fetch('api/webpage?url=' + encodeURIComponent(link));
    } catch {
      throw new Error('Kunde inte nå servern. Kontrollera internet och försök igen.');
    }
    const out = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(out.error || 'Kunde inte hämta sidan.');
    const page = out.plain ? { title: '', text: cleanText(out.html) } : htmlToText(out.html);
    if (page.text.split(/\s+/).length < 5) throw new Error('Hittade ingen text på sidan. Den kanske visar texten först efter inloggning, eller bara i en app.');
    if (!page.title) page.title = new URL(out.url || link).hostname.replace(/^www\./, '');
    return { ...page, source: out.url || link };
  }

  // ---------- Files ----------
  let pdfjs = null;
  async function loadPdfJs() {
    if (!pdfjs) {
      pdfjs = import(/* webpackIgnore: true */ PDFJS + 'pdf.min.mjs').then((lib) => {
        lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
        return lib;
      }).catch((err) => { pdfjs = null; throw err; });
    }
    try { return await pdfjs; } catch { throw new Error('Kunde inte ladda PDF-läsaren. Kontrollera internet och försök igen.'); }
  }

  /** Text of one PDF page, as lines with the gap above each line. */
  async function pdfPageLines(page) {
    const content = await page.getTextContent();
    const lines = [];
    let line = null;
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = item.transform[5];
      const h = Math.abs(item.transform[3]) || item.height || 10;
      if (!line) line = { text: '', y, h };
      line.text += item.str;
      if (item.hasEOL) { lines.push(line); line = null; }
    }
    if (line) lines.push(line);
    return lines.map((l, i) => ({ text: l.text, gap: i ? Math.abs(lines[i - 1].y - l.y) / (l.h * 1.2) : 1 }));
  }

  async function fromPdf(buffer, name) {
    const lib = await loadPdfJs();
    let doc;
    try {
      doc = await lib.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
    } catch (err) {
      throw new Error(err?.name === 'PasswordException' ? 'PDF:en är lösenordsskyddad.' : 'PDF:en gick inte att öppna.');
    }
    const lines = [];
    for (let i = 1; i <= doc.numPages; i++) {
      lines.push(...(await pdfPageLines(await doc.getPage(i))), { text: '' });
      if (lines.reduce((n, l) => n + l.text.length, 0) > MAX_CHARS * 1.2) break;
    }
    const text = cleanText(reflowLines(lines));
    const info = await doc.getMetadata().catch(() => null);
    const title = tidyTitle(info?.info?.Title || '') || titleFromFile(name);
    // Almost no text: a scanned book. Hand back page pictures for the photo reader.
    if (text.split(/\s+/).filter(Boolean).length < 15 * Math.min(doc.numPages, 3)) {
      const pages = Math.min(doc.numPages, MAX_SCAN_PAGES);
      return {
        title, text: '', scanned: { pages, total: doc.numPages, image: (i) => pdfPageImage(doc, i + 1) },
      };
    }
    return { title, text };
  }

  /** One PDF page as a JPEG data URL (for scanned PDFs). */
  async function pdfPageImage(doc, n) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2.5, 1800 / Math.max(base.width, base.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  const ACCEPT = '.pdf,.docx,.docm,.dotx,.odt,.pptx,.txt,.md,.markdown,.html,.htm,.doc,.rtf,'
    + 'application/pdf,text/plain,text/markdown,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document,'
    + 'application/vnd.oasis.opendocument.text,application/vnd.openxmlformats-officedocument.presentationml.presentation';

  /** Read a picked file: { title, text } or, for a scanned PDF, { title, scanned }. */
  async function fromFile(file) {
    const ext = (file.name.match(/\.([^.]+)$/) || [])[1]?.toLowerCase() || '';
    if (file.size > 40 * 1024 * 1024) throw new Error('Filen är för stor (max 40 MB).');
    const title = titleFromFile(file.name);
    if (ext === 'pdf' || file.type === 'application/pdf') return fromPdf(await file.arrayBuffer(), file.name);
    if (['docx', 'docm', 'dotx'].includes(ext)) {
      const files = await unzip(await file.arrayBuffer(), (n) => n === 'word/document.xml');
      if (!files.size) throw new Error('Hittade ingen text i Word-filen.');
      return { title, text: docxText(files.get('word/document.xml')) };
    }
    if (ext === 'odt') {
      const files = await unzip(await file.arrayBuffer(), (n) => n === 'content.xml');
      if (!files.size) throw new Error('Hittade ingen text i dokumentet.');
      return { title, text: odtText(files.get('content.xml')) };
    }
    if (ext === 'pptx') {
      const files = await unzip(await file.arrayBuffer(), (n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
      const slides = [...files.entries()].sort((a, b) => Number(a[0].match(/\d+/)[0]) - Number(b[0].match(/\d+/)[0]));
      return { title, text: cleanText(slides.map(([, xml]) => slideText(xml)).join('\n\n')) };
    }
    if (ext === 'doc') throw new Error('Gamla .doc-filer går inte att läsa. Öppna filen i Word och spara den som .docx.');
    if (ext === 'rtf') throw new Error('RTF-filer går inte att läsa. Spara filen som .docx eller .txt.');
    if (['html', 'htm'].includes(ext) || file.type === 'text/html') {
      const page = htmlToText(await file.text());
      return { title: page.title || title, text: page.text };
    }
    if (['txt', 'md', 'markdown', 'text', ''].includes(ext) || file.type.startsWith('text/')) {
      return { title, text: cleanText((await file.text()).replace(/^#{1,6}\s+/gm, '').replace(/\*\*|__/g, '')) };
    }
    throw new Error('Den filtypen går inte att läsa. Välj en PDF, Word-fil (.docx), .odt, .pptx eller .txt.');
  }

  /** A pasted text that is only a link. */
  const isLink = (s) => /^https?:\/\/[^\s]+$/i.test(String(s || '').trim());

  const api = {
    MAX_CHARS, ACCEPT, cleanText, limit, decodeEntities, docxText, odtText, slideText, reflowLines, tidyTitle, titleFromFile,
    unzip, htmlToText, fromUrl, fromFile, isLink,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellImport = api;
})(typeof window !== 'undefined' ? window : globalThis);
