from pathlib import Path
import bpy,sys
from math import radians
from mathutils import Quaternion,Vector
base=Path(__file__).resolve().parents[2] / 'Blender' / 'Studio 2'
out=base/'Slike'
out.mkdir(exist_ok=True)
shots=[
 ('laptop',113,24,1,1),('googlebook',113,-26,5,1),('flip',31,30,0,.92),
 ('watchS',20,0,-1,1.04),('watchR',110,4,0,1.02),('iphoneFold',32,5,2,.92),
 ('fold',34,-21,1,.95),('tri',41,2,2,.88),('family',40,0,0,.98),
 ('phone',7,193,-8,.98),('ultra',30,13,6,.86),('tablet',42,3,4,1),
 ('wide',46,21,2,.98),('monitor',84,12,2,1.0),('tv',80,-12,1,1.0),
 ('pair',78,1,0,.95),('duo',80,-12,0,.93),('web',88,0,0,1)]
start=int(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else 0
for index,(kind,frame,yaw,tilt,size) in enumerate(shots):
    result=out/('%02d.png'%index)
    if index<start or result.exists():continue
    fn=next((base/'Modeli').glob(kind+' *.blend'))
    bpy.ops.wm.open_mainfile(filepath=str(fn),load_ui=False)
    sc=bpy.context.scene
    sc.frame_set(frame)
    for o in sc.objects:
        if o.type=='EMPTY' and not o.parent:
            o.delta_rotation_quaternion=Quaternion((0,1,0),radians(yaw))@Quaternion((1,0,0),radians(tilt))
            o.delta_scale=(size,)*3
    sc.render.resolution_percentage=100
    sc.render.resolution_x=864
    sc.render.resolution_y=486
    sc.render.threads=6
    sc.cycles.samples=8
    sc.cycles.denoising_use_gpu=False
    sc.render.filepath=str(result)
    bpy.ops.render.render(write_still=True)
    print('DONE',kind,flush=True)

