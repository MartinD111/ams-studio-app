// Project data is shared by the editor and the independent export process.
// Native pixel dimensions guide import. The live texture is scaled separately.
export const slots={
 watchG:['Galaxy Watch Ultra2',498,498],
 phone:['iPhone 17 Pro',1206,2622], watchR:['Pixel Watch 4',480,480],watchS:['Watch Ultra 3',422,514],
 foldCover:['Fold8 · zunanji',1248,1972],fold:['Fold8 · notranji',2448,1848],
 ultraCover:['Ultra · zunanji',1080,2520],ultra:['Ultra · notranji',2256,2504],
 iphoneFoldCover:['Duo · zunanji',1398,2034],iphoneFold:['Duo · notranji',2670,1878],
 flipCover:['Flip8 · zunanji',948,1048],flip:['Flip8 · notranji',1080,2520],
 triCover:['TriFold · zunanji',1080,2520],tri:['TriFold · notranji',2160,1584],
 tablet:['iPad Pro',1668,2420],wide:['iPad Pro ležeče',2420,1668],
 laptop:['MacBook Pro',3024,1964],galaxybook:['Galaxy Book 6 Pro',2880,1800],googlebook:['Googlebook 15',2880,1800],monitor:['Studio Display',5120,2880],tv:['The Frame',3840,2160],web:['Brskalnik',1440,900]
};
export const devices={
 phone:['iPhone 17 Pro',['phone']],iphoneFold:['iPhone Duo · iPhone Fold',['iphoneFoldCover','iphoneFold']],
 flip:['Galaxy Z Flip8',['flipCover','flip']],fold:['Galaxy Z Fold8',['foldCover','fold']],ultra:['Galaxy Z Fold8 Ultra',['ultraCover','ultra']],tri:['Galaxy Z TriFold',['triCover','tri']],
 laptop:['MacBook Pro 14″',['laptop']],galaxybook:['Samsung Galaxy Book 6 Pro',['galaxybook']],googlebook:['Lenovo Googlebook 15',['googlebook']],
 watchR:['Pixel Watch 4 · 45 mm',['watchR']],watchS:['Apple Watch Ultra 3',['watchS']],watchG:['Samsung Galaxy Watch Ultra2',['watchG']],
 tablet:['iPad Pro 11″',['tablet']],wide:['iPad Pro 11″ ležeče',['wide']],
 monitor:['Studio Display 27″',['monitor']],tv:['The Frame 55″',['tv']],web:['Brskalnik',['web']],
 pair:['iPhone in Pixel Watch',['phone','watchR']],duo:['iPhone in Watch Ultra',['phone','watchS']],
 family:['MacBook, iPhone in ura',['laptop','phone','watchS']]
};
// Millisecond-independent camera paths from the product reel, start/end yaw and pitch, initial roll.
export const reelPaths={
 laptop:[34,10,26,19,0],galaxybook:[-34,-10,24,17,0],googlebook:[-37,-11,25,18,0],iphoneFold:[-6,-4,4,2,0],flip:[25,-13,-5,2,-3],
 fold:[-9,9,7,3,2],ultra:[7,-9,8,2,-4],tri:[-13,7,5,4,0],
 watchS:[-67,16,16,-7,-13],watchR:[58,-33,-9,12,10],watchG:[-64,18,14,-8,-10],
 phone:[165,350,6,-3,-5],tablet:[-26,13,9,1,-7],wide:[31,-7,7,-2,4],
 monitor:[37,-9,9,2,0],tv:[-29,7,7,0,0],web:[-18,6,6,1,-3],
 pair:[-11,7,4,1,-3],duo:[11,-7,4,1,3],family:[-9,5,3,1,0]
};
export const motions={reel:'Studijski prikaz',turn:'Počasen zasuk',spin:'Obrat 360°',float:'Lebdenje',still:'Mirovanje',push:'Približevanje',open:'Odpiranje',close:'Zapiranje',reveal:'Odpri s približanjem',returnFold:'Odpri in zapri',hover:'Odpiranje z obratom',pauseFold:'Postanek pri 90°',orbit:'S hrbta na zaslon',focus:'Prenos ostrine',book:'Polodprta knjiga',custom:'Lastni ključi pregiba'};
export const hinged=k=>['fold','flip','tri','laptop','galaxybook','googlebook','iphoneFold','ultra'].includes(k);
export const folding=k=>['fold','flip','tri','iphoneFold','ultra'].includes(k);
motions.studioPair='Duo · spredaj in zadaj';
export const alternatives=k=>Object.keys(motions).filter(m=>m==='reel'?!!reelPaths[k]:m==='studioPair'?k==='iphoneFold':folding(k)||['turn','spin','float','still','push'].includes(m)||(hinged(k)&&['open','close','returnFold','custom','pauseFold'].includes(m)));
export const isAnimatedFold=m=>['reel','open','close','reveal','returnFold','hover','pauseFold','orbit','focus','book','custom','studioPair'].includes(m);
export function keys(s){
 if((s.motion==='custom'||s.overrideFold)&&s.keys)return s.keys;
 const a=s.begin??(s.motion==='reel'?.07:.12),b=s.finish??(s.motion==='reel'?.88:.82);
 return ({close:[[a,180],[b,0]],returnFold:[[.05,0],[.4,180],[.64,180],[.95,0]],
 pauseFold:[[.06,0],[.38,90],[.57,90],[.94,180]],book:[[a,0],[b,124]],
 orbit:[[.27,0],[.9,180]],focus:[[.04,18],[.88,168]]})[s.motion]||[[a,0],[b,180]]
}
export function foldingAt(s,t){
 if(!isAnimatedFold(s.motion))return s.open/180;
 const points=keys(s);
 if(t<=points[0][0])return points[0][1]/180;
 for(let i=1;i<points.length;i++){
  const [a,x]=points[i-1],[b,y]=points[i];
  if(t<=b){
   let u=(t-a)/(b-a);
   if(s.ease==='smooth')u=u*u*u*(10+u*(-15+6*u));
   else if(s.ease!=='linear')u=(1-Math.cos(u*Math.PI))/2;
   return (x+(y-x)*u)/180
  }
 }
 return points.at(-1)[1]/180
}
export function viewAt(s,u){
 const track=s.viewKeys;
 const a=[s.angle,s.pitch??0,s.zoom,s.roll??0,s.panX??0,s.panY??0];
 const values=k=>[...k.slice(1,5),k[5]??a[4],k[6]??a[5]];
 if(!track?.length)return a;
 if(u<=track[0][0])return values(track[0]);
 for(let i=1;i<track.length;i++){
  const prev=track[i-1],next=track[i];
  if(u<=next[0]){
   const f=.5-.5*Math.cos(Math.PI*(u-prev[0])/(next[0]-prev[0]));
   const to=values(next);return values(prev).map((x,j)=>x+(to[j]-x)*f)
  }
 }
 return values(track.at(-1))
}
export function shot(type='phone',title='',seconds=5){
 return {type,title,frames:Math.round(seconds*30),motion:hinged(type)?'open':'turn',zoom:1,angle:0,open:180,screens:{}}
}
export const components=k=>['duo','pair','family'].includes(k)?devices[k][1]:[];
export const reelOrder=['laptop','galaxybook','googlebook','iphoneFold','flip','fold','ultra','tri','phone','watchS','watchR','watchG','tablet','wide','monitor','tv','web','pair','duo','family'];
const reelShot=k=>[k,({iphoneFold:'iPhone Duo',watchR:'Pixel Watch 4\n45 mm',watchG:'Galaxy Watch\nUltra2',laptop:'MacBook Pro\n14″',galaxybook:'Galaxy Book\n6 Pro',googlebook:'Googlebook\n15'})[k]||devices[k][0],k==='iphoneFold'?'reveal':'reel',k==='iphoneFold'?3.2:3];
export const templates={
 showreel:['Studio · vse naprave',reelOrder.map(reelShot)],
 watches:['Tri pametne ure',['watchS','watchR','watchG'].map(reelShot)],
 booklets:['Odpiranje naprav',reelOrder.filter(hinged).map(reelShot)],
 twoDuo:['Duo · oba pogleda',[['iphoneFold','','studioPair',4,0,2,1.04]]],
 duoStudio:['Duo · studijsko odpiranje',[['iphoneFold','','reveal',4,0,2,1.02],['iphoneFold','','hover',4,0,2,.97],['iphoneFold','','pauseFold',5,-8,3,1],['iphoneFold','','orbit',5,0,4,.96],['iphoneFold','','focus',4,-9,3,1],['iphoneFold','','returnFold',6,0,1,1]]],
 premium:['Izbor naprav',[
  ['laptop','MacBook Pro\n14″','turn',2.4,6,6,1.05],
  ['galaxybook','Galaxy Book\n6 Pro','turn',2.4,-8,7,1.05],
  ['googlebook','Lenovo\nGooglebook 15','turn',2.4,10,9,1.05],
  ['iphoneFold','iPhone Duo','open',3,-7,4,.98],
  ['flip','Galaxy\nZ Flip8','open',2.8,-10,3,1],
  ['watchS','Apple Watch\nUltra 3','turn',2,-12,4,1.07],
  ['watchR','Pixel Watch 4','turn',2,20,5,1.04],
  ['phone','iPhone 17 Pro','spin',3.4,0,3,1.03],
  ['family','En tek.\nVsi zasloni.','float',2,0,0,1]
 ]],
 run:['Predstavitev aplikacije',[['phone','Vsak korak\nšteje.'],['duo','Vedno pri roki.'],['iphoneFold','Poglej celotno\npot.'],['family','Vse na enem\nmestu.']]],
 notify:['Telefon in ura',[['phone','Začni na\ntelefonu.'],['pair','Obvestilo\nna zapestju.'],['watchR','Ostani na tekočem.']]],
 unfold:['Odpri Fold',[['fold','Več prostora.'],['fold','Vse podrobnosti.','push']]],
 compact:['Preklop s Flipom',[['flip','Iz žepa\nna zaslon.'],['flip','Celoten pregled.','float']]],
 all:['Vse naprave',Object.keys(devices).map(k=>[k,devices[k][0]])],
 amsClient:['AMS Solutions · stranka',[
  ['laptop','Sistemi *po meri.*','reel',3.5,8,6,1.02],
  ['web','Vse na *enem* mestu.','turn',3.2,-6,4,1.04],
  ['family','100 % *vaša* koda.','float',3.2,0,2,1]
 ]],
 tremble:['Tremble · lansiranje',[
  ['phone','Meet Someone *Real.*','reel',3.4,-10,4,1.04],
  ['iphoneFold','Zero Swiping.\n*BLE Radar.*','reveal',3.8,0,2,1.02],
  ['duo','30-Min *Window.*','float',3.2,6,2,1.02]
 ]],
 amsShowcase:['AMS Studio · 3D Showreel',[
  ['iphoneFold','AMS *Solutions.*','reveal',3.4,0,2,1.03],
  ['laptop','Custom *Software.*','reel',3.2,6,6,1.04],
  ['phone','Mobile *Products.*','spin',3.4,0,3,1.03],
  ['family','Software adapts\nto *companies.*','float',3.2,0,2,1]
 ]],
 blank:['Prazen projekt',[['phone','']]]
};
export function project(key='run'){
 const theme=key==='tremble'?{name:'Tremble · Promo',brand:'TREMBLE',bg:'#1A1A18',accent:'#F4436C',bgStyle:'mesh',lighting:'keynote',font:'editorial',sfx:true}:
  ['amsClient','amsShowcase'].includes(key)?{name:key==='amsClient'?'AMS Solutions · Predstavitev':'AMS Studio · Showreel',brand:'AMS SOLUTIONS',bg:'#08182d',accent:'#2E6FF2',bgStyle:'mesh',lighting:'keynote',font:'modern',sfx:true}:
  ['showreel','watches','booklets'].includes(key)?{presentation:true,bg:'#1c2d49'}:
  key==='premium'?{name:'AMS-Modeli',bg:'#1d283a',accent:'#c4f880',brand:'AMS    /    STUDIO'}:{};
 return {version:1,name:'Moja predstavitev',brand:key==='blank'?'':'SLED',bg:'#152c32',accent:'#c9ff70',metal:'#bcc8d2',strap:'#f37725',factory:true,logo:'',audio:'',volume:.8,format:'16:9',
 ...theme,
 shots:templates[key][1].map(([type,title,m,seconds=4,angle=0,pitch=0,zoom=1],idx)=>{
   const s=shot(type,title,seconds);
   if(['showreel','booklets'].includes(key)&&type==='iphoneFold')return {...s,motion:'reveal',begin:.095,finish:.855,viewKeys:[[0,0,1,1,0],[1,-4,0,1.02,0]]};
   if(['tremble','amsClient','amsShowcase'].includes(key))return {...s,angle,pitch,zoom,motion:m||s.motion,layout:idx%2===1?'right':'left'};
   return {...s,angle,pitch,zoom,motion:m||s.motion}
 })}
}
export const binding=(id='')=>({id,fit:'contain',offset:0,end:'hold',x:.5,y:.5});
export const length=p=>p.shots.reduce((a,s)=>a+s.frames,0);
export function locate(p,frame){
 let f=Math.max(0,Math.min(length(p)-1,Math.floor(frame))),index=0;
 while(f>=p.shots[index].frames)f-=p.shots[index++].frames;
 return {index,frame:f,s:p.shots[index]};
}
export function mediaFrame(b,local,count){
 const i=local+Math.round(b.offset*30);
 return b.end==='loop'?i%count:Math.min(count-1,i);
}
export const fonts={modern:'Moderna · Sans',editorial:'Uredniška · Serif',tech:'Tehnična · Mono'};
export const bgStyles={radial:'Studijski sij',mesh:'Večbarvni preliv (Mesh)',light:'Svetel studio'};
export const lightings={studio:'Studio · klasika',keynote:'Keynote · dramatična',daylight:'Dnevna svetloba',neon:'Neon robovi',titanium:'Titan · visoki kontrast'};
export const layouts={left:'Besedilo levo',right:'Besedilo desno',center:'Brez zamika / sredina'};
export const calloutStyles={glass:'Temno steklo',accent:'Poudarjena',light:'Svetla'};
export function validate(p,media){
 const need=(v,msg='Neveljavne nastavitve projekta.')=>{if(!v)throw Error(msg)};
 const num=(v,a,b)=>need(Number.isFinite(v)&&v>=a&&v<=b);
 const str=(v,n)=>need(typeof v==='string'&&v.length<=n);
 const asset=(id,test)=>{if(!id)return;need(Object.hasOwn(media,id)&&test(media[id]),'Manjka vir ali pa je napačne vrste. Ponovno povežite medij.')};
 need(p?.version===1&&Array.isArray(p.shots)&&p.shots.length>0&&p.shots.length<=60,'Projekt mora imeti od 1 do 60 kadrov.');
 need(p.alpha===undefined||['off','clean','titles'].includes(p.alpha));
 need(p.font===undefined||Object.hasOwn(fonts,p.font),'Neveljavna pisava.');
 need(p.bgStyle===undefined||Object.hasOwn(bgStyles,p.bgStyle),'Neveljaven slog ozadja.');
 need(p.lighting===undefined||Object.hasOwn(lightings,p.lighting),'Neveljavna osvetlitev.');
 need(p.motionBlur===undefined||typeof p.motionBlur==='boolean','Neveljavna nastavitev motion blur.');
 need(p.sfx===undefined||typeof p.sfx==='boolean','Neveljavna nastavitev zvočnih učinkov.');
 num(p.glass??.22,0,1);num(p.light??0,-180,180);
 str(p.name,100);str(p.brand,40);num(p.volume,0,1);need(['16:9','9:16'].includes(p.format));
 for(const k of ['bg','accent','metal','strap'])need(/^#[0-9a-f]{6}$/i.test(p[k]));
 asset(p.logo,m=>m.kind==='image');asset(p.audio,m=>m.audio);
 for(const s of p.shots){
  need(typeof s.type==='string'&&Object.hasOwn(devices,s.type)&&alternatives(s.type).includes(s.motion));str(s.title,150);
  if(s.subtitle!==undefined)str(s.subtitle,120);
  if(s.layout!==undefined)need(Object.hasOwn(layouts,s.layout),'Neveljavna postavitev napisa.');
  if(s.tap!==undefined&&s.tap!==null){
   need(typeof s.tap==='object'&&!Array.isArray(s.tap),'Neveljaven poudarek dotika.');
   num(s.tap.x,0,1);num(s.tap.y,0,1);num(s.tap.at??.35,0,1);
   if(s.tap.slot!==undefined&&s.tap.slot!=='')need(Object.hasOwn(slots,s.tap.slot),'Neveljaven zaslon dotika.');
   if(s.tap.color!==undefined)need(/^#[0-9a-f]{6}$/i.test(s.tap.color),'Neveljavna barva dotika.');
  }
  if(s.callouts!==undefined){
   need(Array.isArray(s.callouts)&&s.callouts.length<=3,'Največ 3 lebdeče kartice na kader.');
   for(const c of s.callouts){
    need(c&&typeof c==='object','Neveljavna kartica.');
    str(c.title,40);if(c.label!==undefined)str(c.label,60);if(c.badge!==undefined)str(c.badge,24);
    num(c.x??0,-80,80);num(c.y??0,-80,80);num(c.z??1.1,0,3);num(c.scale??1,.4,2);
    num(c.enter??.15,0,.95);num(c.exit??.92,(c.enter??.15)+.04,1);
    if(c.style!==undefined)need(Object.hasOwn(calloutStyles,c.style),'Neveljaven slog kartice.');
   }
  }
  num(s.frames,15,3600);need(Number.isInteger(s.frames));num(s.open,0,180);
  if(s.ease!==undefined)need(['sine','linear','smooth'].includes(s.ease));
  num(s.begin??.12,0,.98);num(s.finish??.82,(s.begin??.12)+.01,1);
  if(s.keys!==undefined){
   need(Array.isArray(s.keys)&&s.keys.length>=2&&s.keys.length<=100);
   let prev=-1;for(let pair of s.keys){need(Array.isArray(pair)&&pair.length===2);num(pair[0],0,1);need(pair[0]>prev);prev=pair[0];num(pair[1],0,180)}
  }
  function checkView(s){
   num(s.zoom,.1,4);num(s.angle,-720,720);num(s.pitch??0,-180,180);
  num(s.roll??0,-360,360);num(s.panX??0,-100,100);num(s.panY??0,-100,100);
  if(s.viewKeys!==undefined){
   need(Array.isArray(s.viewKeys)&&s.viewKeys.length<=120);
   let prev=-1;
   for(const a of s.viewKeys){
    need(Array.isArray(a)&&[5,7].includes(a.length)&&a[0]>prev);prev=a[0];
    num(a[0],0,1);num(a[1],-720,720);num(a[2],-180,180);num(a[3],.1,4);num(a[4],-360,360);if(a.length===7){num(a[5],-100,100);num(a[6],-100,100)}
   }
  }
  }
  checkView(s);
  if(s.parts!==undefined){
   need(s.parts&&typeof s.parts==='object'&&!Array.isArray(s.parts));
   for(const [k,v] of Object.entries(s.parts)){need(components(s.type).includes(k)&&!!v);checkView(v)}
  }
  need(s.screens&&typeof s.screens==='object'&&!Array.isArray(s.screens));
  for(const key of Object.keys(s.screens)){
   need(Object.hasOwn(slots,key));
   const b=s.screens[key];need(b&&typeof b==='object');str(b.id,80);
   asset(b.id,m=>m.kind!=='audio');num(b.offset,0,86400);num(b.x,0,1);num(b.y,0,1);need(['cover','contain'].includes(b.fit)&&['loop','hold'].includes(b.end));
   if(b.id&&media[b.id].kind==='video')need(Math.round(30*b.offset)<media[b.id].frames,'Začetek posnetka je za njegovim koncem.');
  }
 }
 need(length(p)<=18000,'Skupna dolžina je omejena na 10 minut.');return p;
}
