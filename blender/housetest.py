# The house set's look test: the street establishing shot, Bonilla at the mailbox, the driveway, the porch, and the
# reverse onto the street and the neighbour's house.
#   blender -b --factory-startup -P blender/housetest.py -- <out_dir> [scale%] [samples] [preset] [shot,shot…]
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from kit import figure, geo, grade, sets, world  # noqa: E402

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
home = sets.house()

# real looks (the Bonilla Short's cast)
bonilla = figure.cast("bonilla", dict(color="#f08a24", hat="straw", accent="#f2c230", pants="#c9b68a", shoes="#f2f2f2", hair="short", hair_color="black", facial="beard", facial_color="black"))
neighbour = figure.cast("neighbour", dict(color="#2bb3a3", accent="#e0453a", pants="#2b2b33", shoes="#1c1c1c", hair="ponytail", hair_color="blonde"))
x, y, z, f = home.spot("mailbox")
bonilla.place((x, y, z), facing=f)
bonilla.pose("point", 1, snap=False)
bonilla.mood("smug", 1)
x, y, z, f = home.spot("lawn")
neighbour.place((x, y, z), facing=f + 30)
neighbour.pose("wave", 1, snap=False)
neighbour.mood("happy", 1)
world.preset(PRESET, 1)

cam = geo.obj("cam", bpy.data.cameras.new("cam"))
sc.camera = cam
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 24
cam.data.clip_end = 2000
mx, my, _, _ = home.spot("mailbox_box")
gx, gy, _, _ = home.spot("garage")
shots = {
    "street": ((-3.0, -6.5, 1.7), (1.0, 14.0, 3.0), 18),
    "mailbox": ((mx - 1.6, my - 2.6, 1.3), (mx, my - 0.3, 1.15), 24),
    "driveway": ((gx - 3.5, 1.0, 1.5), (gx, gy, 1.6), 22),
    "porch": ((-6.0, 6.0, 1.6), (-4.45, 13.0, 1.4), 24),
    "reverse": ((-4.0, 12.5, 1.8), (-1.0, -14.0, 2.5), 20),
}
# towards the sun (sunset) or the moon (night, blue hour): the sky's hero
el, az = (world.PRESETS[PRESET]["sun_el"] + 4, world.PRESETS[PRESET]["sun_az"]) if PRESET != "blue_hour" and PRESET != "night" else (22, 200)
hero_from = Vector((6.0, -2.0, 1.4))
shots["sky"] = (tuple(hero_from), tuple(hero_from + world._dir(el, az) * 40), 18)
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
