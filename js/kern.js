'use strict';
/* Hilfen, Datenbestand im Speicher und alle Berechnungen. Keine Oberfläche. */
const $=i=>document.getElementById(i),E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=v=>{const x=parseFloat(String(v??'').trim().replace(',','.'));return isFinite(x)?x:null};
/* Ganze Zahlen wie Höhenmeter: "1.200" heißt eintausendzweihundert. */
const whole=v=>{const s=String(v??'').trim(),x=num(/^\d{1,3}(\.\d{3})+$/.test(s)?s.replace(/\./g,''):s);return x==null?null:Math.round(x)};
const f=(x,d=1)=>typeof x!=='number'||!isFinite(x)?'–':x.toLocaleString('de-DE',{maximumFractionDigits:d});
const D0=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const P=s=>{const[a,b,c]=String(s).split('-').map(Number);return new Date(a,b-1,c)};
const isDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&D0(P(s))===s;
const today=()=>D0(new Date()),add=(s,n)=>{const d=P(s);d.setDate(d.getDate()+n);return D0(d)};
const diff=(a,b)=>Math.round((P(b)-P(a))/864e5),dow=s=>(P(s).getDay()+6)%7,mon=s=>add(s,-dow(s));
const fd=(s,o={day:'numeric',month:'short'})=>s?P(s).toLocaleDateString('de-DE',o):'–';
const fdw=s=>fd(s,{weekday:'short',day:'numeric',month:'short'}),fdy=s=>fd(s,{day:'numeric',month:'short',year:'numeric'});
const when=t=>t?new Date(t).toLocaleString('de-DE',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'noch nie';
const DAYS=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
const TYPES=['Locker / Grundlage','Langer Lauf','Tempo / Schwelle','Intervalle','Berg / Höhenmeter','Trail','Regeneration','Wettkampf'];
const GROUPS=['Brust','Rücken','Schultern','Arme','Beine','Rumpf','Ganzkörper'];
const PHASES=['Aufbau','Entlastung','Spitze','Tapering'];
const KIND={kraft:'Kraft',lauf:'Lauf',sonst:'Sonstiges'},CK={kraft:'sessions',lauf:'runs',sonst:'others'};
const GK={e1rm:['Kraftwert einer Übung','kg'],reps:['Wiederholungen einer Übung','Wdh.'],sets:['Sätze pro Woche (Muskelgruppe)','Sätze'],long:['Längster Lauf','km'],weekkm:['Laufkilometer pro Woche','km'],weekelev:['Höhenmeter pro Woche','Hm']};
const RUNK=['long','weekkm','weekelev'];
const STARTER=[['Kniebeuge','Beine'],['Kreuzheben','Rücken'],['Rumänisches Kreuzheben','Beine'],['Ausfallschritt','Beine'],['Wadenheben','Beine'],['Bankdrücken','Brust'],['Liegestütz','Brust'],['Schulterdrücken','Schultern'],['Klimmzug','Rücken'],['Rudern','Rücken'],['Bizepscurl','Arme'],['Trizepsdrücken','Arme'],['Beinheben','Rumpf']];

const S=Object.fromEntries(COL.map(c=>[c,[]]));
let ready=false,IX={},MT=null;
const setCol=(c,docs)=>{S[c]=docs;IX[c]=new Map(docs.map(d=>[d.id,d]));MT=null};
const get=(c,id)=>IX[c]?.get(id),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const dur=s=>{if(!s)return'–';s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),z=String(s%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+z:m+':'+z};
const pace=r=>r.km&&r.sec?dur(r.sec/r.km)+' /km':'–';
const orm=(kg,r)=>!kg||!r?0:r===1?kg:kg*(1+r/30);
const exn=id=>get('exercises',id)?.name||'Gelöschte Übung';
const sum=(a,k)=>a.reduce((t,x)=>t+(x[k]||0),0);

/* Schreibt mehrere Änderungen auf einmal. Liefert die Gegenrichtung zum Rückgängigmachen oder null. */
async function write(ops){
  if(!ready){toast('Speichern gerade nicht möglich. Bitte kurz warten und erneut versuchen.');return null}
  const last=new Map(ops.map(([c,id,v])=>{let d=null;if(v){const{id:_,...x}=v;for(const k in x)if(x[k]===undefined)x[k]=null;d=x}return[c+'/'+id,[c,id,d]]}));
  const undo=[...last.values()].map(([c,id])=>[c,id,get(c,id)||null]);
  try{await Store.batch([...last.values()]);Sync.soon();return undo}
  catch(e){console.error(e);toast(e?.name==='QuotaExceededError'?'Der Speicher des Geräts ist voll. Nicht gespeichert.':'Nicht gespeichert. Deine Eingaben sind noch da, bitte erneut versuchen.');return null}}
const save=async(c,id,data)=>!!await write([[c,id,data]]);

/* Plan */
const plan=()=>S.plans.find(p=>p.active)||null;
const unitsOf=(p=plan())=>p?S.units.filter(u=>u.planId===p.id):[];
const KO={kraft:0,lauf:1,sonst:2};
/* nr: gewünschte Reihenfolge am selben Tag, sonst Kraft vor Lauf */
const byDay=(a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.nr??KO[a.kind])-(b.nr??KO[b.kind])||(a.id<b.id?-1:1);
const weekId=(p,m)=>p.id+'_'+m,week=(p,m)=>get('weeks',weekId(p,m))||{};
const weeksOf=p=>{const r=[];for(let m=p.start;m<=p.end;m=add(m,7))r.push(m);return r};
const weekNo=(p,m)=>diff(p.start,m)/7+1,weekCount=p=>Math.round((diff(p.start,p.end)+1)/7);
const inPlan=(p,d)=>!!p&&d>=p.start&&d<=p.end;
const weekUnits=(p,m)=>unitsOf(p).filter(u=>u.date>=m&&u.date<=add(m,6)).sort(byDay);
const dayUnits=d=>unitsOf().filter(u=>u.date===d).sort(byDay);
/* Vorgabe einer geplanten Übung. note trägt Spannen und Zusätze wie "6–8 Wdh." oder "je Bein". */
const xtext=x=>[x.sets&&x.sets+(x.sets===1?' Satz':' Sätze'),x.reps&&x.reps+' Wdh.',x.kg&&f(x.kg)+' kg',x.note].filter(Boolean).join(', ');
const uname=u=>u.title||(u.kind==='lauf'&&u.type)||KIND[u.kind];

/* Zuordnung: Einheit -> Eintrag. planId 'keine' heißt: gehört ausdrücklich zu keiner Einheit. */
function match(){
  if(MT)return MT;const by=new Map(),amb=[],act=unitsOf();
  for(const kind in CK){const c=CK[kind],free={};
    for(const e of S[c]){if(e.planId==='keine')continue;const u=e.planId&&get('units',e.planId);if(u&&u.kind===kind){if(!by.has(u.id))by.set(u.id,{c,e})}else(free[e.date]??=[]).push(e)}
    for(const d in free){const cand=act.filter(u=>u.kind===kind&&u.date===d&&u.status!=='ausgelassen'&&!by.has(u.id));
      if(cand.length===1){const u=cand[0],gap=e=>Math.abs((e.km||0)-(u.km||0));by.set(u.id,{c,e:[...free[d]].sort((a,b)=>gap(a)-gap(b)||(a.id<b.id?-1:1))[0]})}
      else if(cand.length>1)for(const e of free[d])amb.push({c,e,cand})}}
  return MT={by,amb}}
const entryOf=u=>match().by.get(u.id);
const ustat=u=>entryOf(u)?'erledigt':u.status==='ausgelassen'?'ausgelassen':'offen';
const missed=u=>ustat(u)==='offen'&&u.date<today();
const tally=us=>{const r={erledigt:0,ausgelassen:0,offen:0,verpasst:0,n:us.length};for(const u of us){r[ustat(u)]++;if(missed(u))r.verpasst++}return r};

/* Kennzahlen */
const inR=(c,a,b)=>S[c].filter(x=>x.date>=a&&x.date<=b);
function wkVal(k,g,m){const e=add(m,6);if(k==='weekkm')return sum(inR('runs',m,e),'km');if(k==='weekelev')return sum(inR('runs',m,e),'elev');if(k==='long')return Math.max(0,...inR('runs',m,e).map(r=>r.km||0));
  return inR('sessions',m,e).reduce((t,s)=>t+(s.sets||[]).filter(z=>get('exercises',z.ex)?.group===g).length,0)}
function metric(g,at){
  if(g.kind==='e1rm'||g.kind==='reps')return Math.max(0,...inR('sessions',add(at,-42),at).flatMap(s=>(s.sets||[]).filter(z=>z.ex===g.ex).map(z=>g.kind==='reps'?z.reps:orm(z.kg,z.reps))));
  if(g.kind==='long')return Math.max(0,...inR('runs',add(at,-27),at).map(r=>r.km||0));
  const m=mon(at);return Math.max(...[0,1,2,3].map(i=>wkVal(g.kind,g.group,add(m,-7*i))))}
/* Vorgabe des Plans für eine Woche. Ausgelassene Einheiten senken die Vorgabe nicht. */
function planVal(g,p,m){const us=weekUnits(p,m),l=us.filter(u=>u.kind==='lauf'),w=week(p,m);
  if(g.kind==='weekkm')return w.km??sum(l,'km');if(g.kind==='weekelev')return w.elev??sum(l,'elev');if(g.kind==='long')return Math.max(0,...l.map(u=>u.km||0));
  const xs=us.filter(u=>u.kind==='kraft').flatMap(u=>u.exs||[]);
  if(g.kind==='sets')return sum(xs.filter(x=>get('exercises',x.ex)?.group===g.group),'sets');
  return Math.max(0,...xs.filter(x=>x.ex===g.ex).map(x=>g.kind==='reps'?x.reps||0:orm(x.kg,x.reps)))}
/* Teil der Wochenvorgabe, der bis gestern fällig war. */
function due(kind,p,m){const t=today(),s=planVal({kind},p,m);if(t>add(m,6))return s;if(t<m)return 0;
  const l=weekUnits(p,m).filter(u=>u.kind==='lauf'),past=l.filter(u=>u.date<t);
  if(kind==='long')return Math.max(0,...past.map(u=>u.km||0));
  const k=kind==='weekkm'?'km':'elev',all=sum(l,k);return all?s*sum(past,k)/all:s*dow(t)/7}
/* Sprung der Kilometervorgabe gegenüber dem höchsten Wert der letzten vier Wochen, in Prozent. Vor Planbeginn zählt das Gelaufene. */
const jumpBase=(p,m)=>Math.max(...[1,2,3,4].map(i=>{const w=add(m,-7*i);return w>=p.start?planVal({kind:'weekkm'},p,w):wkVal('weekkm',null,w)}));
function jump(p,m){const v=planVal({kind:'weekkm'},p,m),b=jumpBase(p,m);return b&&v>b*1.1+1e-9?Math.max(11,Math.round((v/b-1)*100)):0}
/* Enthält der Plan den Zielwert bis zum Termin? */
function peak(g,p=plan()){if(!p)return null;const ws=weeksOf(p).filter(m=>m<=g.by).map(m=>({m,v:planVal(g,p,m),no:weekNo(p,m)}));if(!ws.length)return null;const top=ws.reduce((a,b)=>b.v>a.v?b:a);return ws.find(w=>g.target&&w.v>=g.target-1e-9)||top}
function reach(g){const p=plan(),k=peak(g),u=GK[g.kind][1];if(!p)return'';
  if(!k||!k.v)return RUNK.includes(g.kind)?'Dein Plan enthält dafür bis zum Termin noch keine Vorgabe.':'';
  return k.v>=g.target-1e-9?`Dein Plan erreicht ${f(k.v)} ${u} in Woche ${k.no}.`:`Dein Plan kommt bis zum Termin nur auf ${f(k.v)} ${u} (Woche ${k.no}).`}
const soll=(g,at)=>{const t=diff(g.from,g.by);return g.start+(g.target-g.start)*Math.max(0,Math.min(1,t>0?diff(g.from,at)/t:1))};
const gname=g=>g.kind==='e1rm'||g.kind==='reps'?exn(g.ex):g.kind==='sets'?g.group:GK[g.kind][0];
function gstat(g){const t=today(),a=metric(g,t),left=diff(t,g.by),u=GK[g.kind][1],p=RUNK.includes(g.kind)?plan():null;
  const pct=Math.max(0,Math.min(100,g.target>g.start?(a-g.start)/(g.target-g.start)*100:a>=g.target?100:0)),r={a,left,u,pct,byPlan:!!p};
  if(a>=g.target)return{...r,st:'Ziel erreicht',ok:true,wk:0};
  if(left<0)return{...r,st:'Termin vorbei, es fehlen '+f(g.target-a)+' '+u,ok:false,wk:0};
  if(p){if(!inPlan(p,t))return{...r,ok:true,st:t<p.start?'Plan beginnt am '+fdy(p.start):'Der Plan ist beendet'};
    const m=mon(t),w=wkVal(g.kind,null,m),s=planVal(g,p,m),d=due(g.kind,p,m),ok=w>=Math.min(s,d)*.97-1e-9;
    return{...r,w,s,ok,st:!s?'Diese Woche ist nichts vorgegeben':w>=s*.97-1e-9?'Im Plan, Wochenvorgabe erfüllt':ok?'Im Plan':'Hinter Plan, es fehlen '+f(d-w)+' '+u}}
  const s=soll(g,t),ok=a>=s*.97;return{...r,s,ok,sp:g.target>g.start?(s-g.start)/(g.target-g.start)*100:100,st:ok?'Im Plan':'Hinter Plan, es fehlen '+f(s-a)+' '+u,wk:left>0?(g.target-a)/Math.max(1,left/7):0,next:soll(g,add(mon(t),6))}}
const nextEv=()=>S.events.filter(e=>e.date>=today()).sort((a,b)=>a.date<b.date?-1:1);
/* Grobe Zielwerte für einen Wettkampf aus Distanz und Höhenmetern */
const ruleOf=e=>{const d=e.days||1;return[['long',Math.min(35,Math.round(e.km/d*.7))],['weekkm',Math.max(25,Math.round(e.km*(d>1?1:1.3)))],...(e.elev?[['weekelev',Math.round(e.elev/50)*50]]:[])]};
const evOn=d=>S.events.filter(e=>d>=e.date&&d<=add(e.date,(e.days||1)-1));

/* Woche kopieren: liefert die Änderungen, ohne sie zu speichern. */
const scale=(v,pct,d)=>v==null?null:Math.round(v*(1+pct/100)*10**d)/10**d;
function copyWeekOps(p,src,targets,{pct=0,phase='',replace=false}={}){
  const us=weekUnits(p,src),sw=week(p,src),ops=[];
  for(const m of targets){if(m===src)continue;
    if(replace)for(const u of weekUnits(p,m))if(!entryOf(u))ops.push(['units',u.id,null]);
    for(const u of us){const d=add(m,dow(u.date)),l=u.kind==='lauf';ops.push(['units',uid(),{...u,date:d,plannedDate:d,status:'offen',exs:(u.exs||[]).map(x=>({...x})),km:l?scale(u.km,pct,1):u.km,elev:l?scale(u.elev,pct,0):u.elev}])}
    const w=week(p,m),empty=!weekUnits(p,m).length,sk=k=>scale(sw[k],pct,k==='km'?1:0),v=k=>replace?sk(k):w[k]??(empty?sk(k):null);
    ops.push(['weeks',weekId(p,m),{note:'',...w,planId:p.id,start:m,phase:phase||w.phase||'',km:v('km'),elev:v('elev')}])}
  return ops}

/* Plan aus Text: Datum;Art;Titel;km;Hm;Ziel */
function cells(line){const sep=line.includes(';')?';':'\t',out=[];let c='',q=false;
  for(let i=0;i<line.length;i++){const ch=line[i];if(q){if(ch==='"'){if(line[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}else if(ch==='"'&&!c.trim()){q=true;c=''}else if(ch===sep){out.push(c.trim());c=''}else c+=ch}
  out.push(c.trim());return out}
function readDay(s,p){s=s.replace(/^[a-zäöü]+\.?,?\s+/i,'').trim();if(isDate(s))return s;
  const x=/^(\d{1,2})\.\s?(\d{1,2})\.?\s?(\d{4}|\d{2})?$/.exec(s);if(!x)return null;
  const mk=y=>`${y}-${x[2].padStart(2,'0')}-${x[1].padStart(2,'0')}`;
  if(x[3]){const d=mk(x[3].length===2?'20'+x[3]:x[3]);return isDate(d)?d:null}
  for(let y=+p.start.slice(0,4);y<=+p.end.slice(0,4);y++)if(isDate(mk(y))&&inPlan(p,mk(y)))return mk(y);
  const d=mk(p.start.slice(0,4));return isDate(d)?d:null}
function readPlan(text,p){const rows=[],seen=new Set(unitsOf(p).map(u=>[u.date,u.kind,uname(u),u.km].join('|')));
  text.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/).forEach((line,i)=>{
    if(!line.replace(/[;\t\s]/g,''))return;const z=cells(line),no=i+1,bad=err=>rows.push({no,line,err});
    if(!rows.length&&/^datum$/i.test(z[0]))return;
    if(z.length<2)return bad('Zu wenig Spalten. Erwartet: Datum;Art;Titel;km;Hm;Ziel');
    if(z.length>6&&z.slice(6).some(Boolean))return bad('Zu viele Spalten. Enthält ein Text ein Semikolon, setz ihn in Anführungszeichen.');
    const date=readDay(z[0],p);if(!date)return bad(`Datum „${z[0]}“ nicht erkannt`);
    if(!inPlan(p,date))return bad(`${fdy(date)} liegt außerhalb des Plans`);
    const a=z[1].toLowerCase(),type=TYPES.find(t=>t.toLowerCase()===a||t.toLowerCase().split(' / ').includes(a)),kind=/^(kraft|krafttraining|gym)$/.test(a)?'kraft':/^(lauf|laufen)$/.test(a)||type?'lauf':/^(sonst|sonstiges)$/.test(a)?'sonst':null;
    if(!kind)return bad(`Art „${z[1]}“ unbekannt. Möglich: Kraft, Lauf, Sonstiges`);
    const n=(s,unit,int)=>{s=(s||'').replace(unit,'').trim();if(!s)return null;if(int&&/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');return/^\d+([.,]\d+)?$/.test(s)?(int?Math.round(num(s)):num(s)):NaN};
    const km=n(z[3],/\s*km$/i),elev=n(z[4],/\s*(hm|m)$/i,1);
    if(Number.isNaN(km))return bad(`Kilometer „${z[3]}“ ist keine Zahl`);if(Number.isNaN(elev))return bad(`Höhenmeter „${z[4]}“ ist keine Zahl`);
    const u={planId:p.id,date,plannedDate:date,kind,title:z[2]||'',type:kind==='lauf'?type||'':'',km,elev,min:null,goal:z[5]||'',exs:[],status:'offen'},key=[date,kind,uname(u),km].join('|');
    if(seen.has(key))return bad('Steht schon im Plan');seen.add(key);rows.push({no,u})});
  return rows}
