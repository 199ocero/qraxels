# Free CC0 models (Poly Haven, fetched into blender/assets/models/ by scripts/fetch-assets.py): loaded once into a
# hidden library, their colours pushed towards the reference's vivid look, then placed or scattered as instances
# (thousands of grass clumps cost almost nothing).
import math
import os
import random
import bpy
from mathutils import Vector
from . import geo
from .mats import ASSETS

_lib = {}


def _library_coll():
    c = bpy.data.collections.get("library")
    if c is None:
        c = bpy.data.collections.new("library")
        bpy.context.scene.collection.children.link(c)
        bpy.context.view_layer.layer_collection.children["library"].exclude = True
    return c


def _vivid(mat, sat=1.35, val=1.1):
    """Pushes a photo texture towards the reference's colour: more saturated and a little brighter."""
    if not mat or not mat.use_nodes or mat.get("vivid"):
        return
    nt = mat.node_tree
    for p in [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"]:
        sock = p.inputs["Base Color"]
        if not sock.links:
            continue
        src = sock.links[0].from_socket
        hs = nt.nodes.new("ShaderNodeHueSaturation")
        hs.inputs["Saturation"].default_value = sat
        hs.inputs["Value"].default_value = val
        nt.links.new(src, hs.inputs["Color"])
        nt.links.new(hs.outputs[0], sock)
    mat["vivid"] = True


def load(name, sat=1.35, val=1.1):
    """The model `name` as a library collection (imported once). Returns (collection, height in metres)."""
    if name in _lib:
        return _lib[name]
    path = os.path.join(ASSETS, "models", name, f"{name}.gltf")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    coll = bpy.data.collections.new(f"lib_{name}")
    _library_coll().children.link(coll)
    for o in new:
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)
        for s in o.material_slots:
            _vivid(s.material, sat, val)
    bpy.context.view_layer.update()
    zs = [(o.matrix_world @ Vector(c)).z for o in new if o.type == "MESH" for c in o.bound_box]
    h = (max(zs) - min(zs)) if zs else 1.0
    _lib[name] = (coll, h)
    return _lib[name]


def place(name, at=(0, 0, 0), height=None, rot=0.0, scale=1.0, label=None):
    """One instance of a library model; `height` scales it to that many metres tall."""
    coll, h = load(name)
    ob = geo.obj(label or f"{name}_inst", None, at=at, rot=(0, 0, rot))
    ob.instance_type = "COLLECTION"
    ob.instance_collection = coll
    k = (height / h) if height else scale
    ob.scale = (k, k, k)
    return ob


def scatter(name, rects, density=1.0, scale=(0.8, 1.3), seed=0, label=None):
    """Scatters a library model over rectangles (x0, x1, y0, y1) at `density` per square metre, each copy turned
    and sized at random (Geometry Nodes instances)."""
    coll, _ = load(name)
    verts, faces = [], []
    for x0, x1, y0, y1 in rects:
        i = len(verts)
        verts += [(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)]
        faces.append((i, i + 1, i + 2, i + 3))
    ob = geo.mesh(label or f"scatter_{name}", verts, faces)
    ng = bpy.data.node_groups.new(f"scatter_{name}_{seed}", "GeometryNodeTree")
    ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N = ng.nodes
    gi, go = N.new("NodeGroupInput"), N.new("NodeGroupOutput")
    dist = N.new("GeometryNodeDistributePointsOnFaces")
    dist.inputs["Density"].default_value = density
    dist.inputs["Seed"].default_value = seed
    ci = N.new("GeometryNodeCollectionInfo")
    ci.inputs["Collection"].default_value = coll
    ci.inputs["Separate Children"].default_value = False
    ci.inputs["Reset Children"].default_value = True
    inst = N.new("GeometryNodeInstanceOnPoints")
    rot = N.new("FunctionNodeRandomValue")
    rot.data_type = "FLOAT_VECTOR"
    rot.inputs["Max"].default_value = (0, 0, 2 * math.pi)
    rot.inputs["Min"].default_value = (0, 0, 0)
    rot.inputs["Seed"].default_value = seed + 1
    sc = N.new("FunctionNodeRandomValue")
    sc.data_type = "FLOAT"
    fmin, fmax = [i for i in sc.inputs if i.name in ("Min", "Max") and i.bl_idname == "NodeSocketFloat"]
    fmin.default_value, fmax.default_value = scale
    sc.inputs["Seed"].default_value = seed + 2
    L = ng.links
    L.new(gi.outputs[0], dist.inputs["Mesh"])
    L.new(dist.outputs["Points"], inst.inputs["Points"])
    L.new(ci.outputs[0], inst.inputs["Instance"])
    L.new(rot.outputs["Value"], inst.inputs["Rotation"])
    L.new([o for o in sc.outputs if o.bl_idname == "NodeSocketFloat"][0], inst.inputs["Scale"])
    L.new(inst.outputs[0], go.inputs[0])
    m = ob.modifiers.new("scatter", "NODES")
    m.node_group = ng
    return ob
