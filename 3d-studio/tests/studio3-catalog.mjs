import {chromium} from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage();
 await page.goto('http://127.0.0.1:'+(process.env.AMS_PORT||4287)+'/render');
 await page.waitForFunction(()=>window.studioGeometry);
 const {data,errors}=await page.evaluate(async()=>{
  const {draw}=await import('/scene.js'),{project}=await import('/model.mjs');
  const p=project('showreel');
  const board=document.createElement('canvas'),out=document.createElement('canvas'),ctx=out.getContext('2d',{willReadFrequently:true});
  board.width=4*390;board.height=5*220;
  const g=board.getContext('2d'),errors=[];
  for(const [w,h] of [[480,270],[270,480]]){
   out.width=w;out.height=h;p.format=w>h?'16:9':'9:16';
   for(let i=0;i<p.shots.length;i++){
    const s=p.shots[i];
    for(const mode of ['clean','titles']){
     p.alpha=mode;
     for(const t of [0,.16,.3,.44,.55,.72,.86,1]){
      await draw(out,p,{},i,Math.round((s.frames-1)*t));
      const pixels=ctx.getImageData(0,0,w,h).data;
      let edge=0,total=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
       if(pixels[(y*w+x)*4+3]<120)continue;
       total++;if(x===0||y===0||x===w-1||y===h-1)edge++
      }
      if(edge>2||total<100)errors.push([s.type,p.format,mode,t,edge,total]);
      if(mode==='titles'&&t===.72&&w===480){g.fillStyle='#192d40';g.fillRect(i%4*390,(i>>2)*220,388,218);g.drawImage(out,i%4*390,(i>>2)*220,388,218)}
     }
    }
   }
  }
  return {data:board.toDataURL(),errors}
 });
 fs.writeFileSync(path.resolve(import.meta.dirname,'../../Blender/Studio3-check/catalog.png'),Buffer.from(data.split(',')[1],'base64'));
 console.log(errors.length,'issues',JSON.stringify(errors.slice(0,25)));if(errors.length)process.exitCode=1
}finally{await b.close()}

