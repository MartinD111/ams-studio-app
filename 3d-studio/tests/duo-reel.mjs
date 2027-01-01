import fs from 'node:fs';
import {project,validate,shot} from '../public/model.mjs';
const origin='http://127.0.0.1:4276';
const p=project('blank');p.name='Duo-Gibi';p.bg='#34415a';
p.shots=['reveal','pauseFold','hover','orbit','book','returnFold','studioPair'].map(m=>({...shot('iphoneFold','',m==='returnFold'?3:1.9),motion:m,pitch:2,zoom:.96}));
validate(p,{});
fs.writeFileSync('../Blender/Duo-Gibi.json',JSON.stringify(p,null,2));
const r=await fetch(origin+'/api/export',{method:'POST',headers:{origin},body:JSON.stringify({p,both:false})});
let j=await r.json();console.log(j);
while(j.status==='running'){await new Promise(ok=>setTimeout(ok,6000));j=await (await fetch(origin+'/api/job?id='+j.id)).json();console.log(j.done)}
console.log(j);if(j.status!=='done')process.exitCode=1;

