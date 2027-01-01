import fs from 'node:fs';

// Synthesizes a subtle, royalty-free studio SFX bed (transitions + tap clicks + callout pops).
// Produces a 48 kHz mono 16-bit PCM WAV buffer with zero external dependencies.
export function writeSfxWav(p,filePath,startFrame=0,totalFrames=null){
 const sampleRate=48000;
 const projectFrames=p.shots.reduce((a,s)=>a+s.frames,0);
 const endFrame=totalFrames===null?projectFrames:Math.min(projectFrames,startFrame+totalFrames);
 const outFrames=Math.max(1,endFrame-startFrame);
 const totalSamples=Math.ceil(outFrames/30*sampleRate);
 const mix=new Float32Array(totalSamples);

 let seed=0x9e3779b9;
 const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return ((seed>>>0)/4294967296)*2-1};

 function addWhoosh(atSec,gain=0.14,dur=0.28){
  const start=Math.round(atSec*sampleRate);
  const len=Math.round(dur*sampleRate);
  let lp=0,lp2=0;
  for(let i=0;i<len;i++){
   const idx=start+i;
   if(idx<0||idx>=totalSamples)continue;
   const t=i/len;
   const env=Math.sin(t*Math.PI)**2;
   const cutoff=0.03+0.14*Math.sin(t*Math.PI);
   const n=rand();
   lp+=cutoff*(n-lp);
   lp2+=cutoff*(lp-lp2);
   mix[idx]+=lp2*env*gain*2.8;
  }
 }
 function addPop(atSec,freq=620,gain=0.14,dur=0.075){
  const start=Math.round(atSec*sampleRate);
  const len=Math.round(dur*sampleRate);
  let phase=0;
  for(let i=0;i<len;i++){
   const idx=start+i;
   if(idx<0||idx>=totalSamples)continue;
   const t=i/len;
   const env=Math.exp(-t*28)*Math.sin(Math.min(1,t*16)*Math.PI/2);
   const f=freq*(1.25-0.45*t);
   phase+=2*Math.PI*f/sampleRate;
   mix[idx]+=Math.sin(phase)*env*gain;
  }
 }

 let cursor=0;
 for(let i=0;i<p.shots.length;i++){
  const s=p.shots[i];
  const relStart=(cursor-startFrame)/30;
  if(i>0)addWhoosh(relStart-0.09,0.13,0.28);
  if(s.tap)addPop(relStart+(s.tap.at??0.35)*(s.frames-1)/30,520,0.17,0.08);
  if(Array.isArray(s.callouts)){
   for(const c of s.callouts){
    addPop(relStart+(c.enter??0.15)*(s.frames-1)/30,780,0.09,0.065);
   }
  }
  cursor+=s.frames;
 }

 const header=Buffer.alloc(44);
 const dataSize=totalSamples*2;
 header.write('RIFF',0);
 header.writeUInt32LE(36+dataSize,4);
 header.write('WAVE',8);
 header.write('fmt ',12);
 header.writeUInt32LE(16,16);
 header.writeUInt16LE(1,20); // PCM
 header.writeUInt16LE(1,22); // mono
 header.writeUInt32LE(sampleRate,24);
 header.writeUInt32LE(sampleRate*2,28);
 header.writeUInt16LE(2,32);
 header.writeUInt16LE(16,34);
 header.write('data',36);
 header.writeUInt32LE(dataSize,40);

 const pcm=Buffer.alloc(dataSize);
 for(let i=0;i<totalSamples;i++){
  const v=Math.max(-1,Math.min(1,mix[i]));
  pcm.writeInt16LE(Math.round(v*32767),i*2);
 }
 fs.writeFileSync(filePath,Buffer.concat([header,pcm]));
 return filePath;
}
