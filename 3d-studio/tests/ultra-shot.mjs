import fs from 'node:fs';
import path from 'node:path';
import {project,validate} from '../public/model.mjs';
const root=path.resolve(import.meta.dirname,'../..');
const origin='http://127.0.0.1:4287';
const p=project('watches');
p.name='Galaxy Watch Ultra2';p.shots=[p.shots[2]];p.alpha='clean';p.brand='';
p.shots[0].frames=45;
validate(p,{});
const folder=path.join(root,'Izvozi','Studio-3');
fs.mkdirSync(folder,{recursive:true});
for(const [file,data] of Object.entries({'Galaxy-Watch-Ultra2':p,'Vse-naprave':project('showreel'),'Tri-ure':project('watches')}))
 fs.writeFileSync(path.join(folder,file+'.json'),JSON.stringify(data,null,2));
const {output}=await (await fetch(origin+'/api/media')).json();
const r=await fetch(origin+'/api/export',{method:'POST',headers:{origin},body:JSON.stringify({p,settings:{mode:'shot',quality:'normal',shot:0,frame:0}})});
let j=await r.json();console.log(j);
while(j.status==='running'){await new Promise(ok=>setTimeout(ok,8000));j=await (await fetch(origin+'/api/job?id='+j.id)).json();console.log(j.phase,j.done)}
if(j.status!=='done')throw Error(j.error);
fs.copyFileSync(path.join(output,j.files[0]),path.join(folder,'Galaxy-Watch-Ultra2-Alpha.mov'));
console.log(j.files)

