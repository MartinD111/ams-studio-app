import {project,shot,validate} from '../public/model.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const origin='http://127.0.0.1:4286';
const api=async(route,payload)=>{
 const r=await fetch(origin+'/api/'+route,payload?{method:'POST',headers:{origin},body:JSON.stringify(payload)}:{});
 const data=await r.json();if(!r.ok)throw Error(data.error);
 return data
};
const {output}=await api('media');
const p=project('blank');p.name='Preizkus kadrov';p.presentation=true;
p.shots=[{...shot('web','Test',.5),motion:'reel'},shot('phone','',.5)];
validate(p,{});
const run=async(settings)=>{
 let j=await api('export',{p,settings});
 while(j.status==='running'){await new Promise(ok=>setTimeout(ok,1500));j=await api('job?id='+j.id)}
 console.log(j);
 assert.equal(j.status,'done');assert.equal(j.done,30);
 for(const name of j.files.filter(x=>x.endsWith('.mp4'))){
  const [v]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path.join(output,name)])).streams;
  assert.equal(+v.nb_frames,settings?15:30);assert.equal(v.width,settings?960:1920);
  assert.equal((await fetch(origin+'/exports/'+name,{headers:{Range:'bytes=0-63'}})).status,206);
 }
 return j
};
const fast=await run(null);
assert.equal(fast.files.length,1);
const list=await run({shot:1,mode:'clips',frame:1,quality:'proof'});
assert.equal(list.files.filter(x=>x.endsWith('.mp4')).length,2);
assert.equal(new Set(list.files).size,4);
console.log('PASS Fast MP4 and independent Cycles clips');

