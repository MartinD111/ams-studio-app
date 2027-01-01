import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import path from 'node:path';
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage({viewport:{width:1470,height:910}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 page.setDefaultTimeout(150000);
 await page.goto('http://127.0.0.1:'+(process.env.AMS_PORT||4276)+'/');
 await page.waitForSelector('#device');
 await page.click('#manage');
 await page.setInputFiles('#open','../Blender/Duo-FullHD/Duo-FullHD.json');
 await page.waitForFunction(()=>document.querySelector('#motion')?.value==='reveal');
 await page.locator('#seek').evaluate(el=>{el.value=46;el.dispatchEvent(new Event('input'))});
 await page.click('#cyclesProof');
 await page.waitForFunction(()=>document.querySelector('#proofSize')?.textContent==='Cycles · 960 × 540'||document.querySelector('#modalHeading')?.textContent==='Izvoz ni uspel');
 console.log(await page.locator('#modal').innerText());
 assert.equal(await page.locator('#proofSize').innerText(),'Cycles · 960 × 540');
 await page.screenshot({path:path.join(process.env.TEMP,'ams-phase-test','proof-ui.png')});
 await page.click('#adjustLight');
 assert.equal(await page.locator('#mode').inputValue(),'image');
 assert.equal(await page.locator('#quality').inputValue(),'proof');
 await page.click('#close');assert.deepEqual(errors,[]);
 console.log('PASS');
}finally{await b.close()}

