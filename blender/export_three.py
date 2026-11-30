# Exports Blender scenes of one place to three.js (the three.js test): the set, the cast and the props as one .glb (no
# grass, haze or sky: three.js makes those itself), and as JSON: the camera per frame, every moving object's matrix and
# visibility per frame (the cast, props a scene animates), the cast's arm and leg lines, and the lights.
# Coordinates are three.js's (y up): Blender (x, y, z) → (x, z, -y).
#   blender -b --factory-startup -P blender/export_three.py -- <project_dir> <scene number or a-b> <out_dir>
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402
import assemble  # noqa: E402

SKIP = ("lawn", "strip", "haze", "cloud", "rain", "sky", "sun_disc", "moon", "_ground_solid")
Y_UP = Matrix.Rotation(-math.pi / 2, 4, "X")


def v3(v):
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]


def unlink_empty_textures(path):
    """Removes material slots that point at a texture with no picture (Blender sometimes fails to save one, and
    three.js then refuses the whole file)."""
    import struct
    raw = open(path, "rb").read()
    jlen = struct.unpack("<I", raw[12:16])[0]
    g = json.loads(raw[20:20 + jlen])
    bad = {i for i, t in enumerate(g.get("textures", [])) if "source" not in t and not t.get("extensions", {}).get("EXT_texture_webp")}
    if not bad:
        return

    def clean(d):
        for k in list(d):
            v = d[k]
            if isinstance(v, dict) and v.get("index") in bad and k.endswith("Texture"):
                del d[k]
            elif isinstance(v, dict):
                clean(v)
    for m in g.get("materials", []):
        clean(m)
    js = json.dumps(g, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    rest = raw[20 + jlen:]
    body = struct.pack("<I", len(js)) + b"JSON" + js + rest
    open(path, "wb").write(struct.pack("<III", 0x46546C67, 2, 12 + len(body)) + body)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    project, out = argv[0], argv[2]
    a, z = (int(x) for x in (argv[1] + "-" + argv[1]).split("-")[:2])  # "4-12" or "1"
    n = f"{a}" if a == z else f"{a}-{z}"
    os.makedirs(out, exist_ok=True)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    assemble.nature.WIND = False
    b = assemble.Build(project, "check", only=set(range(a - 1, z)))
    sc = b.run()
    s = b.scenes[a - 1]
    k = assemble.Scene(b, a - 1, s)
    k1 = assemble.Scene(b, z - 1, b.scenes[z - 1])
    land = k.at(s["camera"]["land"])

    # the camera and the cast, every frame of the scene: each cast part's matrix (three.js's, column-major) and whether
    # it shows, and the arm and leg lines' points (three.js draws them as tubes)
    cam = sc.camera
    frames = []
    limbs = {f.limbs[key].name: f.limbs[key] for f in b.figures.values() for key in f.limbs}

    def animated(o):
        x = o
        while x is not None:
            if (x.animation_data and x.animation_data.action) or len(x.constraints) or (x.data is not None and getattr(x.data, "animation_data", None) and x.data.animation_data.action):
                return True
            x = x.parent
        return False
    cast_coll = bpy.data.collections["cast"].all_objects
    parts = [o for o in sc.objects if o.type in {"MESH", "CURVE", "FONT"} and o.name not in limbs and (o.name in cast_coll or animated(o))]
    key = {o: o.name + ("_mesh" if o.type != "MESH" else "") for o in parts}  # curves and text are exported as meshes
    cast = {key[o]: {"m": [], "v": []} for o in parts}
    lines = {name: [] for name in limbs}
    yi = Y_UP.inverted()
    for f in range(k.f0, k1.f1):
        sc.frame_set(f)
        for o in parts:
            m3 = Y_UP @ o.matrix_world @ yi
            cast[key[o]]["m"].append([round(m3[r][c], 5) for c in range(4) for r in range(4)])
            cast[key[o]]["v"].append(not o.hide_render)
        for name, o in limbs.items():
            lines[name].append([v3(o.matrix_world @ __import__("mathutils").Vector(p.co[:3])) for p in o.data.splines[0].points])
        m = Y_UP @ cam.matrix_world
        q = m.to_quaternion()
        fov = math.degrees(2 * math.atan(cam.data.sensor_height / 2 / cam.data.lens))
        frames.append({"p": v3(cam.matrix_world.translation), "q": [round(q.x, 5), round(q.y, 5), round(q.z, 5), round(q.w, 5)], "fov": round(fov, 3)})

    for t in cast.values():  # a track that never changes is stored once
        for kk in ("m", "v"):
            if all(x == t[kk][0] for x in t[kk]):
                t[kk] = t[kk][:1]
    # the pose on the first landing word; the lights
    sc.frame_set(land)
    lights = []
    for o in sc.objects:
        if o.type == "LIGHT" and not o.hide_render:
            d = (o.matrix_world.to_3x3() @ __import__("mathutils").Vector((0, 0, -1))).normalized()
            lights.append({"name": o.name, "type": o.data.type, "p": v3(o.matrix_world.translation), "dir": v3(d),
                           "color": [round(c, 3) for c in o.data.color], "energy": round(o.data.energy, 2)})

    # freeze that pose: the exporter re-evaluates frame 0 otherwise (the wrong face, the cast parked under the ground)
    for o in sc.objects:
        o.animation_data_clear()
        if o.data is not None and hasattr(o.data, "animation_data_clear"):
            o.data.animation_data_clear()
    # and flatten it: every object keeps exactly where it is now, with no parent or constraint (glTF drops constraints,
    # so the hat on the head came out huge and in the wrong place)
    bpy.context.view_layer.update()
    worlds = {o: o.matrix_world.copy() for o in sc.objects}
    for o, mw in worlds.items():
        o.constraints.clear()
        o.parent = None
        o.matrix_world = mw
    bpy.context.view_layer.update()
    # curves (the arms, legs, outlines) as meshes at this frame: glTF only carries meshes
    dg = bpy.context.evaluated_depsgraph_get()
    for o in list(sc.objects):
        if o.name in limbs:
            o.hide_render = True
        elif o.type in {"CURVE", "FONT"} and (not o.hide_render or o in key):
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
            m = bpy.data.objects.new(o.name + "_mesh", me)
            for c in o.users_collection:
                c.objects.link(m)
            m.matrix_world = o.matrix_world.copy()
            o.hide_render = True
    for o in list(sc.objects):
        if any(w in o.name.lower() for w in SKIP) or not o.visible_get():  # the model library's raw copies, hidden faces
            o.hide_render = True
    for o in parts:  # every face, sticker and moving prop goes in: the per-frame visibility decides what shows
        bpy.data.objects[key[o]].hide_render = False
    for im in bpy.data.images:  # a browser preview: 2K textures are plenty on a phone screen
        if im.has_data and (im.size[0] > 2048 or im.size[1] > 2048):
            k2 = 2048 / max(im.size)
            im.scale(max(1, int(im.size[0] * k2)), max(1, int(im.size[1] * k2)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"scene{n}.glb"), export_format="GLB", use_renderable=True,
                              export_apply=True, export_animations=False, export_cameras=False, export_lights=False,
                              export_image_format="WEBP", export_image_quality=80,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
    unlink_empty_textures(os.path.join(out, f"scene{n}.glb"))
    json.dump({"fps": assemble.FPS, "f0": k.f0, "land": land, "camera": frames, "lights": lights, "light": s["light"], "set": s["set"], "location": s["location"],
               "cast": cast, "limbs": {"radius": assemble.figure.LIMB_R, "color": assemble.figure.INK, "lines": lines}},
              open(os.path.join(out, f"scene{n}.json"), "w"))
    print(f"EXPORTED scene {n}: {len(frames)} frames, {len(lights)} lights, {len(cast)} moving", flush=True)


main()
