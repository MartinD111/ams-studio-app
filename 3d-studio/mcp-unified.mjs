import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {dispatchRpc,tools as amsTools} from './mcp-core.mjs';
import {findNativeBinary,getDataDir} from './platform.mjs';

const studioDir=import.meta.dirname;
const port=Number(process.env.AMS_PORT||4276);
const origin='http://127.0.0.1:'+port;
const dataDir=getDataDir();
const tokenFile=path.join(path.dirname(dataDir),'api-token');

function readToken(){
 try{return fs.readFileSync(tokenFile,'utf8').trim()}catch{return ''}
}
async function ping(){
 try{
  const r=await fetch(origin+'/api/media',{signal:AbortSignal.timeout(1500)});
  if(!r.ok)return false;
  const v=await r.json();
  return !!v.media;
 }catch{return false}
}
async function ensureServer(){
 if(await ping())return;
 const env={...process.env,AMS_PORT:String(port),AMS_DATA:dataDir};
 if(process.env.AMS_OUTPUT)env.AMS_OUTPUT=process.env.AMS_OUTPUT;
 const srv=spawn(process.execPath,[path.join(studioDir,'server.mjs')],{
  cwd:studioDir,env,detached:true,windowsHide:true,stdio:'ignore'
 });
 srv.unref();
 for(let i=0;i<60;i++){
  await new Promise(ok=>setTimeout(ok,250));
  if(await ping())return;
 }
 throw Error('AMS Studio 3D strežnika ni bilo mogoče zagnati na '+origin);
}
async function callApi(route,method='GET',bodyObj){
 await ensureServer();
 const token=readToken();
 const headers={'X-AMS-Token':token};
 if(bodyObj!==undefined)headers['Content-Type']='application/json';
 const r=await fetch(origin+route,{
  method,
  headers,
  body:bodyObj===undefined?undefined:JSON.stringify(bodyObj)
 });
 const text=await r.text();
 let parsed;
 try{parsed=JSON.parse(text)}catch{throw Error('Nepričakovan odgovor strežnika ('+r.status+'): '+text.slice(0,200))}
 if(!r.ok)throw Error(parsed.error||'Napaka API ('+r.status+')');
 return parsed;
}

const amsToolNames=new Set(amsTools.map(t=>t.name));
let nleProc=null;
let nleReady=null;
let nleBuffer='';
let nleNextId=10000;
const nlePending=new Map();

function startNleProxy(){
 if(nleReady)return nleReady;
 nleReady=(async()=>{
  const bin=findNativeBinary(studioDir);
  if(!bin)return null;
  const proc=spawn(bin,['--mcp'],{stdio:['pipe','pipe','pipe'],windowsHide:true});
  nleProc=proc;
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data',chunk=>{
   nleBuffer+=chunk;
   let idx;
   while((idx=nleBuffer.indexOf('\n'))>=0){
    const line=nleBuffer.slice(0,idx).trim();
    nleBuffer=nleBuffer.slice(idx+1);
    if(!line)continue;
    try{
     const msg=JSON.parse(line);
     const entry=nlePending.get(msg.id);
     if(entry){nlePending.delete(msg.id);entry.resolve(msg)}
    }catch{}
   }
  });
  proc.stderr.on('data',d=>process.stderr.write('[ams-nle-mcp] '+d));
  proc.once('exit',()=>{
   for(const [,p] of nlePending)p.reject(Error('NLE MCP proces se je zaprl.'));
   nlePending.clear();
   nleProc=null;
   nleReady=null;
  });
  await callNle('initialize',{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'ams-studio-unified',version:'1.0.0'}}).catch(()=>{});
  proc.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  return proc;
 })();
 return nleReady;
}

function callNle(method,params={}){
 return new Promise((resolve,reject)=>{
  if(!nleProc||nleProc.killed)return reject(Error('NLE binarna datoteka ni zagnana.'));
  const id=nleNextId++;
  const timer=setTimeout(()=>{nlePending.delete(id);reject(Error('NLE MCP timeout: '+method))},45000);
  nlePending.set(id,{
   resolve:v=>{clearTimeout(timer);resolve(v)},
   reject:e=>{clearTimeout(timer);reject(e)}
  });
  nleProc.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n',err=>{
   if(err){clearTimeout(timer);nlePending.delete(id);reject(err)}
  });
 });
}

function writeMsg(msg){
 if(msg)process.stdout.write(JSON.stringify(msg)+'\n');
}

async function handleMessage(msg){
 if(!msg||typeof msg!=='object')return;
 const {id,method,params}=msg;
 if(id===undefined||id===null)return;
 if(method==='tools/list'){
  const base=await dispatchRpc(msg,callApi,origin);
  let extra=[];
  try{
   const proc=await startNleProxy();
   if(proc){
    const nleRes=await callNle('tools/list',{});
    if(Array.isArray(nleRes?.result?.tools)){
     extra=nleRes.result.tools.filter(t=>!amsToolNames.has(t.name));
    }
   }
  }catch(err){
   process.stderr.write('ams-mcp-unified: NLE tools unavailable: '+err.message+'\n');
  }
  base.result.tools=[...base.result.tools,...extra];
  return writeMsg(base);
 }
 if(method==='tools/call'&&params?.name&&!amsToolNames.has(params.name)){
  try{
   const proc=await startNleProxy();
   if(!proc)throw Error('Nativni AMS Studio NLE (concat --mcp) še ni preveden ali najden.');
   const nleRes=await callNle('tools/call',params);
   return writeMsg({jsonrpc:'2.0',id,...(nleRes.error?{error:nleRes.error}:{result:nleRes.result})});
  }catch(err){
   return writeMsg({jsonrpc:'2.0',id,result:{content:[{type:'text',text:String(err?.message||err)}],isError:true}});
  }
 }
 if(method==='initialize'){
  return writeMsg({
   jsonrpc:'2.0',id,
   result:{
    protocolVersion:params?.protocolVersion||'2024-11-05',
    capabilities:{tools:{}},
    serverInfo:{name:'ams-studio-unified',version:'2.0.0'}
   }
  });
 }
 const resp=await dispatchRpc(msg,callApi,origin);
 writeMsg(resp);
}

let buffer='';
process.stdin.setEncoding('utf8');
process.stdin.on('data',chunk=>{
 buffer+=chunk;
 let idx;
 while((idx=buffer.indexOf('\n'))>=0){
  const line=buffer.slice(0,idx).trim();
  buffer=buffer.slice(idx+1);
  if(!line)continue;
  try{void handleMessage(JSON.parse(line))}
  catch(err){process.stderr.write('MCP parse error: '+err.message+'\n')}
 }
});
process.stdin.on('error',err=>process.stderr.write('MCP stdin error: '+err.message+'\n'));
for(const sig of ['SIGINT','SIGTERM','exit'])process.on(sig,()=>{try{nleProc?.kill()}catch{}});
