# The latte test's café: inside wide, the counter, the menu and the shopfront, with a barista and a customer.
#   blender -b --factory-startup -P blender/cafetest.py -- <out_dir> [scale%] [samples] [preset]
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from kit import figure, geo, grade, interior, props, world  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
OUT = argv[0]
SCALE = int(argv[1]) if len(argv) > 1 else 50
SAMPLES = int(argv[2]) if len(argv) > 2 else 16
PRESET = argv[3] if len(argv) > 3 else "day"
os.makedirs(OUT, exist_ok=True)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(samples=SAMPLES, scale=SCALE)
grade.finish()
world.haze(center=(0, -20, 0))
world.moon()
cafe = interior.cafe()
props.vehicle("parked", "sedan", at=(3.5, -5.2, 0), heading=90, color="#2f6db5", driver=None)

barista = figure.cast("barista", dict(color="#2bb3a3", outfit="apron", accent="#e0453a", pants="#2b2b33", shoes="#1c1c1c"))
customer = figure.cast("customer", dict(color="#f08a24", outfit="glasses", accent="#3d7fe0", pants="#5b80aa", shoes="#f2f2f2"))
bx, by, bz, bf = cafe.spot("barista")
barista.place((bx, by, bz), facing=bf)
barista.pose("point", 1, snap=False)
barista.mood("smug", 1)
cx, cy, cz, cf = cafe.spot("customer")
customer.place((cx, cy, cz), facing=cf)
customer.pose("shrug", 1, snap=False)
customer.mood("shock", 1)
world.preset(PRESET, 1)

cam = geo.obj("cam", bpy.data.cameras.new("cam"))
sc.camera = cam
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 24
cam.data.clip_end = 2000
mx, my, mz, _ = cafe.spot("menu")
shots = {
    "inside": ((2.6, 0.9, 1.6), (-1.0, 5.4, 1.3), 18),
    "counter": ((bx + 0.9, by - 2.3, 1.7), (bx - 0.2, by - 0.2, 1.3), 24),
    "menu": ((mx, my - 5.6, 1.95), (mx, my, mz - 0.05), 26),
    "outside": ((1.0, -12.5, 1.6), (0.0, 0.0, 1.9), 22),
}
for name, (pos, tgt, lens) in shots.items():
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    sc.frame_set(2)
    sc.render.filepath = os.path.join(OUT, f"{PRESET}_{name}.png")
    bpy.ops.render.render(write_still=True)
    print("STILL", name, flush=True)
