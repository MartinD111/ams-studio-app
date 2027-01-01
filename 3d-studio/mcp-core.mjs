import path from 'node:path';
import {
 devices,slots,motions,templates,fonts,bgStyles,lightings,layouts,calloutStyles,
 alternatives,project,shot,binding,validate,length
} from './public/model.mjs';

export function normalizeScreens(rawScreens){
 const out={};
 if(!rawScreens||typeof rawScreens!=='object')return out;
 for(const [k,v] of Object.entries(rawScreens)){
  if(typeof v==='string')out[k]=binding(v);
  else if(v&&typeof v==='object')out[k]={...binding(v.id||''),...v};
 }
 return out;
}
export function normalizeShot(input){
 const base=shot(input.type||'phone',input.title??'',input.seconds??(input.frames?input.frames/30:4));
 const out={...base};
 for(const k of ['motion','angle','pitch','roll','zoom','panX','panY','open','ease','begin','finish','keys','overrideFold','viewKeys','parts','subtitle','layout','callouts','tap']){
  if(input[k]!==undefined)out[k]=input[k];
 }
 if(input.frames!==undefined)out.frames=Math.round(Number(input.frames));
 else if(input.seconds!==undefined)out.frames=Math.round(Number(input.seconds)*30);
 if(out.motion&&!alternatives(out.type).includes(out.motion)){
  out.motion=alternatives(out.type).includes('reel')?'reel':'turn';
 }
 out.screens=normalizeScreens(input.screens);
 return out;
}
export function buildProject(args,media,existing){
 if(args.p)return validate(args.p,media);
 const base=existing?structuredClone(existing):project('blank');
 for(const k of ['name','brand','bg','bgStyle','accent','metal','strap','font','lighting','format','alpha','audio','volume','logo','presentation','motionBlur','sfx','glass','light','factory']){
  if(args[k]!==undefined)base[k]=args[k];
 }
 if(Array.isArray(args.shots)){
  base.shots=args.shots.map(normalizeShot);
 }
 return validate(base,media);
}

export const tools=[
 {
  name:'ams_get_state',
  description:'Return AMS Studio catalog (devices with native screen slot dimensions, motions, fonts, bgStyles, lightings, layouts, templates), media library, active export job, output directory, and current project.',
  inputSchema:{type:'object',properties:{},additionalProperties:false}
 },
 {
  name:'ams_record_webapp',
  description:'Launch headless Chromium via Playwright at the exact aspect ratio of an AMS Studio device screen, optionally run smooth cursor/click/scroll/type actions, record a video, and import it into the AMS media library.',
  inputSchema:{
   type:'object',
   required:['url'],
   properties:{
    url:{type:'string',description:'HTTP or HTTPS URL of the web app to record.'},
    device:{type:'string',description:'AMS device id (e.g. phone, iphoneFold, laptop, monitor, web). Defaults to phone.'},
    slot:{type:'string',description:'Optional specific screen slot id (e.g. iphoneFoldCover, iphoneFold).'},
    duration:{type:'number',description:'Seconds to record when actions is omitted (1-30). Default 4.'},
    autoScroll:{type:'boolean',description:'Perform a gentle demo scroll when actions is omitted.'},
    colorScheme:{type:'string',enum:['dark','light'],description:'Browser prefers-color-scheme.'},
    cursor:{type:'boolean',description:'Show marketing cursor dot and click ripple. Default true.'},
    name:{type:'string',description:'Friendly label for the imported clip.'},
    actions:{
     type:'array',
     description:'Optional sequential interactions: wait, click, hover, scroll, type, goto.',
     items:{
      type:'object',
      properties:{
       type:{type:'string',enum:['wait','click','hover','scroll','type','goto']},
       selector:{type:'string'},
       x:{type:'number'},
       y:{type:'number'},
       ms:{type:'number'},
       delay:{type:'number'},
       steps:{type:'number'},
       text:{type:'string'},
       url:{type:'string'}
      }
     }
    }
   }
  }
 },
 {
  name:'ams_import_media',
  description:'Import a local video, image, or audio file into the AMS Studio media library (auto tone-maps HDR to SDR).',
  inputSchema:{
   type:'object',
   required:['path'],
   properties:{
    path:{type:'string',description:'Absolute local file path.'},
    name:{type:'string',description:'Optional display name override.'}
   }
  }
 },
 {
  name:'ams_delete_media',
  description:'Delete a media item by ID from the AMS Studio media library.',
  inputSchema:{
   type:'object',
   required:['id'],
   properties:{
    id:{type:'string',description:'Media UUID from ams_get_state.'}
   }
  }
 },
 {
  name:'ams_set_project',
  description:'Create or replace the active AMS Studio project and push live updates to any open editor tab via SSE. Supports either full project `p` or simplified storyboard fields.',
  inputSchema:{
   type:'object',
   properties:{
    p:{type:'object',description:'Optional complete AMS Studio project object.'},
    name:{type:'string'},
    brand:{type:'string'},
    bg:{type:'string',description:'Hex background color, e.g. #152c32.'},
    bgStyle:{type:'string',enum:Object.keys(bgStyles)},
    accent:{type:'string',description:'Hex accent color, e.g. #c9ff70.'},
    metal:{type:'string'},
    strap:{type:'string'},
    font:{type:'string',enum:Object.keys(fonts)},
    lighting:{type:'string',enum:Object.keys(lightings)},
    format:{type:'string',enum:['16:9','9:16']},
    alpha:{type:'string',enum:['off','clean','titles']},
    audio:{type:'string'},
    volume:{type:'number'},
    logo:{type:'string'},
    presentation:{type:'boolean'},
    motionBlur:{type:'boolean'},
    sfx:{type:'boolean'},
    factory:{type:'boolean'},
    glass:{type:'number'},
    light:{type:'number'},
    shots:{
     type:'array',
     description:'Array of shots. Each accepts type, title (use *word* for accent highlight), subtitle, layout, motion, seconds (or frames), screens ({slot: mediaId | binding}), callouts (up to 3 floating 3D cards: {badge,title,label,x,y,z,scale,enter,exit,style}), tap ({x,y,at,slot,color}), angle, pitch, roll, zoom, panX, panY, open, viewKeys, keys, parts.',
     items:{type:'object'}
    }
   }
  }
 },
 {
  name:'ams_patch_shot',
  description:'Partially update one shot in the active project (e.g. adjust camera angle, title, subtitle, layout, or bind a screen mediaId) and sync live to the editor.',
  inputSchema:{
   type:'object',
   required:['index','patch'],
   properties:{
    index:{type:'integer',description:'0-based shot index.'},
    patch:{type:'object',description:'Fields to merge into the target shot.'}
   }
  }
 },
 {
  name:'ams_render_preview',
  description:'Render a single preview frame PNG (webgl, eevee, or cycles) and return its absolute file path so you can visually inspect it with read_file.',
  inputSchema:{
   type:'object',
   properties:{
    p:{type:'object',description:'Optional project override. Defaults to active project.'},
    shot:{type:'integer',description:'0-based shot index. Default 0.'},
    frame:{type:'integer',description:'0-based frame within the shot. Default middle frame.'},
    engine:{type:'string',enum:['webgl','eevee','cycles'],description:'Preview renderer. Default webgl (fastest).'},
    width:{type:'integer',description:'Max image width/height for webgl preview (320-1920). Default 960.'}
   }
  }
 },
 {
  name:'ams_export_video',
  description:'Export the active project (or override `p`) to MP4 or transparent ProRes 4444 MOV. Supports fast WebGL, Blender EEVEE, or Blender Cycles.',
  inputSchema:{
   type:'object',
   properties:{
    p:{type:'object',description:'Optional project override. Defaults to active project.'},
    mode:{type:'string',enum:['fast','image','model','shot','project','clips'],description:'Export mode. Default fast.'},
    engine:{type:'string',enum:['cycles','eevee'],description:'Blender engine when mode != fast. Default eevee.'},
    quality:{type:'string',enum:['proof','studio','normal','high'],description:'Quality preset for Blender modes. Default studio.'},
    both:{type:'boolean',description:'Export both 16:9 and 9:16 formats.'},
    shot:{type:'integer',description:'Target shot index for shot/image/model mode.'},
    frame:{type:'integer',description:'Target frame index for image mode.'},
    wait:{type:'boolean',description:'Wait until export finishes and return final file paths. Default true.'}
   }
  }
 },
 {
  name:'ams_export_package',
  description:'Export the active project together with all referenced media into a portable self-contained .ams.zip archive.',
  inputSchema:{
   type:'object',
   properties:{
    p:{type:'object',description:'Optional project override. Defaults to active project.'}
   }
  }
 },
 {
  name:'ams_get_portfolio',
  description:'List all 19 AMS Solutions & Tremble portfolio projects (slugs, URLs, categories, brand themes, screenshots) synced from unfab/ams-studio.',
  inputSchema:{type:'object',properties:{},additionalProperties:false}
 },
 {
  name:'ams_build_portfolio_promo',
  description:'Build a complete 3-shot 3D marketing storyboard for any AMS Solutions or Tremble portfolio project (e.g. tremble, portsped, lenova, ferokor) from its screenshot or by live-recording its URL, and sync it live to the editor.',
  inputSchema:{
   type:'object',
   required:['slug'],
   properties:{
    slug:{type:'string',description:'Portfolio project slug (e.g. tremble, portsped, lenova, ferokor, delfin).'},
    mode:{type:'string',enum:['screenshot','live'],description:'Use bundled screenshot (instant) or live Playwright URL recording. Default screenshot.'},
    format:{type:'string',enum:['16:9','9:16'],description:'Target aspect ratio. Default 16:9.'},
    device:{type:'string',description:'Optional primary device override (e.g. phone, laptop, iphoneFold).'},
    duration:{type:'number',description:'Seconds to record when mode is live. Default 4.'}
   }
  }
 },
 {
  name:'ams_timeline_status',
  description:'Check whether the native AMS Studio NLE desktop window (JSON-RPC automation server) is running and return its API version and recent projects.',
  inputSchema:{type:'object',properties:{},additionalProperties:false}
 },
 {
  name:'ams_send_3d_to_timeline',
  description:'Render the current 3D Studio project (or shot) to MP4/ProRes 4444 MOV (or use an existing filePath) and send it directly onto an AMS Studio NLE timeline via the live JSON-RPC bridge.',
  inputSchema:{
   type:'object',
   properties:{
    filePath:{type:'string',description:'Optional already-exported MP4/MOV/PNG absolute path to skip rendering.'},
    mode:{type:'string',enum:['fast','shot','project','image'],description:'Export mode when filePath is omitted. Default fast.'},
    engine:{type:'string',enum:['eevee','cycles'],description:'Blender engine for non-fast modes. Default eevee.'},
    quality:{type:'string',enum:['proof','studio','normal','high'],description:'Quality preset for Blender modes. Default studio.'},
    shot:{type:'integer',description:'0-based shot index for shot/image mode.'},
    projectPath:{type:'string',description:'Optional NLE project folder path. Uses most recent or creates a new project when omitted.'},
    startSeconds:{type:'number',description:'Timeline position in seconds. Default 0.'}
   }
  }
 },
 {
  name:'ams_record_to_timeline',
  description:'Record a live web app via Playwright at exact device aspect ratio, import it into the 3D Studio media library, AND place it directly onto an AMS Studio NLE timeline.',
  inputSchema:{
   type:'object',
   required:['url'],
   properties:{
    url:{type:'string',description:'HTTP or HTTPS URL of the web app to record.'},
    device:{type:'string',description:'AMS device id (e.g. phone, laptop, iphoneFold, web). Default phone.'},
    duration:{type:'number',description:'Seconds to record (1-30). Default 4.'},
    autoScroll:{type:'boolean'},
    colorScheme:{type:'string',enum:['dark','light']},
    name:{type:'string'},
    projectPath:{type:'string',description:'Optional NLE project folder path.'},
    startSeconds:{type:'number',description:'Timeline position in seconds. Default 0.'}
   }
  }
 }
];

export async function handleTool(name,args={},callApi,origin){
 if(name==='ams_get_state'){
  const [info,proj]=await Promise.all([callApi('/api/media'),callApi('/api/project')]);
  const deviceCatalog=Object.fromEntries(Object.entries(devices).map(([id,[label,slotIds]])=>[
   id,{
    name:label,
    slots:slotIds.map(s=>({id:s,name:slots[s][0],width:slots[s][1],height:slots[s][2]})),
    motions:alternatives(id)
   }
  ]));
  return {
   origin,
   output:info.output,
   data:info.data,
   blender:info.blender,
   activeJob:info.active||null,
   media:info.media,
   project:proj.project,
   catalog:{devices:deviceCatalog,motions,fonts,bgStyles,lightings,layouts,calloutStyles,templates:Object.keys(templates)}
  };
 }
 if(name==='ams_record_webapp')return await callApi('/api/record','POST',args);
 if(name==='ams_import_media')return await callApi('/api/import-path','POST',{path:args.path,name:args.name});
 if(name==='ams_delete_media')return await callApi('/api/media/'+encodeURIComponent(args.id),'DELETE');
 if(name==='ams_set_project'){
  const [info,proj]=await Promise.all([callApi('/api/media'),callApi('/api/project')]);
  const built=buildProject(args,info.media,proj.project);
  await callApi('/api/project','POST',{p:built,source:'antigravity'});
  return {ok:true,shots:built.shots.length,durationSeconds:+(length(built)/30).toFixed(2),format:built.format,name:built.name,project:built};
 }
 if(name==='ams_patch_shot'){
  const [info,proj]=await Promise.all([callApi('/api/media'),callApi('/api/project')]);
  const current=proj.project?structuredClone(proj.project):project('blank');
  const idx=args.index;
  if(!Number.isInteger(idx)||!current.shots[idx])throw Error('Neveljaven indeks kadra: '+idx);
  const patch=args.patch||{};
  const next={...current.shots[idx]};
  for(const [k,v] of Object.entries(patch)){
   if(k==='screens')next.screens={...next.screens,...normalizeScreens(v)};
   else if(k==='seconds')next.frames=Math.round(Number(v)*30);
   else next[k]=v;
  }
  current.shots[idx]=next;
  validate(current,info.media);
  await callApi('/api/project','POST',{p:current,source:'antigravity'});
  return {ok:true,index:idx,shot:current.shots[idx]};
 }
 if(name==='ams_render_preview'){
  const proj=args.p?{project:args.p}:await callApi('/api/project');
  if(!proj.project)throw Error('Ni aktivnega projekta. Najprej pokliči ams_set_project.');
  const p=proj.project;
  const sIdx=args.shot??0;
  if(!Number.isInteger(sIdx)||!p.shots[sIdx])throw Error('Neveljaven indeks kadra: '+sIdx);
  const fIdx=args.frame??Math.floor(p.shots[sIdx].frames/2);
  const res=await callApi('/api/preview','POST',{
   p,shot:sIdx,frame:fIdx,engine:args.engine||'webgl',width:args.width||960
  });
  return {...res,hint:'Use read_file on `path` to visually inspect framing, reflections, and text readability before exporting.'};
 }
 if(name==='ams_export_video'){
  const [info,proj]=await Promise.all([callApi('/api/media'),args.p?Promise.resolve({project:args.p}):callApi('/api/project')]);
  if(!proj.project)throw Error('Ni aktivnega projekta. Najprej pokliči ams_set_project.');
  const p=proj.project;
  const mode=args.mode||'fast';
  const settings=mode==='fast'?null:{
   mode,
   engine:args.engine||'eevee',
   quality:args.quality||'studio',
   shot:args.shot??0,
   frame:args.frame??0
  };
  let job=await callApi('/api/export','POST',{p,both:!!args.both,settings});
  if(args.wait===false)return {job,outputDir:info.output};
  while(job.status==='running'){
   await new Promise(ok=>setTimeout(ok,900));
   job=await callApi('/api/job?id='+encodeURIComponent(job.id));
  }
  return {
   ...job,
   outputDir:info.output,
   absoluteFiles:(job.files||[]).map(f=>path.join(info.output,f))
  };
 }
 if(name==='ams_export_package'){
  const proj=args.p?{project:args.p}:await callApi('/api/project');
  if(!proj.project)throw Error('Ni aktivnega projekta. Najprej pokliči ams_set_project.');
  return await callApi('/api/package/export','POST',{p:proj.project});
 }
 if(name==='ams_get_portfolio')return await callApi('/api/portfolio');
 if(name==='ams_build_portfolio_promo')return await callApi('/api/portfolio/build','POST',args);
 if(name==='ams_timeline_status')return await callApi('/api/timeline/status');
 if(name==='ams_send_3d_to_timeline')return await callApi('/api/timeline/send','POST',args);
 if(name==='ams_record_to_timeline')return await callApi('/api/timeline/record-to-timeline','POST',args);
 throw Error('Neznano orodje: '+name);
}

export async function dispatchRpc(msg,callApi,origin){
 if(!msg||typeof msg!=='object')return null;
 const {id,method,params}=msg;
 if(id===undefined||id===null)return null;
 try{
  if(method==='initialize'){
   return {
    jsonrpc:'2.0',id,
    result:{
     protocolVersion:params?.protocolVersion||'2024-11-05',
     capabilities:{tools:{}},
     serverInfo:{name:'ams-studio',version:'1.1.0'}
    }
   };
  }
  if(method==='ping')return {jsonrpc:'2.0',id,result:{}};
  if(method==='tools/list')return {jsonrpc:'2.0',id,result:{tools}};
  if(method==='tools/call'){
   try{
    const result=await handleTool(params?.name,params?.arguments||{},callApi,origin);
    return {jsonrpc:'2.0',id,result:{content:[{type:'text',text:JSON.stringify(result,null,2)}]}};
   }catch(err){
    return {jsonrpc:'2.0',id,result:{content:[{type:'text',text:String(err?.message||err)}],isError:true}};
   }
  }
  return {jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found: '+method}};
 }catch(err){
  return {jsonrpc:'2.0',id,error:{code:-32603,message:String(err?.message||err)}};
 }
}
