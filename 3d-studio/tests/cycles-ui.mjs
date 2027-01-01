import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const origin='http://127.0.0.1:4281';
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage({viewport:{width:1440,height:940}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 page.setDefaultTimeout(75000);
 await page.goto(origin+'/');await page.waitForSelector('#device');
 await page.click('#manage');await page.click('#new');await page.click('#go');
 await page.selectOption('#device','iphoneFold');
 await page.fill('#seconds','0.5');await page.locator('#seconds').press('Tab');
 await page.selectOption('#motion','returnFold');
 await page.click('#editFold');
 await page.locator('#seek').evaluate(n=>{n.value=7;n.dispatchEvent(new Event('input'))});
 await page.locator('#foldDial').evaluate(n=>{n.value=120;n.dispatchEvent(new Event('input'))});
 await page.click('#setKey');
 assert.equal(await page.locator('#foldKeys button').count(),5);
 await page.locator('#media button').filter({hasText:'Video zaslona'}).first().click();
 await page.locator('#media button').filter({hasText:'Široki'}).first().click();
 await page.fill('#title','Blender test');
 await page.click('[data-tab="sound"]');await page.selectOption('#audio',{index:1});
 await page.click('[data-tab="shot"]');await page.click('#export');
 await page.selectOption('#mode','shot');await page.selectOption('#quality','proof');
 await page.click('#go');
 await page.waitForFunction(()=>['Izvoz je pripravljen','Izvoz je preklican','Izvoz ni uspel'].includes(document.querySelector('#modalHeading').textContent),null,{timeout:300000});
 console.log(await page.locator('#modal').innerText());
 const filename=await page.locator('#modal a').first().textContent({timeout:3000});
 const file=path.join(process.env.AMS_OUTPUT,filename);
 const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file])).streams;
 assert.equal(+meta[0].nb_frames,15);assert.equal(meta[1].codec_name,'aac');
 assert.deepEqual(errors,[]);
 console.log('PASS',file)
}finally{await b.close()}
