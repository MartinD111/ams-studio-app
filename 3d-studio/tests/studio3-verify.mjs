import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base=path.resolve(import.meta.dirname,'../../Izvozi/Studio-3');
const check=path.resolve(import.meta.dirname,'../../Blender/Studio3-check');
const movie=path.join(base,'Galaxy-Watch-Ultra2-Alpha.mov');
const [v]=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v','-show_streams','-of','json',movie])).streams;
assert.equal(v.width,1920);assert.equal(v.height,1080);assert.equal(v.r_frame_rate,'30/1');assert.equal(v.codec_name,'prores');assert.ok(v.pix_fmt.startsWith('yuva'));assert.equal(+v.nb_frames,45);
const run=(...opts)=>execFileSync('ffmpeg',['-threads','3','-v','error','-xerror','-y','-i',movie,...opts],{maxBuffer:4000000,windowsHide:true});
const alpha=run('-vf','alphaextract,scale=256:144,format=gray','-f','rawvideo','-');
const hashes=new Set();
for(let i=0;i<45;i++){
 const a=alpha.subarray(i*36864,(i+1)*36864);
 assert.ok(a.some(v=>v>245)&&a.some(v=>v>10&&v<240));
 assert.ok(!a.some((v,j)=>v>50&&(j%256===0||j%256===255||j<256||j>=36608)));
 hashes.add(a.toString('base64'))
}
assert.equal(hashes.size,45);
run('-vf',"select='eq(n,0)+eq(n,12)+eq(n,24)+eq(n,44)',scale=608:342,tile=2x2",'-frames:v','1','-q:v','2',path.join(check,'result.jpg'));
const stem=fs.readdirSync(path.join(check,'Output')).find(f=>f.startsWith('Galaxy-Watch-Ultra2-Cycles-')&&f.endsWith('.mov')&&fs.statSync(path.join(check,'Output',f)).size===fs.statSync(movie).size);
fs.copyFileSync(path.join(check,'Output',stem.slice(0,-4)+'-01','frames','AMS-0017.png'),path.join(base,'Galaxy-Watch-Ultra2-Alpha.png'));
console.log('PASS',v.codec_name,v.profile,v.pix_fmt,v.width,v.height,v.duration,hashes.size,fs.statSync(movie).size);

