# The ballpark set's look test: the at-bat from behind the catcher, the batter close, the pitcher's view of home,
# the wide from the stands, and the dugout.
#   blender -b --factory-startup -P blender/ballparktest.py -- <out_dir> [scale%] [samples] [preset] [shot,shot…]
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from kit import figure, geo, grade, props, sets, world  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
OUT = argv[0]
SCALE = int(argv[1]) if len(argv) > 1 else 50
SAMPLES = int(argv[2]) if len(argv) > 2 else 16
PRESET = argv[3] if len(argv) > 3 else "day"
ONLY = argv[4].split(",") if len(argv) > 4 else None
os.makedirs(OUT, exist_ok=True)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(samples=SAMPLES, scale=SCALE)
grade.finish()
world.moon()
park = sets.ballpark()

# real looks: Bonilla at bat, a catcher, the pitcher
bonilla = figure.cast("bonilla", dict(color="#f08a24", hat="cap", hat_color="#1d3f8a", accent="#f2c230", pants="#f2f2f2", shoes="#1c1c1c", hair="short", hair_color="black", facial="beard", facial_color="black"))
catcher = figure.cast("catcher", dict(color="#3d7fe0", accent="#1c1c1c", pants="#f2f2f2", shoes="#1c1c1c", hair="buzz", hair_color="brown"))
pitcher = figure.cast("pitcher", dict(color="#c8312b", accent="#f2f2f2", pants="#f2f2f2", shoes="#1c1c1c", hair="short", hair_color="blonde"))
for who, spot, pose, mood in ((bonilla, "batter", "bat", "determined"), (catcher, "catcher", "crouch", "neutral"), (pitcher, "pitcher", "point", "smug")):
    x, y, z, f = park.spot(spot)
    who.place((x, y, z), facing=f)
    who.pose(pose, 1, snap=False)
    who.mood(mood, 1)
props.hold(bonilla, props.model("baseball_bat", label="bat"), "R", tilt=(-25, 0, 0))  # up and back over the shoulder
world.preset(PRESET, 1)

cam = geo.obj("cam", bpy.data.cameras.new("cam"))
sc.camera = cam
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 24
cam.data.clip_end = 2000
shots = {
    "atbat": ((0.6, -4.5, 1.6), (0.0, 20.0, 1.0), 26),
    "batter": ((1.6, 1.8, 1.4), (-0.95, 0.15, 1.2), 30),
    "pitcher_view": ((0.4, 21.0, 1.7), (0.0, 0.0, 0.8), 30),
    "wide": ((-14.0, -21.0, 6.0), (6.0, 40.0, 0.0), 18),
    "dugout": ((-14.0, 10.0, 1.4), (-24.0, 1.0, 1.0), 22),
}
for name, (pos, tgt, lens) in shots.items():
    if ONLY and name not in ONLY:
        continue
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    sc.frame_set(2)
    sc.render.filepath = os.path.join(OUT, f"{PRESET}_{name}.png")
    bpy.ops.render.render(write_still=True)
    print("STILL", name, flush=True)
