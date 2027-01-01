from pathlib import Path
import bpy,sys,math,time,json
import numpy as np
from math import radians,sin,cos,pi
from mathutils import Quaternion
root=Path(__file__).resolve().parents[2]/'Blender'
base=root/'Studio 2'/'Modeli'
out=root/'Showreel'
out.mkdir(exist_ok=True)
args=sys.argv[sys.argv.index('--')+1:]
proof='proof' in args
# 1:1 transparent film plates for the 1920 x 1080 edit. Per shot width and height in pixels.
shots={
 'laptop':(60,1192,880,34,10,26,19,0),
 'googlebook':(60,1192,880,-37,-11,25,18,0),
 'flip':(62,740,880,25,-13,-5,2,-3),
 'fold':(62,1136,860,-9,9,7,3,2),
 'ultra':(58,904,854,7,-9,8,2,-4),
 'tri':(68,1168,834,-13,7,5,4,0),
 'watchS':(64,880,840,-67,16,16,-7,-13),
 'watchR':(64,880,840,58,-33,-9,12,10),
 'phone':(60,686,864,165,350,6,-3,-5),
 'tablet':(44,802,854,-26,13,9,1,-7),
 'wide':(44,1144,816,31,-7,7,-2,4),
 'monitor':(44,1112,844,37,-9,9,2,0),
 'tv':(44,1196,770,-29,7,7,0,0),
 'web':(38,1140,794,-18,6,6,1,-3),
 'pair':(34,1012,840,0,0,0,0,0),
 'duo':(34,1012,840,0,0,0,0,0),
 'family':(56,1168,858,0,0,0,0,0)
}
(out/'shots.json').write_text(json.dumps(shots))
def axis(x,y,z):
 return Quaternion((0,0,1),radians(z))@Quaternion((0,1,0),radians(y))@Quaternion((1,0,0),radians(x))
def ease(t):return .5-.5*cos(pi*min(1,max(0,t)))
def complete_image(path):
 if not path.is_file() or path.stat().st_size < 128:return False
 with path.open('rb') as f:
  f.seek(-8,2)
  return f.read(4)==b'IEND'

def build(k):
 n,w,h,ay,by,ax,bx,bank=shots[k]
 folder=out/('Checks2' if proof else 'Layers')/k
 folder.mkdir(exist_ok=True,parents=True)
 indices=sorted({0,n//4,n//2,n-1}) if proof else range(n)
 if all(complete_image(folder/('%03d.png'%i)) for i in indices):return
 bpy.ops.wm.open_mainfile(filepath=str(next(base.glob(k+' *.blend'))),load_ui=False)
 sc=bpy.context.scene
 group=k in ('family','duo','pair')
 book=k in ('laptop','googlebook')
 fold=k in ('flip','fold','ultra','tri')
 for ob in sc.objects:
  if ob.type=='EMPTY' and not ob.parent and not group:
   obj=ob
   obj.animation_data_clear()
   obj.scale=(1,1,1)
   obj.location=(0,0,0)
 sc.render.resolution_percentage=100
 sc.render.resolution_x=w if not proof else w//2
 sc.render.resolution_y=h if not proof else h//2
 sc.render.film_transparent=True
 sc.render.image_settings.color_mode='RGBA'
 sc.render.image_settings.compression=11
 sc.render.use_persistent_data=True
 sc.cycles.use_light_tree=False
 sc.cycles.max_bounces=4
 sc.cycles.glossy_bounces=2
 sc.cycles.diffuse_bounces=1
 sc.cycles.samples=6 if proof else 12
 sc.cycles.use_adaptive_sampling=False
 sc.cycles.use_denoising=True
 sc.cycles.denoising_quality='FAST'
 sc.cycles.denoising_prefilter='NONE'
 sc.cycles.denoising_use_gpu=True
 sc.cycles.use_animated_seed=False
 sc.render.filter_size=1.28
 sc.render.threads=12
 sweep=bpy.data.objects['Continuous studio sweep']
 sweep.visible_camera=False
 sweep.location.y=-1.1
 cam=sc.camera
 dist=cam.location.z
 # Update the image sequence independently of the lid/hinge motion.
 sources=[]
 for material in bpy.data.materials:
  if not material.name.startswith('OLED'):continue
  tex=next(x for x in material.node_tree.nodes if x.type=='TEX_IMAGE')
  key=tex.image.name.split(' • ')[1]
  art=out/'Art'/(key+'-001.png')
  if not (out/'Art'/(key+'-060.png')).exists():raise RuntimeError('Missing artwork: '+key)
  src=bpy.data.images.load(str(art),check_existing=False)
  src.source='SEQUENCE'
  tex.image=src
  u=tex.image_user
  u.frame_duration=121;u.frame_start=1;u.use_auto_refresh=True
  sources.append(u)
 assert len(sources)>0
 def pose(i):
  t=i/(n-1)
  a=ease(t)
  r=min(1,max(0,(t-.07)/.81))
  s=ease(r)
  f=1+119*(.12+.70*r if book else .05+.35*r if fold else .27+.64*t if group else t)
  for u in sources:
   u.frame_offset=round(t*59)-int(f)+1
  sc.frame_set(int(f),subframe=f-int(f))
  if not group:
   pitch=ax+(bx-ax)*a
   yaw=ay+(by-ay)*a
   if fold and k!='flip':yaw-=sin(pi*s)*(32 if k!='tri' else 17)
   if k=='flip':pitch-=19*sin(pi*s);yaw+=27*sin(pi*s)
   obj.rotation_quaternion=axis(pitch,yaw,bank*(1-a))
   bpy.context.view_layer.update()
 # Use the projected 3D bounds to track the hinge without any perspective warping.
 objects=[m for m in sc.objects if m.type=='MESH' and m!=sweep]
 bounds=[]
 for i in range(n):
  pose(i)
  if i==0:
   corners=np.array([[list(v)+[1] for v in m.bound_box] for m in objects])
  mats=np.array([list(map(list,m.matrix_world)) for m in objects])
  xyz=(mats@corners.transpose(0,2,1)).transpose(0,2,1).reshape(-1,4)
  xy=xyz[:,:2]/(dist-xyz[:,2:3])
  bounds.append(np.r_[xy.min(axis=0),xy.max(axis=0)])
 bb=np.array(bounds)
 center=(bb[:,:2]+bb[:,2:])*.5
 # Retain gentle motion, but avoid the sudden change in silhouette at edge-on poses.
 for _ in range(5):center=np.array([np.mean(np.pad(center,((3,3),(0,0)),mode='edge')[j:j+7],axis=0) for j in range(n)])
 if group:center[:]=center.mean(axis=0)
 elif k in ('phone','watchR','watchS'):center=.36*center+.64*center.mean(axis=0)
 half=np.maximum(center-bb[:,:2],bb[:,2:]-center)
 size=2*max((half[:,0]*h/w).max(),half[:,1].max())*1.053
 # Stacked watch bands and lids have conservative axis-aligned bounding boxes.
 cam.data.lens=24/size
 for i in indices:
  dst=folder/('%03d.png'%i)
  if complete_image(dst):continue
  pose(i)
  cam.data.shift_x=center[i,0]/size
  cam.data.shift_y=center[i,1]/size
  sc.render.filepath=str(dst)
  start=time.monotonic()
  bpy.ops.render.render(write_still=True)
  print('REEL',k,i+1,'/',n,round(time.monotonic()-start,2),flush=True)
for k in shots:
 if k in args or 'all' in args:build(k)
print('COMPLETE',flush=True)

