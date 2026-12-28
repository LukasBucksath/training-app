'use strict';
/* Speicherschicht: einzige Stelle mit Zugriff auf IndexedDB.
   Aufrufe: collection(c).onSnapshot(f), doc('c/id').set(v), doc('c/id').delete(), batch([[c,id,v|null]]). */
const FORMAT=4;
const COL=['exercises','sessions','runs','others','plans','weeks','units','events','goals','deleted','asks','days'];
/* Umwandlung alter Daten: MIGRATE[n] macht aus {sammlung:[docs]} im Format n das Format n+1. */
/* 2: freiwillige Felder rpe (Anstrengung 1 bis 10) und sessions.min. 3: freiwillige Felder plans.note, units.nr und exs[].note, goal auch bei Kraft.
   4: neue Sammlung days (gegessene kcal und Morgengewicht je Tag), freiwilliges Feld plans.food (Kalorienziele) */
const MIGRATE={1:d=>d,2:d=>d,3:d=>d};
function migrate(data,from){
  if(!Number.isInteger(from)||from<1)throw Error('Das Datenformat ist unbekannt.');
  if(from>FORMAT)throw Error('Die Daten stammen aus einer neueren Fassung der App. Bitte zuerst die App aktualisieren.');
  for(let n=from;n<FORMAT;n++)data=MIGRATE[n](data);
  return data}

const Store=(()=>{
  const L={};let idb=null,chan=null;
  const done=tx=>new Promise((ok,no)=>{tx.oncomplete=()=>ok();tx.onabort=tx.onerror=()=>no(tx.error||Error('Speichern abgebrochen'))});
  const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const read=c=>req(idb.transaction(c).objectStore(c).getAll());
  const tell=async cs=>{for(const c of cs)if(L[c]){const rows=await read(c),s={docs:rows.map(({id,...v})=>({id,data:()=>v}))};L[c].forEach(f=>f(s))}};
  const bump=tx=>{const m=tx.objectStore('meta'),r=m.get('rev');r.onsuccess=()=>m.put((r.result||0)+1,'rev')};
  async function open(){
    const r=indexedDB.open('trainingstracker',2);
    r.onupgradeneeded=()=>{for(const c of COL)if(!r.result.objectStoreNames.contains(c))r.result.createObjectStore(c,{keyPath:'id'});if(!r.result.objectStoreNames.contains('meta'))r.result.createObjectStore('meta')};
    idb=await req(r);idb.onversionchange=()=>idb.close();
    const fmt=await meta('format');
    if(fmt==null)await setMeta('format',FORMAT);
    else if(fmt!==FORMAT){const d={};for(const c of COL)d[c]=await read(c);await replaceAll(migrate(d,fmt));await setMeta('format',FORMAT)}
    if('BroadcastChannel'in self){chan=new BroadcastChannel('trainingstracker');chan.onmessage=async e=>{await tell(e.data);api.onExtern?.()}}}
  async function batch(ops){
    const cs=[...new Set(ops.map(o=>o[0]))];if(!cs.length)return;
    const tx=idb.transaction([...cs,'meta'],'readwrite'),end=done(tx);
    for(const[c,id,v]of ops)v?tx.objectStore(c).put({...v,id}):tx.objectStore(c).delete(id);
    bump(tx);await end;await tell(cs);chan?.postMessage(cs)}
  async function replaceAll(data){
    const tx=idb.transaction([...COL,'meta'],'readwrite'),end=done(tx);
    for(const c of COL){const s=tx.objectStore(c);s.clear();for(const d of data[c]||[])s.put(d)}
    bump(tx);await end;await tell(COL);chan?.postMessage(COL)}
  const meta=k=>req(idb.transaction('meta').objectStore('meta').get(k));
  async function setMeta(k,v){const tx=idb.transaction('meta','readwrite'),end=done(tx);v==null?tx.objectStore('meta').delete(k):tx.objectStore('meta').put(v,k);await end}
  /* Alle Daten samt Änderungsstand aus einer Transaktion, damit beides zusammenpasst. */
  async function dump(){const tx=idb.transaction([...COL,'meta']),rs=COL.map(c=>req(tx.objectStore(c).getAll())),rv=req(tx.objectStore('meta').get('rev')),all=await Promise.all(rs);return{rev:await rv||0,data:Object.fromEntries(COL.map((c,i)=>[c,all[i]]))}}
  const api={open,batch,replaceAll,meta,setMeta,dump,onExtern:null,
    collection:c=>({onSnapshot(f,bad){(L[c]??=[]).push(f);read(c).then(rows=>f({docs:rows.map(({id,...v})=>({id,data:()=>v}))})).catch(e=>bad?.(e))}}),
    doc:p=>{const i=p.indexOf('/'),c=p.slice(0,i),id=p.slice(i+1);return{set:v=>batch([[c,id,v]]),delete:()=>batch([[c,id,null]])}}};
  return api})();
