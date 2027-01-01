import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {getDataDir,getOutputDir,findBlender,defaultCyclesDevice,getAutomationPaths} from '../platform.mjs';
import {findAutomationEndpoint,getNleStatus,sendMediaToTimeline,listProjectMedia} from '../concat-bridge.mjs';
import {tools} from '../mcp-core.mjs';

console.log('=== Testing platform.mjs ===');
const d=getDataDir();
assert.ok(d&&path.isAbsolute(d),'dataDir must be absolute');
const o=getOutputDir(path.resolve(import.meta.dirname,'..'));
assert.ok(o&&path.isAbsolute(o),'outputDir must be absolute');
assert.ok(findBlender().length>0,'findBlender must return a path');
assert.ok(['METAL','ONEAPI','CPU','CUDA','OPTIX'].includes(defaultCyclesDevice().toUpperCase()),'cycles device valid');
assert.ok(getAutomationPaths().length>=2,'automation paths returned');
console.log('OK platform.mjs:',{d,o,cycles:defaultCyclesDevice()});

console.log('=== Testing concat-bridge.mjs against mock JSON-RPC server ===');
const tmpDir=fs.mkdtempSync(path.join(os.tmpdir(),'ams-bridge-test-'));
const dummyVideo=path.join(tmpDir,'clip.mp4');
fs.writeFileSync(dummyVideo,Buffer.from('fake-mp4'));
const fakeProj=path.join(tmpDir,'proj');
fs.mkdirSync(fakeProj,{recursive:true});

const seen=[];
const token='test-token-1234567890';
let authed=false;
const mockSrv=net.createServer(sock=>{
 let buf='';
 sock.on('data',chunk=>{
  buf+=chunk.toString('utf8');
  let idx;
  while((idx=buf.indexOf('\n'))>=0){
   const line=buf.slice(0,idx).trim();
   buf=buf.slice(idx+1);
   if(!line)continue;
   const msg=JSON.parse(line);
   seen.push(msg.method);
   if(msg.method==='auth'){
    assert.equal(msg.params.token,token);
    authed=true;
    sock.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result:{ok:true}})+'\n');
   }else if(msg.method==='version'){
    sock.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result:{apiVersion:'0.2',capabilities:['events','json-rpc']}})+'\n');
   }else if(msg.method==='project.list'){
    sock.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result:[{path:fakeProj,name:'Demo Project'}]})+'\n');
   }else if(msg.method==='project.open'){
    sock.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result:{settings:{name:'Demo Project'},project:{media:[{id:'m1',name:'clip.mp4',path:dummyVideo,kind:'video'}]}}})+'\n');
   }else if(msg.method==='media.import'){
    sock.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result:{createdId:'m-new',project:{media:[{id:'m-new',path:msg.params.file}]}}})+'\n');
   }else if(msg.method==='edit.apply'){
    assert.equal(msg.params.command.op,'addClipAtFirstFree');
    assert.equal(msg.params.command.mediaId,'m-new');
    sock.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result:{createdId:'c-new',project:{}}})+'\n');
   }else if(msg.method==='project.save'){
    sock.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result:{}})+'\n');
   }else{
    sock.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,error:{code:-32601,message:'unknown '+msg.method}})+'\n');
   }
  }
 });
});

await new Promise(ok=>mockSrv.listen(0,'127.0.0.1',ok));
const addr='127.0.0.1:'+mockSrv.address().port;
process.env.CONCAT_API_ADDRESS=addr;
process.env.CONCAT_API_TOKEN=token;

try{
 const ep=findAutomationEndpoint();
 assert.equal(ep.address,addr);
 const st=await getNleStatus();
 assert.equal(st.connected,true);
 assert.equal(st.projects.length,1);
 assert.equal(authed,true);
 const listed=await listProjectMedia();
 assert.equal(listed.media.length,1);
 const sent=await sendMediaToTimeline({filePath:dummyVideo,startSeconds:2.5});
 assert.equal(sent.ok,true);
 assert.equal(sent.mediaId,'m-new');
 assert.equal(sent.clipId,'c-new');
 assert.ok(seen.includes('media.import')&&seen.includes('edit.apply')&&seen.includes('project.save'));
 console.log('OK concat-bridge.mjs RPC calls:',seen.join(' -> '));
}finally{
 delete process.env.CONCAT_API_ADDRESS;
 delete process.env.CONCAT_API_TOKEN;
 mockSrv.close();
 fs.rmSync(tmpDir,{recursive:true,force:true});
}

console.log('=== Testing MCP core tools ===');
const toolNames=new Set(tools.map(t=>t.name));
for(const req of ['ams_get_state','ams_record_webapp','ams_import_media','ams_delete_media','ams_set_project','ams_patch_shot','ams_render_preview','ams_export_video','ams_export_package','ams_get_portfolio','ams_build_portfolio_promo','ams_timeline_status','ams_send_3d_to_timeline','ams_record_to_timeline']){
 assert.ok(toolNames.has(req),'Missing MCP tool: '+req);
}
console.log('OK all '+tools.length+' MCP tools registered');

console.log('=== Testing mcp-unified.mjs initialize + tools/list ===');
await new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,[path.join(import.meta.dirname,'..','mcp-unified.mjs')],{stdio:['pipe','pipe','pipe']});
 let out='',err='';
 child.stdout.on('data',d=>{
  out+=d.toString('utf8');
  if(out.includes('"ams_timeline_status"')){child.kill();resolve()}
 });
 child.stderr.on('data',d=>err+=d.toString());
 child.once('error',reject);
 child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2024-11-05'}})+'\n');
 child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/list',params:{}})+'\n');
 setTimeout(()=>{child.kill();reject(Error('mcp-unified timeout. stderr='+err+' stdout='+out.slice(0,300)))},10000);
});
console.log('OK mcp-unified.mjs responded with unified tool list');
console.log('ALL BRIDGE & PLATFORM CHECKS PASSED!');
