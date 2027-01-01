import fs from 'node:fs';
import path from 'node:path';
import {buildSync} from 'esbuild';

const studioDir=path.resolve(import.meta.dirname,'..');
const outDir=path.resolve(studioDir,'..','android-native','app','src','main','assets','3d-studio');
fs.rmSync(outDir,{recursive:true,force:true});
fs.mkdirSync(outDir,{recursive:true});

// Copy covers and fonts so all 20 devices and Plus Jakarta Sans work 100% offline.
for(const sub of ['covers','fonts']){
 const src=path.join(studioDir,'public',sub);
 const dst=path.join(outDir,sub);
 if(fs.existsSync(src))fs.cpSync(src,dst,{recursive:true});
}

// Temporary entry point that wraps the exact same AMS 3D Studio engine (model, hardware, scene, portfolio)
// into a touch-friendly mobile UI with window.AmsAndroidBridge integration.
const tmpEntry=path.join(studioDir,'.mobile-entry.mjs');
fs.writeFileSync(tmpEntry,`
import {devices,motions,alternatives,templates,project,fonts,bgStyles,lightings,layouts,validate,length} from './public/model.mjs';
import {brandPalettes} from './public/portfolio.mjs';
import {draw} from './public/scene.js';

const $=id=>document.getElementById(id);
const canvas=$('canvas');
const media={};
let p=project('showreel');
p.format='9:16';
let index=0,frame=0,playing=false,playStart=0,busy=false;

function toast(msg){
 const el=$('toast');el.textContent=msg;el.hidden=false;
 clearTimeout(toast._t);toast._t=setTimeout(()=>el.hidden=true,3200);
}

function sizeCanvas(){
 const vert=p.format==='9:16';
 const w=vert?540:960,h=vert?960:540;
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
}

async function renderNow(){
 if(busy)return;
 busy=true;
 try{
  sizeCanvas();
  const s=p.shots[index]||p.shots[0];
  await draw(canvas,p,media,index,Math.min(frame,Math.max(0,s.frames-1)));
 }catch(e){toast(e.message)}finally{busy=false}
}

function tick(){
 if(!playing)return;
 const s=p.shots[index];
 const next=Math.floor((performance.now()-playStart)*0.03);
 frame=next%s.frames;
 $('seek').value=String(frame);
 void renderNow();
 requestAnimationFrame(tick);
}

function fillOptions(){
 const devSel=$('device');
 devSel.innerHTML=Object.entries(devices).map(([k,[name]])=>'<option value="'+k+'">'+name+'</option>').join('');
 devSel.value=p.shots[index].type;

 const motSel=$('motion');
 const alts=alternatives(p.shots[index].type);
 motSel.innerHTML=alts.map(k=>'<option value="'+k+'">'+(motions[k]||k)+'</option>').join('');
 motSel.value=p.shots[index].motion;

 const tmplSel=$('template');
 tmplSel.innerHTML=Object.entries(templates).filter(([k])=>k!=='blank').map(([k,[name]])=>'<option value="'+k+'">'+name+'</option>').join('');
 tmplSel.value='showreel';

 const palSel=$('palette');
 palSel.innerHTML=brandPalettes.map(b=>'<option value="'+b.id+'">'+b.name+'</option>').join('');

 const litSel=$('lighting');
 litSel.innerHTML=Object.entries(lightings).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
 litSel.value=p.lighting||'studio';

 $('seek').max=String(Math.max(1,p.shots[index].frames-1));
 $('title').value=p.shots[index].title||'';
 $('fmt').textContent=p.format;
}

$('device').onchange=e=>{
 const s=p.shots[index];
 s.type=e.target.value;
 s.motion=s.type==='iphoneFold'?'reveal':(alternatives(s.type).includes('reel')?'reel':'turn');
 s.title=devices[s.type][0];
 fillOptions();void renderNow();
};
$('motion').onchange=e=>{p.shots[index].motion=e.target.value;void renderNow()};
$('template').onchange=e=>{
 const next=project(e.target.value);
 next.format=p.format;
 p=next;index=0;frame=0;
 fillOptions();void renderNow();
};
$('palette').onchange=e=>{
 const b=brandPalettes.find(x=>x.id===e.target.value);
 if(b){Object.assign(p,{bg:b.bg,accent:b.accent,bgStyle:b.bgStyle,lighting:b.lighting,font:b.font});$('lighting').value=b.lighting;void renderNow()}
};
$('lighting').onchange=e=>{p.lighting=e.target.value;void renderNow()};
$('title').oninput=e=>{p.shots[index].title=e.target.value;void renderNow()};
$('seek').oninput=e=>{playing=false;$('play').textContent='▶';frame=Number(e.target.value)||0;void renderNow()};
$('play').onclick=()=>{
 playing=!playing;
 $('play').textContent=playing?'⏸':'▶';
 if(playing){playStart=performance.now()-frame/0.03;requestAnimationFrame(tick)}
};
$('fmt').onclick=()=>{
 p.format=p.format==='9:16'?'16:9':'9:16';
 $('fmt').textContent=p.format;
 void renderNow();
};
$('alpha').onclick=()=>{
 p.alpha=p.alpha==='clean'?'off':'clean';
 $('alpha').classList.toggle('active',p.alpha==='clean');
 void renderNow();
};
$('closeBtn').onclick=()=>{
 if(window.AmsAndroidBridge?.close)window.AmsAndroidBridge.close();
 else history.back();
};
$('sendBtn').onclick=async()=>{
 playing=false;$('play').textContent='▶';
 $('sendBtn').disabled=true;
 $('sendBtn').textContent='Izvažam…';
 try{
  const vert=p.format==='9:16';
  const out=document.createElement('canvas');
  out.width=vert?1080:1920;out.height=vert?1920:1080;
  await draw(out,p,media,index,frame);
  const dataUrl=out.toDataURL('image/png');
  const b64=dataUrl.split(',')[1];
  const fileName='AMS-3D-'+p.shots[index].type+'-'+Date.now()+'.png';
  if(window.AmsAndroidBridge?.importFrame){
   window.AmsAndroidBridge.importFrame(b64,fileName);
   toast('Poslano v časovnico: '+fileName);
  }else{
   const a=document.createElement('a');a.href=dataUrl;a.download=fileName;a.click();
  }
 }catch(e){toast('Napaka: '+e.message)}
 finally{$('sendBtn').disabled=false;$('sendBtn').textContent='Dodaj v časovnico'}
};

// Touch orbit gesture on canvas
let drag=null;
canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,a:p.shots[index].angle||0,pi:p.shots[index].pitch||0};canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{
 if(!drag)return;
 const s=p.shots[index];
 s.angle=Math.max(-180,Math.min(180,drag.a+(e.clientX-drag.x)*0.45));
 s.pitch=Math.max(-60,Math.min(60,drag.pi+(e.clientY-drag.y)*0.3));
 void renderNow();
});
canvas.addEventListener('pointerup',()=>drag=null);
canvas.addEventListener('pointercancel',()=>drag=null);

// Attach custom image picked from Android gallery as screen texture
window.__amsSetDeviceImage=(dataUrl,name)=>{
 const id='mob-'+Date.now();
 const img=new Image();
 img.onload=()=>{
  media[id]={id,kind:'image',name:name||'Slika',url:dataUrl,width:img.naturalWidth,height:img.naturalHeight,frames:1,duration:5};
  const s=p.shots[index];
  const slotKeys=devices[s.type][1];
  for(const k of slotKeys)s.screens[k]={id,fit:'cover',offset:0,end:'hold',x:.5,y:.5};
  void renderNow();toast('Zaslon posodobljen');
 };
 img.src=dataUrl;
};

fillOptions();
void renderNow();
`,'utf8');

try{
 buildSync({
  entryPoints:[tmpEntry],
  outfile:path.join(outDir,'mobile-app.js'),
  bundle:true,
  minify:true,
  format:'iife',
  target:['es2020'],
  loader:{'.mjs':'js'}
 });
}finally{
 fs.rmSync(tmpEntry,{force:true});
}

const html=`<!doctype html>
<html lang="sl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>AMS 3D Studio</title>
<style>
@font-face{font-family:"Plus Jakarta Sans";src:url("./fonts/PlusJakartaSans-Bold.ttf") format("truetype");font-weight:600 700}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:#08101c;color:#f2f5f9;font:14px/1.4 "Plus Jakarta Sans",system-ui,sans-serif;height:100dvh;display:flex;flex-direction:column;overflow:hidden}
header{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#0d1726;border-bottom:1px solid #24344d}
header strong{font-size:15px;letter-spacing:-0.3px;margin-right:auto}
button,select,input{font:inherit;color:inherit;background:#162338;border:1px solid #24344d;border-radius:10px;padding:8px 10px}
button.primary{background:#c2f581;color:#111a08;border-color:transparent;font-weight:700}
button.active{border-color:#c2f581;color:#c2f581}
.stage{flex:1;min-height:0;display:grid;place-items:center;position:relative;padding:10px;background:#08101c}
canvas{max-width:100%;max-height:100%;border-radius:12px;box-shadow:0 10px 30px #0008;touch-action:none}
.transport{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#0d1726;border-top:1px solid #24344d}
.transport input[type=range]{flex:1;accent-color:#c2f581;padding:0}
.controls{background:#0d1726;padding:10px 12px 18px;display:grid;grid-template-columns:1fr 1fr;gap:8px;max-height:34dvh;overflow:auto;border-top:1px solid #1a2940}
.controls label{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#99a8bd}
.controls .full{grid-column:1/-1}
#toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#1c2b44;border:1px solid #c2f581;color:#fff;padding:10px 16px;border-radius:10px;font-size:12px;z-index:20}
</style>
</head>
<body>
<header>
 <button id="closeBtn">✕</button>
 <strong>AMS 3D Studio</strong>
 <button id="fmt">9:16</button>
 <button id="alpha">Prosojno</button>
 <button id="sendBtn" class="primary">Dodaj v časovnico</button>
</header>
<div class="stage"><canvas id="canvas" width="540" height="960"></canvas></div>
<div class="transport">
 <button id="play">▶</button>
 <input id="seek" type="range" min="0" max="90" value="0">
</div>
<div class="controls">
 <label>Naprava<select id="device"></select></label>
 <label>Gibanje<select id="motion"></select></label>
 <label>Predloga<select id="template"></select></label>
 <label>Osvetlitev<select id="lighting"></select></label>
 <label>Barvna paleta<select id="palette"></select></label>
 <label>Naslov<input id="title" placeholder="Naslov kadra"></label>
</div>
<div id="toast" hidden></div>
<script src="./mobile-app.js"></script>
</body>
</html>`;
fs.writeFileSync(path.join(outDir,'index.html'),html,'utf8');
const bundleSize=fs.statSync(path.join(outDir,'mobile-app.js')).size;
console.log('Built Android mobile 3D Studio bundle:',outDir,'('+(bundleSize/1024).toFixed(1)+' KB)');
