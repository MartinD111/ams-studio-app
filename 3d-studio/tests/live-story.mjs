import fs from 'node:fs';
import {project} from '../public/model.mjs';
import {parseStory,attachStory} from '../public/story.mjs';
const provider=process.argv[2],base='Izvozi/Studio-3/'+provider;
const shots=parseStory(fs.readFileSync(base+'-kadri.json','utf8'));
const p=attachStory(project('blank'),shots,0,'new',{});
p.name='AMS-'+provider;p.alpha='clean';
fs.writeFileSync(base+'-projekt.json',JSON.stringify(p,null,2));
const origin='http://127.0.0.1:4276';
let j=await (await fetch(origin+'/api/export',{method:'POST',headers:{origin},body:JSON.stringify({p,settings:{mode:'project',quality:'proof',shot:0,frame:0}})})).json();
console.log(j);
while(j.status==='running'){await new Promise(r=>setTimeout(r,5000));j=await (await fetch(origin+'/api/job?id='+j.id)).json();console.log(j.phase,j.done)}
if(j.status!=='done')throw Error(j.error);
fs.copyFileSync('Izvozi/'+j.files[0],base+'-alpha.mov');console.log(j.files)
