import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseHTML } from 'linkedom';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { default: Setup } = await server.ssrLoadModule('/src/components/TextInputScreen.jsx');
  const props = { rawText:'',separator:' - ',language:'en',playMode:'flash',sessionMinutes:null,
    training:{swedishFirst:true,pairFlash:true,imageBackground:false},
    setRawText(){},setSeparator(){},setLanguage(){},setPlayMode(){},setSessionMinutes(){},setTraining(){},onStart(){} };
  function render(overrides={}) { return parseHTML(renderToStaticMarkup(React.createElement(Setup,{...props,...overrides}))).document; }
  const empty=render();
  assert.ok(empty.querySelector('.start-bar button').hasAttribute('disabled'));
  assert.ok(empty.querySelector('label[for="word-list"]'));
  assert.ok(empty.querySelector('#word-list').getAttribute('placeholder').includes('\n'));
  const one=render({rawText:'hus - house',playMode:'multipleChoice'});
  assert.ok(one.querySelector('.start-bar button').hasAttribute('disabled'));
  const full=render({rawText:'hus - house\nbil - car',playMode:'mixed',sessionMinutes:2,language:'es'});
  assert.ok(!full.querySelector('.start-bar button').hasAttribute('disabled'));
  assert.equal(full.querySelectorAll('input[name="mode"]:checked').length,1);
  assert.equal(full.querySelectorAll('input[name="duration"]:checked').length,1);
  assert.equal(full.querySelectorAll('[role="switch"]').length,7);
  assert.match(full.querySelector('.session-summary').textContent,/Spanish/);
  assert.ok(full.querySelector('.exercise-disclosure'));
  assert.ok(!render({separator:''}).querySelector('.start-bar button:not([disabled])'));
  const bentoSetup=render({rawText:'hus - house\nbil - car',playMode:'bento'});
  assert.ok(!bentoSetup.querySelector('.start-bar button').hasAttribute('disabled'));
  assert.equal(bentoSetup.querySelectorAll('[role="switch"]').length,0);
  const {default:Bento}=await server.ssrLoadModule('/src/components/BentoScreen.jsx');
  const bentoHtml=renderToStaticMarkup(React.createElement(Bento,{rawText:'hus - house\nbil - car',separator:' - ',language:'en',sessionMinutes:2,colorMode:'language',photos:{},onBack(){}}));
  assert.match(bentoHtml,/Start round/);assert.match(bentoHtml,/2 minutes/);
  const {default:Controls}=await server.ssrLoadModule('/src/components/Controls.jsx');
  for (const [language,label] of [['en','English'],['es','Spanish']]) {
    const controls=parseHTML(renderToStaticMarkup(React.createElement(Controls,{language,fontSize:120,wpm:300,colorMode:'word',totalPairs:2,currentPairIndex:0}))).document;
    const dock=controls.querySelector('nav[aria-label="Practice controls"]');
    assert.deepEqual([...dock.querySelectorAll('button')].map(button=>button.textContent),['Play','Speed','Learning','Settings','Exit']);
    assert.equal(controls.querySelector('[role="dialog"]'),null);
    assert.equal(controls.querySelectorAll('[aria-expanded="false"]').length,3);
  }
  console.log('UI checks passed: empty and populated lists, quiz minimum, separator validation, native radio selection, accessible labels, all six exercise controls, and language summary.');
} finally { await server.close(); }
