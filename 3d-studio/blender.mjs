import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {devices} from './public/model.mjs';
import {findBlender,defaultCyclesDevice} from './platform.mjs';
export const blenderExe=findBlender();
const build=path.join(import.meta.dirname,'blender','build.py');
export async function collect(page,p,media,index,folder,{frame=null,samples=12,percent=100,render=true,stillArt=false,engine='cycles'}={},j={}){
 fs.mkdirSync(folder,{recursive:true});
 const s=p.shots[index];
 const cfg=JSON.parse(await page.evaluate(([p,index,frame])=>window.studioGeometry(p,index,frame),[p,index,frame]));
 const keys=devices[s.type][1],seq=frame===null?keys.filter(k=>media[s.screens[k]?.id]?.kind==='video'||(!stillArt&&!s.screens[k]?.id)):[];
 if(p.alpha!=='clean'&&frame===null&&s.title.trim()&&!stillArt)seq.push('overlay');
 function png(k,b64){
  if(!/^[a-zA-Z0-9_]+$/.test(k))throw Error('Neveljavno ime slike');
  fs.writeFileSync(path.join(folder,k+'.png'),Buffer.from(b64,'base64'))
 }
 for(const [k,v] of Object.entries(cfg.textures))png(k,v);
 delete cfg.textures;
 for(let f=0;f<(seq.length?s.frames:1);f++){
  if(j.cancelled)throw Error('Preklicano');
  let textures=await page.evaluate(a=>window.studioPlates(...a),[p,media,index,frame??(stillArt&&!seq.length?Math.floor(s.frames*.75):f),f>0?seq:null]);
  for(let [k,v] of Object.entries(textures))png(seq.includes(k)?k+'_'+String(f+1).padStart(5,'0'):k,v)
 }
 await page.evaluate(()=>window.clearSources());
 Object.assign(cfg,{samples,percent,render,engine,sequences:seq});
 fs.writeFileSync(path.join(folder,'scene.json'),JSON.stringify(cfg))
}
export async function generate(folder,j={},onFrame=()=>{},engine='cycles'){
 if(engine==='eevee')return invoke(folder,j,onFrame,null);
 // Rebuild on CPU if the selected Cycles backend is unavailable or the driver fails.
 const device=defaultCyclesDevice();
 try{await invoke(folder,j,onFrame,device)}
 catch(err){
  if(device==='CPU'||j.cancelled)throw err;
  fs.renameSync(path.join(folder,'blender.log'),path.join(folder,'gpu.log'));
  j.phase='Cycles · ponovni poskus s CPU';
  await invoke(folder,j,onFrame,'CPU')
 }
}
function invoke(folder,j,onFrame,device){
 return new Promise((ok,fail)=>{
  const log=fs.createWriteStream(path.join(folder,'blender.log'));
  const args=['--background','--factory-startup','--python-exit-code','1','--python',build,'--',folder];
  if(device)args.push('--cycles-device',device);
  const child=spawn(blenderExe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});
  let tail='',saved=0;
  j.proc=child;
  const lines=b=>{log.write(b);tail=(tail+b.toString()).slice(-1800);
   for(const hit of b.toString().matchAll(/AMS-(\d+)\.png/g)){let n=Number(hit[1]);if(n>saved){saved=n;onFrame(n)}}
  };
  child.stderr.on('data',lines);child.stdout.on('data',lines);
  child.on('error',fail);child.on('close',code=>{
   log.end();j.proc=null;
   if(code!==0)return fail(Error('Blender: '+tail.slice(-650)));
   ok()
  })
 })
}

