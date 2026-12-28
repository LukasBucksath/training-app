'use strict';
/* Belastung, Bereitschaft und Wettkampfstand. App und Widgets rechnen beide hiermit. Alles sind Faustwerte, keine Messwerte.
   Belastung = Minuten × Anstrengung von 1 bis 10. */
const EFFORT=[[1,'1, sehr leicht'],[2,'2, leicht'],[3,'3, locker'],[4,'4, etwas anstrengend'],[5,'5, anstrengend'],[6,'6, deutlich anstrengend'],[7,'7, sehr anstrengend'],[8,'8, hart'],[9,'9, sehr hart'],[10,'10, alles gegeben']];
const TYPEEFF={'Locker / Grundlage':3,'Langer Lauf':5,'Tempo / Schwelle':7,'Intervalle':8,'Berg / Höhenmeter':7,'Trail':6,'Regeneration':2,'Wettkampf':9};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),pos=v=>typeof v==='number'&&isFinite(v)&&v>0?v:0;
/* Höchster je gemessener Puls, mindestens 180, damit wenige lockere Läufe nicht als Vollgas zählen. */
const hrTop=()=>S.runs.reduce((m,r)=>Math.max(m,pos(r.maxhr),pos(r.hr)),180);
function load(c,e){let min,eff=pos(e.rpe),est=!eff;
  if(c==='runs'){min=pos(e.sec)/60;if(!min){min=pos(e.km)*6.5;est=true}eff||=pos(e.hr)?clamp((e.hr/hrTop()-.5)*18,1,10):TYPEEFF[e.type]||5}
  else if(c==='sessions'){min=pos(e.min);if(!min){min=(e.sets||[]).length*3;est=true}eff||=6}
  else{min=pos(e.min);if(!min){min=45;est=true}eff||=5}
  return{v:Math.round(min*eff),est}}
const level=v=>v<150?'leicht':v<300?'mittel':v<500?'hoch':'sehr hoch';
/* Alle Einträge bis heute, der neueste zuerst. */
function entries(){const t=today();return Object.values(CK).flatMap(c=>S[c].filter(e=>e.date<=t).map(e=>({c,e,...load(c,e)}))).sort((a,b)=>a.e.date<b.e.date?1:a.e.date>b.e.date?-1:a.e.id<b.e.id?1:-1)}
const ename=({c,e})=>c==='runs'?e.type||'Lauf':e.title||(c==='sessions'?'Krafttraining':'Sonstiges');
const einfo=({c,e})=>c==='runs'?[f(e.km)+' km',e.sec&&dur(e.sec)].filter(Boolean).join(', '):c==='sessions'?[(e.sets||[]).length+((e.sets||[]).length===1?' Satz':' Sätze'),e.min&&f(e.min,0)+' min'].filter(Boolean).join(', '):e.min?f(e.min,0)+' min':'';

/* Was du gewohnt bist: halbe Wochenbelastung der letzten vier Wochen, mindestens 300. */
const usual=(x=entries())=>Math.max(300,x.filter(q=>q.e.date>add(today(),-28)).reduce((s,q)=>s+q.v,0)/8);
/* Erholung an einem Tag: Die Belastung jeder Einheit halbiert sich alle anderthalb Tage. */
function fresh(d,x=entries()){if(!x.length)return null;const rest=x.filter(q=>q.e.date<=d&&diff(q.e.date,d)<=14).reduce((s,q)=>s+q.v*.5**(diff(q.e.date,d)/1.5),0);return Math.round(clamp(100-60*rest/usual(x),5,100))}
/* Körperwerte von Garmin, je Tag einer. Liegen nur in data/health.json und im Zwischenspeicher, nicht in der Sicherung. */
let BODY=[];
const BODYK=['sleep','score','hrv','hrvWeek','hrvLow','hrvHigh','bb','bbMax','stress','rest','at'];
function setBody(l){BODY=(Array.isArray(l)?l:[]).filter(d=>d&&typeof d==='object'&&isDate(d.date)&&d.date<=today()).map(d=>({date:d.date,...Object.fromEntries(BODYK.filter(k=>typeof d[k]==='number'&&isFinite(d[k])&&d[k]>=0).map(k=>[k,d[k]]))})).sort((a,b)=>a.date<b.date?1:-1)}
/* Neuester Tag mit Werten, höchstens von gestern */
const body=()=>BODY.find(d=>d.date>=add(today(),-1)&&Object.keys(d).some(k=>k!=='date'&&k!=='at'))||null;
const sleepText=s=>{const m=Math.round(s/60);return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')+' h'};
/* HRV der Nacht gegen den eigenen Normalbereich: darin 100, 20 % darunter 50 */
const hrvPct=d=>d.hrv&&d.hrvLow?Math.round(d.hrv>=d.hrvLow?100:clamp(100-(d.hrvLow-d.hrv)/d.hrvLow*250,0,100)):null;
/* Bereitschaft heute: Training zählt doppelt, Schlaf, HRV und Body Battery je einfach. Nur Werte von heute, was fehlt, zählt nicht mit. */
function readyParts(x=entries()){const b=BODY.find(d=>d.date===today())||{};return[['Erholung vom Training',fresh(today(),x),2],['Schlafwert',b.score??null,1],['HRV',hrvPct(b),1],['Body Battery, Höchststand',b.bbMax??null,1]].filter(q=>q[1]!=null)}
function now1(x=entries()){const p=readyParts(x),w=p.reduce((s,q)=>s+q[2],0);return w?Math.round(clamp(p.reduce((s,q)=>s+q[1]*q[2],0)/w,5,100)):null}
const word=p=>p>=80?'ausgeruht':p>=60?'bereit':p>=40?'etwas müde':'müde';
function ready1(){const x=entries(),pct=now1(x);if(pct==null)return{pct,text:'Noch keine Einträge'};if(!x.length)return{pct,text:word(pct),gap:0,note:''};const gap=diff(x[0].e.date,today());return{pct,text:word(pct),gap,note:gap>=10?`Seit ${gap} Tagen kein Training. Der Wert heißt nur: ausgeruht, nicht fit.`:''}}

/* Geplante Einheit */
function planned(u){if(u.kind==='kraft'){const n=(u.exs||[]).reduce((s,x)=>s+pos(x.sets),0);return Math.round((pos(u.min)||n*3||60)*6)}
  if(u.kind==='sonst')return(pos(u.min)||45)*5;
  const r=S.runs.filter(x=>pos(x.km)&&pos(x.sec)).sort((a,b)=>a.date<b.date?1:-1).slice(0,10),p=r.length?sum(r,'sec')/sum(r,'km')/60:6.5;
  return Math.round((pos(u.min)||(pos(u.km)?u.km*p+pos(u.elev)/10:45))*(TYPEEFF[u.type]||5))}
const nextUnit=()=>unitsOf().filter(u=>u.date>=today()&&ustat(u)==='offen').sort(byDay)[0]||null;
const longest=()=>Math.max(0,...inR('runs',add(today(),-42),today()).map(r=>pos(r.km)));
function readyFor(u){const x=entries(),v=planned(u),fr=u.date===today()?now1(x):fresh(u.date,x);if(fr==null)return{pct:null,load:v,why:'Sobald du etwas eingetragen hast, rechnet die App deine Bereitschaft aus.'};
  const L=longest(),far=u.kind==='lauf'&&pos(u.km)>Math.max(5,L*1.15),cap=far?Math.max(.3,Math.max(5,L*1.15)/u.km):1,pct=Math.round(clamp(cap*(100-(100-fr)*clamp(v/300,.6,1.4)),5,100));
  return{pct,load:v,why:[u.date===today()?`Du bist ${word(fr)}.`:`Bis dahin bist du voraussichtlich ${word(fr)}, wenn du vorher nichts anderes machst.`,far&&`${f(u.km)} km sind deutlich mehr als dein längster Lauf der letzten sechs Wochen (${f(L)} km).`].filter(Boolean).join(' ')}}

/* Wettkampf: Zeit, Vorbereitung (erledigter Teil des Plans) und Stand gegen die Zielwerte */
function course(){const p=plan(),t=today();if(!p)return null;const us=unitsOf(p).filter(u=>u.date<t||(u.date===t&&ustat(u)==='erledigt'));if(!us.length)return null;const n=us.filter(u=>ustat(u)==='erledigt').length,pct=Math.round(n/us.length*100);return{pct,n,all:us.length,text:pct>=85?'auf Kurs':pct>=65?'leicht zurück':'zurück'}}
function race(){const e=nextEv()[0];if(!e)return null;const t=today(),from=e.from||t,days=diff(t,e.date),time=Math.round(clamp(diff(from,t)/Math.max(1,diff(from,e.date)),0,1)*100),m=mon(t),parts=[];
  const rule=pos(e.km)?Object.fromEntries(ruleOf(e)):{};
  for(const k of RUNK){const g=S.goals.find(q=>q.eventId===e.id&&q.kind===k),target=pos(g?.target)||rule[k];if(!target)continue;
    const a=k==='long'?longest():Math.max(...[0,1,2,3,4,5].map(i=>wkVal(k,null,add(m,-7*i))));parts.push({k,a,target,own:!!g,pct:Math.round(clamp(a/target,0,1)*100)})}
  return{e,days,time,parts,pct:parts.length?Math.round(sum(parts,'pct')/parts.length):null}}
/* Kalendertag: frei, geplant, gemacht oder Wettkampf */
const dayKind=d=>evOn(d).length?'race':Object.values(CK).some(c=>S[c].some(e=>e.date===d))?'done':dayUnits(d).some(u=>ustat(u)==='offen')?(d<today()?'missed':'plan'):'free';

/* Essen und Gewicht. plan.food: base (Bedarf ohne Training), min (Untergrenze), days {Datum:{a:Zuschlag,d:Defizit,p:Eiweiß,c:Kohlenhydrate,cr:dasselbe in der Reduktion}},
   weight {from,to,start,end,hold: Ende des Haltens}, sets [{from,cut,adj}] mit den Einstellungen ab einem Tag, damit alte Ziele stehen bleiben. */
const food=()=>plan()?.food||null;
const foodSet=d=>(food()?.sets||[]).filter(s=>s.from<=d).sort((a,b)=>a.from<b.from?-1:1).at(-1)||{cut:true,adj:0};
function kcal(d){const F=food(),x=F?.days?.[d];if(!x)return null;const s=foodSet(d),cut=s.cut?x.d||0:0,adj=s.adj||0;
  return{v:Math.max(F.min||0,F.base+(x.a||0)-cut+adj),a:x.a||0,cut,adj,p:x.p||'',c:cut&&x.cr||x.c||''}}
const dayLog=d=>S.days.find(x=>x.date===d)||null;
/* Schnitt der letzten sieben Tage. Einzelne Werte schwanken durch Wasser und Essen. */
function kgAvg(d){const x=S.days.filter(q=>q.date<=d&&q.date>add(d,-7)&&pos(q.kg));return x.length?{v:sum(x,'kg')/x.length,n:x.length}:null}
function kgSoll(d){const w=food()?.weight;if(!w||w.hold&&d>w.hold)return null;return w.start+(w.end-w.start)*clamp(diff(w.from,d)/Math.max(1,diff(w.from,w.to)),0,1)}
/* Gegensteuern nach den Regeln des Plans. Braucht je Woche mindestens drei Messungen und volle Wochen seit der letzten Änderung. */
function kgHint(t=today()){const w=food()?.weight;if(!w)return null;const s=foodSet(t),a=[0,1,2,3].map(i=>kgAvg(add(t,-7*i))),ok=(n,from)=>a.slice(0,n+1).every(q=>q&&q.n>=3)&&add(t,-7*n)>=from&&(!s.from||add(t,-7*n)>=s.from),c=i=>a[i].v-a[i+1].v;
  if(t>=w.from&&t<=w.to){if(!s.cut)return null;
    if(ok(2,w.from)&&c(0)<-.5&&c(1)<-.5)return{by:150,text:'Du verlierst seit zwei Wochen mehr als 0,5 kg pro Woche. Dein Plan sieht dann 150 kcal pro Tag mehr vor.'};
    if(ok(3,w.from)&&(a[0].v-a[3].v)/3>-.1)return{by:-100,text:'Du verlierst seit drei Wochen weniger als 0,1 kg pro Woche. Dein Plan sieht dann 100 kcal pro Tag weniger vor.'}}
  else if(t>w.to&&ok(3,w.to)){if([0,1,2].every(i=>c(i)>.3))return{by:-150,text:'Dein Gewicht steigt seit drei Wochen um mehr als 0,3 kg pro Woche. Dein Plan sieht dann 150 kcal pro Tag weniger vor.'};
    if([0,1,2].every(i=>c(i)<-.3))return{by:150,text:'Dein Gewicht fällt seit drei Wochen um mehr als 0,3 kg pro Woche. Dein Plan sieht dann 150 kcal pro Tag mehr vor.'}}
  return null}
