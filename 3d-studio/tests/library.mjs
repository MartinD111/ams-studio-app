import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {project,shot,devices,hinged,folding,validate} from '../public/model.mjs';
import {collect,generate} from '../blender.mjs';
const catalog=path.resolve('..','Blender','Studio 2','Modeli');
fs.mkdirSync(catalog,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage();await page.goto('http://127.0.0.1:'+(process.env.AMS_PORT||4276)+'/render');await page.waitForFunction(()=>!!window.studioGeometry);
 for(const type of ['iphoneFold','flip','laptop','googlebook','watchS','watchR','phone','fold','ultra','tri','tablet','wide','monitor','tv','web','family','duo','pair']){
  const name=type+' • '+devices[type][0].replace(/[<>:"/\\|?*]/g,'-');
  const folder=path.resolve(process.env.TEMP,'ams-library-v2',type);
  const target=path.join(catalog,name+'.blend');
  if(fs.existsSync(target))continue;
  const p=project('blank');p.bg='#34415a';p.shots=[{...shot(type,'',4),motion:folding(type)?'returnFold':hinged(type)?'open':'turn',pitch:type.includes('watch')?5:1}];
  validate(p,{});
  await collect(page,p,{},0,folder,{samples:24,render:false,stillArt:true});
  await generate(folder);fs.copyFileSync(path.join(folder,'Studio.blend'),target);
  console.log(name)
 }
}finally{await b.close()}
