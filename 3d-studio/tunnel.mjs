import fs from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';

function findCmd(name){
 try{
  const cmd=process.platform==='win32'?'where.exe':'which';
  const out=execFileSync(cmd,[name],{windowsHide:true,encoding:'utf8',timeout:5000,stdio:['ignore','pipe','ignore']}).trim();
  const first=out.split(/\r?\n/)[0]?.trim();
  return first&&fs.lstatSync(first,{throwIfNoEntry:false})?first:null;
 }catch{return null}
}

export const tunnelBinaries={
 ngrok:findCmd('ngrok'),
 cloudflared:findCmd('cloudflared')
};

let activeTunnel=null;

export function getTunnelState(){
 if(!activeTunnel)return {running:false,provider:null,url:null,error:null};
 return {
  running:true,
  provider:activeTunnel.provider,
  url:activeTunnel.url,
  error:activeTunnel.error
 };
}

export async function stopTunnel(){
 if(!activeTunnel)return getTunnelState();
 const proc=activeTunnel.proc;
 activeTunnel=null;
 try{proc.kill()}catch{}
 return getTunnelState();
}

export async function startTunnel(port,{provider='auto',url:customUrl=''}={}){
 if(activeTunnel?.url)return getTunnelState();
 await stopTunnel();

 const picked=provider==='auto'
  ?(tunnelBinaries.ngrok?'ngrok':tunnelBinaries.cloudflared?'cloudflared':null)
  :provider;
 if(!picked||!tunnelBinaries[picked]){
  throw Error('Namesti ngrok (že na voljo prek WinGet) ali cloudflared za HTTPS tunel.');
 }

 const exe=tunnelBinaries[picked];
 const args=picked==='ngrok'
  ?['http',String(port),'--log=stdout','--log-format=json',...(customUrl?['--url',customUrl]:[])]
  :['tunnel','--url','http://127.0.0.1:'+port];

 const proc=spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});
 const state={provider:picked,url:null,error:null,proc};
 activeTunnel=state;

 let diag='';
 return await new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(err,res)=>{
   if(settled)return;
   settled=true;
   clearTimeout(timer);
   clearInterval(poll);
   if(err){void stopTunnel();reject(err)}
   else resolve(res);
  };
  const tryLine=line=>{
   diag=(diag+'\n'+line).slice(-2000);
   if(picked==='ngrok'){
    try{
     const obj=JSON.parse(line);
     if(obj.url&&/^https:\/\//i.test(obj.url)){state.url=obj.url.replace(/\/$/,'');finish(null,getTunnelState())}
     if(obj.err||obj.lvl==='eror'){state.error=String(obj.err||obj.msg||'Napaka ngrok.')}
    }catch{
     const m=line.match(/url=(https:\/\/[^\s"]+)/i);
     if(m){state.url=m[1].replace(/\/$/,'');finish(null,getTunnelState())}
    }
   }else{
    const m=line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if(m){state.url=m[0];finish(null,getTunnelState())}
   }
  };
  let buf='';
  const onData=chunk=>{
   buf+=chunk.toString();
   let idx;
   while((idx=buf.indexOf('\n'))>=0){
    const line=buf.slice(0,idx).trim();
    buf=buf.slice(idx+1);
    if(line)tryLine(line);
   }
  };
  proc.stdout.on('data',onData);
  proc.stderr.on('data',onData);
  proc.once('error',err=>finish(Error('Zagon tunela ni uspel: '+err.message)));
  proc.once('close',code=>{
   if(activeTunnel===state)activeTunnel=null;
   if(!settled)finish(Error(state.error||'Tunel se je zaprl ('+code+'). '+diag.slice(-300)));
  });

  // Fallback poll of ngrok local inspection API
  const poll=setInterval(async()=>{
   if(picked!=='ngrok'||settled)return;
   try{
    const r=await fetch('http://127.0.0.1:4040/api/tunnels',{signal:AbortSignal.timeout(800)});
    if(!r.ok)return;
    const data=await r.json();
    const pub=data.tunnels?.find(t=>/^https:\/\//i.test(t.public_url))?.public_url;
    if(pub){state.url=pub.replace(/\/$/,'');finish(null,getTunnelState())}
   }catch{}
  },500);

  const timer=setTimeout(()=>finish(Error(state.error||'Čas za zagon HTTPS tunela je potekel.')),18000);
 });
}
