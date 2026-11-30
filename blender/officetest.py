# The office set's look test: wide, the owner at the desk, over his shoulder to the guests, the window wall.
#   blender -b --factory-startup -P blender/officetest.py -- <out_dir> [scale%] [samples] [preset] [shot,shot…]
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
ONLY = argv[4].split(",") if len(argv) > 4 else None
os.makedirs(OUT, exist_ok=True)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(samples=SAMPLES, scale=SCALE)
grade.finish()
world.haze(center=(0, -20, 0))
world.moon()
office = interior.office()

# real looks with hair (the Bonilla Short's owner and accountant, and Bonilla)
owner = figure.cast("owner", dict(color="#3d7fe0", outfit="suit", accent="#f2c230", pants="#2b2b33", shoes="#1c1c1c", hair="bald_sides", hair_color="grey", facial="mustache", facial_color="grey"))
guest = figure.cast("guest", dict(color="#7a3cf0", outfit="suit", accent="#1c1c1c", pants="#1c1c1c", shoes="#1c1c1c", hair="short", hair_color="brown"))
visitor = figure.cast("visitor", dict(color="#f08a24", accent="#f2c230", pants="#c9b68a", shoes="#f2f2f2", hair="short", hair_color="black", facial="beard", facial_color="black"))
ox, oy, oz, of = office.spot("owner")
owner.place((ox, oy, oz), facing=of)
owner.pose("hips", 1, snap=False)
owner.mood("smug", 1)
props.seat(guest, office.seats["guest_left_seat"], 1)
guest.mood("nervous", 1)
vx, vy, vz, vf = office.spot("guest_right")
visitor.place((vx, vy, vz), facing=vf)
visitor.pose("shrug", 1, snap=False)
visitor.mood("shock", 1)
world.preset(PRESET, 1)

cam = geo.obj("cam", bpy.data.cameras.new("cam"))
sc.camera = cam
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 24
cam.data.clip_end = 2000
shots = {
    "wide": ((2.9, 0.7, 1.7), (-0.6, 6.0, 1.25), 18),
    "desk": ((0.9, 2.3, 1.25), (0.0, 5.0, 1.0), 24),
    "guests": ((1.7, 5.4, 1.55), (-0.7, 3.0, 0.85), 22),
    "window": ((-1.6, 2.6, 1.6), (4.0, 3.4, 1.5), 20),
    "behind_wall": ((0.6, -1.6, 1.5), (0.0, 5.0, 1.25), 32),  # a camera standing back behind the fourth wall
    "owner_seated": ((0.9, 2.6, 1.3), (0.0, 5.6, 0.9), 26),  # last: the owner sits down in his chair for it
}
for name, (pos, tgt, lens) in shots.items():
    if ONLY and name not in ONLY:
        continue
    if name == "owner_seated":
        props.seat(owner, office.seats["owner_seat"], 1)
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    sc.frame_set(2)
    sc.render.filepath = os.path.join(OUT, f"{PRESET}_{name}.png")
    bpy.ops.render.render(write_still=True)
    print("STILL", name, flush=True)
