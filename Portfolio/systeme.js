// Export the portfolio as one HTML snippet for a systeme.io custom HTML element.
// All styles are scoped under a unique wrapper id so they don't affect the rest of the page.
(() => {
  const FONT = '<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;700&display=swap" rel="stylesheet">';

  // Find the index of the "}" that closes the block opened at `open`.
  function blockEnd(css, open) {
    let depth = 0;
    for (let i = open; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) return i;
    }
    return css.length;
  }

  // Split a selector list on top-level commas (ignores commas inside parentheses).
  function splitSelectors(list) {
    const parts = []; let depth = 0, start = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i] === '(') depth++;
      else if (list[i] === ')') depth--;
      else if (list[i] === ',' && depth === 0) { parts.push(list.slice(start, i)); start = i + 1 }
    }
    parts.push(list.slice(start));
    return parts.map(s => s.trim()).filter(Boolean);
  }

  function scopeSelector(selector, scope) {
    return splitSelectors(selector).flatMap(s => {
      if (s === '*') return [scope, scope + ' *'];
      const root = s.match(/^(:root|html|body)(?![\w-])/);
      if (root) return [scope + s.slice(root[0].length)];
      return [scope + ' ' + s];
    }).join(',');
  }

  // Prefix every selector in a stylesheet with `scope`. Keeps @media/@supports/@container,
  // drops page-wide at-rules (@page, @font-face, @import, @keyframes).
  function scopeCss(css, scope) {
    css = css.replace(/\/\*[\s\S]*?\*\//g, '');
    let out = '', i = 0;
    while (i < css.length) {
      const open = css.indexOf('{', i);
      if (open < 0) break;
      const prelude = css.slice(i, open).trim(), end = blockEnd(css, open), body = css.slice(open + 1, end);
      if (/^@(media|supports|container)\b/i.test(prelude)) out += prelude + '{' + scopeCss(body, scope) + '}';
      else if (prelude.startsWith('@')) { /* skip */ }
      else if (prelude) out += scopeSelector(prelude, scope) + '{' + body.trim() + '}';
      i = end + 1;
    }
    return out;
  }

  // Build the paste-ready snippet from the stylesheet text and the portfolio's markup.
  function systemeSnippet(css, portfolioHtml, scopeId) {
    const scope = '#' + scopeId;
    const guard = `${scope}{display:block;width:100%;background:transparent;text-align:left;line-height:normal}` +
      `${scope} :where(h1,h2,p,span,div,article,footer){color:inherit;font-family:inherit;text-transform:none;text-align:left;text-shadow:none;border:0;background-image:none}` +
      `${scope} img{max-width:none;border:0}`;
    const fixes = `${scope}{background:transparent}${scope} #portfolio{border:0;box-shadow:none}${scope} .box{cursor:default;user-select:auto}${scope} footer{display:flex}`;
    return `<!-- Folio portfolio for systeme.io: paste into a custom HTML element -->\n${FONT}\n` +
      `<style>${guard}${scopeCss(css, scope)}${fixes}</style>\n` +
      `<div id="${scopeId}">${portfolioHtml}</div>\n`;
  }

  // Bento grid for a subset of boxes. Project headings break the grid into sections,
  // matching how the editor lays them out. boxes: [{html, heading}]
  function bentoMarkup(boxes, gap) {
    const rows = `calc((var(--bento-row) - ${gap}px) / 2)`;
    let out = '', section = '';
    const flush = () => { if (section) out += `<div class="grid bento-section" style="gap:${gap}px;grid-auto-rows:${rows}">${section}</div>`; section = '' };
    for (const box of boxes) {
      if (box.heading) { flush(); out += box.html } else section += box.html;
    }
    flush();
    return `<div class="grid portfolio-grid folio-bento" style="gap:${gap}px">${out}</div>`;
  }

  function cleanBoxes(root) {
    root.querySelectorAll('.box').forEach(el => {
      el.classList.remove('selected', 'drop-before', 'drop-after', 'dragging-box', 'image-panning');
      ['draggable', 'tabindex', 'role', 'aria-pressed', 'aria-label', 'data-id'].forEach(a => el.removeAttribute(a));
    });
    root.querySelectorAll('img').forEach(img => img.removeAttribute('draggable'));
    root.querySelectorAll('.crop-mode').forEach(el => el.classList.remove('crop-mode'));
    return root;
  }

  // Clean copy of the live portfolio markup without editor-only attributes.
  const portfolioMarkup = () => cleanBoxes($('portfolio').cloneNode(true)).outerHTML;

  // Only the selected boxes, in canvas order, as a bare bento grid (no title or footer).
  function selectedMarkup() {
    const ids = new Set(selectedBoxes().map(b => b.id));
    const boxes = [...$('grid').querySelectorAll('.box[data-id]')].filter(el => ids.has(el.dataset.id)).map(el => {
      const wrap = document.createElement('div');
      wrap.append(el.cloneNode(true));
      return { html: cleanBoxes(wrap).innerHTML, heading: el.classList.contains('project-heading') };
    });
    return bentoMarkup(boxes, state.gap);
  }

  const size = text => {
    const bytes = new Blob([text]).size;
    return bytes > 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  };

  globalThis.folioSysteme = { scopeCss, scopeSelector, systemeSnippet, bentoMarkup };

  const button = $('systeme'), dialog = $('systemeDialog');
  if (!button || !dialog) return;
  let code = '', css = '';

  function build() {
    const count = selectedBoxes().length, selectedOnly = $('systemeSelected').checked && count > 0;
    $('systemeSelectedLabel').textContent = count ? `Selected boxes only (${count})` : 'Selected boxes only (select boxes first)';
    $('systemeSelected').disabled = !count;
    if (!count) $('systemeWhole').checked = true;
    code = systemeSnippet(css, selectedOnly ? selectedMarkup() : portfolioMarkup(), 'folio-' + uid().slice(0, 8));
    $('systemeCode').value = code;
    const bytes = new Blob([code]).size;
    $('systemeSize').textContent = 'Code size: ' + size(code) + '.' +
      (bytes > 1048576 ? ' Images make up most of this. If systeme.io won’t save it, use fewer or smaller images.' : '');
    $('systemeCode').scrollTop = 0;
  }

  async function openExport(selectedOnly) {
    try {
      const response = await fetch('style.css');
      if (!response.ok) throw new Error();
      css = await response.text();
      sizeProjectHeadlines();
      $(selectedOnly && selectedBoxes().length ? 'systemeSelected' : 'systemeWhole').checked = true;
      build();
      dialog.showModal();
    } catch {
      toast('Export failed. Please serve the app over HTTP and try again.');
    }
  }

  // Header button exports the whole portfolio; the Box settings button exports the selection.
  button.onclick = () => openExport(false);
  $('exportSelected').onclick = () => openExport(true);
  ['systemeWhole', 'systemeSelected'].forEach(id => $(id).addEventListener('change', build));

  $('systemeCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(code); toast('Code copied. Paste it into a custom HTML element in systeme.io.') }
    catch { $('systemeCode').select(); toast('Press Ctrl+C (or ⌘C) to copy the selected code.') }
  };

  $('systemeDownload').onclick = () => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/plain' })), a = document.createElement('a');
    a.href = url; a.download = 'portfolio-systeme.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  $('systemeClose').onclick = () => dialog.close();
})();
