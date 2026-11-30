# Weather and effects for the world. Rain is real rain: thousands of thin falling streaks that catch the light, shown
# only while the light preset is "storm" (world.preset keys it on and off).
import math
import os
import random
import bpy
import numpy as np
from . import geo, world


def _rain_mat():
    m = bpy.data.materials.get("rain")
    if m:
        return m
    m = bpy.data.materials.new("rain")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["UV"], sep.inputs[0])
    # brightest in the middle of each streak, fading to both ends and to the sides
    fade = nt.nodes.new("ShaderNodeMath")
    fade.operation = "SINE"
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = math.pi
    nt.links.new(sep.outputs["Y"], mul.inputs[0])
    nt.links.new(mul.outputs[0], fade.inputs[0])
    side = nt.nodes.new("ShaderNodeMath")
    side.operation = "SINE"
    mul2 = nt.nodes.new("ShaderNodeMath")
    mul2.operation = "MULTIPLY"
    mul2.inputs[1].default_value = math.pi
    nt.links.new(sep.outputs["X"], mul2.inputs[0])
    nt.links.new(mul2.outputs[0], side.inputs[0])
    a = nt.nodes.new("ShaderNodeMath")
    a.operation = "MULTIPLY"
    nt.links.new(fade.outputs[0], a.inputs[0])
    nt.links.new(side.outputs[0], a.inputs[1])
    k = nt.nodes.new("ShaderNodeMath")
    k.operation = "MULTIPLY"
    k.inputs[1].default_value = 0.45
    nt.links.new(a.outputs[0], k.inputs[0])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    gl = nt.nodes.new("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.1
    gl.inputs["Color"].default_value = (0.85, 0.9, 1.0, 1)
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = (0.75, 0.8, 0.9, 1)
    em.inputs[1].default_value = 0.35
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(gl.outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(k.outputs[0], mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(add.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    m.surface_render_method = "BLENDED"
    m.use_backface_culling = False
    return m


def rain(center=(0, 0, 0), size=(40, 60, 18), count=30000, seed=1, speed=9.0, fps=30, frames=(1, 10000)):
    """A box of falling rain around `center` (put it round where the camera looks). Streaks are 0.5-0.9 m long and
    fall at `speed` m/s, looping; the box only shows in the storm preset."""
    rng = np.random.default_rng(seed)
    n = count
    x = (rng.random(n) - 0.5) * size[0]
    y = (rng.random(n) - 0.5) * size[1]
    z = rng.random(n) * size[2]
    L = rng.uniform(0.5, 0.9, n)
    w = 0.012
    a = rng.uniform(0, math.pi, n)
    ca, sa = np.cos(a) * w, np.sin(a) * w
    lean = 0.06  # wind slant
    V = np.stack([
        np.stack([x - ca, y - sa, z], 1), np.stack([x + ca, y + sa, z], 1),
        np.stack([x + ca + lean * L, y + sa, z + L], 1), np.stack([x - ca + lean * L, y - sa, z + L], 1),
    ], 1).reshape(-1, 3)
    F = (np.arange(n)[:, None] * 4 + np.arange(4)[None, :])
    me = bpy.data.meshes.new("rain")
    me.from_pydata(V.tolist(), [], F.tolist())
    uv = me.uv_layers.new(name="UVMap")
    uv.data.foreach_set("uv", np.tile(np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float32), (n, 1)).ravel())
    me.materials.append(_rain_mat())
    ob = geo.obj("rain", me, at=(center[0], center[1], center[2]))
    ob.visible_shadow = False
    # falling: the box drops one height every size[2]/speed seconds, then jumps back up (a seamless loop)
    period = size[2] / speed * fps
    geo.key(ob, "location", center[2], frames[0], "LINEAR", 2)
    geo.key(ob, "location", center[2] - size[2], frames[0] + period, "LINEAR", 2)
    for fc in geo.fcurves(ob):
        if fc.data_path == "location":
            fc.modifiers.new("CYCLES")
    # a second copy above, so the loop never shows an empty band
    top = geo.obj("rain_top", me, at=(center[0], center[1], center[2] + size[2]), parent=ob)
    top.location = (0, 0, size[2])
    top.visible_shadow = False
    world.weather("rain", [ob, top])
    return ob


# --- physics: crashes, debris, smoke, camera shake ------------------------------------------------------------------

def _rb_world(end):
    sc = bpy.context.scene
    if sc.rigidbody_world is None:
        bpy.ops.rigidbody.world_add()
    rw = sc.rigidbody_world
    rw.point_cache.frame_start = 1
    rw.point_cache.frame_end = end
    rw.substeps_per_frame = 20
    rw.solver_iterations = 20
    if rw.collection is None:
        rw.collection = bpy.data.collections.new("RigidBodyWorld")
    return rw


def _rigid(ob, kind="ACTIVE", mass=1.0, shape="CONVEX_HULL", friction=0.6, bounce=0.15):
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.rigidbody.object_add(type=kind)
    rb = ob.rigid_body
    rb.mass = mass
    rb.collision_shape = shape
    rb.friction = friction
    rb.restitution = bounce
    rb.linear_damping = 0.08
    rb.angular_damping = 0.15
    ob.select_set(False)
    return rb


def solid(ob, shape="MESH"):
    """Makes something the crash can hit (a trunk, a wall, the ground): it never moves."""
    _rigid(ob, "PASSIVE", shape=shape)


def _release(ob, f):
    """Kinematic (follows its keyframes) until frame f, then real physics from there, keeping its speed."""
    rb = ob.rigid_body
    rb.kinematic = True
    rb.keyframe_insert("kinematic", frame=f - 1)
    rb.kinematic = False
    rb.keyframe_insert("kinematic", frame=f)


def drive(car_root, start, end, f0, f1, end_frame=300, mass=1300):
    """Drives a vehicle from start to end (x, y) between frames f0 and f1, then hands it to physics: from f1 it is a
    real 1.3 t body that hits whatever is solid, bounces, spins and stops. Returns the physics proxy."""
    from mathutils import Vector
    _rb_world(end_frame)
    a, b = Vector((*start, 0)), Vector((*end, 0))
    d = (b - a).normalized()
    heading = math.degrees(math.atan2(-d.x, d.y)) + 180  # front (-Y at heading 0) along d
    bpy.context.view_layer.update()
    vs = [car_root.matrix_world.inverted() @ (c.matrix_world @ v.co) for c in car_root.children_recursive if c.type == "MESH" for v in list(c.data.vertices)[::7]]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    size = mx - mn
    proxy = geo.box(f"{car_root.name}_body", (size.x * 0.95, size.y, size.z * 0.8), None, at=(a.x, a.y, size.z * 0.4 + 0.02))
    proxy.hide_render = True
    proxy.display_type = "WIRE"
    proxy.rotation_euler = (0, 0, math.radians(heading))
    car_root.parent = proxy
    car_root.location = (0, 0, -size.z * 0.4 - 0.02 - mn.z * 0 )
    car_root.rotation_euler = (0, 0, 0)
    _rigid(proxy, "ACTIVE", mass=mass, shape="BOX", friction=0.7, bounce=0.1)
    for f, p in ((f0, a), (f1, b)):
        proxy.location = (p.x, p.y, size.z * 0.4 + 0.02)
        proxy.keyframe_insert("location", frame=f)
    for fc in geo.fcurves(proxy):
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
    _release(proxy, f1)
    return proxy


def debris(at, f, velocity, count=14, colors=("#c8241c",), size=(0.05, 0.25), seed=1, glass=0.5, end_frame=300):
    """Pieces thrown from an impact at frame f: paint flakes and glass shards that fly out along `velocity` (m/s,
    with spread), tumble, land and settle on the ground. glass: the share that are glass."""
    from mathutils import Vector
    from .mats import paint
    from .props import tinted_glass
    _rb_world(end_frame)
    rng = np.random.default_rng(seed)
    v0 = Vector(velocity)
    out = []
    for i in range(count):
        s = rng.uniform(*size)
        is_glass = rng.random() < glass
        mat = tinted_glass((0.8, 0.85, 0.9), 0.55) if is_glass else paint(colors[i % len(colors)], 0.3, 0.3, 0)
        dims = (s, s * rng.uniform(0.4, 1.0), 0.01 if is_glass else s * rng.uniform(0.15, 0.5))
        p = Vector(at) + Vector(rng.normal(0, 0.15, 3))
        ob = geo.box(f"debris{seed}_{i}", dims, mat, at=tuple(p), rot=tuple(rng.uniform(0, 360, 3)))
        _rigid(ob, "ACTIVE", mass=0.3 if is_glass else 1.5, shape="BOX", bounce=0.3)
        v = v0 + Vector(rng.normal(0, 1, 3)) * (v0.length * 0.45) + Vector((0, 0, abs(rng.normal(2.5, 1.0))))
        geo.key(ob, "location", tuple(p - v * (2 / 30)), f - 2, "LINEAR")
        geo.key(ob, "location", tuple(p), f, "LINEAR")
        _release(ob, f)
        geo.visible(ob, f - 2)
        out.append(ob)
    return out


def shake(cam, f, strength=1.0, frames=14, speed=1.6):
    """Camera shake on an impact at frame f: a sharp jolt that decays over `frames` (strength 1 = a car crash seen
    up close). Works on top of any camera move (noise added to the camera's own keys)."""
    for path, idx, amp in (("location", 0, 0.06), ("location", 2, 0.05), ("rotation_euler", 0, 0.025), ("rotation_euler", 2, 0.03), ("rotation_euler", 1, 0.02)):
        if not any(fc.data_path == path and fc.array_index == idx for fc in geo.fcurves(cam)):
            cam.keyframe_insert(path, index=idx, frame=1)
        fc = next(fc for fc in geo.fcurves(cam) if fc.data_path == path and fc.array_index == idx)
        n = fc.modifiers.new("NOISE")
        n.scale = speed
        n.strength = amp * strength  # a short sharp jolt, not a rattle
        n.phase = 7 * idx + len(path)
        n.use_restricted_range = True
        n.frame_start = f
        n.frame_end = f + frames
        n.blend_in = 0
        n.blend_out = frames * 0.85


def crumple(car_root, f, amount=0.12, frames=3, length=4.4):
    """The front of a car crushes on impact at frame f: the body shortens by `amount` (share of its length) from the
    front, the rear staying put, and the nose dips a little."""
    s = 1 - amount
    geo.key(car_root, "scale", (1, 1, 1), f - 1)
    geo.key(car_root, "scale", (1.02, s, 0.97), f + frames)
    y = car_root.location.y
    geo.key(car_root, "location", y, f - 1, index=1)
    geo.key(car_root, "location", y + length / 2 * amount, f + frames, index=1)
    geo.key(car_root, "rotation_euler", 0.0, f - 1, index=0)
    geo.key(car_root, "rotation_euler", math.radians(-2.5), f + frames, index=0)


def jolt(objects, pivot, f, direction=(0, 1, 0), strength=2.0, frames=40):
    """Something big shudders when hit (a tree, a sign): it rocks about `pivot` away from the hit and settles."""
    from mathutils import Vector
    holder = geo.empty("jolt", at=pivot)
    bpy.context.view_layer.update()  # the holder's matrix must be current before parenting, or everything jumps
    for o in objects:
        mw = o.matrix_world.copy()
        o.parent = holder
        o.matrix_parent_inverse = holder.matrix_world.inverted()
        o.matrix_world = mw
    d = Vector(direction).normalized()
    axis = Vector((0, 0, 1)).cross(d)
    for k in range(0, frames + 1, 3):
        a = math.radians(strength) * math.exp(-k / (frames / 3)) * math.cos(k / 2.2)
        geo.key(holder, "rotation_euler", (axis.x * a, axis.y * a, 0), f + k)
    geo.key(holder, "rotation_euler", (0, 0, 0), f - 1)
    return holder


def _cracked_glass(front_y, centre):
    """Glass that shatters on cue (scene key "crack" 0 → 1): a spiderweb of white cracks (radial lines and rings
    round the point that took the hit) on the windscreen only (object y < front_y: the front of the glasshouse)."""
    from .props import tinted_glass
    m = tinted_glass().copy()
    m.name = "cracked_glass"
    nt = m.node_tree
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    glass_sh = out.inputs[0].links[0].from_socket
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sub = nt.nodes.new("ShaderNodeVectorMath")
    sub.operation = "SUBTRACT"
    sub.inputs[1].default_value = centre
    nt.links.new(tc.outputs["Object"], sub.inputs[0])
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(sub.outputs[0], sep.inputs[0])
    # polar coordinates across the screen (x across, z up)
    ang = nt.nodes.new("ShaderNodeMath")
    ang.operation = "ARCTAN2"
    nt.links.new(sep.outputs["Z"], ang.inputs[0])
    nt.links.new(sep.outputs["X"], ang.inputs[1])
    dist = nt.nodes.new("ShaderNodeVectorMath")
    dist.operation = "LENGTH"
    nt.links.new(sub.outputs[0], dist.inputs[0])
    wob = nt.nodes.new("ShaderNodeTexNoise")
    wob.inputs["Scale"].default_value = 6.0
    nt.links.new(tc.outputs["Object"], wob.inputs["Vector"])
    a2 = nt.nodes.new("ShaderNodeMath")
    a2.operation = "MULTIPLY_ADD"
    a2.inputs[1].default_value = 9.0  # ~18 radial cracks
    nt.links.new(ang.outputs[0], a2.inputs[0])
    nt.links.new(wob.outputs["Fac"], a2.inputs[2])
    radial = nt.nodes.new("ShaderNodeMath")
    radial.operation = "SINE"
    nt.links.new(a2.outputs[0], radial.inputs[0])
    rabs = nt.nodes.new("ShaderNodeMath")
    rabs.operation = "ABSOLUTE"
    nt.links.new(radial.outputs[0], rabs.inputs[0])
    rl = nt.nodes.new("ShaderNodeMapRange")
    rl.inputs["From Min"].default_value = 0.0
    rl.inputs["From Max"].default_value = 0.06
    rl.inputs["To Min"].default_value = 1.0
    rl.inputs["To Max"].default_value = 0.0
    nt.links.new(rabs.outputs[0], rl.inputs[0])
    d2 = nt.nodes.new("ShaderNodeMath")
    d2.operation = "MULTIPLY_ADD"
    d2.inputs[1].default_value = 40.0
    nt.links.new(dist.outputs["Value"], d2.inputs[0])
    nt.links.new(wob.outputs["Fac"], d2.inputs[2])
    ring = nt.nodes.new("ShaderNodeMath")
    ring.operation = "SINE"
    nt.links.new(d2.outputs[0], ring.inputs[0])
    gabs = nt.nodes.new("ShaderNodeMath")
    gabs.operation = "ABSOLUTE"
    nt.links.new(ring.outputs[0], gabs.inputs[0])
    gl = nt.nodes.new("ShaderNodeMapRange")
    gl.inputs["From Min"].default_value = 0.0
    gl.inputs["From Max"].default_value = 0.05
    gl.inputs["To Min"].default_value = 1.0
    gl.inputs["To Max"].default_value = 0.0
    nt.links.new(gabs.outputs[0], gl.inputs[0])
    near = nt.nodes.new("ShaderNodeMapRange")  # rings only near the centre, radial lines reach further
    near.inputs["From Min"].default_value = 0.15
    near.inputs["From Max"].default_value = 0.45
    near.inputs["To Min"].default_value = 1.0
    near.inputs["To Max"].default_value = 0.0
    nt.links.new(dist.outputs["Value"], near.inputs[0])
    gm = nt.nodes.new("ShaderNodeMath")
    gm.operation = "MULTIPLY"
    nt.links.new(gl.outputs[0], gm.inputs[0])
    nt.links.new(near.outputs[0], gm.inputs[1])
    reach = nt.nodes.new("ShaderNodeMapRange")
    reach.inputs["From Min"].default_value = 0.4
    reach.inputs["From Max"].default_value = 0.9
    reach.inputs["To Min"].default_value = 1.0
    reach.inputs["To Max"].default_value = 0.0
    nt.links.new(dist.outputs["Value"], reach.inputs[0])
    rm = nt.nodes.new("ShaderNodeMath")
    rm.operation = "MULTIPLY"
    nt.links.new(rl.outputs[0], rm.inputs[0])
    nt.links.new(reach.outputs[0], rm.inputs[1])
    both = nt.nodes.new("ShaderNodeMath")
    both.operation = "MAXIMUM"
    nt.links.new(rm.outputs[0], both.inputs[0])
    nt.links.new(gm.outputs[0], both.inputs[1])
    sy = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sy.inputs[0])
    ws = nt.nodes.new("ShaderNodeMath")
    ws.operation = "LESS_THAN"
    ws.inputs[1].default_value = front_y
    nt.links.new(sy.outputs["Y"], ws.inputs[0])
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_type = "VIEW_LAYER"
    at.attribute_name = "crack"
    k1 = nt.nodes.new("ShaderNodeMath")
    k1.operation = "MULTIPLY"
    nt.links.new(both.outputs[0], k1.inputs[0])
    nt.links.new(ws.outputs[0], k1.inputs[1])
    k = nt.nodes.new("ShaderNodeMath")
    k.operation = "MULTIPLY"
    nt.links.new(k1.outputs[0], k.inputs[0])
    nt.links.new(at.outputs["Fac"], k.inputs[1])
    white = nt.nodes.new("ShaderNodeBsdfDiffuse")
    white.inputs[0].default_value = (0.92, 0.94, 0.96, 1)
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(k.outputs[0], mix.inputs[0])
    nt.links.new(glass_sh, mix.inputs[1])
    nt.links.new(white.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    return m


def wreck(car_root, hit_x, f, depth=1.1, width=0.55, crush=1.3, frames=3, seed=4):
    """Real crash damage on impact at frame f, into a pole or tree trunk hit at car-local x = hit_x: the front of the
    actual body folds back in a V around the trunk (deepest at the trunk, `depth` m), the panels behind it crumple
    over `crush` m, the bonnet buckles up, and the windscreen cracks. Done with a shape key on each part of this car
    (its own copy of the meshes), keyed from 0 to 1 over `frames` frames."""
    from mathutils import Vector, noise as mnoise
    parts = [c for c in car_root.children if c.type == "MESH"]
    ymin = min(v.co.y for c in parts for v in c.data.vertices)
    zmax = max(v.co.z for c in parts for v in c.data.vertices)
    sc = bpy.context.scene
    sc["crack"] = 0.0
    for c in parts:
        c.data = c.data.copy()
        if not c.data.shape_keys:
            c.shape_key_add(name="rest")
        sk = c.shape_key_add(name="wreck", from_mix=False)
        for i, v in enumerate(c.data.vertices):
            p = v.co
            lat = math.exp(-((p.x - hit_x) / width) ** 2)
            d = depth * (0.35 + 0.65 * lat)  # the whole front gives a little, the trunk side the most
            t = p.y - ymin
            if t > d + crush:
                continue
            nt = d + t * crush / (d + crush)  # squeeze [0, d+crush] into [d, d+crush]
            squeeze = 1 - nt / (d + crush)
            q = Vector((p.x, ymin + nt, p.z))
            # crumple folds: wrinkles across the panels, strongest where the metal was squeezed most
            n = Vector((mnoise.noise(p * 7 + Vector((seed, 0, 0))), mnoise.noise(p * 7 + Vector((0, seed, 0))), mnoise.noise(p * 7 + Vector((0, 0, seed)))))
            q += n * 0.11 * squeeze
            # the bonnet buckles up into a tent behind the trunk, and the panels pull in towards the trunk
            if p.z > 0.55 * zmax:
                q.z += 0.38 * squeeze * (0.4 + 0.6 * lat) * math.sin(min(1.0, t / (d + crush)) * math.pi)
            q.x += (hit_x - p.x) * 0.25 * squeeze * lat
            sk.data[i].co = q
        sk.value = 0.0
        sk.keyframe_insert("value", frame=f - 1)
        sk.value = 1.0
        sk.keyframe_insert("value", frame=f + frames)
    # the windscreen: the glass in front of the steering wheel cracks round the point the driver's side took
    glass = [c for c in parts if "windshield" in c.name.lower() or "windscreen" in c.name.lower()]
    steer = [c for c in parts if "steering" in c.name.lower()]
    if glass:
        gy = [v.co.y for v in glass[0].data.vertices]
        sy = (sum(v.co.y for v in steer[0].data.vertices) / len(steer[0].data.vertices)) if steer else min(gy) + 0.6
        gz = [v.co.z for v in glass[0].data.vertices]
        centre = (hit_x * 0.5, (min(gy) + sy) / 2, (min(gz) + max(gz)) / 2)
        cm = _cracked_glass(max(gy) + 0.01, centre)  # the whole windscreen part
        for c in glass:
            for s_ in c.material_slots:
                s_.link = "OBJECT"
                s_.material = cm
    geo.key(sc, '["crack"]', 0.0, f - 1)
    geo.key(sc, '["crack"]', 1.0, f + 1)


def break_off(car_root, words, f, velocity=(0, 0, 0), end_frame=300, seed=5):
    """Parts that tear off on impact at frame f (the front bumper, the headlight lenses, a mirror): from f each one is
    a separate piece with real physics, thrown with `velocity` (world m/s, plus spin), and the car loses it.
    Call after the car's motion is set up (it plays the scene to f to find where the parts are)."""
    from mathutils import Vector
    rng = np.random.default_rng(seed)
    _rb_world(end_frame)
    targets = [c for c in car_root.children if c.type == "MESH" and any(w in c.name.lower() for w in words)]
    sc = bpy.context.scene
    keep = sc.frame_current
    sc.frame_set(f)
    mats = [c.matrix_world.copy() for c in targets]
    sc.frame_set(keep)
    out = []
    for c, mw in zip(targets, mats):
        piece = geo.obj(f"{c.name}_off", c.data.copy())
        for s in c.material_slots:
            pass
        piece.matrix_world = mw
        # its own pivot at its middle, so it tumbles like a loose part
        cen = sum((v.co for v in piece.data.vertices), Vector()) / max(1, len(piece.data.vertices))
        piece.data.transform(__import__("mathutils").Matrix.Translation(-cen))
        piece.location = mw @ cen
        _rigid(piece, "ACTIVE", mass=6.0, shape="CONVEX_HULL", bounce=0.25)
        v = Vector(velocity) + Vector(rng.normal(0, 1.2, 3))
        p = piece.location.copy()
        geo.key(piece, "location", tuple(p - v * (2 / 30)), f - 2, "LINEAR")
        geo.key(piece, "location", tuple(p), f, "LINEAR")
        _release(piece, f)
        geo.visible(piece, f - 2)
        geo.visible(c, 0, f - 2)  # the part on the car disappears as its loose copy takes over
        out.append(piece)
    return out


# --- real smoke, steam, dust and fire (Mantaflow gas simulation) ---------------------------------------------------
# Each call sets up a small simulation box round its source; bake_sims() runs them all once the scene is built
# (blender/assemble.py does this). Baking a 3 s plume takes ~10-40 s and well under 1 GB.

GAS = {
    # colour, density in the render, heat (rise), dissolve frames, starting upward speed, turbulence, sideways drift
    "steam": dict(color=(0.95, 0.96, 0.98), density=7.0, heat=2.2, dissolve=28, up=1.4, vort=0.3, drift=0.35, flame=False),
    "smoke": dict(color=(0.06, 0.06, 0.065), density=14.0, heat=1.6, dissolve=70, up=1.0, vort=0.35, drift=0.25, flame=False),
    "dust": dict(color=(0.62, 0.53, 0.42), density=6.0, heat=0.1, dissolve=40, up=0.3, vort=0.4, drift=0.5, flame=False),
    "fire": dict(color=(0.08, 0.075, 0.07), density=10.0, heat=3.0, dissolve=50, up=1.2, vort=0.45, drift=0.2, flame=True),
}
_sims = []
CACHE_DIR = None  # where simulations bake (blender/assemble.py points it into the project's blender/cache)


def _gas_mat(kind, amount=1.0):
    p = dict(GAS[kind])
    p["density"] *= amount
    m = bpy.data.materials.new(f"gas_{kind}")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    pv = nt.nodes.new("ShaderNodeVolumePrincipled")
    pv.inputs["Color"].default_value = (*p["color"], 1)
    pv.inputs["Density"].default_value = p["density"]
    pv.inputs["Anisotropy"].default_value = 0.3 if kind == "steam" else 0.0
    if kind in ("smoke", "fire"):  # soot absorbs light: dark, heavy smoke instead of grey mist
        pv.inputs["Absorption Color"].default_value = (0.02, 0.02, 0.02, 1)
    # fade to nothing near the box's walls and top, so smoke leaving the simulation never shows a straight edge
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    edge = None
    for axis, lo in (("X", True), ("Y", True), ("Z", False)):
        a = nt.nodes.new("ShaderNodeMath")
        a.operation = "MULTIPLY"
        b = nt.nodes.new("ShaderNodeMath")
        b.operation = "SUBTRACT"
        b.inputs[0].default_value = 1.0
        nt.links.new(sep.outputs[axis], b.inputs[1])
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.0
        mr.inputs["From Max"].default_value = 0.18
        nt.links.new(b.outputs[0], mr.inputs[0])  # distance to the far wall / top
        if lo:
            mr2 = nt.nodes.new("ShaderNodeMapRange")
            mr2.inputs["From Min"].default_value = 0.0
            mr2.inputs["From Max"].default_value = 0.18
            nt.links.new(sep.outputs[axis], mr2.inputs[0])  # distance to the near wall
            nt.links.new(mr.outputs[0], a.inputs[0])
            nt.links.new(mr2.outputs[0], a.inputs[1])
            f_ = a.outputs[0]
        else:
            f_ = mr.outputs[0]
        if edge is None:
            edge = f_
        else:
            m2 = nt.nodes.new("ShaderNodeMath")
            m2.operation = "MULTIPLY"
            nt.links.new(edge, m2.inputs[0])
            nt.links.new(f_, m2.inputs[1])
            edge = m2.outputs[0]
    dens = nt.nodes.new("ShaderNodeAttribute")
    dens.attribute_name = "density"
    dm = nt.nodes.new("ShaderNodeMath")
    dm.operation = "MULTIPLY"
    nt.links.new(dens.outputs["Fac"], dm.inputs[0])
    nt.links.new(edge, dm.inputs[1])
    dk = nt.nodes.new("ShaderNodeMath")
    dk.operation = "MULTIPLY"
    dk.inputs[1].default_value = p["density"]
    nt.links.new(dm.outputs[0], dk.inputs[0])
    nt.links.new(dk.outputs[0], pv.inputs["Density"])
    pv.inputs["Density Attribute"].default_value = ""
    if p["flame"]:
        # flames glow orange-yellow from the simulation's "flame" field and light up their surroundings
        fl = nt.nodes.new("ShaderNodeAttribute")
        fl.attribute_name = "flame"
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
        ramp.color_ramp.elements[1].position = 0.6
        ramp.color_ramp.elements[1].color = (1.0, 0.45, 0.08, 1)
        hot = ramp.color_ramp.elements.new(1.0)
        hot.color = (1.0, 0.85, 0.45, 1)
        nt.links.new(fl.outputs["Fac"], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], pv.inputs["Emission Color"])
        k = nt.nodes.new("ShaderNodeMath")
        k.operation = "MULTIPLY"
        k.inputs[1].default_value = 40.0
        nt.links.new(fl.outputs["Fac"], k.inputs[0])
        nt.links.new(k.outputs[0], pv.inputs["Emission Strength"])
    nt.links.new(pv.outputs[0], out.inputs["Volume"])
    return m


def gas(kind, at, f_start, f_end, size=1.0, box=(5.0, 5.0, 7.0), wind=(0.0, 0.0), res=72, cache=None, follow=None, amount=1.0):
    """Real smoke/steam/dust/fire pouring out at `at` from frame f_start to f_end (it keeps drifting and fading after).
    size: the source's radius in metres (0.3 = a car bonnet, 1 = a burning bin). box: the simulation's size round it
    (x, y, height); the top is open so a plume never flattens. wind: drift (x, y) in m/s. follow: an object the source
    rides on (a moving car). amount: how thick (1 normal, 2-3 a big crash billow). Baked with bake_sims()."""
    from mathutils import Vector
    p = GAS[kind]
    n = len(_sims)
    src = geo.sphere(f"gas_src{n}", max(0.08, size), None, at=tuple(Vector(at)))
    src.hide_render = True
    src.display_type = "WIRE"
    if follow is not None:
        bpy.context.view_layer.update()
        src.parent = follow
        src.matrix_parent_inverse = follow.matrix_world.inverted()
    m = src.modifiers.new("fluid", "FLUID")
    m.fluid_type = "FLOW"
    fs = m.flow_settings
    fs.flow_type = "BOTH" if p["flame"] else "SMOKE"
    fs.flow_behavior = "INFLOW"
    fs.flow_source = "MESH"
    fs.surface_distance = 0.4 * max(0.3, size)
    fs.smoke_color = p["color"]
    fs.temperature = p["heat"]
    fs.use_initial_velocity = True
    fs.velocity_coord = (wind[0] * 0.5, wind[1] * 0.5, p["up"])
    if p["flame"]:
        fs.fuel_amount = 1.2
    # on only between f_start and f_end
    for f, on in ((f_start - 1, False), (f_start, True), (f_end, False)):
        fs.use_plane_init = False
        fs.density = 1.6 * min(2.0, amount) if on else 0.0
        fs.keyframe_insert("density", frame=f)
        if p["flame"]:
            fs.fuel_amount = 1.2 if on else 0.0
            fs.keyframe_insert("fuel_amount", frame=f)
    c = Vector(at)
    # the box sits on the ground (nothing cut off below the source) and leans downwind so drifting smoke stays inside
    lean = (wind[0] * box[0] * 0.18, wind[1] * box[1] * 0.18)
    dom = geo.box(f"gas_dom{n}", box, _gas_mat(kind, amount), at=(c.x + lean[0], c.y + lean[1], 0.0), base=True)
    dom.visible_shadow = kind in ("smoke", "fire")
    d = dom.modifiers.new("fluid", "FLUID")
    d.fluid_type = "DOMAIN"
    ds = d.domain_settings
    ds.domain_type = "GAS"
    ds.resolution_max = res
    ds.use_noise = True
    ds.noise_scale = 2
    ds.noise_strength = 1.2
    ds.alpha = 0.6 if kind != "dust" else 1.6  # dust is heavy: it rolls along the ground
    ds.beta = 1.6
    ds.vorticity = p["vort"]
    ds.use_dissolve_smoke = True
    ds.dissolve_speed = p["dissolve"]
    ds.use_dissolve_smoke_log = True
    ds.use_collision_border_top = False
    ds.use_collision_border_front = ds.use_collision_border_back = False
    ds.use_collision_border_left = ds.use_collision_border_right = False
    if p["flame"]:
        ds.flame_vorticity = 0.6
        ds.burning_rate = 0.8
        ds.flame_smoke = 1.2
    ds.cache_type = "ALL"
    # end first: Blender clamps start to the current end (default 250), so start-first bakes from 250 on (GBs of cache)
    ds.cache_frame_end = f_end + p["dissolve"] * 2
    ds.cache_frame_start = max(1, f_start - 2)
    ds.cache_directory = cache or os.path.join(CACHE_DIR or bpy.app.tempdir, f"gas{n}")
    # drift comes from the source's own sideways push (fs.velocity_coord): a wind force field flattens the plume
    if p["flame"]:
        light = bpy.data.lights.new(f"gas_fire_light{n}", "POINT")
        light.color = (1.0, 0.55, 0.2)
        light.shadow_soft_size = max(0.3, size)
        lo = geo.obj(f"gas_fire_light{n}", light, at=tuple(c + Vector((0, 0, 0.6))))
        for f, e in ((f_start - 1, 0.0), (f_start + 6, 900.0 * max(0.5, size)), (f_end, 900.0 * max(0.5, size)), (f_end + 20, 0.0)):
            light.energy = e
            light.keyframe_insert("energy", frame=f)
        if follow is not None:
            lo.parent = src
    _sims.append(dom)
    # (no visibility keys: an empty simulation renders nothing, and a hidden domain can't bake)
    return dom


def bake_sims(log=print):
    """Bakes every gas() simulation (after the whole scene is built, so they see their final motion)."""
    import time
    sc = bpy.context.scene
    for dom in _sims:
        t = time.time()
        with bpy.context.temp_override(object=dom, active_object=dom, scene=sc):
            bpy.ops.fluid.bake_all()
        log(f"BAKED {dom.name} {time.time() - t:.1f}s")


# -- cartoon accents (keyframed, no simulation: instant to build) ------------------------------------------------------

def puff(at, f, color="#efe9df", count=9, size=0.1, spread=0.45, frames=14, seed=1):
    """A cartoon dust puff at frame f: soft balls burst out round `at`, swell, drift up and shrink away. A landing,
    a slam on a desk, something dropped, a figure popping up out of a hole, a car stopping."""
    from mathutils import Vector
    from .mats import paint
    rng = random.Random(seed)
    mat = paint(color, 0.95, 0.0, 0.0)
    out = []
    for i in range(count):
        a = 2 * math.pi * i / count + rng.uniform(-0.35, 0.35)
        d = Vector((math.cos(a), math.sin(a), rng.uniform(0.15, 0.7)))
        ob = geo.sphere(f"puff{seed}_{i}", size * rng.uniform(0.6, 1.25), mat, at=at, seg=12)
        end = Vector(at) + d * spread * rng.uniform(0.6, 1.1)
        geo.key(ob, "location", tuple(at), f)
        geo.key(ob, "location", tuple(end), f + frames)
        for fr, s in ((f - 1, 0.0001), (f + 3, 1.0), (f + frames, 0.0001)):
            geo.key(ob, "scale", (s, s, s), fr)
        geo.visible(ob, f, f + frames + 1)
        out.append(ob)
    return out


def sparkle(at, f, color="#ffe066", count=5, size=0.07, spread=0.35, frames=16, seed=1):
    """Glowing stars that pop out round `at` at frame f, spin and wink out: money, a great idea, something shiny,
    a win. They face -y (towards a camera in front)."""
    from mathutils import Vector
    from .mats import glow
    rng = random.Random(seed)
    mat = glow(color, 4.0)
    out = []
    for i in range(count):
        a = 2 * math.pi * i / count + rng.uniform(-0.4, 0.4)
        r = size * rng.uniform(0.7, 1.3)
        pts = [((r if k % 2 == 0 else r * 0.38) * math.cos(math.pi * k / 4), (r if k % 2 == 0 else r * 0.38) * math.sin(math.pi * k / 4)) for k in range(8)]
        p = Vector(at) + Vector((math.cos(a), 0, math.sin(a))) * spread * rng.uniform(0.5, 1.0)
        ob = geo.shape(f"sparkle{seed}_{i}", pts, mat, at=tuple(p), rot=(90, 0, 0), depth=0.004)
        d = f + rng.randint(0, 5)
        for fr, s in ((d - 1, 0.0001), (d + 3, 1.3), (d + 6, 1.0), (d + frames, 0.0001)):
            geo.key(ob, "scale", (s, s, s), fr)
        geo.key(ob, "rotation_euler", (math.radians(90), math.radians(rng.uniform(-30, 30)), 0), d)
        geo.key(ob, "rotation_euler", (math.radians(90), math.radians(rng.uniform(60, 120)), 0), d + frames)
        geo.visible(ob, d, d + frames + 1)
        out.append(ob)
    return out
