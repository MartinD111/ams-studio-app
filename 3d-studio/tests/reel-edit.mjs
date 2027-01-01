// Native-resolution Cycles plates, editorial graphics and 30 fps assembly.
import fs from 'node:fs';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createCanvas,loadImage} from '@napi-rs/canvas';
const root=path.resolve(import.meta.dirname,'../..'),base=root+'/Blender/Showreel/',dest=root+'/Izvozi/';
const shots=JSON.parse(fs.readFileSync(base+'shots.json')),W=1920,H=1080;
const brief=[
 ['intro','En tek.','Vsi zasloni.','',67,'watchS'],
 ['laptop','MacBook Pro','14″','APPLE',78],
 ['googlebook','Googlebook','15','LENOVO',78],
 ['iphoneFold','iPhone Duo','','APPLE',96,'iphoneFold'],
 ['flip','Galaxy','Z Flip8','SAMSUNG',80],
 ['fold','Galaxy','Z Fold8','SAMSUNG',80],
 ['ultra','Galaxy','Z Fold8 Ultra','SAMSUNG',77],
 ['tri','Galaxy','Z TriFold','SAMSUNG',88],
 ['phone','iPhone','17 Pro','APPLE',78,'phone'],
 ['watchS','Apple Watch','Ultra 3','APPLE',80],
 ['watchR','Pixel Watch 4','45 mm','GOOGLE',80],
 ['tablet','iPad Pro','11″','APPLE',61],
 ['wide','iPad Pro','Ležeči prikaz','APPLE',61],
 ['monitor','Studio Display','27″','APPLE',62],
 ['tv','The Frame','55″','SAMSUNG',62],
 ['web','Spletna','aplikacija','BRSKALNIK',54],
 ['pair','iPhone in','Pixel Watch','TELEFON IN URA',52],
 ['duo','iPhone in','Watch Ultra','TELEFON IN URA',52],
 ['family','En tek.','Vsi zasloni.','MACBOOK  /  IPHONE  /  WATCH',99]
];
const pages=brief.map(([key,title,second,tag,frames,detail],i)=>({key,title,second,tag,frames,detail,number:i,cut:i&&detail?36:0}));
let total=0;
for(const s of pages){s.start=total;total+=s.frames+s.cut;s.end=total}
const pad=(n,w=2)=>String(n).padStart(w,'0'),clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>.5-.5*Math.cos(Math.PI*clamp(x)),lerp=(a,b,t)=>a+(b-a)*t;
const paper='#f6fafc',muted='#a9bfd1',accent='#cdff6a';
const photoDir=root+'/Blender/Studio 2/Detajli/';
const c=createCanvas(W,H),g=c.getContext('2d');
const pathBy=(name,frame)=>base+'Layers/'+name+'/'+pad(frame,3)+'.png';
const profiles={laptop:0,googlebook:0,flip:1,fold:1,ultra:1,tri:1,phone:2,watchS:2,watchR:2,tablet:0,wide:0,monitor:0,tv:0,web:0,pair:2,duo:2,family:2};
const backgrounds=[];
function background(id){
 if(backgrounds[id])return backgrounds[id];
 const b=createCanvas(W,H),ctx=b.getContext('2d');
 const [deep,mid,bright,rim]=[
  ['#071122','#112a49','#334f75','#6786a8'],
  ['#0d1020','#192540','#3b5176','#8a92bf'],
  ['#041319','#0d2935','#275459','#639593']][id];
 const grad=ctx.createRadialGradient(1310,748,55,1320,624,1480);
 grad.addColorStop(0,bright);grad.addColorStop(.59,mid);grad.addColorStop(1,deep);
 ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 ctx.save();ctx.translate(1270,946);ctx.scale(1,.32);
 const light=ctx.createRadialGradient(0,0,9,0,0,980);
 light.addColorStop(0,rim+'94');light.addColorStop(.48,rim+'45');light.addColorStop(1,rim+'00');
 ctx.fillStyle=light;ctx.fillRect(-990,-1000,1980,2000);ctx.restore();
 const dim=ctx.createLinearGradient(0,900,0,1080);
 dim.addColorStop(0,'#02071200');dim.addColorStop(1,'#0208137c');
 ctx.fillStyle=dim;ctx.fillRect(0,900,W,180);
 // Echo the cartographic lines of the demo, keeping the lettering clear.
 ctx.save();ctx.lineWidth=1.35;
 const fade=ctx.createLinearGradient(0,710,620,740);
 fade.addColorStop(0,'#8dcfd538');fade.addColorStop(.7,'#8dcfd511');fade.addColorStop(1,'#8dcfd500');
 ctx.strokeStyle=fade;
 for(let j=0;j<20;j++){
  ctx.beginPath();
  for(let x=-15;x<655;x+=5){
   const y=808+j*16+55*Math.sin(x/118+j/15)-34*Math.sin(x/66+j/7)+15*Math.sin(x/40+j/9);
   ctx.lineTo(x,y)
  }
  ctx.stroke()
 }
 ctx.restore();
 let pixels=ctx.getImageData(0,0,W,H),seed=43;
 for(let i=0;i<pixels.data.length;i+=4){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  let noise=(seed/4294967296-.5)*3.1;
  for(let k=0;k<3;k++)pixels.data[i+k]+=noise
 }
 ctx.putImageData(pixels,0,0);
 backgrounds[id]=b;return b
}
function line(x1,y1,x2,y2,col,lw){
 g.strokeStyle=col;g.lineWidth=lw;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()
}
function label(str,x,y,size,weight=600,color=paper,spacing=0,max=2000){
 g.fillStyle=color;g.textAlign='left';g.textBaseline='alphabetic';
 g.font=weight+' '+size+'px "Segoe UI"';
 g.letterSpacing=spacing+'px';
 const adv=g.measureText(str).width;
 if(adv>max)g.font=weight+' '+(size*max/adv)+'px "Segoe UI"';
 g.fillText(str,x,y);g.letterSpacing='0px'
}
function identity(x,y){
 g.save();g.translate(x,y);
 g.lineWidth=5;g.strokeStyle=accent;g.lineJoin='round';g.lineCap='round';
 g.beginPath();g.moveTo(0,-2);g.lineTo(13,-23);g.lineTo(24,-7);g.lineTo(38,-30);g.lineTo(50,-10);g.stroke();
 label('SLED',69,-1,35,700,paper,8);g.restore()
}
function footer(s,t){
 let x=114,y=990;
 label(pad(s.number),x,y,22,600,paper,1.3);
 line(x+48,y-8,x+233,y-8,'#bcdde34f',2);
 line(x+48,y-8,x+48+185*(s.number-1+t)/18,y-8,accent,3);
 label('18',x+253,y,22,500,muted,1.3)
}
function headline(s,fr){
 g.save();
 const p=1-Math.pow(1-clamp(fr/13),3);
 g.globalAlpha*=.25+.75*p;
 g.translate(0,(1-p)*25);
 const x=112;
 const small=s.second.includes('″')||s.second==='45 mm'||s.key==='wide';
 const family=s.key==='family';
 const y=s.second?406:450;
 line(x,y-8,x+42,y-8,accent,3);
 label(s.tag,x+62,y,22,600,accent,family?2.3:4,540);
 label(s.title,x-5,y+116,96,600,paper,-3.3,559);
 if(s.second)label(s.second,x-4,y+(small?198:218),small?57:96,small?400:600,small?muted:family?accent:paper,small?-1:-3.3,555);
 g.restore()
}
function shadow(x,y,w,h,strength){
 g.save();g.translate(x,y);g.scale(w,h);
 const grad=g.createRadialGradient(0,0,.001,0,0,1);
 grad.addColorStop(0,'rgba(0,7,18,'+strength+')');
 grad.addColorStop(.42,'rgba(0,7,18,'+strength*.67+')');
 grad.addColorStop(1,'rgba(0,7,18,0)');
 g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()
}
const stills={};
async function macro(s,t){
 let k=s.detail;
 let im=stills[k]??=await loadImage(photoDir+k+'.png');
 const title=s.key==='intro';
 const z=(title?1.23:1.41)+.078*ease(t);
 const x=title?515-76*ease(t):92-98*ease(t);
 g.drawImage(im,x,540-im.height*z*.5,im.width*z,im.height*z);
 const grad=g.createLinearGradient(0,0,title?1140:920,0);
 grad.addColorStop(0,'#06131e');grad.addColorStop(.42,'#06131ef9');grad.addColorStop(.71,'#06131ec9');grad.addColorStop(1,'#06131e00');
 g.fillStyle=grad;g.fillRect(0,0,W,H);
 identity(112,114);
 if(title){
  const progress=1-(1-clamp(t*3))**3;
  g.save();g.globalAlpha=progress;label('En tek.',102,491+(1-progress)*31,143,600,paper,-5.7);g.restore();
  const below=1-(1-clamp((t-.1)*3))**3;
  g.save();g.globalAlpha=below;label('Vsi zasloni.',102,651+(1-below)*29,143,600,accent,-5.8,760);g.restore();
  label('AMS  /  STUDIO',113,987,23,600,muted,4)
 }else{headline(s,Math.floor(t*40));footer(s,t*.25)}
}
function chooseLayer(s,j){
 const count=shots[s.key][0];
 return Math.max(0,Math.min(count-1,j-4))
}
async function drawShot(s,local,preview=false){
 g.resetTransform();g.globalAlpha=1;g.fillStyle='#06131e';g.fillRect(0,0,W,H);
 const j=local-s.cut,t=clamp(j/(s.frames-1)),k=s.key;
 if(j<0||k==='intro')await macro(s,k==='intro'?t:local/s.cut);
 else if(k==='iphoneFold'){
  let im=await loadImage(root+'/Blender/Duo-FullHD/frames/AMS-'+pad(j+1,4)+'.png');
  g.drawImage(im,0,0);
  identity(112,114);
  label('iPhone Duo',112,918,34,600,paper,-.4);footer(s,.25+t*.75)
 }else{
  const [count,w,h]=shots[k];
  let f=chooseLayer(s,j),src=pathBy(k,f);
  if(preview&&!fs.existsSync(src)){
   f=[0,count>>2,count>>1,count-1].reduce((a,b)=>Math.abs(b-f)<Math.abs(a-f)?b:a,0);
   src=base+'Checks2/'+k+'/'+pad(f,3)+'.png';
   if(!fs.existsSync(src))src=src.replace('Checks2','Checks')
  }
  const image=await loadImage(src);
  const x0=k==='phone'||k==='flip'?1230:1252;
  const x=x0+28*(1-ease(t*2.7)),y=515-6*ease(t)+10*(1-ease(t*3));
  const z=.947+.053*ease(t);
  const width=({'phone':304,'flip':351,'watchS':420,'watchR':410,'tablet':436,'ultra':406})[k]||561;
  const lift=k==='laptop'||k==='googlebook'?157*(1-ease(t*1.6)):k==='flip'?122*(1-ease(t*1.5)):0;
  const sy=y+h*z*.5-lift;
  g.drawImage(background(profiles[k]),0,0);
  shadow(x,sy+22,width*1.24,62,.44);
  shadow(x,sy+16,width*.89,22,.58);
  g.imageSmoothingQuality='high';
  g.drawImage(image,Math.round(x-w*z/2),Math.round(y-h*z/2),Math.round(w*z),Math.round(h*z));
  identity(112,114);headline(s,j);footer(s,s.cut?.25+t*.75:t);
 }
 if(s.key==='intro'&&local<8){g.fillStyle='rgba(2,7,12,'+(1-ease(local/8))+')';g.fillRect(0,0,W,H)}
 if(s.key==='family'&&j>=s.frames-15){g.fillStyle='rgba(2,7,12,'+ease((j-s.frames+15)/14)+')';g.fillRect(0,0,W,H)}
}
function chapter(s){
 return ({intro:'Sled · En tek. Vsi zasloni.',family:'MacBook Pro, iPhone in Apple Watch',apple:'Apple Watch Ultra 3',pair:'iPhone in Pixel Watch 4',duo:'iPhone in Apple Watch Ultra 3',googlebook:'Lenovo Googlebook 15',wide:'iPad Pro 11″ · ležeče'})[s.key]||[s.title,s.second].filter(Boolean).join(' ')
}
if(process.argv[2]==='preview'){
 const all=pages.flatMap(s=>s.cut?[[s,24],[s,s.cut+s.frames-12]]:[[s,s.frames-17]]);
 const canvas=createCanvas(3*560,Math.ceil(all.length/3)*315),ctx=canvas.getContext('2d');
 for(let i=0;i<all.length;i++){
  const [s,f]=all[i];
  await drawShot(s,f,true);ctx.drawImage(c,i%3*560,Math.floor(i/3)*315,560,315)
 }
 fs.writeFileSync(base+'preview.jpg',canvas.toBuffer('image/jpeg',96));
 console.log(total,'frames',total/30,'seconds')
}
const main=dest+'Sled-Vse-naprave-Cycles-1080p.mp4',metadata=base+'chapters.txt';
const clips=dest+'Sled-Kadri/';
const caption=s=>chapter(s).replaceAll('″',' in').replaceAll('·','-').replace(/\.$/,'');
const title=s=>pad(s.number)+' - '+caption(s)+'.mp4';
function manifest(){
 fs.writeFileSync(metadata,';FFMETADATA1\ntitle=Sled · En tek. Vsi zasloni.\nartist=AMS Studio\n'+pages.map(s=>'[CHAPTER]\nTIMEBASE=1/30\nSTART='+s.start+'\nEND='+s.end+'\ntitle='+chapter(s)+'\n').join(''));
 fs.writeFileSync(base+'timeline.json',JSON.stringify(pages,null,2))
}
function runProbe(file){
 return JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames,pix_fmt,r_frame_rate,duration,color_space:chapter=start_time,end_time:chapter_tags=title','-of','json',file],{encoding:'utf8',windowsHide:true}))
}
function check(file,n,chap=false){
 const r=runProbe(file),v=r.streams[0];
 if(v.width!==W||v.height!==H||v.codec_name!=='h264'||v.pix_fmt!=='yuv420p'||v.r_frame_rate!=='30/1'||+v.nb_read_frames!==n||Math.abs(+v.duration-n/30)>.002)throw Error('Incorrect video '+file+': '+JSON.stringify(v));
 if(chap&&(r.chapters.length!==pages.length||r.chapters.some((ch,i)=>Math.abs(+ch.start_time-pages[i].start/30)>.016)))throw Error('Incorrect chapters');
 return r
}
function encode(file,count,options=[]){
 const p=spawn('ffmpeg',['-v','error','-nostdin','-y','-f','rawvideo','-pix_fmt','rgba','-s','1920x1080','-framerate','30','-i','pipe:0',...options,'-frames:v',String(count),'-an','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-preset','medium','-threads','5','-crf','14','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit'],windowsHide:true});
 const exit=new Promise((ok,fail)=>{p.once('error',fail);p.on('close',code=>code===0?ok():fail(Error('FFmpeg '+code)))});
 return {async frame(){
  const data=c.data();
  await new Promise((ok,fail)=>p.stdin.write(data,e=>e?fail(e):ok()))
 },async finish(){p.stdin.end();await exit},stop(){p.kill()}}
}
function pngReady(src){
 if(!fs.existsSync(src)||fs.statSync(src).size<128)return false;
 const a=Buffer.alloc(8),fd=fs.openSync(src,'r');
 try{fs.readSync(fd,a,0,8,fs.statSync(src).size-8)}finally{fs.closeSync(fd)}
 return a.toString('ascii',0,4)==='IEND'
}
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
async function checkPlate(src,name,f){
 const [n,w,h]=shots[name],im=await loadImage(src);
 if(im.width!==w||im.height!==h)throw Error('Dimensions '+src);
 const cv=createCanvas(164,132),ctx=cv.getContext('2d');ctx.drawImage(im,0,0,164,132);
 const data=cv.data();let purple=0,clipped=0,painted=0;
 for(let y=0;y<132;y++)for(let x=0;x<164;x++){
  const i=(y*164+x)*4;
  if(data[i+3]<120)continue;
  painted++;
  if(data[i]>175&&data[i+1]<110&&data[i+2]>175)purple++;
  if(!x||!y||y===131||x===163)clipped++
 }
 if(purple>3||clipped>5||painted<175)throw Error('Check device '+name+' '+f+' • '+JSON.stringify({purple,clipped,painted}))
}
async function shotVideo(s){
 if(shots[s.key]){
  const n=shots[s.key][0];
  const end=Date.now()+55*60*1000;
  while(!pngReady(pathBy(s.key,n-1))){
   if(Date.now()>end)throw Error(s.key+' renderer timeout');
   await sleep(3500);
  }
  for(let f=0;f<n;f++)await checkPlate(pathBy(s.key,f),s.key,f)
 }
 const dst=clips+title(s),tmp=base+s.key+'.partial.mp4';
 const encoder=encode(tmp,s.frames+s.cut);
 try{
  for(let f=0;f<s.frames+s.cut;f++){
   await drawShot(s,f);
   if(f===s.frames+s.cut-(s.key==='family'?26:12)||s.cut&&f===s.cut-3)fs.writeFileSync(base+'Review/'+s.key+(f<s.cut?'-macro':'')+'.jpg',c.toBuffer('image/jpeg',96));
   await encoder.frame();
  }
  await encoder.finish();
  check(tmp,s.frames+s.cut);
  fs.renameSync(tmp,dst);
  console.log(new Date().toISOString(),'OK',s.key,dst,s.frames+s.cut);
 }catch(e){encoder.stop();throw e}
}
function master(){
 const list=pages.map(s=>"file '"+(clips+title(s)).replaceAll('\\','/')+"'\nduration "+((s.frames+s.cut)/30).toFixed(9)).join('\n');
 fs.writeFileSync(base+'concat.ffconcat','ffconcat version 1.0\n'+list+'\n');
 const file=base+'showreel.partial.mp4';
 execFileSync('ffmpeg',['-v','error','-xerror','-y','-f','concat','-safe','0','-i',base+'concat.ffconcat','-f','ffmetadata','-i',metadata,'-map','0:v:0','-map_metadata','1','-map_chapters','1','-c:v','copy','-video_track_timescale','30000','-movflags','+faststart',file],{windowsHide:true});
 const report=check(file,total,true);fs.writeFileSync(base+'verified.json',JSON.stringify(report,null,2));fs.renameSync(file,main);
 console.log('FINAL',report.streams[0],report.chapters.length)
}
if(['render','assemble','test'].includes(process.argv[2])){
 fs.mkdirSync(clips,{recursive:true});fs.mkdirSync(base+'Review/',{recursive:true});manifest();
 if(process.argv[2]!=='assemble'){
  for(const s of pages){
   if(process.argv[2]==='test'&&s.number>1)break;
   if(fs.existsSync(clips+title(s))&&!process.argv.includes('force')){check(clips+title(s),s.frames+s.cut);continue}
   await shotVideo(s)
  }
 }
 if(process.argv[2]!=='test')master()
}

