# Look test against the reference (blender/reference/sheet_01.png): a country road, a big oak on the verge, fences,
# golden fields, painted clouds and two cast members. Renders a wide shot and a face close-up as stills.
#   blender -b --factory-startup -P blender/looktest.py -- <out_dir> [scale%] [samples]
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from kit import figure, geo, grade, library, nature, props, street, world  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/looktest"
SCALE = int(argv[1]) if len(argv) > 1 else 50
SAMPLES = int(argv[2]) if len(argv) > 2 else 16
PRESET = argv[3] if len(argv) > 3 else "day"
os.makedirs(OUT, exist_ok=True)
t0 = time.time()


def mem(tag):
    import resource
    print(f"MEM {tag}: {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6:.0f} MB", flush=True)


BUILD_ONLY = os.environ.get("BUILD_ONLY") == "1"

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(samples=SAMPLES, scale=SCALE)
mem("setup")
world.haze(center=(0, 60, 0))
grade.finish()

off_road = street.road(start=(0, -60), end=(0, 900))
mem("road")
nature.ground(center=(0, 200), size=(1400, 1400))
# Verges between the road and the fences, then golden fields beyond.
import numpy as np  # noqa: E402
verge = lambda x, y: off_road(x, y) & (x > -17.5) & (x < 14.5)
fence_l = lambda x, y: np.clip(1 - np.abs(x + 17.2) / 2.5, 0, 1) + np.clip(1 - np.abs(x - 14.2) / 2.5, 0, 1)
# Grass in tufts of real blade photos, thick near the camera and thinning out with distance.
nature.grass("grass_hero", center=(-9, 14), size=(17, 30), count=330000, tuft=16, height=(0.16, 0.45), keep=verge, tall_edges=fence_l, seed=1)
nature.grass("grass_near", center=(0, 8), size=(36, 44), count=200000, height=(0.16, 0.45), keep=verge, tall_edges=fence_l, seed=7, tuft=16)
nature.grass("grass_mid", center=(0, 55), size=(36, 50), count=120000, height=(0.2, 0.5), keep=verge, tall_edges=fence_l, seed=2, width=0.024)
nature.grass("grass_far", center=(0, 160), size=(36, 160), count=50000, height=(0.25, 0.55), keep=verge, seed=3, width=0.04)
mem("grass")
nature.flowers(center=(-8, 14), size=(18, 40), count=2200, keep=verge)
nature.fence("fence_l", start=(-17.5, -20), end=(-17.5, 300))
nature.fence("fence_r", start=(14.5, -20), end=(14.5, 300), seed=9)
nature.field("wheat_l", center=(-320, 300), size=(600, 700), rows=1.2, kind="wheat")
nature.field("wheat_r", center=(315, 300), size=(600, 700), rows=1.2, angle=0, kind="wheat")
nature.field("green_far", center=(0, 900), size=(1400, 300), kind="green")
mem("fields")
nature.oak("oak", at=(-9.5, 22, 0), height=10, width=12, seed=4)
nature.oak("oak_far", at=(11, 160, 0), height=8, width=9, seed=11)
mem("oaks")
nature.bush("bush1", at=(-15.5, 30, 0), size=1.1)
nature.bush("bush2", at=(12.5, 12, 0), size=0.9, seed=8)
street.power_poles(x=9.2)
# More of the world, like the reference's: an oak beside the camera throwing its shadow over the near road, trees
# down both verges, bushes along the fence, and traffic.
nature.oak("oak_near", at=(-13.5, 4, 0), height=9, width=10, seed=21)
nature.oak("oak_r1", at=(13.0, 55, 0), height=8.5, width=9.5, seed=31)
nature.oak("oak_l2", at=(-14.0, 95, 0), height=9, width=10, seed=41)
for i, y in enumerate((48, 70, 120)):
    nature.bush(f"bushf{i}", at=(-16.6, y, 0), size=1.0, seed=50 + i)
props.vehicle("car1", "sedan", at=(1.9, 48, 0), heading=0, color="#c8241c")
props.vehicle("car2", "police", at=(-1.9, 120, 0), heading=180)
mem("poles")
street.sign("sign", ["SPEED", "LIMIT 55"], at=(5.6, 40, 0), face=0, bg="#f4f4f0", fg="#151515")

# Cast: our lists (server/schemas.ts lookOf), not anyone else's characters.
cop = figure.cast("officer", dict(color="#3d7fe0", outfit=None, hat="police", accent="#f2c230", pants="#2b2b33", shoes="#1c1c1c"), at=(-7.2, 17.5, 0), facing=30)
farmer = figure.cast("farmer", dict(color="#2bb3a3", outfit="apron", hat="straw", accent="#e0453a", pants="#5b80aa", shoes="#f2f2f2"), at=(-5.2, 10.5, 0), facing=70)
cop.pose("hips", 1, snap=False)
cop.mood("furious", 1)
farmer.pose("dig", 1, snap=False)
farmer.look(yaw=-35, pitch=-10, f=1, frames=0)
farmer.mood("smug", 1)
world.preset(PRESET, 1)

mem("cast")
cam_d = bpy.data.cameras.new("cam")
cam = geo.obj("cam", cam_d)
sc.camera = cam
cam_d.sensor_fit = "VERTICAL"
cam_d.sensor_height = 24
cam_d.clip_end = 3000


def aim(pos, target, lens, focus=None, fstop=4.0):
    cam.location = pos
    d = Vector(target) - Vector(pos)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam_d.lens = lens
    if focus:
        grade.dof(cam, (Vector(focus) - Vector(pos)).length, fstop)
    else:
        cam_d.dof.use_dof = False


bpy.context.view_layer.update()
shots = {
    "car": dict(pos=(5.2, 41.5, 0.9), target=(1.9, 48, 1.0), lens=24, focus=(1.9, 48, 1.0), fstop=5.6),
    "tree": dict(pos=(0.5, 2.0, 1.3), target=(-9.5, 22, 5.0), lens=22, focus=(-9.5, 22, 4), fstop=8),
    "wide": dict(pos=(-3.2, -3.5, 0.9), target=(-5.5, 30, 3.2), lens=20, focus=(-6.2, 14, 1.3), fstop=5.6),
    "face": dict(pos=(-6.2, 15.75, 1.42), target=(-7.15, 17.45, 1.36), lens=26, focus=(-7.15, 17.45, 1.38), fstop=2.2),
    "farmer": dict(pos=(-3.8, 7.9, 0.85), target=(-5.3, 10.6, 0.85), lens=20, focus=(-5.2, 10.5, 0.9), fstop=2.8),
}
mem("built")
if BUILD_ONLY:
    sys.exit(0)
for name, s in shots.items():
    aim(s["pos"], s["target"], s["lens"], s.get("focus"), s.get("fstop", 4))
    sc.frame_set(2)
    sc.render.filepath = os.path.join(OUT, f"{PRESET}_{name}.jpg")
    sc.render.image_settings.file_format = "JPEG"
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"STILL {name} {time.time() - t:.1f}s")
print(f"TOTAL {time.time() - t0:.1f}s")
