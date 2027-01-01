import fs from 'node:fs';
import {chromium} from 'playwright-core';
import path from 'node:path';
import {collect,generate} from '../blender.mjs';
import {project,shot,validate} from '../public/model.mjs';
const p=project('blank');
p.name='Duo Full HD';p.bg='#34415a';p.glass=.206;p.light=-9;
p.shots=[{...shot('iphoneFold','',3.2),motion:'reveal',begin:.095,finish:.855,pitch:2,angle:0,zoom:.991,
viewKeys:[[0,-5,2,.97,2],[.54,-2,3,.985,-1],[1,-10,-2,1.04,0]]}];
validate(p,{});
const dir=path.resolve('..','Blender','Duo-FullHD');
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'Duo-FullHD.json'),JSON.stringify(p,null,2));
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage();
 page.on('pageerror',console.error);
 await page.goto('http://127.0.0.1:4280/render');await page.waitForFunction(()=>window.studioGeometry!==undefined);
 await collect(page,p,{},0,dir,{samples:16,percent:100,render:false,stillArt:false});
}finally{await b.close()}
await generate(dir);
console.log('READY',dir)

