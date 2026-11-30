# The cast: expressive cel-shaded stick figures. A big shaded sphere head with a drawn face (16 moods, separate brows,
# 4 talk mouths), a small dressed torso (from the script's cast data), black rubber-hose limbs, hats, and a pose
# library. Poses ease in with a small overshoot (a little hop only on a jump of joy), the head pops a little on every
# new face, and alive() keeps everyone breathing, swaying slowly and blinking: never a frozen frame, never a jitter.
#
# Figure space: origin between the feet on the ground, front = -Y, up = +Z, the character's right = -X.
import math
import random
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector
from . import geo
from .mats import flat, glow, outline, toon

R = 0.26            # head radius
HEAD_Z = 1.31       # head centre: the head sits on the body, no neck
HIP_Z = 0.62        # the body pivots here (lean, crouch)
BODY_R, BODY_H = 0.125, 0.5   # the pill-shaped body, from z 0.58 to 1.08
BODY_Z = 0.83
SHOULDER = (0.1, 0.0, 0.98)
HIP = (0.055, 0.0, 0.62)
LIMB_R = 0.015
FS, FV = 0.58, -0.13  # face features: drawn small (like the reference) and sitting around the middle of the egg
POINTS = 7          # points along each limb
INK = "#141414"
SKIN = "#f7f3ec"    # the head
LAYER = 0.0016      # sticker layers sit this far apart along the head's normal
# The head's front outline is the user's drawing (blender/reference/head-outline.png, traced by
# blender/head_outline.py into head_profile.json): a radius per angle around the face. Front to back it is
# HEAD_DEPTH as deep, rounded like an ellipsoid, so the outline holds from any angle.
import json as _json
import os as _os
_P = _json.load(open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "head_profile.json")))
HEAD_DEPTH = 0.95


def _outline(phi):
    """The drawn outline's radius (in head radii) at angle phi around the face (0 = viewer's right, pi/2 = top)."""
    n = _P["n"]
    x = (phi - _P["angles_from"]) / (2 * math.pi) * n - 0.5
    i = math.floor(x)
    f = x - i
    r = _P["radius"]
    return r[i % n] * (1 - f) + r[(i + 1) % n] * f


def head_r(n):
    """Distance from the head's centre to its surface along the unit direction n (head space)."""
    rho = _outline(math.atan2(n.z, n.x)) * R
    p2 = n.x * n.x + n.z * n.z
    return 1 / math.sqrt(p2 / (rho * rho) + n.y * n.y / (HEAD_DEPTH * R) ** 2)


HEAD_C = _outline(math.pi / 2) * R  # the top of the head, where hats sit


def _head_mesh(name, mat, parent):
    def fill(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=72, v_segments=40, radius=1.0)
        for v in bm.verts:
            n = v.co.normalized()
            v.co = n * head_r(n)
    ob = geo.obj(name, geo._bm(name, fill), mat, parent=parent, coll="cast")
    ob.data.shade_smooth()
    return ob


# --- 2D face drawing (u right, v up, in head radii) ----------------------------------------------------------------

def ellipse(cx, cy, rx, ry, n=36, rot=0.0):
    c, s = math.cos(rot), math.sin(rot)
    return [(cx + rx * math.cos(t) * c - ry * math.sin(t) * s, cy + rx * math.cos(t) * s + ry * math.sin(t) * c) for t in (2 * math.pi * i / n for i in range(n))]


def clip(poly, a, b, c):
    """Keeps the part of a convex polygon where a*u + b*v + c <= 0 (Sutherland-Hodgman, one edge)."""
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        fp, fq = a * p[0] + b * p[1] + c, a * q[0] + b * q[1] + c
        if fp <= 0:
            out.append(p)
        if (fp <= 0) != (fq <= 0):
            t = fp / (fp - fq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def stroke(pts, w, cap=8):
    """A thick line through pts with round ends, as one outline polygon."""
    w /= 2
    if len(pts) < 2:
        return ellipse(pts[0][0], pts[0][1], w, w)
    def nrm(p, q):
        dx, dy = q[0] - p[0], q[1] - p[1]
        l = math.hypot(dx, dy) or 1
        return (-dy / l, dx / l)
    left, right = [], []
    for i, p in enumerate(pts):
        if i == 0:
            n = nrm(p, pts[1])
        elif i == len(pts) - 1:
            n = nrm(pts[-2], p)
        else:
            a, b = nrm(pts[i - 1], p), nrm(p, pts[i + 1])
            n = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            l = math.hypot(*n) or 1
            n = (n[0] / l, n[1] / l)
        left.append((p[0] + n[0] * w, p[1] + n[1] * w))
        right.append((p[0] - n[0] * w, p[1] - n[1] * w))
    def arc(c, n, sign):
        a0 = math.atan2(n[1], n[0])
        return [(c[0] + w * math.cos(a0 + sign * math.pi * k / cap), c[1] + w * math.sin(a0 + sign * math.pi * k / cap)) for k in range(1, cap)]
    n0, n1 = nrm(pts[0], pts[1]), nrm(pts[-2], pts[-1])
    end = arc(pts[-1], n1, -1)
    start = arc(pts[0], (-n0[0], -n0[1]), -1)
    return left + end + right[::-1] + start


def curve(p0, p1, bulge, n=10):
    """A gentle arc from p0 to p1 bulging `bulge` (head radii) to the left of the direction of travel."""
    mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    l = math.hypot(dx, dy) or 1
    cx, cy = mx - dy / l * bulge * 2, my + dx / l * bulge * 2
    return [((1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * cx + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * cy + t * t * p1[1]) for t in (i / (n - 1) for i in range(n))]


def heart(cx, cy, s):
    pts = []
    for i in range(40):
        t = 2 * math.pi * i / 40
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * s / 17, cy + y * s / 17))
    return pts


def spiral(cx, cy, r, turns=2.6, n=60):
    return [(cx + r * (i / n) * math.cos(-turns * 2 * math.pi * i / n), cy + r * (i / n) * math.sin(-turns * 2 * math.pi * i / n)) for i in range(1, n + 1)]


# --- moods ---------------------------------------------------------------------------------------------------------
# Eye: rx, ry, pupil radius, pupil offset (du, dv; du > 0 looks to the character's left = viewer's right),
# top lid (how far down it closes, 0..1, and its tilt: > 0 drops the inner corner = angry, < 0 drops the outer = sad),
# bottom lid (how far up). kind: open, happy (^), closed (–), laugh (> <), spiral, dollar, heart, red (glowing).
# Brow: height above the eye, tilt (> 0 inner end down = angry), arch, thickness. Mouth: kind, width, open.
MOODS = {
    "neutral":    dict(eye=dict(top=(0.42, 0.0)), brow=dict(h=0.13, tilt=0, arch=0.02), mouth=dict(kind="line", w=0.18)),
    "happy":      dict(eye=dict(kind="happy"), brow=dict(h=0.2, tilt=-8, arch=0.05), mouth=dict(kind="open_smile", w=0.36, open=0.2), blush=True),
    "laugh":      dict(eye=dict(kind="laugh"), brow=dict(h=0.22, tilt=-12, arch=0.05), mouth=dict(kind="open_smile", w=0.42, open=0.3)),
    "smug":       dict(eye=dict(top=(0.5, -6), bottom=0.12, pupil=(0.07, -0.03)), brow=dict(h=0.12, tilt=6, arch=0.0, raise_left=0.08), mouth=dict(kind="smirk", w=0.26)),
    "determined": dict(eye=dict(top=(0.32, 14), pupil=(0, -0.01)), brow=dict(h=0.07, tilt=18, arch=-0.01, thick=0.075), mouth=dict(kind="frown", w=0.2, bend=0.02)),
    "suspicious": dict(eye=dict(top=(0.5, 0), bottom=0.28, pupil=(0.09, 0)), brow=dict(h=0.08, tilt=10, raise_left=0.1), mouth=dict(kind="line", w=0.16, tilt=-8)),
    "shock":      dict(eye=dict(rx=0.2, ry=0.24, pr=0.055), brow=dict(h=0.28, tilt=-6, arch=0.06), mouth=dict(kind="o", w=0.13, open=0.17)),
    "scared":     dict(eye=dict(rx=0.19, ry=0.23, pr=0.045, pupil=(0, -0.03)), brow=dict(h=0.24, tilt=-22, arch=0.02), mouth=dict(kind="wavy", w=0.3, open=0.1, teeth=True), sweat=True),
    "nervous":    dict(eye=dict(top=(0.25, -10), pupil=(0.08, -0.02)), brow=dict(h=0.18, tilt=-18), mouth=dict(kind="wavy", w=0.26), sweat=True),
    "angry":      dict(eye=dict(top=(0.36, 22), pupil=(0, -0.02)), brow=dict(h=0.06, tilt=28, thick=0.08), mouth=dict(kind="frown", w=0.26, bend=0.05, teeth=True)),
    "furious":    dict(eye=dict(kind="red", top=(0.3, 26)), brow=dict(h=0.05, tilt=32, thick=0.09), mouth=dict(kind="shout", w=0.34, open=0.24), vein=True),
    "sad":        dict(eye=dict(top=(0.3, -22), pupil=(0, -0.04)), brow=dict(h=0.17, tilt=-24, arch=0.02), mouth=dict(kind="frown", w=0.22, bend=0.06)),
    "crying":     dict(eye=dict(kind="closed", tilt=-18), brow=dict(h=0.18, tilt=-26), mouth=dict(kind="wail", w=0.3, open=0.2), tears=True),
    "dollar":     dict(eye=dict(kind="dollar", rx=0.2, ry=0.23), brow=dict(h=0.25, tilt=-8, arch=0.05), mouth=dict(kind="open_smile", w=0.4, open=0.24)),
    "dizzy":      dict(eye=dict(kind="spiral", rx=0.19, ry=0.21), brow=dict(h=0.22, tilt=-12), mouth=dict(kind="wavy", w=0.26)),
    "love":       dict(eye=dict(kind="heart"), brow=dict(h=0.22, tilt=-8, arch=0.04), mouth=dict(kind="smile", w=0.26, bend=0.05), blush=True),
}
TALK = {  # lip-sync mouths
    "closed": dict(kind="line", w=0.16),
    "small": dict(kind="talk", w=0.16, open=0.08),
    "wide": dict(kind="talk", w=0.26, open=0.17),
    "round": dict(kind="o", w=0.11, open=0.14),
}
EYE_U, EYE_V = 0.34, 0.1
# moods with round open eyes can blink (a lid closes over them for 3 frames); drawn eyes (happy, hearts, $) don't
BLINKABLE = {m for m, s in MOODS.items() if s["eye"].get("kind", "open") in ("open", "red")}
# only a real jump of joy leaves the ground: a hop on every point or shrug read as nervous bouncing
HOP = {"celebrate": 0.05, "arms_up": 0.03}
MOUTH_V = -0.4


def _eye_shapes(side, e):
    """One eye's shapes (layer, colour, polygon). side: -1 = viewer's left (the character's right), +1 = viewer's right."""
    cx, cy = side * EYE_U, EYE_V
    rx, ry, pr = e.get("rx", 0.16), e.get("ry", 0.15), e.get("pr", 0.065)
    kind = e.get("kind", "open")
    out = []
    if kind == "happy":
        return [(2, INK, stroke(curve((cx - rx * 0.9, cy - 0.02), (cx + rx * 0.9, cy - 0.02), -0.09), 0.055))]
    if kind == "closed":
        t = math.radians(e.get("tilt", 0)) * side
        return [(2, INK, stroke(curve((cx - rx, cy - math.tan(t) * rx), (cx + rx, cy + math.tan(t) * rx), 0.03), 0.05))]
    if kind == "laugh":
        return [(2, INK, stroke([(cx - side * rx * 0.8, cy + 0.08), (cx + side * rx * 0.6, cy), (cx - side * rx * 0.8, cy - 0.08)], 0.05))]
    if kind == "heart":
        return [(2, "#e23a5e", heart(cx, cy, 0.19)), (1, INK, heart(cx, cy - 0.006, 0.215))]
    sclera = "#ff4a2a" if kind == "red" else "#ffffff"
    ring = ellipse(cx, cy, rx + 0.025, ry + 0.025)
    white = ellipse(cx, cy, rx, ry)
    du, dv = e.get("pupil", (0, 0))
    pup = ellipse(cx + du * side if du else cx, cy + dv, pr, pr * 1.15)
    hl = ellipse(cx + du * side + pr * 0.35, cy + dv + pr * 0.45, pr * 0.32, pr * 0.32)
    lines = []
    top = e.get("top")
    if top:
        frac, tilt = top
        y0 = cy + ry - frac * 2 * ry
        k = math.tan(math.radians(tilt)) * -side  # inner corner (towards the nose) drops when tilt > 0
        # v = y0 + k * (u - cx): keep below
        cut = (lambda poly, off=0.0: clip(poly, -k, 1, -(y0 + off) + k * cx))
        ring, white, pup, hl = cut(ring, 0.025), cut(white), cut(pup), cut(hl)
        lines.append(stroke([(cx - rx - 0.03, y0 + k * (-rx - 0.03)), (cx + rx + 0.03, y0 + k * (rx + 0.03))], 0.045))
    bot = e.get("bottom")
    if bot:
        y1 = cy - ry + bot * 2 * ry
        cut = (lambda poly, off=0.0: clip(poly, 0, -1, y1 - off))
        ring, white, pup, hl = cut(ring, 0.025), cut(white), cut(pup), cut(hl)
        lines.append(stroke([(cx - rx - 0.01, y1), (cx + rx + 0.01, y1)], 0.035))
    out += [(0, INK, ring), (1, sclera, white)]
    if kind == "spiral":
        out.append((2, INK, stroke(spiral(cx, cy, rx * 0.85), 0.03)))
    elif kind == "dollar":
        out.append((1, "#2fbf4a", white))
        s = ry * 0.7
        out.append((2, INK, stroke(curve((cx + s * 0.45, cy + s * 0.55), (cx - s * 0.45, cy + s * 0.05), 0.12) + curve((cx - s * 0.45, cy + s * 0.05), (cx + s * 0.45, cy - s * 0.15), -0.0)[1:] + curve((cx + s * 0.45, cy - s * 0.15), (cx - s * 0.45, cy - s * 0.6), -0.12)[1:], 0.04)))
        out.append((2, INK, stroke([(cx, cy + s * 0.85), (cx, cy - s * 0.9)], 0.03)))
    elif kind == "red":
        out.append((2, "#ffd23a", pup))
    else:
        if pup:
            out.append((2, INK, pup))
        if hl:
            out.append((3, "#ffffff", hl))
    out += [(4, INK, ln) for ln in lines]
    return out


def _lid_shapes(rx, ry):
    """Closed eyes for a blink: a skin lid over each open eye (above its layers) with a soft closed line."""
    out = []
    for side in (-1, 1):
        cx, cy = side * EYE_U, EYE_V
        out.append((5, SKIN, ellipse(cx, cy, rx + 0.03, ry + 0.03)))
        out.append((6, INK, stroke(curve((cx - rx, cy - ry * 0.2), (cx + rx, cy - ry * 0.2), 0.03), 0.05)))
    return out


def _brow_shapes(side, b, eye):
    cx = side * EYE_U
    ry = eye.get("ry", 0.15)
    h = EYE_V + ry + b.get("h", 0.12) + (b.get("raise_left", 0) if side > 0 else 0)
    half = 0.15
    t = math.radians(b.get("tilt", 0))
    inner, outer = cx - side * half, cx + side * half
    pi = (inner, h - math.sin(t) * half)
    po = (outer, h + math.sin(t) * half)
    arch = b.get("arch", 0.02) * side
    return [(2, INK, stroke(curve(pi, po, arch if side > 0 else -arch, 8) if True else [pi, po], b.get("thick", 0.06)))]


def _mouth_shapes(m):
    k = m["kind"]
    w = m.get("w", 0.2) / 2
    o = m.get("open", 0.12)
    y = MOUTH_V
    tilt = math.tan(math.radians(m.get("tilt", 0)))
    if k == "line":
        return [(2, INK, stroke([(-w, y - tilt * w), (w, y + tilt * w)], 0.045))]
    if k == "smile":
        return [(2, INK, stroke(curve((-w, y + 0.02), (w, y + 0.02), -m.get("bend", 0.05)), 0.045))]
    if k == "frown":
        out = [(2, INK, stroke(curve((-w, y - 0.03), (w, y - 0.03), m.get("bend", 0.04)), 0.045))]
        if m.get("teeth"):
            out = [(1, "#ffffff", ellipse(0, y - 0.015, w * 0.75, 0.035)), (2, INK, stroke([(-w * 0.8, y - 0.035), (0, y - 0.005), (w * 0.8, y - 0.035)], 0.04))]
        return out
    if k == "smirk":
        return [(2, INK, stroke(curve((-w, y - 0.01), (w, y + 0.06), -0.035), 0.045))]
    if k == "wavy":
        pts = [(-w + 2 * w * i / 8, y + 0.025 * math.sin(i * math.pi / 2)) for i in range(9)]
        if m.get("teeth"):
            return [(1, "#ffffff", ellipse(0, y, w, 0.06)), (2, INK, stroke(pts, 0.035)), (0, INK, ellipse(0, y, w + 0.03, 0.08))]
        return [(2, INK, stroke(pts, 0.04))]
    # open mouths: a dark mouth, a tongue, an outline
    if k in ("open_smile", "talk", "shout", "wail", "o"):
        if k == "open_smile":
            top = [(-w + 2 * w * i / 12, y + 0.04 + 0.012 * math.sin(math.pi * i / 12)) for i in range(13)]
            bottom = [(w - 2 * w * i / 12, y + 0.04 - o * math.sin(math.pi * i / 12)) for i in range(1, 12)]
            poly = top + bottom
        elif k == "o":
            poly = ellipse(0, y, w, o / 2 + 0.02)
        elif k == "shout":
            poly = [(-w, y + 0.05), (w, y + 0.05), (w * 0.75, y - o), (-w * 0.75, y - o)]
            poly = [p for i in range(4) for p in [poly[i]]]
        elif k == "wail":
            poly = ellipse(0, y - 0.02, w, o / 2 + 0.02)
            poly = clip(poly, 0, 1, -(y + 0.01))  # flat top like a sob
        else:
            poly = ellipse(0, y, w, o / 2 + 0.015)
        cx = sum(p[0] for p in poly) / len(poly)
        cy = min(p[1] for p in poly)
        tongue = clip(ellipse(cx, cy + 0.02, w * 0.55, max(o * 0.35, 0.03)), 0, 1, -(cy + 0.06))
        out = [(0, INK, _grow(poly, 0.028)), (1, "#5a1418", poly)]
        if tongue:
            out.append((2, "#e0566a", [p for p in tongue if _inside(p, poly)] or tongue))
        if k in ("shout", "open_smile") and o > 0.15:
            out.append((3, "#ffffff", clip(_grow(poly, -0.005), 0, -1, (max(p[1] for p in poly) - 0.045))))
        return out
    return []


def _inside(p, poly):
    x, y = p
    n, c = len(poly), False
    for i in range(n):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / ((y2 - y1) or 1e-9) + x1:
            c = not c
    return c


def _grow(poly, d):
    cx = sum(p[0] for p in poly) / len(poly)
    cy = sum(p[1] for p in poly) / len(poly)
    out = []
    for x, y in poly:
        l = math.hypot(x - cx, y - cy) or 1
        out.append((x + (x - cx) / l * d, y + (y - cy) / l * d))
    return out


def _extras(name, mood):
    """Mood stickers on the face itself: blush, the anger vein."""
    out = []
    if mood.get("blush"):
        for s in (-1, 1):
            out.append((1, "#f39aa8", ellipse(s * 0.5, -0.17, 0.09, 0.05)))
    if mood.get("vein"):
        # The cartoon "popping vein": four short arcs, each bulging straight out from the centre and mirror-symmetric
        # about its own radial line, so the mark has no rotational twist.
        cx, cy = 0.52, 0.6
        for a in (45, 135, 225, 315):
            t = math.radians(a)
            p0 = (cx + 0.035 * math.cos(t - 0.55), cy + 0.035 * math.sin(t - 0.55))
            p1 = (cx + 0.035 * math.cos(t + 0.55), cy + 0.035 * math.sin(t + 0.55))
            out.append((2, "#d7263d", stroke(curve(p0, p1, -0.03, 7), 0.028)))
    return out


def _sticker(name, shapes, parent, mats_cache):
    """Projects 2D face shapes onto the head sphere (curved, layered) as one mesh."""
    bm = bmesh.new()
    lay = bm.faces.layers.int.new("layer")
    mats = []
    for layer, color, poly in shapes:
        if len(poly) < 3:
            continue
        # dedupe consecutive points
        pts = [poly[0]] + [p for i, p in enumerate(poly[1:], 1) if math.dist(p, poly[i - 1]) > 1e-5]
        if len(pts) < 3:
            continue
        vs = [bm.verts.new((u, v, 0)) for u, v in pts]
        try:
            f = bm.faces.new(vs)
        except ValueError:
            continue
        if color not in mats:
            mats.append(color)
        f.material_index = mats.index(color)
        f[lay] = layer
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY", ngon_method="EAR_CLIP")
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    # each vertex takes the highest layer of its faces
    for v in bm.verts:
        layer = max((f[lay] for f in v.link_faces), default=0)
        u, w = v.co.x * FS * R, (v.co.y * FS + FV) * R
        d = math.sqrt(max(R * R - u * u - w * w, 1e-6))
        n = Vector((u, -d, w)).normalized()
        v.co = n * (head_r(n) + 0.002 + layer * LAYER)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for c in mats:
        me.materials.append(flat(c, 3.0) if c in ("#ff4a2a", "#ffd23a") else toon(c, rough=0.6))
    return geo.obj(name, me, parent=parent, coll="cast")


# --- hats ----------------------------------------------------------------------------------------------------------

def _half_sphere(name, r, mat, parent, zscale=1.0, at=(0, 0, 0)):
    def fill(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=20, radius=r)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context="VERTS")
    me = geo._bm(name, fill)
    ob = geo.obj(name, me, mat, at=at, scale=(1, 1, zscale), parent=parent, coll="cast")
    ob.data.shade_smooth()
    return ob


def _visor(name, r, depth, mat, parent, z, tilt=18):
    """A cap's visor: a flattened half disc in front."""
    pts = [(r * math.cos(t), -r * math.sin(t) * depth / r) for t in (math.pi * i / 20 for i in range(21))]
    ob = geo.shape(name, pts, mat, at=(0, 0, z), depth=0.018, parent=parent, coll="cast")
    ob.rotation_euler = (math.radians(-tilt), 0, 0)
    return ob


def hat(kind, parent, accent="#f2c230"):
    """A hat on the head (parented to the head pivot). Returns its parts."""
    top = R  # head top, in head space
    parts = []
    if kind in ("police", "captain"):
        body = "#1d2b4f" if kind == "police" else "#f4f4f4"
        z = top * 0.55
        parts.append(geo.cyl("hat_band", 0.245, 0.075, toon("#151515"), at=(0, 0.0, z), parent=parent, coll="cast"))
        parts.append(geo.cyl("hat_crown", 0.25, 0.16, toon(body), at=(0, 0.02, z + 0.07), r2=0.32, parent=parent, coll="cast", bevel=0.015))
        v = _visor("hat_visor", 0.21, 0.2, toon("#101010", hi=1.5), parent, z + 0.005, 14)
        v.location.y = -0.13
        parts.append(v)
        parts.append(geo.shape("hat_emblem", _star(0.04), toon("#e8b923", hi=1.4), at=(0, -0.24, z + 0.1), rot=(90, 0, 0), depth=0.01, parent=parent, coll="cast"))
    elif kind == "hardhat":
        parts.append(_half_sphere("hat_dome", 0.29, toon("#f2b51c", hi=1.3), parent, 0.85, (0, 0, top * 0.62)))
        parts.append(geo.cyl("hat_brim", 0.34, 0.025, toon("#e3a414"), at=(0, -0.02, top * 0.62), parent=parent, coll="cast"))
        parts.append(geo.box("hat_ridge", (0.05, 0.52, 0.05), toon("#e3a414"), at=(0, 0, top * 0.62 + 0.235), bevel=0.02, parent=parent, coll="cast"))
    elif kind == "straw":
        parts.append(geo.cyl("hat_brim", 0.42, 0.022, toon("#e6c46a"), at=(0, 0, top * 0.55), parent=parent, coll="cast"))
        parts.append(geo.cyl("hat_crown", 0.255, 0.24, toon("#ddb85c"), at=(0, 0, top * 0.55), r2=0.21, parent=parent, coll="cast", bevel=0.02))
        parts.append(geo.cyl("hat_band", 0.252, 0.05, toon(accent), at=(0, 0, top * 0.55 + 0.03), r2=0.245, parent=parent, coll="cast"))
    elif kind == "chef":
        parts.append(geo.cyl("hat_band", 0.22, 0.18, toon("#ffffff"), at=(0, 0, top * 0.6), parent=parent, coll="cast"))
        for i, (x, y, r) in enumerate([(0, 0, 0.17), (-0.12, 0.02, 0.13), (0.12, 0.02, 0.13), (0, -0.1, 0.13), (0, 0.11, 0.13)]):
            parts.append(geo.sphere(f"hat_puff{i}", r, toon("#ffffff"), at=(x, y, top * 0.6 + 0.2), parent=parent, coll="cast"))
    elif kind == "crown":
        pts = []
        for i in range(10):
            a = 2 * math.pi * i / 10
            pts.append(a)
        parts.append(geo.cyl("hat_ring", 0.2, 0.08, toon("#f2c230", hi=1.4), at=(0, 0, top * 0.72), parent=parent, coll="cast"))
        for i in range(5):
            a = 2 * math.pi * i / 5 + math.pi / 2
            p = geo.cyl(f"hat_point{i}", 0.05, 0.12, toon("#f2c230", hi=1.4), at=(0.19 * math.cos(a), 0.19 * math.sin(a), top * 0.72 + 0.07), r2=0.0, seg=4, parent=parent, coll="cast")
            parts.append(p)
            parts.append(geo.sphere(f"hat_gem{i}", 0.022, flat("#e0453a"), at=(0.205 * math.cos(a), 0.205 * math.sin(a), top * 0.72 + 0.04), parent=parent, coll="cast"))
    elif kind == "tophat":
        parts.append(geo.cyl("hat_brim", 0.3, 0.025, toon("#1b1b1f"), at=(0, 0, top * 0.68), parent=parent, coll="cast"))
        parts.append(geo.cyl("hat_crown", 0.17, 0.34, toon("#1f1f24", hi=1.3), at=(0, 0, top * 0.68), parent=parent, coll="cast"))
        parts.append(geo.cyl("hat_band", 0.173, 0.06, toon(accent), at=(0, 0, top * 0.68 + 0.03), parent=parent, coll="cast"))
    for p in parts:
        outline(p, 0.007)
    return parts


# Real modelled hats (scripts/fetch-models.py, Sketchfab CC-BY): look["hat"] → (model, width across the head in
# metres, heading in degrees so the front faces -Y, how far the hat's bottom sinks below the top of the head). A hat
# whose model isn't downloaded falls back to the code-built one.
REAL_HATS = {
    "police": ("hat_police", 0.6, 270.0, 0.17),
    "beanie": ("hat_beanie", 0.6, 0.0, 0.26),
    "cowboy": ("hat_cowboy", 0.86, 0.0, 0.17),
    "hardhat": ("hat_hardhat", 0.6, 0.0, 0.13),
    "chef": ("hat_chef", 0.56, 0.0, 0.12),
    "straw": ("hat_straw", 0.78, 0.0, 0.08),
    "tophat": ("hat_tophat", 0.6, 0.0, 0.07),
    "crown": ("hat_crown", 0.46, 0.0, 0.03),
    "fedora": ("hat_fedora", 0.72, 0.0, 0.1),
}


def real_hat(kind, parent, name="hat"):
    """Puts a real modelled hat on the head (parented to the head pivot), sized and seated by REAL_HATS. Returns the
    hat's root, or None when its model isn't downloaded."""
    import os
    from . import props
    from .mats import ASSETS
    model, width, heading, sink = REAL_HATS[kind]
    if not os.path.isdir(os.path.join(ASSETS, "models", model)):
        return None
    parts, (mn, mx) = props._load_model(model)
    import math as _m
    w = (mx - mn).x if abs(_m.sin(_m.radians(heading))) < 0.5 else (mx - mn).y
    k = width / max(1e-6, w)
    root = geo.empty(name, at=(0, 0, HEAD_C - sink), parent=parent, coll="cast")
    root.rotation_euler = (0, 0, _m.radians(heading))
    root.scale = (k, k, k)
    for p in parts:
        geo.obj(f"{name}_{p.name[:30]}", p.data, parent=root, coll="cast")
    return root


HAIR_COLORS = {"black": "#1d1a17", "brown": "#5b3a22", "blonde": "#d6ad5a", "red": "#a6452a", "grey": "#a3a3a3", "white": "#efefef"}
HAIRS = ("short", "side_part", "buzz", "curly", "bun", "ponytail", "long", "spiky", "bald_sides")
NEW_HATS = ("cap", "beanie", "cowboy", "headphones")
FACIAL = ("mustache", "beard", "sideburns")


def _smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _hairline(n, front, back, ragged=0.0):
    """Where the hair starts at direction n: `front` (head-space n.z) over the face, `back` behind, eased between.
    `ragged` cuts the line into uneven locks (real hair never ends in a clean line)."""
    h = back + (front - back) * _smooth(-0.3, 0.7, -n.y)
    if ragged:
        from mathutils import noise as mnoise
        a = math.atan2(n.x, -n.y)
        h += ragged * (0.6 * math.sin(a * 13) + 0.4 * mnoise.noise(n * 9))
    return h


def _shell(name, weight, thick, mat, parent, noise=0.0, freq=6.0, seg=(96, 48), solid=0.012, line=0.005):
    """A layer grown on the head's own surface (hair, a cap's dome, a beanie, a beard): directions where weight(n) > 0
    get a skin `thick(n)` deep, with clumpy noise so it never looks machine-perfect. Returns the object."""
    from mathutils import noise as mnoise
    nu, nv = seg
    verts, idx = [], {}
    for j in range(1, nv):
        for i in range(nu):
            th, ph = 2 * math.pi * i / nu, math.pi * j / nv
            n = Vector((math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph)))
            w = weight(n)
            if w <= 0.01:
                continue
            k = thick(n) * w
            if noise:
                k *= 1 + noise * mnoise.noise(n * freq)
            idx[(i, j)] = len(verts)
            verts.append(n * (head_r(n) + 0.002 + max(0.0, k)))
    faces = []
    for j in range(1, nv - 1):
        for i in range(nu):
            q = [(i, j), ((i + 1) % nu, j), ((i + 1) % nu, j + 1), (i, j + 1)]
            if all(c in idx for c in q):
                faces.append([idx[c] for c in q][::-1])
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.shade_smooth()
    ob = geo.obj(name, me, mat, parent=parent, coll="cast")
    if solid:
        so = ob.modifiers.new("solid", "SOLIDIFY")
        so.thickness = solid
        so.offset = -1
    if line:
        outline(ob, line)
    return ob


def hair(style, color, parent, name="hair"):
    """Hair on the head (parented to the head pivot). style: one of HAIRS; color: a HAIR_COLORS name or "#hex"."""
    col = HAIR_COLORS.get(color, color)
    m = toon(col, rough=0.55)
    out = []
    if style in ("short", "side_part", "buzz", "spiky", "bun", "ponytail", "long"):
        slick = style in ("bun", "ponytail")
        front = 0.44 if style != "buzz" else 0.48
        back = -0.5 if style != "long" else -0.98

        def weight(n, f=front, b=back):
            if style == "side_part":  # the fringe sweeps lower over the viewer's right
                f = f - 0.2 * _smooth(-0.1, 0.5, n.x)
            if style == "long":  # down the sides and back, never over the face
                b2 = -0.98 if -n.y < 0.35 else f
                h = b2 + (f - b2) * _smooth(0.2, 0.6, -n.y)
                return _smooth(h - 0.05, h + 0.05, n.z)
            h = _hairline(n, f, b, 0.0 if slick else 0.05)
            return _smooth(h - 0.06, h + 0.05, n.z)

        thick = {"short": 0.03, "side_part": 0.04, "buzz": 0.008, "spiky": 0.03, "bun": 0.012, "ponytail": 0.012, "long": 0.035}[style]
        out.append(_shell(f"{name}_cap", weight, lambda n: thick + (0.025 * _smooth(0.0, 0.5, n.x) * _smooth(-0.2, 0.6, -n.y) if style == "side_part" else 0), m, parent,
                          noise=0.0 if slick or style == "buzz" else 0.7, freq=8.0, solid=0.0))
        if style == "spiky":
            from random import Random
            rnd = Random(7)
            for k in range(14):
                n = Vector((rnd.uniform(-0.7, 0.7), rnd.uniform(-0.6, 0.8), rnd.uniform(0.55, 1.0))).normalized()
                base = n * (head_r(n) + 0.02)
                sp = geo.cyl(f"{name}_spike{k}", 0.04, 0.12, m, at=tuple(base), r2=0.0, seg=8, parent=parent, coll="cast")
                sp.rotation_euler = n.to_track_quat("Z", "Y").to_euler()
                outline(sp, 0.004)
                out.append(sp)
        if style == "bun":
            n = Vector((0, 0.45, 0.89)).normalized()
            b = geo.sphere(f"{name}_bun", 0.085, m, at=tuple(n * (head_r(n) + 0.06)), parent=parent, coll="cast")
            outline(b, 0.005)
            out.append(b)
        if style == "ponytail":
            n = Vector((0, 0.95, 0.3)).normalized()
            a = n * head_r(n)
            pts = [a, a + Vector((0, 0.07, -0.08)), a + Vector((0, 0.09, -0.22)), a + Vector((0, 0.06, -0.36))]
            t = geo.tube(f"{name}_tail", pts, 0.055, m, parent=parent, coll="cast", taper=[1.0, 1.0, 0.8, 0.35])
            outline(t, 0.004)
            out.append(t)
            out.append(geo.cyl(f"{name}_tie", 0.04, 0.03, toon("#e0453a"), at=tuple(a + Vector((0, 0.04, -0.03))), rot=(60, 0, 0), parent=parent, coll="cast"))
        if style == "long":
            mass = geo.sphere(f"{name}_fall", 0.24, m, at=(0, 0.16, -0.22), scale=(0.9, 0.35, 1.0), parent=parent, coll="cast")
            outline(mass, 0.005)
            out.append(mass)
    elif style == "curly":
        from random import Random
        rnd = Random(3)
        for k in range(150):
            n = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), abs(rnd.gauss(0, 1)) + 0.2)).normalized()
            h = _hairline(n, 0.4, -0.45)
            if n.z < h:
                continue
            r = rnd.uniform(0.05, 0.075)
            b = geo.sphere(f"{name}_curl{k}", r, m, at=tuple(n * (head_r(n) + 0.035)), seg=12, parent=parent, coll="cast")
            out.append(b)
        joined = _join(f"{name}_curls", out, parent)
        outline(joined, 0.005)
        out = [joined]
    elif style == "bald_sides":
        def weight(n):
            return _smooth(-0.35, -0.2, n.z) * _smooth(0.22, 0.05, n.z) * _smooth(0.2, -0.15, -n.y)
        out.append(_shell(f"{name}_sides", weight, lambda n: 0.022, m, parent, noise=0.6, freq=12.0, seg=(192, 96), solid=0.0))
    return out


def facial(kind, color, parent, name="facial"):
    """Facial hair: a mustache (drawn on the face like the reference sheriff's), a beard or sideburns (grown)."""
    col = HAIR_COLORS.get(color, color)
    if kind == "mustache":
        y = MOUTH_V + 0.14
        pts = [(-0.46, y - 0.06), (-0.36, y + 0.06), (-0.18, y + 0.11), (-0.04, y + 0.08), (0, y + 0.05), (0.04, y + 0.08), (0.18, y + 0.11), (0.36, y + 0.06), (0.46, y - 0.06),
               (0.32, y - 0.02), (0.16, y - 0.04), (0.04, y - 0.01), (0, y - 0.05), (-0.04, y - 0.01), (-0.16, y - 0.04), (-0.32, y - 0.02)]
        return [_sticker(f"{name}_mustache", [(6, col, pts)], parent, None)]
    m = toon(col, rough=0.6)
    if kind == "beard":
        def weight(n):
            # the jaw and chin below the mouth, rising a little at the sides of the jaw to meet the ears
            line = -0.55 + 0.22 * _smooth(0.35, 0.85, abs(n.x))
            return _smooth(line, line - 0.1, n.z) * _smooth(-0.3, 0.1, -n.y)
        # a full beard comes with its mustache, framing the mouth
        return [_shell(f"{name}_beard", weight, lambda n: 0.035, m, parent, noise=0.6, freq=12.0, seg=(192, 96), solid=0.0)] + facial("mustache", col, parent, name)
    if kind == "sideburns":
        def weight(n):
            return _smooth(0.72, 0.82, abs(n.x)) * _smooth(-0.35, -0.2, n.z) * _smooth(0.25, 0.12, n.z) * _smooth(0.5, 0.2, n.y)
        return [_shell(f"{name}_sideburns", weight, lambda n: 0.02, m, parent, noise=0.4, freq=9.0, solid=0.0)]
    return []


def head_hat(kind, parent, color="#e0453a", name="hat"):
    """Hats that hug the head's own shape: cap, beanie, cowboy, headphones (parented to the head pivot)."""
    m = toon(color)
    out = []
    if kind == "cap":
        def weight(n):
            h = _hairline(n, 0.36, 0.02)
            return 1.0 if n.z > h else 0.0
        out.append(_shell(f"{name}_dome", weight, lambda n: 0.065, m, parent, solid=0.02, line=0.006))  # sits over the hair
        n = Vector((0, -1, 0.38)).normalized()
        c = n * (head_r(n) + 0.055)
        pts = [(0.2 * math.cos(t), -0.16 * math.sin(t)) for t in (math.pi * i / 20 for i in range(21))]
        v = geo.shape(f"{name}_visor", pts, m, at=tuple(c), depth=0.016, parent=parent, coll="cast")
        v.rotation_euler = (math.radians(-12), 0, 0)
        outline(v, 0.006)
        out.append(v)
        top = Vector((0, 0.05, 1)).normalized()
        out.append(geo.sphere(f"{name}_button", 0.022, m, at=tuple(top * (head_r(top) + 0.08)), parent=parent, coll="cast"))
    elif kind == "beanie":
        def weight(n):
            h = _hairline(n, 0.3, -0.05)
            return 1.0 if n.z > h else 0.0

        def thick(n):
            h = _hairline(n, 0.3, -0.05)
            return 0.07 + 0.025 * _smooth(h + 0.16, h + 0.02, n.z)  # over the hair; the folded cuff is thicker
        out.append(_shell(f"{name}_knit", weight, thick, m, parent, noise=0.25, freq=20.0, solid=0.02, line=0.006))
        top = Vector((0, 0.08, 1)).normalized()
        pom = geo.sphere(f"{name}_pom", 0.06, toon("#f2f2f2"), at=tuple(top * (head_r(top) + 0.13)), parent=parent, coll="cast")
        outline(pom, 0.005)
        out.append(pom)
    elif kind == "cowboy":
        top = HEAD_C
        def fill(bm):
            import bmesh as bmm
            bmm.ops.create_circle(bm, cap_ends=True, segments=48, radius=0.46)
            bmm.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
            for vv in bm.verts:
                x, y = vv.co.x / 0.46, vv.co.y / 0.46
                vv.co.z = 0.11 * x * x * abs(x) - 0.02 * y * y  # sides curl up, front and back dip
        brim = geo.obj(f"{name}_brim", geo._bm(f"{name}_brim", fill), m, at=(0, 0, top - 0.11), parent=parent, coll="cast")
        so = brim.modifiers.new("solid", "SOLIDIFY")
        so.thickness = 0.018
        brim.data.shade_smooth()
        outline(brim, 0.006)
        crown = geo.cyl(f"{name}_crown", 0.235, 0.2, m, at=(0, 0, top - 0.11), r2=0.2, parent=parent, coll="cast", bevel=0.04)
        outline(crown, 0.006)
        band = geo.cyl(f"{name}_band", 0.238, 0.04, toon("#3a2a1c"), at=(0, 0, top - 0.09), parent=parent, coll="cast")
        out += [brim, crown, band]
    elif kind == "headphones":
        arc = []
        for k in range(17):
            a = math.pi * k / 16
            n = Vector((math.cos(a), 0.05, math.sin(a))).normalized()
            arc.append(n * (head_r(n) + 0.03))
        out.append(geo.tube(f"{name}_band", arc, 0.016, toon("#1c1c1c"), parent=parent, coll="cast"))
        for s_ in (-1, 1):
            n = Vector((s_, 0.05, -0.05)).normalized()
            c = n * (head_r(n) + 0.03)
            cup = geo.cyl(f"{name}_cup{s_}", 0.075, 0.05, m, at=tuple(c), rot=(0, 90, 0), base=False, parent=parent, coll="cast", bevel=0.015)
            outline(cup, 0.005)
            out.append(cup)
    return out


def _join(name, obs, parent):
    """Merges small parts (curls) into one object, kept under `parent`."""
    import bmesh as bmm
    bm = bmm.new()
    mats = []
    for o in obs:
        me = o.data.copy()
        me.transform(o.matrix_basis)
        if o.material_slots and o.material_slots[0].material not in mats:
            mats.append(o.material_slots[0].material)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for mm in mats:
        me.materials.append(mm)
    me.shade_smooth()
    return geo.obj(name, me, parent=parent, coll="cast")


def _star(r, n=5, at=(0, 0)):
    return [(at[0] + (r if i % 2 == 0 else r * 0.45) * math.sin(math.pi * i / n), at[1] + (r if i % 2 == 0 else r * 0.45) * math.cos(math.pi * i / n)) for i in range(2 * n)]


def _capsule(name, r, h, mats, zcut, parent, z):
    """A pill: a sphere stretched to height h. Faces below zcut take the second material (the trousers' band)."""
    def fill(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=24, radius=r)
        for v in bm.verts:
            v.co.z += (h / 2 - r) * (1 if v.co.z > 1e-6 else -1 if v.co.z < -1e-6 else 0)
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > h / 4], cuts=4)
        for f in bm.faces:
            f.material_index = 1 if f.calc_center_median().z + z < zcut else 0
    ob = geo.obj(name, geo._bm(name, fill), mats, at=(0, 0, z), parent=parent, coll="cast")
    ob.data.shade_smooth()
    return ob


def _decal(name, pts, mat, target, parent, z):
    """Clothing detail (a pocket, a tie, a badge) drawn flat, then wrapped onto the body's surface."""
    def fill(bm):
        vs = [bm.verts.new((x, -BODY_R - 0.02, y)) for x, y in pts]
        bm.faces.new(vs)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
    ob = geo.obj(name, geo._bm(name, fill), mat, at=(0, 0, z), parent=parent, coll="cast")
    sw = ob.modifiers.new("wrap", "SHRINKWRAP")
    sw.target = target
    sw.wrap_method = "NEAREST_SURFACEPOINT"
    sw.offset = 0.0025
    ob.data.shade_smooth()
    return ob


# --- poses ---------------------------------------------------------------------------------------------------------
# Hands and feet in figure space, plus how each elbow/knee bows (a direction), the body's lean (degrees forward),
# its drop (metres, for sitting/crouching) and the head's tilt (pitch, roll, yaw degrees).
S = 1  # mirror helper: the character's right is -X
POSES = {
    "stand":      dict(hR=(-0.2, 0.02, 0.56), hL=(0.2, 0.02, 0.56), eR=(-1, 0.3, 0), eL=(1, 0.3, 0)),
    "point":      dict(hR=(-0.2, -0.55, 1.12), hL=(0.18, 0.02, 0.58), eR=(-1, 0, -0.6), eL=(1, 0.3, 0), lean=6, head=(4, -6, 0)),
    "dig":        dict(hR=(-0.1, -0.5, 0.12), hL=(0.1, -0.46, 0.16), eR=(-1, 0.3, 0.2), eL=(1, 0.3, 0.2), fR=(-0.14, 0.1, 0), fL=(0.12, -0.16, 0), kR=(-0.2, -1, 0.2), kL=(0.2, -1, 0.2), lean=40, drop=0.12, head=(-28, 0, 0), fixed_hands=True),
    "hips":       dict(hR=(-0.13, 0.0, 0.7), hL=(0.13, 0.0, 0.7), eR=(-1, 0.25, 0.1), eL=(1, 0.25, 0.1), bow=1.4, lean=-4, head=(-6, 0, 0)),
    "arms_up":    dict(hR=(-0.4, -0.05, 1.72), hL=(0.4, -0.05, 1.72), eR=(-1, 0, -0.2), eL=(1, 0, -0.2), head=(-8, 0, 0)),
    "facepalm":   dict(hR=(-0.04, -0.3, 1.36), hL=(0.26, 0.0, 0.62), eR=(-1, 0.2, -1), eL=(1, 0.3, 0), head=(14, 0, 0), lean=6),
    "shrug":      dict(hR=(-0.4, -0.12, 1.06), hL=(0.4, -0.12, 1.06), eR=(-0.4, 0.2, -1), eL=(0.4, 0.2, -1), head=(0, 10, 0)),
    "cross_arms": dict(hR=(0.13, -0.19, 0.93), hL=(-0.13, -0.21, 0.9), eR=(-1, -0.6, 0), eL=(1, -0.6, 0), lean=-3),
    "phone":      dict(hR=(-0.24, -0.06, 1.42), hL=(0.26, 0.0, 0.6), eR=(-1, 0.2, -0.8), eL=(1, 0.3, 0), head=(0, -8, 0)),
    "carry":      dict(hR=(-0.15, -0.34, 0.92), hL=(0.15, -0.34, 0.92), eR=(-1, 0, -0.8), eL=(1, 0, -0.8)),
    # a batter's stance: hands together back by the rear shoulder, below the chin, so the bat (props.hold, tilted up
    # and back) rises behind the head and never across the face
    "bat":        dict(hR=(-0.2, 0.1, 0.98), hL=(-0.13, 0.05, 0.95), eR=(-1, 0.4, -0.6), eL=(1, -0.6, -0.8), head=(0, 0, -25)),
    # a batter's follow-through (props.hold the bat in the right hand): hands finished high over the front shoulder,
    # the head turned after the ball; go "bat" → "swing" on the word, with a quick turn of the body (who.look yaw)
    "swing":      dict(hR=(0.26, -0.22, 1.24), hL=(0.2, -0.12, 1.2), eR=(-0.3, -1, -0.2), eL=(1, -0.4, -0.5), head=(0, 0, 30), lean=4),
    "think":      dict(hR=(-0.05, -0.28, 1.2), hL=(0.05, -0.18, 0.86), eR=(-1, 0, -1), eL=(1, -0.2, -0.4), head=(-5, 8, 0)),
    "wave":       dict(hR=(-0.42, -0.06, 1.62), hL=(0.26, 0.0, 0.6), eR=(-1, 0, -0.4), eL=(1, 0.3, 0), head=(0, -6, 0)),
    "recoil":     dict(hR=(-0.2, -0.3, 1.25), hL=(0.2, -0.3, 1.25), eR=(-1, 0, -1), eL=(1, 0, -1), lean=-14, head=(-10, 0, 0)),
    "celebrate":  dict(hR=(-0.36, -0.1, 1.78), hL=(0.36, -0.1, 1.78), eR=(-1, 0, -0.3), eL=(1, 0, -0.3), head=(-12, 0, 0), drop=-0.05),
    "sit":        dict(hR=(-0.24, -0.2, 0.58), hL=(0.24, -0.2, 0.58), eR=(-1, 0.3, 0), eL=(1, 0.3, 0), fR=(-0.12, -0.38, 0), fL=(0.12, -0.38, 0), kR=(0, -1, 0.6), kL=(0, -1, 0.6), drop=0.2, seat=True),
    "drive":      dict(hR=(-0.17, -0.4, 0.98), hL=(0.17, -0.4, 0.98), eR=(-1, 0, -0.7), eL=(1, 0, -0.7), fR=(-0.12, -0.5, 0.05), fL=(0.12, -0.5, 0.05), kR=(0, -1, 0.6), kL=(0, -1, 0.6), drop=0.2, seat=True),
    "flop":       dict(hR=(-0.5, 0.1, 0.7), hL=(0.5, 0.1, 0.7), eR=(-1, 0, 0), eL=(1, 0, 0), fR=(-0.2, -0.4, 0.25), fL=(0.18, -0.5, 0.1), lean=-70, drop=0.4, head=(-20, 0, 15)),
    "crouch":     dict(hR=(-0.22, -0.25, 0.5), hL=(0.22, -0.25, 0.5), eR=(-1, 0, 0), eL=(1, 0, 0), kR=(-0.3, -1, 0), kL=(0.3, -1, 0), drop=0.22, lean=20, head=(-12, 0, 0)),
}
STAND_FEET = dict(fR=(-0.09, 0.0, 0.0), fL=(0.09, 0.0, 0.0), kR=(-0.2, -1, 0), kL=(0.2, -1, 0))


class Figure:
    """One cast member. look: a lookOf() dict from server/schemas.ts (color, outfit, hat, accent, pants, shoes)."""

    def __init__(self, name, look, at=(0, 0, 0), facing=0.0, glasses=None):
        self.name = name
        self.style = look
        self.root = geo.empty(f"{name}", at=at, coll="cast")
        self.root.rotation_euler = (0, 0, math.radians(facing))
        self.body = geo.empty(f"{name}_body", at=(0, 0, HIP_Z), parent=self.root, coll="cast")
        self.neck = geo.empty(f"{name}_neck", at=(0, 0, HEAD_Z - HIP_Z), parent=self.body, coll="cast")
        self.state = {}
        self._build(glasses if glasses is not None else look.get("outfit") == "glasses")
        self.moods = {}
        self.mouths = {}
        self.talks = {}
        self.cur_mood = None
        self.mood_log = []  # (frame, mood): for alive()'s blinks
        self.cur_pose = "stand"
        self._faces()
        self._pose_keys("stand", 0, snap=False)
        self.mood("neutral", 0)

    # building ------------------------------------------------------------------------------------------------------
    def _build(self, glasses):
        lk = self.style
        n = self.name
        self.head = _head_mesh(f"{n}_head", toon(SKIN, rough=0.55, sss=0.12), self.neck)
        outline(self.head, 0.006)
        col, acc = lk.get("color", "#3d7fe0"), lk.get("accent", "#f2c230")
        outfit = lk.get("outfit")
        dark = _shade(col, 0.72)
        z0 = BODY_Z - HIP_Z  # the body's centre above the hip pivot
        # The body: a pill in the shirt colour with the trousers' colour as a band round its bottom.
        body = _capsule(f"{n}_torso", BODY_R, BODY_H, [toon(col), toon(lk.get("pants", "#2b2b33"))], z0 - BODY_H / 2 + 0.11, self.body, z0)
        outline(body, 0.006)
        self.torso = body
        front = -BODY_R

        def decal(tag, pts, color, z=0.0):
            return _decal(f"{n}_{tag}", pts, toon(color), body, self.body, z0 + z)

        if outfit == "suit":
            decal("lapels", [(-0.075, 0.2), (0.075, 0.2), (0.0, 0.02)], dark)
            decal("shirt", [(-0.045, 0.2), (0.045, 0.2), (0.0, 0.06)], "#f4f4f4")
            decal("tie", [(-0.012, 0.19), (0.012, 0.19), (0.02, 0.09), (0, 0.05), (-0.02, 0.09)], acc)
        elif outfit == "jersey":
            # a ballplayer's jersey: piped V collar, a button placket, piped sleeve ends and the number on the chest
            decal("collar", [(-0.07, 0.205), (0.07, 0.205), (0.0, 0.12)], acc)
            decal("collar_in", [(-0.05, 0.205), (0.05, 0.205), (0.0, 0.145)], col)
            decal("placket", [(-0.009, 0.13), (0.009, 0.13), (0.009, -0.16), (-0.009, -0.16)], acc)
            for i, zb in enumerate((0.09, 0.03, -0.03, -0.09)):
                decal(f"button{i}", [(-0.006 + 0.006 * math.cos(t), zb + 0.006 * math.sin(t)) for t in (j * math.pi / 4 for j in range(8))], "#f4f4f4" if col != "#ececec" else "#9aa3b5")
            if lk.get("number") is not None:
                num = geo.text(f"{n}_number", str(lk["number"]), 0.085, toon(acc), at=(0.062, -BODY_R - 0.004, z0 + 0.02),
                               depth=0.004, parent=self.body, coll="cast")
                num.rotation_euler = (math.radians(90), 0, math.radians(-14))  # wraps a little round the chest
        else:
            # hoodie: a rolled hood round the back of the neck and a pocket
            hood = geo.cyl(f"{n}_hood", 0.105, 0.05, toon(dark), at=(0, 0.035, z0 + BODY_H / 2 - 0.075), r2=0.125, parent=self.body, coll="cast", bevel=0.02)
            outline(hood, 0.005)
            decal("pocket", [(-0.07, -0.1), (0.07, -0.1), (0.055, -0.035), (-0.055, -0.035)], dark)
            if outfit == "apron":
                decal("apron", [(-0.085, -0.2), (0.085, -0.2), (0.09, 0.06), (0.06, 0.16), (-0.06, 0.16), (-0.09, 0.06)], "#d9a868")
                decal("apronpocket", [(-0.05, -0.11), (0.05, -0.11), (0.05, -0.05), (-0.05, -0.05)], "#c08f52")
            if outfit == "scarf":
                sc = geo.cyl(f"{n}_scarf", 0.11, 0.05, toon(acc), at=(0, 0, z0 + BODY_H / 2 - 0.09), r2=0.12, parent=self.body, coll="cast", bevel=0.02)
                outline(sc, 0.005)
                decal("scarftail", [(0.02, 0.12), (0.07, 0.12), (0.08, -0.02), (0.03, -0.02)], acc)
        if lk.get("hat") == "police":
            decal("badge", _star(0.026, 5, (0.05, 0.1)), "#e8b923")
        if lk.get("hair"):
            hair(lk["hair"], lk.get("hair_color", "brown"), self.neck, f"{n}_hair")
        if lk.get("facial"):
            facial(lk["facial"], lk.get("facial_color", lk.get("hair_color", "brown")), self.neck, f"{n}_facial")
        if lk.get("hat") in REAL_HATS and real_hat(lk["hat"], self.neck, f"{n}_hat"):
            pass
        elif lk.get("hat") in NEW_HATS:
            head_hat(lk["hat"], self.neck, lk.get("hat_color", acc), f"{n}_hat")
        elif lk.get("hat"):
            holder = geo.empty(f"{n}_hat", at=(0, 0, HEAD_C - R - 0.075), parent=self.neck, coll="cast")  # pulled down over the forehead
            holder.scale = (1.06, 1.02, 1.0)  # the forehead is the widest part, so hats widen to sit on it
            hat(lk["hat"], holder, acc)
        if glasses:
            for s in (-1, 1):
                ring = stroke(ellipse(s * EYE_U, EYE_V, 0.22, 0.22, 40) + [ellipse(s * EYE_U, EYE_V, 0.22, 0.22, 40)[0]], 0.035)
                _sticker(f"{n}_glasses{s}", [(5, INK, ring)], self.neck, None)
            _sticker(f"{n}_bridge", [(5, INK, stroke([(-EYE_U + 0.21, EYE_V + 0.02), (EYE_U - 0.21, EYE_V + 0.02)], 0.035))], self.neck, None)
        # limbs, hands, feet: thin black lines, small black mitts and feet
        self.limbs = {}
        for k in ("aR", "aL", "lR", "lL"):
            cu = bpy.data.curves.new(f"{n}_{k}", "CURVE")
            cu.dimensions = "3D"
            cu.bevel_depth = LIMB_R
            cu.bevel_resolution = 3
            cu.use_fill_caps = True
            sp = cu.splines.new("POLY")
            sp.points.add(POINTS - 1)
            sp.use_smooth = True
            ob = geo.obj(f"{n}_{k}", cu, toon(INK), parent=self.root, coll="cast")
            self.limbs[k] = ob
        self.hands = {s: geo.sphere(f"{n}_hand{s}", 0.03, toon(INK, hi=1.6), parent=self.root, coll="cast") for s in "RL"}
        self.feet = {s: geo.box(f"{n}_foot{s}", (0.06, 0.12, 0.035), toon(INK, hi=1.5), base=True, bevel=0.016, parent=self.root, coll="cast") for s in "RL"}

    def _faces(self):
        n = self.name
        for m, spec in MOODS.items():
            e = spec["eye"]
            shapes = _eye_shapes(-1, e) + _eye_shapes(1, e) + _brow_shapes(-1, spec["brow"], e) + _brow_shapes(1, spec["brow"], e) + _extras(n, spec)
            self.moods[m] = _sticker(f"{n}_eyes_{m}", shapes, self.neck, None)
            self.mouths[m] = _sticker(f"{n}_mouth_{m}", _mouth_shapes(spec["mouth"]), self.neck, None)
        for t, spec in TALK.items():
            self.talks[t] = _sticker(f"{n}_talk_{t}", _mouth_shapes(spec), self.neck, None)
        for ob in list(self.moods.values()) + list(self.mouths.values()) + list(self.talks.values()):
            _vis(ob, 0, False)
        self.fx = {}
        for kind in ("sweat", "tears", "steam"):
            self.fx[kind] = _fx(f"{n}_{kind}", kind, self.neck)
            _vis(self.fx[kind], 0, False)

    # animation -----------------------------------------------------------------------------------------------------
    def mood(self, name, f):
        """Switches the face (eyes, brows, mouth and its stickers) at frame f."""
        if self.cur_mood == name:
            return
        spec = MOODS[name]
        if self.cur_mood:
            _vis(self.moods[self.cur_mood], f, False)
            _vis(self.mouths[self.cur_mood], f, False)
            old = MOODS[self.cur_mood]
            for k in ("sweat", "tears", "steam"):
                if old.get(k) and not spec.get(k):
                    _vis(self.fx[k], f, False)
        _vis(self.moods[name], f, True)
        _vis(self.mouths[name], f, True)
        for k in ("sweat", "tears", "steam"):
            if spec.get(k):
                _vis(self.fx[k], f, True)
        if self.cur_mood and f > 1:  # a new face pops: the head swells and settles
            self._spring(self.neck, f, (1.04, 1.04, 1.04), (0.99, 0.99, 0.99))  # a small pop, not a bounce
        self.cur_mood = name
        self.mood_log.append((f, name))

    def _spring(self, ob, f, hit, rebound, frames=(2, 5, 9)):
        """Scale keys that spring: 1 → hit → rebound → 1 over a few frames (a squash, a pop)."""
        for fr, v in ((f - 1, (1, 1, 1)), (f + frames[0], hit), (f + frames[1], rebound), (f + frames[2], (1, 1, 1))):
            geo.key(ob, "scale", v, max(0, fr))

    def talk(self, words, fps=30):
        """Lip-sync: words = [(word, start_frame, end_frame)]. The mood's mouth hides while a talk mouth shows,
        picked by the word's vowels; closed between words."""
        for w, a, b in words:
            mouth = self.mouths[self.cur_mood]
            _vis(mouth, a, False)
            vow = [c for c in w.lower() if c in "aeiou"]
            first = "wide" if (vow and vow[0] == "a") else "round" if (vow and vow[0] in "ou") else "small"
            mid = (a + b) // 2
            seq = [(a, first), (mid, "small" if first != "small" else "wide")] if b - a > 6 else [(a, first)]
            for i, (f, t) in enumerate(seq):
                end = seq[i + 1][0] if i + 1 < len(seq) else b
                _vis(self.talks[t], f, True)
                _vis(self.talks[t], end, False)
            _vis(mouth, b, True)

    def pose(self, name, f, snap=True):
        """Springs into a pose at frame f: squash, overshoot and settle over ~9 frames (a hop on the big poses)."""
        self._pose_keys(name, f, snap)
        if snap and f > 1 and name != self.cur_pose:
            self._spring(self.body, f, (1.025, 1.025, 0.965), (0.995, 0.995, 1.015))
            hop = HOP.get(name, 0.0)
            z = geo.value_at(self.root, "location", f, 2)
            for fr, dz in ((f, 0.0), (f + 4, hop), (f + 9, 0.0)):
                geo.key(self.root, "location", z + dz, fr, index=2)
        self.cur_pose = name

    def alive(self, end):
        """Never a frozen frame: breathing (the body swells and settles every ~2 s), a slow sway of the body and the
        head, and a blink every 2-4 s. Added on top of every pose and look (F-curve modifiers), after the scenes."""
        rnd = random.Random(self.name)
        def fcurve(ob, path, i):
            if not any(c.data_path == path and c.array_index == i for c in geo.fcurves(ob)):
                ob.keyframe_insert(path, index=i, frame=0)
            return next(c for c in geo.fcurves(ob) if c.data_path == path and c.array_index == i)
        period = rnd.uniform(56, 70)
        for i, amp in ((0, 0.006), (1, 0.006), (2, 0.012)):
            m = fcurve(self.body, "scale", i).modifiers.new("FNGENERATOR")
            m.function_type = "SIN"
            m.amplitude = amp
            m.phase_multiplier = 2 * math.pi / period
            m.phase_offset = rnd.uniform(0, 6.3)
            m.use_additive = True
        # a slow, small sway (a few degrees over seconds): faster or bigger read as shaking on a phone screen
        for ob, path, i, amp, speed in ((self.body, "rotation_euler", 1, 0.015, 110), (self.body, "rotation_euler", 0, 0.01, 130),
                                        (self.neck, "rotation_euler", 0, 0.025, 90), (self.neck, "rotation_euler", 2, 0.03, 120)):
            n = fcurve(ob, path, i).modifiers.new("NOISE")
            n.scale = speed
            n.strength = amp
            n.phase = rnd.uniform(0, 100)
        # blinks: a skin lid with a closed-eye line over the open eyes for 3 frames, never across a change of face
        lids = {}
        changes = [f for f, _ in self.mood_log]
        b = rnd.randint(20, 60)
        while b < end - 4:
            mood = next((m for f, m in reversed(self.mood_log) if f <= b), None)
            if mood in BLINKABLE and not any(b - 3 <= c <= b + 6 for c in changes):
                e = MOODS[mood]["eye"]
                size = (e.get("rx", 0.16), e.get("ry", 0.15))
                if size not in lids:
                    lids[size] = _sticker(f"{self.name}_lids{len(lids)}", _lid_shapes(*size), self.neck, None)
                    _vis(lids[size], 0, False)
                _vis(lids[size], b, True)
                _vis(lids[size], b + 3, False)
            b += rnd.randint(55, 120)

    def _targets(self, name):
        p = dict(STAND_FEET)
        p.update(POSES[name])
        lean = math.radians(p.get("lean", 0))
        drop = p.get("drop", 0)
        # body: pivot at the hips; leaning forward tips the top towards -Y
        rot = Matrix.Rotation(lean, 4, "X")  # +lean tips the top towards the front (-Y)
        hip = Vector((0, 0, HIP_Z - drop))
        def bodyp(v):
            return hip + rot @ (Vector(v) - Vector((0, 0, HIP_Z)))
        shoulders = {"R": bodyp((-SHOULDER[0], SHOULDER[1], SHOULDER[2])), "L": bodyp((SHOULDER[0], SHOULDER[1], SHOULDER[2]))}
        hips = {"R": bodyp((-HIP[0], HIP[1], HIP[2])), "L": bodyp((HIP[0], HIP[1], HIP[2]))}
        hands = {"R": Vector(p["hR"]) + Vector((0, 0, -drop if not p.get("seat") else -drop * 0.5)), "L": Vector(p["hL"]) + Vector((0, 0, -drop if not p.get("seat") else -drop * 0.5))}
        if p.get("lean") and name not in ("point",) and not p.get("fixed_hands"):
            hands = {s: bodyp(h + Vector((0, 0, drop))) for s, h in hands.items()}
        feet = {"R": Vector(p["fR"]), "L": Vector(p["fL"])}
        out = {}
        for s in "RL":
            out[f"a{s}"] = _limb(shoulders[s], hands[s], Vector(p[f"e{s}"]), 0.5 * p.get("bow", 1.0))
            knee = p.get(f"knee{s}")
            out[f"l{s}"] = _limb(hips[s], feet[s] + Vector((0, 0, 0.05)), Vector(p[f"k{s}"]), 0.72, knee and Vector(knee))
        body = dict(loc=(0, 0, HIP_Z - drop), rot=(lean, 0, 0))
        hp, hr, hy = p.get("head", (0, 0, 0))
        head = (math.radians(-hp), math.radians(hr), math.radians(hy))
        return out, hands, feet, body, head

    def _pose_keys(self, name, f, snap):
        limbs, hands, feet, body, head = self._targets(name)
        keys = [(f, 1.0)] if not snap else [(f + 4, 1.05), (f + 7, 0.99), (f + 10, 1.0)]  # a small overshoot, no wobble
        prev = self.state.get("limbs")
        for k, pts in limbs.items():
            spl = self.limbs[k].data.splines[0]
            for i, q in enumerate(pts):
                pt = spl.points[i]
                if snap and prev:
                    pt.co = (*prev[k][i], 1)
                    pt.keyframe_insert("co", frame=f - 1)
                for fr, amt in keys:
                    v = q if not (snap and prev) else prev[k][i] + (q - prev[k][i]) * amt
                    pt.co = (*v, 1)
                    pt.keyframe_insert("co", frame=fr)
        def obkey(ob, path, val, prevval):
            if snap and prevval is not None:
                setattr(ob, path, prevval)
                ob.keyframe_insert(path, frame=f - 1)
            for fr, amt in keys:
                v = val if not (snap and prevval is not None) else tuple(a + (b - a) * amt for a, b in zip(prevval, val))
                setattr(ob, path, v)
                ob.keyframe_insert(path, frame=fr)
        ps = self.state
        for s in "RL":
            obkey(self.hands[s], "location", tuple(hands[s]), ps.get(f"h{s}"))
            obkey(self.feet[s], "location", tuple(feet[s] + Vector((0, -0.03, 0))), ps.get(f"f{s}"))
        obkey(self.body, "location", body["loc"], ps.get("bodyloc"))
        obkey(self.body, "rotation_euler", body["rot"], ps.get("bodyrot"))
        obkey(self.neck, "rotation_euler", head, ps.get("head"))
        self.state = {"limbs": limbs, "hR": tuple(hands["R"]), "hL": tuple(hands["L"]), "fR": tuple(feet["R"] + Vector((0, -0.03, 0))), "fL": tuple(feet["L"] + Vector((0, -0.03, 0))),
                      "bodyloc": body["loc"], "bodyrot": body["rot"], "head": head}

    def place(self, at, facing=None, f=0):
        """Puts the figure somewhere at frame f (a hard switch: use between locations)."""
        geo.move(self.root, "location", at, f) if f else geo.key(self.root, "location", at, 0, "CONSTANT")
        if facing is not None:
            rot = (0, 0, math.radians(facing))
            geo.move(self.root, "rotation_euler", rot, f) if f else geo.key(self.root, "rotation_euler", rot, 0, "CONSTANT")

    def face_towards(self, point, f=0, turn=0):
        """Turns to face a point (e.g. the camera or another figure), over `turn` frames."""
        if hasattr(point, "root"):  # another figure: where it stands
            point = point.root.location
        d = Vector(point) - self.root.location
        ang = math.atan2(d.x, -d.y)
        geo.move(self.root, "rotation_euler", (0, 0, ang), f, turn) if f else geo.key(self.root, "rotation_euler", (0, 0, ang), 0, "CONSTANT")

    def look(self, pitch=0, roll=0, yaw=0, f=0, frames=4):
        """Tilts or turns the head (degrees), snapping over a few frames."""
        geo.move(self.neck, "rotation_euler", (math.radians(-pitch), math.radians(roll), math.radians(yaw)), f, frames)

    def head_world(self):
        return self.neck.matrix_world.translation.copy()


def _limb(a, b, bend, slack, mid=None):
    """Points of a rubber-hose limb from a to b, bowing towards `bend` (more when the ends are close), or passing
    through `mid` (a seated knee over the chair's front edge)."""
    if mid is None:
        d = (b - a).length
        full = 0.52 if slack < 0.6 else 0.72
        bow = math.sqrt(max(full * full - d * d, 0)) * slack * 0.5 + 0.025
        bend = bend.normalized() if bend.length else Vector((0, -1, 0))
        mid = (a + b) / 2 + bend * bow
    c = 2 * mid - (a + b) / 2
    return [(1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b for t in (i / (POINTS - 1) for i in range(POINTS))]


def _shade(c, k):
    c = c.lstrip("#")
    r, g, b = (int(c[i:i + 2], 16) for i in (0, 2, 4))
    return "#%02x%02x%02x" % (int(r * k), int(g * k), int(b * k))


def _vis(ob, f, on):
    for attr in ("hide_render", "hide_viewport"):
        setattr(ob, attr, not on)
        ob.keyframe_insert(attr, frame=f)
    for fc in geo.fcurves(ob):
        for kp in fc.keyframe_points:
            kp.interpolation = "CONSTANT"


def _fx(name, kind, parent):
    """Effect stickers that ride on the head: sweat drops, tear streams, steam puffs."""
    obs = []
    if kind == "sweat":
        drop = [(0.0, 0.07)] + [(0.04 * math.cos(t), -0.035 + 0.04 * math.sin(t)) for t in (math.pi * (1 + i / 12) for i in range(13))]
        obs.append(geo.shape(f"{name}_a", drop, flat("#7cc8f2"), at=(R * 0.95, -R * 0.35, R * 0.45), rot=(90, 0, 20), depth=0.01, parent=parent, coll="cast"))
        obs.append(geo.shape(f"{name}_b", [(x * 0.7, y * 0.7) for x, y in drop], flat("#7cc8f2"), at=(R * 1.0, -R * 0.2, R * 0.18), rot=(90, 0, 10), depth=0.01, parent=parent, coll="cast"))
    elif kind == "tears":
        for s in (-1, 1):
            pts = [(s * EYE_U, EYE_V - 0.15), (s * (EYE_U + 0.03), -0.25), (s * (EYE_U + 0.02), -0.6)]
            obs.append(_sticker(f"{name}{s}", [(5, "#62b8f0", stroke(pts, 0.08))], parent, None))
    elif kind == "steam":
        # two little clouds of steam bursting from the top corners of the head
        k = 0
        for s_ in (-1, 1):
            for x, z, r in [(0.2, 0.06, 0.045), (0.25, 0.1, 0.05), (0.3, 0.07, 0.04), (0.27, 0.16, 0.035)]:
                obs.append(geo.sphere(f"{name}{k}", r, flat("#f6f6f6"), at=(s_ * x, 0.03, R + z - 0.04), parent=parent, coll="cast"))
                k += 1
    for o in obs:
        if o.type == "MESH" and kind != "tears":
            outline(o, 0.005)
    if len(obs) == 1:
        return obs[0]
    holder = geo.empty(name, parent=parent, coll="cast")
    for o in obs:
        o.parent = holder
    return _Group(holder, obs)


class _Group:
    """Lets several objects switch visibility as one."""
    def __init__(self, holder, obs):
        self.holder, self.obs = holder, obs

    def __getattr__(self, k):
        return getattr(self.holder, k)


_orig_vis = _vis


def _vis(ob, f, on):  # noqa: F811 - groups switch all their parts
    if isinstance(ob, _Group):
        for o in ob.obs:
            _orig_vis(o, f, on)
    else:
        _orig_vis(ob, f, on)


def cast(name, look, **kw):
    return Figure(name, look, **kw)
