# The places a Blender Short can happen in (prompts/scenes-blender.md "set"). Each builder makes its whole location at
# `origin` and returns an interior.Set with named spots (x, y, z, facing°) and key things, so scenes place people and
# props by name. Locations are built far apart (assemble.py) so they never see each other.
import math
import bpy
import numpy as np
from mathutils import Vector
from . import fx, geo, interior, nature, props, street, world
from .mats import flat, paint, pbr
from .interior import Set


def country_road(name="road", origin=(0, 0, 0)):
    """A two-lane country road running along +Y through grass verges, golden fields and fences, with a big oak on the
    left verge, more oaks down the road, wooden power poles and wires on the right. Spots: oak (the trunk's base),
    oak_front (on the verge facing the road, just in front of the oak), verge_left / verge_right (standing on the
    grass beside the road, facing it), lane_right / lane_left (centre of each lane, a car's place; facing up/down the
    road), shoulder (the right shoulder), far (300 m up the road). Things: oak (wood, leaves), trunk (solid for crashes),
    ground (solid)."""
    o = Vector(origin)
    S = Set(name, o)
    off_road = street.road(f"{name}_road", start=(o.x, o.y - 80), end=(o.x, o.y + 400))
    nature.ground(f"{name}_ground", center=(o.x, o.y + 100), size=(800, 800))
    verge = lambda x, y: off_road(x, y) & (x > o.x - 17.5) & (x < o.x + 14.5)
    nature.grass(f"{name}_grass_oak", center=(o.x - 8, o.y + 24), size=(10, 14), count=90000, height=(0.16, 0.45), keep=verge, seed=5, tuft=16)
    nature.grass(f"{name}_grass_near", center=(o.x, o.y + 20), size=(36, 60), count=70000, height=(0.16, 0.42), keep=verge, seed=1, tuft=16)
    nature.grass(f"{name}_grass_far", center=(o.x, o.y + 120), size=(36, 140), count=25000, height=(0.25, 0.5), keep=verge, seed=3, width=0.04)
    nature.flowers(f"{name}_flowers", center=(o.x - 8, o.y + 20), size=(18, 40), count=1500, keep=verge)
    nature.fence(f"{name}_fence_l", start=(o.x - 17.5, o.y - 20), end=(o.x - 17.5, o.y + 300))
    nature.fence(f"{name}_fence_r", start=(o.x + 14.5, o.y - 20), end=(o.x + 14.5, o.y + 300), seed=9)
    nature.field(f"{name}_wheat_l", center=(o.x - 320, o.y + 300), size=(600, 700), kind="wheat")
    nature.field(f"{name}_wheat_r", center=(o.x + 315, o.y + 300), size=(600, 700), kind="wheat")
    tree = o + Vector((-6.0, 24.0, 0))
    oak = nature.oak(f"{name}_oak", at=tuple(tree), height=10, width=12, seed=4)
    nature.oak(f"{name}_oak2", at=(o.x - 14, o.y + 95, 0), height=9, width=10, seed=41)
    nature.oak(f"{name}_oak3", at=(o.x + 11, o.y + 150, 0), height=8, width=9, seed=11)
    street.power_poles(f"{name}_poles", x=o.x + 9.2, y0=o.y - 20, y1=o.y + 400)
    world.haze(center=(o.x, o.y + 60, 0))
    ground = geo.box(f"{name}_ground_solid", (200, 600, 1), None, at=(o.x, o.y + 100, -0.5))
    ground.hide_render = True
    fx.solid(ground, "BOX")
    trunk = geo.cyl(f"{name}_trunk_solid", 0.5, 4.0, None, at=tuple(tree))
    trunk.hide_render = True
    fx.solid(trunk, "CONVEX_HULL")
    S.spots = {
        "oak": (tree.x, tree.y, 0.0, 0.0),
        "oak_front": (tree.x + 1.6, tree.y - 1.2, 0.0, -60.0),
        "verge_left": (o.x - 5.4, o.y + 14, 0.0, 90.0),  # facing +x: the road
        "verge_right": (o.x + 5.6, o.y + 14, 0.0, -90.0),
        "lane_right": (o.x + 1.9, o.y + 10, 0.0, 180.0),
        "lane_left": (o.x - 1.9, o.y + 10, 0.0, 0.0),
        "shoulder": (o.x + 4.3, o.y + 18, 0.0, 90.0),
        "far": (o.x, o.y + 300, 0.0, 0.0),
    }
    S.things.update(oak=oak, trunk=trunk, ground=ground)
    S.solids = [trunk]
    return S


def cafe(name="cafe", origin=(0, 0, 0)):
    """The corner café (interior.cafe) with its street outside."""
    S = interior.cafe(name, origin)
    world.haze(center=(S.origin.x, S.origin.y - 20, 0))
    S.solids = [o for o in geo.collection("world").objects if o.name.startswith(f"{name}_counter")]
    return S


def house(name="house", origin=(0, 0, 0)):
    """A suburban street: a white farmhouse (porch on the left, a double garage on the right) behind a mowed front
    lawn, a concrete driveway from the street up to the garage, a paver walkway to the porch, the black curbside
    mailbox at the end of the driveway, sidewalk and kerb, the street (along x, y < 0), the neighbour's house across it.
    The house faces -y (the street). Spots: mailbox (on the street side of the mailbox, facing it), mailbox_box (the
    box itself), driveway (halfway up it, facing the street), garage (in front of the garage door), front_door (on
    the porch outside the door), walkway (halfway along it), lawn (on the front lawn), sidewalk (in front of the
    house, facing it), street (the middle of the street in front, facing the house), across (the neighbour's lawn,
    facing the street). Things: house, mailbox, garage (a point at the garage door), door (a point at the front door)."""
    o = Vector(origin)
    S = Set(name, o)
    sink = 0.5  # the model's floor is 0.64 m up: set it into the ground so the porch is a low step, like a real house
    hy = o.y + 18.0  # the house's centre
    floor = o.z + 0.64 - sink
    door = o + Vector((-4.45, 18.0 - 4.2, floor - o.z))
    gx, gy = o.x + 6.1, hy - 7.1  # the garage door
    porch_y = hy - 7.2
    # the street: asphalt along x, kerb, a grass strip with the mailbox, the sidewalk
    street.road(f"{name}_street", start=(o.x - 150, o.y - 4.0), end=(o.x + 150, o.y - 4.0), center=None, edge=False, shoulder=0.0)
    geo.box(f"{name}_kerb", (300, 0.18, 0.15), paint("#bdb9b0", 0.8, grain=0.1), at=(o.x, o.y - 0.2, o.z), base=True)
    geo.plane(f"{name}_sidewalk", (300, 1.5), pbr("concrete", scale=0.5, wet=True, name=f"{name}_walkway_wet"), at=(o.x, o.y + 1.95, o.z + 0.03))
    # the driveway (rising to the garage floor), the walkway and the porch step
    dw = 5.8
    geo.box(f"{name}_driveway", (dw, gy - (o.y - 0.3), 0.06), pbr("concrete", scale=0.35, wet=True, name=f"{name}_drive"), at=(gx, (gy + o.y - 0.3) / 2, o.z + 0.015), rot=(math.degrees(math.atan2(floor - o.z, gy - o.y)), 0, 0))
    geo.box(f"{name}_walk", (1.3, porch_y - (o.y + 2.7), 0.05), pbr("brick", scale=2.2, tint="#cfae9c"), at=(door.x, (porch_y + o.y + 2.7) / 2, o.z + 0.02))
    geo.box(f"{name}_step", (2.0, 0.4, floor - o.z), pbr("pavement", scale=1.2, tint="#c9c3b8"), at=(door.x, porch_y - 0.2, o.z), base=True)
    # the house, the mailbox
    home = props.model("american_house", at=(o.x, hy, o.z - sink), label=f"{name}_home")
    mx, my = gx - dw / 2 - 0.9, o.y + 0.6
    box = props.model("us_mailbox", at=(mx, my, o.z), heading=MAILBOX_HEADING, label=f"{name}_mailbox")
    # the lawn: real ground, short mowed tufts off the paving, shrubs along the house, an oak, a flower bed
    nature.ground(f"{name}_ground", center=(o.x, o.y + 40), size=(300, 90), tint="#7fb04a")
    paved = lambda x, y: ((np.abs(x - gx) < dw / 2 + 0.1) & (y < gy)) | ((np.abs(x - door.x) < 0.75) & (y < porch_y)) | ((y > o.y + 1.15) & (y < o.y + 2.75)) | (y < o.y + 0.05) | (y > porch_y - 0.3)
    nature.grass(f"{name}_lawn", center=(o.x, o.y + 6), size=(40, 12), count=280000, height=(0.05, 0.08), keep=lambda x, y: ~paved(x, y), seed=21, tuft=14)  # 700k: a 6.6 GB+ render
    nature.grass(f"{name}_strip", center=(o.x, o.y + 0.6), size=(40, 1.1), count=25000, height=(0.05, 0.08), keep=lambda x, y: ~paved(x, y) & ((np.abs(x - mx) > 0.15) | (np.abs(y - my) > 0.15)), seed=22, tuft=12)
    for i, sx in enumerate((-9.0, -7.6, -6.3, -2.6, -1.2, 0.2, 1.6)):  # foundation shrubs along the porch
        nature.bush(f"{name}_shrub{i}", at=(o.x + sx, porch_y - 0.75, o.z), size=0.75 + 0.15 * (i % 3), seed=60 + i)
    nature.flowers(f"{name}_bed", center=(o.x - 4.9, porch_y - 0.8), size=(9, 0.9), count=500, keep=lambda x, y: np.abs(x - door.x) > 0.8)
    oak = nature.oak(f"{name}_oak", at=(o.x - 11, o.y + 6.5, o.z), height=9, width=10, seed=33)
    nature.oak(f"{name}_oak2", at=(o.x + 17, o.y + 9, o.z), height=8, width=8, seed=34)
    # next door on the right: another family's house, a hedge on the property line
    props.model("suburban_house", at=(o.x + 27, hy + 1, o.z), heading=180, label=f"{name}_nextdoor")
    for i, (lx, ly) in enumerate(((25.0, hy - 2.5), (29.0, hy - 2.5), (-4.0, o.y - 21.0), (0.0, o.y - 21.0))):  # the neighbours are home too
        ld = bpy.data.lights.new(f"{name}_nbroom{i}", "AREA")
        ld.size, ld.color = 2.5, (1.0, 0.74, 0.48)
        world.lamp(geo.obj(f"{name}_nbroom{i}", ld, at=(o.x + lx, ly, o.z + 2.2)), 700)
    for i in range(9):
        nature.bush(f"{name}_hedge{i}", at=(o.x + 12.5, o.y + 3.5 + i * 1.1, o.z), size=0.9, seed=80 + i)
    # lights that come on with the evening: warm rooms behind the front windows, porch sconces, street lamps
    for i, (lx, ly) in enumerate(((-7.2, -2.6), (-2.0, -2.6), (1.5, -1.5), (-5.0, 1.5))):
        ld = bpy.data.lights.new(f"{name}_room{i}", "AREA")
        ld.size, ld.color = 2.5, (1.0, 0.72, 0.45)
        world.lamp(geo.obj(f"{name}_room{i}", ld, at=(o.x + lx, hy + ly, floor + 2.3)), 900)
    for i, sx in enumerate((-0.85, 0.85)):
        at = (door.x + sx, door.y - 0.12, floor + 1.95)
        geo.cyl(f"{name}_sconce{i}", 0.07, 0.26, world.lamp_glow("#ffcf8a", 25), at=at)
        ld = bpy.data.lights.new(f"{name}_porchlight{i}", "POINT")
        ld.color, ld.shadow_soft_size = (1.0, 0.75, 0.5), 0.1
        world.lamp(geo.obj(f"{name}_porchlight{i}", ld, at=(at[0], at[1] - 0.15, at[2] + 0.1)), 120)
    for i, lx in enumerate((-16.0, 9.0, 34.0)):
        street.street_lamps(f"{name}_lamp{i}", x=o.x + lx, y0=o.y + 0.7, y1=o.y + 0.7, height=7.0, side=1)
    # across the street: the neighbour's house, its lawn and driveway
    props.model("suburban_house", at=(o.x - 2, o.y - 24, o.z), label=f"{name}_neighbour")
    geo.box(f"{name}_kerb2", (300, 0.18, 0.15), paint("#bdb9b0", 0.8, grain=0.1), at=(o.x, o.y - 7.8, o.z), base=True)
    geo.plane(f"{name}_sidewalk2", (300, 1.5), pbr("concrete", scale=0.5), at=(o.x, o.y - 9.8, o.z + 0.03))
    nature.ground(f"{name}_ground2", center=(o.x, o.y - 40), size=(300, 60), tint="#7fb04a")
    nature.grass(f"{name}_lawn2", center=(o.x, o.y - 13.5), size=(40, 6), count=80000, height=(0.05, 0.08), keep=lambda x, y: (y < o.y - 10.6), seed=23, tuft=12)
    nature.oak(f"{name}_oak3", at=(o.x + 12, o.y - 13, o.z), height=9, width=9, seed=35)
    world.haze(center=(o.x, o.y + 10, 0))
    ground = geo.box(f"{name}_ground_solid", (300, 200, 1), None, at=(o.x, o.y, o.z - 0.5))
    ground.hide_render = True
    fx.solid(ground, "BOX")
    S.spots = {
        "mailbox": (mx, my - 0.75, o.z, 180.0),
        "mailbox_box": (mx, my, o.z + 1.0, 0.0),
        "driveway": (gx, (gy + o.y) / 2, o.z, 0.0),
        "garage": (gx, gy - 1.2, o.z, 0.0),
        "front_door": (door.x, door.y - 0.9, floor, 0.0),
        "walkway": (door.x, (porch_y + o.y + 2.7) / 2, o.z, 0.0),
        "lawn": (o.x - 6.5, o.y + 6.0, o.z, 0.0),
        "sidewalk": (o.x - 2.0, o.y + 1.95, o.z + 0.03, 180.0),
        "street": (o.x, o.y - 4.0, o.z, 180.0),
        "across": (o.x - 2, o.y - 13.0, o.z, 0.0),
    }
    S.things.update(house=home, mailbox=box, oak=oak, ground=ground, garage=(gx, gy, floor + 1.2), door=(door.x, door.y, floor + 1.2))
    S.solids = []
    return S


def _facing(p, target):
    """The facing (degrees, 0 = facing -y) that turns someone at p towards target."""
    return math.degrees(math.atan2(target[0] - p[0], -(target[1] - p[1])))


def ballpark(name="ballpark", origin=(0, 0, 0)):
    """A pro ballpark built to real measurements, home plate at the origin, the field towards +y: 90 ft between the
    bases, the mound 60.5 ft out, the infield dirt arc, mowed outfield stripes, chalk foul lines and batter's boxes,
    a padded outfield wall (330 ft down the lines, 400 to centre) with yellow foul poles, a warning track, a
    scoreboard, the backstop (brick and chain-link) 60 ft behind home, dugouts down both lines, grandstands behind
    home and along the lines, light towers. Spots: batter (a right-handed batter in the box, facing the plate),
    batter_left, catcher, umpire, pitcher (on the mound, facing home), first_base, second_base, third_base, on_deck,
    dugout (in the third-base dugout, facing the field), fan (at the backstop rail, facing the field), outfield
    (centre field). Things: plate (home plate), mound (a point on the rubber), wall."""
    o = Vector(origin)
    S = Set(name, o)
    P = lambda x, y, z=0.0: (o.x + x, o.y + y, o.z + z)
    B = 27.43                       # 90 ft
    h = B / math.sqrt(2)
    bases = {"first": (h, h), "second": (0.0, 2 * h), "third": (-h, h)}
    mound = (0.0, 18.44)
    dirt = pbr("dirt", scale=0.45, tint="#d29a68")
    chalk = paint("#f4f2ea", 0.9, grain=0.05)
    # the grass: mowed stripes across the whole field, the ground beyond
    nature.ground(f"{name}_ground", center=(o.x, o.y + 50), size=(500, 500), tint="#7fb04a")
    for i in range(-14, 15):
        geo.plane(f"{name}_stripe{i}", (8.0, 300), pbr("lawn", scale=0.35, tint="#86c050" if i % 2 else "#6da63e", name=f"{name}_mow{i % 2}"), at=P(i * 8.0 * math.sqrt(2), 60, 0.002), rot=(0, 0, 45))
    # the infield: dirt arc (fair territory, a metre past the lines), the grass square, home circle, base cutouts, mound
    arc = [(mound[0] + 29 * math.cos(a), mound[1] + 29 * math.sin(a)) for a in (math.radians(d) for d in range(-60, 241, 3))]
    arc = [p for p in arc if p[1] >= abs(p[0]) - 1.4]
    geo.shape(f"{name}_infield", [(0.0, -1.4)] + sorted(arc, key=lambda p: -math.atan2(p[1] - mound[1], p[0] - mound[0])), dirt, at=P(0, 0, 0.006))
    sq = B - 1.9
    geo.box(f"{name}_infieldgrass", (sq, sq, 0.004), pbr("lawn", scale=0.35, tint="#86c050", name=f"{name}_mow1"), at=P(0, h, 0.009), rot=(0, 0, 45))
    geo.cyl(f"{name}_homecircle", 3.96, 0.004, dirt, at=P(0, 0, 0.012), seg=64)
    for k, (bx, by) in bases.items():
        geo.cyl(f"{name}_cut_{k}", 2.7, 0.004, dirt, at=P(bx, by, 0.012), seg=48)
        geo.box(f"{name}_base_{k}", (0.38, 0.38, 0.08), paint("#fbfbf8", 0.6, grain=0.02), at=P(bx, by, 0.016), rot=(0, 0, 45), base=True, bevel=0.01)
    geo.cyl(f"{name}_mound", 2.74, 0.25, dirt, at=P(*mound, 0.01), r2=0.9, seg=48)
    geo.box(f"{name}_rubber", (0.61, 0.15, 0.04), chalk, at=P(mound[0], mound[1] + 0.3, 0.26), base=True)
    # home plate, batter's boxes, foul lines (chalk)
    plate = geo.shape(f"{name}_plate", [(-0.216, 0.0), (0.216, 0.0), (0.216, -0.216), (0.0, -0.432), (-0.216, -0.216)], paint("#fbfbf8", 0.6, grain=0.02), at=P(0, 0.216, 0.017), depth=0.012)
    for sx in (-1, 1):
        cx = sx * (0.216 + 0.15 + 0.61)
        for (w, d, dx, dy) in ((1.22, 0.07, 0, 0.915), (1.22, 0.07, 0, -0.915), (0.07, 1.83, -0.61, 0), (0.07, 1.83, 0.61, 0)):
            geo.box(f"{name}_box{sx}{dx}{dy}", (w, d, 0.003), chalk, at=P(cx + dx, 0.1 + dy, 0.017))
        geo.box(f"{name}_foul{sx}", (0.09, 100.6, 0.003), chalk, at=P(sx * 50.3 / math.sqrt(2), 50.3 / math.sqrt(2), 0.017), rot=(0, 0, -sx * 45))
    # the outfield wall: padded, 330 ft down the lines to 400 at centre, a yellow line on top; the warning track
    wall_r = lambda a: 100.6 + 21.3 * math.cos(2 * (a - math.pi / 2))
    pad = paint("#1d4a31", 0.75, grain=0.05)
    n = 44
    for i in range(n):
        a0, a1 = math.radians(45 + 90 * i / n), math.radians(45 + 90 * (i + 1) / n)
        p0 = Vector((wall_r(a0) * math.cos(a0), wall_r(a0) * math.sin(a0), 0))
        p1 = Vector((wall_r(a1) * math.cos(a1), wall_r(a1) * math.sin(a1), 0))
        mid, seg = (p0 + p1) / 2, p1 - p0
        ang = math.degrees(math.atan2(seg.y, seg.x))
        geo.box(f"{name}_wall{i}", (seg.length + 0.05, 0.4, 2.6), pad, at=P(mid.x, mid.y), rot=(0, 0, ang), base=True)
        geo.box(f"{name}_walltop{i}", (seg.length + 0.05, 0.42, 0.08), paint("#f2c230", 0.5, grain=0), at=P(mid.x, mid.y, 2.6), rot=(0, 0, ang), base=True)
        inward = Vector((-seg.y, seg.x, 0)).normalized() * 2.3
        geo.box(f"{name}_track{i}", (seg.length + 0.3, 4.6, 0.004), dirt, at=P(mid.x - inward.x, mid.y - inward.y, 0.008), rot=(0, 0, ang))
    for sx in (-1, 1):
        a = math.radians(45 if sx > 0 else 135)
        geo.cyl(f"{name}_foulpole{sx}", 0.2, 22, paint("#f2c230", 0.4, grain=0), at=P(wall_r(a) * math.cos(a), wall_r(a) * math.sin(a) + 0.4))
    # the scoreboard beyond centre field
    sb = P(0, 138)
    geo.box(f"{name}_sbleg", (1.2, 1.2, 12), paint("#3a3d42", 0.5, 0.6, 0.02), at=sb, base=True)
    geo.box(f"{name}_scoreboard", (26, 1.2, 11), paint("#16181c", 0.6, grain=0.02), at=(sb[0], sb[1], sb[2] + 12), base=True)
    for j, (txt, sz, z) in enumerate((("HOME   3", 2.0, 19.0), ("AWAY   2", 2.0, 15.6), ("INNING 7", 1.4, 13.2))):
        geo.text(f"{name}_sbtext{j}", txt, size=sz, mat=flat("#ffd25a", 1.6), at=(sb[0], sb[1] - 0.65, sb[2] + z), depth=0.02)
    # the backstop: a brick wall with chain-link above, 60 ft behind home; padded walls down the lines with dugouts
    by = -18.3
    brick = pbr("brick", scale=0.9, tint="#b97a62")
    side = by + 7.0 * 2  # where the low walls along the lines begin
    geo.box(f"{name}_backwall", (16.0, 0.4, 1.1), brick, at=P(0, by), base=True)
    for i in range(4):
        props.model("modular_chainlink_fence", at=P(-5.85 + i * 3.9, by, 1.1), only=["doub"], scale=2.0, label=f"{name}_backstop{i}")
    S.solids = []
    for sx in (-1, 1):
        # the wall runs parallel to the foul line, 18 m out, from behind home to the outfield wall
        start, end = Vector((sx * 8.0, by + 0.2, 0)), Vector((sx * 70.0, by + 0.2 + 62.0, 0))
        seg = end - start
        ang = math.degrees(math.atan2(seg.y, seg.x))
        u = seg.normalized()
        for j, (a, b) in enumerate(((0.0, 22.0 - 6.2), (22.0 + 6.2, seg.length))):  # an opening where the dugout is
            mid = start + u * (a + b) / 2
            geo.box(f"{name}_sidewall{sx}{j}", (b - a, 0.4, 1.2), pad, at=P(mid.x, mid.y), rot=(0, 0, ang), base=True)
            geo.box(f"{name}_sidecap{sx}{j}", (b - a, 0.42, 0.06), paint("#f2c230", 0.5, grain=0), at=P(mid.x, mid.y, 1.2), rot=(0, 0, ang), base=True)
        # the dugout: sunk into the wall near the base, roof, bench, a rail at the front
        dc = start + seg.normalized() * 22.0
        out = Vector((sx * 1.0, -1.0, 0)).normalized()  # away from the field
        dg = dc + out * 1.4
        rot = (0, 0, ang)
        geo.box(f"{name}_dugfloor{sx}", (12, 2.6, 0.1), paint("#55575a", 0.9, grain=0.1), at=P(dg.x, dg.y, 0.0), rot=rot, base=True)
        geo.box(f"{name}_dugback{sx}", (12, 0.3, 2.6), pbr("concrete", scale=0.6), at=P((dg + out * 1.3).x, (dg + out * 1.3).y, 0.0), rot=rot, base=True)
        geo.box(f"{name}_dugroof{sx}", (12.4, 3.0, 0.25), paint("#1d4a31", 0.6, grain=0.03), at=P(dg.x, dg.y, 2.6), rot=rot, base=True)
        for e in (-1, 1):
            ep = dg + seg.normalized() * 6.0 * e
            geo.box(f"{name}_dugend{sx}{e}", (0.3, 2.6, 2.6), pbr("concrete", scale=0.6), at=P(ep.x, ep.y, 0.0), rot=rot, base=True)
        bench = dg + out * 0.8
        geo.box(f"{name}_dugbench{sx}", (10, 0.45, 0.06), pbr("wood_floor", scale=1.2, tint="#9a6a44"), at=P(bench.x, bench.y, 0.45), rot=rot, base=True)
        geo.box(f"{name}_dugrail{sx}", (12, 0.06, 0.06), paint("#c9ccd1", 0.3, 0.9, 0), at=P((dg - out * 1.2).x, (dg - out * 1.2).y, 1.0), rot=rot)
        if sx < 0:
            S.spots["dugout"] = (bench.x + o.x, bench.y + o.y, o.z + 0.1, _facing(bench, (0, 30)))
        # grandstands behind the wall, seats facing the field
        for k in range(3):
            g = start + seg.normalized() * (10.0 + k * 16.0) + out * 6.5
            props.model("grandstand", at=P(g.x, g.y), heading=135 if sx < 0 else 225, label=f"{name}_stand{sx}{k}")
    for k, gx in enumerate((-16.0, 0.0, 16.0)):
        props.model("grandstand", at=P(gx, by - 4.6), heading=180, label=f"{name}_standhome{k}")
    # light towers outside the stands, their lamps aimed at the infield
    for k, (lx, ly) in enumerate(((-58, -30), (58, -30), (-95, 55), (95, 55))):
        aim = math.atan2(30 - ly, 0 - lx)
        props.model("stadium_light", at=P(lx, ly), heading=math.degrees(aim) + LIGHT_HEADING, only=["cylinder", "sphere"], label=f"{name}_tower{k}")
        # the lamp bank glows and floods the field once the lamps are on (sunset, blue hour, night)
        fwd = Vector((math.cos(aim), math.sin(aim), 0))
        head = Vector(P(lx, ly, 23.3)) + fwd * 1.6
        geo.box(f"{name}_bank{k}", (3.4, 0.2, 3.8), world.lamp_glow("#fff3dc", 40), at=tuple(head), rot=(0, 0, math.degrees(aim) + 90))
        ld = bpy.data.lights.new(f"{name}_flood{k}", "SPOT")
        ld.spot_size, ld.spot_blend, ld.color, ld.shadow_soft_size = math.radians(70), 0.4, (1.0, 0.96, 0.9), 1.5
        fl = geo.obj(f"{name}_flood{k}", ld, at=tuple(head + fwd * 0.3))
        fl.rotation_euler = (Vector(P(0, 30)) - fl.location).to_track_quat("-Z", "Y").to_euler()
        world.lamp(fl, 3.0e5)
    world.haze(center=(o.x, o.y + 50, 0))
    ground = geo.box(f"{name}_ground_solid", (500, 500, 1), None, at=P(0, 50, -0.5))
    ground.hide_render = True
    fx.solid(ground, "BOX")
    home = (0.0, 0.0)
    S.spots.update({
        "batter": (o.x - 0.95, o.y + 0.15, o.z, 90.0),  # facing +x: the plate
        "batter_left": (o.x + 0.95, o.y + 0.15, o.z, -90.0),
        "catcher": (o.x, o.y - 1.3, o.z, 180.0),
        "umpire": (o.x, o.y - 2.2, o.z, 180.0),
        "pitcher": (o.x + mound[0], o.y + mound[1], o.z + 0.25, 0.0),
        "first_base": (o.x + h + 0.8, o.y + h - 0.8, o.z, _facing((h, h), home)),
        "second_base": (o.x + 0.9, o.y + 2 * h + 0.6, o.z, 0.0),
        "third_base": (o.x - h - 0.8, o.y + h - 0.8, o.z, _facing((-h, h), home)),
        "on_deck": (o.x - 9.0, o.y - 6.0, o.z, _facing((-9, -6), home)),
        "fan": (o.x + 2.0, o.y + by + 0.7, o.z, 180.0),
        "outfield": (o.x, o.y + 95.0, o.z, 0.0),
    })
    S.things.update(plate=plate, mound=P(mound[0], mound[1] + 0.3, 0.3), ground=ground)
    return S


LIGHT_HEADING = 0.0  # extra turn so the tower's lamps face the field; tuned on the look test
MAILBOX_HEADING = 0.0  # how the mailbox model turns so its door faces the street; tuned on the look test


def office(name="office", origin=(0, 0, 0)):
    """An executive's office (interior.office), green lawn and trees outside its windows."""
    S = interior.office(name, origin)
    world.haze(center=(S.origin.x + 30, S.origin.y, 0))
    S.solids = [o for o in geo.collection("world").objects if o.name.startswith(f"{name}_desk")]
    return S


BUILDERS = {"country_road": country_road, "cafe": cafe, "office": office, "house": house, "ballpark": ballpark}
