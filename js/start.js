'use strict';
/* Start, Installation und neue Fassungen */
let installer=null,appVersion='',waiting=null;
const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installer=e;if(ready)render()});
addEventListener('appinstalled',()=>{installer=null;if(ready)render()});

/* Eine neue Fassung übernimmt erst, wenn kein Blatt offen ist. */
function applyUpdate(){if(waiting&&!cur){waiting.postMessage('uebernehmen');waiting=null}}
async function worker(){if(!('serviceWorker'in navigator))return;const had=!!navigator.serviceWorker.controller;let once=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!once){once=true;location.reload()}});
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.fassung)appVersion=e.data.fassung});
  try{const r=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}),got=()=>{if(r.waiting&&navigator.serviceWorker.controller){waiting=r.waiting;applyUpdate()}};
    got();r.addEventListener('updatefound',()=>{const n=r.installing;n?.addEventListener('statechange',()=>{if(n.state==='installed')got()})});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update().catch(()=>{})});
    (await navigator.serviceWorker.ready).active.postMessage('fassung')}catch(e){console.warn('Ohne Offline-Speicher',e?.name)}}

async function init(){
  const fail=e=>{console.error(e);$('msg').textContent='Der Speicher dieses Browsers ist nicht erreichbar. Öffne die App in einem normalen Fenster, nicht im privaten Modus, und lade sie neu.'};
  try{G=JSON.parse(local('gym'))||null}catch(e){}
  try{await Store.open();await Sync.load();
    await Promise.all(COL.map(c=>new Promise((ok,no)=>Store.collection(c).onSnapshot(s=>{setCol(c,s.docs.map(d=>({...d.data(),id:d.id})));ok()},no))))}
  catch(e){return fail(e)}
  Store.onExtern=()=>render();ready=true;$('msg').textContent='';render();worker();
  navigator.storage?.persist?.().catch(()=>{});
  Sync.run();
  let day=today();document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(day!==today()){day=today();render()}if(Date.now()-(Sync.state.triedAt||0)>9e5)Sync.run()})}
init();
