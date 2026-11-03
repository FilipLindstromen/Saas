import { useLayoutEffect } from 'react';

// Measure the actual rendered glyphs rather than estimating from character
// count. Both words and phrases retain the same centered focus letter.
export function useFittedWord(rowRef, text, requestedSize, enabled, hint) {
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return undefined;
    if (!enabled) { row.style.fontSize = ''; return undefined; }
    const stage = row.closest('.word-stage');
    if (!stage) return undefined;
    let active = true;
    const fit = () => {
      if (!active) return;
      row.style.fontSize = requestedSize ? `${requestedSize}px` : '';
      const preferredSize = parseFloat(getComputedStyle(row).fontSize);
      const bounds = stage.getBoundingClientRect();
      const stageStyle = getComputedStyle(stage);
      const availableWidth = Math.max(1, Math.min(row.clientWidth, bounds.width - parseFloat(stageStyle.paddingLeft) - parseFloat(stageStyle.paddingRight)) - 4);
      const hintElement = stage.querySelector('.word-hint');
      const hintSpace = hintElement ? hintElement.getBoundingClientRect().height + 14 : 0;
      const availableHeight = Math.max(1, bounds.height - parseFloat(stageStyle.paddingTop) - parseFloat(stageStyle.paddingBottom) - 2 * hintSpace - 12);
      const glyphBounds = [...row.children].map(span => {
        const range = document.createRange();
        range.selectNodeContents(span);
        return range.getBoundingClientRect();
      });
      const widths = glyphBounds.map(bounds => bounds.width);
      const naturalWidth = 2 * Math.max(widths[0] || 0, widths[2] || 0) + (widths[1] || 0);
      const naturalHeight = Math.max(...glyphBounds.map(bounds => bounds.height), 1);
      const scale = Math.min(1, availableWidth / Math.max(1, naturalWidth), availableHeight / Math.max(1, naturalHeight));
      row.style.fontSize = `${Math.max(1, Math.floor(preferredSize * scale * 100) / 100)}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    window.addEventListener('resize', fit);
    document.fonts?.ready.then(() => fit());
    return () => { active = false; observer.disconnect(); window.removeEventListener('resize', fit); };
  }, [rowRef, text, requestedSize, enabled, hint]);
}
