const {spawn}=require('node:child_process');
const url='http://127.0.0.1:'+(process.env.AMS_PORT||4276)+'/';
async function up(){try{return !!(await (await fetch(url+'api/media')).json()).media}catch{return false}}
function openBrowser(target){
 if(process.platform==='win32')spawn('explorer.exe',[target],{windowsHide:true,stdio:'ignore'}).unref();
 else if(process.platform==='darwin')spawn('open',[target],{stdio:'ignore'}).unref();
 else spawn('xdg-open',[target],{stdio:'ignore'}).unref();
}
(async()=>{
 if(!await up()){
  const srv=spawn(process.execPath,['server.mjs'],{cwd:__dirname,stdio:'inherit'});
  for(let i=0;i<80&& !await up();i++)await new Promise(ok=>setTimeout(ok,250));
  if(!await up()){srv.kill();throw Error('Strežnika ni mogoče zagnati.')}
 }
 openBrowser(url)
})()

