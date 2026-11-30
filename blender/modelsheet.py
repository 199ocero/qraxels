# Every listed model in a row at heading 0, seen from the front (-Y), labelled: shows which way each one faces and
# how big it is next to a 1.6 m figure. blender -b --factory-startup -P blender/modelsheet.py -- <out.png> name[@heading] ...
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from kit import figure, geo, grade, props, world  # noqa: E402
from kit.mats import flat, paint  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
out, names = argv[0], argv[1:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(res=(1920, 1080), samples=8, scale=60)
grade.finish(vignette=0)
geo.plane("floor", (60, 20), paint("#9a9a9a", 0.8, grain=0.02), at=(0, 5, 0))
x = 0.0
specs = [(n.split('@')[0], float(n.split('@')[1]) if '@' in n else 0.0) for n in names]
widths = [max(0.6, max(props.size_of(n)[:2])) for n, _ in specs]
for (n, hd), w in zip(specs, widths):
    x += w / 2
    props.model(n, at=(x, 0, 0), heading=hd, label=f'{n}{hd:.0f}')
    geo.text(f"lbl_{n}{hd:.0f}", f"{n} {hd:.0f}", size=0.12, mat=flat("#111111"), at=(x, -0.9, 0.01), rot=(0, 0, 0))
    x += w / 2 + 0.4
f = figure.cast("ref", dict(color="#3d7fe0", outfit=None, accent="#f2c230", pants="#2b2b33", shoes="#1c1c1c"), at=(x + 0.4, 0, 0))
world.preset("day", 1)
cam = geo.obj("cam", bpy.data.cameras.new("cam"), at=((x + 0.8) / 2, -9, 1.6), rot=(84, 0, 0))
cam.data.type = "ORTHO"
cam.data.ortho_scale = x + 2.5
sc.camera = cam
sc.frame_set(2)
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
