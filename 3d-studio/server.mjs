import {plan,providers,getMcpClientStatuses} from './director.mjs';
import {dispatchRpc,handleTool,tools as mcpTools} from './mcp-core.mjs';
import {startTunnel,stopTunnel,getTunnelState,tunnelBinaries} from './tunnel.mjs';
import {buildOpenApiSpec,chatgptInstructions} from './chatgpt.mjs';
import {recordWebApp} from './recorder.mjs';
import {createZip,readZip} from './package.mjs';
import {writeSfxWav} from './sfx.mjs';
import {getDataDir,getOutputDir,launchBrowser} from './platform.mjs';
import {getNleStatus,listProjectMedia,sendMediaToTimeline} from './concat-bridge.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn,execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID,randomBytes} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {chromium} from 'playwright-core';
import {buildSync} from 'esbuild';
import {collect,generate,blenderExe} from './blender.mjs';
import {validate,length,devices,project,shot,binding} from './public/model.mjs';
import {portfolio,brandPalettes} from './public/portfolio.mjs';
const exec=promisify(execFile),here=import.meta.dirname;
const port=Number(process.env.AMS_PORT||4276),origin='http://127.0.0.1:'+port;
const data=getDataDir();
const dataParent=path.dirname(data);
const tokenFile=path.join(dataParent,'api-token');
const tunnelSecretFile=path.join(dataParent,'tunnel-secret');
const projectFile=path.join(dataParent,'current-project.json');
const output=getOutputDir(here);
for(let dir of [data,output])fs.mkdirSync(dir,{recursive:true});
let apiToken='';
try{apiToken=fs.readFileSync(tokenFile,'utf8').trim()}catch{}
if(!apiToken){apiToken=randomBytes(32).toString('hex');fs.writeFileSync(tokenFile,apiToken,{encoding:'utf8'})}
let tunnelSecret='';
try{tunnelSecret=fs.readFileSync(tunnelSecretFile,'utf8').trim()}catch{}
if(!tunnelSecret){tunnelSecret=randomBytes(12).toString('hex');fs.writeFileSync(tunnelSecretFile,tunnelSecret,{encoding:'utf8'})}
let currentProject=null;
try{currentProject=JSON.parse(fs.readFileSync(projectFile,'utf8'))}catch{}
const sseClients=new Set();
function broadcast(event,payload){
 const msg='event: '+event+'\ndata: '+JSON.stringify(payload)+'\n\n';
 for(const res of sseClients){try{res.write(msg)}catch{sseClients.delete(res)}}
}
setInterval(()=>{
 for(const res of sseClients){try{res.write(': keepalive\n\n')}catch{sseClients.delete(res)}}
},25000).unref();
for(let bin of ['ffmpeg','ffprobe'])execFileSync(bin,['-version'],{windowsHide:true,stdio:'ignore'});
const library=Object.create(null),jobs=new Map();
for(const name of fs.readdirSync(data).filter(f=>/^[0-9a-f-]{36}\.json$/.test(f))){
 try{
  const m=JSON.parse(fs.readFileSync(path.join(data,name),'utf8'));
  if(m.id+'.json'===name&&['video','audio','image'].includes(m.kind)&&fs.existsSync(local(m)))library[m.id]=m
 }catch{console.warn('Neveljaven opis medija',name)}
}
function local(m){return path.join(data,m.id+({video:'.mp4',audio:'.m4a',image:'.png'})[m.kind])}
const buildScene=()=>buildSync({absWorkingDir:here,entryPoints:['public/scene.js'],format:'esm',bundle:true,write:false,minify:true}).outputFiles[0].contents;
const bundle=buildScene();
const head={'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self' http://127.0.0.1:* http://localhost:*; base-uri 'none'","Referrer-Policy":"no-referrer"};
const ffopts={windowsHide:true,maxBuffer:2e6,timeout:900000};
async function probe(filename){
 const {stdout}=await exec('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-show_streams','-show_format','-of','json',filename],ffopts);
 const info=JSON.parse(stdout);
 return {format:info.format,video:info.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic),audio:info.streams.find(s=>s.codec_type==='audio')}
}
const maxUpload=2*1024**3;
async function uploadFromFile(input,name){
 const ext=path.extname(name).toLowerCase();
 if(!/^\.(mp4|mov|m4v|webm|mkv|avi|png|jpe?g|webp|wav|m4a|mp3|aac|ogg|flac)$/.test(ext))throw Error('Nepodprta vrsta datoteke.');
 const id=randomUUID();
 let file;
 try{
  const {video,audio,format}=await probe(input);
  if(!video&&!audio)throw Error('Ni slike ali zvoka.');
  let still=/^\.(png|jpe?g|webp)$/.test(ext);
  if(still&&!video)throw Error('Datoteka ni slika.');
  const kind=still?'image':video?'video':'audio';
  if(!still&&Number(format.duration)>3600)throw Error('Posnetek je daljši od ene ure.');
  const isHdr=video&&['smpte2084','arib-std-b67'].includes(video.color_transfer);
  const m={id,kind,name:name.slice(0,200),url:'/media/'+id,created:Date.now(),...(isHdr?{hdrConverted:true}:{})};
  file=local(m);
  const scale="scale=w='min(1920,iw)':h='min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2:reset_sar=1";
  const tonemap='zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p';
  const vf=(isHdr?tonemap+',':'')+scale;
  let args=['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',input,'-map_metadata','-1'];
  if(video)args.push('-map','0:'+video.index);
  if(still)args.push('-frames:v','1','-vf',vf,'-an','-c:v','png');
  else{
   if(video)args.push('-vf','setpts=PTS-STARTPTS,fps=30,'+vf,'-c:v','libx264','-threads','4','-g','12','-bf','0','-preset','veryfast','-crf','15','-pix_fmt','yuv420p');
   if(audio)args.push('-map','0:'+audio.index,'-c:a','aac','-b:a','192k','-ac','2','-ar','48000');
   args.push('-movflags','+faststart')
  }
  await exec('ffmpeg',args.concat(file),ffopts);
  const prepared=await probe(file);
  Object.assign(m,{width:prepared.video?.width,height:prepared.video?.height,audio:!!prepared.audio,
   duration:Number(prepared.format.duration)||0,frames:Number(prepared.video?.nb_frames)||1});
  if(kind==='video'&&(!prepared.video||!prepared.video.nb_frames))throw Error('Napaka pri pripravi videa.');
  fs.writeFileSync(path.join(data,id+'.json'),JSON.stringify(m));
  library[id]=m;broadcast('media',{media:library});return m
 }catch(err){
  if(file)fs.rmSync(file,{force:true});
  if(err.stderr!==undefined){console.error(err.stderr);throw Error('Pretvorba ni uspela. Preverite datoteko in prostor na disku.')}
  throw err
 }
}
async function upload(req,name){
 const ext=path.extname(name).toLowerCase();
 if(!/^\.(mp4|mov|m4v|webm|mkv|avi|png|jpe?g|webp|wav|m4a|mp3|aac|ogg|flac)$/.test(ext))throw Error('Nepodprta vrsta datoteke.');
 const input=path.join(data,randomUUID()+'.incoming'+ext);
 let size=0;
 try{
  await pipeline(req,new Transform({transform(chunk,_,cb){size+=chunk.length;cb(size>maxUpload?Error('Največja velikost je 2 GB.'):null,chunk)}}),fs.createWriteStream(input,{flags:'wx'}));
  return await uploadFromFile(input,name)
 }finally{fs.rmSync(input,{force:true})}
}
function serveFile(req,res,file,mime,attachment=false){
 const size=fs.statSync(file).size;
 const r=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
 let start=r?Number(r[1]):0,end=r&&r[2]?Math.min(size-1,Number(r[2])):size-1;
 if(start>end){res.writeHead(416);return res.end()}
 res.writeHead(r?206:200,{...head,'Content-Type':mime,'Accept-Ranges':'bytes','Content-Length':end-start+1,...(r?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{}),...(attachment?{'Content-Disposition':'attachment; filename="'+path.basename(file)+'"'}:{})});
 let stream=fs.createReadStream(file,{start,end});res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res)
}
async function body(req,limit){
 let bytes=0,parts=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>limit)throw Error('Prevelika zahteva.');parts.push(chunk)}
 return Buffer.concat(parts,bytes)
}
const view=j=>({phase:j.phase,id:j.id,status:j.status,done:j.done,total:j.total,error:j.error,files:j.files});
let active,frameHandler;
async function encode(j,p,browser){
 const vertical=p.format==='9:16',frames=length(p),token=randomUUID();
 const stem=p.name.normalize('NFKD').replace(/[^a-z0-9_-]+/gi,'-').slice(0,55)||'AMS';
 const name=stem+'-'+j.id.slice(0,8)+'-'+(vertical?'9x16':'16x9')+'.mp4';
 const file=path.join(output,name),tmp=file+'.partial.mp4';
 const sfxFile=p.sfx?path.join(os.tmpdir(),'ams-sfx-'+j.id+'.wav'):null;
 const hasAudio=!!p.audio||!!sfxFile;
 const page=await browser.newPage();
 let proc,finished,errors='',current=0;
 try{
  if(sfxFile)writeSfxWav(p,sfxFile,0,frames);
  await page.goto(origin+'/render');
  await page.waitForFunction(()=>!!window.exportMovie);
  const args=['-v','error','-nostdin','-f','image2pipe','-vcodec','png','-framerate','30','-i','pipe:0'];
  if(p.audio&&sfxFile){
   args.push('-i',local(library[p.audio]),'-i',sfxFile,'-filter_complex','[1:a]volume='+p.volume+',apad[v];[2:a]volume=0.85,apad[s];[v][s]amix=inputs=2:duration=longest:normalize=0[a]','-map','0:v','-map','[a]','-c:a','aac','-b:a','192k','-ar','48000','-t',String(frames/30));
  }else if(p.audio){
   args.push('-i',local(library[p.audio]),'-map','0:v','-map','1:a:0','-af','volume='+p.volume+',apad','-c:a','aac','-b:a','192k','-ar','48000','-t',String(frames/30));
  }else if(sfxFile){
   args.push('-i',sfxFile,'-map','0:v','-map','1:a:0','-af','volume=0.85,apad','-c:a','aac','-b:a','192k','-ar','48000','-t',String(frames/30));
  }else args.push('-an');
  args.push('-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-crf','16','-preset','veryfast','-movflags','+faststart',tmp);
  proc=spawn('ffmpeg',args,{windowsHide:true,stdio:['pipe','ignore','pipe']});
  proc.stderr.on('data',d=>errors=(errors+d).slice(-1800));
  proc.stdin.on('error',()=>{});
  finished=new Promise(resolve=>{proc.once('close',resolve);proc.once('error',()=>resolve(-1))});
  j.proc=proc;
  frameHandler=async(req,path)=>{
   if(j.cancelled||path!=='/frame/'+token+'/'+current||current>=frames)throw Error('Napačno zaporedje sličic.');
   const data=await body(req,12*1024*1024);
   if(data.length<24||data.toString('ascii',1,4)!=='PNG'||proc.exitCode!==null)throw Error('Nepopolna sličica.');
   await new Promise((ok,fail)=>proc.stdin.write(data,e=>e?fail(e):ok()));
   current++;j.done++
  };
  if(j.cancelled)throw Error('Preklicano');
  let n=await page.evaluate(opts=>window.exportMovie(opts),{p,media:library,token});
  proc.stdin.end();
  if(await finished!==0||n!==frames||current!==frames)throw Error('Kodiranje ni uspelo. '+errors);
  const check=await probe(tmp);
  if(Number(check.video?.nb_frames)!==frames||!!check.audio!==hasAudio)throw Error('Število sličic ali zvočna steza se ne ujema.');
  if(!j.cancelled){fs.renameSync(tmp,file);j.files.push(name)}
 }finally{
  frameHandler=null;
  if(proc&&proc.exitCode===null){proc.kill();await finished}
  j.proc=null;
  await page.close().catch(()=>{});
  fs.rmSync(tmp,{force:true});
  if(sfxFile)fs.rmSync(sfxFile,{force:true})
 }
}

// Blender renders fully independent shots. In video mode, stream the finished
// PNG frames to one encoder so that the original audio stays on the project clock.
async function cycles(j,p,browser,part=null){
 const {mode,shot,frame,quality,engine='cycles'}=part===null?j.settings:{...j.settings,mode:'shot',shot:part,frame:0};
 const alpha=!!p.alpha&&p.alpha!=='off',ext=alpha?'.mov':'.mp4';
 const selected=mode!=='project';
 const picks=selected?[shot]:p.shots.map((_,i)=>i);
 const start=p.shots.slice(0,selected?shot:0).reduce((a,s)=>a+s.frames,0);
 const total=picks.reduce((n,i)=>n+p.shots[i].frames,0);
 const tag=engine==='eevee'?'EEVEE':'Cycles';
 const stem=(p.name.normalize('NFKD').replace(/[^a-z0-9_-]+/gi,'-').slice(0,46)||'AMS')+'-'+tag+'-'+j.id.slice(0,8)+'-'+p.format.replace(':','x')+(part===null?'':'-'+String(part+1).padStart(2,'0')+'-'+p.shots[part].type);
 const page=await browser.newPage();
 let encoder,exit,err='',tmp,finished=j.done;
 try{
  for(const i of picks){
   if(j.cancelled)return;
   await page.goto(origin+'/render');await page.waitForFunction(()=>!!window.studioGeometry);
   const source=p.shots[i],isStill=mode==='image',model=mode==='model';
   const folder=path.join(output,stem+'-'+String(i+1).padStart(2,'0'));
   j.phase='Priprava kadra '+(i+1);
   const disk=fs.statfsSync(output);
   const estimate=(isStill?1:source.frames)*((alpha?12:8)+devices[source.type][1].length*3)*1024*1024;
   if(disk.bavail*disk.bsize<estimate+750000000)throw Error('Premalo prostora za vmesne datoteke. Izvozi krajši kader.');
   await collect(page,p,library,i,folder,{frame:isStill?frame:null,samples:quality==='proof'?5:quality==='high'?48:quality==='studio'?12:16,percent:quality==='proof'?50:100,render:!model,stillArt:model||isStill,engine},j);
   if(j.cancelled)return;
   // Release WebGL and video decoders while Cycles owns the GPU.
   await page.goto('about:blank');
   j.phase=model?'Izdelava modela':'Blender '+tag+' · kader '+(i+1);
   await generate(folder,j,n=>{j.done=finished+n},engine);
   if(j.cancelled)return;
   // The blend retains all external source frames in its own directory.
   j.files.push(path.basename(folder)+'/Studio.blend');
   if(model){j.done=1;return}
   const frames=path.join(folder,'frames');
   if(isStill){fs.copyFileSync(path.join(frames,'AMS-0001.png'),path.join(output,stem+'.png'));j.files.unshift(stem+'.png');return}
   j.phase='Kodiranje videa';
   if(!encoder){
    tmp=path.join(output,stem+'.partial'+ext);
    const args=['-nostdin','-v','error','-f','image2pipe','-vcodec','png','-framerate','30','-i','pipe:0'];
    const useSfx=!!p.sfx;
    if(useSfx){
     j.sfxFile=path.join(os.tmpdir(),'ams-sfx-'+j.id+'-'+start+'.wav');
     writeSfxWav(p,j.sfxFile,start,total);
    }
    if(p.audio&&useSfx)args.push('-i',local(library[p.audio]),'-i',j.sfxFile,'-filter_complex','[1:a]volume='+p.volume+',apad,atrim=start='+start/30+':duration='+total/30+',asetpts=PTS-STARTPTS[v];[2:a]volume=0.85,apad,atrim=0:'+total/30+',asetpts=PTS-STARTPTS[s];[v][s]amix=inputs=2:duration=longest:normalize=0[a]','-map','0:v','-map','[a]','-c:a','aac','-b:a','192k');
    else if(p.audio)args.push('-i',local(library[p.audio]),'-filter_complex','[1:a]volume='+p.volume+',apad,atrim=start='+start/30+':duration='+total/30+',asetpts=PTS-STARTPTS[a]','-map','0:v','-map','[a]','-c:a','aac','-b:a','192k');
    else if(useSfx)args.push('-i',j.sfxFile,'-filter_complex','[1:a]volume=0.85,apad,atrim=0:'+total/30+',asetpts=PTS-STARTPTS[a]','-map','0:v','-map','[a]','-c:a','aac','-b:a','192k');
    args.push('-vf','scale=out_color_matrix=bt709:out_range=tv,format='+(alpha?'yuva444p10le':'yuv420p'),'-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709');
    if(alpha)args.push('-c:v','prores_ks','-profile:v','4','-alpha_bits','16','-vendor','apl0','-threads','6');
    else args.push('-c:v','libx264','-preset','medium','-crf','14');
    args.push('-movflags','+faststart',tmp);
    encoder=spawn('ffmpeg',args,{windowsHide:true,stdio:['pipe','ignore','pipe']});
    encoder.stderr.on('data',d=>err=(err+d).slice(-600));
    encoder.stdin.on('error',()=>{});
    exit=new Promise(ok=>{encoder.on('error',()=>ok(-1));encoder.on('close',ok)})
   }
   j.proc=encoder;
   for(let f=1;f<=source.frames;f++){
    if(j.cancelled)return;
    const buf=await fs.promises.readFile(path.join(frames,'AMS-'+String(f).padStart(4,'0')+'.png'));
    await new Promise((ok,fail)=>encoder.stdin.write(buf,e=>e?fail(e):ok()))
   }
   finished+=source.frames;
   j.proc=null
  }
  encoder.stdin.end();
  if(await exit!==0)throw Error('FFmpeg: '+err);
  const check=await probe(tmp);
  if(+check.video.nb_frames!==total||!!check.audio!==!!(p.audio||p.sfx))throw Error('Napačna dolžina videa ali zvoka.');
  if(!j.cancelled){
   if(alpha&&!(check.video.codec_name==='prores'&&check.video.pix_fmt.startsWith('yuva')))throw Error('Izvoženi video nima kanala alfa.');
   fs.renameSync(tmp,path.join(output,stem+ext));j.files.unshift(stem+ext);
   if(alpha)return;
   // Only delete renderer outputs generated by this job after verifying its MP4.
   for(const rel of j.files.filter(f=>f.startsWith(stem+'-')&&f.endsWith('/Studio.blend'))){
    const folder=path.join(output,path.dirname(rel),'frames');
    for(const entry of fs.readdirSync(folder))if(/^AMS-\d{4}\.png$/.test(entry))fs.unlinkSync(path.join(folder,entry))
   }
  }
 }finally{
  if(encoder&&encoder.exitCode===null){encoder.kill();await exit}
  if(tmp)fs.rmSync(tmp,{force:true});
  if(j.sfxFile){fs.rmSync(j.sfxFile,{force:true});j.sfxFile=null}
  await page.close().catch(()=>{})
 }
}
async function run(j,p,formats){
 try{
  j.browser=await launchBrowser(chromium);
  for(let format of formats)if(!j.cancelled){
   if(j.settings?.mode==='clips'){
    for(let i=0;i<p.shots.length&&!j.cancelled;i++)await cycles(j,{...p,format},j.browser,i);
   }else if(j.settings)await cycles(j,{...p,format},j.browser);
   else await encode(j,{...p,format},j.browser);
  }
 }catch(e){if(!j.cancelled){console.error(e);j.error=e.message.slice(0,420)}}
 finally{
  await j.browser?.close().catch(()=>{});j.browser=null;active=null;
  j.status=j.cancelled?'cancelled':j.error?'error':'done'
 }
}

const staticFiles={'/story.mjs':['story.mjs','text/javascript'],'/portfolio.mjs':['portfolio.mjs','text/javascript'],'/':['index.html','text/html'],'/editor.js':['editor.js','text/javascript'],'/app.css':['app.css','text/css'],'/model.mjs':['model.mjs','text/javascript'],'/render.js':['render.js','text/javascript']};
async function ensurePortfolioFile(filename,label){
 const existing=Object.values(library).find(m=>m.name===label);
 if(existing)return existing;
 const full=path.join(here,'public','portfolio',filename);
 if(!fs.existsSync(full))return null;
 return await uploadFromFile(full,label);
}
async function buildPortfolioPromo(opts={}){
 const item=portfolio.find(x=>x.slug===opts.slug);
 if(!item)throw Error('Projekt ni najden: '+opts.slug);
 const mode=opts.mode==='live'?'live':'screenshot';
 const dev=opts.device&&Object.hasOwn(devices,opts.device)?opts.device:item.device||'laptop';
 const format=opts.format==='9:16'?'9:16':'16:9';
 const logoItem=item.logo?await ensurePortfolioFile(item.logo,'AMS-Logo-'+item.logo):null;
 let primaryMedia=null,secondaryMedia=null;
 if(mode==='live'){
  const rec=await recordWebApp({url:item.url,device:dev,duration:Math.max(2,Math.min(15,Number(opts.duration)||4)),autoScroll:true,colorScheme:'dark',cursor:true,name:item.slug+'-live'});
  try{primaryMedia=await uploadFromFile(rec.webmPath,item.slug+'-live-'+rec.slot+'.webm')}
  finally{fs.rmSync(rec.tmpDir,{recursive:true,force:true})}
 }else if(item.image){
  primaryMedia=await ensurePortfolioFile(item.image,item.slug+'-screen.png');
  if(item.secondaryImage)secondaryMedia=await ensurePortfolioFile(item.secondaryImage,item.slug+'-hero.png');
 }
 const p=project('blank');
 Object.assign(p,{
  name:item.title.replace(/\.$/,'')+' · AMS Promo',
  brand:item.brand||'AMS SOLUTIONS',
  bg:item.bg||'#08182d',
  accent:item.accent||'#2E6FF2',
  bgStyle:item.bgStyle||'mesh',
  lighting:item.lighting||'keynote',
  font:item.font||'modern',
  logo:logoItem?logoItem.id:'',
  format,
  presentation:false,
  motionBlur:true,
  sfx:true
 });
 const bind=(id,fit='cover')=>id?{...binding(id),fit,y:0}:undefined;
 const mainId=primaryMedia?.id||'',altId=secondaryMedia?.id||mainId;
 const isPhone=dev==='phone';
 const s1={...shot(dev,item.headline||item.title,3.6),motion:isPhone?'turn':'reel',layout:'left',subtitle:item.subtitle||item.category,callouts:item.callouts?structuredClone(item.callouts):[{badge:item.category.split('&')[0].trim().slice(0,22),title:item.title.slice(0,36),label:'AMS Solutions',x:-14,y:-24,z:1.2,style:'glass',enter:.14,exit:.92}],screens:{}};
 for(const k of devices[dev][1])if(mainId)s1.screens[k]=bind(mainId,isPhone?'cover':'cover');
 const midDev=isPhone?'iphoneFold':'web';
 const s2={...shot(midDev,'Zasnovano za *rezultate.*',3.4),motion:midDev==='iphoneFold'?'reveal':'turn',layout:'right',subtitle:item.url.replace(/^https?:\/\//,'').replace(/\/$/,''),tap:{x:.52,y:.46,at:.38},screens:{}};
 for(const k of devices[midDev][1])if(altId)s2.screens[k]=bind(altId,'cover');
 const endDev=isPhone?'duo':'family';
 const s3={...shot(endDev,item.title,3.2),motion:'float',layout:'center',subtitle:'Designed & Engineered by AMS Solutions',screens:{}};
 for(const k of devices[endDev][1])if(mainId)s3.screens[k]=bind(mainId,'cover');
 p.shots=[s1,s2,s3];
 validate(p,library);
 currentProject=p;
 fs.writeFileSync(projectFile,JSON.stringify(p,null,2));
 broadcast('project',{p,source:'portfolio'});
 return {project:p,mediaIds:[mainId,altId,logoItem?.id].filter(Boolean),item};
}
async function renderSinglePreview(p,shotIndex,frameIndex,engine,width){
 const previewDir=path.join(output,'Previews');
 fs.mkdirSync(previewDir,{recursive:true});
 const name='preview-'+randomUUID()+'.png';
 const dest=path.join(previewDir,name);
 const browser=await launchBrowser(chromium);
 let tmpDir;
 try{
  const page=await browser.newPage();
  await page.goto(origin+'/render');
  if(engine==='webgl'){
   await page.waitForFunction(()=>!!window.renderPreviewFrame);
   const b64=await page.evaluate(a=>window.renderPreviewFrame(...a),[p,library,shotIndex,frameIndex,width]);
   fs.writeFileSync(dest,Buffer.from(b64,'base64'));
  }else{
   if(!fs.existsSync(blenderExe))throw Error('Blender ni nameščen. Nastavi AMS_BLENDER.');
   await page.waitForFunction(()=>!!window.studioGeometry);
   tmpDir=fs.mkdtempSync(path.join(os.tmpdir(),'ams-prev-'));
   await collect(page,p,library,shotIndex,tmpDir,{frame:frameIndex,samples:5,percent:50,render:true,stillArt:true,engine},{});
   await page.goto('about:blank');
   await generate(tmpDir,{},()=>{},engine);
   fs.copyFileSync(path.join(tmpDir,'frames','AMS-0001.png'),dest);
  }
  return {file:'Previews/'+name,path:dest,url:'/exports/Previews/'+name};
 }finally{
  await browser.close().catch(()=>{});
  if(tmpDir)fs.rmSync(tmpDir,{recursive:true,force:true});
 }
}
function chatgptInfo(){
 const t=getTunnelState(),base=t.url?t.url+'/t/'+tunnelSecret:null;
 return {
  ...t,
  binaries:tunnelBinaries,
  localMcpUrl:origin+'/mcp',
  localOpenApiUrl:origin+'/t/'+tunnelSecret+'/openapi.json',
  mcpUrl:base?base+'/mcp':null,
  openapiUrl:base?base+'/openapi.json':null,
  prompt:chatgptInstructions()
 };
}
const server=http.createServer(async(req,res)=>{
 const send=(status,mime,contents)=>{res.writeHead(status,{...head,'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store'});res.end(contents)};
 const json=v=>send(200,'application/json',JSON.stringify(v));
 try{
  const reqOrigin=req.headers.origin||'';
  const localOrigin=/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(reqOrigin);
  const url=new URL(req.url,origin),route=url.pathname;
  const tunnelPrefix='/t/'+tunnelSecret;
  const isTunnelPath=route===tunnelPrefix||route.startsWith(tunnelPrefix+'/');
  const isLoopbackHost=req.headers.host===new URL(origin).host;
  const isForwarded=!!(req.headers['x-forwarded-host']||req.headers['cf-connecting-ip']);
  const fromRemoteTunnel=!isLoopbackHost||isForwarded;
  if(fromRemoteTunnel){
   if(!getTunnelState().running||!isTunnelPath)return send(403,'text/plain','Zavrnjen dostop.');
  }
  if(req.method==='OPTIONS'&&(localOrigin||isTunnelPath)){
   res.writeHead(204,{'Access-Control-Allow-Origin':localOrigin?reqOrigin:'*','Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization,X-AMS-Token,Mcp-Session-Id,Accept'});
   return res.end();
  }
  const sameOrigin=reqOrigin===origin;
  const tokenOk=!!(req.headers['x-ams-token']&&req.headers['x-ams-token']===apiToken);
  const crossGetAllowed=req.method==='GET'&&localOrigin;
  const isMcpRoute=route==='/mcp';
  if(!fromRemoteTunnel&&(req.headers['sec-fetch-site']==='cross-site'&&!crossGetAllowed))return send(403,'text/plain','Zavrnjen dostop.');
  if(!fromRemoteTunnel&&!isMcpRoute&&!isTunnelPath&&(req.method==='POST'||req.method==='DELETE')&&!sameOrigin&&!tokenOk)return send(403,'text/plain','Zavrnjen dostop.');
  const corsHeaders=isTunnelPath?{'Access-Control-Allow-Origin':'*'}:localOrigin?{'Access-Control-Allow-Origin':reqOrigin}:{};
  const sendLocal=(status,mime,contents)=>{res.writeHead(status,{...head,...corsHeaders,'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store'});res.end(contents)};
  const jsonLocal=v=>sendLocal(200,'application/json',JSON.stringify(v));
  const internalApi=async(rPath,method='GET',bodyObj)=>{
   const headers={'X-AMS-Token':apiToken};
   if(bodyObj!==undefined)headers['Content-Type']='application/json';
   const r=await fetch(origin+rPath,{method,headers,body:bodyObj===undefined?undefined:JSON.stringify(bodyObj)});
   const txt=await r.text();
   let parsed;try{parsed=JSON.parse(txt)}catch{throw Error('Napaka strežnika: '+txt.slice(0,200))}
   if(!r.ok)throw Error(parsed.error||'Napaka API ('+r.status+')');
   return parsed;
  };
  async function handleMcpHttp(publicBase){
   if(req.method==='GET'){
    if((req.headers.accept||'').includes('text/event-stream')){
     res.writeHead(200,{...head,...corsHeaders,'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache','Connection':'keep-alive'});
     res.write(': mcp-stream\n\n');
     sseClients.add(res);
     req.on('close',()=>sseClients.delete(res));
     return true;
    }
    jsonLocal({
     name:'ams-studio',
     version:'1.1.0',
     transport:'streamable-http',
     endpoint:publicBase+'/mcp',
     stdio:{command:'node',args:[path.join(here,'mcp.mjs')]},
     clients:getMcpClientStatuses(),
     tools:mcpTools.map(t=>({name:t.name,description:t.description}))
    });
    return true;
   }
   if(req.method==='POST'){
    const raw=(await body(req,512000)).toString();
    const payload=JSON.parse(raw);
    const list=Array.isArray(payload)?payload:[payload];
    const responses=[];
    for(const item of list){
     const resp=await dispatchRpc(item,internalApi,origin);
     if(resp)responses.push(resp);
    }
    if(!responses.length){res.writeHead(202,{...head,...corsHeaders});res.end();return true}
    const out=Array.isArray(payload)?responses:responses[0];
    const sid=req.headers['mcp-session-id']||randomUUID();
    res.writeHead(200,{...head,...corsHeaders,'Content-Type':'application/json; charset=utf-8','Mcp-Session-Id':sid,'Cache-Control':'no-store'});
    res.end(JSON.stringify(out));
    return true;
   }
   if(req.method==='DELETE'){jsonLocal({ok:true});return true}
   return false;
  }
  if(isTunnelPath){
   const sub=route.slice(tunnelPrefix.length)||'/';
   const publicBase=(fromRemoteTunnel?'https://'+req.headers.host:origin)+tunnelPrefix;
   if(sub==='/mcp'||sub==='/mcp/'){
    if(await handleMcpHttp(publicBase))return;
   }
   if(sub==='/openapi.json'&&req.method==='GET'){
    return jsonLocal(buildOpenApiSpec(publicBase));
   }
   if(sub.startsWith('/gpt/')){
    const toolName=sub.slice(5);
    if(!mcpTools.some(t=>t.name===toolName))return send(404,'application/json',JSON.stringify({error:'Neznano orodje: '+toolName}));
    const args=req.method==='POST'?JSON.parse((await body(req,512000)).toString()||'{}'):{};
    const result=await handleTool(toolName,args,internalApi,origin);
    if(result?.url?.startsWith('/exports/Previews/'))result.previewUrl=publicBase+'/preview/'+path.basename(result.url);
    return jsonLocal(result);
   }
   if(sub.startsWith('/preview/')&&req.method==='GET'){
    const file=sub.slice(9);
    if(/^[a-zA-Z0-9_-]+\.png$/.test(file)){
     const full=path.join(output,'Previews',file);
     if(fs.existsSync(full))return serveFile(req,res,full,'image/png');
    }
   }
   return send(404,'text/plain','Ni najdeno');
  }
  if(isMcpRoute){
   if(await handleMcpHttp(origin))return;
  }
  if(req.method==='GET'){
   if(Object.hasOwn(staticFiles,route)){let [name,mime]=staticFiles[route];return send(200,mime,fs.readFileSync(path.join(here,'public',name)))}
   if(/^\/covers\/[a-zA-Z0-9]+\.jpg$/.test(route)&&Object.hasOwn(devices,route.slice(8,-4))){
    const file=path.join(here,'public',route.slice(1));
    if(fs.existsSync(file))return serveFile(req,res,file,'image/jpeg')
   }
   if(/^\/fonts\/[a-zA-Z0-9_-]+\.ttf$/.test(route)){
    const file=path.join(here,'public',route.slice(1));
    if(fs.existsSync(file))return serveFile(req,res,file,'font/ttf')
   }
   if(/^\/portfolio\/[a-zA-Z0-9_-]+\.png$/.test(route)){
    const file=path.join(here,'public',route.slice(1));
    if(fs.existsSync(file))return serveFile(req,res,file,'image/png')
   }
   if(route==='/scene.js')return send(200,'text/javascript',process.env.AMS_DEV?buildScene():bundle);
   if(route==='/render')return send(200,'text/html','<!doctype html><meta charset="utf-8"><style>@font-face{font-family:"Plus Jakarta Sans";src:url("/fonts/PlusJakartaSans-Bold.ttf") format("truetype");font-weight:600 700}@font-face{font-family:"Plus Jakarta Sans";src:url("/fonts/PlusJakartaSans-ExtraBold.ttf") format("truetype");font-weight:800 900}</style><script type="module" src="/render.js"></script>');
   if(route==='/api/events'){
    res.writeHead(200,{...head,'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache','Connection':'keep-alive'});
    res.write(': connected\n\n');
    sseClients.add(res);
    req.on('close',()=>sseClients.delete(res));
    return
   }
   if(route==='/api/project')return jsonLocal({project:currentProject});
   if(route==='/api/portfolio')return jsonLocal({portfolio,brandPalettes});
   if(route==='/api/chatgpt/status')return jsonLocal(chatgptInfo());
   if(route==='/api/timeline/status')return jsonLocal(await getNleStatus());
   if(route==='/api/timeline/media')return jsonLocal(await listProjectMedia(url.searchParams.get('project')||''));
   if(route==='/api/mcp'){
    const mcpPath=path.join(here,'mcp.mjs');
    return jsonLocal({
     httpUrl:origin+'/mcp',
     stdio:{command:'node',args:[mcpPath]},
     clients:getMcpClientStatuses(),
     tools:mcpTools.map(t=>t.name),
     snippets:{
      json:JSON.stringify({mcpServers:{'ams-studio':{command:'node',args:[mcpPath]}}},null,2),
      httpJson:JSON.stringify({mcpServers:{'ams-studio':{url:origin+'/mcp'}}},null,2),
      codexToml:'[mcp_servers.ams-studio]\ncommand = "node"\nargs = ['+JSON.stringify(mcpPath)+']'
     }
    });
   }
   if(route==='/api/media')return jsonLocal({providers,blender:fs.existsSync(blenderExe),media:library,active:active?.id,output,data});
   if(route.startsWith('/media/')){
    const m=library[route.slice(7)];
    if(m)return serveFile(req,res,local(m),{video:'video/mp4',image:'image/png',audio:'audio/mp4'}[m.kind])
   }
   if(route.startsWith('/exports/')){
    const name=route.slice(9);
    if(/^Previews\/[a-zA-Z0-9_-]+\.png$/.test(name)&&fs.existsSync(path.join(output,name)))return serveFile(req,res,path.join(output,name),'image/png',url.searchParams.has('download'));
    if(/^[a-zA-Z0-9_-]+\.png$/.test(name)&&fs.existsSync(path.join(output,name)))return serveFile(req,res,path.join(output,name),'image/png',url.searchParams.has('download'));
    if(/^[a-zA-Z0-9_-]+\/Studio\.blend$/.test(name)&&fs.existsSync(path.join(output,name)))return serveFile(req,res,path.join(output,name),'application/octet-stream',true);
    if(/^[a-zA-Z0-9_-]+\.mov$/.test(name)&&fs.existsSync(path.join(output,name)))return serveFile(req,res,path.join(output,name),'video/quicktime',true);
    if(/^[a-zA-Z0-9_-]+(?:\.ams)?\.zip$/.test(name)&&fs.existsSync(path.join(output,name)))return serveFile(req,res,path.join(output,name),'application/zip',true);
    if(/^[a-zA-Z0-9_-]+\.mp4$/.test(name)&&fs.existsSync(path.join(output,name)))return serveFile(req,res,path.join(output,name),'video/mp4',url.searchParams.has('download'))
   }
   if(route==='/api/job'&&jobs.has(url.searchParams.get('id')))return json(view(jobs.get(url.searchParams.get('id'))));
  }else if(req.method==='DELETE'){
   const hit=route.match(/^\/api\/media\/([0-9a-f-]{36})$/);
   if(hit){
    if(active)throw Error('Izvoz poteka. Medija ni mogoče izbrisati.');
    const id=hit[1],m=library[id];
    if(!m)return send(404,'application/json',JSON.stringify({error:'Medij ne obstaja.'}));
    fs.rmSync(local(m),{force:true});
    fs.rmSync(path.join(data,id+'.json'),{force:true});
    delete library[id];
    broadcast('media',{media:library});
    return json({ok:true})
   }
  }else if(req.method==='POST'){
   if(route.startsWith('/frame/')&&frameHandler){await frameHandler(req,route);res.writeHead(204);return res.end()}
   if(route==='/api/import')return json(await upload(req,path.basename(url.searchParams.get('name')||'')));
   if(route==='/api/package/export'){
    const {p}=JSON.parse((await body(req,500000)).toString());
    validate(p,library);
    const used=new Set();
    if(p.logo)used.add(p.logo);
    if(p.audio)used.add(p.audio);
    for(const s of p.shots)for(const b of Object.values(s.screens||{}))if(b?.id)used.add(b.id);
    const entries=[{name:'project.json',data:Buffer.from(JSON.stringify(p,null,2),'utf8')}];
    for(const id of used){
     const m=library[id];if(!m)continue;
     const file=local(m);
     if(fs.existsSync(file))entries.push({name:'media/'+id+path.extname(file),data:fs.readFileSync(file)});
     const meta=path.join(data,id+'.json');
     if(fs.existsSync(meta))entries.push({name:'media/'+id+'.json',data:fs.readFileSync(meta)});
    }
    const zip=createZip(entries);
    const stem=(p.name.normalize('NFKD').replace(/[^a-z0-9_-]+/gi,'-').slice(0,48)||'AMS');
    const name=stem+'-'+randomUUID().slice(0,8)+'.ams.zip';
    const dest=path.join(output,name);
    fs.writeFileSync(dest,zip);
    return json({file:name,path:dest,url:'/exports/'+name,size:zip.length,mediaCount:used.size})
   }
   if(route==='/api/package/import'){
    const raw=await body(req,512*1024*1024);
    const entries=readZip(raw);
    const projEntry=entries.find(e=>e.name==='project.json');
    if(!projEntry)throw Error('V paketu manjka project.json.');
    let importedCount=0;
    for(const e of entries){
     const metaMatch=e.name.match(/^media\/([0-9a-f-]{36})\.json$/);
     if(metaMatch){
      const id=metaMatch[1];
      if(!library[id]){
       const m=JSON.parse(e.data.toString('utf8'));
       const ext=({video:'.mp4',audio:'.m4a',image:'.png'})[m.kind];
       const bin=ext&&entries.find(x=>x.name==='media/'+id+ext);
       if(bin){
        fs.writeFileSync(path.join(data,id+ext),bin.data);
        fs.writeFileSync(path.join(data,id+'.json'),e.data);
        library[id]=m;importedCount++
       }
      }
     }
    }
    if(importedCount)broadcast('media',{media:library});
    const p=validate(JSON.parse(projEntry.data.toString('utf8')),library);
    currentProject=p;
    fs.writeFileSync(projectFile,JSON.stringify(p,null,2));
    broadcast('project',{p,source:'package'});
    return json({p,importedCount})
   }
   if(route==='/api/import-path'){
    if(!tokenOk)return send(403,'application/json',JSON.stringify({error:'Zahteva potrebuje lokalni žeton.'}));
    const {path:filePath,name}=JSON.parse((await body(req,8000)).toString());
    if(typeof filePath!=='string'||!fs.existsSync(filePath)||!fs.statSync(filePath).isFile())throw Error('Datoteka ne obstaja.');
    return json(await uploadFromFile(filePath,path.basename(name||filePath)))
   }
   if(route==='/api/project'){
    const {p,source,clientId}=JSON.parse((await body(req,500000)).toString());
    validate(p,library);
    currentProject=p;
    fs.writeFileSync(projectFile,JSON.stringify(p,null,2));
    broadcast('project',{p,source:source||'editor',clientId:clientId||null});
    return json({ok:true,project:p})
   }
   if(route==='/api/record'){
    const opts=JSON.parse((await body(req,64000)).toString());
    const rec=await recordWebApp(opts);
    try{
     const label=(opts.name||new URL(opts.url).hostname).replace(/[^a-z0-9._-]+/gi,'-').slice(0,80)||'webapp';
     const item=await uploadFromFile(rec.webmPath,label+'-'+rec.slot+'.webm');
     return json({...item,slot:rec.slot,slotName:rec.slotName})
    }finally{
     fs.rmSync(rec.tmpDir,{recursive:true,force:true})
    }
   }
   if(route==='/api/portfolio/build'){
    const opts=JSON.parse((await body(req,16000)).toString());
    return json(await buildPortfolioPromo(opts))
   }
   if(route==='/api/timeline/pull-media'){
    const {projectPath,mediaPath,name}=JSON.parse((await body(req,8000)).toString()||'{}');
    let src=mediaPath;
    if(!src){
     const list=await listProjectMedia(projectPath);
     src=list.media?.[0]?.path;
    }
    if(!src||!fs.existsSync(src))throw Error('Izbrana datoteka iz NLE projekta ne obstaja.');
    return json(await uploadFromFile(src,path.basename(name||src)));
   }
   if(route==='/api/timeline/record-to-timeline'){
    const opts=JSON.parse((await body(req,64000)).toString());
    const rec=await recordWebApp(opts);
    let item;
    try{
     const label=(opts.name||new URL(opts.url).hostname).replace(/[^a-z0-9._-]+/gi,'-').slice(0,80)||'webapp';
     item=await uploadFromFile(rec.webmPath,label+'-'+rec.slot+'.webm');
    }finally{
     fs.rmSync(rec.tmpDir,{recursive:true,force:true});
    }
    const nle=await sendMediaToTimeline({
     filePath:local(item),
     projectPath:opts.projectPath||'',
     startSeconds:opts.startSeconds??0,
     projectName:opts.projectName||'AMS-Web-Capture',
     width:item.width||1920,
     height:item.height||1080
    });
    return json({...item,slot:rec.slot,slotName:rec.slotName,timeline:nle});
   }
   if(route==='/api/timeline/send'){
    const reqBody=JSON.parse((await body(req,500000)).toString());
    let filePath=reqBody.filePath||'';
    let targetW=1920,targetH=1080,projName='AMS-3D';
    if(!filePath){
     const p=reqBody.p||currentProject;
     if(!p)throw Error('Ni aktivnega projekta.');
     validate(p,library);
     if(active)throw Error('En izvoz že poteka.');
     const mode=reqBody.mode||'fast';
     const engine=reqBody.engine||'eevee';
     const quality=reqBody.quality||'studio';
     const shotIdx=Number.isInteger(reqBody.shot)?reqBody.shot:0;
     const settings=mode==='fast'?null:{mode,engine,quality,shot:shotIdx,frame:Number(reqBody.frame)||0};
     if(settings&&!fs.existsSync(blenderExe))throw Error('Blender ni nameščen. Nastavi AMS_BLENDER.');
     const total=settings?(['project','clips'].includes(mode)?length(p):mode==='shot'?p.shots[shotIdx].frames:1):length(p);
     const jobObj={id:randomUUID(),settings,done:0,total,files:[],status:'running'};
     active=jobObj;jobs.set(jobObj.id,jobObj);
     await run(jobObj,settings?p:{...p,alpha:'off'},[p.format]);
     if(jobObj.status!=='done')throw Error(jobObj.error||'Izvoz za časovnico ni uspel.');
     const mediaFile=jobObj.files.find(f=>/\.(mov|mp4|png)$/i.test(f));
     if(!mediaFile)throw Error('Izvoz ni ustvaril videa ali slike.');
     filePath=path.join(output,mediaFile);
     targetW=p.format==='9:16'?1080:1920;
     targetH=p.format==='9:16'?1920:1080;
     projName=p.name||'AMS-3D';
    }
    const result=await sendMediaToTimeline({
     filePath,
     projectPath:reqBody.projectPath||'',
     startSeconds:reqBody.startSeconds??0,
     projectName:projName,
     width:targetW,
     height:targetH
    });
    return json(result);
   }
   if(route==='/api/chatgpt/tunnel/start'){
    const opts=JSON.parse((await body(req,4000)).toString()||'{}');
    await startTunnel(port,opts);
    return json(chatgptInfo());
   }
   if(route==='/api/chatgpt/tunnel/stop'){
    await stopTunnel();
    return json(chatgptInfo());
   }
   if(route==='/api/chatgpt/tunnel/rotate'){
    tunnelSecret=randomBytes(12).toString('hex');
    fs.writeFileSync(tunnelSecretFile,tunnelSecret,{encoding:'utf8'});
    return json(chatgptInfo());
   }
   if(route==='/api/preview'){
    const {p,shot=0,frame=0,engine='webgl',width=960}=JSON.parse((await body(req,500000)).toString());
    validate(p,library);
    if(!['webgl','eevee','cycles'].includes(engine))throw Error('Neveljaven pogon za predogled.');
    if(!Number.isInteger(shot)||!p.shots[shot]||!Number.isInteger(frame)||frame<0||frame>=p.shots[shot].frames)throw Error('Neveljaven kader ali sličica.');
    return json(await renderSinglePreview(p,shot,frame,engine,Number(width)||960))
   }
   if(route==='/api/director'){
    const controller=new AbortController();
    res.once('close',()=>{if(!res.writableEnded)controller.abort()});
    const request=JSON.parse((await body(req,18000)).toString());
    return json(await plan(request,controller.signal))
   }
   if(route==='/api/export'){
    const {p,both,settings}=JSON.parse((await body(req,500000)).toString());
    validate(p,library);if(active)throw Error('En izvoz že poteka.');
    if(!settings&&p.alpha&&p.alpha!=='off')throw Error('Za prosojen video izberi Cycles ali EEVEE in ProRes 4444.');
    let total=length(p);
    if(settings){
     if(!fs.existsSync(blenderExe))throw Error('Blender ni nameščen. Nastavi AMS_BLENDER.');
     const {mode,quality,shot,frame,engine='cycles'}=settings;
     if(!['cycles','eevee'].includes(engine)||!['image','model','shot','project','clips'].includes(mode)||!['proof','normal','studio','high'].includes(quality)||!Number.isInteger(shot)||!p.shots[shot]||!Number.isInteger(frame)||frame<0||frame>=p.shots[shot].frames)throw Error('Neveljavne nastavitve za Blender.');
     total=['project','clips'].includes(mode)?length(p):mode==='shot'?p.shots[shot].frames:1
    }
    const formats=both&&!['image','model'].includes(settings?.mode)?['16:9','9:16']:[p.format];
    active={id:randomUUID(),settings,done:0,total:total*formats.length,files:[],status:'running'};
    jobs.set(active.id,active);json(view(active));void run(active,p,formats);return
   }
   if(route==='/api/cancel'&&active&&url.searchParams.get('id')===active.id){
    active.cancelled=true;active.proc?.kill();void active.browser?.close().catch(()=>{});return json({ok:true})
   }
  }
  send(404,'text/plain','Ni najdeno')
 }catch(e){if(!res.headersSent)send(400,'application/json',JSON.stringify({error:e.message}));else res.destroy()}
});
server.requestTimeout=0;
server.on('error',e=>{if(e.code==='EADDRINUSE')console.log('Vrata so zasedena. '+origin);else throw e});
server.listen(port,'127.0.0.1',()=>console.log('AMS Studio • '+origin+'\nIzvozi: '+output));
for(const sig of ['SIGINT','SIGTERM','exit'])process.on(sig,()=>{void stopTunnel()});

