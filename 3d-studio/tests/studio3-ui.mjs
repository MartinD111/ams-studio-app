import {chromium} from 'playwright-core';
import path from 'node:path';
import assert from 'node:assert/strict';
import {project,templates,devices,validate,viewAt} from '../public/model.mjs';
import {parseStory} from '../public/story.mjs';
const origin='http://127.0.0.1:'+(process.env.AMS_PORT||4287);
const folder=path.resolve(import.meta.dirname,'../../Blender/Studio3-check');
for(const k in templates)validate(project(k),{});
assert.throws(()=>parseStory('{"shots":[{"type":"watchG","motion":"custom","seconds":3}]}'));
assert.throws(()=>parseStory('{"shots":[{"type":"laptop","motion":"open","seconds":3,"viewKeys":[[0,0,0,2,1],[0,0,0,1,1]]}]}'));
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage({viewport:{width:1440,height:910}});
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 page.setDefaultTimeout(20000);
 await page.goto(origin);
 await page.waitForSelector('#device');
 const click=key=>page.click('#'+key);
 const get=()=>page.evaluate(()=>JSON.parse(localStorage['ams-project-v1']));
 const seek=async n=>page.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))},n);
 assert.equal(await page.locator('#device option').count(),Object.keys(devices).length);
 assert.equal((await get()).shots.length,Object.keys(devices).length);
 await seek(64);await page.waitForTimeout(600);
 await page.screenshot({path:folder+'/editor.png'});
 await click('browse');
 await page.waitForFunction(n=>[...document.querySelectorAll('#gallery img')].length===n&&[...document.querySelectorAll('#gallery img')].every(im=>im.naturalWidth===480),Object.keys(devices).length);
 await page.screenshot({path:folder+'/gallery.png'});
 await page.locator('#gallery button').filter({hasText:'MacBook, iPhone'}).click();
 assert.equal(await page.inputValue('#device'),'family');
 await page.selectOption('#actor','watchS');await click('poseKey');await seek(72);
 await page.locator('#angle').evaluate(el=>{el.value=30;el.dispatchEvent(new Event('input'))});
 const group=(await get()).shots[0];
 assert.equal(group.parts.watchS.viewKeys.length,2);assert.equal(group.parts.watchS.viewKeys[1][1],30);assert.equal(group.angle,0);
 validate(await get(),{});
 await page.locator('#presets button').filter({hasText:'Tri pametne ure'}).click();await click('replace');
 await page.locator('#clips button').last().click();await seek(214);
 assert.equal(await page.inputValue('#device'),'watchG');
 await click('alpha');await click('poseKey');await seek(255);
 const canvas=await page.locator('#canvas').boundingBox();
 async function drag(x,y){
  const px=canvas.x+canvas.width*.5,py=canvas.y+canvas.height*.5;
  await page.mouse.move(px,py);await page.mouse.down();await page.mouse.move(px+x,py+y,{steps:6});await page.mouse.up()
 }
 await drag(70,50);await page.click('[data-tool=pan]');await drag(-48,-24);await page.mouse.wheel(0,-100);
 await page.waitForTimeout(500);
 const s=(await get()).shots[2];
 assert.equal(s.viewKeys.length,2);
 const a=viewAt(s,1);assert.ok(a[0]>10&&a[1]>5&&a[2]>1&&a[4]<0&&a[5]<0);
 assert.equal(await page.locator('#canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,1,1).data[3]),0);
 await page.screenshot({path:folder+'/manual.png'});
 await click('export');assert.equal(await page.inputValue('#mode'),'shot');assert.equal(await page.inputValue('#background'),'clean');
 await page.selectOption('#mode','clips');assert.match(await page.innerText('#explain'),/4444/);await page.selectOption('#mode','project');assert.match(await page.innerText('#explain'),/4444/);await click('close');
 await click('ai');await click('sampleBrief');
 const result={shots:[{type:'watchG',seconds:3,motion:'reel'},{type:'laptop',motion:'custom',seconds:2,keys:[[0,0],[.5,90],[1,180]]}]};
 if(await page.locator('#provider option[value=codex]').count()){
  await page.route('**/api/director',async route=>{
   assert.deepEqual(Object.keys(route.request().postDataJSON()).sort(),['brief','device','format','provider']);
   await route.fulfill({json:result})
  });
  await click('ask');await page.waitForSelector('#after');assert.equal(await page.locator('#proposal li').count(),2)
 }
 await page.selectOption('#provider','manual');await page.fill('#aiOutput',JSON.stringify(result));await click('readStory');
 await page.screenshot({path:folder+'/ai.png'});await click('replaceOne');
 assert.equal((await get()).shots.length,4);await click('undo');assert.equal((await get()).shots.length,3);await click('redo');assert.equal((await get()).shots.length,4);
 await page.locator('#clips button').last().click();assert.equal(await page.locator('#foldKeys button').count(),3);
 await page.setInputFiles('#upload',path.join(folder,'Output','screen-test.mp4'));
 await page.waitForFunction(()=>document.querySelector('#uploadState').textContent.startsWith('Klikni'));
 await click('fill');await click('fillGo');
 const p=await get();assert.ok(p.shots.every(s=>s.screens[s.type]?.id));
 await page.reload();await page.waitForSelector('#device');assert.equal((await get()).shots.length,4);
 await page.setViewportSize({width:1280,height:760});
 await page.screenshot({path:folder+'/small.png'});
 assert.deepEqual(errors,[]);
 console.log('PASS '+Object.keys(devices).length+' layouts, orbit, pan, zoom, keys, alpha, AI JSON, undo/redo, hinges, upload, distribution, reload')
}finally{await b.close()}

