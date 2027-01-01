// Simulate provider stdout locally. Never send a brief or spend API quota in tests.
import cp from 'node:child_process';
import fs from 'node:fs';
import {mock} from 'node:test';
import {syncBuiltinESMExports} from 'node:module';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import assert from 'node:assert/strict';
import {parseStory,attachStory} from '../public/story.mjs';
import {project,validate,binding} from '../public/model.mjs';
process.env.AMS_CODEX=process.execPath;
process.env.AMS_AGY=process.execPath;
const demo=fs.readFileSync(new URL('../../Izvozi/Studio-3/Primer-AI-kadrov.json',import.meta.url),'utf8');
let planText=demo;
mock.method(cp,'spawn',(file,args,opts)=>{
 assert.equal(file,process.execPath);assert.equal(opts.shell,false);
 assert.deepEqual(fs.readdirSync(opts.cwd),[]);
 const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough()});
 const codex=args[0]==='exec';
 if(codex)assert.ok(args.includes('read-only')&&args.includes('--no-subagents'));
 else assert.ok(args.includes('--sandbox')&&args.includes('plan'));
 child.stdin.once('finish',()=>{
  const text=codex?String(child.stdin.read()):args.at(-1);
  assert.match(text,/Odpiranje/);
  assert.ok(!text.includes('MEDIJ-TEST'));
  child.stdout.write(planText);
  child.emit('close',0)
 });
 return child
});
syncBuiltinESMExports();
const {plan}=await import('../director.mjs');
const request={brief:'Odpiranje, ure in telefoni',device:'laptop',format:'16:9',extra:'MEDIJ-TEST'};
const p=project('showreel');
p.shots[0].screens.laptop=binding('asset');
for(const provider of ['codex','agy']){
 const data=await plan({...request,provider});
 const shots=parseStory(JSON.stringify(data));
 const result=attachStory(p,shots,0,'new',{asset:{kind:'image'}});
 assert.equal(result.shots.length,5);assert.equal(result.shots[0].screens.laptop.id,'asset');
 assert.equal(result.shots[4].parts.phone.viewKeys[1][1],3)
}
planText='{"shots":[{"type":"phone","motion":"custom","seconds":3}]}';
await assert.rejects(plan({...request,provider:'codex'}));
await assert.rejects(plan({...request,provider:'other'}));
for(const [file,k] of [['Tri-ure','watches'],['Vse-naprave','showreel']]){
 const data=validate(project(k),{});
 fs.writeFileSync(new URL('../../Izvozi/Studio-3/'+file+'.json',import.meta.url),JSON.stringify(data,null,2))
}
console.log('PASS provider invocation, protected media, 5-shot example, binding inheritance and rejection');

