(() => {
  const blank=JSON.parse(JSON.stringify(state));blank.boxes=[];blank.title='Untitled portfolio';
  let key=localStorage.getItem('folio-library-code');
  if(!/^[a-f0-9]{64}$/.test(key||'')){key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem('folio-library-code',key)}
  $('libraryCode').value=key;
  let current='',baseline='',ready=false,timer,flight=null;
  const lastKey=()=> 'folio-last-portfolio:'+key;
  const fingerprint=()=>JSON.stringify({name:$('portfolioName').value.trim(),state});
  const status=message=>$('cloudStatus').textContent=message;
  const remember=()=>{if(current)localStorage.setItem(lastKey(),current);else localStorage.removeItem(lastKey())};
  const dirty=()=>ready&&baseline!==fingerprint();
  globalThis.folioDraftContext=()=>({library:key,id:current,name:$('portfolioName').value,baseline});
  async function request(query='',body,libraryKey=key){const response=await fetch('/api/portfolios'+query,{method:body?'POST':'GET',headers:{'x-folio-library':libraryKey,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not reach server storage.');return result}
  function lock(value){['portfolioPicker','newPortfolio','openLibrary','savePortfolio','portfolioName'].forEach(id=>$(id).disabled=value);document.querySelector('.workspace').inert=value;ready=!value}
  async function refresh(){const result=await request();$('portfolioPicker').innerHTML='<option value="">New portfolio</option>'+result.portfolios.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');$('portfolioPicker').value=current;return result.portfolios}
  async function flush(){
    clearTimeout(timer);if(flight)return flight;if(!$('portfolioName').value.trim()){status('Enter a portfolio name to enable server autosave. Your draft is saved in this browser.');save(false);return}
    flight=(async()=>{while(baseline!==fingerprint()){
      if(!$('portfolioName').value.trim()){status('Enter a portfolio name to enable server autosave.');return}
      if(!current){current=uid();remember()}
      const id=current,version=uid(),snapshot=fingerprint(),data=JSON.parse(snapshot),json=JSON.stringify(data.state),parts=Math.ceil(json.length/500000);
      if(parts>100)throw new Error('This portfolio is too large. Use fewer or smaller images.');
      save(false);
      for(let n=0;n<parts;n++){status(`Saving ${data.name}… ${n+1}/${parts}`);await request(`?id=${id}&part=${n}`,{version,data:json.slice(n*500000,(n+1)*500000)})}
      await request('?id='+id,{version,name:data.name,parts});baseline=snapshot;save(false);await refresh();
    }status('All changes saved to server.');})().catch(e=>{status(e.message+' Retrying automatically.');timer=setTimeout(()=>flush().catch(()=>{}),5000);throw e}).finally(()=>{flight=null});
    return flight;
  }
  globalThis.folioChanged=()=>{if(!ready)return;if(!$('portfolioName').value.trim()){status('Enter a portfolio name to enable server autosave.');return}status('Unsaved changes — saving automatically…');clearTimeout(timer);timer=setTimeout(()=>flush().catch(()=>{}),800)};
  $('portfolioName').addEventListener('input',()=>{save()});
  $('savePortfolio').textContent='Save now';$('savePortfolio').onclick=()=>flush().catch(()=>{});
  async function open(id){const record=await request('?id='+id);let json='';for(let n=0;n<record.parts;n++)json+=(await request(`?id=${id}&part=${n}`)).data;const loaded=JSON.parse(json);if(!Array.isArray(loaded.boxes))throw new Error('This portfolio could not be opened.');const serverBaseline=JSON.stringify({name:record.name,state:loaded});await globalThis.optimizePortfolioImages?.(loaded);state=loaded;selected=null;current=id;$('portfolioName').value=record.name;$('portfolioPicker').value=id;baseline=serverBaseline;remember();render();globalThis.folioResetHistory?.();save(false);if(baseline!==fingerprint())await flush();status(`Opened “${record.name}”.`)}
  $('portfolioPicker').onchange=async()=>{const id=$('portfolioPicker').value;if(!id){$('portfolioPicker').value=current;return}lock(true);try{await flush();status('Opening portfolio…');await open(id)}catch(e){$('portfolioPicker').value=current;status(e.message)}finally{lock(false)}};
  $('newPortfolio').onclick=async()=>{lock(true);try{await flush();state=structuredClone(blank);selected=null;current='';remember();$('portfolioPicker').value='';$('portfolioName').value='';baseline=fingerprint();render();globalThis.folioResetHistory?.();save(false);status('Name your new portfolio to enable autosave.')}catch(e){status(e.message)}finally{lock(false)}};
  $('copyLibrary').onclick=async()=>{try{await navigator.clipboard.writeText(key);status('Access code copied. Keep it private.')}catch{status('Select and copy your code from the access field.');$('libraryCode').type='text';$('libraryCode').select()}};
  $('openLibrary').onclick=async()=>{const next=$('libraryCode').value.trim();if(!/^[a-f0-9]{64}$/.test(next)){status('Enter the 64-character library access code.');return}lock(true);const previous=key;try{await flush();key=next;await refresh();localStorage.setItem('folio-library-code',key);current='';baseline=fingerprint();remember();status('Library opened. Select a saved portfolio.')}catch(e){key=previous;status(e.message)}finally{lock(false)}};
  window.addEventListener('beforeunload',e=>{if(dirty()||flight){e.preventDefault();e.returnValue=''}});
  window.addEventListener('online',()=>{if(ready)flush().catch(()=>{})});
  async function restore(){lock(true);try{
    const hasDraft=await globalThis.folioDraftReady;
    const portfolios=await refresh(),context=globalThis.folioRestoredContext;
    const remembered=localStorage.getItem(lastKey());
    const record=portfolios.find(p=>p.id===remembered)||portfolios.find(p=>context?.library===key&&p.id===context.id);
    if(hasDraft&&context?.library===key&&context.id&&(context.id===remembered||context.id===record?.id)){
      current=context.id;
      $('portfolioName').value=context.name?.trim()||record?.name||'';
      // Keep a pending save visible in the picker before its first upload completes.
      if(!portfolios.some(p=>p.id===current))$('portfolioPicker').innerHTML+='<option value="'+esc(current)+'">'+esc($('portfolioName').value||'Unsaved draft')+'</option>';
      $('portfolioPicker').value=current;baseline=context.baseline||'';remember();await globalThis.optimizePortfolioImages?.(state);render();save(false);
      if(baseline!==fingerprint())await flush();else status('Restored your latest portfolio.');
    }else if(record){await open(record.id)}else if(!hasDraft&&portfolios.length){await open(portfolios[0].id)}else{await globalThis.optimizePortfolioImages?.(state);render();save(false);baseline=fingerprint();status('Name your portfolio to enable server autosave.');}
    globalThis.folioResetHistory?.();
  }catch(e){status(e.message)}finally{lock(false)}}
  async function optimizeSavedLibrary(){
    const libraryKey=key;const api=(query='',body)=>request(query,body,libraryKey);
    try{const result=await api();for(const record of result.portfolios){if(key!==libraryKey)return;if(record.id===current)continue;const meta=await api('?id='+record.id);let json='';for(let n=0;n<meta.parts;n++)json+=(await api('?id='+record.id+'&part='+n)).data;const portfolio=JSON.parse(json);if(!await globalThis.optimizePortfolioImages?.(portfolio))continue;if(record.id===current||key!==libraryKey)continue;const latest=await api('?id='+record.id);if(latest.version!==meta.version)continue;const data=JSON.stringify(portfolio),parts=Math.ceil(data.length/500000),version=uid();for(let n=0;n<parts;n++)await api('?id='+record.id+'&part='+n,{version,data:data.slice(n*500000,(n+1)*500000)});if(record.id!==current&&key===libraryKey)await api('?id='+record.id,{version,name:meta.name,parts});}}catch{ /* Retry optimization when a portfolio is opened. */ }
  }
  restore().then(()=>optimizeSavedLibrary());
})();
