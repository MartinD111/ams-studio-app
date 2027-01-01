import {chromium} from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const dir=path.dirname(process.env.AMS_OUTPUT);
let b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
try{
 const page=await b.newPage({viewport:{width:1460,height:910}});
 page.on('pageerror',console.error);page.on('console',m=>{if(m.type()==='error')console.log(m.text())});
 await page.goto('http://127.0.0.1:4276/');
 await page.waitForTimeout(1000);
 await page.screenshot({path:path.join(dir,'studio.jpg')});
 const ids=[['laptop',-25,7],['googlebook',22,9],['iphoneFold',-18,8,122],['flip',-24,9,0],['watchS',-36,7],['watchR',33,4],['phone',159,4],['family',0,0]];
 const data=await page.evaluate(async ids=>{
  const {draw}=await import('/scene.js'),{project,shot}=await import('/model.mjs');
  const cv=document.createElement('canvas'),out=document.createElement('canvas');
  cv.width=1080;cv.height=1920;out.width=1920;out.height=1080;
  let p=project('blank');p.format='9:16';p.bg='#253041';
  for(let i=0;i<ids.length;i++){
   let [type,angle,pitch,open]=ids[i];
   p.shots=[{...shot(type),angle,pitch,open:open??180,motion:'still',zoom:type.startsWith('watch')?.66:['laptop','googlebook','family'].includes(type)?1:type==='flip'?1.05:type==='iphoneFold'?.97:.68}];
   await draw(cv,p,{},0,65);
   out.getContext('2d').drawImage(cv,0,350,1080,1215,i%4*480,Math.floor(i/4)*540,480,540)
  }
  return out.toDataURL('image/jpeg',.965).split(',')[1]
 },ids);
 fs.writeFileSync(path.join(dir,'gallery.jpg'),Buffer.from(data,'base64'));
}finally{await b.close()}
