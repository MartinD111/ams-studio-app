import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {project,validate,keys,foldingAt,viewAt,alternatives,devices} from '../public/model.mjs';
import fs from 'node:fs';
const p=project('duoStudio');
for(const [i,s] of p.shots.entries()){
 for(let j=0;j<=120;j++){
  const t=foldingAt(s,j/120);
  assert.ok(t>=0&&t<=1)
 }
}
const demo=project('twoDuo');
demo.name='AMS Duo';demo.brand='';demo.bg='#34415a';
demo.shots.push(...p.shots);validate(demo,{});
fs.writeFileSync('../Blender/AMS-Duo.json',JSON.stringify(demo,null,2));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:940}});
 const errors=[];page.setDefaultTimeout(75000);page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.goto('http://127.0.0.1:4276/');
 await page.waitForSelector('#device');
 await page.click('#manage');await page.setInputFiles('#open','../Blender/AMS-Duo.json');
 await page.waitForFunction(()=>document.querySelector('#motion').value==='studioPair');
 await page.locator('#clips button').nth(1).click();
 await page.click('#editFold');
 await page.locator('#seek').evaluate(n=>{n.value=180;n.dispatchEvent(new Event('input'))});
 await page.locator('#foldDial').evaluate(n=>{n.value=101;n.dispatchEvent(new Event('input'))});
 await page.click('#setKey');
 await page.locator('#inspector summary').first().click();await page.click('#viewAdd');
 await page.locator('#seek').evaluate(n=>{n.value=217;n.dispatchEvent(new Event('input'))});
 await page.locator('#angle').evaluate(n=>{n.value=15;n.dispatchEvent(new Event('input'))});
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('ams-project-v1')));
 validate(state,{});
 const edited=state.shots[1];
 assert.equal(edited.motion,'reveal');assert.equal(keys(edited).length,3);assert.equal(viewAt(edited,1)[0],15);
 assert.equal(edited.viewKeys.length,2);
 await page.click('#export');await page.selectOption('#mode','image');await page.selectOption('#quality','proof');
 await page.click('#go');
 await page.waitForFunction(()=>['Izvoz je pripravljen','Izvoz je preklican','Izvoz ni uspel'].includes(document.querySelector('#modalHeading').textContent),null,{timeout:180000});
 console.log(await page.locator('#modal').innerText());
 assert.equal(await page.locator('#modalHeading').textContent(),'Izvoz je pripravljen');
 assert.deepEqual(errors,[]);
 console.log('PASS')
}finally{await browser.close()}
