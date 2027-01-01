import fs from 'node:fs';
import {chromium} from 'playwright-core';
import {slots} from '../public/model.mjs';
import {sample} from '../public/sample.js';
const root='../Blender/Showreel/Art';
fs.mkdirSync(root,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage();
 const source=sample.toString();
 await page.addScriptTag({content:'window.art='+source+';window.c=document.createElement("canvas")'});
 for(const key of ['laptop','googlebook','flip','flipCover','fold','foldCover','ultra','ultraCover','tri','triCover','watchS','watchR','phone','tablet','wide','monitor','tv','web']){
  const [,w,h]=slots[key],r=Math.min(1,1480/Math.max(w,h));
  await page.evaluate(([w,h])=>{c.width=w;c.height=h},[Math.round(w*r),Math.round(h*r)]);
  for(let i=0;i<60;i++){
    const fn=root+'/'+key+'-'+String(i+1).padStart(3,'0')+'.png';
    if(fs.existsSync(fn))continue;
    const data=await page.evaluate(([k,i])=>{art(c.getContext("2d"),k,i*90/59);return c.toDataURL().split(',')[1]},[key,i]);
    fs.writeFileSync(fn,Buffer.from(data,'base64'));
  }
  console.log(key)
 }
}finally{await b.close()}

