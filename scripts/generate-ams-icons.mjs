import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {createCanvas,loadImage}=require('c:/Users/marti/AMS d.o.o/Rotato/studio/node_modules/@napi-rs/canvas');

const root=path.resolve(import.meta.dirname,'..');
const svgMark=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#08182d"/>
      <stop offset="58%" stop-color="#0e2a50"/>
      <stop offset="100%" stop-color="#2E6FF2"/>
    </linearGradient>
    <linearGradient id="glow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#c2f581"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#bg)"/>
  <g transform="translate(86,74) scale(0.559,0.559)">
    <g transform="translate(0,654) scale(0.1,-0.1)" fill="url(#glow)">
      <path d="M0 3270 l0 -3270 3040 0 3040 0 0 2286 0 2286 -32 -24 c-201 -153 -690 -504 -921 -661 -117 -80 -156 -87 -205 -37 -60 59 -47 136 30 189 461 320 608 426 926 669 l202 155 0 838 0 839 -3040 0 -3040 0 0 -3270z m4670 2379 c144 -31 264 -120 323 -238 31 -63 32 -70 32 -186 0 -89 -5 -134 -18 -175 -72 -217 -253 -451 -582 -751 -154 -140 -166 -148 -215 -149 -83 0 -138 97 -94 168 9 15 61 65 116 112 127 109 348 335 416 425 29 39 73 111 98 160 99 198 76 332 -68 396 -80 35 -268 39 -443 9 -537 -91 -1361 -463 -1943 -877 -341 -243 -560 -463 -654 -659 -88 -182 -49 -305 120 -383 202 -92 494 -108 1237 -65 502 29 973 13 1250 -42 411 -82 645 -297 645 -594 0 -254 -170 -527 -527 -845 -563 -502 -1530 -989 -2117 -1066 -133 -17 -355 -7 -438 20 -195 63 -311 225 -295 413 11 132 78 254 222 406 281 297 766 591 1475 897 327 141 346 148 385 135 72 -24 105 -105 66 -166 -14 -23 -39 -40 -98 -64 -424 -174 -766 -335 -1003 -470 -160 -92 -383 -240 -485 -323 -121 -97 -268 -255 -301 -322 -154 -317 222 -409 842 -206 588 192 1333 640 1726 1038 167 169 255 293 298 423 28 83 25 203 -7 265 -85 165 -347 254 -838 286 -198 13 -423 9 -910 -17 -333 -17 -767 -14 -905 6 -177 27 -311 73 -420 145 -210 139 -252 385 -112 660 168 331 710 769 1402 1133 463 243 1067 460 1395 501 50 6 104 13 120 15 52 7 248 -2 305 -15z"/>
    </g>
  </g>
</svg>`;

function buildIco(pngBuffers){
 // ICO container wrapping PNG payloads (modern Windows Vista+ / macOS / Explorer)
 const count=pngBuffers.length;
 const header=Buffer.alloc(6);
 header.writeUInt16LE(0,0);
 header.writeUInt16LE(1,2);
 header.writeUInt16LE(count,4);
 const entries=Buffer.alloc(16*count);
 let offset=6+16*count;
 for(let i=0;i<count;i++){
  const {size,buf}=pngBuffers[i];
  const off=i*16;
  entries.writeUInt8(size>=256?0:size,off);
  entries.writeUInt8(size>=256?0:size,off+1);
  entries.writeUInt8(0,off+2);
  entries.writeUInt8(0,off+3);
  entries.writeUInt16LE(1,off+4);
  entries.writeUInt16LE(32,off+6);
  entries.writeUInt32LE(buf.length,off+8);
  entries.writeUInt32LE(offset,off+12);
  offset+=buf.length;
 }
 return Buffer.concat([header,entries,...pngBuffers.map(x=>x.buf)]);
}

const img=await loadImage(Buffer.from(svgMark,'utf8'));
async function renderPng(size){
 const c=createCanvas(size,size);
 const ctx=c.getContext('2d');
 ctx.drawImage(img,0,0,size,size);
 return await c.encode('png');
}

const desktopSizes=[16,32,64,128,256,512];
const icoInputs=[];
for(const size of desktopSizes){
 const buf=await renderPng(size);
 const dest=path.join(root,'assets','icons',`concat_logo_${size}.png`);
 fs.writeFileSync(dest,buf);
 if(size<=256)icoInputs.push({size,buf});
}
fs.writeFileSync(path.join(root,'assets','icons','concat.ico'),buildIco(icoInputs));

// Also update Android launcher icons
const androidMips=[
 ['mipmap-mdpi',48],
 ['mipmap-hdpi',72],
 ['mipmap-xhdpi',96],
 ['mipmap-xxhdpi',144],
 ['mipmap-xxxhdpi',192]
];
for(const [folder,size] of androidMips){
 const buf=await renderPng(size);
 const dest=path.join(root,'android-native','app','src','main','res',folder,'ic_launcher.png');
 if(fs.existsSync(path.dirname(dest)))fs.writeFileSync(dest,buf);
}

console.log('Generated AMS Studio icons for Desktop (.png + .ico) and Android (mipmap-*).');
