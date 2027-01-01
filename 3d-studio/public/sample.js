// Original demo UI. Render it at the texture's aspect ratio, including the cover displays.
export function sample(c,key,frame){
 const {width:w,height:h}=c.canvas;
 const t=Math.min(1,frame/90),r=w/h,watch=key.startsWith('watch'),compact=key==='flipCover';
 const sans='"Segoe UI", Arial',white='#f6fafb',green='#ccff65',muted='#a3afbf';
 function txt(value,x,y,size,color=white,weight=600,align='left'){
  c.fillStyle=color;c.textAlign=align;c.font=weight+' '+size+'px '+sans;c.fillText(value,x,y)
 }
 function rect(x,y,a,b,rad,color){
  c.fillStyle=color;c.beginPath();c.roundRect(x,y,a,b,rad);c.fill()
 }
 function arc(x,y,r,width,start,end,color){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,r,start,end);c.stroke()
 }
 function route(x,y,a,b){
  c.save();c.beginPath();c.roundRect(x,y,a,b,24);c.clip();c.translate(x,y);
  c.fillStyle='#142f31';c.fillRect(0,0,a,b);
  c.scale(a/600,b/400);
  for(let i=-16;i<52;i++){
   c.beginPath();for(let x=0;x<640;x+=5)c.lineTo(x,i*13+62*Math.sin(x/110+i/6)+36*Math.cos(x/57+i/12)+11*Math.sin(x/21-i/4));c.strokeStyle=i%6===0?'#37716d':'#255254';c.lineWidth=1.2;c.stroke()
  }
  const pts=[[86,290],[149,205],[212,222],[283,162],[256,108],[339,49],[391,77],[426,160],[522,197],[480,278],[404,320],[323,273],[246,328],[153,330],[86,290]];
  let progress=(.38+.62*t)*(pts.length-1),k=Math.min(Math.floor(progress),pts.length-2),f=progress-k;
  let end=pts[k].map((p,i)=>p*(1-f)+pts[k+1][i]*f);
  c.lineCap=c.lineJoin='round';
  for(let i=0;i<2;i++){
   c.beginPath();for(let j=0;j<=(i?k:pts.length-1);j++)c.lineTo(...pts[j]);if(i)c.lineTo(...end);
   c.strokeStyle=i?green:'#97b5af';c.lineWidth=i?8:4;c.stroke()
  }
  arc(...end,13,6,0,Math.PI*2,white);c.restore()
 }
 c.save();c.fillStyle='#090f15';c.fillRect(0,0,w,h);
 if(watch||compact){
  c.scale(w/600,w/600);let y=compact?271:300/r;
  c.lineCap='round';
  for(let i=0;i<2;i++){
   const radius=(compact?208:256)-i*35;
   arc(300,y,radius,23,.71*Math.PI,2.29*Math.PI,'#19252c');
   arc(300,y,radius,23,.71*Math.PI,(1.69+t*.54-i*.32)*Math.PI,i?'#68dcf1':green)
  }
  txt('TEK',300,y-63,30,green,700,'center');txt('5,24',300,y+36,104,white,650,'center');txt('km',300,y+93,37,muted,500,'center');
  if(!compact)txt('26:12',300,y+191,47,white,600,'center');
  c.restore();return
 }
 const wide=r>1.17,scale=wide?w/1280:w/640,h0=h/scale;c.scale(scale,scale);
 if(wide){
  const k=Math.min(1,h0/846);c.scale(1,k);
  txt('S L E D',59,85,29,green,750);txt('Pregled',324,85,22);txt('Aktivnosti',483,85,22,muted);txt('Cilji',656,85,22,muted);
  rect(1068,51,149,48,24,green);txt('+  Nov tek',1142,83,21,'#12202b',650,'center');
  rect(56,126,1164,1,0,'#2e3740');txt('Jutranji tek',57,209,46);txt('Ljubljana   /   danes ob 07:25',59,252,22,muted,400);
  route(56,298,690,476);
  rect(773,298,447,476,24,'#131d26');txt('RAZDALJA',812,364,19,muted);
  txt('5,24 km',810,437,62);txt('26:12     /     5:00 min/km',813,484,24,green);
  const a=[.55,.65,.38,.77,.71,.89,.56,.45,.69,.88,1,.75,.9,.61,.66,.42,.71,.6,.51,.28];
  for(let i=0;i<a.length;i++){let b=a[i]*157;rect(814+18.6*i,712-b,11,b,5,i<9+t*11?green:'#304048')}
  txt('0 km',813,750,18,muted);txt('5,24 km',1178,750,18,muted,500,'right')
 }else{
  const k=Math.min(1,h0/800);c.scale(1,k);let H=h0/k;
  txt('S L E D',41,106,29,green,740);txt('DANES',593,106,22,muted,600,'right');
  txt('5,24 km',37,226,86);txt('26:12    /    5:00 min/km',41,287,29,muted);
  const b=Math.min(548,H-469);route(39,339,562,b);
  txt('Vzpon',42,419+b,31,muted,500);txt('128 m',599,419+b,35,white,650,'right');
  if(H>1180){
   for(let i=0;i<40;i++){let a=42+Math.sin(i*.35)*16+Math.sin(i*.64)*9+Math.exp(-((i-24)**2)/20)*75;
    rect(43+14*i,H-166-a,9,a,4,i<19+t*21?green:'#354750')}
   txt('0 km',41,H-118,21,muted);txt('5,24 km',599,H-118,21,muted,500,'right')
  }
 }
 c.restore()
}
