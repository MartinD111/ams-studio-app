import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {devices} from '../public/model.mjs';
const root=path.resolve(import.meta.dirname,'../..');
const dst=path.join(root,'studio','public','covers');
const output=path.join(root,'Izvozi','Studio-3');
for(const folder of [dst,output])fs.mkdirSync(folder,{recursive:true});
const names={watchG:'Galaxy-Watch-Ultra2',watchS:'Apple-Watch-Ultra3',watchR:'Pixel-Watch-4'};
for(const k in devices){
 if(process.argv[2]&&process.argv[2]!==k)continue;
 const file=k==='iphoneFold'?path.join(root,'Blender','Duo-FullHD','frames','AMS-0085.png'):names[k]?path.join(root,'Blender','Studio3-check','Output',k+'.png'):path.join(root,'Blender','Showreel','Review',k+'.jpg');
 if(names[k])fs.copyFileSync(file,path.join(output,names[k]+'.png'));
 const crop=k==='iphoneFold'?'1320:1080:300:0':k==='watchG'?'1068:920:820:76':names[k]?'1152:1032:767:8':'1200:1032:688:8';
 execFileSync('ffmpeg',['-v','error','-y','-threads','2','-i',file,'-vf','crop='+crop+(k==='iphoneFold'?',scale=480:-2:flags=lanczos,pad=480:414:0:(oh-ih)/2:color=0x172b43':',scale=480:414:force_original_aspect_ratio=increase:flags=lanczos,crop=480:414'),'-frames:v','1','-q:v','2',path.join(dst,k+'.jpg')],{windowsHide:true})
}

