# Props built the way the real thing works (prompts/draw-blender.md "Everything works like the real thing").
# Vehicles are real modelled cars (free CC-BY models from Sketchfab, scripts/fetch-models.py; their credit lines go in
# the video description), never cars built from boxes in code: real car design can't be faked with primitives.
# Each prop returns its root (an empty) so scenes can place, turn, hide or animate it as one.
import math
import os
import bpy
from mathutils import Matrix, Vector
from . import geo
from .mats import ASSETS, flat, glow, paint, rgb
from . import world


def _mat(name, make):
    m = bpy.data.materials.get(name)
    return m if m else make(name)


def car_paint(color):
    """Glossy car paint: metallic base under a clear coat."""
    def make(name):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        p = m.node_tree.nodes["Principled BSDF"]
        p.inputs["Base Color"].default_value = rgb(color)
        p.inputs["Metallic"].default_value = 0.35
        p.inputs["Roughness"].default_value = 0.32
        p.inputs["Coat Weight"].default_value = 1.0
        p.inputs["Coat Roughness"].default_value = 0.05
        return m
    return _mat(f"carpaint{color}", make)


def tinted_glass(tint=(0.55, 0.6, 0.66), see=0.62):
    """Window glass you can see through (tinted), with sky reflections on top: a car's occupants show inside."""
    def make(name):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        tr = nt.nodes.new("ShaderNodeBsdfTransparent")
        tr.inputs[0].default_value = (*tint, 1)
        gl = nt.nodes.new("ShaderNodeBsdfGlossy")
        gl.inputs["Roughness"].default_value = 0.03
        fr = nt.nodes.new("ShaderNodeLayerWeight")
        fr.inputs["Blend"].default_value = 0.3
        add = nt.nodes.new("ShaderNodeMath")
        add.operation = "ADD"
        add.use_clamp = True
        add.inputs[1].default_value = 1 - see
        nt.links.new(fr.outputs["Fresnel"], add.inputs[0])
        mix = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(add.outputs[0], mix.inputs[0])
        nt.links.new(tr.outputs[0], mix.inputs[1])
        nt.links.new(gl.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs[0])
        m.use_backface_culling = False
        m.surface_render_method = "BLENDED"  # smooth see-through (dithered alpha came out grainy)
        return m
    return _mat(f"tintglass{tint}{see}", make)


def seat_driver(person, car_root, at_xy, seat_z, roof_z, headroom=0.1):
    """Seats a figure at the wheel the way a person sits in a real car: hips on the cushion, hands on the wheel, and
    the whole figure sized so the top of their head stays `headroom` below the roof (our figures have big heads; a
    head never pokes through the roof or glass). Parented to the car so they move with it."""
    from . import figure as fig
    drop = fig.POSES["drive"]["drop"]
    hip = fig.HIP_Z - drop                      # hips above the figure's origin when seated
    head_top = fig.HEAD_Z - drop + fig.HEAD_C   # top of the head above the origin when seated
    k = min(1.0, (roof_z - headroom - seat_z) / (head_top - hip))
    person.root.parent = car_root
    person.root.scale = (k, k, k)
    person.root.location = (at_xy[0], at_xy[1], seat_z - hip * k)
    person.root.rotation_euler = (0, 0, 0)
    person.pose("drive", 0, snap=False)
    top = seat_z + (head_top - hip) * k
    assert top <= roof_z - headroom + 1e-6, f"driver's head ({top:.2f} m) would hit the roof ({roof_z:.2f} m)"
    return k


def hold(person, thing, side="R", tilt=(0.0, 0.0, 0.0)):
    """Puts a model() root (a bat, a cup, a phone) in the figure's hand: it follows the hand through every pose.
    The model's own origin (its bottom: a bat's knob) sits in the palm; tilt (degrees) turns it from pointing up."""
    thing.parent = person.hands[side]
    thing.matrix_parent_inverse.identity()
    thing.location = (0, 0, 0)
    thing.rotation_euler = tuple(math.radians(a) for a in tilt)
    return thing


def _hit(obs, origin, direction, dist=3.0):
    """Where a ray (world space) first hits one of these mesh objects, or None."""
    best = None
    for o in obs:
        inv = o.matrix_world.inverted()
        ok, loc, _n, _i = o.ray_cast(inv @ origin, (inv.to_3x3() @ direction).normalized(), distance=dist)
        if ok:
            w = o.matrix_world @ loc
            if best is None or (w - origin).length < (best - origin).length:
                best = w
    return best


def seat(person, chair, f=0):
    """Sits a figure in a real chair (a model() root) the way a person sits in it: measured from the chair's own
    geometry, hips on the cushion, back against the backrest, hands on the armrests (if it has them), feet on the
    floor. Chairs face -y at heading 0 like everything else. Returns the pose name it used."""
    from . import figure as fig
    bpy.context.view_layer.update()
    parts = [c for c in chair.children if c.type == "MESH"]
    m = chair.matrix_world
    rot = m.to_3x3().normalized()
    w = lambda x, y, z: m @ Vector((x, y, z))  # chair-local (local -y = the chair's front) → world
    to_local = m.inverted()
    down, back_dir = rot @ Vector((0, 0, -1)), rot @ Vector((0, 1, 0))
    top = _hit(parts, w(0, -0.05, 2.0), down)
    assert top is not None, f"{chair.name}: nothing to sit on under its centre"
    seat_z = (to_local @ top).z
    back = _hit(parts, w(0, -0.4, seat_z + 0.25), back_dir)
    back_y = (to_local @ back).y if back is not None else 0.15
    front_y = -0.05
    while front_y > -0.8 and (h := _hit(parts, w(0, front_y - 0.05, 2.0), down)) is not None and (to_local @ h).z > seat_z - 0.08:
        front_y -= 0.05
    arm = None
    for x in (0.2, 0.24, 0.28, 0.32, 0.36, 0.4, 0.45):
        h = _hit(parts, w(x, -0.05, 2.0), down)
        if h is not None and (to_local @ h).z > seat_z + 0.1:
            arm = (x + 0.03, (to_local @ h).z)
            break
    p = dict(fig.POSES["sit"])
    drop = p["drop"]
    oz = seat_z - (fig.BODY_Z - fig.BODY_H / 2 - drop) - 0.02  # the seated body's bottom sinks 2 cm into the cushion
    oy = back_y - fig.BODY_R - 0.03                            # its back against the backrest
    fy = front_y - oy - 0.12                                   # feet just past the seat's front edge, on the floor
    p["fR"], p["fL"] = (-0.12, fy, -oz), (0.12, fy, -oz)
    kz = seat_z - oz + 0.07  # thighs lie along the top of the cushion to knees over its front edge
    p["kneeR"], p["kneeL"] = (-0.11, front_y - oy + 0.02, kz), (0.11, front_y - oy + 0.02, kz)
    if arm:  # forearms along the armrests, hands near their front (the pose lowers seated hands by drop/2)
        hz = arm[1] - oz + drop * 0.5 + 0.03
        p["hR"], p["hL"] = (-arm[0], -0.18, hz), (arm[0], -0.18, hz)
        p["eR"], p["eL"] = (-1, 0.6, 0), (1, 0.6, 0)
    name = f"sit_{person.name}_{chair.name}"
    fig.POSES[name] = p
    person.place(tuple(w(0, oy, oz)), facing=math.degrees(m.to_euler().z), f=f)
    person.pose(name, f, snap=False)
    return name


# The modelled vehicles (scripts/fetch-models.py). kind → model folder; colour: whether its paint can be recoloured.
VEHICLES = {
    "sedan": "kiri10",          # modern four-door
    "police": "illinois90_police",
    "pickup": "conquer89_pickup",
    "old_sedan": "fairheaven80",
    "van": "shvan92",
    "box_truck": "lct3000_07",
}
_proto = {}
USED = set()  # downloaded models this build used (their CC-BY credits go in the video description)


def _is_headlamp(name):
    """The headlamp unit itself ("…_Headlights_UCB_Lights_and_Glass_0"), not its clear cover ("…Headlights_Glass…")."""
    n = name.lower()
    return "headlight" in n and "headlights_glass" not in n


def _load_vehicle(model):
    """Imports a model once into the hidden library, its meshes baked to the origin with the front along -Y."""
    USED.add(model)
    if model in _proto:
        return _proto[model]
    from .library import _library_coll
    path = os.path.join(ASSETS, "models", model, "scene.gltf")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == "MESH"]
    for o in meshes:
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
    # which way is the front: the headlights' side, measured from the actual vertices
    hl = [o for o in meshes if _is_headlamp(o.name)] or meshes
    c = sum((_center(o) for o in hl), Vector()) / len(hl)
    mid = sum(_box(meshes), Vector()) / 2
    d = c - mid
    import math as _m
    ang = _m.atan2(d.x, -d.y) if abs(d.x) > abs(d.y) else (0.0 if d.y < 0 else _m.pi)
    rot = Matrix.Rotation(-ang, 4, "Z")
    coll = bpy.data.collections.new(f"veh_{model}")
    _library_coll().children.link(coll)
    parts = []
    for o in meshes:
        o.data.transform(rot)
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)
        parts.append(o)
    for o in new:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    # make sure: the headlights must end up at -y (the front); if they don't, turn the whole car round
    hl = [o for o in parts if _is_headlamp(o.name)] or parts
    if sum(_center(o).y for o in hl) / len(hl) > 0:
        for o in parts:
            o.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
    _proto[model] = (parts, _box(parts))
    return _proto[model]


def _verts(o):
    """The mesh's vertex positions (its bound_box can be stale right after the mesh data is transformed)."""
    return [v.co.copy() for v in o.data.vertices]


def _center(o):
    vs = _verts(o)
    return sum(vs, Vector()) / max(1, len(vs))


def _box(objs):
    vs = [v for o in objs for v in _verts(o)]
    return (Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))), Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs))))


def vehicle(name="car", kind="sedan", at=(0, 0, 0), heading=0.0, color=None, driver="extra", lights="auto"):
    """A real modelled vehicle. kind: sedan, police, pickup, old_sedan, van, box_truck. heading: degrees, 0 = its
    front faces -Y (towards a camera in front). color: repaint the body ("#d8352a"), or None for the model's own.
    driver: "extra" (a passer-by at the wheel), a figure.Figure (a cast member, seated to fit under this car's roof and
    moving with it), or None only when parked. lights: "auto" = headlights, brake lights and light bars come on with
    the light preset's lamps (dusk, night, storm), True = always, False = never. Returns the root; its
    ["wheels"] lists the wheel objects (spin them when it drives)."""
    from . import figure as fig
    parts, (mn, mx) = _load_vehicle(VEHICLES[kind])
    root = geo.empty(name, at=at)
    root.rotation_euler = (0, 0, math.radians(heading))
    glass = tinted_glass()
    paint_m = car_paint(color) if color else None
    head_glow = world.lamp_glow("#fff4d6", 14) if lights == "auto" else glow("#fff4d6", 14 if lights else 0.01)
    brake_glow = world.lamp_glow("#ff1f1f", 6) if lights == "auto" else glow("#ff1f1f", 5 if lights else 0.2)
    wheels, steer, heads = [], None, []
    for p in parts:
        ob = geo.obj(f"{name}_{p.name[:40]}", p.data, parent=root)
        low = p.name.lower()
        for i, slot in enumerate(p.material_slots):
            mname = (slot.material.name if slot.material else "").lower()
            sub = None
            if "transperent" in mname or "transparent" in mname:
                if not any(k in low for k in ("headlight", "taillight", "reverse")):
                    sub = glass  # windows: see-through tinted, the driver and interior show
            elif paint_m and ("bodymat" in mname or "body" in mname and "badge" not in mname):
                sub = paint_m
            if _is_headlamp(low):
                sub = head_glow
            if "brakelights" in low:
                sub = brake_glow
            if sub is not None:
                ob.material_slots[i].link = "OBJECT"
                ob.material_slots[i].material = sub
        if "wheel" in low and "steering" not in low:
            wheels.append(ob)
        if "steering" in low:
            steer = _center(p)
        if _is_headlamp(low):
            heads.append(p)
    root["wheels"] = [w.name for w in wheels]
    # headlight beams: real spot lights at each lamp, pointing ahead and a touch down
    if lights and heads:
        c = sum((_center(h) for h in heads), Vector()) / len(heads)
        hb = _box(heads)
        half = (hb[1].x - hb[0].x) / 2
        for k, x in enumerate((c.x - max(half - 0.2, 0.45), c.x + max(half - 0.2, 0.45))):
            sd = bpy.data.lights.new(f"{name}_beam{k}", "SPOT")
            sd.spot_size = math.radians(48)
            sd.spot_blend = 0.5
            sd.color = (1.0, 0.95, 0.85)
            sd.shadow_soft_size = 0.05
            beam = geo.obj(f"{name}_beam{k}", sd, at=(x, mn.y - 0.05, c.z), rot=(-84, 0, 0), parent=root)
            if lights == "auto":
                world.lamp(beam, 900)
            else:
                sd.energy = 900
    # the driver: in the seat behind the steering wheel, fitted under this car's roof
    if driver == "extra":
        driver = fig.cast(f"{name}_driver", dict(color="#8a8f99", outfit=None, accent="#c9c9c9", pants="#3a3a40", shoes="#1c1c1c"))
    if driver is not None:
        sw = steer if steer is not None else Vector((0.35, mn.y + (mx.y - mn.y) * 0.4, mn.z + 0.95))
        seat_driver(driver, root, (sw.x, sw.y + 0.5), seat_z=sw.z - 0.38, roof_z=mx.z - 0.12)
    return root


# Real-world sizes for the downloaded props (metres; the longest side unless noted), because Sketchfab models come
# at any scale. Poly Haven models are already real size (None).
SIZES = {
    "hat_police": ("x", 0.6), "hat_beanie": ("x", 0.6), "hat_cowboy": ("x", 0.86), "hat_hardhat": ("x", 0.6), "hat_headphones": ("z", 0.6),
    "espresso_machine": ("x", 0.78), "latte_cup": ("x", 0.15), "takeaway_cup": ("z", 0.15), "pastry_case": ("y", 1.2),
    "pendant_lamp": ("z", 1.1), "chalk_sign": ("z", 1.0), "cafe_furniture": None, "CashRegister_01": ("z", 0.38),
    "bar_chair_round_01": None, "wooden_display_shelves_01": None, "potted_plant_04": None, "wall_clock": ("x", 0.36),
    "modern_ceiling_lamp_01": None, "croissant": None, "painted_wooden_chair_01": None,
    "exec_desk": ("x", 1.7), "office_chair": ("z", 1.2), "window_blinds": ("x", 1.55), "bankers_lamp": ("z", 0.42),
    "us_mailbox": ("z", 1.15), "american_house": None, "suburban_house": None,
    "stadium_light": ("z", 26.0), "grandstand": None, "modular_chainlink_fence": None, "baseball_bat": None, "baseball_01": None,
}
_models = {}


def _load_model(name):
    """Imports a downloaded model once: transforms baked, centred on x/y, resting on z=0, scaled to its real size."""
    USED.add(name)
    if name in _models:
        return _models[name]
    from .library import _library_coll
    d = os.path.join(ASSETS, "models", name)
    path = os.path.join(d, "scene.gltf") if os.path.exists(os.path.join(d, "scene.gltf")) else os.path.join(d, f"{name}.gltf")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    parts = [o for o in new if o.type == "MESH"]
    for o in parts:
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
    mn, mx = _box(parts)
    k = 1.0
    rule = SIZES.get(name)
    if rule:
        axis, want = rule
        k = want / max(1e-6, (mx - mn)["xyz".index(axis)])
    shift = Matrix.Scale(k, 4) @ Matrix.Translation(Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)))
    coll = bpy.data.collections.new(f"mdl_{name}")
    _library_coll().children.link(coll)
    for o in parts:
        o.data.transform(shift)
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)
    for o in new:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    _models[name] = (parts, _box(parts))
    return _models[name]


def model(name, at=(0, 0, 0), heading=0.0, scale=1.0, label=None, only=None):
    """A downloaded real-world prop at its real size, standing on `at`. heading: degrees about z. only: keep just the
    parts whose names contain one of these words (a set's single chair). Returns the root (an empty)."""
    parts, _ = _load_model(name)
    root = geo.empty(label or name, at=at)
    root.rotation_euler = (0, 0, math.radians(heading))
    root.scale = (scale, scale, scale)
    keep = [p for p in parts if not only or any(w in p.name.lower() for w in only)]
    off = (0, 0, 0)
    if only:  # the kept parts stand centred on `at`, like a whole model
        mn, mx = _box(keep)
        off = (-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)
    for p in keep:
        geo.obj(f"{root.name}_{p.name[:40]}", p.data, at=off, parent=root)
    return root


def size_of(name):
    """(width x, depth y, height z) of a model as placed by model()."""
    _, (mn, mx) = _load_model(name)
    return tuple(mx - mn)


def card(name, lines, size=(0.6, 0.3), bg="#f4efe2", border=None, at=(0, 0, 0), face=0.0, thick=0.012, offset=(0, 0, 0)):
    """A readable flat thing with print on its front (-y): a giant check, a folder, a paycheck, a phone screen, a
    headline, a sign. lines: [(text, size_m, color), ...] top to bottom, or (text, size_m, color, (dx, dz)) to place
    one exactly; size_m is the letters' height. Returns its root (an empty): stand it somewhere (at, face = degrees
    turned from facing -y) or put it in a hand with props.hold(who, card(...), "R", tilt=(0, 0, 0)) (offset moves the
    board off the root, e.g. (0.15, 0, 0) centres a two-handed carry held in the right hand). Text on its front faces
    the camera in front of whoever holds it."""
    root = geo.empty(name, at=at)
    root.rotation_euler = (0, 0, math.radians(face))
    w, h = size
    root["card_size"] = (w, h)  # for props.show
    ox, oy, oz = offset
    if border:
        geo.box(f"{name}_border", (w + 0.02, thick * 0.8, h + 0.02), paint(border, 0.5, grain=0.01), at=(ox, oy + 0.002, oz), parent=root)
    geo.box(f"{name}_board", (w, thick, h), paint(bg, 0.6, grain=0.01), at=(ox, oy, oz), bevel=min(0.004, thick / 3), parent=root)
    auto = [ln for ln in lines if len(ln) < 4]
    gap = h / (len(auto) + 1)
    k = 0
    for i, ln in enumerate(lines):
        t, s, c = ln[0], ln[1], ln[2]
        if len(ln) >= 4:
            dx, dz = ln[3]
        else:
            k += 1
            dx, dz = 0.0, h / 2 - gap * k
        geo.text(f"{name}_t{i}", t, size=s, mat=paint(c, 0.5, grain=0.0), at=(ox + dx, oy - thick / 2 - 0.0015, oz + dz), depth=0.0015, parent=root)
    return root


def easel(name, lines, at=(0, 0, 0), face=0.0, size=(1.0, 0.75), height=1.75, bg="#f6f6f2", frame="#5b3a22"):
    """A presentation board on a wooden easel (a chart, a whiteboard), its board's centre `height` m up, facing -y
    turned by `face`. lines as props.card. Returns (root, board): draw on it with geo boxes parented to the board
    root (x across, z up, y = -0.02 just in front)."""
    root = geo.empty(name, at=at)
    root.rotation_euler = (0, 0, math.radians(face))
    wood = paint(frame, 0.55, grain=0.05)
    w, h = size
    for s in (-1, 1):
        geo.box(f"{name}_leg{s}", (0.04, 0.04, height + h / 2), wood, at=(s * (w / 2 - 0.08), 0.02, (height + h / 2) / 2), rot=(-4, 0, 0), parent=root)
    geo.box(f"{name}_legb", (0.04, 0.04, height), wood, at=(0, 0.35, height / 2), rot=(12, 0, 0), parent=root)
    geo.box(f"{name}_ledge", (w + 0.06, 0.08, 0.03), wood, at=(0, -0.03, height - h / 2 - 0.03), parent=root)
    board = card(f"{name}_card", lines, size=(w, h), bg=bg, border=frame, at=(0, 0, height))
    board.parent = root
    return root, board


def show(who, card, f, width=None, above=None):
    """`who` holds a props.card up to the camera from frame f the way a person holds a big check: one hand on each side
    edge, the card just behind the hands (the mitts grip its edges, never pass through it), its top below the chin.
    Makes the pose for this card's width ("carry" with the hands as far apart as the card is wide) and puts the card
    in the right hand. Use it instead of hold + pose("carry") for anything with words held in both hands. above:
    the height (m) of a surface in front of them (a desk top, a counter): the card is held up clear of it instead of
    sinking into it."""
    w, h = card.get("card_size", (0.4, 0.3)) if width is None else (width, 0.3)
    hx = max(0.1, w / 2)
    name = show_pose(w)
    hold(who, card, "R")
    centre = min(0.95, 1.02 - h / 2)  # the card's middle, keeping its top under the chin (the head starts at ~1.05)
    if above is not None:
        centre = max(centre, above + 0.03 + h / 2)  # over a desk: clear of its top (it may cover the chin a little)
    card.location = (hx, 0.012, centre - 0.92)  # from the right hand: across to the middle, a hair behind the hands
    who.pose(name, f)
    return card


def show_pose(width):
    """The pose name for holding something `width` m wide in both hands by its side edges ("carry" with the hands that
    far apart): for k.put(..., pose=props.show_pose(0.44)) in a later scene that keeps the card in hand."""
    from . import figure as fig
    hx = max(0.1, width / 2)
    name = f"show_{int(round(hx * 200))}"
    if name not in fig.POSES:
        base = dict(fig.POSES["carry"])
        base.update(hR=(-hx, -0.34, 0.92), hL=(hx, -0.34, 0.92), eR=(-1, 0.1, -0.6), eL=(1, 0.1, -0.6))
        fig.POSES[name] = base
    return name


def baseball(name="baseball", at=(0, 0, 0), r=0.037):
    """A regulation baseball (7.4 cm): white leather with its red figure-eight stitching. Returns its root (an
    empty) to key along a flight (geo.key(ball, "location", …))."""
    root = geo.empty(name, at=at)
    geo.sphere(f"{name}_leather", r, paint("#f4f1e8", 0.6, grain=0.02), seg=24, parent=root)
    # the seam: the classic curve round the ball, as a thin red tube just above the leather
    pts = []
    for i in range(49):
        t = 2 * math.pi * i / 48
        v = Vector((math.cos(t) * (1 - 0.37 * math.cos(2 * t)), math.sin(t) * (1 + 0.37 * math.cos(2 * t)), 0.62 * math.sin(2 * t)))
        pts.append(tuple(v.normalized() * r * 1.03))
    geo.tube(f"{name}_seam", pts, r=r * 0.07, mat=paint("#c8312b", 0.5, grain=0.0), parent=root)
    return root
