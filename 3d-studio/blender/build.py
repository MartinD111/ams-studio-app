"""Build editable Cycles scenes from AMS mesh, UV, screen and motion data."""
import bpy, sys, json, math, os, time
from pathlib import Path
from mathutils import Vector, Quaternion
from math import pi, sin, cos, radians

root=Path(sys.argv[sys.argv.index('--')+1]).resolve()
cfg=json.loads((root/'scene.json').read_text(encoding='utf-8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='AMS • '+cfg['type']
engine=cfg.get('engine','cycles')
if engine=='eevee':
 sc.render.engine='BLENDER_EEVEE'
 if hasattr(sc.eevee,'taa_render_samples'):
  sc.eevee.taa_render_samples=8 if cfg.get('samples',16)<=6 else 24
 if hasattr(sc.eevee,'use_raytracing'):
  sc.eevee.use_raytracing=True
 if hasattr(sc.eevee,'use_shadows'):
  sc.eevee.use_shadows=True
else:
 sc.render.engine='CYCLES'
 sc.cycles.samples=cfg.get('samples',16)
 sc.cycles.use_denoising=True
 sc.cycles.use_adaptive_sampling=True
 sc.cycles.adaptive_min_samples=3 if sc.cycles.samples<32 else 6
 sc.cycles.adaptive_threshold=.05 if sc.cycles.samples<32 else .028
 sc.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
 sc.cycles.max_bounces=5
 sc.cycles.diffuse_bounces=2
 sc.cycles.glossy_bounces=3
 sc.cycles.transparent_max_bounces=6
 sc.cycles.sample_clamp_indirect=3.0
 sc.cycles.use_light_tree=True
 if sc.cycles.samples in (5,12):
  sc.cycles.use_light_tree=False
  sc.cycles.use_adaptive_sampling=False
  sc.cycles.max_bounces=4
  sc.cycles.diffuse_bounces=1
  sc.cycles.glossy_bounces=2
  sc.cycles.denoising_quality='FAST'
  sc.cycles.denoising_prefilter='NONE'
  sc.cycles.denoising_use_gpu='CPU' not in sys.argv
 sc.cycles.use_animated_seed=False
sc.render.filter_size=1.22
sc.render.use_persistent_data=True
if cfg.get('motionBlur',True) and cfg.get('frames',1)>1:
 sc.render.use_motion_blur=True
 sc.render.motion_blur_shutter=.45
sc.render.fps=30
sc.frame_start=1
sc.frame_end=cfg['frames']
sc.render.resolution_x,sc.render.resolution_y=((1080,1920) if cfg['vert'] else (1920,1080))
sc.render.resolution_percentage=cfg.get('percent',100)
sc.render.image_settings.file_format='PNG'
alpha=cfg.get('alpha',False)
sc.render.image_settings.color_mode='RGBA' if alpha else 'RGB'
sc.render.image_settings.compression=15
sc.render.use_file_extension=True
sc.render.filepath=str(root/'frames'/'AMS-')
sc.view_settings.view_transform='Khronos PBR Neutral'
sc.view_settings.exposure=0
sc.render.film_transparent=alpha
sc.render.threads_mode='FIXED'
sc.render.threads=min(14,os.cpu_count() or 8)
sc.world=bpy.data.worlds.new('Studio • Dusk')
sc.world.use_nodes=True
world=sc.world.node_tree.nodes.get('Background')
lighting=cfg.get('lighting','studio')
world_presets={
 'studio':((.51,.59,.78,1),.26),
 'keynote':((.34,.42,.62,1),.08),
 'daylight':((.95,.96,1.,1),.65),
 'neon':((.12,.18,.34,1),.10),
 'titanium':((.68,.72,.78,1),.18),
}
world.inputs[0].default_value,world.inputs[1].default_value=world_presets.get(lighting,world_presets['studio'])
def collection(name):
 c=bpy.data.collections.new(name)
 sc.collection.children.link(c)
 return c
stage=collection('01 • Softboxes & sweep')
hardware=collection('02 • Device')
graphics=collection('03 • Graphics')
def put(name,data,parent=None,coll=hardware):
 obj=bpy.data.objects.new(name,data)
 coll.objects.link(obj)
 if parent:obj.parent=parent
 return obj

def shader(name):
 m=bpy.data.materials.new(name)
 m.use_nodes=True
 m.node_tree.nodes.clear()
 return m
def node(m,t,x,y=0):
 n=m.node_tree.nodes.new('ShaderNode'+t)
 n.location=x,y
 return n
def wire(m,a,src,b,dest):
 m.node_tree.links.new(a.outputs[src],b.inputs[dest])
def finish(m,n):
 out=node(m,'OutputMaterial',580)
 wire(m,n,0,out,0)
 return m
def setval(n,**kw):
 for k,v in kw.items():n.inputs[k.replace('_',' ')].default_value=v
def simple(name,col,metal=0,rough=.4):
 m=shader(name)
 n=node(m,'BsdfPrincipled',200)
 setval(n,Base_Color=(*col,1),Metallic=metal,Roughness=rough)
 finish(m,n)
 return m,n
def tex(m,key):
 # Sequence paths are relative to the project folder. Static art is packed.
 seq=key in cfg['sequences']
 fn=root/(key+('_00001.png' if seq else '.png'))
 src=bpy.data.images.load(str(fn),check_existing=True)
 src.name='AMS • '+key
 t=node(m,'TexImage',-800,150)
 t.image=src
 t.interpolation='Linear'
 if seq:
  src.source='SEQUENCE'
  t.image_user.use_auto_refresh=True
  t.image_user.frame_duration=sc.frame_end
  t.image_user.frame_start=1
 else:src.pack()
 return t

def display(key):
 m=shader('OLED + optical glass • '+key)
 t=tex(m,key)
 # The emitted pixels stay sharp. Keep screen illumination out of diffuse sampling.
 emit=node(m,'Emission',-300,200)
 wire(m,t,'Color',emit,'Color')
 lp=node(m,'LightPath',-790,-210)
 strength=node(m,'Math',-500,-90)
 strength.operation='SUBTRACT'
 strength.inputs[0].default_value=1.09
 wire(m,lp,'Is Diffuse Ray',strength,1)
 wire(m,strength,0,emit,'Strength')
 coat=node(m,'BsdfAnisotropic',-300,-35)
 setval(coat,Color=(.95,.985,1,1),Roughness=.093)
 f=node(m,'Fresnel',-260,-320)
 f.inputs['IOR'].default_value=1.51
 gain=node(m,'Math',-33,-270)
 gain.operation='MULTIPLY'
 gain.inputs[1].default_value=cfg['glass']
 wire(m,f,0,gain,0)
 mix=node(m,'MixShader',230)
 wire(m,gain,0,mix,0)
 wire(m,emit,0,mix,1)
 wire(m,coat,0,mix,2)
 m.cycles.emission_sampling='NONE'
 return finish(m,mix)
def printmat(key):
 m=shader('Graphic • '+key)
 t=tex(m,key)
 a=node(m,'BsdfTransparent',-130,-100)
 b=node(m,'Emission',-130,90)
 wire(m,t,'Color',b,'Color')
 n=node(m,'MixShader',240)
 wire(m,t,'Alpha',n,0)
 wire(m,a,0,n,1)
 wire(m,b,0,n,2)
 m.cycles.emission_sampling='NONE'
 return finish(m,n)
def material(info):
 if info.get('screen'):return display(info['screen'])
 if info.get('print'):return printmat(info['print'])
 rgb=info['rgb']
 metal=info['metal']
 rough=info['rough']
 polished=rough<.2
 dark=max(rgb)<.026
 fabric=info['fabric']
 role=info.get('role')
 if role=='Sapphire':
  m=shader('Sapphire • dielectric cover')
  coat=node(m,'BsdfAnisotropic',-180,150)
  setval(coat,Color=(.66,.83,1,1),Roughness=.055)
  clear=node(m,'BsdfTransparent',-180,0)
  fresnel=node(m,'Fresnel',-440,-150)
  fresnel.inputs[0].default_value=1.36
  mix=node(m,'MixShader',230)
  wire(m,fresnel,0,mix,0)
  wire(m,clear,0,mix,1)
  wire(m,coat,0,mix,2)
  return finish(m,mix)
 name='Woven nylon' if fabric else 'Lens • Sapphire' if polished and dark else 'Polished rim' if polished else 'Graphite' if dark else 'Satin alloy' if metal>.55 else 'Elastomer'
 m,n=simple(role or name,rgb,metal,rough)
 if role in ('AR glass','Rear element'):
  setval(n,Metallic=.28,IOR=1.73,Thin_Film_Thickness=405 if role=='AR glass' else 580,Thin_Film_IOR=1.34,Coat_Weight=.22,Coat_Roughness=.055)
  return m
 if role=='Aperture':
  setval(n,Specular_IOR_Level=.045)
  return m
 if role=='Ceramic back':
  setval(n,Coat_Weight=.36,Coat_IOR=1.48,Coat_Roughness=.205)
 if role=='Diffuser':setval(n,Subsurface_Weight=.14,Subsurface_Scale=.03)
 if role=='Gasket':setval(n,Specular_IOR_Level=.22)
 if role=='Etched glass':
  setval(n,Metallic=.05,IOR=1.5,Coat_Weight=.35,Coat_Roughness=.16)
  coord=node(m,'TexCoord',-1200,-130)
  scale=node(m,'VectorMath',-990,-130)
  scale.operation='MULTIPLY'
  scale.inputs[1].default_value=(9.5,9.5,9.5)
  wire(m,coord,'Object',scale,0)
  noise=node(m,'TexNoise',-776,-130)
  setval(noise,Scale=1.,Detail=2.,Roughness=.55)
  wire(m,scale,0,noise,'Vector')
  bump=node(m,'Bump',-100,-385)
  setval(bump,Strength=.05,Distance=.00018)
  wire(m,noise,'Fac',bump,'Height')
  wire(m,bump,0,n,'Normal')
  return m
 if role=='Polished titanium':
  setval(n,Metallic=.98,Roughness=.11,Anisotropic=.08,Coat_Weight=.10,Coat_Roughness=.06)
  return m
 if role=='Anodized black':
  setval(n,Metallic=.55,Roughness=.34,Coat_Weight=.06,Coat_Roughness=.22)
  coord=node(m,'TexCoord',-1200,-130)
  scale=node(m,'VectorMath',-990,-130)
  scale.operation='MULTIPLY'
  scale.inputs[1].default_value=(6.5,6.5,6.5)
  wire(m,coord,'Object',scale,0)
  noise=node(m,'TexNoise',-776,-130)
  setval(noise,Scale=1.,Detail=2.,Roughness=.56)
  wire(m,scale,0,noise,'Vector')
  bump=node(m,'Bump',-100,-385)
  setval(bump,Strength=.09,Distance=.00022)
  wire(m,noise,'Fac',bump,'Height')
  wire(m,bump,0,n,'Normal')
  return m
 if role=='Fluoroelastomer':
  setval(n,Specular_IOR_Level=.30,Subsurface_Weight=.035,Subsurface_Scale=.008)
 if role=='Keycaps':
  setval(n,Coat_Weight=.08,Coat_Roughness=.28)
 if dark and rough<.32:
  setval(n,Coat_Weight=.7,Coat_Roughness=.062,Coat_IOR=1.54)
 if metal>.5 and not dark:
  setval(n,Anisotropic=.34 if not polished else .13,Coat_Weight=.14,Coat_Roughness=.15)
 if role=='Walnut' or fabric:
  coord=node(m,'TexCoord',-1410,-10)
  if fabric:
   grain=node(m,'Math',-660,-115)
   grain.operation='MULTIPLY'
   for i in range(2):
    rotate=node(m,'VectorRotate',-1190,-490*i)
    rotate.rotation_type='Z_AXIS'
    rotate.inputs['Angle'].default_value=.84 if i else -.84
    wire(m,coord,'Object',rotate,'Vector')
    wave=node(m,'TexWave',-930,-490*i)
    setval(wave,Scale=1.55,Distortion=.31,Detail=2.)
    wire(m,rotate,'Vector',wave,'Vector')
    wire(m,wave,'Fac',grain,i)
   setval(n,Sheen_Weight=.48,Sheen_Roughness=.52)
  else:
   scale=node(m,'VectorMath',-1090,30)
   scale.operation='MULTIPLY'
   scale.inputs[1].default_value=(.014,.51,.43)
   wire(m,coord,'Object',scale,0)
   grain=node(m,'TexNoise',-830,30)
   setval(grain,Scale=1.,Detail=4.,Roughness=.56,Distortion=.51)
   wire(m,scale,0,grain,'Vector')
   setval(n,Coat_Weight=.18,Coat_Roughness=.37)
  tint=node(m,'ValToRGB',-440,70)
  tint.color_ramp.elements[0].position=.15
  tint.color_ramp.elements[0].color=(*rgb,1) if fabric else (.094,.029,.012,1)
  tint.color_ramp.elements[1].position=.77
  tint.color_ramp.elements[1].color=(*(c*.69 for c in rgb),1) if fabric else (.44,.21,.091,1)
  wire(m,grain,0,tint,0)
  wire(m,tint,0,n,'Base Color')
  bump=node(m,'Bump',-190,-250)
  setval(bump,Strength=.43,Distance=.0016)
  wire(m,grain,0,bump,'Height')
  wire(m,bump,0,n,'Normal')
  return m
 if role in ('Satin titanium','Anodized alloy','Ceramic back','Fluoroelastomer','Keycaps'):
  # Use local millimetres, independent of the model's dimensions and framing.
  coord=node(m,'TexCoord',-1200,-130)
  scale=node(m,'VectorMath',-990,-130)
  scale.operation='MULTIPLY'
  scale.inputs[1].default_value=(1.15,8.,8.) if role=='Satin titanium' else (8.,8.,8.) if role=='Keycaps' else (5.4,5.4,5.4)
  wire(m,coord,'Object',scale,0)
  noise=node(m,'TexNoise',-776,-130)
  setval(noise,Scale=1.,Detail=2.,Roughness=.56)
  wire(m,scale,0,noise,'Vector')
  rough_map=node(m,'MapRange',-450,-110)
  rough_map.inputs[3].default_value=rough-.06
  rough_map.inputs[4].default_value=rough+.078
  wire(m,noise,'Fac',rough_map,0)
  wire(m,rough_map,0,n,'Roughness')
  bump=node(m,'Bump',-100,-385)
  setval(bump,Strength=.10 if role=='Keycaps' else .21,Distance=.00029)
  wire(m,noise,'Fac',bump,'Height')
  wire(m,bump,0,n,'Normal')
  return m
 if metal>.48 and not polished:
  noise=node(m,'TexNoise',-490,-170)
  setval(noise,Scale=310.,Detail=2.,Roughness=.63)
  bump=node(m,'Bump',-165,-190)
  setval(bump,Strength=.12,Distance=.00065)
  wire(m,noise,'Fac',bump,'Height')
  wire(m,bump,0,n,'Normal')
 return m
mats={int(i):material(m) for i,m in cfg['mats'].items()}
def triples(flat):
 return list(zip(flat[::3],flat[1::3],flat[2::3]))
geo_cache={}
def geometry(index,mat,flex):
 key=(index,mat)
 if key in geo_cache:return geo_cache[key]
 info=cfg['geos'][str(index)]
 indices=info['i'] if info['i'] is not None else list(range(len(info['p'])//3))
 mesh=bpy.data.meshes.new(mats[mat].name)
 mesh.from_pydata(triples(info['p']),[],triples(indices))
 mesh.materials.append(mats[mat])
 if info['uv']:
  uv=mesh.uv_layers.new(name='Screen UV')
  a=info['uv']
  uv.data.foreach_set('uv',[x for i in indices for x in (a[2*i],a[2*i+1])])
 mesh.update()
 if flex or info['normal']:
  mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
 if not flex and info['normal']:
  mesh.normals_split_custom_set_from_vertices(triples(info['normal']))
 geo_cache[key]=mesh
 return mesh
objects=[]
for index,entry in enumerate(cfg['nodes']):
 parent=objects[entry['parent']] if entry['parent']>=0 else None
 mesh=geometry(entry['geo'],entry['mat'],'bends' in entry) if 'geo' in entry else None
 name=entry['name']
 if name=='Mesh':name=mesh.materials[0].name
 obj=put(name,mesh,parent)
 objects.append(obj)
 obj.rotation_mode='QUATERNION'
 if name.startswith('Callout ') or (parent and parent.name.startswith('Callout ')):
  obj.visible_shadow=False
  obj.visible_diffuse=False
  obj.visible_glossy=False
 if not mesh:obj.empty_display_size=.09 if parent is None else .02
 prev=None
 for f,trs in enumerate(entry['track'],1):
  obj.location=trs[:3]
  q=Quaternion((trs[6],*trs[3:6]))
  if prev and q.dot(prev)<0:q.negate()
  prev=q
  obj.rotation_quaternion=q
  obj.scale=trs[7:]
  if len(entry['track'])>1:
   for prop in ['location','rotation_quaternion','scale']:obj.keyframe_insert(data_path=prop,frame=f)
 if 'bends' in entry and len(entry['bends'])>1:
  blocks={}
  for f,coords in enumerate(entry['bends'],1):
   k=tuple(coords)
   if k not in blocks:
    sk=obj.shape_key_add(name='Fold %03d'%len(blocks),from_mix=False)
    mesh.shape_keys.use_relative=False
    sk.interpolation='KEY_LINEAR'
    sk.data.foreach_set('co',coords)
    blocks[k]=sk.frame
   mesh.shape_keys.eval_time=blocks[k]
   mesh.shape_keys.keyframe_insert(data_path='eval_time',frame=f)
sc.frame_set(1)
def aim(obj,target):
 obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def softbox(name,xyz,size,power,color,at=(0,0,0)):
 light=bpy.data.lights.new(name,'AREA')
 light.shape='RECTANGLE'
 light.size,light.size_y=size
 light.energy=power
 light.color=color
 obj=put(name,light,coll=stage)
 x,y,z=xyz
 a=radians(cfg['light'])
 obj.location=(cos(a)*x+sin(a)*z,y,cos(a)*z-sin(a)*x)
 aim(obj,at)
 return obj
if lighting=='keynote':
 softbox('01 • Key  /  crisp',(-4.1,6.2,3.4),(4.2,3.6),680,(1,.97,.92))
 softbox('02 • Cool edge',(5.6,1.4,1.2),(.9,7.0),420,(.65,.82,1))
 softbox('03 • Strong rim',(-2.8,4.2,-3.8),(6.4,.62),860,(.78,.88,1))
 softbox('04 • Subtle fill',(-5.4,-.2,1.6),(.55,4.8),75,(1,.94,.88))
 softbox('05 • Top blade',(0,7.2,-.6),(4.6,.95),280,(1,1,1))
 softbox('06 • Glass glint',(2.2,4.6,6.0),(1.8,.6),95,(1,1,1))
elif lighting=='daylight':
 softbox('01 • Window key',(-5.0,5.6,4.2),(7.8,6.2),560,(1,.98,.95))
 softbox('02 • Soft bounce',(6.0,1.6,2.2),(4.0,6.5),340,(.94,.97,1))
 softbox('03 • Back hair',(-2.6,4.5,-3.8),(6.8,1.8),380,(.96,.98,1))
 softbox('04 • Warm card',(-5.2,-.2,2.0),(2.2,5.6),220,(1,.96,.90))
 softbox('05 • Skylight',(0,7.8,0),(8.0,5.5),460,(1,1,1))
 softbox('06 • Front fill',(2.2,3.8,6.4),(4.2,2.2),140,(1,1,1))
elif lighting=='neon':
 softbox('01 • Cyan strip',(-5.2,2.4,2.2),(1.1,6.8),580,(.18,.92,1))
 softbox('02 • Lime strip',(5.4,1.6,1.6),(1.1,6.8),520,(.72,1,.32))
 softbox('03 • Deep rim',(-2.4,4.6,-3.8),(6.2,.8),760,(.42,.74,1))
 softbox('04 • Key accent',(-3.6,6.0,3.8),(4.2,3.2),260,(1,1,1))
 softbox('05 • Top blade',(0,7.3,-.5),(4.5,.8),210,(.85,1,.95))
 softbox('06 • Crisp glint',(2.2,4.4,6.2),(2.0,.55),85,(1,1,1))
elif lighting=='titanium':
 softbox('01 • Narrow key',(-4.4,6.0,3.6),(1.6,6.2),620,(1,1,1))
 softbox('02 • Metal strip',(5.6,1.2,1.6),(.75,7.4),540,(.92,.95,1))
 softbox('03 • Edge rim',(-2.8,4.0,-3.6),(6.6,.48),900,(.95,.97,1))
 softbox('04 • Foil card',(-5.3,-.2,1.5),(.38,5.6),260,(1,1,1))
 softbox('05 • Overhead bar',(0,7.2,-.5),(5.2,.68),340,(1,1,1))
 softbox('06 • Specular bar',(2.4,4.2,6.2),(1.2,.45),130,(1,1,1))
else:
 softbox('01 • Key  /  silk',(-4.3,6,3.8),(5.5,4.2),490,(1,.936,.84))
 softbox('02 • Cool strip',(5.8,1.3,1.8),(1.24,6.6),305,(.76,.86,1))
 softbox('03 • Silver rim',(-3,4,-3.6),(6,.72),600,(.73,.85,1))
 softbox('04 • Vertical white card',(-5.3,-.25,1.5),(.48,5),135,(1,.89,.73))
 softbox('05 • Top edge',(0,7.4,-.54),(4,1.45),225,(1,1,1))
 softbox('06 • Reflection strip',(2.4,4.4,6.2),(2.6,.85),60,(1,1,1))
def lin(s):return tuple((int(s[i:i+2],16)/255)**2.2 for i in (1,3,5))
col=lin(cfg['background'])
floorMat,n=simple('Seamless paper',tuple(.005+v*.87 for v in col),.05,.51)
setval(n,Specular_IOR_Level=.15)
floorY=-4.18 if cfg['vert'] else -2.35
# Continuous cove behind the floating device, with actual ray-traced penumbra.
path=[(floorY,25),(floorY,-3.2)]
for i in range(1,41):
 a=i*pi/80
 path.append((floorY+4*(1-cos(a)),-3.2-4*sin(a)))
path.append((21,-7.2))
mesh=bpy.data.meshes.new('Cyclorama')
mesh.from_pydata([(x,y,z) for y,z in path for x in (-30,30)],[],[(i,i+1,i+3,i+2) for i in range(0,len(path)*2-2,2)])
for poly in mesh.polygons:poly.use_smooth=True
mesh.materials.append(floorMat)
sweep=put('Continuous studio sweep',mesh,coll=stage)
if alpha:
 sweep.visible_camera=False
 sweep.location.y=-2.5
cam=put('Product camera',bpy.data.cameras.new('Vertical fit • 20 degrees'),coll=stage)
cam.data.sensor_fit='VERTICAL'
cam.data.sensor_height=24
cam.data.lens=12/math.tan(radians(10))
height=9.244444 if cfg['vert'] else 5.2
dist=height*.5/math.tan(radians(10))
cam.location=(0,0,dist)
cam.data.clip_start=.01
sc.camera=cam
if cfg['motion']=='focus':
 dof=cam.data.dof
 dof.use_dof=True
 dof.aperture_blades=9
 for f,offset,stop in [(1,.4,.48),(max(1,int(sc.frame_end*.45)),1.6,.31),(sc.frame_end,0,4.5)]:
  dof.focus_distance=dist-offset
  dof.aperture_fstop=stop
  dof.keyframe_insert(data_path='focus_distance',frame=f)
  dof.keyframe_insert(data_path='aperture_fstop',frame=f)
if (root/'overlay.png').exists() or 'overlay' in cfg['sequences']:
 h=height*.5
 w=h*(9/16 if cfg['vert'] else 16/9)
 mesh=bpy.data.meshes.new('Canvas')
 mesh.from_pydata([(-w,-h,0),(w,-h,0),(w,h,0),(-w,h,0)],[],[(0,1,2,3)])
 uv=mesh.uv_layers.new()
 uv.data.foreach_set('uv',[0,0,1,0,1,1,0,1])
 mesh.materials.append(printmat('overlay'))
 plate=put('Brand and title',mesh,coll=graphics)
 plate.location.z=dist*.48
 plate.scale=(.52,.52,.52)
 plate.visible_shadow=plate.visible_glossy=plate.visible_diffuse=plate.visible_transmission=False
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   area.spaces.active.region_3d.view_perspective='CAMERA'
   area.spaces.active.overlay.show_overlays=False
   area.spaces.active.shading.color_type='MATERIAL'
for image in bpy.data.images:
 if image.source=='SEQUENCE':image.filepath='//'+Path(image.filepath).name
sc.render.filepath='//frames/AMS-' if cfg.get('render') else '//frames/'+cfg['type']+'-'+cfg['motion']+'-'
sc.render.image_settings.file_format='PNG'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Studio.blend'),compress=True,relative_remap=False)
print('AMS_READY',len(objects),flush=True)
if cfg.get('render'):
 bpy.ops.render.render(animation=True)

