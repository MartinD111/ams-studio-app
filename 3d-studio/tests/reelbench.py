from pathlib import Path
import bpy,time
from mathutils import Quaternion
base=Path(__file__).resolve().parents[2] / 'Blender' / 'Studio 2'
bpy.ops.wm.open_mainfile(filepath=str(next((base/'Modeli').glob('laptop *.blend'))),load_ui=False)
s=bpy.context.scene
s.render.resolution_percentage=100
s.render.resolution_x=900
s.render.resolution_y=630
s.render.image_settings.color_mode='RGBA'
s.render.image_settings.compression=8
s.render.film_transparent=True
s.cycles.samples=10
s.cycles.denoising_prefilter='NONE'
s.cycles.denoising_quality='FAST'
s.cycles.max_bounces=3
s.cycles.diffuse_bounces=1
s.cycles.glossy_bounces=2
s.cycles.use_denoising=False
s.cycles.use_adaptive_sampling=False
s.cycles.denoising_use_gpu=False
s.cycles.use_light_tree=False
s.render.use_persistent_data=True
bpy.data.objects['Continuous studio sweep'].visible_camera=False
for ob in s.objects:
 if ob.type=='EMPTY' and not ob.parent:
  ob.delta_rotation_quaternion=Quaternion((0,1,0),.48)
for j in range(6):
 s.frame_set([24,50,70,100,105,106][j])
 s.cycles.use_denoising=True
 s.cycles.denoising_use_gpu=j>=3
 t=time.monotonic()
 s.render.filepath=str(base.parent/('bench%d.png'%j))
 bpy.ops.render.render(write_still=True)
 print('TEST',j,'seconds',time.monotonic()-t,flush=True)

