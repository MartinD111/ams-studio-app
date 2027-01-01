import {chromium} from 'playwright-core';
import path from 'node:path';
import {collect,generate} from '../blender.mjs';
import {project,shot} from '../public/model.mjs';
const p=project('blank'),[type='iphoneFold',f='53',mode='reveal',quality='5',percent='50',count='100']=process.argv.slice(2);
p.shots=[{...shot(type),motion:mode,frames:+count,pitch:2,angle:0,zoom:1.04}];
p.bg='#34415a';
const dir=path.resolve('..','Blender',type+'-'+f);
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage();
 page.on('pageerror',console.error);await page.goto('http://127.0.0.1:4280/render');await page.waitForFunction(()=>window.studioGeometry!==undefined);
 await collect(page,p,{},0,dir,{frame:f==='movie'||f==='model'?null:+f,samples:+quality,percent:+percent,render:f!=='model',stillArt:true})
}finally{await b.close()}
console.log(dir);await generate(dir,{},n=>console.log('Frame',n));
