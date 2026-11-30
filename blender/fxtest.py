# The effects side by side on a test lot: steam from a crashed bonnet, black smoke, a dust cloud, fire in a bin.
#   blender -b --factory-startup -P blender/fxtest.py -- <out_dir> [kinds,comma,separated] [scale%]
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from kit import fx, geo, grade, props, world  # noqa: E402
from kit.mats import paint, pbr  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
OUT = argv[0]
KINDS = (argv[1] if len(argv) > 1 else "steam,smoke,dust,fire").split(",")
SCALE = int(argv[2]) if len(argv) > 2 else 40
os.makedirs(OUT, exist_ok=True)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(samples=16, scale=SCALE)
sc.frame_start, sc.frame_end = 1, 200
grade.finish()
geo.plane("lot", (60, 60), pbr("asphalt", scale=0.35, tint="#b9b9bd"), at=(0, 0, 0))
geo.box("wall", (30, 0.4, 7), pbr("brick", scale=0.9, tint="#c98a6e"), at=(0, 7, 0), base=True)
if os.environ.get("HAZE"):
    world.haze(center=(0, 20, 0))
world.preset("day", 1)
srcs = {
    "steam": ("car", (-3.0, 0, 0)),
    "smoke": ("car", (3.0, 0, 0)),
    "dust": ("ground", (-3.0, -6, 0)),
    "fire": ("bin", (3.0, -6, 0)),
}
shots = []
for kind in KINDS:
    what, at = srcs[kind]
    at = Vector(at)
    if what == "car":
        props.vehicle(f"car_{kind}", "sedan", at=tuple(at), heading=0, color="#c8241c" if kind == "steam" else "#2f6db5", driver=None)
        src = at + Vector((0, -1.5, 0.95))
        S0 = int(os.environ.get("START", 5))
        fx.gas(kind, src, S0, S0 + 75, size=0.3, wind=(0.0, 0.0) if os.environ.get("NOWIND") else (0.4, 0.15), cache=os.path.join(OUT, f"cache_{kind}"))
    elif what == "ground":
        fx.gas(kind, at + Vector((0, 0, 0.2)), 5, 25, size=0.7, box=(8, 8, 3.5), wind=(0.8, 0.2), cache=os.path.join(OUT, f"cache_{kind}"))
    else:
        geo.cyl("bin", 0.35, 0.8, paint("#3a3f44", 0.4, 0.8, 0.1), at=tuple(at))
        fx.gas(kind, at + Vector((0, 0, 0.85)), 5, 100, size=0.3, wind=(0.3, 0.1), cache=os.path.join(OUT, f"cache_{kind}"))
    shots.append((kind, at))
if os.environ.get("JUMP"):
    sc.frame_set(int(os.environ["JUMP"]))
    sc.frame_set(1)
t = time.time()
fx.bake_sims(lambda l: print(l, flush=True))
print(f"BAKE total {time.time() - t:.1f}s", flush=True)
if os.environ.get("LOOP"):
    for f in range(1, 101):
        sc.frame_set(f)
if os.environ.get("GASDBG"):
    sys.path.insert(0, os.environ["GASDBG"]); import gasdbg; gasdbg.report(os.path.basename(__file__))
cam = geo.obj("cam", bpy.data.cameras.new("cam"))
sc.camera = cam
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 24
cam.data.lens = 22
for kind, at in shots:
    pos = at + Vector((2.5, -7.5, 1.6))
    cam.location = pos
    cam.rotation_euler = (at + Vector((0, 0, 1.8)) - pos).to_track_quat("-Z", "Y").to_euler()
    for f in [int(x) for x in os.environ.get("FRAMES", "30,70").split(",")]:
        sc.frame_set(f)
        sc.render.filepath = os.path.join(OUT, f"{kind}_{f}.png")
        t = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"FRAME {kind} {f} {time.time() - t:.1f}s", flush=True)
