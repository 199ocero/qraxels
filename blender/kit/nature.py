# Nature for the Blender Shorts, aimed at the reference's lush stylized look: oaks with real branching and clumps of
# individual leaves, grass of mixed heights (dark roots, sunlit yellow-green tips, a few dry blades), wildflowers,
# golden crop fields in rows, fences, bushes.
import json
import math
import os
import random
import bpy
import numpy as np
from mathutils import Vector
from . import geo
from .mats import ASSETS, pbr, paint, rgb

# --- materials -----------------------------------------------------------------------------------------------------


def _foliage_mat(name, translucency=0.35, rough=0.55):
    """Leaves and grass: colour from the mesh's "Col" attribute, lit from behind as well (translucent)."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_name = "Col"
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Roughness"].default_value = rough
    p.inputs["Specular IOR Level"].default_value = 0.35
    tr = nt.nodes.new("ShaderNodeBsdfTranslucent")
    bright = nt.nodes.new("ShaderNodeHueSaturation")
    bright.inputs["Value"].default_value = 1.4
    bright.inputs["Saturation"].default_value = 1.15
    nt.links.new(at.outputs["Color"], bright.inputs["Color"])
    nt.links.new(bright.outputs[0], tr.inputs[0])
    nt.links.new(at.outputs["Color"], p.inputs["Base Color"])
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = translucency
    nt.links.new(p.outputs[0], mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    m.use_backface_culling = False
    return m


def _colored_mesh(name, verts, faces, cols, mat, at=(0, 0, 0), domain="POINT"):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.tolist() if isinstance(verts, np.ndarray) else verts, [], faces.tolist() if isinstance(faces, np.ndarray) else faces)
    a = me.color_attributes.new("Col", "FLOAT_COLOR", domain)
    a.data.foreach_set("color", np.asarray(cols, dtype=np.float32).ravel())
    me.materials.append(mat)
    return geo.obj(name, me, at=at)


# --- leaves --------------------------------------------------------------------------------------------------------

# Leaf tint (linear), multiplied over the leaf photo: deep shade → sunlit yellow-green, like the reference's oaks.
LEAF = np.array([rgb("#7fb05e")[:3], rgb("#a2cf6e")[:3], rgb("#c2e37c")[:3], rgb("#dcef8a")[:3], rgb("#f0f7a0")[:3]], dtype=np.float32)
SPRITES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sprites.json")))
MODELS = os.path.join(ASSETS, "models")


def _photo_mat(name, kind, translucency=0.35, rough=0.55, sat=1.45, val=1.25):
    """Real leaf or blade photos (Poly Haven, on black) as cut-out cards, tinted by the mesh's "Col" attribute and
    pushed towards the reference's vivid greens. Black becomes transparent."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(MODELS, SPRITES[kind]["image"]), check_existing=True)
    tex.interpolation = "Cubic"
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_name = "Col"
    mul = nt.nodes.new("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs[0].default_value = 1
    nt.links.new(tex.outputs["Color"], mul.inputs[6])
    nt.links.new(at.outputs["Color"], mul.inputs[7])
    hs = nt.nodes.new("ShaderNodeHueSaturation")
    hs.inputs["Saturation"].default_value = sat
    hs.inputs["Value"].default_value = val * 1.6
    nt.links.new(mul.outputs[2], hs.inputs["Color"])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Roughness"].default_value = rough
    p.inputs["Specular IOR Level"].default_value = 0.3
    nt.links.new(hs.outputs[0], p.inputs["Base Color"])
    tr = nt.nodes.new("ShaderNodeBsdfTranslucent")
    nt.links.new(hs.outputs[0], tr.inputs[0])
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = translucency
    nt.links.new(p.outputs[0], mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    # cut-out: the photo's brightness → alpha
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex.outputs["Color"], sep.inputs[0])
    mx = nt.nodes.new("ShaderNodeMath")
    mx.operation = "MAXIMUM"
    nt.links.new(sep.outputs[0], mx.inputs[0])
    nt.links.new(sep.outputs[1], mx.inputs[1])
    cut = nt.nodes.new("ShaderNodeMapRange")
    cut.inputs["From Min"].default_value = 0.035
    cut.inputs["From Max"].default_value = 0.09
    nt.links.new(mx.outputs[0], cut.inputs[0])
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    a = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(cut.outputs[0], a.inputs[0])
    nt.links.new(clear.outputs[0], a.inputs[1])
    nt.links.new(mix.outputs[0], a.inputs[2])
    nt.links.new(a.outputs[0], out.inputs[0])
    m.use_backface_culling = False
    return m


def _cards(name, pos, t, b, w, h, boxes_idx, boxes, cols, mat, rows=1, bend=None, taper=0.0):
    """Quad cards (optionally bent along their length in `rows` segments): centre-bottom `pos`, across `t`, along
    `b`, size w x h, each showing sprite box boxes[boxes_idx]."""
    k = len(pos)
    rows_v = rows + 1
    V = np.zeros((k, rows_v, 2, 3), np.float32)
    UV = np.zeros((k, rows_v, 2, 2), np.float32)
    bx = np.asarray(boxes, np.float32)[boxes_idx]
    for r in range(rows_v):
        f = r / rows
        c = pos + b * (h * f)[:, None]
        if bend is not None:
            c = c + bend * (f * f)  # the blade curves outward more towards its tip
        for side, sgn in ((0, -0.5), (1, 0.5)):
            V[:, r, side] = c + t * (w * sgn * (1 - taper * f))[:, None]
            UV[:, r, side, 0] = bx[:, 0] + (bx[:, 2] - bx[:, 0]) * (sgn + 0.5)
            UV[:, r, side, 1] = bx[:, 1] + (bx[:, 3] - bx[:, 1]) * f
    V = V.reshape(-1, 3)
    base = (np.arange(k) * rows_v * 2)[:, None]
    quads = np.concatenate([base + np.array([2 * r, 2 * r + 1, 2 * r + 3, 2 * r + 2]) for r in range(rows)], 1).reshape(-1, 4)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.ravel())
    me.loops.add(quads.size)
    me.loops.foreach_set("vertex_index", quads.ravel().astype(np.int32))
    me.polygons.add(len(quads))
    me.polygons.foreach_set("loop_start", (np.arange(len(quads)) * 4).astype(np.int32))
    me.update(calc_edges=True)
    uv = me.uv_layers.new(name="UVMap")
    UVv = UV.reshape(-1, 2)
    uv.data.foreach_set("uv", UVv[quads.ravel()].ravel())
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    cv = np.repeat(np.asarray(cols, np.float32), rows_v * 2, axis=0) if len(cols) == k else np.asarray(cols, np.float32)
    ca.data.foreach_set("color", cv.ravel())
    me.materials.append(mat)
    return geo.obj(name, me)


def _leaf_cloud(rng, centers, radii, per, size=0.3, palette=LEAF, up_bias=0.25):
    """Leaf cards filling clumps (single-leaf photos, a few whole twigs): mostly near each clump's surface, darker
    inside and underneath. Returns arrays for _cards."""
    P, T, B, Wd, Hd, I, C = [], [], [], [], [], [], []
    nleaf = len(SPRITES["leaf"]["boxes"])
    for c, r in zip(centers, radii):
        k = int(per * (r / 1.1) ** 2)
        d = rng.normal(size=(k, 3))
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        # most leaves near the clump surface, some deeper, some poking out past it: a loose, ragged edge
        depth = 0.45 + 0.75 * rng.random(k) ** 0.55
        pos = np.asarray(c) + d * (r * depth)[:, None] * np.array([1, 1, 0.8])
        nrm = d + rng.normal(scale=0.6, size=(k, 3))
        nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
        t = np.cross(nrm, rng.normal(size=(k, 3)))
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        b = np.cross(nrm, t)
        s = size * rng.uniform(0.75, 1.3, k)
        twig = rng.random(k) < 0.12
        idx = np.where(twig, nleaf, rng.integers(0, nleaf, k))
        light = np.clip(0.35 * depth + 0.45 * (d[:, 2] * 0.5 + 0.5) + up_bias * rng.random(k), 0, 0.999)
        li = light * (len(palette) - 1)
        lo = np.floor(li).astype(int)
        fr = (li - lo)[:, None]
        col = palette[lo] * (1 - fr) + palette[np.minimum(lo + 1, len(palette) - 1)] * fr
        col *= rng.uniform(0.85, 1.1, (k, 1))
        P.append(pos - b * (s * 0.5)[:, None]); T.append(t); B.append(b)
        Wd.append(np.where(twig, s * 1.4, s)); Hd.append(np.where(twig, s * 2.6, s * 0.75)); I.append(idx)
        C.append(np.hstack([col, np.ones((k, 1))]))
    return [np.vstack(P), np.vstack(T), np.vstack(B), np.concatenate(Wd), np.concatenate(Hd), np.concatenate(I), np.vstack(C)]


def _leaves(name, rng, centers, radii, per, size, palette=LEAF):
    P, T, B, W, H, I, C = _leaf_cloud(rng, centers, radii, per, size, palette)
    boxes = SPRITES["leaf"]["boxes"] + SPRITES["twig"]["boxes"]
    return _cards(name, P, T, B, W, H, I, boxes, C, _photo_mat("leaf_photo", "leaf", translucency=0.5, val=1.9))


# --- trees ---------------------------------------------------------------------------------------------------------


def oak(name="oak", at=(0, 0, 0), height=9.0, width=11.0, seed=1, leaves=300, leaf_size=0.34, bark="#c9b9a2"):
    """A broad oak grown like a real one: a flared trunk that keeps going up into the crown, limbs that grow out of
    it and taper, branches and twigs that taper to fine tips, and leafy clumps wrapped round every tip and along the
    outer branches, so wood and leaves read as one tree with no cut ends or floating crown. Returns (wood, leaves)."""
    rnd = random.Random(seed)
    rng = np.random.default_rng(seed)
    at = Vector(at)
    splines = []  # (points, radii)
    clumps = []  # (centre, radius)

    def path(a, d, length, n, wob, rise):
        """A gently curving branch: each step turns a little and bends up (rise) towards the light."""
        pts = [a]
        d = d.normalized()
        step = length / (n - 1)
        for i in range(1, n):
            d = (d + Vector((rnd.uniform(-wob, wob), rnd.uniform(-wob, wob), rnd.uniform(-wob, wob) * 0.5 + rise))).normalized()
            pts.append(pts[-1] + d * step)
        return pts

    def radius_at(pts, rads, u):
        k = u * (len(pts) - 1)
        i = min(int(k), len(pts) - 2)
        f = k - i
        return pts[i].lerp(pts[i + 1], f), rads[i] * (1 - f) + rads[i + 1] * f

    def branch(a, direction, length, r0, depth):
        n = 6 if depth < 2 else 5
        pts = path(a, direction, length, n, 0.18, 0.01 + 0.025 * depth)
        tip = 0.004 if depth >= 3 else r0 * 0.3
        rads = [r0 + (tip - r0) * (i / (n - 1)) ** 0.9 for i in range(n)]
        splines.append((pts, rads))
        # leaves wrap the tip of every outer branch and sit along it
        if depth >= 2:
            clumps.append((pts[-1], rnd.uniform(0.75, 1.2) * width / 11))
            for p in pts[2:-1]:
                if rnd.random() < 0.6:
                    clumps.append((p, rnd.uniform(0.55, 1.0) * width / 11))
        if depth >= 3:
            return
        for j in range(rnd.randint(3, 4) if depth else rnd.randint(3, 5)):
            u = rnd.uniform(0.35, 0.9)
            p, pr = radius_at(pts, rads, u)
            az = math.atan2(direction.y, direction.x) + rnd.uniform(-1.1, 1.1)
            el = math.asin(max(-1, min(1, direction.normalized().z))) + rnd.uniform(-0.2, 0.45)
            d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
            # a child starts inside its parent and never thicker than it, so the joint reads as growth
            branch(p - d * pr * 0.6, d, length * rnd.uniform(0.45, 0.65), min(r0 * 0.55, pr * 0.85), depth + 1)

    # the trunk: flared at the ground, then on up through the crown as a tapering leader
    base = at + Vector((0, 0, -0.3))
    lean = Vector((rnd.uniform(-0.08, 0.08), rnd.uniform(-0.08, 0.08), 1))
    trunk = path(base, lean, height * 0.75, 8, 0.05, 0.0)
    trunk_r = [0.6, 0.42, 0.36, 0.33, 0.29, 0.22, 0.14, 0.05]
    splines.append((trunk, trunk_r))
    limbs = rnd.randint(5, 7)
    a0 = rnd.uniform(0, 2 * math.pi)
    for i in range(limbs):
        az = a0 + i * 2 * math.pi / limbs + rnd.uniform(-0.3, 0.3)
        el = math.radians(rnd.uniform(22, 50))
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        u = rnd.uniform(0.35, 0.6)
        p, pr = radius_at(trunk, trunk_r, u)
        branch(p - d * pr * 0.6, d, width * rnd.uniform(0.34, 0.44), min(0.24, pr * 0.8), 0)
    # fill the middle and top up to where the outer branches reach, so the crown is one full dome (no dip)
    top = trunk[-1]
    zmax = max(c.z for c, _ in clumps)
    zlo = at.z + height * 0.55
    clumps.append((Vector((top.x, top.y, max(top.z, zmax - width * 0.1))), width * 0.17))
    for _ in range(14):
        a = rnd.uniform(0, 2 * math.pi)
        rr = rnd.uniform(0.0, 0.32) * width
        clumps.append((Vector((top.x + math.cos(a) * rr, top.y + math.sin(a) * rr, rnd.uniform(zlo, zmax))), width * rnd.uniform(0.1, 0.16)))
    cu = bpy.data.curves.new(f"{name}_wood", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 1.0
    cu.bevel_resolution = 4
    cu.resolution_u = 8
    cu.use_fill_caps = True
    for pts, rads in splines:
        sp = cu.splines.new("BEZIER")
        sp.bezier_points.add(len(pts) - 1)
        for p, q, r in zip(sp.bezier_points, pts, rads):
            p.co = q
            p.radius = r
            p.handle_left_type = p.handle_right_type = "AUTO"
    wood = geo.obj(f"{name}_wood", cu, pbr("bark", scale=1.6, tint=bark))
    cen = [tuple(c) for c, _ in clumps]
    rad = [r for _, r in clumps]
    leaf = _leaves(f"{name}_leaves", rng, cen, rad, leaves, leaf_size)
    return wood, leaf


def bush(name="bush", at=(0, 0, 0), size=1.0, seed=2, palette=LEAF):
    rng = np.random.default_rng(seed)
    rnd = random.Random(seed)
    c = Vector(at)
    cen = [tuple(c + Vector((rnd.uniform(-0.6, 0.6) * size, rnd.uniform(-0.6, 0.6) * size, rnd.uniform(0.35, 0.7) * size))) for _ in range(4)]
    return _leaves(name, rng, cen, [0.55 * size] * 4, 300, 0.2 * max(size, 0.6), palette)


# --- grass ---------------------------------------------------------------------------------------------------------

GRASS_ROOT = np.array(rgb("#1d3d0c")[:3], dtype=np.float32)
GRASS_TINT = np.array([rgb("#5d9a1f")[:3], rgb("#7fb52b")[:3], rgb("#a3c93a")[:3], rgb("#c9d86a")[:3], rgb("#b9a04a")[:3]], dtype=np.float32)
GRASS_P = np.array([0.25, 0.32, 0.25, 0.12, 0.06])


def grass(name="grass", center=(0, 0), size=(20, 20), count=200000, height=(0.18, 0.5), seed=1, keep=None, z=0.0, width=0.016, tall_edges=None, tuft=10):
    """Grass in tufts: blades (real blade photos on bent cards) grow from shared roots and lean outward, in patches of
    taller and shorter growth. `keep(x, y)` → bool array: where grass grows (e.g. off the road). `tall_edges(x, y)`
    → 0..1 extra height (long grass along a fence). Tufts sway in the wind."""
    rng = np.random.default_rng(seed)
    nt = max(1, count // tuft)
    cx = center[0] + (rng.random(nt) - 0.5) * size[0]
    cy = center[1] + (rng.random(nt) - 0.5) * size[1]
    if keep is not None:
        m = keep(cx, cy)
        cx, cy = cx[m], cy[m]
    nt = len(cx)
    patch = 0.5 + 0.5 * np.sin(cx * 0.9 + np.sin(cy * 0.7) * 2) * np.cos(cy * 0.8 + np.sin(cx * 0.5))
    th = height[0] + (height[1] - height[0]) * np.clip(0.5 * rng.random(nt) + 0.5 * patch, 0, 1)
    if tall_edges is not None:
        th *= 1 + 1.4 * tall_edges(cx, cy)
    per = rng.integers(max(3, tuft // 2), tuft * 3 // 2 + 1, nt)
    owner = np.repeat(np.arange(nt), per)
    n = len(owner)
    ang = rng.uniform(0, 2 * np.pi, n)
    rad = np.abs(rng.normal(0, 0.035, n))
    x = cx[owner] + np.cos(ang) * rad
    y = cy[owner] + np.sin(ang) * rad
    h = th[owner] * rng.uniform(0.6, 1.15, n)
    lean = rng.uniform(0.15, 0.55, n) * h
    out = np.stack([np.cos(ang), np.sin(ang), np.zeros(n)], 1)
    up = np.tile(np.array([[0, 0, 1.0]], np.float32), (n, 1))
    face = rng.uniform(0, 2 * np.pi, n)
    t = np.stack([np.cos(face), np.sin(face), np.zeros(n)], 1)
    pos = np.stack([x, y, np.full(n, z)], 1)
    bend = out * lean[:, None]
    nb = len(SPRITES["blade"]["boxes"])
    tint = GRASS_TINT[rng.choice(len(GRASS_TINT), n, p=GRASS_P)] * rng.uniform(0.85, 1.1, (n, 1))
    # dark at the root, the sunlit tint at the tip: per vertex (3 rows x 2 sides)
    rows = 2
    mid = GRASS_ROOT * 0.35 + tint * 0.65
    cols = np.stack([np.broadcast_to(GRASS_ROOT, (n, 3)), np.broadcast_to(GRASS_ROOT, (n, 3)), mid, mid, tint, tint], 1).reshape(-1, 3)
    cols = np.hstack([cols, np.ones((len(cols), 1), np.float32)])
    ob = _cards(name, pos, t, up, np.full(n, width * 2) * rng.uniform(0.7, 1.3, n), h, np.zeros(n, int), [[0, 0, 1, 1]], cols, _foliage_mat("grass", 0.4, 0.5), rows=rows, bend=bend, taper=0.92)
    V = np.zeros(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get("co", V)
    if WIND:
        _sway(ob, V.reshape(-1, 3), n, rows)
    return ob


WIND = True  # grass sways (a per-frame shape key: costly on big lawns); previews turn it off


def _sway(ob, V, n, rows=2):
    """Wind: a shape key that leans every blade's upper part downwind, driven by a slow wave."""
    ob.shape_key_add(name="rest")
    sk = ob.shape_key_add(name="wind", from_mix=False)
    co = V.copy()
    prof = np.repeat((np.arange(rows + 1) / rows) ** 2, 2)
    k = np.tile(prof, n)[:, None]
    phase = np.sin(V[:, 0] * 0.6 + V[:, 1] * 0.4)
    co[:, 0] += (0.05 * k * (1 + 0.5 * phase[:, None])).ravel()
    co[:, 1] += (0.02 * k).ravel()
    sk.data.foreach_set("co", co.astype(np.float32).ravel())
    d = sk.driver_add("value").driver
    d.expression = "0.5 + 0.5 * sin(frame / 14) * cos(frame / 37)"


def flowers(name="flowers", center=(0, 0), size=(20, 20), count=1500, seed=4, keep=None, height=(0.15, 0.4), colors=("#f4d03a", "#ffffff", "#f6a23a")):
    """Small wildflowers above the grass: five-petal dots in a few colours."""
    rng = np.random.default_rng(seed)
    x = center[0] + (rng.random(count) - 0.5) * size[0]
    y = center[1] + (rng.random(count) - 0.5) * size[1]
    if keep is not None:
        m = keep(x, y)
        x, y = x[m], y[m]
    n = len(x)
    z = rng.uniform(*height, n)
    r = rng.uniform(0.025, 0.045, n)
    ang = np.linspace(0, 2 * np.pi, 11)[:-1]
    rad = np.where(np.arange(10) % 2 == 0, 1.0, 0.45)
    ring = np.stack([np.cos(ang) * rad, np.sin(ang) * rad], 1)
    V = np.concatenate([np.stack([x, y, z], 1)[:, None, :], np.stack([x[:, None] + ring[None, :, 0] * r[:, None], y[:, None] + ring[None, :, 1] * r[:, None], np.broadcast_to(z[:, None], (n, 10))], 2)], 1).reshape(-1, 3)
    F = [[i * 11] + [i * 11 + 1 + (j + 1) % 10, i * 11 + 1 + j][::-1] for i in range(n) for j in range(10)]
    pal = np.array([rgb(c)[:3] for c in colors], dtype=np.float32)
    col = pal[rng.integers(0, len(pal), n)]
    C = np.repeat(np.hstack([col, np.ones((n, 1))]), 11, axis=0)
    C[0::11, :3] = rgb("#e8a317")[:3]
    return _colored_mesh(name, V, F, C, _foliage_mat("flower", 0.25, 0.6))


# --- fields, fences, ground ----------------------------------------------------------------------------------------


def field(name="field", center=(0, 0), size=(200, 200), rows=0.9, angle=0.0, kind="wheat"):
    """A crop field in rows, for the middle distance and the horizon: golden wheat, green crop or ploughed earth."""
    pal = {"wheat": ("#e0b04f", "#b9842f", "#d6c070"), "green": ("#7fb83a", "#4d8a22", "#a6cf55"), "earth": ("#8a6440", "#5e4128", "#a07a52")}[kind]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = 0.85
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = size[0] / rows / 6.283 / 3
    wave.inputs["Distortion"].default_value = 1.5
    wave.inputs["Detail"].default_value = 3
    nt.links.new(tc.outputs["Generated"], wave.inputs["Vector"])
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 6
    nt.links.new(tc.outputs["Generated"], noise.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = rgb(pal[1])
    ramp.color_ramp.elements[1].color = rgb(pal[0])
    nt.links.new(wave.outputs["Fac"], ramp.inputs[0])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "OVERLAY"
    mix.inputs[0].default_value = 0.35
    mix.inputs[7].default_value = rgb(pal[2])
    nt.links.new(ramp.outputs[0], mix.inputs[6])
    nt.links.new(noise.outputs["Fac"], mix.inputs[0])
    nt.links.new(mix.outputs[2], p.inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.6
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs[0], p.inputs["Normal"])
    return geo.plane(name, size, m, at=(center[0], center[1], 0.0), rot=(0, 0, angle))


def ground(name="ground", center=(0, 0), size=(400, 400), tint="#a8d070"):
    """The base under the grass: a grassy-rock texture tinted green, so the gaps between blades read as grass."""
    return geo.plane(name, size, pbr("lawn", scale=0.35, tint=tint), at=(center[0], center[1], -0.005))


def fence(name="fence", start=(0, 0), end=(30, 0), spacing=3.2, height=1.25, wires=3, seed=5, post="#7a6a58"):
    """Weathered wooden posts with wire strung between them."""
    rnd = random.Random(seed)
    a, b = Vector((*start, 0)), Vector((*end, 0))
    n = max(2, int((b - a).length / spacing) + 1)
    mat = pbr("bark", scale=4.0, tint="#b3a593")  # weathered wooden posts
    posts = []
    tops = []
    for i in range(n):
        p = a.lerp(b, i / (n - 1))
        lean = (rnd.uniform(-4, 4), rnd.uniform(-4, 4), rnd.uniform(0, 30))
        h = height * rnd.uniform(0.92, 1.05)
        posts.append(geo.box(f"{name}_post{i}", (0.11, 0.11, h), mat, at=p, rot=lean, base=True, bevel=0.012))
        tops.append((p, h))
    wire = paint("#4a4a4a", rough=0.4, metal=0.6, grain=0)
    for k in range(wires):
        z = 0.45 + k * (height - 0.6) / max(1, wires - 1)
        pts = []
        for i, (p, h) in enumerate(tops):
            pts.append(Vector((p.x, p.y, z)))
            if i < len(tops) - 1:
                q = tops[i + 1][0]
                pts.append(Vector(((p.x + q.x) / 2, (p.y + q.y) / 2, z - 0.04)))
        geo.tube(f"{name}_wire{k}", pts, r=0.006, mat=wire, res=4)
    return posts
