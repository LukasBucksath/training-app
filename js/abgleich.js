'use strict';
/* Garmin-Läufe übernehmen, Sicherung als Datei und auf GitHub. */
const REPO='trainingstracker',GH='https://api.github.com/repos/';
const MESS=['date','km','sec','elev','hr','maxhr'];/* kommt vom Gerät, alles andere gehört dem Nutzer */

/* Garmin TCX */
function tcx(txt){const x=new DOMParser().parseFromString(txt,'text/xml'),n=(e,q)=>[...e.getElementsByTagNameNS('*',q)],a=n(x,'Activity')[0];if(!a)throw Error('keine Aktivität');let sec=0,m=0;for(const l of n(a,'Lap'))for(const c of l.children){if(c.localName==='TotalTimeSeconds')sec+=+c.textContent;if(c.localName==='DistanceMeters')m+=+c.textContent}
 const hr=n(a,'Trackpoint').map(p=>+n(p,'HeartRateBpm')[0]?.textContent).filter(v=>v>0),al=n(a,'AltitudeMeters').map(p=>+p.textContent);let up=0,b=al[0];for(const v of al){if(v>b+3){up+=v-b;b=v}else if(v<b-3)b=v}
 const st=new Date(n(a,'Id')[0].textContent);if(isNaN(st))throw Error('kein Datum');return{sport:a.getAttribute('Sport'),id:'garmin_'+st.getTime(),date:D0(st),km:Math.round(m/10)/100,sec:Math.round(sec),hr:hr.length?Math.round(hr.reduce((q,v)=>q+v,0)/hr.length):null,maxhr:hr.length?hr.reduce((q,v)=>Math.max(q,v),0):null,elev:Math.round(up)||null}}

/* Zeitstempel aus Datei und Schnittstelle können leicht abweichen, bis zwei Minuten gelten als derselbe Lauf. */
const stamp=id=>/^garmin_\d+$/.test(id)?+id.slice(7):null;
const twin=(list,id)=>list.find(x=>x.id===id)||list.find(x=>{const a=stamp(x.id),b=stamp(id);return a!=null&&b!=null&&Math.abs(a-b)<=120000});
const okRun=r=>r&&typeof r==='object'&&stamp(String(r.id))!=null&&isDate(r.date)&&typeof r.km==='number'&&r.km>0&&['sec','elev','hr','maxhr'].every(k=>r[k]==null||typeof r[k]==='number');
/* force: bewusst eingelesene Datei, holt auch einen gelöschten Lauf zurück. */
function mergeRuns(list,force){
  const runs=[...S.runs],ops=[],n={neu:0,akt:0,frage:0,weg:0,defekt:0};
  const all=new Map(S.asks.map(({runId,...r})=>[r.id,r]));for(const r of list)okRun(r)?all.set(r.id,r):n.defekt++;
  for(const r of all.values()){
    const m=Object.fromEntries(MESS.filter(k=>r[k]!=null).map(k=>[k,r[k]])),ask=get('asks',r.id),old=twin(runs,r.id),dead=twin(S.deleted,r.id);
    if(old){if(ask)ops.push(['asks',r.id,null]);if(Object.keys(m).some(k=>old[k]!==m[k])){ops.push(['runs',old.id,{...old,...m}]);n.akt++}continue}
    if(dead){if(!force||ask){if(ask)ops.push(['asks',r.id,null]);n.weg++;continue}ops.push(['deleted',dead.id,null])}
    const hand=runs.find(x=>stamp(x.id)==null&&x.date===r.date&&x.km&&Math.abs(x.km-r.km)<=r.km*.1+1e-9);
    if(hand){if(!ask||ask.runId!==hand.id||MESS.some(k=>(ask[k]??null)!==(m[k]??null)))ops.push(['asks',r.id,{...m,runId:hand.id}]);if(!ask)n.frage++;continue}
    const neu={type:'',goal:'',hit:'',note:'',planId:null,...m,source:'garmin'};if(ask)ops.push(['asks',r.id,null]);ops.push(['runs',r.id,neu]);runs.push({...neu,id:r.id});n.neu++}
  return{ops,n}}
async function answerAsk(id,same){
  const a=get('asks',id);if(!a)return true;const{id:_,runId,...m}=a,h=get('runs',runId),ops=[['asks',id,null]];
  for(const k in m)if(m[k]==null)delete m[k];
  if(same&&h)ops.push(['runs',runId,null],['runs',id,{...h,...m,source:'garmin'}]);
  else ops.push(['runs',id,{type:'',goal:'',hit:'',note:'',planId:null,...m,source:'garmin'}]);
  return!!await write(ops)}

/* Sicherung. Zugangsdaten liegen nur im Bereich "meta" und kommen hier nie hinein. */
const backupOf=d=>({app:'trainingstracker',format:FORMAT,savedAt:Date.now(),data:d.data});
const canon=v=>Array.isArray(v)?'['+v.map(canon).join()+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join()+'}':JSON.stringify(v??null);
const sameData=(a,b)=>COL.every(c=>canon([...(a[c]||[])].sort((x,y)=>x.id<y.id?-1:1))===canon([...(b[c]||[])].sort((x,y)=>x.id<y.id?-1:1)));
const DATED={sessions:['date'],runs:['date'],others:['date'],plans:['start','end'],weeks:['start'],units:['date','plannedDate'],events:['date'],goals:['from','by'],asks:['date'],days:['date']};
function readBackup(text){let b;try{b=JSON.parse(text)}catch(e){throw Error('Die Sicherung ist nicht lesbar. Es wurde nichts verändert.')}
  if(b?.app!=='trainingstracker'||!b.data||typeof b.data!=='object')throw Error('Das ist keine Sicherung dieser App. Es wurde nichts verändert.');
  const raw=migrate(b.data,b.format),data={};
  for(const c of COL){const x=raw[c]??[];if(!Array.isArray(x)||x.some(d=>!d||typeof d!=='object'||typeof d.id!=='string'||!d.id||(DATED[c]||[]).some(k=>!isDate(d[k])))||(c==='units'&&x.some(d=>!CK[d.kind]))||(c==='goals'&&x.some(d=>!GK[d.kind]||typeof d.target!=='number'))||(c==='sessions'&&x.some(d=>!Array.isArray(d.sets)))||(c==='plans'&&x.some(d=>dow(d.start)!==0||d.end<d.start||diff(d.start,d.end)>3700)))throw Error('Die Sicherung ist beschädigt. Es wurde nichts verändert.');data[c]=x}
  return{savedAt:b.savedAt,data}}
const countText=d=>[[d.sessions,'Training','Trainings'],[d.runs,'Lauf','Läufe'],[d.units,'Planeinheit','Planeinheiten'],[d.goals,'Ziel','Ziele'],[d.events,'Wettkampf','Wettkämpfe']].map(([x,a,b])=>`${x.length} ${x.length===1?a:b}`).join(', ')+(d.days?.length?`, ${d.days.length} ${d.days.length===1?'Tag':'Tage'} Essen und Gewicht`:'')+(d.plans?.some(p=>p.food)?', mit Kalorienzielen':'');
async function restore(data){const before=(await Store.dump()).data;await Store.replaceAll(data);render();toast('Sicherung eingelesen.',async()=>{await Store.replaceAll(before);render()})}
async function exportFile(){const b=backupOf(await Store.dump()),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(b,null,1)],{type:'application/json'}));a.download='trainingstracker-'+today()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);await Store.setMeta('fileAt',Date.now());Sync.fileAt=Date.now()}

class GhError extends Error{constructor(code,msg){super(msg);this.code=code}}
const Sync=(()=>{
  let user='',token='',busy=null,later;
  const st={state:{},fileAt:null};
  const keepState=async x=>{st.state={...st.state,...x};await Store.setMeta('sync',st.state)};
  async function call(path,opt={},raw){let r;
    try{r=await fetch(GH+encodeURIComponent(user)+'/'+REPO+path,{method:opt.method||'GET',cache:'no-store',body:opt.body,headers:{Authorization:'Bearer '+token,Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',...(opt.body?{'Content-Type':'application/json'}:{})}})}
    catch(e){throw new GhError('netz','Keine Verbindung zu GitHub. Deine Daten sind auf dem Gerät gespeichert.')}
    if(r.status===401)throw new GhError(401,'Das Token ist abgelaufen oder ungültig. Leg auf GitHub ein neues an und trag es in den Einstellungen ein.');
    if((r.status===403||r.status===429)&&(r.status===429||r.headers.get('x-ratelimit-remaining')==='0'))throw new GhError(429,'GitHub nimmt gerade keine weiteren Anfragen an. Versuch es in einer Stunde erneut.');
    if(r.status===403)throw new GhError(403,'Dem Token fehlt ein Recht. Es braucht für das Repository '+REPO+' „Contents: Read and write“.');
    if(r.status===404)throw new GhError(404,'Repository '+REPO+' nicht gefunden. Prüf Benutzername und Repository-Zugriff des Tokens.');
    if(r.status===409||r.status===422)throw new GhError(409,'Die Sicherung auf GitHub hat sich gerade geändert. Versuch es noch einmal.');
    if(!r.ok)throw new GhError(r.status,'GitHub antwortet gerade nicht richtig (Fehler '+r.status+'). Versuch es später erneut.');
    try{return raw?await r.text():await r.json()}catch(e){throw new GhError('antwort','Die Antwort von GitHub war nicht lesbar. Es wurde nichts verändert.')}}
  /* Verzeichnis data/ mit Prüfsummen. Fehlt es, muss wenigstens das Repository erreichbar sein. */
  async function listing(){try{const x=await call('/contents/data');if(!Array.isArray(x))throw new GhError('antwort','Die Antwort von GitHub war nicht lesbar. Es wurde nichts verändert.');return Object.fromEntries(x.map(q=>[q.name,q.sha]))}catch(e){if(e.code!==404)throw e;await call('');return{}}}
  const remote=async()=>readBackup(await call('/contents/data/backup.json',{},1));
  async function put(sha){const d=await Store.dump(),bytes=new TextEncoder().encode(JSON.stringify(backupOf(d),null,1));let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const r=await call('/contents/data/backup.json',{method:'PUT',body:JSON.stringify({message:'Sicherung aus der App',content:btoa(s),...(sha?{sha}:{})})});
    if(!r?.content?.sha)throw new GhError('antwort','Die Antwort von GitHub war nicht lesbar. Ob die Sicherung ankam, prüft die App beim nächsten Mal.');
    await keepState({sha:r.content.sha,rev:d.rev,backupAt:Date.now(),conflict:null})}
  async function fetchRuns(files){
    if(!files['runs.json']){await keepState({runsAt:Date.now(),runsNote:'Noch keine Garmin-Läufe im Repository.'});return}
    let list;try{list=JSON.parse(await call('/contents/data/runs.json',{},1))}catch(e){if(e instanceof GhError)throw e;list=null}
    if(!Array.isArray(list))throw new GhError('runs','Die Datei mit den Garmin-Läufen ist nicht lesbar. Deine Einträge sind unverändert.');
    const{ops,n}=mergeRuns(list);if(ops.length&&!await write(ops))throw new GhError('lokal','Die Läufe konnten auf dem Gerät nicht gespeichert werden.');
    await keepState({runsAt:Date.now(),runsNote:[n.neu+(n.neu===1?' neuer Lauf':' neue Läufe'),n.akt&&n.akt+' aktualisiert',n.frage&&n.frage+(n.frage===1?' Rückfrage':' Rückfragen'),n.defekt&&n.defekt+' unlesbar und übersprungen'].filter(Boolean).join(', ')+'.'})}
  /* Körperwerte. Eine unlesbare Datei lässt die bisherigen Werte stehen. */
  async function fetchBody(files){const sha=files['health.json'];if(!sha||sha===st.state.bodySha)return;
    let l;try{l=JSON.parse(await call('/contents/data/health.json',{},1))}catch(e){if(e instanceof GhError)throw e;l=null}
    if(!Array.isArray(l))throw new GhError('runs','Die Datei mit den Körperwerten von Garmin ist nicht lesbar. Deine Einträge sind unverändert.');
    setBody(l);await Store.setMeta('body',BODY);await keepState({bodySha:sha})}
  async function saveBackup(files){const sha=files['backup.json']||null,s=st.state,d=await Store.dump();
    if(sha&&sha!==s.sha){let r;try{r=await remote()}catch(e){if(e instanceof GhError)throw e;await keepState({conflict:{sha,savedAt:null,text:e.message,defekt:true}});return}if(!sameData(r.data,d.data)){await keepState({conflict:{sha,savedAt:r.savedAt,text:countText(r.data)}});return}await keepState({sha,rev:d.rev,backupAt:r.savedAt,conflict:null});return}
    if(sha&&s.rev===d.rev){if(s.conflict)await keepState({conflict:null});return}
    if(!sha&&!COL.some(c=>d.data[c].length))return;
    await put(sha)}
  async function work(){let err=null,files;
    try{files=await listing();try{await fetchRuns(files)}catch(e){if(e.code!=='runs')throw e;err=e}try{await fetchBody(files)}catch(e){if(e.code!=='runs')throw e;err??=e}await saveBackup(files)}catch(e){err=e}
    if(err&&!(err instanceof GhError))console.error(err.name);
    await keepState({error:!err||err.code==='netz'?null:err instanceof GhError?err.message:/[.]$/.test(err.message||'')?err.message:'Unerwarteter Fehler. Deine Daten sind auf dem Gerät gespeichert.',offline:err?.code==='netz',triedAt:Date.now()});
    render();return err}
  /* defineProperties statt assign: die Abfragen user, linked und busy müssen lebendig bleiben. */
  return Object.defineProperties(st,Object.getOwnPropertyDescriptors({
    async load(){user=await Store.meta('user')||'';token=await Store.meta('token')||'';st.state=await Store.meta('sync')||{};st.fileAt=await Store.meta('fileAt');setBody(await Store.meta('body'))},
    get user(){return user},get linked(){return!!(user&&token)},get busy(){return!!busy},
    async link(u,t){if(u!==user)await keepState({sha:null,rev:null,conflict:null,bodySha:null});user=u;if(t)token=t;await Store.setMeta('user',user);await Store.setMeta('token',token);await keepState({error:null})},
    async unlink(){token='';await Store.setMeta('token',null);await keepState({error:null,conflict:null,offline:false})},
    async dirty(){return(await Store.dump()).rev!==st.state.rev},
    /* Läuft nie doppelt. Liefert null oder den Fehler. */
    run(){if(!st.linked)return Promise.resolve(null);return busy??=work().finally(()=>{busy=null})},
    /* Kurz nach einer Änderung sichern, damit Sicherung und Widgets aktuell sind. */
    soon(){clearTimeout(later);if(st.linked)later=setTimeout(()=>st.run(),4000)},
    async choose(which){const c=st.state.conflict;if(!c)return;await busy;
      if(which==='github'){const files=await listing(),sha=files['backup.json'],r=await remote();await restore(r.data);await keepState({sha,rev:(await Store.dump()).rev,backupAt:r.savedAt,conflict:null})}
      else{const files=await listing();if(files['backup.json']!==c.sha){await saveBackup(files);if(st.state.conflict)throw new GhError(409,'Auf GitHub liegt inzwischen ein noch neuerer Stand. Bitte sieh ihn dir an und wähle erneut.');return}await put(c.sha)}}}))})();
