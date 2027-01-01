import fs from 'node:fs';
import {project,validate,binding} from '../public/model.mjs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const origin='http://127.0.0.1:4286';
const api=async(route,body)=>{
 const response=await fetch(origin+'/api/'+route,body?{method:'POST',headers:{origin},body}:{});
 const data=await response.json();if(!response.ok)throw Error(data.error);return data
};
const {output}=await api('media');
async function render(p,mode,shot=0,frame=0,quality='normal'){
 while((await api('media')).active)await new Promise(ok=>setTimeout(ok,600));
 let j=await api('export',JSON.stringify({p,settings:{mode,quality,shot,frame}}));
 while(j.status==='running'){await new Promise(ok=>setTimeout(ok,2200));j=await api('job?id='+j.id)}
 console.log(j.status,j.files[0],j.done);
 if(j.status!=='done')throw Error(j.error);
 return path.join(output,j.files[0])
}
const p=project('watches');p.name='AMS-Watches';p.bg='#20304b';p.brand='AMS   /   STUDIO';
if(!process.argv.includes('video')){
 validate(p,{});
 for(let i of [2,1,0]){
  const file=await render(p,'image',i,i===1?60:34);
  fs.copyFileSync(file,path.join(output,p.shots[i].type+'.png'))
 }
}
if(!process.argv.includes('photos')){
 const clip=path.join(output,'screen-test.mp4');
 execFileSync('ffmpeg',['-y','-loglevel','error','-f','lavfi','-i','testsrc2=size=480x480:rate=30:duration=1','-c:v','libx264',clip]);
 const m=await api('import?name=Test.mp4',fs.readFileSync(clip));
 p.shots=[p.shots[2],p.shots[0]];p.alpha='clean';p.name='AMS-Alpha';
 for(const s of p.shots){s.frames=15;s.screens[s.type]=binding(m.id)}
 validate(p,{[m.id]:m});
 const video=await render(p,'project',0,0,'proof');
 const [v]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',video])).streams;
 assert.equal(v.codec_name,'prores');assert.ok(v.pix_fmt.startsWith('yuva'));assert.equal(+v.nb_frames,30);
 const alpha=execFileSync('ffmpeg',['-v','error','-i',video,'-vf','alphaextract,scale=160:90,format=gray','-f','rawvideo','-']);
 for(let i=0;i<30;i++){
  const a=alpha.subarray(i*14400,(i+1)*14400);assert.ok(a[0]<10&&a[14399]<10&&a.some(v=>v>240)&&a.some(v=>v>10&&v<240))
 }
 console.log('PASS 30 frames, transparent corners, opaque device and antialiased edge');
}
