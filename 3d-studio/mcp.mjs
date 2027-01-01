import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {dispatchRpc} from './mcp-core.mjs';
import {getDataDir} from './platform.mjs';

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
 throw Error('AMS Studio strežnika ni bilo mogoče zagnati na '+origin);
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

function writeMsg(msg){
 if(msg)process.stdout.write(JSON.stringify(msg)+'\n');
}
async function handleMessage(msg){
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
