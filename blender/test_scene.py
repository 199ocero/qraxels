# The first look test (2026-11-29): grass, road, tree, sky, haze and one stick figure with a mood swap. The user
# called its look ugly next to the reference (blender/reference/sheet_01-05.png, the goal); kept only as the
# floor the kit must clear, never as the style to copy. Run:
#   blender -b --factory-startup -P blender/test_scene.py -- <out.mp4 or still_#.jpg> <frames> <samples> [still frames]
# 10 s Blender test: stick figure in a sunny 3D world. Run:
#   blender -b --factory-startup -P test_scene.py -- <out.mp4> [frames] [samples]
import bpy, sys, math, random
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/test.mp4"
FRAMES = int(argv[1]) if len(argv) > 1 else 300
SAMPLES = int(argv[2]) if len(argv) > 2 else 16
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ---------- materials ----------
def principled(name, color, rough=0.8, bump=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    if bump:
        n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 40
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump
        nt.links.new(n.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
        # colour variation so big surfaces don't look flat
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (*[c * 0.75 for c in color], 1)
        ramp.color_ramp.elements[1].color = (*[min(1, c * 1.15) for c in color], 1)
        n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 3
        nt.links.new(n2.outputs["Fac"], ramp.inputs["Fac"]); nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    return m

def toon(name, color):
    """Cel shading: diffuse -> Shader to RGB -> 3-step ramp -> emission (the cast's cartoon look)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    d = nt.nodes.new("ShaderNodeBsdfDiffuse"); d.inputs["Color"].default_value = (1, 1, 1, 1)
    s2r = nt.nodes.new("ShaderNodeShaderToRGB")
    ramp = nt.nodes.new("ShaderNodeValToRGB"); cr = ramp.color_ramp; cr.interpolation = "EASE"
    cr.elements[0].position = 0.0; cr.elements[0].color = (*[c * 0.8 for c in color], 1)
    cr.elements[1].position = 0.4; cr.elements[1].color = (*color, 1)
    e = cr.elements.new(0.2); e.color = (*[c * 0.9 for c in color], 1)
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Strength"].default_value = 1.0; out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(d.outputs[0], s2r.inputs[0]); nt.links.new(s2r.outputs["Color"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], em.inputs["Color"]); nt.links.new(em.outputs[0], out.inputs[0])
    return m

def flat(name, color):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (*color, 1)
    out = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(em.outputs[0], out.inputs[0])
    return m

INK = flat("ink", (0.012, 0.012, 0.014))
OUTLINE = flat("outline", (0.012, 0.012, 0.014)); OUTLINE.use_backface_culling = True

def outline(obj, w=0.012):
    """Inverted-hull outline: a slightly bigger flipped copy drawn black."""
    obj.data.materials.append(OUTLINE)
    mod = obj.modifiers.new("outline", "SOLIDIFY")
    mod.thickness = w; mod.use_flip_normals = True; mod.material_offset = len(obj.data.materials) - 1; mod.offset = 1

def link(o): sc.collection.objects.link(o); return o

def sphere(name, loc, scale, mat, seg=48):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.shade_smooth(); o.data.materials.append(mat); return o

# ---------- world: real sky photo, sun, haze ----------
A = __import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "assets")
world = bpy.data.worlds.new("sky"); sc.world = world; world.use_nodes = True
wn = world.node_tree; bg = wn.nodes["Background"]
env = wn.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(f"{A}/hdri/day.hdr")
wmap = wn.nodes.new("ShaderNodeMapping"); wtc = wn.nodes.new("ShaderNodeTexCoord")
wmap.inputs["Rotation"].default_value = (0, 0, math.radians(120))
wn.links.new(wtc.outputs["Generated"], wmap.inputs["Vector"]); wn.links.new(wmap.outputs[0], env.inputs["Vector"])
wn.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 1.1
SUN_EL, SUN_ROT = math.radians(24), math.radians(-35)
# haze lives in a big box: a world volume in EEVEE 5 is infinite and swallows sky + sun
haze = bpy.data.materials.new("haze"); haze.use_nodes = True; hn = haze.node_tree; hn.nodes.remove(hn.nodes["Principled BSDF"])
vol = hn.nodes.new("ShaderNodeVolumePrincipled"); vol.inputs["Density"].default_value = 0.0012
vol.inputs["Color"].default_value = (0.82, 0.9, 1.0, 1)
hn.links.new(vol.outputs[0], hn.nodes["Material Output"].inputs["Volume"])
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 40, 12)); hb = bpy.context.object; hb.name = "haze"
hb.scale = (260, 200, 24); hb.data.materials.append(haze)
sun_data = bpy.data.lights.new("sun", "SUN"); sun_data.energy = 4.0; sun_data.angle = math.radians(1.0)
sun_data.color = (1.0, 0.92, 0.8)
sun = link(bpy.data.objects.new("sun", sun_data))
sun.rotation_euler = (math.pi / 2 - SUN_EL, 0, SUN_ROT + math.pi)  # long, low shadows

def textured(name, folder, tile, tint=(1, 1, 1), rough_img=True):
    """PBR material from Poly Haven maps, tiled every `tile` metres (object coords of an applied-scale mesh)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / tile,) * 3
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    def img(f, data=False):
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(f"{A}/tex/{folder}/{f}.jpg")
        if data: n.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mp.outputs[0], n.inputs["Vector"]); return n
    d = img("diff"); mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1; mix.inputs["B"].default_value = (*tint, 1)
    nt.links.new(d.outputs["Color"], mix.inputs["A"]); nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(img("nor", True).outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs[0], b.inputs["Normal"])
    if rough_img: nt.links.new(img("rough", True).outputs["Color"], b.inputs["Roughness"])
    else: b.inputs["Roughness"].default_value = 1
    return m

def plane(name, loc, sx, sy, mat):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc); o = bpy.context.object; o.name = name
    o.scale = (sx, sy, 1); bpy.ops.object.transform_apply(scale=True); o.data.materials.append(mat); return o

# ---------- ground, road ----------
plane("ground", (0, 0, 0), 500, 500, textured("ground", "grass_rock", 6, (0.45, 0.9, 0.25), rough_img=False))
plane("road", (0, 5, 0.01), 500, 7, textured("asphalt", "asphalt", 3, (0.8, 0.8, 0.82)))
paint = principled("paint", (0.95, 0.95, 0.9), 0.5)
yellow = principled("yellow", (0.95, 0.75, 0.1), 0.5)
for i in range(-50, 50):
    plane("dash", (i * 6, 5, 0.02), 3, 0.15, yellow)
for x in (-1, 1):
    plane("edge", (0, 5 + x * 3.2, 0.02), 500, 0.12, paint)
post_mat = principled("wood", (0.3, 0.2, 0.12), 0.9, 0.3)
for i in range(-40, 40):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.05, depth=1.2, location=(i * 3, 10, 0.6))
    bpy.context.object.data.materials.append(post_mat)
for z in (0.7, 1.05):  # wires
    bpy.ops.mesh.primitive_cylinder_add(radius=0.006, depth=240, location=(0, 10, z), rotation=(0, math.pi / 2, 0))
    bpy.context.object.data.materials.append(INK)

# ---------- real models ----------
def import_coll(asset, name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{A}/models/{asset}/{asset}.gltf")
    new = [o for o in bpy.data.objects if o not in before]
    col = bpy.data.collections.new(name); sc.collection.children.link(col)
    for o in new:
        for c in o.users_collection: c.objects.unlink(o)
        col.objects.link(o)
    return col, new

def blade_mesh(name, h, bend):
    me = bpy.data.meshes.new(name)
    v = [(-0.018, 0, 0), (0.018, 0, 0), (-0.012, bend * 0.3, h * 0.5), (0.012, bend * 0.3, h * 0.5), (0, bend, h)]
    me.from_pydata(v, [], [(0, 1, 3, 2), (2, 3, 4)]); return me
def grad_mat(name, base, tip):
    """Dark at the root, bright at the tip: the stylized grass look."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); r = nt.nodes.new("ShaderNodeValToRGB")
    r.color_ramp.elements[0].color = (*base, 1); r.color_ramp.elements[1].color = (*tip, 1)
    nt.links.new(tc.outputs["Generated"], sep.inputs[0]); nt.links.new(sep.outputs["Z"], r.inputs["Fac"]); nt.links.new(r.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.85; b.inputs["Specular IOR Level"].default_value = 0.2
    b.inputs["Subsurface Weight"].default_value = 0.15
    return m
grass_mat = bpy.data.materials.new("grass"); grass_mat.use_nodes = True
_nt = grass_mat.node_tree; _b = _nt.nodes["Principled BSDF"]
_tc = _nt.nodes.new("ShaderNodeTexCoord"); _sep = _nt.nodes.new("ShaderNodeSeparateXYZ"); _mr = _nt.nodes.new("ShaderNodeMapRange")
_mr.inputs["From Min"].default_value = 0; _mr.inputs["From Max"].default_value = 0.45
_nt.links.new(_tc.outputs["Object"], _sep.inputs[0]); _nt.links.new(_sep.outputs["Z"], _mr.inputs["Value"])
_noise = _nt.nodes.new("ShaderNodeTexNoise"); _noise.inputs["Scale"].default_value = 0.15
_nt.links.new(_tc.outputs["Object"], _noise.inputs["Vector"])
_tip = _nt.nodes.new("ShaderNodeValToRGB"); _tip.color_ramp.elements[0].color = (0.25, 0.6, 0.06, 1); _tip.color_ramp.elements[1].color = (0.62, 0.85, 0.2, 1)
_nt.links.new(_noise.outputs["Fac"], _tip.inputs["Fac"])
_mix = _nt.nodes.new("ShaderNodeMix"); _mix.data_type = "RGBA"; _mix.inputs["A"].default_value = (0.03, 0.14, 0.015, 1)
_nt.links.new(_mr.outputs["Result"], _mix.inputs["Factor"]); _nt.links.new(_tip.outputs["Color"], _mix.inputs["B"]); _nt.links.new(_mix.outputs["Result"], _b.inputs["Base Color"])
_b.inputs["Roughness"].default_value = 0.85; _b.inputs["Specular IOR Level"].default_value = 0.2
grass_col = bpy.data.collections.new("grass"); sc.collection.children.link(grass_col)
for i, (h, bend, base, tip) in enumerate([(0.32, 0.06, (0.05, 0.22, 0.02), (0.45, 0.78, 0.12)), (0.42, 0.1, (0.04, 0.2, 0.02), (0.36, 0.7, 0.08)),
                                           (0.26, 0.04, (0.06, 0.25, 0.02), (0.6, 0.85, 0.2)), (0.5, 0.14, (0.04, 0.18, 0.02), (0.3, 0.62, 0.06))]):
    mat = grad_mat(f"gr{i}", base, tip)
    for t in range(3):
        me = blade_mesh(f"blade{i}_{t}", h, bend)
        from mathutils import Matrix
        me.transform(Matrix.Rotation(t * 2.1 + i * 0.7, 4, "Z")); me.materials.append(mat)
        grass_col.objects.link(bpy.data.objects.new(f"blade{i}_{t}", me))
bpy.context.view_layer.layer_collection.children["grass"].exclude = True

def grass_field(name, c, sx, sy, n, k, seed):
    """One mesh, every blade placed upright by hand (particles kept laying them flat)."""
    rnd = random.Random(seed); V, F = [], []
    for _ in range(n):
        x = c[0] + (rnd.random() - 0.5) * sx; y = c[1] + (rnd.random() - 0.5) * sy
        if 1.6 < y < 8.4: continue                      # keep the road clear
        h = k * rnd.uniform(0.18, 0.5); a = rnd.uniform(0, 6.283); bend = h * rnd.uniform(0.1, 0.35); w = 0.017 * k
        ca, sa = math.cos(a), math.sin(a)
        def P(px, py, pz): return (x + px * ca - py * sa, y + px * sa + py * ca, pz)
        i = len(V); V += [P(-w, 0, 0), P(w, 0, 0), P(-w * 0.6, bend * 0.3, h * 0.5), P(w * 0.6, bend * 0.3, h * 0.5), P(0, bend, h)]
        F += [(i, i + 1, i + 3, i + 2), (i + 2, i + 3, i + 4)]
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F)
    me.materials.append(grass_mat); return link(bpy.data.objects.new(name, me))

def scatter(name, loc, sx, sy, count, col, size=1.0, rnd=0.4, seed=1):
    p = plane(name, loc, sx, sy, INK); p.show_instancer_for_render = False
    s = p.modifiers.new(name, "PARTICLE_SYSTEM").particle_system; s.seed = seed; ps = s.settings
    ps.count = count; ps.frame_start = ps.frame_end = 1; ps.lifetime = 100000; ps.emit_from = "FACE"; ps.distribution = "RAND"
    ps.physics_type = "NO"; ps.render_type = "COLLECTION"; ps.instance_collection = col; ps.use_collection_pick_random = True
    ps.particle_size = size; ps.size_random = rnd; ps.use_rotations = False
    return p

grass_field("grass_near", (0, -7), 40, 21, 260000, 0.6, 1)    # our side of the road
grass_field("grass_far", (0, 30), 160, 39, 260000, 1.3, 2)    # beyond the fence

bark = principled("bark", (0.3, 0.22, 0.15), 0.95, 1.2)
bpy.ops.mesh.primitive_cone_add(radius1=0.45, radius2=0.25, depth=4.6, location=(3.6, 2.0, 2.3), vertices=32)
trunk = bpy.context.object; bpy.ops.object.shade_smooth(); trunk.data.materials.append(bark)
for (rx, rz, ln, z) in [(0.9, 0.3, 2.2, 3.6), (-0.8, 2.4, 2.0, 3.9), (0.7, 4.2, 1.8, 4.3)]:  # main branches
    bpy.ops.mesh.primitive_cone_add(radius1=0.18, radius2=0.08, depth=ln, location=(3.6, 2.0, z), rotation=(rx, 0, rz), vertices=16)
    br = bpy.context.object; br.location = trunk.location + Vector((0, 0, z - 2.3)) + br.matrix_world.to_3x3() @ Vector((0, 0, ln / 2)); br.data.materials.append(bark)
leaf_me = bpy.data.meshes.new("leaf"); leaf_me.from_pydata([(0, 0, 0), (0.09, 0.05, 0.02), (0.2, 0, 0), (0.09, -0.05, 0.02)], [], [(0, 1, 2, 3)])
leaf_col = bpy.data.collections.new("leaves"); sc.collection.children.link(leaf_col)
for i, col in enumerate([(0.18, 0.5, 0.06), (0.3, 0.62, 0.1), (0.42, 0.72, 0.14), (0.12, 0.38, 0.05)]):
    m = principled(f"leaf{i}", col, 0.6); m.node_tree.nodes["Principled BSDF"].inputs["Subsurface Weight"].default_value = 0.2
    o = bpy.data.objects.new(f"leaf{i}", leaf_me.copy()); o.data.materials.append(m); leaf_col.objects.link(o)
bpy.context.view_layer.layer_collection.children["leaves"].exclude = True
inner = principled("canopy_inner", (0.06, 0.2, 0.03), 0.9)
tex = bpy.data.textures.new("lumpy", "CLOUDS"); tex.noise_scale = 0.6
for k, (dx, dy, dz, r) in enumerate([(0, 0, 5.6, 2.3), (1.9, 0.4, 5.0, 1.6), (-1.8, -0.3, 5.1, 1.7), (0.3, 1.5, 6.4, 1.6), (-0.6, -1.4, 6.3, 1.5), (1.2, -1.0, 4.7, 1.3), (-1.0, 1.2, 4.6, 1.3)]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=r, location=(3.6 + dx, 2.0 + dy, dz))
    blob = bpy.context.object; bpy.ops.object.shade_smooth(); blob.data.materials.append(inner)
    md = blob.modifiers.new("lump", "DISPLACE"); md.texture = tex; md.strength = 0.5
    s2 = blob.modifiers.new("leaves", "PARTICLE_SYSTEM").particle_system; s2.seed = k + 10; ps = s2.settings
    ps.count = int(5200 * r * r); ps.frame_start = ps.frame_end = 1; ps.lifetime = 100000; ps.emit_from = "FACE"; ps.distribution = "RAND"
    ps.physics_type = "NO"; ps.render_type = "COLLECTION"; ps.instance_collection = leaf_col; ps.use_collection_pick_random = True
    ps.particle_size = 1.3; ps.size_random = 0.5; ps.use_rotations = True; ps.rotation_mode = "NOR"; ps.rotation_factor_random = 0.6; ps.phase_factor_random = 2.0
shrub_col, shrub_objs = import_coll("shrub_01", "shrubs")
for o in shrub_objs:
    if o.parent is None: o.location = (-5, 9.4, 0); o.scale = (1.4, 1.4, 1.4)
for k, x in enumerate((-14, 9, 20)):
    for o in shrub_objs:
        if o.parent is None:
            c = o.copy(); c.location = (x, 9.6 + (k % 2) * 0.4, 0); c.rotation_euler = (0, 0, k * 1.3); shrub_col.objects.link(c)

# ---------- stick figure (cel-shaded, outlined) ----------
TEAL = (0.08, 0.55, 0.5)
fig = bpy.data.objects.new("hero", None); link(fig); fig.location = (0, 0, 0)
head = sphere("head", (0, 0, 1.36), (0.32, 0.32, 0.32), toon("head", (1.0, 1.0, 1.0))); outline(head, 0.014)
body = sphere("body", (0, 0, 0.9), (0.2, 0.15, 0.24), toon("shirt", TEAL)); outline(body, 0.012)
sphere("belt", (0, 0, 0.72), (0.185, 0.14, 0.035), toon("belt", (0.3, 0.18, 0.08)))
cap = sphere("cap", (0, 0.02, 1.52), (0.33, 0.33, 0.2), toon("cap", (0.85, 0.12, 0.1))); outline(cap, 0.012)
bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.02, location=(0, -0.3, 1.55)); brim = bpy.context.object
brim.scale = (1.0, 0.7, 1); brim.data.materials.append(bpy.data.materials["cap"]); outline(brim, 0.01)

def noodle(name, pts, r=0.018):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 4
    sp = cu.splines.new("BEZIER"); sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p; bp.handle_left_type = bp.handle_right_type = "AUTO"
    cu.materials.append(INK); return link(bpy.data.objects.new(name, cu))

noodle("legL", [(-0.07, 0, 0.72), (-0.1, 0, 0.4), (-0.08, 0, 0.05)])
noodle("legR", [(0.07, 0, 0.72), (0.11, 0, 0.4), (0.09, 0, 0.05)])
noodle("armL", [(-0.18, 0, 1.0), (-0.3, -0.02, 0.82), (-0.26, -0.04, 0.62)])
noodle("armR", [(0.18, 0, 1.0), (0.3, -0.02, 0.82), (0.26, -0.04, 0.62)])
for x in (-0.26, 0.26): sphere("hand", (x, -0.04, 0.6), (0.04, 0.04, 0.04), INK, 16)
for x in (-0.1, 0.1): sphere("shoe", (x, -0.04, 0.04), (0.06, 0.09, 0.04), INK, 16)

# face parts: each mood is a set of small meshes toggled on its frame
def face_set(mood, show_from, show_to):
    parts = []
    if mood == "neutral":  # half-lid eyes + heavy brows
        for x in (-0.11, 0.11):
            parts.append(sphere(f"eye_{mood}", (x, -0.3, 1.36), (0.035, 0.02, 0.022), INK, 16))
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -0.3, 1.43)); b = bpy.context.object
            b.scale = (0.08, 0.02, 0.018); b.rotation_euler = (0, math.copysign(0.15, x), 0); b.data.materials.append(INK); parts.append(b)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0.03, -0.31, 1.24)); mth = bpy.context.object
        mth.scale = (0.05, 0.02, 0.01); mth.data.materials.append(INK); parts.append(mth)
    else:  # shock: big round eyes + open mouth
        for x in (-0.11, 0.11):
            w = sphere(f"eyewhite_{mood}", (x, -0.29, 1.38), (0.06, 0.03, 0.06), flat("white", (1, 1, 1)), 24); outline(w, 0.008); parts.append(w)
            parts.append(sphere(f"pupil_{mood}", (x, -0.335, 1.38), (0.026, 0.012, 0.026), INK, 16))
        parts.append(sphere("mouth_shock", (0.0, -0.3, 1.22), (0.04, 0.02, 0.055), INK, 24))
    for p in parts:
        for f, vis in ((1, show_from == 1), (show_from, True), (show_to, False)):
            p.hide_render = not vis; p.keyframe_insert("hide_render", frame=f)
        p.parent = None

SWITCH = int(FRAMES * 0.6)  # mood flips on the "key word"
face_set("neutral", 1, SWITCH)
face_set("shock", SWITCH, FRAMES + 10)

# ---------- camera: travel, then land still on the key word ----------
cam_data = bpy.data.cameras.new("cam"); cam_data.lens = 24
cam = link(bpy.data.objects.new("cam", cam_data)); sc.camera = cam
target = bpy.data.objects.new("target", None); link(target); target.location = (0.6, 0, 1.3)
tc = cam.constraints.new("TRACK_TO"); tc.target = target; tc.track_axis = "TRACK_NEGATIVE_Z"; tc.up_axis = "UP_Y"
for f, loc, tgt in [(1, (-7, -10, 4.5), (1.5, 1.5, 2.2)), (SWITCH - 6, (0.9, -2.4, 1.35), (0.15, 0, 1.25)), (FRAMES, (0.8, -2.2, 1.35), (0.1, 0, 1.28))]:
    cam.location = loc; cam.keyframe_insert("location", frame=f)
    target.location = tgt; target.keyframe_insert("location", frame=f)
cam_data.dof.use_dof = True; cam_data.dof.focus_object = head; cam_data.dof.aperture_fstop = 2.8

# ---------- render settings ----------
sc.render.engine = "BLENDER_EEVEE"
sc.eevee.taa_render_samples = SAMPLES
sc.eevee.use_shadows = True
sc.eevee.use_raytracing = True
sc.eevee.volumetric_end = 120
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1080, 1920, 100
sc.render.fps = 30; sc.frame_start = 1; sc.frame_end = FRAMES
try: sc.view_settings.view_transform = "Standard"; sc.view_settings.look = "Medium High Contrast"; sc.view_settings.exposure = -0.35
except Exception as e: print("look:", e)
im = sc.render.image_settings
if OUT.endswith(".mp4"):
    im.media_type = "VIDEO"; im.file_format = "FFMPEG"
    sc.render.ffmpeg.format = "MPEG4"; sc.render.ffmpeg.codec = "H264"; sc.render.ffmpeg.constant_rate_factor = "HIGH"
else:
    im.media_type = "IMAGE"; im.file_format = "JPEG"; im.quality = 90
import time
if len(argv) > 3:  # stills mode: render only these frames, report seconds per frame
    for f in map(int, argv[3].split(",")):
        sc.frame_set(f); sc.render.filepath = OUT.replace("#", str(f))
        t = time.time(); bpy.ops.render.render(write_still=True); print(f"STILL {f} {time.time() - t:.1f}s")
else:
    sc.render.filepath = OUT
    t = time.time(); bpy.ops.render.render(animation=True); print(f"ANIM {FRAMES} frames {time.time() - t:.0f}s")
