(() => {
  let previous=JSON.stringify(state),undo=[],redo=[];
  globalThis.folioResetHistory=()=>{previous=JSON.stringify(state);undo=[];redo=[]};
  const changed=globalThis.folioChanged;
  globalThis.folioChanged=()=>{const next=JSON.stringify(state);if(next!==previous){undo.push(previous);if(undo.length>30)undo.shift();redo=[];previous=next}changed?.()};
  document.body.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey||e.key.toLowerCase()!=='z'||e.isComposing||e.defaultPrevented||document.body.classList.contains('preview-mode')||document.querySelector('.workspace').inert)return;if(e.target?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;const from=e.shiftKey?redo:undo,to=e.shiftKey?undo:redo;if(!from.length)return;e.preventDefault();to.push(previous);previous=from.pop();state=JSON.parse(previous);selected=null;render();save(false);changed?.()});
})();
