# Roads and street furniture: asphalt that goes glossy in the storm, painted lines, gravel shoulders, signs.
import math
import bpy
from mathutils import Vector
from . import geo
from .mats import flat, paint, pbr
from . import world


def road(name="road", start=(0, -100), end=(0, 300), width=7.4, center="double_yellow", edge=True, shoulder=1.0):
    """A straight two-lane road from start to end (x, y). center: "double_yellow", "dashed_white", "dashed_yellow"
    or None. Returns a function that says whether a point (x, y arrays) is on the road or shoulder (to keep grass off)."""
    a, b = Vector((*start, 0)), Vector((*end, 0))
    d = b - a
    L = d.length
    ang = math.degrees(math.atan2(d.y, d.x)) - 90
    mid = (a + b) / 2
    geo.plane(f"{name}_asphalt", (width, L), pbr("asphalt", scale=0.35, tint="#b9b9bd", wet=True), at=(mid.x, mid.y, 0.02), rot=(0, 0, ang))
    for s in (-1, 1):
        off = Vector((math.cos(math.radians(ang)), math.sin(math.radians(ang)), 0)) * s * (width / 2 + shoulder / 2)
        geo.plane(f"{name}_shoulder{s}", (shoulder, L), pbr("asphalt", scale=0.5, tint="#d8d3ca"), at=(mid.x + off.x, mid.y + off.y, 0.012), rot=(0, 0, ang))
    white = paint("#f2f2ee", rough=0.45, grain=0.02)
    yellow = paint("#f0b81c", rough=0.45, grain=0.02)
    side = Vector((math.cos(math.radians(ang)), math.sin(math.radians(ang)), 0))

    def line(tag, offset, mat, dash=None, w=0.13):
        c = mid + side * offset
        if not dash:
            geo.plane(f"{name}_{tag}", (w, L), mat, at=(c.x, c.y, 0.026), rot=(0, 0, ang))
            return
        n = int(L / (dash[0] + dash[1]))
        u = d.normalized()
        for i in range(n):
            p = a + side * offset + u * (i * (dash[0] + dash[1]) + dash[0] / 2)
            geo.plane(f"{name}_{tag}{i}", (w, dash[0]), mat, at=(p.x, p.y, 0.026), rot=(0, 0, ang))

    if edge:
        line("edgeL", -width / 2 + 0.25, white)
        line("edgeR", width / 2 - 0.25, white)
    if center == "double_yellow":
        line("cl1", -0.12, yellow)
        line("cl2", 0.12, yellow)
    elif center == "dashed_white":
        line("cd", 0, white, (3, 6))
    elif center == "dashed_yellow":
        line("cd", 0, yellow, (3, 6))
    half = width / 2 + shoulder
    u = d.normalized()

    def off_road(x, y):
        # distance from the road's centre line, across it
        rx, ry = x - a.x, y - a.y
        across = abs(rx * side.x + ry * side.y)
        return across > half + 0.05

    return off_road


def sign(name, lines, at=(0, 0, 0), face=0.0, board=(1.6, 1.0), height=2.2, bg="#c8312b", fg="#ffffff", post="#9a9a9a"):
    """A road sign on a pole with readable text (one or more lines). `face`: degrees the board turns from facing -Y."""
    root = geo.empty(f"{name}", at=at)
    root.rotation_euler = (0, 0, math.radians(face))
    geo.cyl(f"{name}_pole", 0.05, height, paint(post, 0.35, 0.8, 0), parent=root)
    geo.box(f"{name}_board", (board[0], 0.06, board[1]), paint(bg, 0.5, grain=0.03), at=(0, 0, height + board[1] / 2 - 0.1), bevel=0.02, parent=root)
    n = len(lines)
    for i, t in enumerate(lines):
        z = height + board[1] / 2 - 0.1 + (n - 1 - 2 * i) * board[1] / (2.4 * n) * 1.1
        geo.text(f"{name}_t{i}", t, size=board[1] / (n + 0.9), mat=flat(fg), at=(0, -0.035, z), parent=root)
    return root


def power_poles(name="poles", x=9.0, y0=-20, y1=400, spacing=45, height=9.0, seed=3):
    """Wooden power poles with a cross-arm, insulators and sagging wires, down one side of a road."""
    import random
    rnd = random.Random(seed)
    wood = pbr("bark", scale=2.5, tint="#a8968a")  # weathered creosoted wood
    arm = pbr("bark", scale=3.0, tint="#b8a898")
    dark = paint("#2a2a2a", rough=0.5, metal=0.6, grain=0)
    insul = paint("#7fb59a", rough=0.08, grain=0)  # green glass insulators
    tops = []
    y = y0
    i = 0
    while y <= y1:
        lean = (rnd.uniform(-1.5, 1.5), rnd.uniform(-1.5, 1.5), 0)
        geo.cyl(f"{name}_pole{i}", 0.13, height, wood, at=(x, y, 0), rot=lean, r2=0.1, seg=12)
        geo.box(f"{name}_arm{i}", (2.2, 0.12, 0.12), arm, at=(x, y, height - 0.5), bevel=0.01)
        for s_ in (-1, 1):  # diagonal braces under the cross-arm
            geo.tube(f"{name}_brace{i}{s_}", [Vector((x, y - 0.07, height - 1.1)), Vector((x + s_ * 0.6, y - 0.07, height - 0.56))], 0.02, dark, res=2)
        geo.cyl(f"{name}_cap{i}", 0.14, 0.06, dark, at=(x, y, height - 0.03), seg=12)
        for k, dx in enumerate((-0.9, -0.3, 0.9)):
            geo.cyl(f"{name}_pin{i}_{k}", 0.012, 0.08, dark, at=(x + dx, y, height - 0.44), seg=8)
            geo.cyl(f"{name}_ins{i}_{k}", 0.05, 0.13, insul, at=(x + dx, y, height - 0.4), r2=0.035, seg=12, bevel=0.01)
            tops.append((k, Vector((x + dx, y, height - 0.3))))
        y += spacing
        i += 1
    for k in range(3):
        pts = [p for kk, p in tops if kk == k]
        line = []
        for a, b in zip(pts, pts[1:]):
            line += [a, (a + b) / 2 - Vector((0, 0, 0.9))]
        line.append(pts[-1])
        geo.tube(f"{name}_wire{k}", line, r=0.012, mat=dark, res=8)



def street_lamps(name="lamps", x=4.6, y0=-20, y1=300, spacing=32, height=8.0, side=-1, color="#ffd9a0"):
    """Cobra-head street lamps on galvanised poles, leaning over the road from one side (side -1: the pole stands at
    +x and the head reaches towards -x). Each is a real light pointing down: at night and in the storm it pools warm
    light on the road (and lights the haze); in the day the head is an unlit lens."""
    steel = paint("#9aa0a6", rough=0.35, metal=0.9, grain=0.04)
    lens = world.lamp_glow(color, 30)
    y = y0
    i = 0
    while y <= y1:
        geo.cyl(f"{name}_pole{i}", 0.1, height, steel, at=(x, y, 0), r2=0.07, seg=16)
        arm_end = Vector((x + side * 2.2, y, height + 0.35))
        geo.tube(f"{name}_arm{i}", [Vector((x, y, height - 0.2)), Vector((x + side * 0.6, y, height + 0.35)), arm_end], 0.05, steel)
        head = geo.box(f"{name}_head{i}", (0.75, 0.32, 0.14), steel, at=(arm_end.x + side * 0.3, y, height + 0.32), bevel=0.05)
        geo.box(f"{name}_lens{i}", (0.6, 0.26, 0.03), lens, at=(arm_end.x + side * 0.3, y, height + 0.24), bevel=0.01)
        ld = bpy.data.lights.new(f"{name}_light{i}", "SPOT")
        ld.spot_size = math.radians(120)
        ld.spot_blend = 0.6
        ld.color = (1.0, 0.82, 0.6)
        ld.shadow_soft_size = 0.2
        ob = geo.obj(f"{name}_light{i}", ld, at=(arm_end.x + side * 0.3, y, height + 0.2))
        world.lamp(ob, 9000)
        y += spacing
        i += 1
