"""Product macros in the device's own local coordinate system."""
import bpy, sys
from pathlib import Path
from mathutils import Quaternion,Vector
from math import radians
base = Path(__file__).resolve().parents[2]/'Blender'/'Studio 2'
out=base/'Detajli'
out.mkdir(exist_ok=True)
cases = {
 # frame, yaw, pitch, roll, target (mm), field height (mm)
 'iphoneFold':(1,159,-21,-9,(55,43.9,-9.2),38),
 'watchS':(1,-38,11,-20,(12.5,8,2.4),29),
 'laptop':(120,56,25,5,(-146,-103,-52),78),
 'flip':(1,-33,-17,-13,(-13,-65,9),42),
 'watchR':(1,-40,24,-14,(9,7,1),37),
 'phone':(1,157,-21,8,(11,52,-9),49),
}
args=sys.argv[sys.argv.index('--')+1:]
proof=args[0]=='test'
for kind in args[1:]:
    f,yaw,pitch,roll,xyz,span=cases[kind]
    src=next((base/'Modeli').glob(kind+' *.blend'))
    bpy.ops.wm.open_mainfile(filepath=str(src),load_ui=False)
    sc=bpy.context.scene
    sc.frame_set(f)
    root=next(o for o in sc.objects if o.type=='EMPTY' and not o.parent)
    root.animation_data_clear()
    root.rotation_quaternion=Quaternion((0,0,1),radians(roll))@Quaternion((0,1,0),radians(yaw))@Quaternion((1,0,0),radians(pitch))
    bpy.context.view_layer.update()
    body=root.children[0].children[0]
    target=body.matrix_world@Vector(xyz)
    height=span*body.matrix_world.to_scale()[1]
    cam=sc.camera
    cam.data.lens=88
    dist=height*cam.data.lens/cam.data.sensor_height
    cam.location=target+Vector((0,0,dist))
    dof=cam.data.dof
    dof.use_dof=True
    dof.aperture_blades=9
    dof.focus_distance=dist
    dof.aperture_fstop=1.95
    sc.render.threads=6
    sc.render.resolution_percentage=100
    sc.render.resolution_x=640 if proof else 1440
    sc.render.resolution_y=400 if proof else 900
    sc.cycles.samples=6 if proof else 20
    sc.cycles.denoising_use_gpu=False
    sc.render.filepath='//'+('test-' if proof else '')+kind+'.png'
    if not proof:
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(out/(kind+'.blend')),compress=True)
    else:
        sc.render.filepath=str(out/('test-'+kind+'.png'))
    bpy.ops.render.render(write_still=True)
    print('MACRO',kind,flush=True)

