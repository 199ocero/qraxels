# Renders the bare head straight from the front (orthographic, no hat) to check its outline against the user's
# drawing (blender/reference/head-outline.png).  blender -b --factory-startup -P blender/headtest.py -- <out.png>
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from kit import figure, geo, grade, world  # noqa: E402

out = sys.argv[sys.argv.index("--") + 1]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(res=(800, 800), samples=8, scale=100)
grade.finish(vignette=0)
world.preset("day", 1)
f = figure.cast("plain", dict(color="#3d7fe0", outfit=None, accent="#f2c230", pants="#2b2b33", shoes="#1c1c1c"), at=(0, 0, 0), facing=0)
f.mood("neutral", 1)
cam = geo.obj("cam", bpy.data.cameras.new("cam"), at=(0, -5, figure.HEAD_Z), rot=(90, 0, 0))
cam.data.type = "ORTHO"
cam.data.ortho_scale = 0.8
sc.camera = cam
sc.frame_set(2)
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
