# Quick look at the kit's props on a bare road (fast, light): a car with a driver from the front three-quarter and
# from the side.  blender -b --factory-startup -P blender/proptest.py -- <out_dir> [scale%] [samples]
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from kit import fx, geo, grade, nature, props, street, world  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
OUT, SCALE, SAMPLES = argv[0], int(argv[1]) if len(argv) > 1 else 50, int(argv[2]) if len(argv) > 2 else 16
PRESET = argv[3] if len(argv) > 3 else "day"
os.makedirs(OUT, exist_ok=True)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(samples=SAMPLES, scale=SCALE)
grade.finish()
street.road(start=(0, -60), end=(0, 300))
street.street_lamps(x=5.2, y0=2, y1=200, spacing=30)
world.haze(center=(0, 60, 0))
world.moon()
fx.rain(center=(0, 14, 0))
nature.ground(center=(0, 100), size=(600, 600))
props.vehicle("car1", "sedan", at=(1.9, 10, 0), heading=0, color="#c8241c")
props.vehicle("car2", "police", at=(-1.9, 22, 0), heading=180)
props.vehicle("car3", "pickup", at=(1.9, 40, 0), heading=0)
world.preset(PRESET, 1)
cam = geo.obj("cam", bpy.data.cameras.new("cam"))
sc.camera = cam
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 24
cam.data.clip_end = 3000
for name, pos, tgt, lens in [("front", (4.4, 5.2, 1.1), (1.9, 10, 1.0), 24), ("road", (-1.0, -6, 1.6), (0.5, 30, 2.5), 22), ("police", (2.5, 17.8, 1.2), (-1.9, 22, 1.0), 26), ("moon", (2.0, -2.0, 1.2), (-3.0, 12.0, 6.5), 24)]:
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    sc.frame_set(2)
    sc.render.filepath = os.path.join(OUT, f"{PRESET}_{name}.png")
    bpy.ops.render.render(write_still=True)
    print("STILL", name)
