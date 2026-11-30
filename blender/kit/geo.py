# Geometry and animation helpers: primitives built with bmesh (no bpy.ops, so they run anywhere), text, tubes, and
# keyframes that hold, snap or ease.
import math
import os
import bmesh
import bpy
from mathutils import Vector

_coll = {}


def collection(name):
    c = _coll.get(name)
    if c is None or c.name not in bpy.data.collections:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
        _coll[name] = c
    return c


def obj(name, data, mat=None, at=(0, 0, 0), rot=(0, 0, 0), scale=1, parent=None, coll="world"):
    ob = bpy.data.objects.new(name, data)
    collection(coll).objects.link(ob)
    if mat is not None and data is not None and hasattr(data, "materials"):
        for m in mat if isinstance(mat, (list, tuple)) else [mat]:
            data.materials.append(m)
    ob.location = at
    ob.rotation_euler = [math.radians(a) for a in rot]
    ob.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    if parent is not None:
        ob.parent = parent
    return ob


def empty(name, at=(0, 0, 0), parent=None, coll="world"):
    ob = obj(name, None, at=at, parent=parent, coll=coll)
    ob.empty_display_size = 0.2
    return ob


def mesh(name, verts, faces, mat=None, at=(0, 0, 0), parent=None, coll="world", smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if smooth:
        me.shade_smooth()
    return obj(name, me, mat, at, parent=parent, coll=coll)


def _bm(name, fill):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    fill(bm)
    bm.to_mesh(me)
    bm.free()
    return me


def _bevel(ob, width, segments=3):
    b = ob.modifiers.new("bevel", "BEVEL")
    b.width = width
    b.segments = segments
    b.limit_method = "ANGLE"
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=math.radians(40))


def box(name, size=(1, 1, 1), mat=None, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, base=False, parent=None, coll="world"):
    """A box `size` (x, y, z) metres. base=True puts its bottom at `at` (it stands on the floor)."""
    def fill(bm):
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if base:
            bmesh.ops.translate(bm, vec=(0, 0, size[2] / 2), verts=bm.verts)
    ob = obj(name, _bm(name, fill), mat, at, rot, parent=parent, coll=coll)
    if bevel:
        _bevel(ob, bevel)
    return ob


def cyl(name, r=0.5, h=1, mat=None, at=(0, 0, 0), rot=(0, 0, 0), seg=32, base=True, r2=None, parent=None, coll="world", bevel=0.0):
    """A cylinder (a cone when r2 differs) standing on `at` when base=True."""
    def fill(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
        if base:
            bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    ob = obj(name, _bm(name, fill), mat, at, rot, parent=parent, coll=coll)
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=math.radians(50))
    if bevel:
        _bevel(ob, bevel)
    return ob


def sphere(name, r=0.5, mat=None, at=(0, 0, 0), scale=1, seg=32, parent=None, coll="world"):
    def fill(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
    ob = obj(name, _bm(name, fill), mat, at, scale=scale, parent=parent, coll=coll)
    ob.data.shade_smooth()
    return ob


def plane(name, size=(1, 1), mat=None, at=(0, 0, 0), rot=(0, 0, 0), cuts=0, parent=None, coll="world"):
    def fill(bm):
        bmesh.ops.create_grid(bm, x_segments=cuts + 1, y_segments=cuts + 1, size=0.5)
        bmesh.ops.scale(bm, vec=(size[0], size[1], 1), verts=bm.verts)
    return obj(name, _bm(name, fill), mat, at, rot, parent=parent, coll=coll)


def shape(name, pts, mat=None, at=(0, 0, 0), rot=(0, 0, 0), depth=0.0, parent=None, coll="world"):
    """A flat shape from 2D outline points (x, y) in its local XY plane; extruded `depth` along +Z when given."""
    def fill(bm):
        vs = [bm.verts.new((x, y, 0)) for x, y in pts]
        f = bm.faces.new(vs)
        if depth:
            r = bmesh.ops.extrude_face_region(bm, geom=[f])
            bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        else:
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
    return obj(name, _bm(name, fill), mat, at, rot, parent=parent, coll=coll)


FONTS = ["/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Black.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"]
_font = {}


def font():
    if "f" not in _font:
        f = next((p for p in FONTS if os.path.exists(p)), None)
        _font["f"] = bpy.data.fonts.load(f, check_existing=True) if f else None
    return _font["f"]


def text(name, body, size=0.3, mat=None, at=(0, 0, 0), rot=(90, 0, 0), depth=0.01, align="CENTER", parent=None, coll="world"):
    """Readable 3D text. The default rotation stands it up facing -Y (towards a camera in front)."""
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.size = size
    cu.extrude = depth
    cu.align_x = align
    cu.align_y = "CENTER"
    if font():
        cu.font = font()
    return obj(name, cu, mat, at, rot, parent=parent, coll=coll)


def tube(name, pts, r=0.03, mat=None, parent=None, coll="world", res=12, taper=None):
    """A round tube through points (limbs, wires, handles). Bezier with auto handles bends like rubber hose.
    `taper`: per-point radius factors."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 4
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for k, (p, q) in enumerate(zip(sp.bezier_points, pts)):
        p.co = q
        p.handle_left_type = p.handle_right_type = "AUTO"
        if taper:
            p.radius = taper[k]
    return obj(name, cu, mat, parent=parent, coll=coll)


# --- keyframes -------------------------------------------------------------------------------------------------

def fcurves(ob):
    """F-curves of an object's action (5.x layered actions keep them in channelbags)."""
    ad = getattr(ob, "animation_data", None)
    if not ad or not ad.action:
        return []
    out = []
    for layer in getattr(ad.action, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out.extend(bag.fcurves)
    return out or list(getattr(ad.action, "fcurves", []))


def key(ob, path, value, f, interp="BEZIER", index=-1):
    """Sets ob.<path> (or one index of it) to value and keys it at frame f; `interp` shapes the segment after f."""
    if index >= 0:
        ob.path_resolve(path)[index] = value
    else:
        head, _, attr = path.rpartition(".")
        setattr(ob.path_resolve(head) if head else ob, attr, value)
    ob.keyframe_insert(path, frame=f, index=index)
    for fc in fcurves(ob):
        if fc.data_path == path and (index < 0 or fc.array_index == index):
            for kp in fc.keyframe_points:
                if abs(kp.co[0] - f) < 0.01:
                    kp.interpolation = interp


def value_at(ob, path, f, index=-1):
    """The animated value of ob.<path> at frame f (its current value when it isn't animated)."""
    for fc in fcurves(ob):
        if fc.data_path == path and (index < 0 or fc.array_index == index):
            return fc.evaluate(f)
    v = ob.path_resolve(path)
    return v[index] if index >= 0 else v


def move(ob, path, value, f, length=0, interp="BEZIER"):
    """Holds ob.<path> as it was until f, then reaches `value` by f+length (length 0 = a hard switch at f)."""
    cur = ob.path_resolve(path)
    idx = range(len(cur)) if hasattr(cur, "__len__") else [-1]
    vals = value if hasattr(cur, "__len__") else [value]
    for i, v in zip(idx, vals):
        before = value_at(ob, path, f - 1, i)
        key(ob, path, before, f - 1 if length == 0 else f, "CONSTANT" if length == 0 else interp, i)
        key(ob, path, v, f + length, interp, i)


def visible(ob, f0, f1=None):
    """Shown from f0 (to f1 when given), hidden otherwise."""
    for attr in ("hide_render", "hide_viewport"):
        for f, v in [(0, True), (f0, False)] + ([(f1, True)] if f1 is not None else []):
            setattr(ob, attr, v)
            ob.keyframe_insert(attr, frame=f)
    for fc in fcurves(ob):
        for kp in fc.keyframe_points:
            kp.interpolation = "CONSTANT"


def pop(ob, f, frames=6, overshoot=1.15):
    """Pops ob in at f: scale 0 → overshoot → its size ("snap, then freeze" for things appearing)."""
    s = tuple(ob.scale)
    for i in range(3):
        key(ob, "scale", 0.0001, 0, "CONSTANT", i)
        key(ob, "scale", 0.0001, f - 1, "BEZIER", i)
        key(ob, "scale", s[i] * overshoot, f + frames * 2 // 3, "BEZIER", i)
        key(ob, "scale", s[i], f + frames, "BEZIER", i)


def bbox(ob):
    """World-space bounding box corners."""
    return [ob.matrix_world @ Vector(c) for c in ob.bound_box]
