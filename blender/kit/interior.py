# Rooms built like the real thing (prompts/draw-blender.md): real sizes, real materials, windows you can see through
# both ways, lamps that light the room, furniture and stock where it belongs. Each set returns a Set: named spots
# (where people stand, where the camera can look) so scenes place things by name, not by guessing coordinates.
import math
import bpy
from mathutils import Vector
from . import geo, nature, props, street
from .mats import flat, paint, pbr, rgb
from .props import tinted_glass


class Set:
    """A built location: its origin, named spots {name: (x, y, z, facing°)} in world space, and its key objects."""

    def __init__(self, name, origin):
        self.name = name
        self.origin = Vector(origin)
        self.spots = {}
        self.things = {}
        self.solids = []  # what bodies must never be inside (counters, trunks, car bodies): checked before render
        self.seats = {}  # spot name → the chair there: k.put(…, pose="sit") sits them in it (props.seat)

    def spot(self, name):
        return self.spots[name]

    def at(self, x, y, z=0.0):
        return self.origin + Vector((x, y, z))


def _one_sided(mat, name):
    """A copy of mat that hides its back faces from the camera (a film set's fourth wall); shadows stay."""
    m = bpy.data.materials.get(name) or mat.copy()
    m.name = name
    m.use_backface_culling = True
    return m


def _wall(name, x0, x1, y, z0, z1, mat, depth=0.18):
    return geo.box(name, (x1 - x0, depth, z1 - z0), mat, at=((x0 + x1) / 2, y, (z0 + z1) / 2))


def _light(name, kind, at, energy, color=(1.0, 0.85, 0.66), size=0.3, rot=(0, 0, 0)):
    d = bpy.data.lights.new(name, kind)
    d.energy = energy
    d.color = color
    if kind == "AREA":
        d.size = size
    else:
        d.shadow_soft_size = size
    return geo.obj(name, d, at=at, rot=rot)


def menu_board(name, at, items, title="MENU", width=2.0, height=1.1, facing=0.0):
    """A framed chalkboard menu on a wall: a wooden frame, a dark board and real chalk-white lines "ITEM … $PRICE"
    you can read. at: the board's centre; facing: degrees, 0 = it faces -Y."""
    root = geo.empty(name, at=at)
    root.rotation_euler = (0, 0, math.radians(facing))
    wood = pbr("wood_floor", scale=2.0, tint="#7a5536")
    geo.box(f"{name}_frame", (width + 0.12, 0.06, height + 0.12), wood, at=(0, 0, 0), bevel=0.01, parent=root)
    geo.box(f"{name}_board", (width, 0.03, height), paint("#1e2420", rough=0.92, grain=0.25), at=(0, -0.025, 0), parent=root)
    chalk = flat("#f1eee6", 0.9)
    geo.text(f"{name}_title", title, size=0.16, mat=chalk, at=(0, -0.045, height / 2 - 0.16), parent=root)
    n = len(items)
    for i, (item, price) in enumerate(items):
        z = height / 2 - 0.36 - i * (height - 0.45) / max(1, n)
        geo.text(f"{name}_item{i}", item, size=0.1, mat=chalk, at=(-width / 2 + 0.12, -0.045, z), align="LEFT", parent=root)
        geo.text(f"{name}_price{i}", price, size=0.1, mat=flat("#f4d37a", 0.9), at=(width / 2 - 0.12, -0.045, z), align="RIGHT", parent=root)
    return root


def coffee_bag(name, at, color, label, heading=0.0):
    """A coffee bag on a shelf: a paper pouch with a folded top and a printed label."""
    root = geo.empty(name, at=at)
    root.rotation_euler = (0, 0, math.radians(heading))
    geo.box(f"{name}_bag", (0.12, 0.07, 0.2), paint(color, rough=0.85, grain=0.1), at=(0, 0, 0), base=True, bevel=0.012, parent=root)
    geo.box(f"{name}_fold", (0.12, 0.02, 0.03), paint(color, rough=0.85, grain=0.1), at=(0, 0, 0.215), bevel=0.005, parent=root)
    geo.box(f"{name}_label", (0.085, 0.004, 0.07), paint("#f3ecdc", rough=0.7, grain=0), at=(0, -0.037, 0.1), parent=root)
    geo.text(f"{name}_text", label, size=0.018, mat=flat("#3a2a1c"), at=(0, -0.04, 0.1), parent=root)
    return root


def cafe(name="cafe", origin=(0, 0, 0), sign="CORNER CAFE", menu=(("LATTE", "$6.00"), ("CAPPUCCINO", "$5.50"), ("ESPRESSO", "$3.50"), ("MOCHA", "$6.50")),
         width=9.0, depth=7.5, height=3.3, street_outside=True):
    """A corner coffee shop: shopfront glass to the street (y < 0), counter with an espresso machine, till and pastry
    case, a chalk menu and coffee-bag shelves on an exposed-brick back wall, pendant lamps, tables by the window.
    Returns a Set with spots: barista (behind the counter at the machine), till (behind the till), customer (at the
    counter, facing it), window_table, door, menu (the board's centre), machine (the espresso machine's spout), outside
    (on the pavement facing the shop)."""
    o = Vector(origin)
    S = Set(name, o)
    W, D, H = width, depth, height
    x0, x1 = o.x - W / 2, o.x + W / 2
    y0, y1 = o.y, o.y + D
    plaster = pbr("plaster", scale=0.8, tint="#f1e4cf")
    brick = pbr("brick", scale=0.9, tint="#d9a58a")
    frame = paint("#26292b", rough=0.4, metal=0.6, grain=0)
    # shell: wooden floor, plaster side walls, brick back wall, white ceiling
    geo.plane(f"{name}_floor", (W, D), pbr("wood_floor", scale=0.6, tint="#d9b48c"), at=(o.x, (y0 + y1) / 2, o.z + 0.005))
    geo.plane(f"{name}_ceiling", (W, D), paint("#f4f1ea", rough=0.9, grain=0.02), at=(o.x, (y0 + y1) / 2, o.z + H), rot=(180, 0, 0))
    _wall(f"{name}_back", x0, x1, y1, o.z, o.z + H, brick)
    for s, x in (("L", x0), ("R", x1)):
        geo.box(f"{name}_side{s}", (0.18, D, H), plaster, at=(x, (y0 + y1) / 2, o.z + H / 2))
    # shopfront: low wall, big glass panes in dark frames, a glass door, the band above
    door_x = x1 - 1.4
    _wall(f"{name}_sill", x0, x1, y0, o.z, o.z + 0.55, plaster)
    _wall(f"{name}_lintel", x0, x1, y0, o.z + 2.55, o.z + H, plaster)
    glass = tinted_glass((0.82, 0.88, 0.9), 0.8)
    panes = [(x0 + 0.1, door_x - 0.6)]
    for a, b in panes:
        n = 3
        for i in range(n):
            pa = a + (b - a) * i / n
            pb = a + (b - a) * (i + 1) / n
            geo.box(f"{name}_pane{i}", (pb - pa - 0.08, 0.02, 2.0), glass, at=((pa + pb) / 2, y0, o.z + 1.55))
        for i in range(n + 1):
            geo.box(f"{name}_mullion{i}", (0.08, 0.14, 2.0), frame, at=(a + (b - a) * i / n, y0, o.z + 1.55))
    geo.box(f"{name}_sillframe", (door_x - 0.6 - x0, 0.2, 0.06), frame, at=((x0 + door_x - 0.6) / 2, y0, o.z + 0.55))
    # glass door with a push bar, and the wall beside it
    geo.box(f"{name}_doorframe", (1.1, 0.12, 2.3), frame, at=(door_x, y0, o.z + 1.15))
    geo.box(f"{name}_doorglass", (0.95, 0.03, 2.15), glass, at=(door_x, y0 - 0.02, o.z + 1.15))
    geo.box(f"{name}_doorbar", (0.7, 0.05, 0.04), paint("#c9ccd1", 0.2, 0.9, 0), at=(door_x, y0 - 0.08, o.z + 1.05), bevel=0.01)
    _wall(f"{name}_doorside", door_x + 0.55, x1, y0, o.z, o.z + 2.55, plaster)
    _wall(f"{name}_doorside2", door_x - 0.6, door_x - 0.55, y0, o.z, o.z + 2.55, plaster)
    _wall(f"{name}_doortop", door_x - 0.55, door_x + 0.55, y0, o.z + 2.3, o.z + 2.55, plaster)
    # the floor above: brick facade with sash windows, a cornice on top (a real building, not a box)
    up = o.z + H
    geo.box(f"{name}_upper", (W + 0.2, 0.3, 3.2), pbr("brick", scale=0.9, tint="#c98a6e"), at=(o.x, y0 + 0.05, up + 1.6))
    geo.box(f"{name}_uppersides", (W + 0.2, D, 3.2), pbr("brick", scale=0.9, tint="#c98a6e"), at=(o.x, (y0 + y1) / 2 + 0.2, up + 1.6))
    win_glass = tinted_glass((0.32, 0.36, 0.4), 0.25)
    for i, wx in enumerate((-W * 0.3, 0.0, W * 0.3)):
        cxw = o.x + wx
        geo.box(f"{name}_upwin{i}", (1.1, 0.06, 1.6), win_glass, at=(cxw, y0 - 0.11, up + 1.55))
        geo.box(f"{name}_upframe{i}", (1.24, 0.1, 1.74), paint("#efe9df", 0.5, grain=0.02), at=(cxw, y0 - 0.08, up + 1.55))
        geo.box(f"{name}_upbar{i}", (1.1, 0.07, 0.05), paint("#efe9df", 0.5, grain=0.02), at=(cxw, y0 - 0.12, up + 1.55))
        geo.box(f"{name}_upsill{i}", (1.4, 0.2, 0.08), paint("#d8d2c6", 0.6, grain=0.05), at=(cxw, y0 - 0.15, up + 0.7))
        geo.box(f"{name}_upcurtain{i}", (1.0, 0.02, 1.4), paint("#e8dcc4", 0.9, grain=0.08), at=(cxw, y0 + 0.02, up + 1.6))
    geo.box(f"{name}_cornice", (W + 0.5, 0.5, 0.25), paint("#e6dfd2", 0.6, grain=0.04), at=(o.x, y0 - 0.05, up + 3.2), bevel=0.03)
    geo.box(f"{name}_roof", (W + 0.4, D + 0.4, 0.15), paint("#4a4a4f", 0.9, grain=0.05), at=(o.x, (y0 + y1) / 2, up + 3.25))
    # outside: sign band, painted sign, striped awning, pavement and kerb
    geo.box(f"{name}_signband", (W - 0.4, 0.08, 0.55), paint("#1f4a3a", rough=0.45, grain=0.02), at=(o.x, y0 - 0.14, o.z + 2.92), bevel=0.02)
    geo.text(f"{name}_signtext", sign, size=0.34, mat=flat("#f3e6c8", 1.2), at=(o.x, y0 - 0.19, o.z + 2.9), depth=0.02)
    awn = geo.plane(f"{name}_awning", (door_x - 0.7 - x0, 1.1), _stripes("#1f4a3a", "#f1e9d8"), at=((x0 + door_x - 0.6) / 2, y0 - 0.5, o.z + 2.45), rot=(-28, 0, 0))
    awn.data.uv_layers.new(name="UVMap")
    geo.plane(f"{name}_pavement", (W + 30, 3.0), pbr("pavement", scale=0.5, tint="#d6d2ca"), at=(o.x, y0 - 1.5, o.z + 0.12))
    geo.box(f"{name}_kerb", (W + 30, 0.2, 0.14), paint("#b9b6ae", 0.8, grain=0.1), at=(o.x, y0 - 3.0, o.z + 0.07))
    # the counter: wood-panelled front, pale stone top, ~1 m high like a real one
    cy = y1 - 2.4
    cx0, cx1 = x0 + 1.2, x1 - 2.2
    geo.box(f"{name}_counter", (cx1 - cx0, 0.7, 0.98), pbr("wood_floor", scale=1.4, tint="#8a5e3c"), at=((cx0 + cx1) / 2, cy, o.z), base=True)
    geo.box(f"{name}_countertop", (cx1 - cx0 + 0.06, 0.78, 0.05), paint("#ebe7e1", rough=0.22, grain=0.03), at=((cx0 + cx1) / 2, cy, o.z + 0.98), base=True, bevel=0.01)
    top = o.z + 1.03
    # on the counter: the espresso machine, the till, the pastry case, cups
    mach = props.model("espresso_machine", at=(cx0 + 1.2, cy + 0.05, top), heading=180, label=f"{name}_machine")  # its working face towards the barista
    till = props.model("CashRegister_01", at=(cx1 - 0.7, cy, top), heading=180, label=f"{name}_till")
    case = props.model("pastry_case", at=((cx0 + cx1) / 2 + 0.2, cy - 0.05, top), heading=-90, label=f"{name}_case")  # cakes face the customers
    for i in range(3):
        props.model("takeaway_cup", at=(cx0 + 2.1 + i * 0.09, cy + 0.2, top), label=f"{name}_cup{i}")
    latte = props.model("latte_cup", at=(cx0 + 2.5, cy - 0.22, top), label=f"{name}_latte")  # served, on the customer's side
    # behind the counter: back shelves with coffee bags, the menu board above them
    for i, x in enumerate((o.x - 2.6, o.x - 1.4)):
        props.model("wooden_display_shelves_01", at=(x, y1 - 0.3, o.z), heading=90, label=f"{name}_shelf{i}")
    colors = ["#7a4a2a", "#2f5d50", "#a2402a", "#d8b15a", "#3b3b4f", "#7a4a2a"]
    for i in range(6):
        for row, z in enumerate((0.62, 1.05)):
            coffee_bag(f"{name}_bag{i}{row}", at=(o.x - 3.0 + (i % 3) * 0.13 + (1.2 if i > 2 else 0), y1 - 0.3, o.z + z), color=colors[(i + row) % 6], label="HOUSE BLEND")
    S.things["menu"] = menu_board(f"{name}_menu", at=(o.x + 0.6, y1 - 0.12, o.z + 2.1), items=menu)
    # pendant lamps over the counter (real lights) and soft ceiling panels
    for i, x in enumerate((cx0 + 0.8, (cx0 + cx1) / 2, cx1 - 0.8)):
        props.model("pendant_lamp", at=(x, cy, o.z + H - 1.1), label=f"{name}_pendant{i}")
        _light(f"{name}_pendantlight{i}", "POINT", (x, cy, o.z + H - 1.02), 120, size=0.06)
    for i, x in enumerate((o.x - 2.5, o.x + 1.5)):
        for j, y in enumerate((y0 + 1.6, y1 - 1.2)):
            _light(f"{name}_ceil{i}{j}", "AREA", (x, y, o.z + H - 0.02), 180, size=1.2, rot=(0, 0, 0))
    # seating by the window, a plant on the sill, a clock on the wall, stools at the counter
    props.model("cafe_furniture", at=(x0 + 1.9, y0 + 1.7, o.z), heading=0, label=f"{name}_tableset")
    props.model("potted_plant_04", at=(x0 + 0.5, y0 + 0.25, o.z + 0.55), label=f"{name}_plant")
    props.model("wall_clock", at=(x0 + 0.1, (y0 + y1) / 2, o.z + 2.2), heading=-90, label=f"{name}_clock")
    for i, x in enumerate((cx0 + 0.6, cx0 + 1.6)):
        props.model("bar_chair_round_01", at=(x, cy - 0.85, o.z), label=f"{name}_stool{i}")
    props.model("chalk_sign", at=(door_x - 1.4, y0 - 1.2, o.z + 0.12), heading=20, label=f"{name}_asign")
    if street_outside:
        street.road(f"{name}_road", start=(o.x - 120, y0 - 7.0), end=(o.x + 120, y0 - 7.0))
        nature.ground(f"{name}_ground", center=(o.x, y0 - 40), size=(400, 60))
        for i, x in enumerate((-14, -2, 11)):
            nature.oak(f"{name}_streettree{i}", at=(o.x + x, y0 - 13, o.z), height=8, width=8, seed=60 + i)
    # spots (world space; facing: degrees, 0 = facing -Y)
    S.spots = {
        # beside the machine (a real machine is as tall as our figures' eyes, so behind it their face would hide)
        "barista": (cx0 + 2.0, cy + 0.75, o.z, 0.0),
        "barista_at_machine": (cx0 + 1.2, cy + 0.75, o.z, 180.0),
        "till": (cx1 - 0.7, cy + 0.75, o.z, 0.0),
        "customer": (cx0 + 3.0, cy - 0.85, o.z, 180.0),
        "window_table": (x0 + 1.9, y0 + 1.7, o.z, 0.0),
        "door": (door_x, y0 + 0.6, o.z, 180.0),
        "menu": (o.x + 0.6, y1 - 0.15, o.z + 2.1, 0.0),
        "machine": (cx0 + 1.2, cy + 0.05, top + 0.25, 0.0),
        "counter_top": ((cx0 + cx1) / 2, cy - 0.2, top, 0.0),
        "latte": (cx0 + 2.5, cy - 0.22, top, 0.0),
        "outside": (o.x, y0 - 2.0, o.z + 0.12, 180.0),
    }
    S.things.update(machine=mach, till=till, case=case, latte=latte)
    return S


def office(name="office", origin=(0, 0, 0), width=8.0, depth=7.0, height=3.2):
    """An executive's office: dark wood-panelled back wall with a carved cabinet and built-in bookshelves, a mahogany
    desk with a leather chair, two leather guest chairs, a rug, tall windows with blinds on the right wall (x > 0),
    the door in the front wall (y = 0). Spots: owner (standing behind the desk, facing the guests),
    owner_seat (in his chair: pose "sit"), desk_top (the desk's surface centre), guest_left / guest_right (standing
    beside the guest chairs, facing the desk), guest_left_seat / guest_right_seat (in the guest chairs: pose "sit"),
    window (looking out of the right
    window), door (just inside, facing in), shelf (in front of the left bookshelf), centre (the middle of the room)."""
    o = Vector(origin)
    S = Set(name, o)
    W, D, H = width, depth, height
    x0, x1 = o.x - W / 2, o.x + W / 2
    y0, y1 = o.y, o.y + D
    panel = pbr("wood_panel", scale=0.7, tint="#ffd2a8")
    plaster = pbr("plaster", scale=0.8, tint="#e9dfcc")
    trim = paint("#3a2418", rough=0.45, grain=0.03)
    # shell: parquet floor, white ceiling with a cornice, panelled back wall, wainscot + plaster on the other three
    geo.plane(f"{name}_floor", (W, D), pbr("parquet", scale=0.8, tint="#a3978c"), at=(o.x, (y0 + y1) / 2, o.z + 0.005))
    geo.plane(f"{name}_ceiling", (W, D), paint("#f2efe8", rough=0.9, grain=0.02), at=(o.x, (y0 + y1) / 2, o.z + H), rot=(180, 0, 0))
    _wall(f"{name}_back", x0, x1, y1, o.z, o.z + H, panel)
    win_y = ((y0 + 1.6, y0 + 3.2), (y0 + 4.1, y0 + 5.7))  # the right wall's two windows (y from..to)
    sill, head = o.z + 0.8, o.z + 2.6
    for s, x in (("L", x0), ("R", x1)):
        if s == "L":
            geo.box(f"{name}_side{s}", (0.18, D, H - 1.0), plaster, at=(x, (y0 + y1) / 2, o.z + 1.0 + (H - 1.0) / 2))
        else:  # the window wall: solid between and around the openings
            cuts = [y0] + [v for w in win_y for v in w] + [y1]
            for i in range(0, len(cuts), 2):
                geo.box(f"{name}_side{s}{i}", (0.18, cuts[i + 1] - cuts[i], o.z + H - sill), plaster, at=(x, (cuts[i] + cuts[i + 1]) / 2, (sill + o.z + H) / 2))
            for i, (a, b) in enumerate(win_y):
                geo.box(f"{name}_head{s}{i}", (0.18, b - a, o.z + H - head), plaster, at=(x, (a + b) / 2, (head + o.z + H) / 2))
        geo.box(f"{name}_wains{s}", (0.2, D, 1.0 if s == "L" else sill - o.z), panel, at=(x, (y0 + y1) / 2, o.z), base=True)
        geo.box(f"{name}_dado{s}", (0.24, D, 0.05), trim, at=(x, (y0 + y1) / 2, o.z + (1.0 if s == "L" else sill - o.z)), base=True)
    # the front wall is the set's "fourth wall": one-sided panels facing into the room. Seen from inside it is a wall
    # with the door; a camera standing back behind it (medium shots of the desk) looks straight through, and it still
    # lights and shadows the room.
    door_x = x0 + 1.3
    fourth = lambda m, n: _one_sided(m, f"{name}_{n}")
    for n, (a, b, z0, z1, m) in {"front": (door_x + 0.55, x1, o.z + 1.0, o.z + H, plaster), "frontw": (door_x + 0.55, x1, o.z, o.z + 1.0, panel),
                                  "front2": (x0, door_x - 0.55, o.z, o.z + H, plaster), "doortop": (door_x - 0.55, door_x + 0.55, o.z + 2.2, o.z + H, plaster),
                                  "door": (door_x - 0.5, door_x + 0.5, o.z, o.z + 2.18, pbr("wood_floor", scale=1.2, tint="#5a3524"))}.items():
        geo.plane(f"{name}_{n}", (b - a, z1 - z0), fourth(m, n), at=((a + b) / 2, y0 + (0.03 if n == "door" else 0.0), (z0 + z1) / 2), rot=(-90, 0, 0))
    geo.plane(f"{name}_doorframe", (1.2, 0.08), fourth(trim, "doorframe"), at=(door_x, y0 + 0.04, o.z + 2.22), rot=(-90, 0, 0))
    geo.plane(f"{name}_doorknob", (0.07, 0.07), fourth(paint("#c9a54a", 0.25, 0.9, 0), "doorknob"), at=(door_x + 0.38, y0 + 0.05, o.z + 1.0), rot=(-90, 0, 0))
    for side, (a, b) in (("y1", (x0, x1)),):
        geo.box(f"{name}_cornice_{side}", (b - a, 0.14, 0.12), paint("#f2efe8", 0.7, grain=0.02), at=((a + b) / 2, y1 - 0.07, o.z + H - 0.06))
    for s, x in (("L", x0), ("R", x1)):
        geo.box(f"{name}_cornice_{s}", (0.14, D, 0.12), paint("#f2efe8", 0.7, grain=0.02), at=(x + (0.07 if s == "L" else -0.07), (y0 + y1) / 2, o.z + H - 0.06))
    # the right wall's windows: glass, dark frames, a sill, the blinds half down; daylight pours in
    glass = tinted_glass((0.85, 0.9, 0.93), 0.85)
    for i, (a, b) in enumerate(win_y):
        cy = (a + b) / 2
        geo.box(f"{name}_glass{i}", (0.02, b - a, head - sill), glass, at=(x1, cy, (sill + head) / 2))
        for j, z in enumerate((sill, head)):
            geo.box(f"{name}_wframe{i}{j}", (0.14, b - a + 0.1, 0.07), trim, at=(x1 - 0.02, cy, z))
        for j, y in enumerate((a, b)):
            geo.box(f"{name}_wjamb{i}{j}", (0.14, 0.07, head - sill), trim, at=(x1 - 0.02, y, (sill + head) / 2))
        geo.box(f"{name}_wmullion{i}", (0.1, 0.05, head - sill), trim, at=(x1 - 0.02, cy, (sill + head) / 2))
        geo.box(f"{name}_wsill{i}", (0.26, b - a + 0.2, 0.05), trim, at=(x1 - 0.1, cy, sill - 0.03))
        bh = props.size_of("window_blinds")[2]
        k = min(1.0, (head - sill + 0.04) / bh)  # hangs from just above the opening, never past the sill
        props.model("window_blinds", at=(x1 - 0.12, cy, head + 0.04 - bh * k), heading=BLINDS_HEADING, scale=k, label=f"{name}_blinds{i}")
        _light(f"{name}_daylight{i}", "AREA", (x1 - 0.3, cy, (sill + head) / 2), 220, color=(1.0, 0.96, 0.9), size=1.6, rot=(0, -90, 0))
    # back wall: the carved cabinet behind the desk, built-in bookshelves either side full of real books
    cab = props.model("vintage_cabinet_01", at=(o.x, y1 - 0.42, o.z), heading=CABINET_HEADING, label=f"{name}_cabinet")
    props.model("mantel_clock_01", at=(o.x + 0.55, y1 - 0.32, o.z + 1.05), heading=180, label=f"{name}_clock")
    shelf_mat = pbr("wood_floor", scale=1.4, tint="#4a2c1e")
    for k, sx in enumerate((o.x - 2.45, o.x + 2.45)):
        sw = 1.7
        geo.box(f"{name}_shelfback{k}", (sw, 0.04, 2.6), shelf_mat, at=(sx, y1 - 0.12, o.z), base=True)
        for s, ex in (("a", sx - sw / 2), ("b", sx + sw / 2)):
            geo.box(f"{name}_shelfside{k}{s}", (0.05, 0.42, 2.6), shelf_mat, at=(ex, y1 - 0.31, o.z), base=True)
        geo.box(f"{name}_shelftop{k}", (sw + 0.1, 0.46, 0.06), shelf_mat, at=(sx, y1 - 0.31, o.z + 2.6), base=True)
        for r, z in enumerate((0.0, 0.5, 1.0, 1.5, 2.05)):
            geo.box(f"{name}_shelf{k}{r}", (sw, 0.42, 0.04), shelf_mat, at=(sx, y1 - 0.31, o.z + z), base=True)
            if r == 0:
                continue
            for b, bx in enumerate((sx - 0.5, sx + 0.18)):
                if (k + r + b) % 4 == 3:  # gaps where a real shelf has an ornament or nothing
                    continue
                props.model("book_encyclopedia_set_01", at=(bx, y1 - 0.38, o.z + z + 0.04), heading=0, label=f"{name}_books{k}{r}{b}")
        props.model("standing_picture_frame_01", at=(sx + 0.55, y1 - 0.3, o.z + 1.54), heading=90, label=f"{name}_frame{k}")
    # the desk, the owner's leather chair behind it, two guest chairs in front, a rug under it all
    dy = y1 - 2.6  # leaves room for the owner to stand between the desk and his chair
    geo.plane(f"{name}_rug", (3.6, 3.0), paint("#6b2228", rough=0.95, grain=0.12), at=(o.x, dy - 0.4, o.z + 0.012))
    geo.plane(f"{name}_rugborder", (3.7, 3.1), paint("#a8875a", rough=0.95, grain=0.1), at=(o.x, dy - 0.4, o.z + 0.01))
    desk = props.model("exec_desk", at=(o.x, dy, o.z), heading=DESK_HEADING, label=f"{name}_desk")
    top = o.z + props.size_of("exec_desk")[2]
    chair = props.model("office_chair", at=(o.x, dy + 1.42, o.z), heading=CHAIR_HEADING, only=["object_4"], label=f"{name}_chair")
    guests = [props.model("modern_arm_chair_01", at=(gx, dy - 1.25, o.z), heading=GUEST_HEADING, label=f"{name}_guest{k}") for k, gx in enumerate((o.x - 0.65, o.x + 0.65))]
    lamp = props.model("bankers_lamp", at=(o.x - 0.6, dy + 0.1, top), heading=LAMP_HEADING, label=f"{name}_lamp")
    _light(f"{name}_lamplight", "POINT", (o.x - 0.6, dy + 0.05, top + 0.3), 25, size=0.05)
    props.model("standing_picture_frame_01", at=(o.x + 0.65, dy + 0.15, top), heading=-90, label=f"{name}_deskframe")
    # the left wall: a big framed picture, a plant in the corner; ceiling lights
    props.model("hanging_picture_frame_02", at=(x0 + 0.1, (y0 + y1) / 2 + 0.4, o.z + 1.45), heading=90, scale=1.6, label=f"{name}_picture")
    props.model("potted_plant_02", at=(x0 + 0.55, y1 - 0.6, o.z), label=f"{name}_plant")
    props.model("potted_plant_02", at=(x1 - 0.5, y0 + 0.6, o.z), heading=140, label=f"{name}_plant2")
    for i, x in enumerate((o.x - 2.2, o.x, o.x + 2.2)):
        for j, y in enumerate((y0 + 2.0, y1 - 2.0)):
            _light(f"{name}_ceil{i}{j}", "AREA", (x, y, o.z + H - 0.02), 320, size=1.0)
            geo.cyl(f"{name}_ceilfix{i}{j}", 0.22, 0.02, flat("#fff6e6", 2.0), at=(x, y, o.z + H - 0.02), base=False)
    # warm light washing down the back wall: the cabinet and the books glow behind the owner
    _light(f"{name}_wallwash", "AREA", (o.x, y1 - 1.3, o.z + H - 0.1), 700, size=5.0, rot=(35, 0, 0))
    # soft light up onto the ceiling, the way a real room's light bounces off it
    _light(f"{name}_ceilingbounce", "AREA", (o.x, (y0 + y1) / 2, o.z + H - 1.1), 60, color=(1.0, 0.93, 0.84), size=6.0, rot=(180, 0, 0))
    # and over the door wall, so reverse shots onto the guests aren't dark
    _light(f"{name}_frontwash", "AREA", (o.x, y0 + 1.4, o.z + H - 0.1), 450, size=5.0, rot=(-35, 0, 0))
    # outside the windows: lawn and trees, so the view is a real place
    nature.ground(f"{name}_outside", center=(x1 + 30, (y0 + y1) / 2), size=(60, 80))
    for i, y in enumerate((-6, 4, 14)):
        nature.oak(f"{name}_tree{i}", at=(x1 + 12 + i * 3, o.y + y, o.z), height=8, width=8, seed=70 + i)
    S.spots = {
        "owner": (o.x, dy + 0.62, o.z, 0.0),
        "owner_seat": (o.x, dy + 1.42, o.z, 0.0),
        "desk_top": (o.x, dy, top, 0.0),
        "guest_left": (o.x - 1.45, dy - 0.95, o.z, 180.0),
        "guest_right": (o.x + 1.45, dy - 0.95, o.z, 180.0),
        "guest_left_seat": (o.x - 0.65, dy - 1.25, o.z, 180.0),
        "guest_right_seat": (o.x + 0.65, dy - 1.25, o.z, 180.0),
        "window": (x1 - 0.7, win_y[0][1] - 0.8, o.z, 90.0),  # facing +x: out of the window
        "door": (door_x, y0 + 0.7, o.z, 180.0),
        "shelf": (o.x - 2.45, y1 - 1.1, o.z, 180.0),
        "centre": (o.x, (y0 + y1) / 2 - 0.5, o.z, 180.0),
    }
    S.seats = {"owner_seat": chair, "guest_left_seat": guests[0], "guest_right_seat": guests[1]}
    S.things.update(desk=desk, chair=chair, cabinet=cab, lamp=lamp)
    return S


# How the office's downloaded models face (degrees about z so their fronts face the right way); tuned on test renders.
DESK_HEADING = 180.0
CHAIR_HEADING = 0.0
GUEST_HEADING = 180.0
CABINET_HEADING = 0.0
LAMP_HEADING = 0.0
BLINDS_HEADING = 0.0


def _stripes(a, b, n=10):
    """Awning canvas: wide stripes of two colours along the cloth."""
    m = bpy.data.materials.get(f"stripes{a}{b}")
    if m:
        return m
    m = bpy.data.materials.new(f"stripes{a}{b}")
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = 0.8
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.wave_profile = "SAW"
    wave.inputs["Scale"].default_value = n / 2
    nt.links.new(tc.outputs["Generated"], wave.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = rgb(a)
    ramp.color_ramp.elements[1].position = 0.5
    ramp.color_ramp.elements[1].color = rgb(b)
    nt.links.new(wave.outputs["Fac"], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], p.inputs["Base Color"])
    return m
