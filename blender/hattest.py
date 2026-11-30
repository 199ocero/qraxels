# Close-up of heads wearing hats, from the front and three-quarter, to check each real hat sits right.
#   blender -b --factory-startup -P blender/hattest.py -- <out.png> hat [hat ...]
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from kit import figure, geo, grade, world  # noqa: E402
from kit.mats import paint  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
out, hats = argv[0], argv[1:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(res=(1920, 1080), samples=16, scale=60)
grade.finish(vignette=0)
geo.plane("wall", (40, 10), paint("#e9e4da", 0.9, grain=0.02), at=(0, 3, 3), rot=(90, 0, 0))
gap = 1.5
x0 = -gap * (len(hats) - 1) / 2
for i, h in enumerate(hats):
    for j, face in enumerate((0, 35)):
        f = figure.cast(f"p{i}{j}", dict(color="#3d7fe0", hat=h, accent="#f2c230", pants="#2b2b33", shoes="#1c1c1c", hair="short", hair_color="brown"), at=(x0 + i * gap + j * 0.68, 0, 0), facing=(0, 90)[j])
        f.mood("neutral", 1)
world.preset("day", 1)
cam = geo.obj("cam", bpy.data.cameras.new("cam"), at=(0, -4.5, figure.HEAD_Z + 0.25), rot=(88, 0, 0))
cam.data.lens = 40
sc.camera = cam
sc.frame_set(2)
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
