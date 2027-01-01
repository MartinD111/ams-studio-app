from pathlib import Path
import bpy
root = Path(__file__).resolve().parents[2] / 'Blender' / 'Studio 2'
for library,expected in [('Modeli',18),('Duo',10)]:
    files = list((root/library).glob('*.blend'))
    assert len(files)==expected, files
    for fn in files:
        bpy.ops.wm.open_mainfile(filepath=str(fn),load_ui=False)
        sc=bpy.context.scene
        assert sc.camera and sc.render.engine=='CYCLES' and sc.frame_end>=120
        assert sum(o.type=='LIGHT' for o in sc.objects)==6
        assert any(o.animation_data for o in sc.objects),fn
        imgs=[i for i in bpy.data.images if i.source=='FILE' and i.name.startswith('AMS')]
        assert imgs and all(i.packed_file for i in imgs), fn
        if library=='Duo' or fn.stem.split()[0] in ('iphoneFold','flip','fold','ultra','tri'):
            assert any(len(k.key_blocks)>5 and k.animation_data for k in bpy.data.shape_keys),fn
        names=[m.name for m in bpy.data.materials]
        code=fn.stem.split()[0] if library=='Modeli' else 'iphoneFold'
        required={'tv':'Walnut','watchS':'Woven nylon','watchR':'Fluoroelastomer','laptop':'Etched glass','googlebook':'Keycaps','iphoneFold':'Satin titanium'}
        if code in required:assert required[code] in names,(fn,names)
        if code in ('iphoneFold','fold','ultra','flip','tri','phone','tablet','wide'):
            assert 'AR glass' in names and 'Sapphire • dielectric cover' in names, (fn,names)
        sc.frame_set(sc.frame_end//2)
        print('PASS',fn.name,len(imgs),len(sc.objects))
print('ALL VERIFIED')

