import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {devices,slots} from './public/model.mjs';
import {launchBrowser} from './platform.mjs';

const even=n=>Math.max(2,Math.round(n/2)*2);

function resolveDimensions(deviceId,slotId){
 const targetSlot=slotId&&Object.hasOwn(slots,slotId)?slotId:devices[Object.hasOwn(devices,deviceId)?deviceId:'phone'][1][0];
 const [slotName,nativeW,nativeH]=slots[targetSlot];
 const ratio=nativeW/nativeH;
 const isPortrait=nativeH>nativeW;
 const isSquare=Math.abs(ratio-1)<0.12;
 let cssW,cssH,scale;
 if(isSquare){
  cssW=460;cssH=even(460/ratio);scale=2;
 }else if(isPortrait){
  cssW=nativeW<=1100?412:402;
  cssH=even(cssW/ratio);
  scale=2;
 }else{
  cssW=nativeW>=2400?1440:Math.min(1440,nativeW);
  cssH=even(cssW/ratio);
  scale=cssW*2<=1920&&cssH*2<=1920?2:1;
 }
 let videoW=even(cssW*scale),videoH=even(cssH*scale);
 const maxDim=Math.max(videoW,videoH);
 if(maxDim>1920){
  const k=1920/maxDim;
  videoW=even(videoW*k);videoH=even(videoH*k);
 }
 return {slot:targetSlot,slotName,cssW:even(cssW),cssH:even(cssH),scale,videoW,videoH};
}

function cursorInitScript(){
 if(window.top!==window)return;
 const install=()=>{
  if(document.getElementById('__ams_cursor'))return;
  const style=document.createElement('style');
  style.textContent=`
   #__ams_cursor{position:fixed;left:0;top:0;width:22px;height:22px;border-radius:50%;background:rgba(255,255,255,.92);border:2px solid rgba(15,20,28,.85);box-shadow:0 4px 14px rgba(0,0,0,.35);pointer-events:none;z-index:2147483647;transform:translate(-50%,-50%) scale(1);opacity:0;transition:opacity .15s ease,transform .12s ease}
   #__ams_cursor.down{transform:translate(-50%,-50%) scale(.78)}
   .__ams_ripple{position:fixed;width:16px;height:16px;border-radius:50%;border:2.5px solid rgba(198,255,112,.95);background:rgba(198,255,112,.18);pointer-events:none;z-index:2147483646;transform:translate(-50%,-50%) scale(1);animation:__ams_rip .52s ease-out forwards}
   @keyframes __ams_rip{to{transform:translate(-50%,-50%) scale(4.2);opacity:0}}
  `;
  (document.head||document.documentElement).appendChild(style);
  const dot=document.createElement('div');
  dot.id='__ams_cursor';
  (document.body||document.documentElement).appendChild(dot);
  window.addEventListener('mousemove',e=>{dot.style.opacity='1';dot.style.left=e.clientX+'px';dot.style.top=e.clientY+'px'},{passive:true});
  window.addEventListener('mousedown',e=>{
   dot.style.opacity='1';dot.style.left=e.clientX+'px';dot.style.top=e.clientY+'px';dot.classList.add('down');
   const r=document.createElement('div');r.className='__ams_ripple';r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';
   (document.body||document.documentElement).appendChild(r);setTimeout(()=>r.remove(),560);
  },{passive:true});
  window.addEventListener('mouseup',()=>dot.classList.remove('down'),{passive:true});
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
 else install();
}

async function resolvePoint(page,action){
 if(action.selector){
  const loc=page.locator(action.selector).first();
  await loc.scrollIntoViewIfNeeded().catch(()=>{});
  const box=await loc.boundingBox();
  if(!box)throw Error('Element ni najden: '+action.selector);
  return {x:box.x+box.width/2,y:box.y+box.height/2};
 }
 return {x:Number(action.x)||0,y:Number(action.y)||0};
}

export async function recordWebApp(options={}){
 const rawUrl=String(options.url||'').trim();
 let parsed;
 try{parsed=new URL(rawUrl)}catch{throw Error('Neveljaven URL naslov.')}
 if(!['http:','https:'].includes(parsed.protocol))throw Error('Podprta sta samo http:// in https:// naslova.');

 const dims=resolveDimensions(options.device||'phone',options.slot);
 const tmpDir=fs.mkdtempSync(path.join(os.tmpdir(),'ams-rec-'));
 let browser,context;
 try{
  browser=await launchBrowser(chromium);
  context=await browser.newContext({
   viewport:{width:dims.cssW,height:dims.cssH},
   deviceScaleFactor:dims.scale,
   colorScheme:options.colorScheme==='light'?'light':'dark',
   recordVideo:{dir:tmpDir,size:{width:dims.videoW,height:dims.videoH}}
  });
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  if(options.cursor!==false)await page.addInitScript(cursorInitScript);
  await page.goto(parsed.href,{waitUntil:'networkidle',timeout:15000}).catch(()=>page.waitForLoadState('domcontentloaded').catch(()=>{}));
  const startDelay=Math.max(0,Math.min(5000,Number(options.startDelayMs??500)));
  if(startDelay)await page.waitForTimeout(startDelay);

  const actions=Array.isArray(options.actions)?options.actions:[];
  if(actions.length){
   for(const a of actions){
    const type=a?.type;
    if(type==='wait'){
     await page.waitForTimeout(Math.max(50,Math.min(15000,Number(a.ms)||500)));
    }else if(type==='click'){
     const pt=await resolvePoint(page,a);
     await page.mouse.move(pt.x,pt.y,{steps:18});
     await page.waitForTimeout(80);
     await page.mouse.click(pt.x,pt.y);
     if(a.delay)await page.waitForTimeout(Math.max(0,Math.min(10000,Number(a.delay))));
    }else if(type==='hover'){
     const pt=await resolvePoint(page,a);
     await page.mouse.move(pt.x,pt.y,{steps:18});
     if(a.delay)await page.waitForTimeout(Math.max(0,Math.min(10000,Number(a.delay))));
    }else if(type==='scroll'){
     const total=Number(a.y)||400,steps=Math.max(4,Math.min(40,Number(a.steps)||15));
     const delta=total/steps,pause=Math.max(20,Math.round(600/steps));
     for(let i=0;i<steps;i++){await page.mouse.wheel(0,delta);await page.waitForTimeout(pause)}
    }else if(type==='type'){
     if(a.selector){
      const pt=await resolvePoint(page,a);
      await page.mouse.move(pt.x,pt.y,{steps:12});
      await page.mouse.click(pt.x,pt.y);
     }
     await page.keyboard.type(String(a.text||''),{delay:Math.max(0,Math.min(200,Number(a.delay??45)))});
    }else if(type==='goto'){
     const next=new URL(String(a.url||''));
     if(!['http:','https:'].includes(next.protocol))throw Error('Neveljaven URL v koraku goto.');
     await page.goto(next.href,{waitUntil:'networkidle',timeout:15000}).catch(()=>{});
    }
   }
  }else{
   const duration=Math.max(1000,Math.min(30000,(Number(options.duration)||4)*1000));
   if(options.autoScroll){
    const steps=20,part=Math.floor(duration/(steps+2));
    await page.waitForTimeout(part);
    for(let i=0;i<steps;i++){await page.mouse.wheel(0,26);await page.waitForTimeout(part)}
    await page.waitForTimeout(part);
   }else{
    await page.waitForTimeout(duration);
   }
  }
  const video=page.video();
  await context.close();context=null;
  const webmPath=await video.path();
  return {webmPath,tmpDir,width:dims.videoW,height:dims.videoH,slot:dims.slot,slotName:dims.slotName};
 }catch(err){
  if(context)await context.close().catch(()=>{});
  fs.rmSync(tmpDir,{recursive:true,force:true});
  throw err;
 }finally{
  await browser?.close().catch(()=>{});
 }
}
