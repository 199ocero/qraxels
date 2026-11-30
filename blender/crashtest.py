# Crash test: a car swerves off the road into the oak at 54 km/h. Real rigid-body physics after the swerve (it hits,
# bounces, spins, stops), paint and glass debris, steam from the bonnet, dust, and camera shake on impact.
#   blender -b --factory-startup -P blender/crashtest.py -- <out.mp4> [scale%] [samples] [frames]
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from kit import fx, geo, grade, nature, props, street, world  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
OUT = argv[0]
SCALE = int(argv[1]) if len(argv) > 1 else 50
SAMPLES = int(argv[2]) if len(argv) > 2 else 8
END = int(argv[3]) if len(argv) > 3 else 110
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = world.setup(samples=SAMPLES, scale=SCALE)
fx.CACHE_DIR = os.path.join(os.path.dirname(OUT), "crash_cache")
sc.frame_start, sc.frame_end = 1, END
grade.finish()
world.haze(center=(0, 40, 0))
import numpy as np  # noqa: E402
off_road = street.road(start=(0, -80), end=(0, 400))
nature.ground(center=(0, 100), size=(800, 800))
verge = lambda x, y: off_road(x, y) & (x > -17.5) & (x < 14.5)
nature.grass("grass_hero", center=(-8, 24), size=(10, 14), count=90000, height=(0.16, 0.45), keep=verge, seed=5, tuft=16)
nature.grass("grass_near", center=(0, 20), size=(36, 60), count=70000, height=(0.16, 0.42), keep=verge, seed=1, tuft=16)
nature.grass("grass_far", center=(0, 120), size=(36, 140), count=25000, height=(0.25, 0.5), keep=verge, seed=3, width=0.04)
nature.fence("fence_l", start=(-17.5, -20), end=(-17.5, 300))
nature.field("wheat_l", center=(-320, 300), size=(600, 700), kind="wheat")
nature.field("wheat_r", center=(315, 300), size=(600, 700), kind="wheat")
TREE = Vector((-6.0, 24.0, 0))
oak = nature.oak("oak", at=tuple(TREE), height=10, width=12, seed=4)
nature.oak("oak_far", at=(11, 120, 0), height=8, width=9, seed=11)
street.power_poles(x=9.2)

# what the car can hit: the ground and the trunk
ground = geo.box("ground_solid", (200, 600, 1), None, at=(0, 100, -0.5))
ground.hide_render = True
fx.solid(ground, "BOX")
trunk = geo.cyl("trunk_solid", 0.5, 4.0, None, at=tuple(TREE))
trunk.hide_render = True
fx.solid(trunk, "CONVEX_HULL")

# the car: drives up the road at 15 m/s, swerves, and from 1.5 m before the trunk it's real physics
car = props.vehicle("car", "sedan", at=(0, 0, 0), color="#c8241c")
start = Vector((-1.8, -18.0, 0))
d = (TREE - Vector((-3.6, 10.0, 0))).normalized()
hit_centre = TREE - d * (0.5 + 2.18 + 1.5)
speed = 15.0 / 30  # metres per frame
f1 = 1 + int(((hit_centre - start).length) / speed)
IMPACT = f1 + 3
proxy = fx.drive(car, start.xy, hit_centre.xy, 1, f1, end_frame=END + 10)
front = TREE - d * 0.55 + Vector((0, 0, 0.6))
fx.debris(front, IMPACT, tuple(-d * 5 + Vector((0, 0, 2.5))), count=40, size=(0.06, 0.3), colors=("#c8241c", "#1b1b1e", "#e8e8e8"), seed=1, end_frame=END + 10)
# steam pours from the crushed bonnet and dust bursts off the verge (real simulations, baked below)
fx.gas("steam", front - d * 0.3 + Vector((0, 0, 0.35)), IMPACT + 2, END, size=0.5, wind=(d.y * 0.3, -d.x * 0.3), amount=2.5)
fx.gas("dust", TREE - d * 0.9 + Vector((0, 0, 0.15)), IMPACT, IMPACT + 10, size=1.1, box=(9, 9, 4), wind=tuple(-d.xy * 0.8), amount=2.0)
# (old placeholder)
# fx.smoke(front + Vector((0, 0, 0.3)), IMPACT + 2, frames=70, size=1.6, rise=2.2, puffs=5, seed=2, density=14.0)
# fx.smoke(front - Vector((0, 0, 0.5)), IMPACT, frames=40, size=1.8, rise=0.6, color=(0.72, 0.64, 0.52), density=8.0, puffs=3, seed=3)
# where on the car's front the trunk hits (car-local x): the trunk's sideways offset from the car's line
side = Vector((d.y, -d.x, 0))
fx.wreck(car, hit_x=-(TREE - hit_centre).dot(side) * 0 + 0.15, f=IMPACT, depth=0.75)
fx.break_off(car, ("bumper_front", "headlights_glass"), IMPACT + 1, velocity=tuple(-d * 3 + Vector((0, 0, 2.0))), end_frame=END + 10)
fx.jolt(list(oak), tuple(TREE), IMPACT, direction=tuple(d), strength=1.6)
world.preset("day", 1)

cam = geo.obj("cam", bpy.data.cameras.new("cam"))
sc.camera = cam
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 24
cam.data.lens = 18
cam.data.clip_end = 3000
cam.location = (1.5, 34.0, 1.4)
look = Vector((-9.4, 18.0, 1.8))  # back down the road: the car comes at us and hits the oak in front of the lens  # the oak and the road towards the oncoming car
# follow the oncoming car, then pan onto the tree and settle just before the hit
early = Vector((-5.3, 15.2, 1.6))
for fr, tgt in ((1, early), (48, early), (IMPACT - 4, look)):
    pos = Vector((1.5, 34.0, 1.4)).lerp(Vector((1.0, 32.5, 1.35)), (fr - 1) / (END - 1))
    geo.key(cam, "rotation_euler", (tgt - pos).to_track_quat("-Z", "Y").to_euler(), fr)
# a slow push towards the tree, then the jolt
geo.key(cam, "location", (1.5, 34.0, 1.4), 1)
geo.key(cam, "location", (1.0, 32.5, 1.35), END)
fx.shake(cam, IMPACT, strength=1.2, frames=26)

print("IMPACT", IMPACT, "F1", f1, flush=True)
if not os.environ.get("CHECK_ONLY"):
    fx.bake_sims(lambda l: print(l, flush=True))
if os.environ.get("GASDBG"):
    sys.path.insert(0, os.environ["GASDBG"]); import gasdbg; gasdbg.report(os.path.basename(__file__))
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
sc.frame_set(IMPACT)
for label, pt, fr in (("trunk", TREE + Vector((0, 0, 1.5)), IMPACT), ("crown", TREE + Vector((0, 0, 7)), IMPACT), ("impact", front, IMPACT), ("car_f40", None, 40), ("car_f60", None, 60)):
    sc.frame_set(fr)
    if pt is None:
        pt = proxy.matrix_world.translation
    v = world_to_camera_view(sc, cam, pt)
    print(f"VIEW {label} x={v.x:.2f} y={v.y:.2f} {'IN' if 0.05 < v.x < 0.95 and 0.05 < v.y < 0.95 and v.z > 0 else 'OUT OF FRAME'}", flush=True)
# physics check: where the car is after the hit
sc.frame_set(1)
for f in range(1, END + 1):
    sc.frame_set(f)
    if f in (f1 - 1, IMPACT, IMPACT + 10, END):
        p = proxy.matrix_world.translation
        print(f"CAR f{f} at ({p.x:.2f}, {p.y:.2f}, {p.z:.2f}) dist-to-tree {(p.xy - TREE.xy).length:.2f}", flush=True)
if os.environ.get("CHECK_ONLY") == "1":
    sys.exit(0)
if os.environ.get("BENCH"):
    # time one busy frame (just after the impact: debris, motion, shake) under different settings
    import time
    e = sc.eevee
    haze = [o for o in bpy.data.objects if o.name.startswith("haze")]
    base = dict(mb=sc.render.use_motion_blur, rt=e.use_raytracing, rtres=e.ray_tracing_options.resolution_scale, sh=(e.shadow_ray_count, e.shadow_step_count), shres=e.shadow_resolution_scale, samples=e.taa_render_samples, gi=e.fast_gi_method, vol=e.volumetric_tile_size)
    def apply(mb=None, rt=None, rtres=None, sh=None, shres=None, samples=None, gi=None, vol=None, nohaze=False):
        v = dict(base)
        v.update({k: x for k, x in dict(mb=mb, rt=rt, rtres=rtres, sh=sh, shres=shres, samples=samples, gi=gi, vol=vol).items() if x is not None})
        sc.render.use_motion_blur = v["mb"]
        e.use_raytracing = v["rt"]
        e.ray_tracing_options.resolution_scale = v["rtres"]
        e.shadow_ray_count, e.shadow_step_count = v["sh"]
        e.shadow_resolution_scale = v["shres"]
        e.taa_render_samples = v["samples"]
        e.fast_gi_method = v["gi"]
        e.volumetric_tile_size = v["vol"]
        for h in haze:
            h.hide_render = nohaze
    grass = [o for o in bpy.data.objects if o.name.startswith("grass")]
    lights = [o for o in bpy.data.objects if o.type == "LIGHT" and o.data.type != "SUN"]
    glare = next((n for n in sc.compositing_node_group.nodes if n.bl_idname == "CompositorNodeGlare"), None)
    def extra(name):
        for o in grass:
            o.visible_shadow = name != "grass casts no shadow"
        for o in lights:
            o.hide_render = name == "unlit lamps removed" and o.data.energy == 0
        if glare:
            glare.inputs["Quality"].default_value = "Medium" if name == "bloom medium" else "High"
        e.shadow_pool_size = "1024" if name == "shadow pool 1GB" else "512"
    tests = [
        ("new defaults", {}),
        ("shadow res 25%", dict(shres=0.25)),
        ("grass casts no shadow", {}),
        ("unlit lamps removed", {}),
        ("bloom medium", {}),
        ("shadow pool 1GB", {}),
        ("samples 12", dict(samples=12)),
    ]
    sc.frame_set(1)
    for f in range(1, 83):
        sc.frame_set(f)
    sc.render.filepath = OUT.replace(".mp4", "_bench.png")
    apply()
    bpy.ops.render.render(write_still=True)  # warm-up: shaders compile on the first render
    for name, kw in tests:
        apply(**kw)
        extra(name)
        t = time.time()
        sc.render.filepath = OUT.replace(".mp4", "_bench_" + name.split(" (")[0].replace(" ", "_").replace("%", "").replace("+", "") + ".png")
        bpy.ops.render.render(write_still=True)
        print(f"BENCH {time.time() - t:6.2f}s  {name}", flush=True)
    apply()
    extra("new defaults")
    if os.environ.get("BENCH_ANIM"):
        r = sc.render
        r.image_settings.media_type = "VIDEO"
        r.image_settings.file_format = "FFMPEG"
        r.ffmpeg.format = "MPEG4"
        r.ffmpeg.codec = "H264"
        r.filepath = OUT.replace(".mp4", "_anim.mp4")
        for label, wind in (("anim 10 frames, wind on", True), ("anim 10 frames, wind off", False)):
            for o in grass:
                if o.data.shape_keys:
                    o.data.shape_keys.animation_data.drivers[0].mute = not wind
            sc.frame_start, sc.frame_end = 82, 91
            t = time.time()
            bpy.ops.render.render(animation=True)
            print(f"BENCH {(time.time() - t) / 10:6.2f}s/frame  {label}", flush=True)
    sys.exit(0)
if os.environ.get("CLOSE"):
    # a close look at the wreck after it settles: from the front-left corner, 3.5 m away
    sc.frame_set(END)
    c = proxy.matrix_world.translation
    cam.animation_data_clear()
    for fc in []:
        pass
    pos = c + d * 4.2 + side * 2.8 + Vector((0, 0, 1.1))
    cam.location = pos
    cam.rotation_euler = (c + Vector((0, 0, 0.3)) - pos).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 22
    sc.render.filepath = OUT.replace(".mp4", "_close.png")
    bpy.ops.render.render(write_still=True)
    sys.exit(0)
if os.environ.get("DEBUG_GAS"):
    for f in (80, 84, 95, 105):
        sc.frame_set(f)
        for dom in fx._sims:
            ds = dom.modifiers["fluid"].domain_settings
            g = list(ds.density_grid)
            print(f"GAS f{f} {dom.name} cells {len(g)} sum {sum(g):.1f} cache {ds.cache_directory}", flush=True)
if os.environ.get("NOMB"):
    sc.render.use_motion_blur = False
if os.environ.get("NOHAZE"):
    for o in bpy.data.objects:
        if o.name.startswith("haze"):
            o.hide_render = True
if os.environ.get("STILLS"):
    for f in map(int, os.environ["STILLS"].split(",")):
        sc.frame_set(f)
        sc.render.filepath = OUT.replace(".mp4", f"_{f}.png")
        bpy.ops.render.render(write_still=True)
    sys.exit(0)
r = sc.render
r.image_settings.media_type = "VIDEO"
r.image_settings.file_format = "FFMPEG"
r.ffmpeg.format = "MPEG4"
r.ffmpeg.codec = "H264"
r.ffmpeg.constant_rate_factor = "HIGH"
r.filepath = OUT
bpy.ops.render.render(animation=True)
print("DONE", OUT, flush=True)
