import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {instructions,parseStory} from './public/story.mjs';
import {getCliSearchDirs,getClaudeDesktopConfigPath} from './platform.mjs';

function binary(id,override){
 const file=process.platform==='win32'?id+'.exe':id;
 const dirs=getCliSearchDirs(id);
 const options=override?[override]:dirs.filter(path.isAbsolute).map(dir=>path.join(dir,file));
 const exists=fn=>path.isAbsolute(fn)&&fs.statSync(fn,{throwIfNoEntry:false})?.isFile();
 const found=options.find(exists);
 if(found||override||id!=='codex'||process.platform!=='win32')return found;
 // Explorer-launched AMS does not inherit the Codex desktop session's PATH.
 try{
  const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const root=execFileSync(ps,['-NoProfile','-NonInteractive','-Command','(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation'],{windowsHide:true,encoding:'utf8',timeout:12000}).trim();
  const candidate=path.join(root,'app','resources',file);
  if(root&&exists(candidate))return candidate
 }catch{/* The transfer option remains available without the desktop app. */}
}
const apps={
 codex:binary('codex',process.env.AMS_CODEX),
 claude:binary('claude',process.env.AMS_CLAUDE),
 agy:binary('agy',process.env.AMS_AGY)
};
export const providers={codex:!!apps.codex,claude:!!apps.claude,agy:!!apps.agy};

function hasJsonServer(file){
 try{
  const j=JSON.parse(fs.readFileSync(file,'utf8'));
  return !!(j?.mcpServers&&Object.hasOwn(j.mcpServers,'ams-studio'));
 }catch{return false}
}
function hasCodexServer(file){
 try{
  return /^\[mcp_servers\.ams-studio\]/m.test(fs.readFileSync(file,'utf8'));
 }catch{return false}
}
export function getMcpClientStatuses(){
 const home=os.homedir();
 const wsMcp=path.resolve(import.meta.dirname,'..','.mcp.json');
 return {
  antigravity:hasJsonServer(path.join(home,'.gemini','config','mcp_config.json')),
  claudeCode:hasJsonServer(path.join(home,'.claude.json'))||hasJsonServer(wsMcp),
  claudeDesktop:hasJsonServer(getClaudeDesktopConfigPath()),
  codexGpt:hasCodexServer(path.join(home,'.codex','config.toml')),
  workspace:hasJsonServer(wsMcp)
 };
}

let running=false;
export async function plan(request,signal){
 const {provider,brief}=request;
 if(!Object.hasOwn(apps,provider)||!apps[provider])throw Error('Manjka ukazna vrstica. Uporabi prenos navodil.');
 if(running)throw Error('Priprava kadrov že poteka.');
 const input=instructions(brief,request),codex=provider==='codex',claude=provider==='claude';
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ams-director-'));
 running=true;
 try{
  const args=codex?['exec','--ephemeral','--ignore-user-config','--no-read-memories','--no-subagents','--skip-git-repo-check','--sandbox','read-only','--web-search','disabled','-c','features.shell_tool=false','--color','never','-']:
   claude?['-p','--tools','','--no-session-persistence','--setting-sources','user','--output-format','text']:
   ['--sandbox','--mode','plan','--disable-slash-commands','--print-timeout','110s','-p',input];
  const result=await new Promise((ok,fail)=>{
   const child=spawn(apps[provider],args,{cwd:dir,shell:false,windowsHide:true,stdio:['pipe','pipe','pipe'],timeout:120000,signal});
   let out='',diagnostics='';
   child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
   child.stdout.on('data',x=>{out+=x;if(out.length>150000)child.kill()});
   child.stderr.on('data',x=>diagnostics=(diagnostics+x).slice(-4096));
   child.stdin.on('error',()=>{});child.stdin.end((codex||claude)?input:'');
   child.once('error',()=>fail(Error('Zagon je bil preklican ali ponudnik ni dosegljiv.')));
   child.once('close',code=>{
    if(code===0)return ok(out);
    if(child.killed)return fail(Error('Čas za odgovor je potekel. Poskusi s krajšim opisom.'));
    if(/login|sign in|unauthori|authentication/i.test(diagnostics))return fail(Error('Najprej se prijavi v ukazni vrstici izbranega ponudnika.'));
    fail(Error('Ponudnik ni vrnil predloga. Preveri povezavo, prijavo in različico CLI ali uporabi prenos navodil.'))
   })
  });
  const shots=parseStory(result);
  return {shots:shots.map(({screens,frames,overrideFold,...s})=>({...s,seconds:frames/30}))}
 }finally{
  running=false;
  fs.rmSync(dir,{recursive:true,force:true})
 }
}
