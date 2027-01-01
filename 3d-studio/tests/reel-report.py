"""Verify the assembled film, collect the individual clips and make the local player."""
from base64 import b64encode
import json
import subprocess
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED

root = Path(__file__).resolve().parents[2]
work = root / 'Blender' / 'Showreel'
out = root / 'Izvozi'
video = out / 'Sled-Vse-naprave-Cycles-1080p.mp4'
timeline = json.loads((work / 'timeline.json').read_text('utf-8'))
assert len(timeline) == 19

def probe(*args):
    return json.loads(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-select_streams', 'v:0', *args, '-of', 'json', video]))

def decode(*args):
    subprocess.run(['ffmpeg', '-v', 'error', '-xerror', '-nostdin', '-y',
                    '-i', video, '-map', '0:v:0', *args], check=True)

# Check every decoded timestamp and every chapter boundary, including the last frame.
report = probe('-show_streams', '-show_chapters')
v = report['streams'][0]
assert (v['width'], v['height'], v['codec_name'], v['color_space']) == (1920, 1080, 'h264', 'bt709')
times = probe('-show_entries', 'frame=best_effort_timestamp_time')['frames']
assert len(times) == timeline[-1]['end']
assert all(abs(float(f['best_effort_timestamp_time']) - i/30) < .001 for i, f in enumerate(times))
chapters = report['chapters']
assert len(chapters) == len(timeline)
for c, s in zip(chapters, timeline):
    for k in ('start', 'end'):
        assert abs(float(c[k + '_time']) - s[k]/30) < .001
decode('-f', 'null', '-')

# Keep the hinges in motion for the overview rather than showing only flat displays.
poses = dict(laptop=49, googlebook=45, iphoneFold=46, flip=34, fold=31, ultra=30,
             tri=50, phone=62, watchS=40, watchR=45, family=66)
indices = [s['start'] + s['cut'] + poses.get(s['key'], min(44, s['frames']-10))
           for s in timeline[1:]]
selection = '+'.join(f'eq(n,{i})' for i in indices)
decode('-vf', f"select='{selection}',scale=640:360:flags=lanczos,tile=3x6:padding=4:color=0x060f1b",
       '-frames:v', '1', '-q:v', '1', out / 'Sled-Vse-naprave-Pregled.jpg')

# A single portable folder containing the MP4 and the optional chapter player.
def name(s):
    return f"{s['number']:02d}"
files = []
menu = []
for s, c in zip(timeline, chapters):
    [clip] = (out / 'Sled-Kadri').glob(name(s) + ' - *.mp4')
    files.append(clip)
    menu.append(dict(start=s['start'], end=s['end'], title=c['tags']['title']))
player = Path(__file__).with_name('reel-player.html').read_text('utf-8')
player = player.replace('__TIMELINE__', json.dumps(menu, ensure_ascii=False))
poster = work / 'poster.jpg'
decode('-ss', str(indices[-1] / 30), '-frames:v', '1', '-q:v', '2', poster)
player = player.replace('__POSTER__', b64encode(poster.read_bytes()).decode('ascii'))
(out / 'Sled-Predvajalnik.html').write_text(player, encoding='utf-8')

archive = work / 'clips.partial.zip'
with ZipFile(archive, 'w', compression=ZIP_STORED) as z:
    for clip in files:
        z.write(clip, clip.name.replace('..mp4', '.mp4'))
with ZipFile(archive) as z:
    assert z.testzip() is None
    assert len(z.infolist()) == len(timeline)
archive.replace(out / 'Sled-Kadri.zip')
print(f"{len(times)} frames at 30 fps, {len(chapters)} chapters, {len(files)} clips, {video.stat().st_size} bytes")

