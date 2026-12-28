'use strict';
/* Zeichnet die Widgets. Läuft in Scriptable, zusammen mit den Rechendateien der App. Klein: Kalender, mit Parameter „Einheit“ die nächste Einheit. Mittel: nächste Einheit. Groß: Überblick. */
const WC={bg:'#2b2d42',ink:'#edf2f4',mut:'#b0b9ca',line:'#4d5170',acc:'#ef8354',on:'#2b2d42'},wc=k=>new Color(WC[k]);
const wt=(s,t,size,k='ink',w='regular',lines=1)=>{const x=s.addText(String(t));x.font=Font[w+'SystemFont'](size);x.textColor=wc(k);x.lineLimit=lines;return x};
const wrow=(s,gap=0)=>{const r=s.addStack();r.layoutHorizontally();r.centerAlignContent();r.spacing=gap;return r};
const wcol=(s,gap=0)=>{const r=s.addStack();r.layoutVertically();r.spacing=gap;return r};
const canvas=(w,h)=>{const c=new DrawContext();c.size=new Size(w,h);c.opaque=false;c.respectScreenScale=true;return c};
const wpct=p=>p==null?'–':p+' %';
/* Text in einem Kästchen senkrecht mittig, drawTextInRect beginnt sonst oben */
function boxText(c,t,x,y,w,h,size,k,bold){c.setFont(Font[(bold?'bold':'regular')+'SystemFont'](size));c.setTextColor(wc(k));c.setTextAlignedCenter();c.drawTextInRect(t,new Rect(x,y+(h-size*1.2)/2,w,size*1.3))}
function ring(p,d,size,lw=6){const c=canvas(d,d),r=d/2-4,at=a=>new Point(d/2+r*Math.sin(a),d/2-r*Math.cos(a)),arc=(to,k)=>{const q=new Path();q.move(at(0));const n=Math.max(2,Math.ceil(to*72));for(let i=1;i<=n;i++)q.addLine(at(to*2*Math.PI*i/n));c.addPath(q);c.setStrokeColor(wc(k));c.setLineWidth(lw);c.strokePath()};
  arc(1,'line');if(p)arc(p/100,'acc');boxText(c,wpct(p),0,0,d,d,size,'ink',true);return c.getImage()}
function strip(p,w){const c=canvas(w,6),b=(x,k)=>{const q=new Path();q.addRoundedRect(new Rect(0,0,x,6),3,3);c.addPath(q);c.setFillColor(wc(k));c.fillPath()};b(w,'line');if(p)b(Math.max(6,w*p/100),'acc');return c.getImage()}
const pic=(s,img,w,h)=>{const i=s.addImage(img);i.imageSize=new Size(w,h);return i};
/* Feste Spalte am rechten Rand, damit lange Namen links sie nicht verdrängen */
const wright=(r,w,t,size,k,g)=>{r.addSpacer();const c=r.addStack();c.layoutHorizontally();c.size=new Size(w,0);c.addSpacer();wt(c,t,size,k,g)};
const short=d=>{const n=diff(d,today());return n===0?'Heute':n===1?'Gestern':fd(d,{weekday:'short'}).replace('.','')+' '+P(d).getDate()+'.'+(P(d).getMonth()+1)+'.'};
const near=d=>diff(today(),d)===1?'Morgen':short(d);
/* Kante des kleinen und Breite des großen Widgets in Punkten, je nach Bildschirm. Unbekannte Größen bekommen den nächstkleineren Wert. */
const dim=()=>{const z=Device.screenSize(),a=Math.min(z.width,z.height),b=Math.max(z.width,z.height);return a>=428?[170,364]:a>=414?b>=896?[169,360]:[157,348]:a>=390?[158,338]:a>=375?b>=812?[155,329]:[148,321]:[141,292]};

function wSmall(w){w.setPadding(12,12,10,12);const t=today(),m=t.slice(0,7),first=m+'-01',K=dim()[0],D=(K-26)/7,W=Math.round(D*7);
  const h=wrow(w);wt(h,fd(t,{month:'long'}),14,'ink','bold');h.addSpacer();w.addSpacer(5);
  const days=[];for(let d=mon(first);d.slice(0,7)<=m||dow(d);d=add(d,1))days.push(d);
  const rows=days.length/7,R=Math.min(D,(K-60)/rows),H=Math.round(13+rows*R),c=canvas(W,H);
  DAYS.forEach((n,i)=>boxText(c,n[0],i*D,0,D,11,9,'mut'));
  days.forEach((d,i)=>{if(d.slice(0,7)!==m)return;const k=dayKind(d),x=i%7*D,y=13+Math.floor(i/7)*R,s=R-(rows>5?1.2:2.5),box=new Rect(x+(D-s)/2,y+(R-s)/2,s,s),now=d===t;
    if(k==='done'||k==='race'){c.setFillColor(wc(k==='race'?'ink':'acc'));c.fillEllipse(box)}
    else if(k!=='free'){c.setStrokeColor(wc(k==='missed'?'mut':'acc'));c.setLineWidth(1.4);c.strokeEllipse(box)}
    boxText(c,String(P(d).getDate()),x,y,D,R,rows>5?9:10,k==='done'||k==='race'?'on':k==='free'&&!now?'mut':'ink',now||k==='race');
    if(now){c.setFillColor(wc(k==='done'||k==='race'?'on':'ink'));c.fillRect(new Rect(x+D/2-4,y+R/2+(rows>5?4.6:5.2),8,1.2))}});
  pic(w,c.getImage(),W,H);w.addSpacer()}

/* Nächste Einheit in Klein, gleicher Inhalt wie in Mittel */
function wUnit(w){w.setPadding(12,12,12,12);const u=nextUnit(),K=dim()[0]-24;
  if(!u){wt(w,'Nächste Einheit',12,'acc','semibold');w.addSpacer(6);wt(w,plan()?'Nichts mehr offen':'Noch kein Plan',16,'ink','bold',2);w.addSpacer();return}
  const r=readyFor(u),h=wrow(w),a=wcol(h,1);a.size=new Size(K-50,0);wt(a,near(u.date),13,'acc','semibold').minimumScaleFactor=.8;wt(a,KIND[u.kind],12,'mut');h.addSpacer();pic(h,ring(r.pct,44,10,4),44,44);
  w.addSpacer(5);wt(w,uname(u),uname(u).length>14?14:16,'ink','bold').minimumScaleFactor=.75;
  const facts=[pos(u.km)&&f(u.km)+' km',pos(u.elev)&&f(u.elev,0)+' Hm',pos(u.min)&&f(u.min,0)+' min'].filter(Boolean).join(', ');if(facts){w.addSpacer(2);wt(w,facts,12,'ink','medium').minimumScaleFactor=.8}
  const t=u.kind==='kraft'&&u.exs?.length?udescW(u):u.goal||'Kein Ziel eingetragen';w.addSpacer(2);wt(w,t,11,'mut','regular',dim()[0]<150?2:3);w.addSpacer()}

function wMedium(w){w.setPadding(14,16,14,16);const u=nextUnit();
  if(!u){wt(w,'Nächste Einheit',12,'mut','semibold');w.addSpacer(6);wt(w,plan()?'Nichts mehr offen':'Noch kein Plan',20,'ink','bold');w.addSpacer(4);wt(w,plan()?'Im Plan steht keine offene Einheit mehr.':'Leg in der App unter „Plan“ einen Trainingsplan an.',13,'mut','regular',2);w.addSpacer();return}
  const r=readyFor(u),row=w.addStack();row.layoutHorizontally();row.spacing=14;
  const a=wcol(row,3);wt(a,near(u.date)+', '+KIND[u.kind],12,'acc','semibold');wt(a,uname(u),20,'ink','bold').minimumScaleFactor=.75;
  const low=dim()[0]<158,lv='Belastung etwa '+level(r.load),kr=u.kind==='kraft',facts=[u.kind==='lauf'&&u.title&&u.type,pos(u.km)&&f(u.km)+' km',pos(u.elev)&&f(u.elev,0)+' Hm',pos(u.min)&&f(u.min,0)+' min',kr&&lv].filter(Boolean).join(', ');if(facts)wt(a,facts,13,'ink','medium').minimumScaleFactor=.8;
  if(u.kind==='kraft'){const x=u.exs||[];const n=x.length>3||(x.length>2&&u.goal)?2:3,more=x.length-n,span=q=>pos(q.reps)||(/^\d+(–\d+)?( s\b)?/.exec(q.note||'')||[])[0];for(const q of x.slice(0,n))wt(a,exn(q.ex)+(pos(q.sets)?' '+q.sets+(span(q)?' × '+span(q):' Sätze'):'')+(pos(q.kg)?', '+f(q.kg)+' kg':''),13).minimumScaleFactor=.8;const l=[more>0&&`und ${more} weitere`,u.goal].filter(Boolean).join('. ');if(l)wt(a,l,13,'mut','regular',low||!u.goal?1:2);if(!x.length)wt(a,'Noch keine Übungen geplant',13,'mut')}
  else wt(a,u.goal?'Ziel: '+u.goal:'Kein Ziel eingetragen',13,u.goal?'ink':'mut','regular',facts?2:3);
  a.addSpacer();if(!kr)wt(a,lv,12,'mut');
  row.addSpacer();const b=wcol(row,4);b.size=new Size(76,0);pic(b,ring(r.pct,76,18),76,76);const l=wrow(b);l.addSpacer();wt(l,'bereit',12,'mut');l.addSpacer();b.addSpacer()}

function wLarge(w){w.setPadding(16,16,14,16);const R=race(),rd=ready1(),u=nextUnit(),ru=u&&readyFor(u),k=course(),x=entries(),W=dim()[1]-32;
  const h=wrow(w,8);wt(h,R?R.e.name:'Kein Wettkampf eingetragen',18,'ink','bold').minimumScaleFactor=.8;R?wright(h,80,R.days===0?'heute':R.days===1?'morgen':`${R.days} Tage`,18,'acc','bold'):h.addSpacer();
  w.addSpacer(6);const s=wrow(w);pic(s,strip(R?R.time:0,W),W,6);s.addSpacer();w.addSpacer(4);
  wt(w,[R&&`${R.time} % der Zeit vorbei`,k&&`Vorbereitung ${k.pct} %, ${k.text}`].filter(Boolean).join('. ')||(R?'':'In der App unter „Kalender“ eintragen'),12,'mut').minimumScaleFactor=.8;
  w.addSpacer();const g=wrow(w);[['Heute bereit',rd.pct],['Nächste Einheit',ru?ru.pct:null],['Wettkampf',R?R.pct:null]].forEach(([n,p],i)=>{if(i)g.addSpacer();const c=wcol(g,4);c.size=new Size(94,0);const a=wrow(c);a.addSpacer();pic(a,ring(p,62,15),62,62);a.addSpacer();const b=wrow(c);b.addSpacer();wt(b,n,12,'mut');b.addSpacer()});
  const B=body(),bt=B&&[B.sleep&&'Schlaf '+sleepText(B.sleep),(B.bb??B.bbMax)!=null&&'Body Battery '+(B.bb??B.bbMax),B.hrv&&'HRV '+B.hrv].filter(Boolean).join(', ');if(bt){w.addSpacer();wt(w,(B.date===today()?'':'Gestern: ')+bt,13,'ink','medium').minimumScaleFactor=.75}
  w.addSpacer();wt(w,'Nächste Einheit',12,'acc','semibold');w.addSpacer(2);
  if(u){const r=wrow(w,8);wt(r,uname(u),15,'ink','semibold');wright(r,78,near(u.date),13,'mut');const d=udescW(u);if(d)wt(w,d,13,'mut')}else wt(w,plan()?'Nichts mehr offen':'Noch kein Plan',15,'mut');
  w.addSpacer();wt(w,'Letzte Einheiten',12,'acc','semibold');w.addSpacer(2);
  if(!x.length)wt(w,'Noch nichts eingetragen',15,'mut');
  x.slice(0,3).forEach((q,i)=>{if(i)w.addSpacer(3);const r=wrow(w,6);const a=r.addStack();a.layoutHorizontally();a.size=new Size(58,0);wt(a,short(q.e.date),13,'mut');a.addSpacer();wt(r,ename(q)+(q.c==='runs'?', '+f(q.e.km)+' km':''),13,'ink','medium');wright(r,64,level(q.v),13,i?'mut':'acc','semibold')})}
const udescW=u=>u.kind==='kraft'?(u.exs||[]).map(x=>exn(x.ex)).join(', '):[pos(u.km)&&f(u.km)+' km',pos(u.elev)&&f(u.elev,0)+' Hm',pos(u.min)&&f(u.min,0)+' min',u.goal].filter(Boolean).join(', ');

/* Apple-Kalender: überträgt Plan und Wettkämpfe in den Kalender „Training“. Fasst nur Termine mit eigener Kennung in den Notizen an.
   Eine von Hand gesetzte Uhrzeit bleibt. */
const CALNAME='Training',CALTAG='Trainings-App-Kennung: ';
function calWant(){const M=new Map();
  for(const e of S.events)M.set('w_'+e.id,{title:'Wettkampf: '+e.name,date:e.date,days:e.days||1,notes:evsubW(e)});
  for(const u of unitsOf()){const s=ustat(u);if(s==='ausgelassen'||(u.type==='Wettkampf'&&evOn(u.date).length))continue;
    M.set('u_'+u.id,{title:(s==='erledigt'?'✓ ':'')+uname(u)+(pos(u.km)?', '+f(u.km)+' km':''),date:u.date,days:1,notes:[[pos(u.elev)&&f(u.elev,0)+' Hm',pos(u.min)&&f(u.min,0)+' min'].filter(Boolean).join(', '),u.goal,...(u.exs||[]).map(x=>exn(x.ex)+(xtext(x)?': '+xtext(x):''))].filter(Boolean).join('\n')})}
  return M}
const evsubW=e=>[pos(e.km)&&f(e.km)+' km',pos(e.elev)&&f(e.elev,0)+' Hm',e.goal&&'Ziel: '+e.goal].filter(Boolean).join(', ');
async function calSync(){
  const cal=(await Calendar.forEvents()).find(c=>c.title.trim().toLowerCase()===CALNAME.toLowerCase()&&c.allowsContentModifications);
  if(!cal)throw Error(`Es gibt noch keinen Kalender „${CALNAME}“. Leg ihn in der Kalender-App an: unten auf „Kalender“, dann „Kalender hinzufügen“.`);
  const t=today(),want=calWant(),seen=new Set(),n={neu:0,akt:0,weg:0};
  const at=(d,h)=>{const x=P(d);x.setHours(h);return x};
  for(const ev of await CalendarEvent.between(P(add(t,-400)),P(add(t,900)),[cal])){
    const id=(ev.notes||'').split(CALTAG)[1]?.trim().split(/\s/)[0];if(!id)continue;
    const w=want.get(id),day=D0(ev.startDate);
    /* Vergangenes bleibt stehen, wenn es den Eintrag im Plan nicht mehr gibt */
    if(!w||seen.has(id)){if(seen.has(id)||day>=t||get('units',id.slice(2))){ev.remove();n.weg++}continue}
    seen.add(id);const notes=(w.notes+'\n\n'+CALTAG+id).trim();let ch=false;
    if(ev.title!==w.title){ev.title=w.title;ch=true}
    if((ev.notes||'').trim()!==notes){ev.notes=notes;ch=true}
    if(ev.isAllDay){if(day!==w.date||D0(ev.endDate)!==add(w.date,w.days-1)){ev.startDate=at(w.date,0);ev.endDate=at(add(w.date,w.days-1),20);ch=true}}
    else if(day!==w.date){const a=ev.startDate,len=ev.endDate-a,x=P(w.date);x.setHours(a.getHours(),a.getMinutes());ev.startDate=x;ev.endDate=new Date(x.getTime()+len);ch=true}
    if(ch){ev.save();n.akt++}}
  for(const[id,w]of want){if(seen.has(id)||w.date<add(t,-400)||w.date>add(t,890))continue;const ev=new CalendarEvent();ev.title=w.title;ev.notes=(w.notes+'\n\n'+CALTAG+id).trim();ev.calendar=cal;ev.isAllDay=true;ev.startDate=at(w.date,0);ev.endDate=at(add(w.date,w.days-1),20);ev.save();n.neu++}
  return`Kalender „${CALNAME}“ ist aktuell: ${n.neu} neu, ${n.akt} geändert, ${n.weg} entfernt.`}
/* Nach dem ersten Lauf von Hand hält das große Widget den Kalender aktuell. Nur eins, damit nichts doppelt entsteht. */
const calFlag=()=>{const fm=FileManager.local();return[fm,fm.joinPath(fm.documentsDirectory(),'trainingstracker-widget-kalender')]};
async function calAuto(){try{const[fm,p]=calFlag();if(fm.fileExists(p))await calSync()}catch(e){}}

/* backup und runs sind die Dateien aus dem privaten Repository, als Text */
function widgetFor(family,backup,runs,kind=args.widgetParameter){
  const small=String(kind||'').trim().toLowerCase().startsWith('einheit')?wUnit:wSmall;
  const d=readBackup(backup).data;for(const c of COL)setCol(c,d[c]);
  if(runs){let l=null;try{l=JSON.parse(runs)}catch(e){}if(Array.isArray(l))for(const[c,id,v]of mergeRuns(l).ops)setCol(c,[...S[c].filter(q=>q.id!==id),...(v?[{...v,id}]:[])])}
  if(family==='kalender')return calSync().then(x=>{const[fm,p]=calFlag();fm.writeString(p,'an');return x});
  /* Ab hier asynchron. Fehler müssen hier enden, das eingefügte Skript fängt sie nicht mehr. */
  return Promise.all([loadBody(),family==='large'&&config.runsInWidget?calAuto():0]).then(([l])=>{setBody(l);const w=new ListWidget();w.backgroundColor=wc('bg');({small,medium:wMedium}[family]||wLarge)(w);return w})
    .catch(e=>{const w=new ListWidget();w.backgroundColor=wc('bg');wt(w,'Anzeige fehlgeschlagen: '+(e.message||e),13,'ink','regular',5);return w})}
/* Körperwerte selbst laden, damit niemand das Skript neu einfügen muss. Ohne Netz gilt der letzte Stand, ohne Datei fehlen sie nur. */
async function loadBody(){const K='trainingstracker-widget-',fm=FileManager.local(),p=fm.joinPath(fm.documentsDirectory(),K+'health.json');
  try{const r=new Request(GH+encodeURIComponent(Keychain.get(K+'user'))+'/'+REPO+'/contents/data/health.json');r.headers={Authorization:'Bearer '+Keychain.get(K+'token'),Accept:'application/vnd.github.raw+json'};r.timeoutInterval=15;const t=await r.loadString();if(r.response.statusCode===200&&Array.isArray(JSON.parse(t))){fm.writeString(p,t);return JSON.parse(t)}}catch(e){}
  try{return fm.fileExists(p)?JSON.parse(fm.readString(p)):[]}catch(e){return[]}}
