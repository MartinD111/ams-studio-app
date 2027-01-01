import {fonts,bgStyles,lightings,layouts,calloutStyles,components,viewAt,folding,foldingAt,keys,isAnimatedFold,devices,slots,templates,project,shot,alternatives,hinged,motions,binding,length,locate,validate} from './model.mjs';
import {portfolio,brandPalettes} from './portfolio.mjs';
import {instructions,parseStory,attachStory} from './story.mjs';
import {draw,clearSources} from './scene.js';
const $=id=>document.getElementById(id);
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const node=(tag,html,cls)=>{let n=document.createElement(tag);n.innerHTML=html;if(cls)n.className=cls;return n};
const value=(id,fn,ev='change')=>$(id).addEventListener(ev,e=>fn(e.target.value));
const click=(id,fn)=>$(id).onclick=fn;
const items=(obj,current)=>Object.entries(obj).map(([v,n])=>'<option value="'+esc(v)+'" '+(current===v?'selected':'')+'>'+esc(n)+'</option>').join('');
const fmt=n=>(n/30).toLocaleString('sl-SI',{maximumFractionDigits:2})+' s';
const clock=n=>[Math.floor(n/1800),Math.floor(n/30)%60,n%30].map(k=>String(k).padStart(2,'0')).join(':');
let noticeTimer;
function notify(msg){
 if($('dialog').open){let el=$('modalError')||node('p','','warn');el.id='modalError';el.textContent=msg;$('modal').append(el);return}
 clearTimeout(noticeTimer);$('toast').hidden=false;$('toast').textContent=msg;noticeTimer=setTimeout(()=>$('toast').hidden=true,5600)
}
window.onunhandledrejection=e=>notify(e.reason?.message||'Prišlo je do napake.');
async function api(url,data){
 const r=await fetch('/api/'+url,data===undefined?{}:{method:'POST',body:data});
 const v=await r.json();if(!r.ok)throw Error(v.error||'Napaka pri pripravi datoteke.');return v
}
const {providers={},blender,media,active,output,data:mediaPath}=await api('media');
let p=project('showreel'),index=0,frame=0,tab='shot',playing=false,busy=false,pending=false,job=active,playStart=0;
const audio=new Audio(),key='ams-project-v1',canvas=$('canvas'),clientId=crypto.randomUUID();
let recovered=false,syncTimer=null;
try{let x=localStorage.getItem(key);if(x)p=validate(JSON.parse(x),media)}catch{recovered=true}
function scheduleProjectSync(){
 clearTimeout(syncTimer);
 syncTimer=setTimeout(()=>{
  fetch('/api/project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p,clientId})}).catch(()=>{})
 },600)
}
if(typeof EventSource!=='undefined'){
 const es=new EventSource('/api/events');
 es.addEventListener('project',e=>{
  try{
   const msg=JSON.parse(e.data);
   if(!msg?.p||msg.clientId===clientId)return;
   const next=validate(msg.p,media);
   stop();p=next;snapshot=JSON.stringify(p);lastSave=Date.now();undoStack.length=0;redoStack.length=0;
   index=0;frame=0;clearSources();rebuild();
   notify('Projekt posodobljen'+(msg.source==='antigravity'?' (Antigravity)':''))
  }catch{}
 });
 es.addEventListener('media',e=>{
  try{
   const msg=JSON.parse(e.data);
   if(!msg?.media)return;
   for(const k of Object.keys(media))if(!Object.hasOwn(msg.media,k))delete media[k];
   Object.assign(media,msg.media);
   library();inspector()
  }catch{}
 })
}
const current=()=>p.shots[index],start=i=>p.shots.slice(0,i).reduce((a,s)=>a+s.frames,0);
const sources=filter=>Object.fromEntries(Object.values(media).filter(filter).map(m=>[m.id,m.name]));
let snapshot=JSON.stringify(p),lastSave=0;
const undoStack=[],redoStack=[];
function historyButtons(){
 $('undo').disabled=!undoStack.length;$('redo').disabled=!redoStack.length
}
function travel(from,to){
 if(!from.length)return;
 stop();to.push({snapshot,index,frame});
 const entry=from.pop();snapshot=entry.snapshot;p=JSON.parse(snapshot);index=entry.index;frame=entry.frame;lastSave=0;
 clearSources();$('name').value=p.name;move(frame,true);formats();save()
}
click('undo',()=>travel(undoStack,redoStack));click('redo',()=>travel(redoStack,undoStack));
function save(){
 const json=JSON.stringify(p),now=Date.now();
 if(json!==snapshot){
  if(now-lastSave>380||!undoStack.length||redoStack.length){
   undoStack.push({snapshot,index,frame});if(undoStack.length>60)undoStack.shift()
  }
  snapshot=json;lastSave=now;redoStack.length=0
 }
 historyButtons();
 try{localStorage.setItem(key,JSON.stringify(p));$('autosave').textContent='Shranjeno lokalno'}catch{$('autosave').textContent='Shrani projekt JSON'}
 scheduleProjectSync()
}
function dimensions(){
 let vert=p.format==='9:16';
 if(canvas.width!==(vert?540:960)){canvas.width=vert?540:960;canvas.height=vert?960:540}
 fit()
}
function fit(){
 let a=$('stage').getBoundingClientRect();canvas.className=(a.width-36)/a.height>canvas.width/canvas.height?'tall':'wide';
 canvas.classList.toggle('checker',!!p.alpha&&p.alpha!=='off')
}
new ResizeObserver(fit).observe($('stage'));
async function refresh(){
 if(busy){pending=true;return}
 busy=true;
 try{
  do{
   pending=false;dimensions();
   const here=locate(p,frame);
   await draw(canvas,p,media,here.index,here.frame)
  }while(pending)
 }catch(e){stop();notify(e.message)}finally{busy=false}
}
function move(n,force=false){
 frame=Math.max(0,Math.min(length(p)-1,Math.floor(n)));
 let a=locate(p,frame);
 if(a.index!==index||force){index=a.index;actor='';timeline();inspector()}
 syncView();updateFoldState();$('seek').value=frame;$('clock').textContent=clock(frame)+' / '+clock(length(p));refresh()
}
function stop(){playing=false;audio.pause();$('play').textContent='▶';$('play').setAttribute('aria-label','Predvajaj')}
function tick(){
 if(!playing)return;
 let next=Math.floor((performance.now()-playStart)*.03);
 if(next>=length(p)){stop();move(length(p)-1);return}
 if(next!==frame)move(next);
 requestAnimationFrame(tick)
}
function play(){
 if(playing)return stop();
 if(frame>=length(p)-1)move(0);
 if(p.audio&&frame/30<media[p.audio].duration){audio.src=media[p.audio].url;audio.currentTime=frame/30;audio.volume=p.volume;audio.play().catch(()=>{})}
 playing=true;playStart=performance.now()-frame*1000/30;$('play').textContent='Ⅱ';$('play').setAttribute('aria-label','Premor');tick()
}
function select(i){stop();move(start(i),true)}
function update(){save();refresh()}
function rebuild(){stop();$('name').value=p.name;index=Math.max(0,Math.min(index,p.shots.length-1));frame=start(index);select(index);formats();save()}
function formats(){$('alpha').setAttribute('aria-pressed',String(!!p.alpha&&p.alpha!=='off'));document.querySelectorAll('[data-format]').forEach(n=>n.classList.toggle('selected',n.dataset.format===p.format))}
function icon(type){
 type=({watchG:'watchR',galaxybook:'laptop',googlebook:'laptop',iphoneFold:'fold',ultra:'fold'})[type]||type;
 const path={
  phone:'M11 3h10q2 0 2 2v22q0 2-2 2H11q-2 0-2-2V5q0-2 2-2Z M14 6h4',
  watchR:'M11 8V2h10v6m0 16v6H11v-6 M26 16a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  watchS:'M11 7V2h10v5m0 18v5H11v-5M10 7h12q3 0 3 3v12q0 3-3 3H10q-3 0-3-3V10q0-3 3-3Z',
  fold:'M3 4l13 3 13-3v23l-13 2-13-2Z M16 7v22',flip:'M8 16l2-13h12l2 13v13H8Z M8 16h16',
  tri:'M2 5l9 2 10-2 9 2v20l-9-2-10 2-9-2Z M11 7v20 M21 5v20',
  laptop:'M4 23V6h24v17M1 24h30l-3 3H4Z',monitor:'M2 5h28v18H2Z M16 23v5m-6 0h12',
  tablet:'M6 3h20v26H6Z',web:'M2 5h28v22H2Z M2 10h28',pair:'M4 3h13v26H4Z M30 19a6 6 0 1 1-12 0 6 6 0 1 1 12 0'
 }[type]||(['duo','family'].includes(type)?'M2 5h20v17H2Z M23 12h7v16h-7Z':'M2 6h28v20H2Z');
 return '<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+path+'"/></svg>'
}
const thumbCache=new Map(),thumbCanvas=document.createElement('canvas');
let thumbTimer=null;
const thumbSig=s=>JSON.stringify([s.type,s.motion,s.title,s.layout,s.screens,s.callouts,s.tap,p.bg,p.bgStyle,p.accent,p.format,p.font,p.alpha,p.presentation]);
function scheduleThumbs(){
 clearTimeout(thumbTimer);
 thumbTimer=setTimeout(renderNextThumb,140)
}
async function renderNextThumb(){
 if(playing||busy){scheduleThumbs();return}
 const missing=p.shots.findIndex((s,i)=>{
  const sig=thumbSig(s),el=$('clips').children[i];
  return el&&!thumbCache.has(sig)
 });
 if(missing<0)return;
 busy=true;
 try{
  const s=p.shots[missing],sig=thumbSig(s),vert=p.format==='9:16';
  thumbCanvas.width=vert?72:128;thumbCanvas.height=vert?128:72;
  await draw(thumbCanvas,p,media,missing,Math.floor(s.frames*0.55));
  const url=thumbCanvas.toDataURL('image/jpeg',0.72);
  if(thumbCache.size>120)thumbCache.delete(thumbCache.keys().next().value);
  thumbCache.set(sig,url);
  const btn=$('clips').children[missing],holder=btn?.querySelector('.clipVisual');
  if(holder&&btn.dataset.sig===sig){
   holder.innerHTML='<img class="clipThumb" alt="" src="'+url+'">'
  }
  // Restore live stage frame cleanly
  dimensions();
  const here=locate(p,frame);
  await draw(canvas,p,media,here.index,here.frame)
 }catch{}finally{busy=false}
 if(pending)refresh();
 else scheduleThumbs()
}
function timeline(){
 $('duration').textContent=fmt(length(p));$('seek').max=length(p)-1;
 $('left').disabled=index===0;$('right').disabled=index===p.shots.length-1;$('remove').disabled=p.shots.length===1;
 $('clips').replaceChildren(...p.shots.map((s,i)=>{
  const sig=thumbSig(s),cached=thumbCache.get(sig);
  const visual='<span class="clipVisual">'+(cached?'<img class="clipThumb" alt="" src="'+cached+'">':icon(s.type))+'</span>';
  let b=node('button','<div class="row">'+String(i+1).padStart(2,'0')+'<span class="grow"></span><span class="clipDur">'+fmt(s.frames)+'</span></div>'+visual+'<b>'+esc(devices[s.type][0])+'</b><span class="clipMotion">'+esc(motions[s.motion])+'</span><span class="clipEdge" title="Povleci rob za trajanje"></span>',i===index?'selected':'');
  b.dataset.sig=sig;
  b.draggable=true;
  b.ondragstart=e=>{e.dataTransfer.setData('application/x-ams-shot',String(i));e.dataTransfer.effectAllowed='move'};
  b.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-ams-shot')){e.preventDefault();b.classList.add('dragOver')}};
  b.ondragleave=()=>b.classList.remove('dragOver');
  b.ondrop=e=>{
   b.classList.remove('dragOver');
   const from=e.dataTransfer.getData('application/x-ams-shot');
   if(from==='')return;
   e.preventDefault();const src=+from;
   if(Number.isInteger(src)&&src!==i&&p.shots[src]){
    edit(()=>{const [moved]=p.shots.splice(src,1);p.shots.splice(i,0,moved);index=i})
   }
  };
  const edge=b.querySelector('.clipEdge');
  edge.onpointerdown=e=>{
   e.stopPropagation();e.preventDefault();stop();
   b.draggable=false;edge.setPointerCapture(e.pointerId);
   const startX=e.clientX,origFrames=s.frames;
   const onMove=ev=>{
    const deltaFrames=Math.round((ev.clientX-startX)*1.2);
    s.frames=Math.max(15,Math.min(3600,origFrames+deltaFrames));
    b.querySelector('.clipDur').textContent=fmt(s.frames);
    $('duration').textContent=fmt(length(p));
    if(i===index&&$('seconds'))$('seconds').value=(s.frames/30).toFixed(1)
   };
   const onUp=()=>{
    edge.removeEventListener('pointermove',onMove);
    edge.removeEventListener('pointerup',onUp);
    edge.removeEventListener('lostpointercapture',onUp);
    b.draggable=true;timeline();save()
   };
   edge.addEventListener('pointermove',onMove);
   edge.addEventListener('pointerup',onUp);
   edge.addEventListener('lostpointercapture',onUp)
  };
  b.onclick=()=>select(i);return b
 }));
 const box=$('clips'),n=box.children[index],x=n.getBoundingClientRect(),r=box.getBoundingClientRect();
 if(x.left<r.left)box.scrollLeft+=x.left-r.left-4;if(x.right>r.right)box.scrollLeft+=x.right-r.right+4;
 scheduleThumbs()
}
function edit(action){
 stop();lastSave=0;action();rebuild()
}
function insert(s){
 if(p.shots.length>=60)return notify('Največ 60 kadrov.');
 edit(()=>p.shots.splice(++index,0,s))
}
function swap(dir){edit(()=>{const a=p.shots.splice(index,1)[0];index+=dir;p.shots.splice(index,0,a)})}
function applyMedia(id,slot){
 const m=media[id],s=current();
 if(!m)return;
 if(m.kind==='audio'){p.audio=id;tab='sound'}
 else{
  const keys=devices[s.type][1],k=slot||keys.find(k=>!s.screens[k]?.id)||keys[0];
  s.screens[k]=binding(id);tab='shot'
 }
 stop();clearSources();inspector();move(start(index));save()
}
function library(){
 $('mediaCount').textContent=Object.keys(media).length;
 $('media').replaceChildren(...Object.values(media).sort((a,b)=>b.created-a.created).map(m=>{
  let thumb=m.kind==='video'?'<video preload="metadata" muted src="'+m.url+'#t=0.01"></video>':m.kind==='image'?'<img src="'+m.url+'" alt="">':'<div class="music">♫</div>';
  let row=node('div','','mediaItem');
  let b=node('button',thumb+'<span>'+esc(m.name)+'<small>'+(m.width?m.width+' × '+m.height+' ':'')+(m.duration?m.duration.toFixed(1)+' s':'')+'</small></span>','mediaSelect');
  b.draggable=true;b.title='Uporabi '+m.name;b.ondragstart=e=>e.dataTransfer.setData('text/plain',m.id);b.onclick=()=>applyMedia(m.id);
  let del=node('button','×','mediaDel');del.title='Izbriši '+m.name;del.setAttribute('aria-label','Izbriši '+m.name);
  del.onclick=async e=>{
   e.stopPropagation();
   if(!confirm('Izbrišem medij »'+m.name+'« iz knjižnice?'))return;
   const r=await fetch('/api/media/'+m.id,{method:'DELETE'});
   const v=await r.json();if(!r.ok)return notify(v.error||'Brisanje ni uspelo.');
   delete media[m.id];
   if(p.logo===m.id)p.logo='';
   if(p.audio===m.id)p.audio='';
   for(const s of p.shots)for(const k of Object.keys(s.screens))if(s.screens[k]?.id===m.id)delete s.screens[k];
   clearSources();library();inspector();update()
  };
  row.append(b,del);return row
 }));
}
async function upload(files,slot){
 const i=index;
 let uploaded=[],failed=[];
 for(let file of files){
  $('uploadState').textContent='Pripravljam '+file.name+' …';
  try{
   if(file.size>2*1024**3)throw Error('Največ 2 GB na datoteko.');
   let m=await api('import?name='+encodeURIComponent(file.name),file);
   media[m.id]=m;uploaded.push(m.id);library()
  }catch(e){failed.push(file.name+' – '+e.message)}
 }
 $('uploadState').textContent=failed.join(' · ')||(uploaded.length?'Klikni medij ali ga povleci na zaslon.':'');
 if(i===index&&uploaded.length===1&&slot&&devices[current().type][1].includes(slot))applyMedia(uploaded[0],slot);
 else inspector()
}
function dropzone(el,slot){
 el.ondragover=e=>{e.preventDefault();el.classList.add('over')};
 el.ondragleave=()=>el.classList.remove('over');
 el.ondrop=e=>{e.preventDefault();el.classList.remove('over');if(e.dataTransfer.files.length)upload(e.dataTransfer.files,slot);else applyMedia(e.dataTransfer.getData('text/plain'),slot)}
}
function slider(id,label,n,min,max,step=1,unit=''){
 return '<label>'+label+' <span id="'+id+'Val">'+n+unit+'</span><input id="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+n+'"></label>'
}
function bindRange(id,fn,unit=''){
 value(id,v=>{$(id+'Val').textContent=v+unit;fn(Number(v));update()},'input')
}
function slotUI(k,s){
 const b=s.screens[k]||binding(),m=media[b.id],[name,w,h]=slots[k];
 const el=node('div','<small>'+w+' × '+h+'</small><strong>'+name+'</strong><select aria-label="'+name+'" id="source'+k+'">'+items({'':'Vzorec · Sled',...sources(m=>m.kind!=='audio')},b.id)+'</select>','slot');
 if(m){
  el.innerHTML+='<div class="dual"><label>Prikaz<select id="fit'+k+'">'+items({contain:'Prilagodi',cover:'Zapolni'},b.fit)+'</select></label>'+
   (m.kind==='video'?'<label>Ko se konča<select id="end'+k+'">'+items({hold:'Zadrži',loop:'Ponovi'},b.end)+'</select></label>':'')+'</div>'+
   (m.kind==='video'?'<label>Začetek vira (s)<input id="offset'+k+'" type="number" step="0.1" min="0" max="'+(m.frames-1)/30+'" value="'+b.offset+'"></label>':'')+
   (m.kind==='video'&&b.offset*30+s.frames>m.frames?'<p class="hint warn">Vir je krajši od kadra.</p>':'')+
   (b.fit==='cover'?'<details><summary>Položaj izreza</summary>'+slider('x'+k,'Vodoravno',Math.round(b.x*100),0,100)+slider('y'+k,'Navpično',Math.round(b.y*100),0,100)+'</details>':'');
 }else el.innerHTML+='<p class="hint">Povleci posnetek sem ali izberi medij.</p>';
 $('inspector').append(el);dropzone(el,k);
 value('source'+k,id=>{if(id)applyMedia(id,k);else{delete s.screens[k];inspector();update()}});
 if(!m)return;
 value('fit'+k,v=>{b.fit=v;inspector();update()});
 if(m.kind==='video'){
  value('end'+k,v=>{b.end=v;update()});
  value('offset'+k,v=>{b.offset=Math.max(0,Math.min((m.frames-1)/30,+v||0));inspector();update()})
 }
 if(b.fit==='cover')for(let axis of ['x','y'])bindRange(axis+k,n=>b[axis]=n/100)
}
let actor='';
function target(write=false){
 const s=current();
 if(!actor||!components(s.type).includes(actor))return s;
 const initial={angle:0,zoom:1};
 if(write)(s.parts??={})[actor]??=initial;
 return s.parts?.[actor]||initial
}
const axes=['angle','pitch','zoom','roll','panX','panY'];
const ranges=[[-720,720],[-180,180],[.1,4],[-360,360],[-100,100],[-100,100]];
const unit=k=>k==='zoom'||k.startsWith('pan')?'%':'°';
const localTime=()=> (frame-start(index))/(current().frames-1);
function applyPose(values,record=false){
 stop();
 const s=target(true),f=frame-start(index);
 const v=values.map((n,i)=>Math.min(ranges[i][1],Math.max(ranges[i][0],Math.round(n*100)/100)));
 if(record||s.viewKeys?.length){
  const next=(s.viewKeys||[]).filter(k=>Math.round(k[0]*(current().frames-1))!==f);
  if(next.length>=120)return notify('Največ 120 ključev pogleda.');
  next.push([localTime(),...v]);s.viewKeys=next.sort((a,b)=>a[0]-b[0])
 }else axes.forEach((k,i)=>s[k]=v[i]);
 syncView();update()
}
function cameraControls(s){
 const details=$('zoom').closest('details');
 details.append(node('div','<div id="viewList"></div><div class="row"><button id="viewAdd">＋ Ključ pogleda</button><button id="viewDelete">Odstrani</button></div><p class="hint">Po prvem ključu vsak premik shrani položaj pri kazalcu. Za popoln ročni nadzor izberi Mirovanje. Ključi se pri drugih gibih prištejejo animaciji.</p>','foldControl'));
 click('viewAdd',()=>applyPose(viewAt(target(),localTime()),true));
 click('viewDelete',()=>{
  stop();const view=target(true);view.viewKeys=(view.viewKeys||[]).filter(k=>Math.round(k[0]*(current().frames-1))!==frame-start(index));syncView();update()
 });
 for(const [i,k] of axes.entries())value(k,v=>{
  const vals=viewAt(target(),localTime());vals[i]=+v/(k==='zoom'?100:1);applyPose(vals)
 },'input');
 syncView()
}
function syncView(){
 const s=target(),f=frame-start(index),vals=viewAt(target(),localTime());
 const atKey=!!s.viewKeys?.some(k=>Math.round(k[0]*(current().frames-1))===f);
 $('poseKey').classList.toggle('current',atKey);
 $('poseKey').textContent=atKey?'◆ Ključ':'＋ Ključ';
 if(!$('viewAdd'))return;
 $('viewDelete').disabled=!atKey;
 const list=$('viewList'),signature=JSON.stringify((s.viewKeys||[]).map(k=>k[0]));
 if(list.dataset.times!==signature){
  list.dataset.times=signature;
  list.replaceChildren(...(s.viewKeys||[]).map(([time])=>{
   const n=Math.round(time*(current().frames-1)),b=node('button',fmt(n));b.dataset.frame=n;
   b.onclick=()=>{stop();move(start(index)+n)};return b
  }))
 }
 for(const b of list.children)b.classList.toggle('current',+b.dataset.frame===f);
 for(const [i,k] of axes.entries()){
  const n=Math.round(vals[i]*(k==='zoom'?100:1));$(k).value=n;$(k+'Val').textContent=n+unit(k)
 }
}
let tool='orbit',drag;
for(const button of document.querySelectorAll('[data-tool]'))button.onclick=()=>{
 tool=button.dataset.tool;canvas.dataset.tool=tool;
 for(const b of document.querySelectorAll('[data-tool].selected'))b.classList.remove('selected');
 button.classList.add('selected')
};
click('poseKey',()=>{applyPose(viewAt(target(),localTime()),true);if($('zoom'))$('zoom').closest('details').open=true});
click('resetPose',()=>applyPose([0,0,1,0,0,0]));
click('alpha',()=>{p.alpha=p.alpha&&p.alpha!=='off'?'off':'clean';formats();update()});
canvas.title='Povleci za zasuk • Shift za premik • Alt za nagib • kolešček za velikost';
canvas.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 stop();canvas.setPointerCapture(e.pointerId);
 drag={x:e.clientX,y:e.clientY,v:viewAt(target(),localTime()),mode:e.shiftKey?'pan':e.altKey?'roll':tool,id:e.pointerId};
};
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const rect=canvas.getBoundingClientRect(),dx=(e.clientX-drag.x)/rect.width,dy=(e.clientY-drag.y)/rect.height;
 const v=drag.v.slice();
 if(drag.mode==='pan'){v[4]+=100*dx;v[5]+=100*dy}
 else if(drag.mode==='roll')v[3]-=dx*360;
 else {v[0]+=dx*360;v[1]+=dy*180}
 applyPose(v)
};
canvas.onlostpointercapture=()=>drag=null;
canvas.addEventListener('wheel',e=>{
 e.preventDefault();const v=viewAt(target(),localTime());
 v[2]*=Math.exp(-Math.sign(e.deltaY)*.06);applyPose(v)
},{passive:false});
function foldControls(s,box){
 if(!hinged(s.type)||!isAnimatedFold(s.motion))return;
 const section=node('div','<h3>Animacija pregiba</h3><div class="row"><span id="foldState"></span><span class="grow"></span><button id="editFold">Uredi ključe</button></div>'+
 '<div id="foldKeys"></div><label>Potek giba<select id="timing">'+items({sine:'Sinusno · In Out Sine',smooth:'Mehko ustavljanje',linear:'Enakomerno'},s.ease||'sine')+'</select></label>'+
 '<div id="customControls"></div><p class="hint">0° pomeni zaprto in 180° odprto napravo. Klik na ključ prikaže izbrani trenutek. Ostrina pri gibu »Prenos ostrine« se izriše v Blenderju.</p>','foldControl');
 box.append(section);
 const points=keys(s);
 for(const [t,a] of points){
  const button=node('button','<b>'+Math.round(a)+'°</b><small>'+fmt(Math.round((s.frames-1)*t))+'</small>');
  button.onclick=()=>{stop();move(start(index)+Math.round((s.frames-1)*t))};$('foldKeys').append(button)
 }
 value('timing',v=>{s.ease=v;update();updateFoldState()});
 click('editFold',()=>{
  s.keys=structuredClone(points);s.overrideFold=true;inspector();update()
 });
 if(s.motion==='custom'||s.overrideFold){
  $('editFold').hidden=true;
  const local=frame-start(index);
  const i=points.findIndex(pair=>Math.round(pair[0]*(s.frames-1))===local);
  $('customControls').innerHTML=slider('foldDial','Kot pri kazalcu',Math.round(180*foldingAt(s,local/(s.frames-1))),0,180,1,'°')+
   '<div class="row"><button id="setKey">Shrani ključ</button><button id="dropKey">Odstrani ključ</button></div>';
  $('dropKey').disabled=i<0||points.length<=2;
  value('foldDial',v=>{$('foldDialVal').textContent=v+'°'},'input');
  click('setKey',()=>{
   stop();const f=frame-start(index),before=keys(s).filter(pair=>Math.round(pair[0]*(s.frames-1))!==f);
   if(before.length>=100)return notify('Največ 100 ključev v kadru.');
   s.keys=[...before,[f/(s.frames-1),+$('foldDial').value]].sort((a,b)=>a[0]-b[0]);inspector();update()
  });
  click('dropKey',()=>{
   stop();const k=keys(s).findIndex(pair=>Math.round(pair[0]*(s.frames-1))===frame-start(index));
   if(k>=0&&s.keys.length>2){s.keys.splice(k,1);inspector();update()}
  })
 }
 updateFoldState()
}
function updateFoldState(){
 if(!$('foldState'))return;
 const s=current(),f=frame-start(index);
 const angle=Math.round(foldingAt(s,f/(s.frames-1))*180);
 $('foldState').textContent=angle+'° · '+fmt(f);
 if($('foldDial')){
  $('foldDial').value=angle;$('foldDialVal').textContent=angle+'°';
  $('dropKey').disabled=keys(s).length<=2||!keys(s).some(k=>Math.round(k[0]*(s.frames-1))===f)
 }
}
function inspector(){
 const box=$('inspector'),s=current();
 document.querySelectorAll('[data-tab]').forEach(n=>n.classList.toggle('selected',tab===n.dataset.tab));
 if(tab==='design'){
  box.innerHTML='<h3>Vsi kadri</h3><label>Ime znamke<input id="brand" maxlength="40" value="'+esc(p.brand)+'"></label>'+
   '<label>Logotip namesto imena<select id="logo">'+items({'':'Brez logotipa',...sources(m=>m.kind==='image')},p.logo)+'</select></label><p class="hint">Za logotip uvozi sliko PNG s prosojnim ozadjem.</p>'+
   '<label>Pisava<select id="font">'+items(fonts,p.font||'modern')+'</select></label>'+
   '<label>Slog ozadja<select id="bgStyle">'+items(bgStyles,p.bgStyle||'radial')+'</select></label>'+
   '<label>Osvetlitev (Blender)<select id="lighting">'+items(lightings,p.lighting||'studio')+'</select></label>'+
   '<label><input id="motionBlur" type="checkbox" '+(p.motionBlur!==false?'checked':'')+'> Zameglitev gibanja (Motion Blur)</label>'+
   '<label><input id="presentation" type="checkbox" '+(p.presentation?'checked':'')+'> Studijski napisi in številke kadrov</label>'+
   '<label><input id="factory" type="checkbox" '+(p.factory!==false?'checked':'')+'> Izvorne barve modelov</label><div class="dual">'+Object.entries({bg:'Ozadje',accent:'Poudarek',metal:'Ohišje',strap:'Pašček'}).map(([k,n])=>'<label>'+n+'<input id="'+k+'" type="color" value="'+p[k]+'"></label>').join('')+'</div><div class="palette" id="palette"></div><p class="hint">Za poudarjene besede v naslovu uporabi zvezdice: npr. *Hitro* in jasno.</p>';
  $('presentation').onchange=()=>{p.presentation=$('presentation').checked;update()};
  $('motionBlur').onchange=()=>{p.motionBlur=$('motionBlur').checked;update()};
  $('factory').onchange=()=>{p.factory=$('factory').checked;update()};
  for(const k of ['brand','bg','metal','strap','accent','logo','font','bgStyle','lighting'])value(k,v=>{p[k]=v;if(k==='metal'||k==='strap'){p.factory=false;$('factory').checked=false}update()},'input');
  for(let pal of brandPalettes){
   const b=node('button','');b.style.background=pal.bg;b.style.borderColor=pal.accent;b.title=pal.name;
   b.onclick=()=>{Object.assign(p,{bg:pal.bg,accent:pal.accent,bgStyle:pal.bgStyle,lighting:pal.lighting,font:pal.font});inspector();update()};
   $('palette').append(b)
  }
  return
 }
 if(tab==='sound'){
  box.innerHTML='<h3>Skupna zvočna steza</h3><label>Vir zvoka<select id="audio">'+items({'':'Brez zvoka',...sources(m=>m.audio)},p.audio)+'</select></label>'+slider('volume','Glasnost',Math.round(p.volume*100),0,100,1,'%')+'<label><input id="sfx" type="checkbox" '+(p.sfx?'checked':'')+'> Studijski zvočni učinki (prehodi in dotiki)</label><p class="hint">Izberi uvoženo zvočno datoteko ali zvok enega videa. Zvočni učinki se ob izvozu samodejno zmešajo z glasbeno podlago ali govorom.</p>';
  value('audio',id=>{stop();p.audio=id;save()});bindRange('volume',n=>{p.volume=audio.volume=n/100},'%');
  $('sfx').onchange=()=>{p.sfx=$('sfx').checked;save()};
  return
 }
 const noHinge=!hinged(s.type)||isAnimatedFold(s.motion);
 box.innerHTML='<div class="row"><strong class="deviceLabel">Naprava ali postavitev</strong><div class="grow"></div><button id="browse">▦ Galerija</button></div><label class="picker"><select aria-label="Naprava ali postavitev" id="device">'+items(Object.fromEntries(Object.entries(devices).map(([k,v])=>[k,v[0]])),s.type)+'</select></label>'+
 '<div class="dual"><label>Gibanje<select id="motion">'+items(Object.fromEntries(alternatives(s.type).map(k=>[k,motions[k]])),s.motion)+'</select></label>'+
 '<label>Trajanje (s)<input id="seconds" type="number" step="0.1" min="0.5" max="120" value="'+(s.frames/30).toFixed(1)+'"></label></div>'+
 '<label>Naslov kadra<textarea id="title" rows="2" maxlength="150" placeholder="Brez naslova">'+esc(s.title)+'</textarea></label>'+
 '<div class="dual"><label>Podnaslov<input id="subtitle" maxlength="120" placeholder="Neobvezno" value="'+esc(s.subtitle||'')+'"></label>'+
 '<label>Postavitev<select id="layout">'+items(layouts,s.layout||'left')+'</select></label></div>'+
 (components(s.type).length?'<label>Urejaj položaj<select id="actor">'+items({'':'Vse naprave',...Object.fromEntries(components(s.type).map(k=>[k,devices[k][0]]))},actor)+'</select></label>':'')+
 '<p id="poseHint">Povleci model za zasuk. Shift za premik, kolešček za velikost.</p><details><summary>Kamera in položaj</summary>'+slider('zoom','Velikost',Math.round(s.zoom*100),10,400,1,'%')+slider('angle','Zasuk',s.angle,-720,720,1,'°')+slider('pitch','Naklon',s.pitch??0,-180,180,1,'°') +slider('roll','Nagib vstran',s.roll??0,-360,360,1,'°')+slider('panX','Položaj X',s.panX??0,-100,100,1,'%')+slider('panY','Položaj Y',s.panY??0,-100,100,1,'%')+(noHinge?'':slider('opening','Odprtost',s.open,0,180,1,'°'))+'<p class="hint">Pri povečavi preveri robove v obeh formatih.</p></details>';
 click('browse',()=>{
  modal('Naprave in postavitve','<p class="hint">Izberi model za trenutni kader. Za dodaten kader uporabi ＋ Kader na časovnici.</p><div id="gallery"></div>');
  for(const [k,[name]] of Object.entries(devices)){
   const tile=node('button','<img src="/covers/'+k+'.jpg" alt=""><b>'+esc(name)+'</b>',s.type===k?'current':'');
   tile.onclick=()=>{$('dialog').close();if(s.type!==k){$('device').value=k;$('device').dispatchEvent(new Event('change'))}};
   $('gallery').append(tile)
  }
 });
 value('device',t=>{
  const before=devices[s.type][1],after=devices[t][1];
  for(let k of after)if(!s.screens[k]&&before.length===1&&after.length===1&&s.screens[before[0]])s.screens[k]=structuredClone(s.screens[before[0]]);
  if(s.title===devices[s.type][0]||s.title===templates.showreel[1].find(x=>x[0]===s.type)?.[1])s.title=templates.showreel[1].find(x=>x[0]===t)?.[1]||devices[t][0];
  s.overrideFold=false;delete s.parts;s.type=t;s.motion=t==='iphoneFold'?'reveal':'reel';clearSources();rebuild()
 });
 value('motion',v=>{if(v==='custom'&&!s.keys)s.keys=structuredClone(keys(s));s.overrideFold=false;s.motion=v;select(index);save()});
 value('seconds',v=>{stop();let pos=frame-start(index);s.frames=Math.round(30*Math.max(.5,Math.min(120,+v||.5)));$('seconds').value=(s.frames/30).toFixed(1);timeline();move(start(index)+Math.min(pos,s.frames-1));inspector();save()});
 value('title',v=>{s.title=v;update()},'input');
 value('subtitle',v=>{s.subtitle=v;update()},'input');
 value('layout',v=>{s.layout=v;update()});
 if($('actor'))value('actor',key=>{stop();actor=key;syncView()});
 cameraControls(s);
 if(!noHinge)bindRange('opening',v=>s.open=v,'°');
 foldControls(s,box);
 // Marketing overlays: Floating 3D Callout cards + Screen Tap Ripple
 const extras=node('details','<summary>Lebdeče 3D kartice in dotik</summary><div id="calloutsBox"></div><button id="addCallout" style="width:100%;margin-top:8px;font-size:12px">＋ Dodaj 3D kartico</button><hr><label><input id="tapOn" type="checkbox" '+(s.tap?'checked':'')+'> Poudarek dotika na zaslonu (Ripple)</label><div id="tapBox"></div>');
 extras.open=!!(s.callouts?.length||s.tap);
 box.append(extras);
 function renderCallouts(){
  const list=s.callouts||[];
  $('addCallout').disabled=list.length>=3;
  $('calloutsBox').replaceChildren(...list.map((c,ci)=>{
   const card=node('div','<div class="row"><strong style="font-size:12px">Kartica '+(ci+1)+'</strong><span class="grow"></span><button data-rm="'+ci+'">Odstrani</button></div>'+
    '<div class="dual"><label>Značka<input id="cb'+ci+'" maxlength="24" value="'+esc(c.badge||'')+'"></label><label>Slog<select id="cs'+ci+'">'+items(calloutStyles,c.style||'glass')+'</select></label></div>'+
    '<label>Naslov<input id="ct'+ci+'" maxlength="40" value="'+esc(c.title)+'"></label>'+
    '<label>Opis<input id="cl'+ci+'" maxlength="60" value="'+esc(c.label||'')+'"></label>'+
    '<div class="dual">'+slider('cx'+ci,'X',Math.round(c.x??0),-80,80,1,'%')+slider('cy'+ci,'Y',Math.round(c.y??0),-80,80,1,'%')+'</div>','calloutCard');
   card.querySelector('[data-rm]').onclick=()=>{s.callouts.splice(ci,1);if(!s.callouts.length)delete s.callouts;renderCallouts();update()};
   card.querySelector('#cb'+ci).oninput=e=>{c.badge=e.target.value;update()};
   card.querySelector('#cs'+ci).onchange=e=>{c.style=e.target.value;update()};
   card.querySelector('#ct'+ci).oninput=e=>{c.title=e.target.value;update()};
   card.querySelector('#cl'+ci).oninput=e=>{c.label=e.target.value;update()};
   card.querySelector('#cx'+ci).oninput=e=>{c.x=+e.target.value;card.querySelector('#cx'+ci+'Val').textContent=c.x+'%';update()};
   card.querySelector('#cy'+ci).oninput=e=>{c.y=+e.target.value;card.querySelector('#cy'+ci+'Val').textContent=c.y+'%';update()};
   return card
  }))
 }
 renderCallouts();
 click('addCallout',()=>{
  s.callouts??=[];if(s.callouts.length>=3)return;
  s.callouts.push({badge:'NOVO',title:'5,24 km',label:'Rekord tedna',x:-20,y:-24,z:1.1,scale:1,enter:.12,exit:.92,style:'glass'});
  renderCallouts();update()
 });
 function renderTap(){
  if(!s.tap){$('tapBox').innerHTML='';return}
  $('tapBox').innerHTML='<div class="dual">'+slider('tapX','X',Math.round(s.tap.x*100),0,100,1,'%')+slider('tapY','Y',Math.round(s.tap.y*100),0,100,1,'%')+'</div>'+
   slider('tapAt','Trenutek',Math.round((s.tap.at??.35)*100),0,100,1,'%');
  bindRange('tapX',n=>s.tap.x=n/100,'%');bindRange('tapY',n=>s.tap.y=n/100,'%');bindRange('tapAt',n=>s.tap.at=n/100,'%')
 }
 renderTap();
 $('tapOn').onchange=()=>{if($('tapOn').checked)s.tap={x:.5,y:.55,at:.35,slot:''};else delete s.tap;renderTap();update()};
 box.append(node('h3','Zasloni'));
 for(let k of devices[s.type][1])slotUI(k,s);
 const reuse=node('button','Uporabi na vseh enakih zaslonih');reuse.id='reuse';box.append(reuse);
 const fill=node('button','Razporedi posnetek po projektu …');fill.id='fill';fill.style.cssText='width:100%;margin-top:7px;font-size:12px';box.append(fill);
 fill.onclick=()=>{
  const files=sources(m=>m.kind!=='audio');
  if(!Object.keys(files).length)return notify('Najprej uvozi posnetek ali sliko.');
  modal('Posnetek na več zaslonih','<label>Medij<select id="fillFile">'+items(files,s.screens[devices[s.type][1][0]]?.id)+'</select></label><label>Uporabi na<select id="scope">'+items({empty:'Vseh zaslonih z vzorcem',all:'Vseh zaslonih',portrait:'Pokončnih zaslonih',landscape:'Ležečih zaslonih',watch:'Vseh urah'},'empty')+'</select></label><label>Predvajanje<select id="fillTime">'+items({start:'Vsak kader od začetka',continuous:'Neprekinjeno po časovnici'},'start')+'</select></label><button class="primary" id="fillGo">Uporabi posnetek</button>');
  click('fillGo',()=>{
   const scope=$('scope').value,m=media[$('fillFile').value];let n=0;
   for(const [i,other] of p.shots.entries())for(const k of devices[other.type][1]){
    const [,w,h]=slots[k],watch=k.startsWith('watch');
    if(scope==='empty'&&other.screens[k]?.id||scope==='watch'&&!watch||scope==='portrait'&&(watch||w>=h)||scope==='landscape'&&(watch||w<=h))continue;
    const b=binding(m.id);
    if(m.kind==='video'&&$('fillTime').value==='continuous')b.offset=Math.min(start(i),m.frames-1)/30;
    other.screens[k]=b;n++
   }
   lastSave=0;clearSources();$('dialog').close();inspector();update();notify('Posodobljeni zasloni · '+n)
  })
 };
 reuse.onclick=()=>{
  let count=0;
  for(let other of p.shots)if(other!==s)for(let k of devices[other.type][1]){
   if(devices[s.type][1].includes(k)&&s.screens[k]?.id){other.screens[k]=structuredClone(s.screens[k]);count++}
  }
  save();notify(count?'Posodobljeni zasloni: '+count:'Ni drugih enakih zaslonov z izbranim virom.')
 }
}
function modal(title,content){
 stop();$('modalHeading').textContent=title;$('modal').innerHTML=content;if(!$('dialog').open)$('dialog').showModal()
}
function download(blob,name){
 const link=node('a','');link.href=URL.createObjectURL(blob);link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),20000)
}
function changeTemplate(k){
 const next=project(k),old=p.shots;
 modal(templates[k][0],'<p>Predloga vsebuje '+next.shots.length+' kadrov. Zamenja trenutne kadre in ohrani knjižnico medijev.</p><button id="replace" class="primary">Uporabi predlogo</button><button id="append">Dodaj na konec</button>');
 click('replace',()=>{p.shots=next.shots;p.presentation=!!next.presentation;index=0;tab='shot';$('dialog').close();clearSources();rebuild()});
 click('append',()=>{if(old.length+next.shots.length>60)return notify('Največ 60 kadrov.');index=old.length;p.shots.push(...next.shots);$('dialog').close();rebuild()})
}
function manage(){
 modal('Projekt','<label>Ime projekta<input maxlength="100" id="projectName" value="'+esc(p.name)+'"></label><button id="saveFile">Shrani projekt JSON ↓</button><button id="openFile">Odpri projekt JSON …</button><button id="savePkg">Shrani paket .ams (z mediji) ↓</button><button id="openPkgBtn">Odpri paket .ams …</button><button id="new">Nov projekt</button><p class="hint">Paket <b>.ams.zip</b> vsebuje nastavitve in vse uporabljene medije za prenos na drug računalnik.</p>');
 value('projectName',v=>{p.name=v;$('name').value=v;save()},'input');
 click('saveFile',()=>download(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}),(p.name||'AMS')+'.json'));
 click('openFile',()=>$('open').click());
 click('savePkg',async()=>{
  $('savePkg').disabled=true;
  try{
   const res=await api('package/export',JSON.stringify({p}));
   const a=node('a','');a.href=res.url;a.download=res.file;a.click();
   notify('Paket pripravljen ('+res.mediaCount+' medijev)')
  }finally{if($('savePkg'))$('savePkg').disabled=false}
 });
 click('openPkgBtn',()=>$('openPkg').click());
 click('new',()=>{
  modal('Nov projekt','<p>Trenutno postavitev bo nadomestil en prazen kader. Uvoženi mediji ostanejo.</p><button class="primary" id="go">Ustvari projekt</button>');
  click('go',()=>{p=project('blank');index=0;tab='shot';clearSources();$('dialog').close();rebuild()})
 })
}
$('cyclesProof').hidden=!blender;
click('cyclesProof',async()=>{
 if(job)return watchJob(job);
 stop();validate(p,media);
 const settings={mode:'image',quality:'proof',shot:index,frame:frame-start(index)};
 $('cyclesProof').disabled=true;
 try{
  const j=await api('export',JSON.stringify({p,both:false,settings}));
  await watchJob(j.id)
 }finally{$('cyclesProof').disabled=false}
});
function showExport(){
 if(job)return watchJob(job);
 modal('Izvozi predstavitev','<label>Izris<select id="mode">'+items({fast:'Hiter MP4 · celoten projekt',...(blender?{eeveeShot:'EEVEE · izbrani kader MP4',eeveeProject:'EEVEE · celotna predstavitev MP4',model:'Blender · animirani model .blend',image:'Cycles · trenutna slika PNG',shot:'Cycles · izbrani kader MP4',project:'Cycles · celotna predstavitev MP4',clips:'Cycles · vsak kader posebej MP4'}:{})},p.alpha&&p.alpha!=='off'?'shot':'fast')+'</select></label>'+ 
 '<label id="alphaOptions">Ozadje in format<select id="background">'+items({off:'Studijsko ozadje · MP4',clean:'Samo naprave · prosojen MOV',titles:'Naprave in napisi · prosojen MOV'},p.alpha||'off')+'</select></label>'+ 
 '<div id="highOptions"><label>Kakovost<select id="quality">'+items({proof:'Poskusno · 540p / 5 vzorcev',studio:'Studio · Full HD / 12 vzorcev',normal:'Full HD · 16 vzorcev',high:'Full HD · 48 vzorcev'},'studio')+'</select></label>'+
 slider('glass','Odsevi stekla',Math.round((p.glass??.22)*100),0,100,1,'%')+slider('light','Zasuk osvetlitve',p.light??0,-180,180,1,'°')+'</div>'+
 '<label id="batchLabel">Format<select id="batch"><option value="one">'+p.format+'</option><option value="both">Oba formata · 16 : 9 in 9 : 16</option></select></label>'+
 '<p id="summary"></p><p id="missing" class="warn"></p><p id="explain" class="hint"></p>'+
 '<p class="hint">Ciljna mapa<br>'+esc(output)+'</p><button class="primary" id="go">Začni izvoz</button>');
 function explain(){
  const m=$('mode').value,fast=m==='fast',isEevee=m==='eeveeShot'||m==='eeveeProject';
  const movie=['shot','project','clips','eeveeShot','eeveeProject'].includes(m)||fast;
  const list=fast||['project','clips','eeveeProject'].includes(m)?p.shots:[current()];
  const transparent=$('background').value!=='off';
  $('alphaOptions').hidden=fast;
  $('mode').querySelectorAll('option').forEach(opt=>{if(['shot','project','clips','eeveeShot','eeveeProject'].includes(opt.value))opt.textContent=opt.textContent.replace(/MP4|MOV/,transparent?'MOV':'MP4')});
  $('background').options[0].textContent=movie?'Studijsko ozadje · MP4':'Studijsko ozadje';
  $('background').options[1].textContent='Samo naprave · prosojnost'+(movie?' MOV':'');
  $('background').options[2].textContent='Naprave in napisi · prosojnost'+(movie?' MOV':'');
  $('highOptions').hidden=fast;$('batchLabel').hidden=!movie;
  let missing=list.flatMap(s=>devices[s.type][1].filter(k=>!s.screens[k]?.id)).length;
  $('missing').textContent=missing?'Zasloni z vzorčno vsebino Sled: '+missing:'';
  $('summary').textContent=m==='image'?'Trenutna sličica · '+clock(frame):fmt(list.reduce((a,s)=>a+s.frames,0))+' · 30 sličic/s';
  $('explain').textContent=fast&&transparent?'Hiter MP4 bo uporabil studijsko ozadje. Za prosojno plast izberi Cycles ali EEVEE.':!fast&&transparent&&movie?'ProRes 4444 z alfa kanalom za montažo. Izvoz ohrani tudi zaporedje PNG v mapi frames vsakega kadra. Datoteke so večje od MP4.':fast?(blender?'Za steklo in studijsko osvetlitev izberi EEVEE ali Cycles.':'Blender ni zaznan. Preveri AMS_BLENDER.'):isEevee?'Blender EEVEE je bistveno hitrejši od Cycles, podpira prave sence, odseve in zameglitev gibanja.':m==='model'?'Ustvari datoteko .blend s kamero, svetili in animacijo. Če uporabljaš posnetke, shrani celotno mapo s sličicami.':'Izris Cycles lahko traja več minut na sekundo videa. Najprej preveri eno sliko. Projekt Blender in izvorne sličice ostanejo v mapi izvoza.'
 }
 explain();value('mode',explain);
 value('background',v=>{p.alpha=v;formats();update();explain()});
 bindRange('glass',n=>p.glass=n/100,'%');bindRange('light',n=>p.light=n,'°');
 click('go',async()=>{
  validate(p,media);$('go').disabled=true;
  const mode=$('mode').value;
  const settings=mode==='fast'?null:mode==='eeveeShot'||mode==='eeveeProject'?{mode:mode==='eeveeShot'?'shot':'project',engine:'eevee',quality:$('quality').value,shot:index,frame:frame-start(index)}:{mode,engine:'cycles',quality:$('quality').value,shot:index,frame:frame-start(index)};
  try{const j=await api('export',JSON.stringify({p:mode==='fast'?{...p,alpha:'off'}:p,both:$('batch').value==='both',settings}));watchJob(j.id)}
  catch(e){if($('go'))$('go').disabled=false;throw e}
 })
}
let watchToken=0;
async function watchJob(id){
 job=id;const token=++watchToken;
 modal('Izvoz','<p id="status"></p><progress id="progress"></progress><p class="hint">Lahko zapreš to okno in nadaljuješ delo. Lokalni strežnik mora ostati zagnan.</p><button id="cancel">Prekliči izvoz</button>');
 click('cancel',()=>api('cancel?id='+id,''));
 while(token===watchToken){
  let j;
  try{j=await api('job?id='+id)}catch(e){job=null;$('export').textContent='Izvozi video ↗';throw e}
  if(token!==watchToken)return;
  let percent=Math.floor(j.done/j.total*100);
  if($('progress')){$('progress').value=j.done;$('progress').max=j.total;$('status').textContent=(j.phase?j.phase+' · ':'')+percent+' % · '+j.done+' / '+j.total+' sličic'}
  $('export').textContent='Izris '+percent+' %';
  if(j.status!=='running'){
   job=null;$('export').textContent='Izvozi video ↗';
   const label={done:'Izvoz je pripravljen',cancelled:'Izvoz je preklican',error:'Izvoz ni uspel'}[j.status];
   if(j.files.length>1)j.files.sort((a,b)=>a.endsWith('.blend')-b.endsWith('.blend')||a.localeCompare(b));
   const png=j.status==='done'&&j.files.find(f=>f.endsWith('.png'));
   if(png&&$('dialog').open&&$('progress')){
    const url='/exports/'+png;
    modal(label,'<img id="proofPhoto" alt="Trenutna sličica v Cycles" src="'+url+'"><div id="proofMeta"><small id="proofSize">Blender Cycles</small><span class="grow"></span><a href="'+url+'" target="_blank" rel="noopener">Polna velikost ↗</a><a href="'+url+'?download">Prenesi PNG ↓</a><button id="adjustLight">Nastavi osvetlitev</button></div><p class="hint">'+esc(output)+'<br>'+esc(png)+'</p>');
    const img=$('proofPhoto'),size=$('proofSize');
    const sync=()=>{size.textContent='Cycles · '+img.naturalWidth+' × '+img.naturalHeight};
    img.onload=sync;if(img.naturalWidth)sync();
    click('adjustLight',()=>{
     const quality=img.naturalWidth&&Math.max(img.naturalWidth,img.naturalHeight)<=960?'proof':'normal';
     showExport();$('mode').value='image';$('quality').value=quality;$('mode').dispatchEvent(new Event('change'))
    });
   }else if($('dialog').open&&$('progress'))modal(label,'<p class="hint">'+esc(output)+'</p>'+j.files.map(f=>f.endsWith('.blend')?'<p class="hint">Blender · odpri iz mape izvoza<br>'+esc(f)+'</p>':'<p><a href="/exports/'+f+'" target="_blank">'+esc(f)+'</a> · <a href="/exports/'+f+'?download">Prenesi</a></p>').join('')+(j.error?'<p class="warn">'+esc(j.error)+'</p>':''));
   else notify(label+' · '+(j.error||output));break
  }
  await new Promise(ok=>setTimeout(ok,850))
 }
}

let previousBrief='';
click('ai',()=>{
 const available={
  ...(providers.codex?{codex:'Codex (GPT) · CLI'}:{}),
  ...(providers.claude?{claude:'Claude · CLI'}:{}),
  ...(providers.agy?{agy:'Antigravity · CLI'}:{}),
  manual:'Prenos v ChatGPT, Claude, Codex ali Antigravity'
 };
 const context={device:current().type,format:p.format};
 modal('AI kadri','<p class="hint">Opiši gibanje, naprave in trajanje. Predlog lahko pregledaš in nato vsak kader ročno urediš.</p>'+
  '<label>Povezava<select id="provider">'+items(available,Object.keys(available)[0])+'</select></label>'+
  '<label>Opis predstavitve<textarea id="aiPrompt" rows="4" maxlength="3000" placeholder="Odpri MacBook v 3 sekundah, nato v dveh kadrih pokaži pregib Folda in zaključi z uro Galaxy Watch Ultra2. Brez napisov.">'+esc(previousBrief)+'</textarea></label>'+
  '<div class="row"><button id="sampleBrief">Primer opisa</button><button id="copyBrief">Kopiraj navodila</button></div>'+
  '<p id="clis" class="hint"></p><button class="primary" id="ask">Pripravi kadre</button>'+
  '<details id="manual"><summary>Prilepi ali uvozi odgovor JSON</summary><p class="hint">Kopiraj navodila v ChatGPT, Claude, Codex ali Antigravity. Odgovor prilepi sem ali odpri shranjeni JSON.</p><textarea id="aiOutput" rows="5" maxlength="150000"></textarea>'+
  '<input type="file" id="storyFile" accept=".json" hidden><div class="row"><button id="pickStory">Uvozi JSON</button><button id="readStory">Preveri predlog</button></div></details>'+
  '<details id="mcpBox"><summary>MCP povezava (Antigravity, Claude, Codex, ChatGPT)</summary><p id="mcpClients" class="hint">Preverjam …</p><p class="hint">Lokalni HTTP MCP: <code id="mcpHttpUrl"></code></p><div class="row"><button id="copyMcpJson">Kopiraj MCP JSON</button><button id="copyMcpToml">Kopiraj Codex TOML</button></div><hr>'+
  '<p class="hint"><b>ChatGPT (Web / Custom GPT / Developer Mode MCP)</b></p><p id="cgStatus" class="hint">Preverjam tunel …</p>'+
  '<div class="row"><button id="cgTunnelToggle" class="primary">Zaženi ChatGPT tunel</button><button id="cgRotate">Nov žeton</button></div>'+
  '<div id="cgLinks" hidden><label>ChatGPT MCP URL (Developer Mode)<input id="cgMcpUrl" readonly></label><label>Custom GPT OpenAPI URL (Actions)<input id="cgOpenApiUrl" readonly></label><div class="row" style="margin-top:8px"><button id="copyCgMcp">Kopiraj MCP URL</button><button id="copyCgOpenApi">Kopiraj OpenAPI URL</button><button id="copyCgPrompt">Kopiraj ChatGPT navodila</button></div></div></details>'+
  '<div id="aiStatus" role="status" class="hint"></div><ol id="proposal"></ol>'+
  '<div class="row" id="aiActions" hidden><button class="primary" id="after">Dodaj za kadrom</button><button id="replaceOne">Zamenjaj kader</button><button id="storyNew">Zamenjaj vse</button></div>');
 const box=$('aiPrompt'),output=$('aiOutput'),selector=$('provider'),status=$('aiStatus'),ask=$('ask');
 api('mcp').then(info=>{
  if(!$('mcpHttpUrl'))return;
  $('mcpHttpUrl').textContent=info.httpUrl;
  const c=info.clients||{};
  const label=(ok,name)=>(ok?'✓ ':'○ ')+name;
  $('mcpClients').textContent=[label(c.antigravity,'Antigravity'),label(c.claudeCode,'Claude Code'),label(c.claudeDesktop,'Claude Desktop'),label(c.codexGpt,'Codex / GPT')].join(' · ');
  click('copyMcpJson',async()=>{await navigator.clipboard.writeText(info.snippets.json);status.textContent='MCP JSON je v odložišču.'});
  click('copyMcpToml',async()=>{await navigator.clipboard.writeText(info.snippets.codexToml);status.textContent='Codex TOML je v odložišču.'});
 }).catch(()=>{if($('mcpClients'))$('mcpClients').textContent='HTTP MCP: /mcp'});
 function renderCg(info){
  if(!$('cgStatus'))return;
  const hasBin=info.binaries?.ngrok||info.binaries?.cloudflared;
  $('cgTunnelToggle').disabled=!hasBin;
  $('cgTunnelToggle').textContent=info.running?'Ustavi tunel':'Zaženi ChatGPT tunel';
  $('cgStatus').textContent=info.running?'Aktiven HTTPS tunel ('+info.provider+'): '+info.url:hasBin?'Tunel ni aktiven. Zaženi za povezavo z ChatGPT Web/Desktop.':'Namesti ngrok ali cloudflared za povezavo s ChatGPT.';
  $('cgLinks').hidden=!info.running;
  if(info.running){
   $('cgMcpUrl').value=info.mcpUrl||'';
   $('cgOpenApiUrl').value=info.openapiUrl||'';
   click('copyCgMcp',async()=>{await navigator.clipboard.writeText(info.mcpUrl);status.textContent='ChatGPT MCP URL je v odložišču.'});
   click('copyCgOpenApi',async()=>{await navigator.clipboard.writeText(info.openapiUrl);status.textContent='Custom GPT OpenAPI URL je v odložišču.'});
   click('copyCgPrompt',async()=>{await navigator.clipboard.writeText(info.prompt);status.textContent='Navodila za ChatGPT so v odložišču.'});
  }
 }
 api('chatgpt/status').then(renderCg).catch(()=>{});
 click('cgTunnelToggle',async()=>{
  const running=$('cgTunnelToggle').textContent.includes('Ustavi');
  $('cgTunnelToggle').disabled=true;
  $('cgStatus').textContent=running?'Zapiram tunel …':'Zaganjam HTTPS tunel …';
  try{renderCg(await api(running?'chatgpt/tunnel/stop':'chatgpt/tunnel/start','{}'))}
  catch(e){$('cgStatus').textContent=e.message;$('cgStatus').className='warn';$('cgTunnelToggle').disabled=false}
 });
 click('cgRotate',async()=>{renderCg(await api('chatgpt/tunnel/rotate','{}'));status.textContent='Varnostni žeton tunela je osvežen.'});
 const clear=()=>{$('proposal').replaceChildren();$('aiActions').hidden=true;$('modalError')?.remove();status.textContent=''};
 const setMode=()=>{
  const direct=selector.value!=='manual';
  $('manual').open=!direct;ask.hidden=!direct;
  $('clis').textContent=direct?'Pošljejo se opis, vrsta naprave, format in navodila za kadre. Posnetki ostanejo lokalni. Uporablja se prijava in kvota izbranega CLI.':'Povezava prek odložišča ali datoteke. Za neposredno ustvarjanje namesti in prijavi ustrezni CLI (codex, claude ali agy) ter ponovno zaženi AMS.'
 };
 selector.onchange=()=>{clear();setMode()};setMode();
 box.oninput=()=>{previousBrief=box.value;clear()};
 click('sampleBrief',()=>{box.value=box.placeholder;box.oninput()});
 click('copyBrief',async()=>{
  const t=instructions(box.value,context);
  try{await navigator.clipboard.writeText(t);status.textContent='Navodila so v odložišču. Prilepi jih v klepet.'}
  catch{download(new Blob([t],{type:'text/plain'}),'AMS-navodila.txt')}
  $('manual').open=true
 });
 function preview(){
  clear();
  const shots=parseStory(output.value);
  for(const s of shots){
   const item=node('li','');item.textContent=devices[s.type][0]+' · '+motions[s.motion]+' · '+fmt(s.frames)+(s.title?' · '+s.title:'')+(s.viewKeys?.length?' · '+s.viewKeys.length+' ključev':'');$('proposal').append(item)
  }
  $('aiActions').hidden=false;status.textContent='Skupaj '+fmt(length({shots}))+' · Za enake zaslone se ohranijo povezani posnetki.';
  for(const [id,action] of [['after','after'],['replaceOne','replace'],['storyNew','new']]){
   click(id,()=>{
    const result=attachStory(p,shots,index,action,media);
    if(action==='new'&&!confirm('Zamenjam vse kadre s tem predlogom?'))return;
    p=result;index=action==='new'?0:index+(action==='after'?1:0);tab='shot';lastSave=0;
    clearSources();$('dialog').close();rebuild()
   })
  }
  $('aiActions').scrollIntoView({block:'nearest'})
 }
 click('readStory',async()=>preview());output.oninput=clear;
 click('pickStory',()=>$('storyFile').click());
 $('storyFile').onchange=async e=>{
  const [file]=e.target.files;if(!file)return;
  if(file.size>150000)throw Error('Odgovor je prevelik.');
  output.value=await file.text();preview()
 };
 click('ask',async()=>{
  clear();instructions(box.value,context);
  const controller=new AbortController(),cancel=()=>controller.abort();
  $('dialog').addEventListener('close',cancel,{once:true});
  ask.disabled=selector.disabled=box.disabled=true;status.textContent='Pripravljam predlog … Zapri okno za preklic.';
  try{
   const r=await fetch('/api/director',{method:'POST',signal:controller.signal,body:JSON.stringify({...context,provider:selector.value,brief:box.value})});
   const data=await r.json();if(!r.ok)throw Error(data.error);
   if(!ask.isConnected||controller.signal.aborted)return;
   output.value=JSON.stringify(data,null,2);preview()
  }catch(e){if(!controller.signal.aborted){status.textContent=e.message;status.className='warn'}}
  finally{$('dialog').removeEventListener('close',cancel);ask.disabled=selector.disabled=box.disabled=false}
 })
});

click('manage',manage);click('close',()=>$('dialog').close());click('export',showExport);
async function refreshNleStatus(){
 try{
  const s=await api('timeline/status');
  const el=$('nleStatus');if(!el)return s;
  el.textContent=s.connected?'● NLE povezan':'○ NLE';
  el.classList.toggle('connected',!!s.connected);
  el.title=s.connected?'Povezan z AMS Studio NLE ('+s.address+')':'NLE okno ni povezano. Klikni 3D Studio v AMS Studio ali vklopi Avtomatizacijo.';
  return s;
 }catch{return {connected:false,projects:[]}}
}
void refreshNleStatus();
setInterval(()=>void refreshNleStatus(),10000);
click('nleStatus',async()=>{
 const s=await refreshNleStatus();
 notify(s.connected?'NLE povezan na '+s.address+(s.projects?.length?' · '+s.projects.length+' projektov':''):'NLE ni zaznan. Odpri AMS Studio in klikni Nastavitve → Avtomatizacija → Skripte in aplikacije.');
});
click('sendToTimeline',async()=>{
 const s=await refreshNleStatus();
 const projOpts={'':'(zadnji projekt ali nov AMS-3D)'};
 for(const pr of (s.projects||[]))if(pr.path)projOpts[pr.path]=pr.name||pr.path;
 modal('Pošlji na NLE časovnico',
  '<p class="hint">'+(s.connected?'Povezano z AMS Studio NLE ('+esc(s.address)+').':'NLE okno trenutno ni zaznano. Najprej odpri AMS Studio (Avtomatizacija: vklopljeno).')+'</p>'+
  '<label>Kaj poslati<select id="nleMode">'+items({fast:'Hiter MP4 · celoten projekt',...(blender?{shot:'Blender EEVEE · trenutni kader',project:'Blender EEVEE · celoten projekt',cyclesShot:'Blender Cycles · trenutni kader'}:{})},'fast')+'</select></label>'+
  '<div class="dual"><label>NLE projekt<select id="nleProj">'+items(projOpts,'')+'</select></label>'+
  '<label>Začetek (s)<input id="nleStart" type="number" min="0" step="0.5" value="0"></label></div>'+
  (blender?'<label><input id="nleAlpha" type="checkbox"> Prosojno ozadje (ProRes 4444 MOV)</label>':'')+
  '<p id="nleSendState" class="hint" role="status"></p>'+
  '<button class="primary" id="nleSendGo"'+(s.connected?'':' disabled')+'>Izvozi in dodaj na časovnico</button>');
 click('nleSendGo',async()=>{
  $('nleSendGo').disabled=true;$('nleSendState').textContent='Izvažam in pošiljam na časovnico …';
  try{
   const rawMode=$('nleMode').value;
   const engine=rawMode==='cyclesShot'?'cycles':'eevee';
   const mode=rawMode==='cyclesShot'?'shot':rawMode;
   const sendP=$('nleAlpha')?.checked&&mode!=='fast'?{...p,alpha:'clean'}:p;
   const res=await api('timeline/send',JSON.stringify({
    p:sendP,mode,engine,quality:'studio',shot:index,
    projectPath:$('nleProj').value,
    startSeconds:Number($('nleStart').value)||0
   }));
   $('dialog').close();
   notify('Dodano na časovnico: '+res.projectPath);
  }catch(e){$('nleSendState').textContent=e.message;$('nleSendState').className='warn';$('nleSendGo').disabled=false}
 });
});
click('pullNle',async()=>{
 const s=await refreshNleStatus();
 if(!s.connected)return notify('Najprej odpri AMS Studio z vklopljeno Avtomatizacijo.');
 const list=await api('timeline/media');
 if(!list.media?.length)return notify('V NLE projektu ni lokalnih medijev za uvoz.');
 modal('Uvozi iz NLE projekta','<p class="hint">Projekt: '+esc(list.name||list.projectPath)+'</p><div id="nleMediaList"></div>');
 for(const item of list.media){
  const btn=node('button','<strong>'+esc(item.name)+'</strong><small>'+esc(item.kind)+(item.width?' · '+item.width+'×'+item.height:'')+'</small>');
  btn.onclick=async()=>{
   btn.disabled=true;
   try{
    const m=await api('timeline/pull-media',JSON.stringify({projectPath:list.projectPath,mediaPath:item.path,name:item.name}));
    media[m.id]=m;library();$('dialog').close();notify('Uvoženo iz NLE: '+m.name);
   }catch(e){btn.disabled=false;notify(e.message)}
  };
  $('nleMediaList').append(btn);
 }
});
// Theme toggle (AMS Navy Dark <-> AMS Alabaster Light from unfab/ams-studio)
function applyTheme(mode){
 const light=mode==='light';
 document.documentElement.dataset.theme=light?'light':'dark';
 $('themeToggle').textContent=light?'☾':'☀';
 try{localStorage.setItem('ams-ui-theme',light?'light':'dark')}catch{}
}
applyTheme(localStorage.getItem('ams-ui-theme')||'dark');
click('themeToggle',()=>applyTheme(document.documentElement.dataset.theme==='light'?'dark':'light'));
// Specular pointer highlight on primary export CTA
$('export').addEventListener('pointermove',e=>{
 const r=$('export').getBoundingClientRect();
 $('export').style.setProperty('--x',(e.clientX-r.left)+'px');
 $('export').style.setProperty('--y',(e.clientY-r.top)+'px');
});
async function loadPortfolioPromo(slug,mode='screenshot'){
 const status=$('portfolioStatus');
 if(status)status.textContent=mode==='live'?'Snemam spletno stran in pripravljam 3D oglas …':'Pripravljam 3D oglas …';
 const res=await api('portfolio/build',JSON.stringify({slug,mode,format:p.format}));
 const info=await api('media');
 for(const k of Object.keys(media))if(!Object.hasOwn(info.media,k))delete media[k];
 Object.assign(media,info.media);
 p=validate(res.project,media);snapshot=JSON.stringify(p);lastSave=Date.now();
 index=0;tab='shot';library();clearSources();
 if($('dialog').open)$('dialog').close();
 rebuild();notify('3D oglas pripravljen: '+res.item.title)
}
click('portfolioBtn',()=>{
 modal('AMS Solutions · Projekti in 3D oglasi','<p class="hint">Izberi projekt iz portfelja <b>AMS Solutions / Tremble</b> in z enim klikom ustvari 3D promocijski video (iz posnetka zaslona ali s snemanjem žive spletne strani).</p><p id="portfolioStatus" class="hint" role="status"></p><div id="portfolioGrid"></div>');
 const tierLabel={flagship:'FLAGSHIP · TREMBLE',client:'AKTIVNI SISTEM STRANKE',demo:'INDUSTRIJSKI DEMO'};
 for(const item of portfolio){
  const card=node('div',''+(item.image?'<img src="/portfolio/'+item.image+'" alt="'+esc(item.title)+'">':'<div class="pFallback">'+esc(item.title)+'</div>')+
   '<div class="pBody"><span class="pTier">'+tierLabel[item.tier]+'</span><strong>'+esc(item.title)+'</strong><small>'+esc(item.category)+'</small>'+
   '<div class="pActs">'+(item.image?'<button class="primary" data-instant="'+item.slug+'">3D oglas</button>':'')+'<button data-live="'+item.slug+'">● Posnemi v živo</button></div></div>','pCard '+item.tier);
  const inst=card.querySelector('[data-instant]');
  if(inst)inst.onclick=()=>{inst.disabled=true;loadPortfolioPromo(item.slug,'screenshot').catch(e=>{inst.disabled=false;notify(e.message)})};
  const live=card.querySelector('[data-live]');
  live.onclick=()=>{live.disabled=true;loadPortfolioPromo(item.slug,'live').catch(e=>{live.disabled=false;notify(e.message)})};
  $('portfolioGrid').append(card)
 }
});
$('open').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 if(file.size>500000)throw Error('Prevelika datoteka projekta.');
 p=validate(JSON.parse(await file.text()),media);clearSources();$('dialog').close();index=0;tab='shot';rebuild()
};
$('openPkg').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 notify('Uvažam paket .ams …');
 const res=await api('package/import',file);
 const info=await api('media');
 for(const k of Object.keys(media))if(!Object.hasOwn(info.media,k))delete media[k];
 Object.assign(media,info.media);
 p=validate(res.p,media);library();clearSources();$('dialog').close();index=0;tab='shot';rebuild();
 notify('Paket uvožen ('+res.importedCount+' novih medijev)')
};
click('drop',()=>$('upload').click());
click('recordUrl',()=>{
 modal('Posnemi spletno stran','<p class="hint">Odpre stran v točnem razmerju izbrane naprave in jo shrani v knjižnico medijev.</p>'+
  '<label>URL naslov<input id="recUrl" type="url" placeholder="http://127.0.0.1:5173"></label>'+
  '<div class="dual"><label>Naprava<select id="recDevice">'+items(Object.fromEntries(Object.entries(devices).map(([k,v])=>[k,v[0]])),current().type)+'</select></label>'+
  '<label>Trajanje (s)<input id="recDur" type="number" min="1" max="30" step="0.5" value="4"></label></div>'+
  '<div class="dual"><label>Barvna shema<select id="recScheme">'+items({dark:'Temna',light:'Svetla'},'dark')+'</select></label>'+
  '<label><input id="recScroll" type="checkbox" checked> Nežen pomik strani</label></div>'+
  '<label><input id="recAttach" type="checkbox" checked> Takoj poveži s trenutnim kadrom</label>'+
  '<label><input id="recTimeline" type="checkbox"> Dodaj tudi v NLE časovnico</label>'+
  '<p id="recState" class="hint" role="status"></p>'+
  '<button class="primary" id="recGo">Začni snemanje</button>');
 click('recGo',async()=>{
  const url=$('recUrl').value.trim();if(!url)throw Error('Vnesi URL naslov.');
  $('recGo').disabled=true;$('recState').textContent='Snemam in pripravljam video …';
  try{
   const toNle=$('recTimeline')?.checked;
   const endpoint=toNle?'timeline/record-to-timeline':'record';
   const m=await api(endpoint,JSON.stringify({url,device:$('recDevice').value,duration:Number($('recDur').value)||4,colorScheme:$('recScheme').value,autoScroll:$('recScroll').checked}));
   media[m.id]=m;library();
   if($('recAttach').checked&&devices[current().type][1].includes(m.slot))applyMedia(m.id,m.slot);
   else inspector();
   $('dialog').close();notify(toNle?'Posnetek dodan in poslan v NLE: '+m.name:'Posnetek dodan: '+m.name)
  }catch(e){$('recState').textContent=e.message;$('recState').className='warn';$('recGo').disabled=false}
 })
});
$('upload').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';upload(files)};
dropzone($('drop'));dropzone($('stage'),undefined);
for(const [k,[name,list]] of Object.entries(templates)){
 if(k==='blank')continue;
 let b=node('button',icon(list[0][0])+esc(name)+'<small>'+list.length+'</small>');
 b.onclick=()=>changeTemplate(k);$('presets').append(b)
}
document.querySelectorAll('[data-format]').forEach(n=>n.onclick=()=>{p.format=n.dataset.format;formats();update()});
document.querySelectorAll('[data-tab]').forEach(n=>n.onclick=()=>{tab=n.dataset.tab;inspector()});
value('name',v=>{p.name=v;save()},'input');click('play',play);value('seek',v=>{stop();move(+v)},'input');
click('prev',()=>select(Math.max(0,index-1)));click('next',()=>select(Math.min(p.shots.length-1,index+1)));
click('full',()=>$('stage').requestFullscreen());
click('snap',async()=>{
 stop();if(busy)return notify('Počakaj na predogled in poskusi znova.');
 const out=document.createElement('canvas'),v=p.format==='9:16';
 out.width=v?1080:1920;out.height=v?1920:1080;
 await draw(out,p,media,index,frame-start(index));out.toBlob(b=>download(b,'AMS-'+frame+'.png'));refresh()
});
click('add',()=>{tab='shot';insert({...shot(),motion:'reel'})});click('copy',()=>insert(structuredClone(current())));
click('remove',()=>edit(()=>p.shots.splice(index,1)));click('left',()=>swap(-1));click('right',()=>swap(1));
document.addEventListener('keydown',e=>{
 if($('dialog').open||e.target.matches('input:not([type=range]),textarea,select'))return;
 if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){e.preventDefault();$(e.code==='KeyY'||e.shiftKey?'redo':'undo').click();return}
 if(e.target.matches('button,input')&&!e.ctrlKey&&!e.metaKey)return;
 if(e.code==='Space'){e.preventDefault();play()}
 if(['ArrowLeft','ArrowRight'].includes(e.code)){stop();move(frame+(e.code==='ArrowLeft'?-1:1))}
});
library();rebuild();if(recovered)notify('Prejšnjega projekta ni bilo mogoče obnoviti. Preveri uvožene datoteke.');
if(active)watchJob(active);
const urlPortfolio=new URLSearchParams(location.search).get('portfolio');
if(urlPortfolio){
 const urlMode=new URLSearchParams(location.search).get('mode')||'screenshot';
 history.replaceState(null,'',location.pathname);
 loadPortfolioPromo(urlPortfolio,urlMode).catch(e=>notify(e.message));
}

