"""Validate and package the standalone scenes with the completed presentation."""
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
import bpy
import struct
import json

root=Path(__file__).resolve().parents[2]
library=root/'Blender'/'Studio 2'
master=root/'Blender'/'Duo-FullHD'
output=root/'Izvozi'
package=output/'AMS-Studio-2-Blender.zip'
files=[library/'PREBERI.md',output/'AMS-Studio-2.jpg',output/'iPhone-Duo-Cycles-FullHD.mp4',master/'Studio.blend',master/'Duo-FullHD.json',master/'Pregled.jpg']
files.append(output/'AMS-Detajli.jpg')
assert json.loads((master/'Duo-FullHD.json').read_text(encoding='utf-8'))['shots'][0]['frames']==96
bpy.ops.wm.open_mainfile(filepath=str(master/'Studio.blend'),load_ui=False)
sc=bpy.context.scene
assert sc.render.engine=='CYCLES' and sc.frame_end==96 and sc.render.fps==30
assert (sc.render.resolution_x,sc.render.resolution_y,sc.render.resolution_percentage)==(1920,1080,100)
seq=[i for i in bpy.data.images if i.source=='SEQUENCE']
assert len(seq)==2
for i in seq:
    p=Path(bpy.path.abspath(i.filepath)).resolve()
    assert p.parent==master and p.stem.endswith('_00001')
    for f in range(1,97):
        src=p.with_name(p.stem[:-5]+str(f).zfill(5)+'.png')
        assert src.stat().st_size>10000,src
        files.append(src)
for category,count in [('Modeli',18),('Duo',10),('Detajli',6)]:
    assets=list((library/category).glob('*.blend'))
    assert len(assets)==count
    for asset in assets:
        bpy.ops.wm.open_mainfile(filepath=str(asset),load_ui=False)
        sc=bpy.context.scene
        assert sc.camera and sc.render.engine=='CYCLES'
        assert all(im.packed_file for im in bpy.data.images if im.name.startswith('AMS'))
        files.append(asset)
        if category=='Detajli':
            assert sc.camera.data.dof.use_dof
            png=asset.with_suffix('.png')
            assert struct.unpack('>II',png.read_bytes()[16:24])==(1440,900)
            files.append(png)
for i in range(18):
    png=library/'Slike'/('%02d.png'%i)
    assert struct.unpack('>II',png.read_bytes()[16:24])==(864,486)
    files.append(png)
with ZipFile(package.with_suffix('.partial'),'w',ZIP_STORED) as z:
    for fn in files:
        assert fn.is_file() and fn.stat().st_size>0,fn
        z.write(fn,fn.relative_to(root).as_posix() if fn.name!='PREBERI.md' else 'PREBERI.md')
with ZipFile(package.with_suffix('.partial')) as z:
    assert z.testzip() is None
    print('VERIFIED',len(z.namelist()),'files')
package.with_suffix('.partial').replace(package)

