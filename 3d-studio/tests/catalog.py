from pathlib import Path
import bpy
from mathutils import Quaternion
from math import radians
root=Path(__file__).resolve().parents[2] / 'Blender'
out=root/'Predogledi'
out.mkdir(exist_ok=True)
for i,(kind,frame) in enumerate([('laptop',113),('googlebook',113),('flip',32),('watchS',15),('watchR',110),('iphoneFold',33),('fold',38),('tri',41),('family',36)]):
    if i in (3,4,8) and (out/(str(i)+'.png')).exists():continue
    file=next((root/'Modeli').glob(kind+' *.blend'))
    bpy.ops.wm.open_mainfile(filepath=str(file),load_ui=False)
    sc=bpy.context.scene
    sc.frame_set(frame)
    for obj in sc.objects:
        if obj.type=='EMPTY' and not obj.parent:
            obj.delta_rotation_quaternion=Quaternion((0,1,0),radians([24,-26,38,0,0,5,-18,2,0][i]))
            if i in (2,5,7):obj.delta_scale=(.90,)*3
    sc.render.resolution_percentage=100
    sc.render.resolution_x=768
    sc.render.resolution_y=432
    sc.cycles.samples=6
    sc.render.filepath=str(out/(str(i)+'.png'))
    bpy.ops.render.render(write_still=True)

