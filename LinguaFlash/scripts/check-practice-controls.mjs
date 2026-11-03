import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { parseHTML } from 'linkedom';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const previous = new Map(['window', 'document', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, globalThis[key]]));
let root;
try {
  const { document, window } = parseHTML('<html><body><div id="test"></div></body></html>');
  window.HTMLElement.prototype.focus = function () {};
  globalThis.window = window;
  globalThis.document = document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import('react-dom/client');
  const { act } = await import('react-dom/test-utils');
  const { default: Controls } = await server.ssrLoadModule('/src/components/Controls.jsx');
  let pauses = 0;
  let changed;
  let exited = false;
  root = createRoot(document.getElementById('test'));
  await act(async () => root.render(React.createElement(Controls, {
    isPlaying: true, wpm: 300, fontSize: 120, language: 'es', colorMode: 'word',
    totalPairs: 4, currentPairIndex: 0, training: { swedishFirst: true },
    onPlayPause: () => pauses++, onTrainingChange: value => { changed = value; },
    onBack: () => { exited = true; },
  })));
  const click = async label => {
    const button = [...document.querySelectorAll('button')].find(element => element.textContent === label);
    assert.ok(button, `Missing button: ${label}`);
    await act(async () => button.dispatchEvent(new window.Event('click', { bubbles: true })));
  };
  await click('Speed');
  assert.equal(pauses, 1);
  assert.equal(document.querySelector('#practice-speed').value, '300');
  await click('Settings');
  assert.equal(document.querySelector('#reading-font-size').value, '120');
  assert.equal(document.querySelector('#reading-font-size').getAttribute('aria-label'), 'Spanish font size');
  await click('Learning');
  await click('Recall gap');
  assert.equal(changed.recallGap, true);
  assert.equal(changed.swedishFirst, true);
  await click('Close');
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await click('Exit');
  assert.equal(exited, true);
  console.log('PASS: floating toolbar panels, pause-on-open, Spanish font size, learning changes, close, and exit.');
  await act(async () => root.unmount());
  root = null;
} finally {
  root?.unmount();
  for (const [key, value] of previous) {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  }
  await server.close();
}
