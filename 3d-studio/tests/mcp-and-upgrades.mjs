import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';

const studioDir=path.resolve(import.meta.dirname,'..');
const port=4289;
const origin='http://127.0.0.1:'+port;
const tmpRoot=fs.mkdtempSync(path.join(os.tmpdir(),'ams-mcp-test-'));
const dataDir=path.join(tmpRoot,'Media');
const outDir=path.join(tmpRoot,'Izvozi');
fs.mkdirSync(dataDir,{recursive:true});
fs.mkdirSync(outDir,{recursive:true});

let testApp,srv,mcp;
const sseEvents=[];
let sseAbort;

async function waitUp(){
 for(let i=0;i<60;i++){
  try{
   const r=await fetch(origin+'/api/media');
   if(r.ok)return;
  }catch{}
  await new Promise(ok=>setTimeout(ok,200));
 }
 throw Error('Test server failed to start');
}

function createMcpClient(){
 const child=spawn(process.execPath,[path.join(studioDir,'mcp.mjs')],{
  cwd:studioDir,
  env:{...process.env,AMS_PORT:String(port),AMS_DATA:dataDir,AMS_OUTPUT:outDir},
  stdio:['pipe','pipe','pipe']
 });
 let buf='',nextId=1;
 const pending=new Map();
 child.stdout.setEncoding('utf8');
 child.stderr.on('data',d=>process.stderr.write('[MCP ERR] '+d));
 child.stdout.on('data',chunk=>{
  buf+=chunk;
  let i;
  while((i=buf.indexOf('\n'))>=0){
   const line=buf.slice(0,i).trim();
   buf=buf.slice(i+1);
   if(!line)continue;
   const msg=JSON.parse(line);
   const p=pending.get(msg.id);
   if(p){pending.delete(msg.id);p.resolve(msg)}
  }
 });
 return {
  child,
  request(method,params={}){
   const id=nextId++;
   return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject});
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
   });
  },
  notify(method,params={}){
   child.stdin.write(JSON.stringify({jsonrpc:'2.0',method,params})+'\n');
  },
  async callTool(name,args={}){
   const resp=await this.request('tools/call',{name,arguments:args});
   assert.ok(resp.result,'Missing result for '+name+': '+JSON.stringify(resp));
   if(resp.result.isError)throw Error(name+' error: '+resp.result.content[0].text);
   return JSON.parse(resp.result.content[0].text);
  }
 };
}

try{
 // Tiny local web page for recorder verification
 testApp=http.createServer((req,res)=>{
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  res.end(`<!doctype html><html><body style="margin:0;background:#101826;color:#f2f6fa;font-family:sans-serif;height:1800px;display:flex;flex-direction:column;align-items:center;padding-top:120px">
   <h1 id="t">AMS Marketing Demo</h1>
   <button id="btn" style="padding:18px 28px;font-size:20px;border-radius:12px;border:0;background:#c9ff70;color:#111" onclick="document.getElementById('t').textContent='Kliknjeno!'">Začni zdaj</button>
  </body></html>`);
 });
 await new Promise(ok=>testApp.listen(0,'127.0.0.1',ok));
 const appUrl='http://127.0.0.1:'+testApp.address().port+'/';

 // Start isolated AMS Studio server
 srv=spawn(process.execPath,[path.join(studioDir,'server.mjs')],{
  cwd:studioDir,
  env:{...process.env,AMS_PORT:String(port),AMS_DATA:dataDir,AMS_OUTPUT:outDir},
  stdio:['ignore','pipe','pipe']
 });
 srv.stderr.on('data',d=>process.stderr.write('[SRV ERR] '+d));
 await waitUp();
 console.log('OK server up on',origin);

 // Subscribe to SSE events
 sseAbort=new AbortController();
 const ssePromise=(async()=>{
  const r=await fetch(origin+'/api/events',{signal:sseAbort.signal});
  const dec=new TextDecoder();
  let buf='';
  for await(const chunk of r.body){
   buf+=dec.decode(chunk,{stream:true});
   let idx;
   while((idx=buf.indexOf('\n\n'))>=0){
    const block=buf.slice(0,idx);buf=buf.slice(idx+2);
    const ev=block.match(/^event:\s*(.+)$/m)?.[1];
    const data=block.match(/^data:\s*(.+)$/m)?.[1];
    if(ev&&data)sseEvents.push({ev,data:JSON.parse(data)});
   }
  }
 })().catch(()=>{});
 await new Promise(ok=>setTimeout(ok,200));

 // Start MCP client
 mcp=createMcpClient();
 const init=await mcp.request('initialize',{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'test',version:'1.0'}});
 assert.equal(init.result.serverInfo.name,'ams-studio');
 mcp.notify('notifications/initialized');

 const list=await mcp.request('tools/list');
 assert.equal(list.result.tools.length,14,'Expected 14 MCP tools');
 console.log('OK MCP tools:',list.result.tools.map(t=>t.name).join(', '));

 const state=await mcp.callTool('ams_get_state');
 assert.ok(state.catalog.devices.phone);
 assert.ok(state.catalog.fonts.modern);
 assert.ok(state.catalog.bgStyles.mesh);
 assert.ok(state.catalog.lightings.keynote);
 assert.ok(state.catalog.layouts.right);
 console.log('OK ams_get_state');

 // Record local web app
 const rec=await mcp.callTool('ams_record_webapp',{
  url:appUrl,device:'phone',cursor:true,colorScheme:'dark',name:'demo-app',
  actions:[{type:'click',selector:'#btn',delay:400},{type:'scroll',y:300,steps:8}]
 });
 assert.equal(rec.kind,'video');
 assert.ok(rec.width>0&&rec.height>rec.width,'Expected portrait video for phone');
 assert.ok(rec.frames>10,'Expected >10 frames');
 console.log('OK ams_record_webapp',rec.width+'x'+rec.height,'frames='+rec.frames);

 // Set project with new visual features + bound media + 3D callouts + tap ripple + SFX
 const setRes=await mcp.callTool('ams_set_project',{
  name:'MCP Test',brand:'AMS',bg:'#111b2a',bgStyle:'mesh',accent:'#c9ff70',
  font:'modern',lighting:'keynote',motionBlur:true,sfx:true,presentation:false,format:'16:9',
  shots:[{
   type:'phone',title:'Hitro. *Pametno.*',subtitle:'Posneto samodejno z Antigravity',
   layout:'right',motion:'reel',seconds:1,screens:{phone:rec.id},
   tap:{x:0.5,y:0.42,at:0.35},
   callouts:[
    {badge:'REKORD',title:'+48 %',label:'Hitrejši izvoz',x:-4,y:-24,z:1.2,style:'glass',enter:0.05,exit:0.95},
    {badge:'NOVO',title:'3D',label:'Lebdeče kartice',x:32,y:26,z:1.15,scale:0.85,style:'accent',enter:0.1,exit:0.95}
   ]
  }]
 });
 assert.equal(setRes.ok,true);
 await new Promise(ok=>setTimeout(ok,250));
 assert.ok(sseEvents.some(e=>e.ev==='project'&&e.data.source==='antigravity'),'SSE project event missing');
 assert.ok(sseEvents.some(e=>e.ev==='media'),'SSE media event missing');
 console.log('OK ams_set_project + SSE broadcast');

 // Patch shot
 const patchRes=await mcp.callTool('ams_patch_shot',{index:0,patch:{angle:8}});
 assert.equal(patchRes.shot.angle,8);
 console.log('OK ams_patch_shot');

 // WebGL preview (copy to artifact scratch so we can visually inspect)
 const prevWeb=await mcp.callTool('ams_render_preview',{shot:0,frame:12,engine:'webgl',width:960});
 assert.ok(fs.existsSync(prevWeb.path)&&fs.statSync(prevWeb.path).size>2000,'Invalid WebGL preview PNG');
 if(process.env.AMS_KEEP_PREVIEW)fs.copyFileSync(prevWeb.path,process.env.AMS_KEEP_PREVIEW);
 console.log('OK ams_render_preview webgl',fs.statSync(prevWeb.path).size,'bytes');

 // EEVEE preview
 const prevEevee=await mcp.callTool('ams_render_preview',{shot:0,frame:12,engine:'eevee'});
 assert.ok(fs.existsSync(prevEevee.path)&&fs.statSync(prevEevee.path).size>2000,'Invalid EEVEE preview PNG');
 if(process.env.AMS_KEEP_EEVEE)fs.copyFileSync(prevEevee.path,process.env.AMS_KEEP_EEVEE);
 console.log('OK ams_render_preview eevee',fs.statSync(prevEevee.path).size,'bytes');

 // Fast MP4 export (with SFX audio track!)
 const exp=await mcp.callTool('ams_export_video',{mode:'fast',wait:true});
 assert.equal(exp.status,'done',exp.error||'Export failed');
 assert.ok(exp.absoluteFiles.length===1&&fs.existsSync(exp.absoluteFiles[0]));
 const probeOut=execFileSync('ffprobe',['-v','error','-show_streams','-of','json',exp.absoluteFiles[0]],{encoding:'utf8'});
 const probe=JSON.parse(probeOut);
 const v=probe.streams.find(s=>s.codec_type==='video');
 const a=probe.streams.find(s=>s.codec_type==='audio');
 assert.equal(Number(v.nb_frames),30);
 assert.ok(a,'Expected synthesized SFX audio track in MP4');
 console.log('OK ams_export_video fast MP4 + SFX',exp.absoluteFiles[0],'frames='+v.nb_frames,'audio='+a.codec_name);

 // Portable .ams.zip package export + import round-trip
 const pkg=await mcp.callTool('ams_export_package');
 assert.ok(fs.existsSync(pkg.path)&&pkg.mediaCount===1&&pkg.size>1000,'Invalid .ams.zip package');
 console.log('OK ams_export_package',pkg.file,pkg.size,'bytes');
 const pkgBuf=fs.readFileSync(pkg.path);
 const token=fs.readFileSync(path.join(path.dirname(dataDir),'api-token'),'utf8').trim();
 const impResp=await fetch(origin+'/api/package/import',{method:'POST',headers:{'X-AMS-Token':token},body:pkgBuf});
 assert.equal(impResp.status,200);
 const impJson=await impResp.json();
 assert.equal(impJson.p.shots[0].callouts.length,2);
 console.log('OK package/import round-trip');

 // Verify AMS Solutions portfolio MCP tools (Tremble 1-click 3D promo)
 const pf=await mcp.callTool('ams_get_portfolio');
 assert.ok(pf.portfolio.length>=18&&pf.portfolio.some(x=>x.slug==='tremble'));
 console.log('OK ams_get_portfolio',pf.portfolio.length,'projects');
 const tremblePromo=await mcp.callTool('ams_build_portfolio_promo',{slug:'tremble',mode:'screenshot',format:'16:9'});
 assert.equal(tremblePromo.project.shots.length,3);
 assert.equal(tremblePromo.project.accent,'#F4436C');
 const prevTremble=await mcp.callTool('ams_render_preview',{shot:0,frame:45,engine:'webgl',width:960});
 assert.ok(fs.existsSync(prevTremble.path)&&fs.statSync(prevTremble.path).size>2000);
 if(process.env.AMS_KEEP_TREMBLE)fs.copyFileSync(prevTremble.path,process.env.AMS_KEEP_TREMBLE);
 console.log('OK ams_build_portfolio_promo tremble + preview',fs.statSync(prevTremble.path).size,'bytes');

 // Verify Streamable HTTP /mcp (GET discovery + POST JSON-RPC) & GET /api/mcp
 const getMcp=await fetch(origin+'/mcp');
 assert.equal(getMcp.status,200);
 const getMcpJson=await getMcp.json();
 assert.equal(getMcpJson.name,'ams-studio');
 assert.equal(getMcpJson.tools.length,14);
 console.log('OK GET /mcp discovery',getMcpJson.tools.length,'tools');

 const postInit=await fetch(origin+'/mcp',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2024-11-05'}})
 });
 assert.equal(postInit.status,200);
 const sid=postInit.headers.get('mcp-session-id');
 assert.ok(sid,'Missing Mcp-Session-Id header');
 const postTools=await fetch(origin+'/mcp',{
  method:'POST',headers:{'Content-Type':'application/json','Mcp-Session-Id':sid},
  body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/list'})
 });
 const postToolsJson=await postTools.json();
 assert.equal(postToolsJson.result.tools.length,14);
 const postCall=await fetch(origin+'/mcp',{
  method:'POST',headers:{'Content-Type':'application/json','Mcp-Session-Id':sid},
  body:JSON.stringify({jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'ams_get_portfolio',arguments:{}}})
 });
 const postCallJson=await postCall.json();
 assert.ok(!postCallJson.result.isError&&JSON.parse(postCallJson.result.content[0].text).portfolio.length>=18);
 console.log('OK POST /mcp Streamable HTTP tools/list + tools/call');

 const apiMcp=await (await fetch(origin+'/api/mcp')).json();
 assert.equal(apiMcp.clients.claudeCode,true);
 assert.equal(apiMcp.clients.codexGpt,true);
 assert.equal(apiMcp.clients.antigravity,true);
 console.log('OK GET /api/mcp',JSON.stringify(apiMcp.clients));

 // Verify ChatGPT tunnel isolation, OpenAPI 3.1 spec, /gpt/* REST endpoints, and live ngrok tunnel
 const cgStat=await (await fetch(origin+'/api/chatgpt/status')).json();
 assert.equal(cgStat.running,false);
 assert.ok(cgStat.localOpenApiUrl.includes('/t/'));
 const secretUrl=new URL(cgStat.localOpenApiUrl);
 const tunnelPrefix=secretUrl.pathname.replace(/\/openapi\.json$/,'');

 // Spoofed remote Host / X-Forwarded-Host must be rejected with 403 when tunnel is off
 const blocked=await fetch(origin+tunnelPrefix+'/mcp',{headers:{'X-Forwarded-Host':'fake.ngrok-free.app'}});
 assert.equal(blocked.status,403,'Remote forwarded request must be 403 when tunnel is off');
 console.log('OK tunnel isolation 403 when stopped');

 const spec=await (await fetch(origin+tunnelPrefix+'/openapi.json')).json();
 assert.equal(spec.openapi,'3.1.0');
 assert.ok(spec.paths['/gpt/ams_build_portfolio_promo']?.post);
 assert.ok(spec.paths['/gpt/ams_get_state']?.get);
 console.log('OK OpenAPI 3.1 schema',Object.keys(spec.paths).length,'paths');

 const gptPf=await (await fetch(origin+tunnelPrefix+'/gpt/ams_get_portfolio')).json();
 assert.ok(gptPf.portfolio.length>=18);
 const gptPrev=await (await fetch(origin+tunnelPrefix+'/gpt/ams_render_preview',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({shot:0,frame:12,engine:'webgl',width:480})
 })).json();
 assert.ok(gptPrev.previewUrl&&gptPrev.previewUrl.includes(tunnelPrefix+'/preview/'));
 const prevPngResp=await fetch(gptPrev.previewUrl);
 assert.equal(prevPngResp.status,200);
 assert.equal(prevPngResp.headers.get('content-type'),'image/png');
 console.log('OK ChatGPT /gpt/* actions + /preview PNG');

 if(cgStat.binaries?.ngrok){
  const token=fs.readFileSync(path.join(path.dirname(dataDir),'api-token'),'utf8').trim();
  const started=await (await fetch(origin+'/api/chatgpt/tunnel/start',{
   method:'POST',headers:{'X-AMS-Token':token,'Content-Type':'application/json'},body:'{}'
  })).json();
  assert.equal(started.running,true);
  assert.ok(started.mcpUrl?.startsWith('https://'));
  assert.ok(started.openapiUrl?.startsWith('https://'));
  console.log('OK live ngrok tunnel started:',started.url);

  // Confirm tunnel root (without /t/<secret>) is blocked 403 while /t/<secret>/mcp works!
  const rootBlocked=await fetch(started.url+'/',{headers:{'ngrok-skip-browser-warning':'1'}});
  assert.equal(rootBlocked.status,403,'Public tunnel root without secret must be 403');
  const pubMcp=await fetch(started.mcpUrl,{headers:{'ngrok-skip-browser-warning':'1'}});
  assert.equal(pubMcp.status,200);
  const pubMcpJson=await pubMcp.json();
  assert.equal(pubMcpJson.name,'ams-studio');
  console.log('OK live HTTPS ChatGPT MCP verified (root 403, /t/<secret>/mcp 200)');

  const stopped=await (await fetch(origin+'/api/chatgpt/tunnel/stop',{
   method:'POST',headers:{'X-AMS-Token':token},body:''
  })).json();
  assert.equal(stopped.running,false);
  console.log('OK live ngrok tunnel stopped');
 }

 // Verify media delete via MCP
 const delRes=await mcp.callTool('ams_delete_media',{id:rec.id});
 assert.equal(delRes.ok,true);
 console.log('OK ams_delete_media');

 sseAbort.abort();
 await ssePromise;
 console.log('ALL_MCP_AND_UPGRADE_TESTS_PASS');
}finally{
 sseAbort?.abort();
 mcp?.child.kill();
 srv?.kill();
 testApp?.close();
 await new Promise(ok=>setTimeout(ok,300));
 fs.rmSync(tmpRoot,{recursive:true,force:true});
}
