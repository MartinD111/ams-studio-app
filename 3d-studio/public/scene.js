import {sample} from './sample.js';
import {hardware} from './hardware.js';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {slots,devices,mediaFrame,locate,hinged,foldingAt,folding,viewAt,reelPaths} from './model.mjs';
const PI=Math.PI, scene=new T.Scene();
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
function group(parent){let g=new T.Group();parent.add(g);return g}
const metal=(color,roughness=.26,metalness=.88)=>new T.MeshStandardMaterial({color,roughness,metalness});
const trim=metal(0xbcc5cc), dark=metal(0x141920,.33,.32), edge=metal(0x57616a), band=metal(0x465269,.62,.04);
function mesh(p,geo,m,x=0,y=0,z=0){let obj=new T.Mesh(geo,m);obj.position.set(x,y,z);p.add(obj);return obj}
function box(p,w,h,d,r,m,x,y,z){return mesh(p,new RoundedBoxGeometry(w,h,d,5,r),m,x,y,z)}
function cyl(p,r,d,m,x,y,z){let a=mesh(p,new T.CylinderGeometry(r,r,d,96),m,x,y,z);a.rotation.x=PI/2;return a}
function panel(p,w,h,r,mat,x,y,z,uv=[0,0,1,1],reverse=false){
 let a=w/2,b=h/2,s=new T.Shape();s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
 let g=new T.ShapeGeometry(s,12),pos=g.attributes.position;
 for(let i=0;i<pos.count;i++)g.attributes.uv.setXY(i,uv[0]+(pos.getX(i)/w+.5)*uv[2],uv[1]+(pos.getY(i)/h+.5)*uv[3]);
 let o=mesh(p,g,mat,x,y,z);if(reverse)o.rotation.y=PI;return o
}
const white='#f6faf8';
const screens={}, models={}, sources=new Map();
const calloutGroup=group(scene),calloutPool=[];
function roundRectPath(c,x,y,w,h,r){
 c.beginPath();c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);
 c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);c.lineTo(x+r,y+h);
 c.quadraticCurveTo(x,y+h,x,y+h-r);c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath()
}
function paintCalloutCanvas(slot,item,p){
 const c=slot.ctx,w=slot.cv.width,h=slot.cv.height;
 c.clearRect(0,0,w,h);
 const style=item.style||'glass',accent=p.accent||'#c9ff70';
 const family=fontStacks[p.font]||fontStacks.modern;
 const pad=18,rw=w-pad*2,rh=h-pad*2;
 c.save();
 c.shadowColor='#00000066';c.shadowBlur=22;c.shadowOffsetY=10;
 roundRectPath(c,pad,pad,rw,rh,30);
 if(style==='accent'){
  c.fillStyle=accent;c.fill()
 }else if(style==='light'){
  c.fillStyle='rgba(248,250,252,0.96)';c.fill()
 }else{
  const g=c.createLinearGradient(pad,pad,pad,pad+rh);
  g.addColorStop(0,'rgba(24,31,42,0.97)');g.addColorStop(1,'rgba(12,16,23,0.95)');
  c.fillStyle=g;c.fill()
 }
 c.restore();
 roundRectPath(c,pad,pad,rw,rh,30);
 c.lineWidth=2.5;
 c.strokeStyle=style==='accent'?'rgba(255,255,255,0.45)':style==='light'?'rgba(15,23,42,0.12)':'rgba(255,255,255,0.18)';
 c.stroke();
 const darkInk='#101820',ink=style==='glass'?'#f6faf8':darkInk;
 const subInk=style==='glass'?'#b8c5d1':style==='light'?'#475569':'#1e2e10';
 let cy=pad+58;
 if(item.badge?.trim()){
  c.font='700 22px '+family;
  const txt=item.badge.trim().toUpperCase(),bw=Math.min(rw-64,c.measureText(txt).width+34);
  roundRectPath(c,pad+34,pad+28,bw,36,18);
  c.fillStyle=style==='accent'?'rgba(16,24,32,0.14)':style==='light'?'rgba(15,23,42,0.08)':accent+'29';
  c.fill();
  c.fillStyle=style==='glass'?accent:darkInk;
  c.textAlign='left';c.textBaseline='middle';
  c.fillText(txt,pad+51,pad+47,bw-24);
  cy=pad+104
 }else{
  cy=item.label?.trim()?pad+78:h/2
 }
 c.font='700 50px '+family;c.fillStyle=ink;c.textAlign='left';c.textBaseline='middle';
 c.fillText(item.title||'',pad+34,cy,rw-68);
 if(item.label?.trim()){
  c.font='500 26px '+family;c.fillStyle=subInk;c.textAlign='left';c.textBaseline='middle';
  c.fillText(item.label.trim(),pad+34,cy+46,rw-68)
 }
 slot.mat.map.needsUpdate=true;
}
function ensureCalloutSlot(i){
 if(!calloutPool[i]){
  const cv=canvas(680,224),map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
  const mesh=new T.Mesh(new T.PlaneGeometry(2.15,2.15*224/680),mat);
  mesh.renderOrder=20;
  const grp=group(calloutGroup);grp.name='Callout '+(i+1);grp.add(mesh);
  calloutPool[i]={grp,mesh,mat,cv,ctx:cv.getContext('2d'),sig:''};
 }
 return calloutPool[i];
}
function updateCallouts(s,u,vertical,caption,p,forceVisibleForBake=false){
 const list=p.alpha==='clean'?[]:(s.callouts||[]);
 for(let i=0;i<calloutPool.length;i++)calloutPool[i].grp.visible=false;
 const hw=vertical?2.6:4.622,hh=vertical?4.622:2.6;
 const cx=(vertical?0:caption?((s.layout||'left')==='right'?-1.1:.95):0);
 for(let i=0;i<list.length;i++){
  const item=list[i],slot=ensureCalloutSlot(i);
  const sig=JSON.stringify([item.title,item.label,item.badge,item.style,p.accent,p.font]);
  if(slot.sig!==sig){slot.sig=sig;paintCalloutCanvas(slot,item,p)}
  const enter=item.enter??.15,exit=item.exit??.92;
  let k=0;
  if(u>=enter&&u<=exit){
   const tin=Math.min(1,(u-enter)/Math.max(.01,Math.min(.14,(exit-enter)*.45)));
   const tout=Math.min(1,(exit-u)/Math.max(.01,Math.min(.12,(exit-enter)*.35)));
   const pop=1+Math.sin(tin*PI)*0.09*(1-tin);
   k=Math.min(ease(tin)*pop,ease(tout));
  }
  const visible=k>0.004;
  slot.grp.visible=visible||forceVisibleForBake;
  const bob=Math.sin(u*PI*2+i*1.7)*0.055;
  const baseScale=(item.scale??1)*(vertical?0.88:1);
  slot.grp.position.set(cx+(item.x??0)/100*hw,-(item.y??0)/100*hh+bob,(item.z??1.1));
  slot.grp.rotation.set(0,(item.x??0)*-0.0028,0,'YXZ');
  slot.grp.scale.setScalar(visible?Math.max(0.001,baseScale*k):0.0001);
 }
}
function paintTapRipple(key,s,u,p){
 if(!s.tap)return;
 if(s.tap.slot&&s.tap.slot!==key)return;
 const at=s.tap.at??.35,dt=u-at;
 if(dt<0||dt>0.28)return;
 const prog=dt/0.28,alpha=1-prog;
 const {ctx:c,cv,mat}=screens[key],w=cv.width,h=cv.height;
 const tx=s.tap.x*w,ty=s.tap.y*h,base=Math.min(w,h)*0.045;
 const col=s.tap.color||p.accent||'#c9ff70';
 c.save();
 c.strokeStyle=col;
 c.globalAlpha=alpha*0.95;
 c.lineWidth=Math.max(3,base*0.14);
 c.beginPath();c.arc(tx,ty,base*(0.45+prog*2.2),0,PI*2);c.stroke();
 c.fillStyle=col;c.globalAlpha=alpha*0.24;c.fill();
 if(prog<0.5){
  c.globalAlpha=(1-prog*2)*0.9;c.fillStyle='#ffffff';
  c.beginPath();c.arc(tx,ty,base*0.32*(1-prog*0.6),0,PI*2);c.fill();
 }
 c.restore();
 mat.map.needsUpdate=true;
}
function surface(id){
 if(!screens[id]){
  const [,px,py]=slots[id],k=Math.min(1,2400/Math.max(px,py)),w=Math.round(px*k),h=Math.round(py*k),cv=canvas(w,h),map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mat=new T.MeshBasicMaterial({map});mat.userData.screen=id;
  screens[id]={mat,cv,ctx:cv.getContext('2d')};
 }
 return screens[id].mat
}
function paint(key,src,fit='contain',x=.5,y=.5){
 const {ctx:c,cv,mat}=screens[key],{width:w,height:h}=cv;
 const sw=src.videoWidth||src.width,sh=src.videoHeight||src.height;
 if(!sw||!sh)return;
 const ratio=fit==='cover'?Math.max(w/sw,h/sh):Math.min(w/sw,h/sh);
 const a=sw*ratio,b=sh*ratio;
 c.fillStyle='#05080b';c.fillRect(0,0,w,h);
 c.drawImage(src,(w-a)*x,(h-b)*y,a,b);
 mat.map.needsUpdate=true;
}
function build(type){
 if(type!=='web')return hardware(type,scene,surface);
 const root=group(scene),body=group(root),w=4.6,h=2.875;
 box(body,w+.18,h+.36,.144,.07,trim,0,.105,0);
 panel(body,w+.135,h+.32,.09,dark,0,.105,.074);
 panel(body,w,h,.045,surface(type),0,0,.077);
 for(let i=0;i<3;i++)cyl(body,.042,.026,metal([0xff6040,0xffbd30,0x68df82][i]),-2.15+i*.14,h/2+.125,.08);
 return {root,body,width:5.1,height:3.38,pose:()=>{},style:()=>{}}
}
const ease=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u)};
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
const camera=new T.PerspectiveCamera(20,1,.1,80);
const env=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
scene.environment=env.fromScene(room,.04).texture;room.dispose();env.dispose();
scene.environmentIntensity=.74;
const light=new T.DirectionalLight(0xfff7f0,1.07);light.position.set(-4,7,3);scene.add(light);
const rimLight=new T.DirectionalLight(0xd2e5ff,1.3);rimLight.position.set(5,2,-4);scene.add(rimLight);
function position(s,u,vertical,caption,p){
 let [angle,pitchOffset,zoom,bank,panX,panY]=viewAt(s,u);
 const reel=s.motion==='reel';
 const bookFold=['iphoneFold','fold','ultra'].includes(s.type);
 const e=ease(u);
 let openness=foldingAt(s,u);
 const arc=Math.sin(PI*openness);
 const special=folding(s.type)&&s.motion;
 // True symmetric butterfly counter-rotation for book-style foldables:
 // starts with a clean 3/4 view of the cover display (+15°), smoothly transitions
 // into exact counter-rotation (-a/2) so left/right halves open symmetrically,
 // and settles dead-on when flat open.
 const a=(1-openness)*PI;
 const blend=ease(Math.min(1,openness/.38));
 const symYaw=.26*(1-blend)-.5*a*blend;
 const symPitch=.14*arc;
 const symPush=1.13-.13*ease(openness);
 if(reel){
  const [ya,yb,x,y,z]=reelPaths[s.type],v=.5-.5*Math.cos(u*PI);
  angle+=ya+(yb-ya)*v;pitchOffset+=x+(y-x)*v;bank+=z*(1-v);
  if(s.type==='flip'){pitchOffset-=19*arc;angle+=27*arc}
  else if(s.type==='tri')angle-=17*arc;
  zoom*=.947+.053*v
 }
 let swing,roll=0,push=1,foldPitch=0;
 if(bookFold&&s.motion!=='still'){
  if(special==='open'||special==='close'||special==='returnFold'||special==='pauseFold'||special==='book'||reel){
   swing=symYaw;foldPitch=symPitch;push=symPush
  }else if(special==='reveal'){
   swing=symYaw-.08*openness;foldPitch=symPitch;roll=-.04*arc;push=symPush
  }else if(special==='hover'){
   swing=symYaw+(-.28+.52*e);foldPitch=symPitch;roll=-.10+.20*e;push=symPush
  }else if(special==='orbit'){
   swing=PI*(1-ease(u/.45))+symYaw*ease(Math.max(0,(u-.2)/.8));foldPitch=symPitch;push=symPush
  }else if(special==='focus'){
   swing=symYaw-.10*arc;foldPitch=symPitch;push=symPush*1.03
  }
 }else{
  swing=({reveal:-.69*arc-.18+.32*openness,hover:-.8+1.17*e-.59*arc,orbit:PI*(1-ease(u/.53))-.4*arc,focus:-.6*arc-.21,book:-.55*openness,pauseFold:-.61*arc,returnFold:-.63*arc})[special];
  roll=special==='hover'?-.17+.31*e:special==='reveal'?-.085*arc:0;
  push=special==='reveal'?1.11-.18*arc-.08*openness:special==='focus'?1.06-.16*arc:1
 }
 const layout=s.layout||'left';
 const center=(vertical?0:caption?(layout==='right'?-2:layout==='center'?0:2):0)+(vertical?5.2:9.24444)*panX/100;
 const down=(caption?(vertical?-.78:layout==='center'?-.55:0):0)-(vertical?9.24444:5.2)*panY/100;
 const turn=reel?0:s.motion==='spin'?2*PI*e:s.motion==='turn'?-.62+.94*e:s.motion==='float'?.18*Math.sin(u*PI*2):s.motion==='still'?0:-.14+.2*e;
 const lift=s.motion==='float'?.10*Math.cos(u*PI*2):0;
 for(let d of Object.values(models))d.root.visible=false;
 function show(type,x,y,size,z=0,tilt=0){
  let d=models[type]??=build(type);
  const {root,body,width,height}=d;
  const laptop=['laptop','googlebook','galaxybook'].includes(type);
  const limit=vertical?4.12:caption?4.02:7.45,high=vertical?(caption?5.0:6.4):4.02;
  const safety=laptop?(s.motion==='spin'?.74:.90):
   vertical&&!caption&&s.type===type?(type.startsWith('watch')?.73:type==='flip'?.78:1):1;
  let scale=Math.min(limit/width,high/height)*size*zoom*(s.motion==='push'?.84+.23*e:1)*safety*(type==='flip'?1+.33*(1-openness):1);
  root.visible=true;
  const yaw=(swing??turn)+tilt+angle*PI/180;
  const pitch=pitchOffset*PI/180+foldPitch+(reel&&s.type===type?0:laptop?.33:s.motion==='still'?0:.085);
  root.position.set(center+x,down+y+lift+(laptop?.05*scale:0),z);
  root.scale.setScalar(scale*push);root.rotation.set(pitch,yaw,roll+bank*PI/180,'YXZ');
  const actor=s.parts?.[type];
  if(actor){
   const [rotation,tilt,zoom,bank,dx,dy]=viewAt(actor,u);
   root.position.x+=dx*(vertical?5.2:9.24444)/100;
   root.position.y-=dy*(vertical?9.24444:5.2)/100;
   root.scale.multiplyScalar(zoom);
   root.rotation.y+=rotation*PI/180;root.rotation.x+=tilt*PI/180;root.rotation.z+=bank*PI/180
  }
  body.position.set(0,0,0);d.pose(hinged(s.type)?openness:1);d.style(p);root.name=devices[type][0];
  if(type.startsWith('watch')&&s.type===type){
   // Pivot about the centre of the band. Keep the dial in frame during full turns.
   const offset=new T.Vector3(0,0,1.31*scale*push).applyQuaternion(root.quaternion);
   root.position.add(offset);root.position.z-=1.31*scale*push
  }
 }
 if(special==='studioPair'){
  const second=models.backDuo??=build('iphoneFold');
  second.root.name='Duo • Titanium back';
  second.root.visible=true;second.root.scale.setScalar((vertical?.72:caption?.52:.87)*zoom);
  second.root.position.set(center+(vertical?-.68:caption?-1.12:-2.45),down+(vertical?1.58:.16),-.61);
  second.root.rotation.set(.08,PI+.44-.34*e,.08,'YXZ');
  second.body.position.set(0,0,0);second.pose(0);second.style(p);
  show('iphoneFold',vertical?.19:caption?.64:1.13,vertical?-1.34:-.09,vertical?.9:caption?.74:.92,.22,-.16)
 }else if(s.type==='pair'||s.type==='duo'){
  show('phone',-.62,.14,.92);show(s.type==='pair'?'watchR':'watchS',1.03,-.39,.64,.42,-.16)
 }else if(s.type==='family'){
  show('laptop',0,.66,.84,-2.35);show('phone',1.21,-.55,vertical?.48:.57,1.05,-.12);show('watchS',-1.21,-.8,vertical?.34:.41,1.12,.16)
 }else show(s.type,0,0,1)
}

function load(id,media,key){
 const ref=id+'@'+key;
 if(sources.has(ref))return sources.get(ref);
 const m=media[id];
 if(!m)throw Error('Vir ni povezan. Ponovno izberite posnetek.');
 const p=new Promise((resolve,reject)=>{
  const movie=m.kind==='video',node=movie?document.createElement('video'):new Image();
  if(movie){node.muted=true;node.playsInline=true;node.preload='auto'}
  node.addEventListener(movie?'loadeddata':'load',()=>resolve(node),{once:true});
  node.onerror=()=>reject(Error('Medija ni mogoče odpreti: '+m.name));node.src=m.url;
 });
 sources.set(ref,p);return p
}
export function clearSources(){
 for(const p of sources.values())p.then(node=>{if(node.tagName==='VIDEO'){node.pause();node.removeAttribute('src');node.load()}},()=>{});
 sources.clear()
}
async function seek(node,frame){
 const time=(frame+.45)/30;
 if(!node.seeking&&Math.abs(node.currentTime-time)<.0001)return;
 await new Promise((ok,fail)=>{
  const end=()=>{clearTimeout(timer);node.removeEventListener('seeked',end);ok()};
  const timer=setTimeout(()=>{node.removeEventListener('seeked',end);fail(Error('Branje sličice je poteklo.'))},15000);
  node.addEventListener('seeked',end);node.currentTime=time;
 })
}
const fontStacks={
 modern:'"Plus Jakarta Sans", "Segoe UI", "Inter", system-ui, sans-serif',
 editorial:'Georgia, "Times New Roman", serif',
 tech:'"JetBrains Mono", "Cascadia Mono", Consolas, monospace'
};
function parseSegments(line){
 const parts=[];let active=false,buf='';
 for(let i=0;i<line.length;i++){
  if(line[i]==='*'){
   if(buf)parts.push({text:buf,accent:active});
   buf='';active=!active
  }else buf+=line[i]
 }
 if(buf)parts.push({text:buf,accent:active});
 return parts
}
function title(c,value,x,y,width,size,{fontFamily=fontStacks.modern,baseColor=white,accentColor=white,align='left'}={}){
 const rawLines=value.split('\n');
 let lines=[];
 c.font='600 '+size+'px '+fontFamily;
 for(const raw of rawLines){
  let active=false,line='',tokens=[];
  for(const part of parseSegments(raw)){
   for(const word of part.text.split(/(\s+)/)){
    if(!word)continue;
    tokens.push({word,accent:part.accent})
   }
  }
  // Wrap by plain text width while preserving *accent* spans
  let curPlain='',curSegs=[];
  for(const tok of tokens){
   if(/^\s+$/.test(tok.word)){
    if(!curPlain)continue;
    curSegs.push(tok);curPlain+=tok.word;continue
   }
   if(curPlain.trim()&&c.measureText(curPlain+tok.word).width>width){
    while(curSegs.length&&/^\s+$/.test(curSegs[curSegs.length-1].word))curSegs.pop();
    lines.push({segs:curSegs,plain:curPlain.trimEnd()});
    curPlain='';curSegs=[]
   }
   curSegs.push(tok);curPlain+=tok.word
  }
  while(curSegs.length&&/^\s+$/.test(curSegs[curSegs.length-1].word))curSegs.pop();
  if(curPlain.trim())lines.push({segs:curSegs,plain:curPlain.trimEnd()});
  void active;void line
 }
 if(lines.length>3&&size>36)return title(c,value,x,y,width,size-6,{fontFamily,baseColor,accentColor,align});
 const n=Math.max(...lines.map(l=>c.measureText(l.plain).width),1);
 const finalSize=size*Math.min(1,width/n);
 c.font='600 '+finalSize+'px '+fontFamily;
 const gap=Math.min(finalSize*1.12,340/Math.max(1,lines.length));
 c.textAlign='left';
 lines.forEach((line,i)=>{
  const ly=y+(i-(lines.length-1)/2)*gap;
  const lineWidth=c.measureText(line.plain).width;
  let lx=align==='right'?x-lineWidth:align==='center'?x-lineWidth/2:x;
  for(const seg of line.segs){
   c.fillStyle=seg.accent?accentColor:baseColor;
   c.fillText(seg.word,lx,ly);
   lx+=c.measureText(seg.word).width
  }
 });
 return y+((lines.length-1)/2)*gap+finalSize*.55
}
export async function draw(out,p,media,index,frame,platesOnly=false){
 let s=p.shots[index],u=frame/Math.max(1,s.frames-1),vert=p.format==='9:16';
 let w=vert?1080:1920,h=vert?1920:1080;
 const layout=s.layout||'left',bgStyle=p.bgStyle||'radial',fontFamily=fontStacks[p.font]||fontStacks.modern;
 const isLight=bgStyle==='light';
 const ink=isLight?'#11161d':white;
 const mutedInk=isLight?'#4a5565':'#c2cfd9';
 const accentOnBg=isLight?'#2c5b14':p.accent;
 const ratio=out.width/w,caption=p.alpha!=='clean'&&!!s.title.trim();
 if(renderer.domElement.width!==out.width||renderer.domElement.height!==out.height){
  renderer.setSize(out.width,out.height,false);camera.aspect=w/h;
  camera.position.z=(vert?9.24444:5.2)/(2*Math.tan(10*PI/180));camera.updateProjectionMatrix()
 }
 trim.color.set(p.metal);band.color.set(p.strap);position(s,u,vert,caption,p);
 const [logo]=await Promise.all([p.logo?load(p.logo,media,'logo'):null,...devices[s.type][1].map(async key=>{
  let b=s.screens[key];
  if(!b?.id){sample(screens[key].ctx,key,frame);screens[key].mat.map.needsUpdate=true}
  else{
   let source=await load(b.id,media,key);
   if(media[b.id].kind==='video')await seek(source,mediaFrame(b,frame,media[b.id].frames));
   paint(key,source,b.fit,b.x,b.y)
  }
  paintTapRipple(key,s,u,p)
 })]);
 updateCallouts(s,u,vert,caption,p,false);
 if(!platesOnly)renderer.render(scene,camera);
 const c=out.getContext('2d',{willReadFrequently:true});
 c.setTransform(ratio,0,0,ratio,0,0);
 c.clearRect(0,0,w,h);if(!platesOnly){
 if(!p.alpha||p.alpha==='off'){
  if(bgStyle==='light'){
   c.fillStyle='#f3f5f8';c.fillRect(0,0,w,h);
   let glow=c.createRadialGradient(w*.5,h*.36,0,w*.5,h*.36,Math.max(w,h)*.78);
   glow.addColorStop(0,'#ffffff');glow.addColorStop(.62,'#e9edf3');glow.addColorStop(1,'#d5dce6');
   c.fillStyle=glow;c.fillRect(0,0,w,h)
  }else{
   c.fillStyle=p.bg;c.fillRect(0,0,w,h);
   let glow=c.createRadialGradient(w*.7,h*.37,0,w*.7,h*.37,Math.max(w,h)*.75);
   glow.addColorStop(0,'#ffffff25');glow.addColorStop(.55,'#00000012');glow.addColorStop(1,'#00000068');
   c.fillStyle=glow;c.fillRect(0,0,w,h);
   if(bgStyle==='mesh'){
    const meshGlow=c.createRadialGradient(w*(layout==='right'?.82:.18),h*.78,0,w*(layout==='right'?.82:.18),h*.78,Math.max(w,h)*.62);
    meshGlow.addColorStop(0,p.accent+'2e');meshGlow.addColorStop(.55,p.accent+'0d');meshGlow.addColorStop(1,p.accent+'00');
    c.fillStyle=meshGlow;c.fillRect(0,0,w,h);
    const vig=c.createLinearGradient(0,0,0,h);
    vig.addColorStop(0,'#0000002e');vig.addColorStop(.3,'#00000000');vig.addColorStop(.75,'#00000000');vig.addColorStop(1,'#00000050');
    c.fillStyle=vig;c.fillRect(0,0,w,h)
   }
  }
  const shadowX=vert?540:caption?(layout==='right'?545:layout==='center'?960:1375):960;
  c.save();c.translate(shadowX,vert?1610:1004);
  c.scale(1,.095);let shadow=c.createRadialGradient(0,0,0,0,0,vert?390:435);
  shadow.addColorStop(0,isLight?'#0b152630':'#00000066');shadow.addColorStop(1,'#00000000');
  c.fillStyle=shadow;c.fillRect(-470,-470,940,940);c.restore();
 }
 c.drawImage(renderer.domElement,0,0,w,h);
 }
 if(p.alpha==='clean')return;
 const margin=vert?86:112;
 if(p.presentation&&caption){
  c.save();
  // The progress counter is baked into the same overlay in Cycles and WebGL.
  const pad=n=>String(n).padStart(2,'0'),floor=h-90;
  c.font='600 23px '+fontFamily;c.fillStyle=ink;c.textAlign='left';c.fillText(pad(index+1),margin,floor);
  c.fillStyle=isLight?'#22334433':'#bad6dd66';c.fillRect(margin+52,floor-10,174,2);
  c.fillStyle=accentOnBg;c.fillRect(margin+52,floor-10,174*(index+u)/p.shots.length,4);
  c.fillStyle=mutedInk;c.fillText(pad(p.shots.length),margin+250,floor);
  if(layout!=='center'){
   const rightAligned=!vert&&layout==='right';
   const x=rightAligned?w-margin:margin,y=vert?209:356;
   c.fillStyle=accentOnBg;c.fillRect(rightAligned?x-43:x,y-9,43,3);
   const category=({laptop:'APPLE',phone:'APPLE',iphoneFold:'APPLE',watchS:'APPLE',watchR:'GOOGLE',watchG:'SAMSUNG',galaxybook:'SAMSUNG',googlebook:'LENOVO',monitor:'APPLE',tablet:'APPLE',wide:'APPLE',pair:'TELEFON IN URA',duo:'TELEFON IN URA',family:'MACBOOK  /  IPHONE  /  WATCH',web:'BRSKALNIK'})[s.type]||'SAMSUNG';
   c.letterSpacing='3px';c.textAlign=rightAligned?'right':'left';c.fillStyle=ink;
   c.fillText(category,rightAligned?x-64:x+64,y,vert?820:605)
  }
  c.restore()
 }
 if(logo){
  let k=Math.min(240/logo.width,86/logo.height);c.drawImage(logo,margin,86,logo.width*k,logo.height*k)
 }else if(p.brand){
  if(p.presentation)c.letterSpacing='6px';
  c.font='bold 39px '+fontFamily;c.fillStyle=accentOnBg;c.textAlign='left';c.fillText(p.brand,margin,143,vert?882:650);
 }
 c.letterSpacing='0px';
 if(caption){
  if(p.presentation)c.globalAlpha=.25+.75*ease(u*6);
  c.shadowColor=isLight?'#ffffff00':'#03091680';c.shadowBlur=isLight?0:10*ratio;
  const isCenter=layout==='center';
  const isRight=!vert&&layout==='right';
  const align=isCenter?'center':isRight?'right':'left';
  const tx=isCenter?w/2:isRight?w-margin:margin;
  const ty=(vert?(isCenter?265:355):(isCenter?215:553))+18*(1-ease(u*5));
  const maxW=isCenter?(vert?900:1360):(vert?900:p.presentation?605:730);
  const fSize=isCenter?(vert?76:82):(vert?80:92);
  const bottomY=title(c,s.title,tx,ty,maxW,fSize,{fontFamily,baseColor:ink,accentColor:accentOnBg,align});
  c.shadowBlur=0;
  if(s.subtitle?.trim()){
   c.font='500 '+(vert?30:32)+'px '+fontFamily;c.fillStyle=mutedInk;c.textAlign=align;
   c.fillText(s.subtitle.trim(),tx,bottomY+(vert?38:44),maxW)
  }
  c.fillStyle=accentOnBg;c.globalAlpha=1;
  if(!p.presentation&&!isCenter)c.fillRect(isRight?w-margin-112:margin,vert?565:818,112,7);
 }
}
export async function renderPreviewFrame(p,media,shotIndex,frameIndex,maxWidth=960){
 const vert=p.format==='9:16',safeW=Math.max(320,Math.min(1920,Math.round(maxWidth)));
 const cw=vert?Math.round(safeW*9/16):safeW,ch=vert?safeW:Math.round(safeW*9/16);
 const out=canvas(cw,ch);
 try{
  await draw(out,p,media,shotIndex,frameIndex);
  return out.toDataURL('image/png').split(',')[1]
 }finally{
  clearSources()
 }
}
export async function render(job){
 const {p,media,token}=job,out=canvas(p.format==='16:9'?1920:1080,p.format==='16:9'?1080:1920);
 let n=0;
 for(let i=0;i<p.shots.length;i++){
  for(let f=0;f<p.shots[i].frames;f++){
   await draw(out,p,media,i,f);
   const pixels=await new Promise(ok=>out.toBlob(ok,'image/png'));
   const response=await fetch('/frame/'+token+'/'+n++,{method:'POST',body:pixels});
   if(!response.ok)throw Error('Izris se je prekinil pri sličici '+n)
  }
  clearSources()
 }
 return n
}
// Bake transforms from the exact same scene evaluator the editor uses.
// Geometry, UV and screen bindings are exported once, without the WebGL glint layer.
export function studioGeometry(p,index,frame=null){
 const s=p.shots[index],vert=p.format==='9:16';
 const nodes=[],objects=[],geos={},mats={},textures={};
 const start=frame??0,end=frame===null?s.frames:frame+1;
 const round=n=>Math.round(n*1e6)/1e6,values=a=>Array.from(a,round);
 function visit(o,parent=-1){
  if(o.material?.isShaderMaterial)return;
  const n={parent,name:o.name||o.type,track:[]},id=nodes.push(n)-1;objects.push(o);
  if(o.isMesh){
   const g=o.geometry,m=o.material;
   n.geo=g.id;n.mat=m.id;
   if(!geos[g.id]){
    geos[g.id]={p:values(g.attributes.position.array),uv:g.attributes.uv?values(g.attributes.uv.array):null,
     i:g.index?Array.from(g.index.array):null,normal:g.attributes.normal?values(g.attributes.normal.array):null}
   }
   if(!mats[m.id]){
    const screen=m.userData.screen,print=m.map?.image instanceof HTMLCanvasElement&&!screen;
    mats[m.id]={role:m.userData.role,rgb:values(m.color.toArray()),metal:m.metalness??0,rough:m.roughness??.32,screen,
     print:print?'print'+m.id:null,fabric:!!m.map?.isDataTexture};
    if(print)textures['print'+m.id]=m.map.image.toDataURL().split(',')[1]
   }
   if(o.userData.flex)n.bends=[]
  }
  for(const child of o.children)visit(child,id)
 }
 for(let f=start;f<end;f++){
  const u=f/Math.max(1,s.frames-1),caption=p.alpha!=='clean'&&!!s.title.trim();
  position(s,u,vert,caption,p);
  updateCallouts(s,u,vert,caption,p,true);
  if(!nodes.length){
   for(const d of Object.values(models))if(d.root.visible)visit(d.root);
   for(const c of calloutPool)if(c.grp.visible)visit(c.grp);
  }
  for(let i=0;i<objects.length;i++){
   const o=objects[i],n=nodes[i];
   if(n.bends)n.bends.push(values(o.geometry.attributes.position.array));
   if(f!==start&&o.isMesh)continue;
   n.track.push(values([...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()]))
  }
 }
 for(const n of nodes){
  if(n.track.length>1&&n.track.every(t=>t.every((v,i)=>v===n.track[0][i])))n.track.length=1
 }
 return JSON.stringify({nodes,geos,mats,textures,vert,frames:end-start,alpha:!!p.alpha&&p.alpha!=='off',background:p.bg,motion:s.motion,type:s.type,glass:p.glass??.22,light:p.light??0,shadow:p.shadow??1,lighting:p.lighting||'studio',motionBlur:p.motionBlur!==false})
}
export async function studioPlates(p,media,index,frame,sequenceKeys=null){
 const vert=p.format==='9:16',out=canvas(vert?1080:1920,vert?1920:1080);
 const s=p.shots[index],images={};
 await draw(out,p,media,index,frame,true);
 for(const key of devices[s.type][1]){
  if(sequenceKeys&&!sequenceKeys.includes(key))continue;
  images[key]=screens[key].cv.toDataURL().split(',')[1];
 }
 if(p.alpha!=='clean'&&(p.brand||p.logo||s.title)&&(!sequenceKeys||sequenceKeys.includes('overlay')))images.overlay=out.toDataURL().split(',')[1];
 return images
}

