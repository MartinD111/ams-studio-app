import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {project,devices,binding,length} from '../public/model.mjs';
const origin='http://127.0.0.1:4277';
const post=async(route,body)=>{
 let res=await fetch(origin+route,{method:'POST',headers:{origin},body});
 let data=await res.json();assert.ok(res.ok,JSON.stringify(data));return data
};
const dir=path.dirname(process.env.AMS_OUTPUT);
fs.mkdirSync(dir,{recursive:true});
function generate(name,...args){
 let file=path.join(dir,name);
 execFileSync('ffmpeg',['-v','error','-y',...args,file]);
 return post('/api/import?name='+encodeURIComponent(name),fs.readFileSync(file))
}
const vid=await generate('Video zaslona.mp4','-f','lavfi','-i','testsrc2=s=480x960:r=24:d=3','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t','3','-c:v','libx264','-c:a','aac');
const other=await generate('Široki.webm','-f','lavfi','-i','testsrc=s=640x640:r=30:d=2','-pix_fmt','yuv420p','-c:v','libvpx-vp9','-deadline','realtime');
const logo=await generate('logo.png','-f','lavfi','-i','color=orange:s=150x40','-frames:v','1');
console.log({vid,other,logo});
assert.equal(vid.frames,90);assert.equal(other.frames,60);
let p=project('all');p.audio=vid.id;p.logo=logo.id;
for(let s of p.shots){
 s.frames=30;
 for(let k of devices[s.type][1])s.screens[k]=binding(['phone','flip','foldCover','triCover','iphoneFoldCover','ultraCover'].includes(k)?vid.id:other.id)
}
let j=await post('/api/export',JSON.stringify({p,both:true}));
let now=Date.now();
while(j.status==='running'){
 await new Promise(resolve=>setTimeout(resolve,3000));j=await (await fetch(origin+'/api/job?id='+j.id)).json();console.log(j.status,j.done,j.error||'')
}
console.log(j,(Date.now()-now)/1000);
assert.equal(j.status,'done');assert.equal(j.files.length,2);
for(let f of j.files){
 const file=path.join(process.env.AMS_OUTPUT,f);
 const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file])).streams;
 assert.equal(+streams[0].nb_frames,length(p));assert.equal(streams[1].codec_name,'aac');
 const horizontal=f.includes('16x9');
 execFileSync('ffmpeg',['-y','-loglevel','error','-i',file,'-vf',"select=eq(mod(n\\,30)\\,24),scale="+(horizontal?'384:216,tile=3x6':'153:272,tile=6x3'),'-frames:v','1','-q:v','2',path.join(dir,horizontal?'h.jpg':'v.jpg')])
}
