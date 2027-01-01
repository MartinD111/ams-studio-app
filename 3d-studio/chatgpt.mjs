import {tools as mcpTools} from './mcp-core.mjs';

function cleanSchema(schema){
 if(!schema||typeof schema!=='object')return {type:'object'};
 const out={};
 for(const [k,v] of Object.entries(schema)){
  if(k==='additionalProperties')continue;
  if(k==='properties'&&v&&typeof v==='object'){
   out.properties=Object.fromEntries(Object.entries(v).map(([pk,pv])=>[pk,cleanSchema(pv)]));
  }else if(k==='items'&&v&&typeof v==='object'){
   out.items=cleanSchema(v);
  }else{
   out[k]=v;
  }
 }
 return out;
}

export function buildOpenApiSpec(serverBaseUrl){
 const paths={};
 for(const t of mcpTools){
  const hasProps=t.inputSchema?.properties&&Object.keys(t.inputSchema.properties).length>0;
  if(!hasProps){
   paths['/gpt/'+t.name]={
    get:{
     operationId:t.name,
     summary:t.description.slice(0,180),
     description:t.description,
     responses:{'200':{description:'JSON result from AMS Studio'}}
    }
   };
  }else{
   paths['/gpt/'+t.name]={
    post:{
     operationId:t.name,
     summary:t.description.slice(0,180),
     description:t.description,
     requestBody:{
      required:true,
      content:{
       'application/json':{
        schema:cleanSchema(t.inputSchema)
       }
      }
     },
     responses:{'200':{description:'JSON result from AMS Studio'}}
    }
   };
  }
 }
 return {
  openapi:'3.1.0',
  info:{
   title:'AMS Studio 3D Marketing API',
   version:'1.1.0',
   description:'Control AMS Studio locally: record web apps at exact device ratios, build 3D device storyboards with callouts and tap ripples, preview frames, and export MP4 / ProRes 4444 videos.'
  },
  servers:[{url:serverBaseUrl}],
  paths
 };
}

export function chatgptInstructions(){
 return `You are connected to AMS Studio (local 3D device video & marketing generator).
Available workflow:
1. Call ams_get_state (or ams_get_portfolio for Tremble/AMS Solutions projects) to inspect available 3D devices, native screen dimensions, motions, fonts, and existing media.
2. To capture a live website or web app at exact device aspect ratio, call ams_record_webapp (device: phone, laptop, iphoneFold, web, watchS, etc.).
3. To build a branded 3D ad in one step for portfolio items, call ams_build_portfolio_promo; or build any custom storyboard with ams_set_project (supports *accent* title highlights, subtitle, layout left/right/center, bgStyle mesh/light/radial, lighting keynote/studio/daylight/neon/titanium, up to 3 floating 3D callouts, tap ripple, and sfx).
4. Always verify framing and readability using ams_render_preview (engine: webgl or eevee) and refine via ams_patch_shot before calling ams_export_video (mode: fast, eevee, or cycles).
5. To place rendered 3D shots or live web recordings directly onto the native AMS Studio multi-track NLE timeline, check ams_timeline_status and call ams_send_3d_to_timeline or ams_record_to_timeline.`;
}
