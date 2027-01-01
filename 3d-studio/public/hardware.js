import * as T from 'three';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
const pi=Math.PI;
const mat=(color,metalness=.6,roughness=.29)=>new T.MeshStandardMaterial({color,metalness,roughness});
const ink=mat(0x040608,.32,.28),graphite=mat(0x303237,.77,.27),silver=mat(0xb4b6bb,.85,.23),
 polished=mat(0xb8bbc3,.97,.135),black=mat(0x0a0b0f,.52,.2),glass=mat(0x0d1523,.94,.11),
 ceramic=mat(0x212329,.16,.51),orange=mat(0xfa5209,.26,.38),flash=mat(0xffedc9,.08,.28),
 titanium=mat(0xb3a99a,.77,.36),rubber=mat(0x343b48,.05,.6);
function add(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}
const child=(p,...v)=>add(p,new T.Group(),...v);
const mesh=(p,g,m,...v)=>add(p,new T.Mesh(g,m),...v);
function shape(w,h,r){
 const a=w/2,b=h/2,[tl,tr,br,bl]=(Array.isArray(r)?r:[r,r,r,r]).map(n=>Math.max(.001,Math.min(n,a,b)));
 const s=new T.Shape();
 s.moveTo(-a+bl,-b);s.lineTo(a-br,-b);s.absarc(a-br,-b+br,br,-pi/2,0,false);
 s.lineTo(a,b-tr);s.absarc(a-tr,b-tr,tr,0,pi/2,false);s.lineTo(-a+tl,b);
 s.absarc(-a+tl,b-tl,tl,pi/2,pi,false);s.lineTo(-a,-b+bl);s.absarc(-a+bl,-b+bl,bl,pi,pi*1.5,false);
 return s
}
const geometryCache=new Map();
function cached(k,create){if(!geometryCache.has(k))geometryCache.set(k,create());return geometryCache.get(k)}
// All lengths below are millimetres. Corner radii and edge chamfers are independent.
function slab(p,w,h,d,r,m,x=0,y=0,z=0,b=.22){
 b=Math.min(d*.45,b,w*.2,h*.2);
 let geo=cached(['part',w,h,d,r,b].join(),()=>{
  let rr=Array.isArray(r)?r.map(n=>n-b):r-b;
  let g=new T.ExtrudeGeometry(shape(w-2*b,h-2*b,rr),{depth:d-2*b,bevelThickness:b,bevelSize:b,bevelSegments:3,curveSegments:w<22?4:10});
  g.translate(0,0,b-d/2);return g.attributes.position.count>1000&&b>.10?toCreasedNormals(g,.86):g
 });
 return mesh(p,geo,m,x,y,z)
}
function face(p,w,h,r,m,x,y,z,uv=[0,0,1,1]){
 const g=cached(['face',w,h,r,uv].join(),()=>{
  const geometry=new T.ShapeGeometry(shape(w,h,r),14),pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++)geometry.attributes.uv.setXY(i,uv[0]+(pos.getX(i)/w+.5)*uv[2],uv[1]+(pos.getY(i)/h+.5)*uv[3]);
  return geometry
 });
 return mesh(p,g,m,x,y,z)
}
function disk(p,r,d,m,x,y,z){
 let o=mesh(p,cached(['circle',r,d].join(),()=>new T.CylinderGeometry(r,r,d,r>3?80:32)),m,x,y,z);
 o.rotation.x=pi/2;return o
}
function rim(p,r,t,m,x,y,z){
 return mesh(p,cached(['ring',r,t].join(),()=>new T.TorusGeometry(r,t,12,96)),m,x,y,z)
}
const glint=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`
 varying vec2 coord; varying vec3 eye; varying vec3 norm;
 void main(){coord=uv;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;norm=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying vec2 coord; varying vec3 eye; varying vec3 norm;
 void main(){vec3 e=normalize(eye);vec3 n=normalize(norm);
 float f=pow(1.-abs(dot(n,e)),2.0);
 float pos=coord.x+.52*coord.y+1.9*n.x-.8*n.y;
 float l=.055*smoothstep(.87,1.14,pos)*(1.-smoothstep(1.14,1.51,pos));
 gl_FragColor=vec4(.89,.94,1.,min(.33,.22*f+l));}`});
function display(p,w,h,r,m,x,y,z,uv){
 face(p,w,h,r,m,x,y,z,uv);face(p,w,h,r,glint,x,y,z+.012,uv)
}
function finishMat(role,color,metal,rough){
 const m=mat(color,metal,rough);m.userData.role=role;return m
}
const optics=finishMat('AR glass',0x1f375a,.86,.093),violet=finishMat('Rear element',0x262548,.68,.12),
 pupil=finishMat('Aperture',0x050613,.22,.21),shield=finishMat('Sapphire',0x0d1523,.24,.1),
 gasket=finishMat('Gasket',0x252730,.11,.52),pearl=finishMat('Ceramic back',0xe8e7e1,.14,.42),
 diffuser=finishMat('Diffuser',0xfbf0d4,.13,.32),
 polishedTitanium=finishMat('Polished titanium',0xe6e5df,.95,.115),
 anodizedBlack=finishMat('Anodized black',0x0b0c0f,.45,.36);
shield.transparent=true;shield.opacity=.12;shield.depthWrite=false;
function optic(p,r,sag,m,z){
 const points=Array.from({length:13},(_,i)=>new T.Vector2(r*i/12,sag*(1-(i/12)**2))).reverse();
 const a=mesh(p,cached(['optic',r,sag].join(),()=>new T.LatheGeometry(points,80)),m,0,0,z);
 a.rotation.x=pi/2;return a
}
function lens(p,x,y,z,r,body=silver,wide=false){
 let holder=child(p,x,y,z);
 holder.name=wide?'Ultra wide • lens assembly':'Main • lens assembly';
 disk(holder,r,1.14,body,0,0,.54);
 rim(holder,r-.18,.18,polished,0,0,1.09);
 disk(holder,r-.35,.42,graphite,0,0,1.27);
 rim(holder,r-.52,.158,polished,0,0,1.48);
 disk(holder,r-.63,.19,ink,0,0,1.48);
 const a=wide?.41:.52;
 for(let j=0;j<4;j++)rim(holder,r*(a+.031*j),.057,j===0?graphite:black,0,0,1.62);
 optic(holder,r*a,.29,optics,1.62);
 optic(holder,r*a*.79,.165,violet,1.805);
 optic(holder,r*a*.57,.108,pupil,1.924);
 rim(holder,r*a*.57,.032,glass,0,0,1.96);
 const bezel=[[r-.37,1.31],[r-.37,1.91],[r-.44,2.04],[r-.51,2.1],[r-.71,2.1],[r-.79,2.02],[r-.79,1.52]];
 const collar=mesh(holder,cached('collar'+r,()=>new T.LatheGeometry(bezel.map(v=>new T.Vector2(...v)),96)),graphite);
 collar.rotation.x=pi/2;rim(holder,r-.512,.041,polished,0,0,2.106);
 optic(holder,r-.69,.055,shield,2.06);
}
function led(p,x,y,z,r){
 disk(p,r,.26,graphite,x,y,z);rim(p,r-.12,.13,polished,x,y,z+.125);
 disk(p,r-.22,.13,diffuser,x,y,z+.168);
 for(let i=1;i<=5;i++)rim(p,(r-.33)*i/5,.035,flash,x,y,z+.24);
}
function connector(p,x,y,z){
 face(p,9.3,3.38,1.68,polished,x,y,z);
 face(p,8.94,3.04,1.48,ink,x,y,z+.018);
 face(p,6.45,.75,.32,graphite,x,y,z+.042);
 for(let j=0;j<12;j++)face(p,.18,.26,.05,silver,x+(j-5.5)*.49,y,z+.055)
}
function speaker(p,x,y,z,count=5){
 for(let i=0;i<count;i++){
  const cx=x+(i-(count-1)/2)*2.21;
  disk(p,.63,.055,ink,cx,y,z);rim(p,.655,.052,graphite,cx,y,z+.012)
 }
}
function dot(p,x,y,z,r=1.6){
 disk(p,r,.058,ink,x,y,z);rim(p,r*.72,r*.052,graphite,x,y,z+.033);
 optic(child(p,x,y,z),r*.57,.048,optics,.046);
 disk(p,r*.25,.022,pupil,x,y,z+.095)
}
function buttons(p,w,h,d,offset=0,apple=false){
 for(const [side,y,len] of apple?[[1,.12,16],[1,-.28,16],[-1,.32,7],[-1,.2,10],[-1,.1,10]]:[[1,.14,14],[1,.32,18]]){
  const k=child(p,side*w/2,y*h,offset);k.rotation.y=side*pi/2;
  slab(k,Math.min(d*.57,3.8),len,.58,1.5,graphite);
  slab(k,Math.min(d*.46,3.3),len-.48,.45,1.35,apple&&y<0?black:silver,0,0,.28)
 }
 for(let side of [-1,1])for(let sign of [-1,1]){
  const line=child(p,side*w/2,h*.39*sign,offset);line.rotation.y=side*pi/2;face(line,d-.65,1.04,.16,graphite,0,0,.035)
 }
 const port=child(p,0,-h/2,offset);port.rotation.x=pi/2;
 connector(port,0,0,.036);
 for(let side of [-1,1]){
  speaker(port,side*16.5,0,.035,apple?5:7);
  disk(port,.72,.093,graphite,side*7.26,0,.028);
  face(port,.82,.16,.08,ink,side*7.26,0,.09)
 }
}
function phone(type,g,surface,finish){
 const ipad=type!=='phone',wide=type==='wide';
 const w=ipad?wide?249.7:177.5:71.9,h=ipad?wide?177.5:249.7:150,d=ipad?5.3:8.75,r=ipad?10:12.4;
 const sw=ipad?wide?232.8:160.5:66.6,sh=ipad?wide?160.5:232.8:144.82;
 slab(g,w,h,d-.45,r,finish,0,0,-.2,ipad?.62:1.55);
 slab(g,w-1.6,h-1.6,.68,r-.9,black,0,0,d/2-.28,.24);
 display(g,sw,sh,ipad?4.7:10.1,surface(type),0,0,d/2+.094);
 if(!ipad){
  face(g,21.5,6.1,3.05,ink,0,h/2-7.15,d/2+.15);
  dot(g,7.23,h/2-7.15,d/2+.24,1.48);
  face(g,10.8,.54,.27,graphite,0,h/2-1.33,d/2+.12)
 }else dot(g,wide?0:w/2-4.1,wide?h/2-4.1:0,d/2+.18,1.35);
 if(!ipad)buttons(g,w,h,d,0,true);
 else{
  const layout=child(g);if(wide)layout.rotation.z=pi/2;
  const edge=child(layout,88.75,0,0);edge.rotation.y=pi/2;
  for(let i=0;i<2;i++)slab(edge,2.38,11.67,.76,1.19,finish,0,94.2-i*13.85,.146,.24);
  const power=child(layout,71.5,124.85,0);power.rotation.x=-pi/2;
  slab(power,13.16,2.51,.74,1.24,finish,0,0,.135,.23);
  const port=child(layout,0,-124.85,0);port.rotation.x=pi/2;connector(port,0,0,.045)
 }
 let back=child(g,0,0,-d/2);back.rotation.y=pi;
 if(ipad){
  const portrait=child(back);if(wide)portrait.rotation.z=-pi/2;
  const rear=child(portrait,-177.5/2+19,249.7/2-19,0);
  slab(rear,28,28,1.5,7,graphite,0,0,.75,.49);
  lens(rear,-3,4,1.4,6);led(rear,8,-6,1.62,2.1);
  dot(rear,-2,-8,1.63,3.54);dot(rear,8,5,1.63,.66);
  for(let i=-1;i<=1;i++)disk(portrait,1.26,.12,polished,i*6.8,-249.7/2+16,.079);
  const channel=child(g,wide?0:w/2,wide?h/2:0,0);
  if(wide)channel.rotation.x=-pi/2;else channel.rotation.y=pi/2;
  face(channel,wide?64:3,wide?3:64,1.5,gasket,0,0,.014);
  for(const s of [-1,1]){const grille=child(g,wide?s*w/2:0,wide?0:s*h/2,0);
   if(wide)grille.rotation.y=s*pi/2;else grille.rotation.x=-s*pi/2;
   if(wide)grille.rotateZ(pi/2);
   for(const k of [-1,1])speaker(grille,k*51,0,.04,12)
  }
 }else{
  slab(back,66.1,39,2.77,10.5,finish,0,52.4,1.36,1.1);
  face(back,60.9,93,8,mat(0xabb2c4,.44,.47),0,-17,.085);
  for(let [x,y] of [[-21.7,61.1],[-21.7,43.7],[-6.3,52.4]])lens(back,x,y,2.79,8.52,finish,y===43.7);
  led(back,23,63,2.86,3.2);dot(back,23,41.5,2.86,3.1);dot(back,23,52,2.94,.76)
 }
 return {width:w,height:h}
}
const books={
 iphoneFold:[164.6,117.8,5.2,10.4,157.7,110.95,77.2,112.3],
 fold:[161.4,123.9,4.5,9.3,154.3,116.5,74,117],
 ultra:[143.2,158.4,4.1,8.6,135.8,150.7,65,151.6],
 flip:[75.4,166.9,6.1,9.4,68.58,160.02,70.4,77.82],
 tri:[214.1,159.2,4,8.6,207.5,152.2,65.1,151.9]
};
// A constant-length strip, tangent to both rigid displays. The radius is derived
// from arc length and opening angle. UVs remain in the fully open coordinate system.
function flexiblePanel(g,hinge,inner,sw,sh,axis,origin,half){
 const steps=48,geo=new T.BufferGeometry(),indices=[];
 const pos=new T.BufferAttribute(new Float32Array((steps+1)*6),3);
 const uv=new T.BufferAttribute(new Float32Array((steps+1)*4),2);
 const flip=axis===0;
 for(let j=0;j<=steps;j++){
  const q=half*(1-2*j/steps);
  for(let k=0;k<2;k++){
   let x=flip?(k-.5)*sw:origin+axis*q,y=flip?-q:(k-.5)*sh;
   uv.setXY(2*j+k,.5+x/sw,.5+y/sh)
  }
  if(j){let i=2*j;indices.push(i-2,i-1,i,i,i-1,i+1)}
 }
 if(axis===-1)indices.reverse();
 geo.setAttribute('position',pos);geo.setAttribute('uv',uv);geo.setIndex(indices);
 const sheet=mesh(g,geo,inner);sheet.name='OLED • Flexible spine';sheet.userData.flex=true;sheet.frustumCulled=false;
 mesh(g,geo,glint).frustumCulled=false;
 return angle=>{
  const radius=angle>1e-6?2*half/angle:0;
  let q,z;
  for(let j=0;j<=steps;j++){
   const f=j/steps,t=f*angle;
   q=radius?half-radius*Math.sin(t):half*(1-2*f);
   z=-.03+radius*(1-Math.cos(t));
   // Small residual trough when fully extended, with zero derivative at edges.
   z-=.028*Math.sin(f*pi)**2*Math.cos(angle/2)**2;
   for(let k=0;k<2;k++)pos.setXYZ(j*2+k,flip?(k-.5)*sw:origin+axis*q,flip?-q:(k-.5)*sh,z)
  }
  pos.needsUpdate=true;geo.computeVertexNormals();
  const shift=q+half*Math.cos(angle)+.03*Math.sin(angle);
  const hx=origin+axis*shift,hy=flip?-shift:0,hz=z-half*Math.sin(angle)+.03*Math.cos(angle);
  hinge.position.set(hx,hy,hz);
  hinge.rotation.set(flip?angle:0,axis*angle,0);
  return {hx,hy,hz}
 }
}
function spineCover(parent,len,d,r,finish,trim,flip=false){
 const spine=child(parent);spine.name='Hinge • Articulating spine';
 const shell=child(spine);
 // Base capsule has width 1 along X (scaled dynamically to span the rear seam).
 const core=slab(shell,1,len-1.6,d*.55,.45,finish,0,0,-d*.16,.18);
 core.name='Spine • Micro-blasted titanium';
 const strip=slab(shell,.68,len-2.4,d*.22,.32,trim,0,0,-d*.38,.09);
 strip.name='Spine • Outer crown';
 const caps=[-1,1].map(s=>{
  const cap=child(spine,0,s*(len/2-.65),-d*.16);cap.rotation.x=-s*pi/2;
  const body=slab(cap,1,d*.56,.9,.4,finish,0,0,0,.14);
  const lip=slab(cap,.76,d*.36,.22,.28,trim,0,0,.4,.06);
  return {body,lip}
 });
 if(flip)spine.rotation.z=pi/2;
 return (span,outward)=>{
  const w=Math.max(flip?1.6:2.2,span);
  core.scale.x=w;strip.scale.x=w*.92;
  core.position.z=-outward*.42;strip.position.z=-outward-.12;
  for(const c of caps){c.body.scale.x=w;c.lip.scale.x=w*.92;c.body.position.y=0}
 }
}
function fold(type,g,surface,finish){
 const [w,h,d,r,sw,sh,cw,ch]=books[type],flip=type==='flip',tr=type==='tri',apple=type==='iphoneFold';
 const pw=flip?w:w/(tr?3:2),ph=flip?h/2:h;
 const edgeTrim=apple?polishedTitanium:polished;
 let joint=child(g,tr?-pw/2:0),right=tr?child(g,pw/2):null;
 const inner=surface(type),leftBend=tr?4.38:.77,rightBend=.77;
 joint.name='Hinge • Cover';if(right)right.name='Hinge • Second leaf';
 const bend=flexiblePanel(g,joint,inner,sw,sh,flip?0:1,tr?-pw/2:0,leftBend);
 const bendRight=tr?flexiblePanel(g,right,inner,sw,sh,-1,pw/2,rightBend):null;
 for(let i=0;i<(tr?3:2);i++){
  let first=i===0,middle=i===1&&tr,p=first?joint:middle||i===1?g:right;
  let x=flip||middle?0:first?-pw/2:pw/2,y=flip?(first?1:-1)*ph/2:0;
  let innerR=.15;
  let radii=q=>flip?(first?[q,q,innerR,innerR]:[innerR,innerR,q,q]):middle?[innerR,innerR,innerR,innerR]:first?[q,innerR,innerR,q]:[innerR,q,q,innerR];
  const shell=child(p,x,y,-d/2-.17);
  slab(shell,pw-(flip?0:.12),ph-(flip?.12:0),d-.32,radii(r),finish,0,0,0,.54);
  slab(shell,pw-.58,ph-.58,.27,radii(r-.36),black,0,0,d/2-.05,.08);
  // Thin polished lip catches strip lights independently of the satin titanium side wall.
  slab(shell,pw-.44,ph-.44,.16,radii(r-.25),edgeTrim,0,0,d/2-.17,.057);
  const a=flip?sw:middle?pw:pw-(w-sw)/2,b=flip?sh/2:sh;
  const l=flip?0:first?0:middle?leftBend:tr?rightBend:leftBend;
  const rgt=flip?0:first?leftBend:middle?rightBend:0;
  const u0=(first||flip?0:middle?(sw-pw)/2:sw-a)+l;
  const dh=flip?leftBend:0;
  const corners=radii(r-2.95).map(n=>n===innerR?.001:n);
  display(shell,a-l-rgt,b-dh,corners,inner,(flip||middle?0:(first?1:-1)*(pw-a)/2)+(l-rgt)/2,flip?(first?-1:1)*(ph-b-dh)/2:0,d/2+.14,[u0/sw,flip&&first?.5+dh/sh:0,(a-l-rgt)/sw,(b-dh)/sh]);
  if(apple&&!first){
   // Inner camera is behind the pixel layer.
   dot(shell,6.7,ph/2-7.9,d/2-.27,1.52)
  }else if((flip&&first)||(!flip&&!apple&&i===(tr?2:1)))dot(shell,0,ph/2-9,d/2+.21,1.61);
  if(!middle){
   const edge=child(shell,(flip||!first?1:-1)*pw/2,0,0);edge.rotation.y=(flip||!first?1:-1)*pi/2;
   for(const sign of [-1,1])face(edge,d-1.08,.91,.08,gasket,0,sign*(ph/2-r-5),.016);
   if(flip)for(const sign of [-1,1]){const edgeBand=child(shell,sign*pw*.38,(first?1:-1)*ph*.5,0); edgeBand.rotation.x=(first?-1:1)*pi/2;face(edgeBand,.87,d-.92,.04,gasket,0,0,.01)}
  }
  if((flip&&!first)||(!flip&&first)){
   const bottom=child(shell,0,-ph/2,0);bottom.rotation.x=pi/2;
   connector(bottom,0,0,.024);
   speaker(bottom,17,0,.024,6);speaker(bottom,-15.8,0,.024,5);
   for(const s of [-1,1]){disk(bottom,.65,.045,graphite,7.44*s,0,.019);face(bottom,.71,.13,.06,black,7.44*s,0,.051)}
  }
  if(apple&&!first){
   const top=child(shell,0,ph/2,0);top.rotation.x=-pi/2;
   for(let j=0;j<2;j++){
    slab(top,11.42,3.09,.24,1.51,gasket,-19+j*13.4,0,.033);
    slab(top,11,2.76,.49,1.35,finish,-19+j*13.4,0,.21,.122)
   }
   speaker(top,19,0,.025,6)
  }
  if((!flip&&!first&&!middle)||(flip&&first)){
   const side=child(shell,pw/2,0,0);side.rotation.y=pi/2;
   for(let j=0;j<2;j++){
    let yy=ph*(.21-j*(apple?.45:.205)),len=apple?16:14;
    slab(side,d*.61,len+.44,.32,1.36,gasket,0,yy,.04);
    slab(side,d*.535,len,.48,1.24,j&&apple?glass:edgeTrim,0,yy,.235,.16)
   }
  }
  let back=child(shell,0,0,-d/2);back.rotation.y=pi;if(flip)back.rotateZ(pi);
  if(first){
   slab(back,pw-.78,ph-.8,.37,Math.min(r,8.3),black,0,0,0,.14);
   display(back,cw,ch,Math.min(8,r-2),surface(type+'Cover'),0,0,.225);
   face(back,12.7,.45,.215,gasket,0,ph/2-1.6,.201);
   if(flip){
    for(let xx of [-24.3,-7.3])lens(back,xx,-27.5,.27,7.74,graphite);
    led(back,6,-27.5,.38,1.96)
   }else if(apple){
    // Official iPhone Duo cover display features a compact Dynamic Island.
    face(back,18.5,5.2,2.6,ink,0,ch/2-5.8,.27);
    dot(back,5.6,ch/2-5.8,.32,1.25)
   }else dot(back,0,ch/2-5.3,.28,1.71)
  }else if(!flip&&!middle){
   if(apple){
    slab(back,pw-1.2,ph-1.2,.31,[r-.64,.4,.4,r-.64],pearl,0,0,.071,.135);
    slab(back,pw-3,26,2,8,finish,0,ph/2-15,1,.75);
    for(let xx of [-pw/2+14,-pw/2+34])lens(back,xx,ph/2-15,2,9.25,polishedTitanium,xx<-14);
    led(back,pw/2-11,ph/2-15,2.14,2.45);dot(back,pw/2-11,ph/2-21,2.11,.61)
   }else{
    let n=type==='fold'?2:3;
    slab(back,18,n*17,.96,8.9,graphite,-pw/2+14,ph/2-6-n*8.5,.5);
    for(let i=0;i<n;i++)lens(back,-pw/2+14,ph/2-14-i*17,1,7.83,graphite);
    led(back,-pw/2+28,ph/2-15,.2,1.82)
   }
  }
 }
 // Articulating titanium spine covers synced precisely to each hinge bisector.
 const spineLHolder=child(g,tr?-pw/2:0,0,-d*.56);
 const updateSpineL=spineCover(spineLHolder,flip?w:h,d,r,finish,edgeTrim,flip);
 const spineRHolder=tr?child(g,pw/2,0,-d*.56):null;
 const updateSpineR=tr?spineCover(spineRHolder,h,d,r,finish,edgeTrim,false):null;
 const placeSpine=(holder,updater,origin,axis,a,hInfo,isFlip)=>{
  const half=a/2,sinA=Math.sin(a),cosA=Math.cos(a),rearZ=-d-.17;
  if(isFlip){
   const r1y=0,r1z=rearZ;
   const r2y=hInfo.hy-rearZ*sinA,r2z=hInfo.hz+rearZ*cosA;
   const my=(r1y+r2y)/2,mz=(r1z+r2z)/2;
   const dist=Math.hypot(r2y-r1y,r2z-r1z);
   const bulge=(1-Math.cos(half))*(apple?1.8:1.25);
   holder.position.set(0,my+Math.sin(half)*bulge,mz-Math.cos(half)*bulge);
   holder.rotation.set(half,0,0);
   updater(Math.max(1.8,dist+(apple?.4:.2)*Math.sin(half)),bulge*.85+d*.15)
  }else{
   const r1x=origin,r1z=rearZ;
   const r2x=hInfo.hx+axis*rearZ*sinA,r2z=hInfo.hz+rearZ*cosA;
   const mx=(r1x+r2x)/2,mz=(r1z+r2z)/2;
   const dist=Math.hypot(r2x-r1x,r2z-r1z);
   const bulge=(1-Math.cos(half))*(apple?1.8:1.35);
   holder.position.set(mx-axis*Math.sin(half)*bulge,0,mz-Math.cos(half)*bulge);
   holder.rotation.set(0,axis*half,0);
   updater(Math.max(2.0,dist+(apple?.5:.25)*Math.sin(half)),bulge*.85+d*.16)
  }
 };
 return {width:w,height:h,pose:v=>{
  const a=(1-v)*pi;
  if(flip){
   const hInfo=bend(a);
   placeSpine(spineLHolder,updateSpineL,0,0,a,hInfo,true);
   const vz=-d/2-.17,ry=-ph/2,rz=vz;
   const ly=hInfo.hy+(ph/2)*Math.cos(a)-vz*Math.sin(a);
   const lz=hInfo.hz+(ph/2)*Math.sin(a)+vz*Math.cos(a);
   g.position.set(0,-(ry+ly)/2,-(rz+lz)/2)
  }else if(tr){
   const aL=(1-Math.min(1,v*1.82))*pi,aR=(1-Math.max(0,(v-.48)/.52))*pi;
   const hL=bend(aL),hR=bendRight(aR);
   placeSpine(spineLHolder,updateSpineL,-pw/2,1,aL,hL,false);
   placeSpine(spineRHolder,updateSpineR,pw/2,-1,aR,hR,false);
   g.position.set(0,0,d/2+.17)
  }else{
   const hInfo=bend(a);
   placeSpine(spineLHolder,updateSpineL,0,1,a,hInfo,false);
   const vz=-d/2-.17,rx=pw/2,rz=vz;
   const lx=hInfo.hx-(pw/2)*Math.cos(a)+vz*Math.sin(a);
   const lz=hInfo.hz+(pw/2)*Math.sin(a)+vz*Math.cos(a);
   g.position.set(-(rx+lx)/2,0,-(rz+lz)/2)
  }
 }}
}

function weave(){
 const data=new Uint8Array(64*64*4);
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  let i=(y*64+x)*4,v=168+31*Math.cos(.7854*(x+y))+21*Math.sin(.393*(x-y))+14*Math.sin(y*2.35);
  data.set([v,v,v,255],i)
 }
 let tex=new T.DataTexture(data,64,64);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(5,35);
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex
}
function strapLoop(body,ultra,strap,finish){
 // The band sweeps behind the watch instead of extending flat above the case.
 const cross=[],pos=[],uv=[],indices=[];
 let half=ultra?12.6:10.9,thickness=ultra?1.52:1.28;
 for(let side of [-1,1])for(let i=0;i<=12;i++){
  const t=(side===1?-.5:.5)*pi+i*pi/12;
  cross.push([side*(half-thickness)+thickness*Math.cos(t),thickness*Math.sin(t)])
 }
 cross.push(cross[0]);
 const rows=156,n=cross.length,r=ultra?36:33,alpha=ultra?.654:.605;
 for(let j=0;j<=rows;j++){
  const f=j/rows,t=alpha+f*(2*pi-2*alpha);
  for(let k=0;k<n;k++){
   let [x,z]=cross[k],rad=r+z;
   pos.push(x*(1+Math.pow(Math.abs(2*f-1),10)*(ultra?.11:.26)),rad*Math.sin(t),rad*Math.cos(t)-r*Math.cos(alpha)-2);
   uv.push(k/(n-1),f);
   if(j&&k){let b=j*n+k;indices.push(b-n-1,b-1,b,b-n-1,b,b-n)}
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
 strap.side=T.DoubleSide;mesh(body,geo,strap);
 if(ultra){
  // Double-layer woven Alpine Loop ridges wrapping around the wrist arc.
  for(let i=0;i<23;i++){
   let t=1.0+i*.186,o=child(body,0,(r+1.52)*Math.sin(t),(r+1.52)*Math.cos(t)-r*Math.cos(alpha)-2);
   o.rotation.x=-t;
   slab(o,24.8,4.05,2.15,1.95,strap,0,0,.35,.92);
   for(const sign of [-1,1])slab(o,1.25,3.5,.5,.58,strap,sign*10.7,0,1.38,.2)
  }
  // Authentic machined Grade 5 titanium G-hook clasp engaging the textile loop.
  const clasp=child(body,0,-r-1.0,-r*Math.cos(alpha)-2);clasp.rotation.x=pi/2;clasp.name='Alpine Loop • Titanium G-hook';
  const hookShape=new T.Shape();
  hookShape.moveTo(-13.8,-4.1);hookShape.lineTo(13.8,-4.1);hookShape.absarc(13.8,0,4.1,-pi/2,pi/2,false);
  hookShape.lineTo(-13.8,4.1);hookShape.absarc(-13.8,0,4.1,pi/2,1.5*pi,false);
  const slot=new T.Path();
  slot.moveTo(-11.2,-2.2);slot.lineTo(11.2,-2.2);slot.absarc(11.2,0,2.2,-pi/2,pi/2,false);
  slot.lineTo(-11.2,2.2);slot.absarc(-11.2,0,2.2,pi/2,1.5*pi,false);
  hookShape.holes.push(slot);
  const hookGeo=new T.ExtrudeGeometry(hookShape,{depth:2.8,bevelThickness:.52,bevelSize:.48,bevelSegments:4,curveSegments:12});
  hookGeo.translate(0,0,-1.4);
  mesh(clasp,toCreasedNormals(hookGeo,.82),finish||titanium,0,0,1.65);
  slab(clasp,24.2,2.1,1.6,.95,polishedTitanium,0,0,2.45,.38);
  slab(clasp,25.2,5.6,1.6,2.1,strap,0,0,.4,.52);
  // G-hook crossbar & lip engaging a textile pocket
  slab(clasp,21.5,1.4,1.25,.6,finish||titanium,0,-2.05,2.72,.3)
 }else{
  // Sculpted 3D recessed perforation capsules + steel tuck-in pin & keeper on Active Band.
  for(let i=0;i<9;i++){
   let t=1.02+i*.19,o=child(body,0,(r+1.36)*Math.sin(t),(r+1.36)*Math.cos(t)-r*Math.cos(alpha)-2);
   o.rotation.x=-t;
   slab(o,6.7,3.2,.52,1.55,gasket,0,0,-.06,.16);
   slab(o,5.8,2.5,.38,1.2,ink,0,0,.1,.08)
  }
  const pin=child(body,0,-r-1.1,-r*Math.cos(alpha)-2);pin.rotation.x=pi/2;pin.name='Active Band • Pin & keeper';
  // Double-layer overlapping strap tail
  slab(pin,22.4,16.5,1.5,3.2,strap,0,-4.5,1.5,.55);
  // Machined stainless steel tuck-in pin
  disk(pin,2.7,.85,polished,0,2.8,2.35);
  rim(pin,2.5,.28,graphite,0,2.8,2.7);
  // Contoured soft elastomer keeper loop
  slab(pin,24.6,6.8,4.6,2.2,strap,0,-8.5,.35,.95);
  slab(pin,23.2,4.8,3.9,1.7,rubber,0,-8.5,.15,.7)
 }
}
// Perforated Marine Band. Bend the cut profile and its bevels around the wrist.
function marineBand(g,m,finish){
 const a=.667,r=36,span=(2*pi-2*a)*r,half=span/2;
 const n=21,pitch=span/n;
 // A cell per recess avoids triangles spanning the entire inside of the loop.
 for(let i=-10;i<=10;i++){
  const outline=shape(24.65,pitch-.53,.55),hole=new T.Path();
  hole.absarc(-2.2,0,1.67,pi/2,1.5*pi,false);
  hole.absarc(2.2,0,1.67,-pi/2,pi/2,false);hole.closePath();
  outline.holes.push(hole);
  const profile=new T.ExtrudeGeometry(outline,{depth:2.5,bevelThickness:.3,bevelSize:.28,bevelSegments:3,curveSegments:8});
  const pos=profile.attributes.position;
  for(let j=0;j<pos.count;j++){
   const y=pos.getY(j)+pitch*i,t=pi+y/r,rad=r+pos.getZ(j)-1.25;
   pos.setXYZ(j,pos.getX(j)*(1+.15*Math.pow(y/half,10)),rad*Math.sin(t),rad*Math.cos(t)-r*Math.cos(a)-1.3)
  }
  profile.computeVertexNormals();
  mesh(g,toCreasedNormals(profile,.77),m).name='Marine • air pocket'
 }
 for(let i=-10;i<10;i++){
  const t=pi+(i+.5)*pitch/r,link=child(g,0,37.4*Math.sin(t),37.4*Math.cos(t)-r*Math.cos(a)-1.3);
  link.rotation.x=-t;
  slab(link,25.8,3.8,1.75,1.84,m,0,0,.4,.79);
  for(const s of [-1,1])slab(link,1.6,3,1,.75,m,10.8*s,0,1.03,.39)
 }
 // Proper brushed titanium pin buckle + center tang + strap keeper.
 const clasp=child(g,0,-36,-r*Math.cos(a)-1.3);clasp.rotation.x=pi/2;clasp.name='Marine Band • Titanium buckle';
 const frame=shape(30.4,10.8,3.1),innerHole=new T.Path();
 innerHole.moveTo(-12.2,-2.6);innerHole.lineTo(12.2,-2.6);innerHole.lineTo(12.2,2.6);innerHole.lineTo(-12.2,2.6);innerHole.closePath();
 frame.holes.push(innerHole);
 const buckleGeo=new T.ExtrudeGeometry(frame,{depth:3.4,bevelThickness:.55,bevelSize:.5,bevelSegments:4,curveSegments:10});
 buckleGeo.translate(0,0,-1.7);
 mesh(clasp,toCreasedNormals(buckleGeo,.8),finish,0,0,1.6);
 // Central buckle tang engaging a perforation
 slab(clasp,3.4,7.6,1.6,1.1,polishedTitanium,0,-.8,2.95,.36);
 // Strap keeper loop
 slab(clasp,29.6,5.4,5.4,2.1,m,0,9.2,.6,1.05);
 slab(clasp,13.6,1.2,1.1,.45,finish,0,9.2,3.1,.28)
}
// Smooth multi-ring lofted squircle cushion case for Samsung Galaxy Watch Ultra2.
function cushionCase(g,matBody){
 const profile=[
  [18.2,-4.75,2.2],
  [20.4,-4.45,2.5],
  [22.4,-3.65,2.9],
  [23.35,-2.35,3.25],
  [23.62,-.95,3.35],
  [23.68,.45,3.35],
  [23.58,1.95,3.3],
  [23.32,3.15,3.15],
  [22.72,3.95,2.75],
  [21.95,4.28,2.35],
  [20.8,4.36,2.05]
 ];
 const segs=96,rows=profile.length,pos=[],indices=[];
 const squircle=(t,p)=>{
  const c=Math.cos(t),s=Math.sin(t);
  return [Math.sign(c)*Math.pow(Math.abs(c),2/p),Math.sign(s)*Math.pow(Math.abs(s),2/p)]
 };
 for(let j=0;j<rows;j++){
  const [rad,z,p]=profile[j];
  for(let k=0;k<segs;k++){
   const t=k*2*pi/segs,[ux,uy]=squircle(t,p);
   pos.push(ux*rad,uy*rad,z);
   if(j){
    const prevK=(k+segs-1)%segs;
    const a=(j-1)*segs+prevK,b=(j-1)*segs+k,c=j*segs+k,d=j*segs+prevK;
    indices.push(a,b,c,a,c,d)
   }
  }
 }
 // Close bottom and top rings to center poles with outward normals.
 const botIdx=pos.length/3;pos.push(0,0,profile[0][1]);
 const topIdx=pos.length/3;pos.push(0,0,profile[rows-1][1]);
 for(let k=0;k<segs;k++){
  const next=(k+1)%segs;
  indices.push(botIdx,next,k);
  const topOff=(rows-1)*segs;
  indices.push(topIdx,topOff+k,topOff+next)
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setIndex(indices);geo.computeVertexNormals();
 const m=mesh(g,geo,matBody);m.name='Cushion • Satin titanium';
 return m
}
function galaxy(g,surface,finish,strap){
 cushionCase(g,finish);
 // Subtle recessed dark accent perimeter band on the cushion side.
 const band=new T.LatheGeometry([[23.58,-1.55],[23.72,-1.55],[23.72,.35],[23.58,.35]].map(([r,y])=>new T.Vector2(r,y)),96);
 band.rotateX(pi/2);
 const bandPos=band.attributes.position;
 for(let i=0;i<bandPos.count;i++){
  const x=bandPos.getX(i),y=bandPos.getY(i),t=Math.atan2(y,x);
  const c=Math.cos(t),s=Math.sin(t),k=Math.hypot(Math.sign(c)*Math.pow(Math.abs(c),2/3.35),Math.sign(s)*Math.pow(Math.abs(s),2/3.35));
  const sc=k*23.52/(Math.hypot(x,y)||1);
  bandPos.setXY(i,x*sc,y*sc)
 }
 band.computeVertexNormals();
 mesh(g,band,graphite);
 // Circular raised titanium bezel collar.
 disk(g,22.58,1.38,finish,0,0,4.42);
 rim(g,22.14,.42,polishedTitanium,0,0,5.08);
 disk(g,21.86,.52,graphite,0,0,5.08);
 rim(g,21.59,.23,finish,0,0,5.36);
 disk(g,21.29,.29,ink,0,0,5.29);
 for(let i=0;i<60;i++){
  const tick=child(g);tick.rotation.z=i*pi/30;
  const major=i%5===0;
  face(tick,major?.43:.19,major?1.33:.64,.083,i%15===0?orange:major?silver:graphite,0,major?20.41:20.73,5.46)
 }
 rim(g,19.42,.09,black,0,0,5.46);
 mesh(g,new T.CircleGeometry(19.25,160),surface('watchG'),0,0,5.48);
 mesh(g,new T.CircleGeometry(19.25,160),glint,0,0,5.495);
 const rail=child(g,23.22,0,-.15);rail.rotation.y=pi/2;
 // Sculpted side button guard housing surrounding the Quick & Home/Back buttons.
 slab(rail,7.4,34.5,1.8,3.6,finish,0,0,-.22,.72);
 for(const s of [-1,1]){
  const key=child(rail,0,s*10.4,.15);key.rotation.x=-s*.1;
  slab(key,5.6,10.2,1.5,2.5,black,0,0,0,.54);
  slab(key,4.35,9.2,1.95,1.95,finish,0,0,.7,.62);
  slab(key,3.9,8.6,.4,1.8,polishedTitanium,0,0,1.62,.18);
  for(let i=-5;i<=5;i++)face(key,2.45,.105,.05,graphite,0,i*.52,1.84);
  // Flush Dynamic Lug connectors
  const lug=child(g,0,s*22.35,-1.25);
  slab(lug,31.2,4.6,6.4,2.25,finish,0,0,0,.95);
  slab(lug,28.4,4.2,4.55,1.95,strap,0,s*1.12,0,.94);
  slab(lug,11.6,1.25,.75,.6,graphite,0,s*1.02,3.14,.2)
 }
 disk(rail,4.45,1.3,ink,0,0,.22);rim(rail,3.95,.38,polishedTitanium,0,0,.85);
 disk(rail,3.6,2.15,orange,0,0,1.35);rim(rail,3.22,.23,orange,0,0,2.28);
 disk(rail,2.82,.12,graphite,0,0,2.42);
 for(let i=0;i<32;i++){const t=i*pi/16;disk(rail,.15,1.34,orange,3.6*Math.cos(t),3.6*Math.sin(t),1.6)}
 const left=child(g,-23.52,0,0);left.rotation.y=-pi/2;
 for(let i=-3;i<=3;i++)face(left,2.98,.65,.3,ink,0,i*1.58,.04);
 marineBand(g,strap,finish)
}
function watch(type,g,surface,finish,strap){
 const ultra=type==='watchS',samsung=type==='watchG';
 if(samsung)galaxy(g,surface,finish,strap);
 else if(ultra){
  strap.map=weave();strap.roughness=.92;
  slab(g,44,49,11.38,11.8,finish,0,0,-.17,3.2);
  slab(g,41.6,47.1,2.45,10.75,polishedTitanium,0,0,4.68,.76);
  slab(g,40.5,46,.88,10.25,titanium,0,0,5.78,.24);
  slab(g,39.52,45.28,.48,10.04,black,0,0,6.02,.17);
  face(g,39.06,44.86,9.95,ink,0,0,6.254);
  for(let sign of [-1,1]){
   const latch=child(g,0,sign*19.25,-5.85);latch.rotation.y=pi;
   slab(latch,15.2,3.2,.45,1.55,graphite,0,0,0,.16);
   face(latch,14.3,2.37,1.15,finish,0,0,.242)
  }
  display(g,34.4,41.9,8.1,surface(type),0,0,6.27);
  for(let sign of [-1,1]){
   slab(g,33.5,5.9,6.47,2.9,titanium,0,sign*22,-1.9,1.08);
   slab(g,26.8,3.35,3.53,1.6,strap,0,sign*23.94,-2,.64)
  }
  for(let side of [-1,1]){
   const rail=child(g,side*21.99,0,-.17);rail.rotation.y=side*pi/2;
   for(let sign of [-1,1]){
    face(rail,4.76,.66,.23,gasket,0,sign*12.23,.02);
    disk(rail,.43,.09,ink,0,sign*10.55,.024)
   }
  }
  const action=child(g,-22,-2,0);action.rotation.y=-pi/2;
  slab(action,4.6,14.2,1.65,2.3,graphite);slab(action,4.15,13.3,1.85,1.98,orange,0,0,.22,.5);
  for(let row=0;row<2;row++)for(let i=0;i<5;i++)dot(action,row*1.99-1,9.89+i*1.59,.07,.61);
  for(let i=-3;i<=3;i++)face(action,2.1,.19,.085,gasket,0,i*1.04,1.16);
  // Single continuous sculpted crown guard curving organically around crown & side button (never covering the side button).
  const guard=new T.Shape();
  guard.moveTo(-4.0,-14.6);guard.lineTo(1.1,-14.6);
  guard.quadraticCurveTo(3.4,-14.4,3.5,-11.0);
  guard.lineTo(3.5,12.2);
  guard.quadraticCurveTo(3.5,14.6,1.2,14.8);
  guard.lineTo(-4.0,14.8);guard.closePath();
  const guardGeo=new T.ExtrudeGeometry(guard,{depth:6.4,bevelThickness:.95,bevelSize:.85,bevelSegments:4,curveSegments:12});
  guardGeo.translate(0,0,-3.2);
  const guardMesh=mesh(g,toCreasedNormals(guardGeo,.78),finish,19.7,0,-.85);guardMesh.name='Ultra • Sculpted crown guard';
  // Distinct recessed chamfer side button sitting proud of the guard on the right rail
  const side=child(g,23.85,-6.2,-.15);side.rotation.y=pi/2;
  slab(side,4.35,12.2,1.65,2.1,finish,0,0,.35,.46);
  slab(side,3.6,11.2,.42,1.75,polishedTitanium,0,0,1.08,.18);
  dot(side,0,7.2,.45,.54)
 }else{
  disk(g,22.5,6.68,finish,0,0,-.32);
  rim(g,20.36,2.13,polished,0,0,1.09);
  // Smooth high-segment domed Actua 360 crystal & reflective rim.
  const profile=[[21.8,1.15],[22.46,1.8],[22.4,2.83],[22.13,3.7],[21.69,4.55],[21,5.25],[20.15,5.71],[19.1,5.97],[18.1,6.02]];
  const edge=mesh(g,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),160),black);edge.rotation.x=pi/2;
  disk(g,18.55,.18,ink,0,0,5.95);
  // Slightly domed OLED with continuous planar texture coordinates.
  const profileScreen=new T.PlaneGeometry(35.88,35.88,64,64);
  const pt=profileScreen.attributes.position;
  for(let i=0;i<pt.count;i++){
   const x=pt.getX(i),y=pt.getY(i),r=Math.hypot(x,y),k=Math.min(1,17.92/(r||1));
   pt.setXYZ(i,x*k,y*k,.33*(1-(k*r/17.92)**2));
   profileScreen.attributes.uv.setXY(i,.5+x*k/35.84,.5+y*k/35.84)
  }
  profileScreen.computeVertexNormals();
  mesh(g,profileScreen,surface(type),0,0,6.06);
  mesh(g,profileScreen,glint,0,0,6.08);
  rim(g,17.998,.054,graphite,0,0,6.045);
  // Flush contoured quick-release accents nestled cleanly inside the rounded pebble housing.
  for(const sign of [-1,1]){
   const release=child(g,sign*12.2,sign*15.9,-1.45);release.rotation.z=-.66;
   slab(release,3.4,1.1,1.6,.48,graphite,0,0,0,.28)
  }
  rim(g,20.73,1.54,graphite,0,0,-3.04);
  // Contoured flush side button following the r=22.3 mm circular watch profile (no pie-slice caps).
  const key=child(g,20.6,8.2,-1.15);key.rotation.z=.41;
  slab(key,1.4,7.6,2.2,.62,polished,0,0,0,.38);
  slab(key,1.15,7.2,1.8,.5,silver,0,0,.22,.32)
 }
 disk(g,16.3,3.05,black,0,0,-4.66);rim(g,13.25,.84,graphite,0,0,-6.04);
 const sensor=child(g,0,0,-6.14);sensor.rotation.y=pi;sensor.name='Optical sensor array';
 disk(sensor,11.44,.37,ink,0,0,.138);
 rim(sensor,10.81,.134,polished,0,0,.314);
 rim(sensor,6.51,.19,graphite,0,0,.334);
 disk(sensor,5.91,.54,glass,0,0,.26);
 for(let i=0;i<8;i++){
  const t=i*pi/4;
  dot(sensor,8.6*Math.cos(t),8.6*Math.sin(t),.368,1.38);
  if(i%2===0)disk(sensor,.91,.18,optics,3.04*Math.cos(t),3.04*Math.sin(t),.554)
 }
 if(samsung){
  for(let i=0;i<12;i++){
   const a=pi*i/6;
   disk(sensor,.56,.14,i%3===0?optics:graphite,12.12*Math.sin(a),12.12*Math.cos(a),.31)
  }
  return {width:53,height:81}
 }
 if(!ultra){
  // Flush contoured lug collars nestled cleanly inside r=21.8 mm (zero corner clipping).
  for(const sign of [-1,1]){
   const collar=child(g,0,sign*19.1,-1.5);collar.rotation.x=-sign*.82;
   slab(collar,24.4,3.8,2.9,1.85,finish,0,0,0,.78);
   slab(collar,22.4,2.85,3.25,1.35,strap,0,0,.25,.62)
  }
  const speakerSlot=child(g,-22.46,0,.14);speakerSlot.rotation.y=-pi/2;
  face(speakerSlot,1.17,8.44,.54,gasket,0,0,.035)
 }
 const crown=child(g,ultra?24.15:22.49,ultra?7.1:0,.14);crown.rotation.y=pi/2;
 const r=ultra?4.8:3.72;
 disk(crown,r,3.23,finish,0,0,0);rim(crown,r-.35,.45,polished,0,0,1.33);
 rim(crown,r-.92,.36,ultra?orange:graphite,0,0,1.65);disk(crown,r-1.31,.45,finish,0,0,1.51);
 rim(crown,r-1.49,.078,polished,0,0,1.761);
 for(let i=0;i<56;i++){const a=i*pi/28;let part=slab(crown,.31,.32,2.46,.14,graphite,r*Math.cos(a),r*Math.sin(a),-.11,.048);part.rotation.z=a}
 strapLoop(g,ultra,strap,finish);
 return {width:52,height:ultra?82:75}
}
function keyLayout(deck,mode='mac'){
 const google=mode==='google',galaxy=mode==='galaxy';
 const rows=[
 ['esc','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12','●'],
 ['`','1','2','3','4','5','6','7','8','9','0','−','=','delete'],
 ['tab','Q','W','E','R','T','Y','U','I','O','P','[',']','\\'],
 ['caps','A','S','D','F','G','H','J','K','L',';',"’",'return'],
 ['shift','Z','X','C','V','B','N','M',',','.','/','shift'],
 ['fn','ctrl','alt','cmd',' ','cmd','alt','◀','▲','▶']
 ];
 if(google){
  rows[0]=['esc','←','→','↻','▣','☀','☼','◀','Ⅱ','▶','–','+','✦','●'];
  rows[3][0]='◯';rows[5]=['ctrl','✦','alt',' ','alt','ctrl','◀','▲','▶']
 }else if(galaxy){
  rows[0]=['esc','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12','●'];
  rows[5]=['ctrl','fn','⊞','alt',' ','alt','✦','ctrl','◀','▲','▶']
 }
 const w=google?295:galaxy?282:275,h=google?112:galaxy?108:109;
 // Print legends on real, individually bevelled keys. Reuse a single transparent atlas.
 const c=document.createElement('canvas');c.width=2048;c.height=820;let ctx=c.getContext('2d');
 ctx.scale(c.width/w,c.height/h);ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillStyle=google?'#11151c':'#f3f5ff';
 const caps=finishMat('Keycaps',google?0xa4a8ae:galaxy?0x727882:0x101114,.14,galaxy?.42:.43);
 const modCaps=galaxy?finishMat('Keycaps',0x3b4049,.14,.44):caps;
 const wellMat=google?graphite:galaxy?graphite:anodizedBlack;
 slab(deck,w+3.5,h+3.5,1.4,galaxy?3.6:4.2,wellMat,0,0,.06,.38);
 const isMod=(k,j)=>j===0||j===5&&k!==' '||['tab','caps','shift','return','delete','fn','ctrl','alt','cmd','⊞','✦','esc','◀','▲','▶','●'].includes(k);
 rows.forEach((row,j)=>{
  let sizes=row.map(k=>k===' '?(galaxy?5.5:5.8):k==='shift'?2.29:k==='tab'?1.5:k==='caps'?1.76:k==='return'?1.94:k==='delete'?1.55:k==='cmd'?1.36:1);
  let unit=w/sizes.reduce((a,b)=>a+b,0),x=-w/2;
  row.forEach((k,i)=>{
   let a=sizes[i]*unit,y=h/2-(j+.5)*h/6;
   const cx=x+a/2,cy=y;
   const arrow=j===5&&['◀','▲','▶'].includes(k);
   const keyMat=galaxy&&isMod(k,j)?modCaps:caps;
   const part=(yy,high,legend)=>{
    const cap=slab(deck,a-1.89,high,google?1.5:1.25,Math.min(2.0,high*.24),keyMat,cx,yy,1.02,.35);
    cap.name='Key • '+(legend.trim()||'Space');
    if(legend==='●'){
     // Crisp Touch ID / fingerprint ring strictly INSIDE the keycap bounds.
     const ringR=Math.min(4.2,Math.min(a-1.89,high)*.33);
     rim(deck,ringR,.2,polished,cx,yy,1.69);
     disk(deck,ringR-.38,.14,ink,cx,yy,1.66)
    }else{
     ctx.font=(legend.length>1?'2.52':'3.56')+'px Arial';
     ctx.fillText(legend,cx+w/2,h/2-yy)
    }
   };
   if(arrow){part(cy-4.25,7.44,k==='▲'?'▼':k);if(k==='▲')part(cy+4.25,7.44,k)}
   else part(cy,h/6-2.13,k);
   x+=a
  })
 });
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 face(deck,w,h,1,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),0,0,1.68)
}
function laptop(type,g,surface,finish){
 const google=type==='googlebook',galaxy=type==='galaxybook',mac=!google&&!galaxy;
 const w=galaxy?356.9:google?341:312.6,h=galaxy?248:google?236:221.2,thickness=galaxy?11.9:google?15.95:15.5;
 const lid=galaxy?3.5:google?4.3:3.9,base=thickness-lid;
 const sw=galaxy?344.8:google?329.4:303.6,sh=galaxy?215.5:google?205.875:197.2;
 const y=-(h/2-12);
 const deck=child(g,0,y,0);deck.rotation.x=-pi/2;
 if(mac){
  // Contoured unibody MacBook Pro 14" base: crisp upper CNC edge + smoothly tapered lower belly.
  slab(deck,w,h,7.8,13.2,finish,0,0,-3.9,.62);
  slab(deck,w-5.6,h-5.6,3.1,12.4,finish,0,0,-9.05,1.35);
  slab(deck,w-3.6,h-3.6,.75,12.6,graphite,0,0,-7.85,.28);
  slab(deck,w-7.8,h-7.8,.65,12.1,finish,0,0,-10.75,.28);
 }else if(galaxy){
  // Ultra-thin precision-milled flat vertical anodized aluminum rail for Galaxy Book 6 Pro 16".
  slab(deck,w,h,base,9.5,finish,0,0,-base/2,.45);
  slab(deck,w-1.4,h-1.4,.8,9.2,graphite,0,0,-base+.2,.28);
  slab(deck,w-1.8,h-1.8,.65,9.0,finish,0,0,-base-.12,.25);
 }else{
  slab(deck,w,h,base,11.2,finish,0,0,-base/2,2.04);
  slab(deck,w-1.61,h-1.52,1,11,graphite,0,0,-base+.23,.4);
  slab(deck,w-1.91,h-1.85,.94,11,finish,0,0,-base-.08,.4);
 }
 keyLayout(child(deck,0,google?40:38,0),mac?'mac':galaxy?'galaxy':'google');
 const tw=galaxy?152:google?150:129,th=galaxy?98:google?95:80.6,ty=-h/2+th/2+(galaxy?12:google?7.5:9.1);
 // Low metalness etched glass trackpad so Cycles renders authentic frosted glass (no metal anisotropy).
 const trackpad=finishMat('Etched glass',galaxy?0x878c95:google?0x9498a0:0xbfc2c7,.06,.34);
 face(deck,tw+1.3,th+1.3,5.2,polished,0,ty,.032);
 face(deck,tw+.9,th+.9,5.0,gasket,0,ty,.05);
 face(deck,tw,th,4.6,trackpad,0,ty,.075);
 // Underside feet, screws & cooling vents
 const lowerZ=mac?-11.1:-base-.48;
 for(const side of [-1,1]){
  const lower=child(deck,0,0,lowerZ);lower.rotation.y=pi;
  for(const end of [-1,1]){
   const lx=side*(w*.5-(mac?24:23)),ly=end*(h*.5-(mac?21:20));
   if(google||galaxy)slab(lower,galaxy?62:54,galaxy?5.4:6.18,1.0,2.6,rubber,lx*.8,ly,.32,.26);
   else{
    disk(lower,8.8,.6,graphite,lx,ly,.15);
    disk(lower,8.2,1.35,rubber,lx,ly,.42);
    rim(lower,7.5,.28,ink,lx,ly,1.0)
   }
   for(let j=0;j<2;j++){
    const sx=side*(w*.5-12-j*w*.282),sy=end*(h*.5-11.4);
    disk(lower,1.83,.17,graphite,sx,sy,.06);
    disk(lower,1.51,.18,finish,sx,sy,.105);
    face(lower,1.34,.27,.12,ink,sx,sy,.22)
   }
  }
  for(let i=0;i<(galaxy?36:32);i++)face(lower,1.6,10.43,.79,gasket,side*(3+i*2.7),h/2-13,.071);
 }
 // Recessed front center thumb scoop
 const scoop=child(deck,0,-h/2,mac?-2.4:galaxy?-2.0:-1.14);scoop.rotation.x=pi/2;
 face(scoop,mac?60:54,mac?4.4:3.8,mac?2.1:1.8,ink,0,0,.02);
 face(scoop,mac?58:52,mac?3.8:3.2,mac?1.8:1.5,graphite,0,0,.05);
 // Speaker grilles (MacBook Pro & Galaxy Book 6 Pro 16" up-firing flanking grilles)
 if(mac||galaxy){
  const c=document.createElement('canvas');c.width=64;c.height=512;let a=c.getContext('2d');a.fillStyle='#141518';
  for(let i=0;i<12;i++)for(let j=0;j<93;j++){a.beginPath();a.arc(3+i*5.2,4+j*5.51,1.38,0,pi*2);a.fill()}
  const map=new T.CanvasTexture(c);map.anisotropy=8;
  const speaker=new T.MeshBasicMaterial({map,transparent:true});
  for(let i of [-1,1])face(deck,galaxy?14:12.2,galaxy?104:106,1,speaker,i*(galaxy?158:147.6),38,.06)
 }
 // Ports on left/right rails
 for(let side of [-1,1]){
  const rail=child(g,side*w/2,y-(mac?4.0:base/2),0);rail.rotation.y=side*pi/2;
  const ports=galaxy?(side<0?['HDMI','C','C']:['A','Audio']):google?(side<0?['HDMI','C','C']:['A','Audio']):(side<0?['Power','C','C','Audio']:['HDMI','C','SD']);
  ports.forEach((key,i)=>{
   const x=side*(h*.39-i*(galaxy?24.5:google?22.5:23.1));
   const port=child(rail,x,0,.026);
   port.name='I/O • '+key;
   if(key==='C')connector(port,0,0,.01);
   else if(key==='Audio'){
    disk(port,1.98,.092,ink,0,0,.012);rim(port,1.96,.14,polished,0,0,.1)
   }else if(key==='Power'){
    face(port,15,4.35,2.07,graphite,0,0,0);face(port,14.4,3.8,1.85,gasket,0,0,.025);
    for(let i=0;i<5;i++)disk(port,.46,.07,silver,(i-2)*1.76,0,.06)
   }else{
    const [pw,ph]=key==='SD'?[25.86,2.48]:key==='A'?[13.95,5.55]:[14.64,5.21];
    face(port,pw+.57,ph+.57,.71,polished,0,0,.032);
    face(port,pw,ph,.64,ink,0,0,.061);
    if(key!=='SD')face(port,pw-3,1.27,.23,key==='A'?silver:graphite,0,key==='A'?1.31:0,.085)
   }
  });
  if(galaxy&&side<0)disk(rail,.55,.09,diffuser,h*.39-64,0,.035);
  else if(google&&side>0)disk(rail,.86,.09,diffuser,h*.39-32.44,0,.032);
  else if(mac)face(rail,66,2.1,.9,ink,-side*24,-3.8,.083);
  if(google){
   const hinge=disk(g,4.25,48,graphite,side*w*.295,y-.78,-h/2+6);hinge.rotation.set(0,0,pi/2)
  }
 }
 // MacBook Pro single continuous recessed black clutch hinge + rear exhaust vent & flush cheeks
 if(mac){
  const barrel=disk(g,3.25,212,ink,0,y+.1,-h/2+5.0);barrel.rotation.set(0,0,pi/2);barrel.name='Hinge • Clutch barrel';
  const exhaust=child(g,0,y-1.6,-h/2+.02);exhaust.rotation.y=pi;
  face(exhaust,216,4.5,1.2,ink,0,0,.03);
  for(const s of [-1,1]){
   // Lowered flush below deck top (y - 3.6 + 3.2 = y - 0.4) so corners never poke behind Esc.
   slab(g,24,6.4,8.5,1.8,finish,s*130,y-3.6,-h/2+4.8,.7)
  }
 }
 // Galaxy Book 6 Pro single sleek recessed dark-anodized hinge bar tucked flush behind deck
 if(galaxy){
  const barrel=disk(g,2.6,232,ink,0,y-.15,-h/2+3.4);barrel.rotation.set(0,0,pi/2);barrel.name='Hinge • Samsung clutch';
  const vent=child(g,0,y-2.2,-h/2+.02);vent.rotation.y=pi;
  face(vent,228,3.2,.9,ink,0,0,.03)
 }
 const joint=child(g,0,mac?y+2.25:galaxy?y+1.85:y+lid/2+.92,mac?-h/2+5.0:galaxy?-h/2+3.4:-h/2+2.55);
 let panel=child(joint,0,h/2-1,mac?-lid/2:galaxy?-lid/2:0);
 if(mac){
  // Connect the bottom of the lid seamlessly to the clutch barrel at every angle.
  const neck=slab(joint,208,6.2,3.0,1.2,ink,0,1.0,-lid/2,.45);neck.name='Hinge • Clutch neck';
  slab(panel,w,h-1.6,lid,[12.6,12.6,7.2,7.2],finish,0,0,0,.62);
  slab(panel,w-.9,h-1.6,.35,[12.3,12.3,7.0,7.0],gasket,0,0,lid/2+.06,.12);
  slab(panel,w-1.8,h-3.2,.42,[11.9,11.9,6.6,6.6],black,0,0,lid/2+.16,.18);
  const sy=h/2-sh/2-4.4;
  display(panel,sw,sh,[4.6,4.6,.4,.4],surface(type),0,sy,lid/2+.42);
  // Iconic MacBook Pro Notch flush with the top bezel
  face(panel,35.6,6.8,[.2,.2,2.3,2.3],ink,0,sy+sh/2-3.3,lid/2+.55);
  dot(panel,0,sy+sh/2-3.3,lid/2+.62,1.55);
  dot(panel,5.6,sy+sh/2-3.3,lid/2+.63,.58);
  dot(panel,-6.8,sy+sh/2-3.3,lid/2+.63,.45);
  face(panel,165,4.2,.9,graphite,0,-h/2+3.3,lid/2+.44)
 }else if(galaxy){
  const neck=slab(joint,226,4.8,2.2,1.0,ink,0,.8,-lid/2,.35);neck.name='Hinge • Samsung neck';
  slab(panel,w,h-1.8,lid,9.5,finish,0,0,0,.45);
  slab(panel,w-1.6,h-3.4,.42,8.8,black,0,0,lid/2+.08,.16);
  const sy=h/2-sh/2-6.8;
  display(panel,sw,sh,3.2,surface(type),0,sy,lid/2+.36);
  // Centered micro 1080p webcam + dual stereo mic pinholes inside top glass bezel
  dot(panel,0,h/2-4.2,lid/2+.45,1.35);
  for(const s of [-1,1])disk(panel,.38,.08,ink,s*9,h/2-4.2,lid/2+.42)
 }else{
  slab(panel,w,h-2,lid,11,finish,0,0,0,.94);
  slab(panel,w-1.82,h-3.85,.51,10.4,black,0,0,lid/2,.22);
  const sy=h/2-sh/2-10.1;
  display(panel,sw,sh,4.1,surface(type),0,sy,lid/2+.31);
  slab(panel,46.6,7.24,3.14,3.4,finish,0,h/2-2,0,.88);
  face(panel,42.4,6.1,2.7,ink,0,h/2-4.34,lid/2+.34);
  dot(panel,0,h/2-4.3,lid/2+.48,2.21);dot(panel,-8,h/2-4.3,lid/2+.48,.87);
  face(panel,18.6,6,.45,graphite,w/2-18,-h/2+7,lid/2+.52)
 }
 return {width:w*1.04,height:h*1.27,pose:v=>{joint.rotation.x=pi/2-(mac?1.82:1.77)*v;g.position.y=h*.23*(1-v)}}
}
function largeScreen(type,g,surface,finish){
 const tv=type==='tv',w=tv?1237.9:623,h=tv?708.8:362,d=tv?24.9:31;
 const a=tv?1210:596,b=a*9/16,top=tv?17.3:58;
 slab(g,w,h,d,tv?1.6:8,tv?graphite:finish,0,top,0,tv?.84:2.08);
 slab(g,w-3,h-3,1.3,tv?1:7,ink,0,top,d/2,.27);
 display(g,a,b,tv?.8:1.6,surface(type),0,top,d/2+.75);
 if(tv){
  const walnut=finishMat('Walnut',0x946749,.04,.5);
  const rear=child(g,0,top,-d/2);rear.rotation.y=pi;
  slab(rear,w-32,h-32,2.6,3,gasket,0,0,.32,.78);
  for(const side of [-1,1]){
   for(const sy of [-1,1]){disk(rear,8.35,1.3,graphite,side*100,sy*100,1.73);disk(rear,4.67,1.63,ink,side*100,sy*100,1.81)}
   for(let i=0;i<34;i++)face(rear,3.14,22,1.55,ink,side*(135+i*10),h/2-35,1.66)
  }
  // Recessed shadow gap between walnut frame and matte display panel
  for(let sign of [-1,1]){
   slab(g,w,9.5,26,1,walnut,0,top+sign*(h/2-4.75),1.2);
   face(g,w-19,2.1,.4,ink,0,top+sign*(h/2-10.2),d/2+.68);
   const sideTrim=slab(g,h-18,9.5,26,1,walnut,sign*(w/2-4.75),top,1.2);sideTrim.rotation.z=pi/2;
   face(g,2.1,h-19,.4,ink,sign*(w/2-10.2),top,d/2+.68);
   // Subtle mitered corner seam lines
   for(const sy of [-1,1]){
    const seam=face(g,12.5,.7,.2,ink,sign*(w/2-4.7),top+sy*(h/2-4.7),d/2+.68);
    seam.rotation.z=sign*sy*pi/4
   }
   slab(g,16,40,19,1,graphite,sign*402,-352,-9);
   slab(g,16,6.1,227.8,1,graphite,sign*402,-368,0)
  }
  slab(g,55,7,9,1,ink,543,top-h/2,4.7)
 }else{
  dot(g,0,top+h/2-6.64,d/2+1.5,3.54);
  slab(g,138,237,14,6,finish,0,-110,-54,2);
  // Authentic oval cable pass-through cutout on the Studio Display L-stand arm
  face(g,38,44,19,polished,0,-128,-46.8);
  face(g,34,40,17,ink,0,-128,-46.5);
  slab(g,151,10.5,168,5,finish,0,-233,5,2.2);
  let hinge=disk(g,15,140,graphite,0,3,-30);hinge.rotation.set(0,0,pi/2);
  let back=child(g,0,top,-d/2);back.rotation.y=pi;
  for(let i=0;i<4;i++)connector(back,146+i*22,-103,.11);
  const lip=child(g,0,top-h/2,0);lip.rotation.x=pi/2;
  for(const sign of [-1,1]){
   for(let j=0;j<39;j++)face(lip,1.86,13,.83,gasket,sign*(119+j*4.12),0,.073);
   const joint=child(g,sign*70,3,-30);joint.rotation.y=sign*pi/2;
   rim(joint,13.71,.71,polished,0,0,.04);disk(joint,12.81,.61,finish,0,0,.13)
  }
  for(let i=0;i<52;i++)face(back,4,1.8,.9,graphite,(i-25.5)*9,171,.11)
 }
 return {width:w,height:tv?743.4:478}
}
const finishes={watchG:0xb8b8b2,phone:0x9ca8bb,watchS:0xb8ab96,watchR:0x98a0ac,laptop:0xb4b6bb,googlebook:0x9498a0,galaxybook:0x8e939c,flip:0xe6b1b8,fold:0xb2aeca,ultra:0x5a5c64,iphoneFold:0xe2e1db,tri:0x606269};
export function hardware(type,parent,surface){
 const root=child(parent),container=child(root),body=child(container);
 const finish=mat(finishes[type]||0xa4a9ac,.78,.32),strap=mat(0xeeeeee,.025,.69);
 finish.userData.role=type==='iphoneFold'||type==='watchS'||type==='watchG'?'Satin titanium':'Anodized alloy';
 strap.userData.role=type==='watchS'?'Woven nylon':'Fluoroelastomer';
 const isLaptop=['laptop','googlebook','galaxybook'].includes(type),isWatch=type.startsWith('watch');
 const model=['monitor','tv'].includes(type)?largeScreen(type,body,surface,finish):isLaptop?laptop(type,body,surface,finish):isWatch?watch(type,body,surface,finish,strap):books[type]?fold(type,body,surface,finish):phone(type,body,surface,finish);
 const unit=isLaptop?4.8/model.width:4/model.height;
 container.scale.setScalar(unit);
 return {root,body,width:model.width*unit,height:model.height*unit,pose:model.pose||(()=>{}),
  style(p){
   finish.color.set(p.factory===false?p.metal:finishes[type]||0xa4a9ac);
   strap.color.set(p.factory===false?p.strap:type==='watchS'?0xff680d:type==='watchG'?0x777d54:0x8391a9)
  }}
}

