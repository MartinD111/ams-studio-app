import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';

const isWin=process.platform==='win32';
const isMac=process.platform==='darwin';

function isReadOnlyInstallDir(dir){
 const norm=path.resolve(dir).replace(/\\/g,'/').toLowerCase();
 return norm.includes('/applications/')||norm.includes('/program files')||norm.startsWith('/usr/')||norm.startsWith('/opt/');
}

export function getDataDir(){
 if(process.env.AMS_DATA)return process.env.AMS_DATA;
 const home=os.homedir();
 if(isMac)return path.join(home,'Library','Application Support','AMS-Studio','Media');
 if(isWin)return path.join(process.env.LOCALAPPDATA||path.join(home,'AppData','Local'),'AMS-Studio','Media');
 const xdg=process.env.XDG_DATA_HOME&&path.isAbsolute(process.env.XDG_DATA_HOME)?process.env.XDG_DATA_HOME:path.join(home,'.local','share');
 return path.join(xdg,'ams-studio','media');
}

export function getOutputDir(studioDir){
 if(process.env.AMS_OUTPUT)return process.env.AMS_OUTPUT;
 if(isReadOnlyInstallDir(studioDir)){
  const home=os.homedir();
  return isMac?path.join(home,'Movies','AMS-Studio'):path.join(home,'Videos','AMS-Studio');
 }
 return path.join(studioDir,'..','Izvozi');
}

function findInPath(cmdName){
 try{
  const cmd=isWin?'where.exe':'which';
  const out=execFileSync(cmd,[cmdName],{windowsHide:true,encoding:'utf8',timeout:4000,stdio:['ignore','pipe','ignore']}).trim();
  const first=out.split(/\r?\n/)[0]?.trim();
  return first&&fs.existsSync(first)?first:null;
 }catch{return null}
}

export function findBlender(){
 if(process.env.AMS_BLENDER)return process.env.AMS_BLENDER;
 const home=os.homedir();
 if(isMac){
  const candidates=[
   '/Applications/Blender.app/Contents/MacOS/Blender',
   path.join(home,'Applications','Blender.app','Contents','MacOS','Blender'),
   '/opt/homebrew/bin/blender',
   '/usr/local/bin/blender'
  ];
  return candidates.find(p=>fs.existsSync(p))||findInPath('blender')||candidates[0];
 }
 if(isWin){
  const base='C:/Program Files/Blender Foundation';
  if(fs.existsSync(base)){
   const dirs=fs.readdirSync(base,{withFileTypes:true})
    .filter(d=>d.isDirectory()&&/^Blender\b/i.test(d.name))
    .map(d=>d.name)
    .sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
   for(const d of dirs){
    const exe=path.join(base,d,'blender.exe');
    if(fs.existsSync(exe))return exe;
   }
  }
  return findInPath('blender')||'C:/Program Files/Blender Foundation/Blender 5.1/blender.exe';
 }
 return findInPath('blender')||'blender';
}

export function defaultCyclesDevice(){
 if(process.env.AMS_CYCLES_DEVICE)return process.env.AMS_CYCLES_DEVICE;
 if(isMac)return 'METAL';
 if(isWin)return 'ONEAPI';
 return 'CPU';
}

export async function launchBrowser(chromium,opts={}){
 const baseOpts={
  headless:true,
  args:['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling'],
  ...opts
 };
 const attempts=[
  ()=>chromium.launch({...baseOpts,channel:'chrome'}),
  ()=>chromium.launch({...baseOpts,channel:'msedge'})
 ];
 if(isMac){
  const home=os.homedir();
  const macBrowsers=[
   '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
   path.join(home,'Applications','Google Chrome.app','Contents','MacOS','Google Chrome'),
   '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
   '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ];
  for(const executablePath of macBrowsers){
   if(fs.existsSync(executablePath))attempts.push(()=>chromium.launch({...baseOpts,executablePath}));
  }
 }
 attempts.push(()=>chromium.launch(baseOpts));
 let lastErr;
 for(const fn of attempts){
  try{return await fn()}catch(err){lastErr=err}
 }
 throw lastErr||Error('Brskalnik Chrome, Edge ali Chromium ni na voljo.');
}

export function openUrl(url){
 if(isWin)spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'}).unref();
 else if(isMac)spawn('open',[url],{stdio:'ignore'}).unref();
 else spawn('xdg-open',[url],{stdio:'ignore'}).unref();
}

export function getAutomationPaths(){
 const home=os.homedir();
 const ids=['app.concat.editor','si.ams.studio','AMS Studio','Concat'];
 if(isMac){
  return ids.map(id=>path.join(home,'Library','Application Support',id,'automation.json'));
 }
 if(isWin){
  const appData=process.env.APPDATA||path.join(home,'AppData','Roaming');
  return ids.map(id=>path.join(appData,id,'automation.json'));
 }
 const xdg=process.env.XDG_CONFIG_HOME&&path.isAbsolute(process.env.XDG_CONFIG_HOME)?process.env.XDG_CONFIG_HOME:path.join(home,'.config');
 return ids.map(id=>path.join(xdg,id,'automation.json'));
}

export function getProjectsBaseDir(){
 const home=os.homedir();
 if(isMac)return path.join(home,'Movies','AMS-Studio-Projects');
 if(isWin)return path.join(home,'Videos','AMS-Studio-Projects');
 return path.join(home,'Videos','AMS-Studio-Projects');
}

export function findNativeBinary(studioDir){
 if(process.env.AMS_NATIVE_BIN&&fs.existsSync(process.env.AMS_NATIVE_BIN))return process.env.AMS_NATIVE_BIN;
 const repoRoot=path.resolve(studioDir,'..');
 const candidates=isWin?[
  path.join(repoRoot,'dist-win','ams-studio.exe'),
  path.join(repoRoot,'dist-win','concat.exe'),
  path.join(repoRoot,'ams-studio.exe'),
  path.join(repoRoot,'concat.exe'),
  'C:/ams-build-target/app/concat.exe',
  'C:/ams-build-target/release/concat.exe',
  'C:/ams-build-target/quick/concat.exe',
  'C:/ams-build-target/debug/concat.exe',
  path.join(process.env.LOCALAPPDATA||'','Programs','AMS Studio','ams-studio.exe'),
  path.join(process.env.LOCALAPPDATA||'','Programs','Concat','concat.exe'),
  'C:/Program Files/AMS Studio/ams-studio.exe',
  'C:/Program Files/Concat/concat.exe'
 ]:isMac?[
  path.join(repoRoot,'dist-mac','AMS Studio.app','Contents','MacOS','concat'),
  '/Applications/AMS Studio.app/Contents/MacOS/concat',
  '/Applications/Concat.app/Contents/MacOS/concat',
  path.join(repoRoot,'src','target','app','concat'),
  path.join(repoRoot,'src','target','release','concat'),
  path.join(repoRoot,'src','target','quick','concat')
 ]:[
  path.join(repoRoot,'src','target','app','concat'),
  path.join(repoRoot,'src','target','release','concat'),
  path.join(repoRoot,'src','target','quick','concat'),
  '/usr/bin/ams-studio',
  '/usr/bin/concat'
 ];
 return candidates.find(p=>p&&fs.existsSync(p))||null;
}

export function getCliSearchDirs(id){
 const home=os.homedir();
 const dirs=[...(process.env.PATH||'').split(path.delimiter),path.join(home,'.local','bin')];
 if(isMac){
  dirs.push('/opt/homebrew/bin','/usr/local/bin',path.join(home,'.npm-global','bin'),path.join(home,'.nvm','current','bin'));
 }
 if(isWin){
  if(id==='agy'&&process.env.LOCALAPPDATA)dirs.push(path.join(process.env.LOCALAPPDATA,'agy','bin'));
  if(process.env.APPDATA)dirs.push(path.join(process.env.APPDATA,'npm'),path.join(process.env.APPDATA,'npm','node_modules','@anthropic-ai','claude-code','bin'));
 }
 return dirs.filter(d=>d&&path.isAbsolute(d));
}

export function getClaudeDesktopConfigPath(){
 const home=os.homedir();
 if(isMac)return path.join(home,'Library','Application Support','Claude','claude_desktop_config.json');
 if(isWin&&process.env.APPDATA)return path.join(process.env.APPDATA,'Claude','claude_desktop_config.json');
 return path.join(home,'.config','Claude','claude_desktop_config.json');
}
