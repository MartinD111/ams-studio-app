import fs from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
const base='../Blender/Showreel/',shots=JSON.parse(fs.readFileSync(base+'shots.json'));
for(let [row,group] of [Object.keys(shots).slice(0,8),Object.keys(shots).slice(8)].entries()){
 const c=createCanvas(4*310,group.length*184),ctx=c.getContext('2d');
 for(let [j,k] of group.entries()){
  const [n,w,h]=shots[k];
  for(let [i,f] of [0,n>>2,n>>1,n-1].entries()){
   const file=base+'Checks/'+k+'/'+String(f).padStart(3,'0')+'.png';
   ctx.fillStyle=j%2?'#203655':'#142844';ctx.fillRect(i*310,j*184,309,183);
   if(!fs.existsSync(file))continue;
   const im=await loadImage(file),scale=Math.min(309/w,180/h);
   ctx.drawImage(im,i*310+154-w*scale*.5,j*184+91-h*scale*.5,w*scale,h*scale);
  }
 }
 fs.writeFileSync(base+'proof'+row+'.jpg',c.toBuffer('image/jpeg',96));
}
