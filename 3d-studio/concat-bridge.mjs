import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {getAutomationPaths,getProjectsBaseDir} from './platform.mjs';

function isPidAlive(pid){
 if(!Number.isInteger(pid)||pid<=0)return false;
 try{process.kill(pid,0);return true}
 catch(err){return err?.code==='EPERM'}
}

export function findAutomationEndpoint(){
 const envAddr=(process.env.CONCAT_API_ADDRESS||'').trim();
 const envToken=(process.env.CONCAT_API_TOKEN||'').trim();
 if(envAddr&&envToken){
  const m=envAddr.match(/^\[?([^\]]+)\]?:(\d+)$/);
  if(m)return {host:m[1],port:Number(m[2]),token:envToken,address:envAddr,source:'env',pid:null};
 }
 for(const file of getAutomationPaths()){
  if(!fs.existsSync(file))continue;
  try{
   const listing=JSON.parse(fs.readFileSync(file,'utf8'));
   if(listing?.version!==1||!listing.address||!listing.token)continue;
   if(listing.pid&&!isPidAlive(listing.pid))continue;
   const m=String(listing.address).match(/^\[?([^\]]+)\]?:(\d+)$/);
   if(!m)continue;
   return {
    host:m[1],
    port:Number(m[2]),
    token:String(listing.token),
    address:String(listing.address),
    pid:listing.pid||null,
    apiVersion:listing.apiVersion||null,
    concat:listing.concat||null,
    source:file
   };
  }catch{}
 }
 return null;
}

class RpcSession{
 constructor(endpoint,timeoutMs=8000){
  this.endpoint=endpoint;
  this.timeoutMs=timeoutMs;
  this.nextId=1;
  this.socket=null;
  this.buffer='';
  this.pending=new Map();
 }
 async connect(){
  const {host,port,token}=this.endpoint;
  await new Promise((resolve,reject)=>{
   const sock=net.createConnection({host,port});
   this.socket=sock;
   sock.setNoDelay(true);
   const timer=setTimeout(()=>{sock.destroy();reject(Error('Čas za povezavo z NLE strežnikom je potekel.'))},this.timeoutMs);
   sock.once('connect',()=>{clearTimeout(timer);resolve()});
   sock.once('error',err=>{clearTimeout(timer);reject(Error('NLE strežnik ni dosegljiv ('+host+':'+port+'): '+err.message))});
   sock.on('data',chunk=>this._onData(chunk));
   sock.on('close',()=>{
    for(const [,p] of this.pending)p.reject(Error('Povezava z NLE strežnikom je bila prekinjena.'));
    this.pending.clear();
   });
  });
  await this.call('auth',{token});
 }
 _onData(chunk){
  this.buffer+=chunk.toString('utf8');
  let idx;
  while((idx=this.buffer.indexOf('\n'))>=0){
   const line=this.buffer.slice(0,idx).trim();
   this.buffer=this.buffer.slice(idx+1);
   if(!line)continue;
   let msg;
   try{msg=JSON.parse(line)}catch{continue}
   if(msg.id===undefined||msg.id===null){
    if(msg.error){
     for(const [,p] of this.pending)p.reject(Error(msg.error.message||'NLE zavrnil zahtevo.'));
     this.pending.clear();
    }
    continue;
   }
   const entry=this.pending.get(msg.id);
   if(!entry)continue;
   this.pending.delete(msg.id);
   if(msg.error)entry.reject(Error(msg.error.message||'Napaka NLE ('+(msg.error.data?.code||msg.error.code)+')'));
   else entry.resolve(msg.result);
  }
 }
 call(method,params={}){
  const id=this.nextId++;
  const payload=JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n';
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{
    this.pending.delete(id);
    reject(Error('Čas za NLE klic '+method+' je potekel.'));
   },Math.max(this.timeoutMs,30000));
   this.pending.set(id,{
    resolve:v=>{clearTimeout(timer);resolve(v)},
    reject:e=>{clearTimeout(timer);reject(e)}
   });
   this.socket.write(payload,err=>{
    if(err){
     clearTimeout(timer);
     this.pending.delete(id);
     reject(err);
    }
   });
  });
 }
 close(){
  try{this.socket?.end();this.socket?.destroy()}catch{}
  this.socket=null;
 }
}

export async function withNleClient(fn){
 const endpoint=findAutomationEndpoint();
 if(!endpoint)throw Error('AMS Studio NLE okno nima vklopljene avtomatizacije. Odpri AMS Studio -> Nastavitve -> Avtomatizacija in vklopi Skripte in aplikacije (ali klikni 3D Studio v zgornji vrstici).');
 const session=new RpcSession(endpoint);
 try{
  await session.connect();
  return await fn(session,endpoint);
 }finally{
  session.close();
 }
}

export async function getNleStatus(){
 const endpoint=findAutomationEndpoint();
 if(!endpoint){
  return {connected:false,address:null,version:null,projects:[],error:null};
 }
 const session=new RpcSession(endpoint,2500);
 try{
  await session.connect();
  const [version,projects]=await Promise.all([
   session.call('version',{}).catch(()=>null),
   session.call('project.list',{}).catch(()=>[])
  ]);
  return {
   connected:true,
   address:endpoint.address,
   pid:endpoint.pid,
   source:endpoint.source,
   version:version?.apiVersion||endpoint.apiVersion||null,
   capabilities:version?.capabilities||[],
   projects:Array.isArray(projects)?projects:[]
  };
 }catch(err){
  return {connected:false,address:endpoint.address,version:null,projects:[],error:err.message};
 }finally{
  session.close();
 }
}

function normPath(p){
 return path.resolve(String(p||'')).replace(/\\/g,'/').toLowerCase();
}

function findMediaIdByPath(projectDoc,filePath){
 const media=projectDoc?.media;
 const target=normPath(filePath);
 if(!media)return null;
 const list=Array.isArray(media)?media:Object.values(media);
 for(const item of list){
  const itemPath=item?.path||item?.file||item?.source?.path||'';
  if(itemPath&&normPath(itemPath)===target)return item.id||item.mediaId||null;
 }
 return null;
}

function extractProjectMedia(projectDoc){
 const media=projectDoc?.media;
 if(!media)return [];
 const list=Array.isArray(media)?media:Object.values(media);
 return list.map(m=>({
  id:m.id||m.mediaId||'',
  name:m.name||path.basename(m.path||m.file||''),
  path:m.path||m.file||m.source?.path||'',
  kind:m.kind||m.type||'video',
  duration:m.duration??null,
  width:m.width??null,
  height:m.height??null
 })).filter(m=>m.path&&fs.existsSync(m.path));
}

export async function listProjectMedia(projectPath){
 return await withNleClient(async client=>{
  let target=projectPath;
  if(!target){
   const list=await client.call('project.list',{});
   target=Array.isArray(list)&&list[0]?.path;
   if(!target)return {projectPath:null,media:[]};
  }
  const view=await client.call('project.open',{path:target});
  return {projectPath:target,name:view?.settings?.name||path.basename(target),media:extractProjectMedia(view?.project)};
 });
}

export async function sendMediaToTimeline({filePath,projectPath,startSeconds=0,createIfMissing=true,projectName='AMS 3D Projekt',width=1920,height=1080,save=true}={}){
 if(!filePath||!fs.existsSync(filePath))throw Error('Datoteka za prenos na časovnico ne obstaja: '+filePath);
 const absFile=path.resolve(filePath);
 return await withNleClient(async client=>{
  let target=projectPath;
  let view;
  if(!target){
   const list=await client.call('project.list',{});
   if(Array.isArray(list)&&list.length)target=list[0].path;
  }
  if(!target){
   if(!createIfMissing)throw Error('Ni odprtega NLE projekta.');
   const base=getProjectsBaseDir();
   fs.mkdirSync(base,{recursive:true});
   const folderName=projectName.normalize('NFKD').replace(/[^a-z0-9_-]+/gi,'-').slice(0,48)||'AMS-3D';
   const uniqueName=folderName+'-'+Date.now().toString(36).slice(-4);
   target=path.join(base,uniqueName);
   view=await client.call('project.create',{
    location:base,
    name:uniqueName,
    video:{width,height,rateNum:30,rateDen:1}
   });
  }else{
   view=await client.call('project.open',{path:target});
  }
  const imported=await client.call('media.import',{path:target,file:absFile});
  const mediaId=imported?.createdId||findMediaIdByPath(imported?.project,absFile);
  if(!mediaId)throw Error('Medij je bil uvožen, vendar njegov ID ni bil vrnjen.');
  const placed=await client.call('edit.apply',{
   path:target,
   command:{
    op:'addClipAtFirstFree',
    mediaId,
    start:Math.max(0,Number(startSeconds)||0)
   }
  });
  if(save)await client.call('project.save',{path:target});
  return {
   ok:true,
   projectPath:target,
   mediaId,
   clipId:placed?.createdId||null,
   filePath:absFile,
   startSeconds:Math.max(0,Number(startSeconds)||0)
  };
 });
}
