import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root=path.resolve(import.meta.dirname,'../..');
const dir=path.join(root,'Blender','Duo-FullHD');
const sequence=path.join(dir,'frames','AMS-%04d.png');
const dest=path.join(root,'Izvozi','iPhone-Duo-Cycles-FullHD.mp4');
const tmp=path.join(dir,'Duo.partial.mp4');
const seen=new Set();
for(let i=1;i<=96;i++){
 const frame=fs.readFileSync(sequence.replace('%04d',String(i).padStart(4,'0')));
 assert.equal(frame.readUInt32BE(16),1920);assert.equal(frame.readUInt32BE(20),1080);
 assert.equal(frame.toString('ascii',frame.length-8,frame.length-4),'IEND');
 seen.add(createHash('sha256').update(frame).digest('hex'))
}
assert.equal(seen.size,96);
const run=(bin,args)=>execFileSync(bin,args,{encoding:'utf8',windowsHide:true});
run('ffmpeg',['-v','error','-xerror','-y','-framerate','30','-start_number','1','-i',sequence,'-frames:v','96','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-threads','8','-preset','slow','-crf','13','-movflags','+faststart',tmp]);
const [video]=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_read_frames,duration,color_space','-of','json',tmp])).streams;
assert.equal(video.codec_name,'h264');assert.equal(video.width,1920);assert.equal(video.height,1080);
assert.equal(video.r_frame_rate,'30/1');assert.equal(+video.nb_read_frames,96);assert.equal(+video.duration,3.2);
assert.equal(video.pix_fmt,'yuv420p');assert.equal(video.color_space,'bt709');
run('ffmpeg',['-v','error','-xerror','-y','-i',tmp,'-vf',"select='eq(n,0)+eq(n,14)+eq(n,23)+eq(n,31)+eq(n,39)+eq(n,45)+eq(n,51)+eq(n,57)+eq(n,63)+eq(n,70)+eq(n,81)+eq(n,95)',scale=448:252,tile=4x3:padding=3:color=0x141e2e",'-frames:v','1','-q:v','1',path.join(dir,'Pregled.jpg')]);
fs.renameSync(tmp,dest);console.log(dest,video);

