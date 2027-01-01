import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {project,shot,validate,motions,isAnimatedFold} from '../public/model.mjs';
import {collect,generate} from '../blender.mjs';
const catalog=path.resolve('..','Blender','Studio 2','Duo');
fs.mkdirSync(catalog,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage();await page.goto('http://127.0.0.1:'+(process.env.AMS_PORT||4276)+'/render');await page.waitForFunction(()=>!!window.studioGeometry);
 const p=project('blank');p.bg='#34415a';
 const preset=[...project('duoStudio').shots,...project('twoDuo').shots];
 for(const [motion,label] of Object.entries(motions)){
  if(!isAnimatedFold(motion)||motion==='custom')continue;
  const folder=fs.mkdtempSync(path.join(process.env.TEMP,'ams-'+motion+'-'));
  const target=path.join(catalog,label+'.blend');
  if(fs.existsSync(target))continue;
  p.shots=[preset.find(s=>s.motion===motion)??{...shot('iphoneFold','',4),motion,pitch:2}];
  validate(p,{});
  await collect(page,p,{},0,folder,{samples:24,render:false,stillArt:true});
  await generate(folder);fs.copyFileSync(path.join(folder,'Studio.blend'),target);
  console.log(label)
 }
}finally{await b.close()}

