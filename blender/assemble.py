# Builds a whole Blender Short from a project folder, in one Blender session: the world and light, each location's set
# (once, far apart), the cast (once; they keep their place between scenes), then every scene's own file
# (draw/scene-NN.py, written by Opus with the kit) on one timeline timed by scenes.json and audio/words.json. Then:
#   check  → runs the checks (blender/checks in this file), writes blender/checks.json and bake.json
#   render → renders the final picture to blender.mp4 (1080x1920, 30 fps, no sound: Remotion adds voice and music);
#            with scene numbers "a-b" it builds only those scenes (one place) and renders only their frames to
#            blender/parts/part-NN.mp4, so a Short is rendered one place at a time and memory stays one place's worth
#   preview → the same, quick and rough (40% size, 4 samples, every second frame at 15 fps, still grass) into
#            blender/preview/: to judge a Short in minutes before the hours-long render
#   still  → full-size PNGs of each scene in "a-b" (its first frame, landing word, last frame) into blender/stills/,
#            to check every place and shot before rendering
#   open   → builds "a-b" in the Blender window (no -b) to watch and scrub: camera view, scene light, the voice on the
#            timeline. Nothing is rendered or written.
#   blender -b --factory-startup -P blender/assemble.py -- <project_dir> check|render
import json
import math
import os
import random
import re
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
import kit  # noqa: E402
from kit import camera as kcamera, figure, fx, geo, grade, nature, props, sets, world  # noqa: E402
import safety  # noqa: E402

FPS = 30
SPACING = 2000.0  # metres between locations: they never see each other


def norm(w):
    return re.sub(r"[^a-z0-9']", "", w.lower())


class Scene:
    """What a scene file's `scene(k)` gets: its timing, its words, its place, the cast, the camera and the light."""

    def __init__(self, build, i, sc):
        self._b = build
        self.i = i
        self.f0 = int(round(sc["start"] * FPS)) + 1
        self.f1 = max(self.f0 + 1, int(round(sc["end"] * FPS)) + 1)
        self.frames = self.f1 - self.f0
        self.narration = sc["narration"]
        self.location = sc["location"]
        self.light_name = sc["light"]
        self.words = [(w["word"], int(round(w["start"] * FPS)) + 1, int(round(w["end"] * FPS)) + 1) for w in build.words if w["scene"] == i]
        self.place = build.place(sc["location"], sc["set"])
        self.restaged = False  # k.put moved someone already standing in this place: the camera cuts, never travels

    # timing --------------------------------------------------------------------------------------------------------
    def at(self, word, nth=1, end=False):
        """The frame `word` is spoken in this scene (its start, or its end). The scene's middle if it isn't found."""
        want = norm(word)
        hits = [w for w in self.words if norm(w[0]) == want] or [w for w in self.words if want and norm(w[0]).startswith(want)]
        if len(hits) >= nth:
            return hits[nth - 1][2 if end else 1]
        return (self.f0 + self.f1) // 2

    def quoted(self):
        """The words said inside double quotes in this scene (dialogue), as (word, start, end) frames."""
        out, inside = [], False
        for w, a, b in self.words:
            starts = w.lstrip("[(").startswith(("\"", "“"))
            ends = w.rstrip(".,!?…)").endswith(("\"", "”"))
            if starts:
                inside = True
            if inside:
                out.append((w, a, b))
            if ends and (inside or starts):
                inside = False
        return out

    # the world -----------------------------------------------------------------------------------------------------
    def spot(self, name):
        """A named spot of this scene's place: (x, y, z, facing°)."""
        return self.place.spot(name)

    def at_spot(self, name, dx=0.0, dy=0.0):
        """A spot's position (x, y, z), moved dx/dy metres in world space."""
        x, y, z, _ = self.place.spot(name)
        return (x + dx, y + dy, z)

    def impact(self, frame, strength=1.0):
        """The camera jolts on a real impact at `frame` (a crash 1.0, a body hitting the floor 0.5). Anything softer
        (a stamp, a paper on a desk, a door) doesn't shake the picture: small shakes everywhere read as a shaky
        camera, not as a hit."""
        if strength >= 0.5:
            self._b.impacts.append((int(frame), float(strength)))

    def light(self, preset=None, blend=0):
        """Switches the light at the start of this scene (scenes.json's light unless given)."""
        self._b.set_light(preset or self.light_name, self.f0, blend)

    # the cast ------------------------------------------------------------------------------------------------------
    def cast(self, name):
        """A cast member (the same figure in every scene). Place it with k.put()."""
        return self._b.figure(name)

    def put(self, who, spot=None, at=None, facing=None, pose="stand", mood=None):
        """Puts a cast member somewhere for this scene (from its first frame): at a named spot or a point, facing a
        direction (degrees, 0 = facing -Y) or the camera-free default of the spot, in a pose with a mood."""
        if spot:
            x, y, z, fz = self.place.spot(spot)
            at = at or (x, y, z)
            facing = fz if facing is None else facing
        before = Vector([geo.value_at(who.root, "location", self.f0 - 1, a) for a in range(3)])
        chair = self.place.seats.get(spot) if spot and pose == "sit" else None
        if chair is not None:  # a seat spot: fitted to that real chair
            props.seat(who, chair, self.f0)
        else:
            who.place(at, facing if facing is not None else 0.0, self.f0)
            who.pose(pose, self.f0)
        after = Vector([geo.value_at(who.root, "location", self.f0, a) for a in range(3)])
        if self._b.where.get(who.name) == self.location and (after - before).length > 0.3:
            self.restaged = True
        self._b.where[who.name] = self.location
        who.root.hide_render = False
        who.mood(mood or self._b.mood_of(self.i, who.name), self.f0)
        self._b.on_screen[self.i].add(who.name)
        return who

    def talk(self, who):
        """Lip-syncs the cast member to the quoted words of this scene (the dialogue)."""
        q = self.quoted()
        if q:
            who.talk(q)

    def need(self, thing, word=None, frame=None):
        """Registers something that must be on screen (checked before render): on `word`, or at `frame`."""
        self._b.needs.append((self.i, thing, frame or (self.at(word) if word else (self.f0 + self.f1) // 2), word or ""))

    # the camera ----------------------------------------------------------------------------------------------------
    def shot(self, subject, framing="medium", yaw=0.0, pitch=4.0, move=None, land=None, start=None, end=None, lens=24.0, over=None, at=None):
        """The camera for (part of) this scene: travels (or cuts, if the place changed) onto `subject`, lands still on
        the word `land` (scenes.json's landing word unless given), then drifts with `move` until `end`. at: the
        director's mark, a world point the camera stands on (yaw and pitch are then ignored; the framing sets the
        lens): the surest clean view in a furnished room."""
        sc = self._b.scenes[self.i]
        move = move or sc["camera"]["move"]
        lf = self.at(land or sc["camera"]["land"])
        s = start if start is not None else self.f0
        e = end if end is not None else self.f1
        if land is None and lf >= e - kcamera.HOLD:  # an early beat of two: the line's landing word comes later, so
            lf = max(s + 10, e - kcamera.HOLD - 6)  # land a little before this beat ends and hold, not on its last frame
        self._b.cam.shot(self.location, subject, s, min(lf, e - 1), e, framing, yaw, pitch, move, lens, over, self.i, cut=self.restaged and s == self.f0, room=self.room(), at=at)

    def room(self):
        """The indoor room's (lo, hi) corners (from its floor and ceiling), or None outdoors."""
        fl = bpy.data.objects.get(f"{self.location}_floor")
        ce = bpy.data.objects.get(f"{self.location}_ceiling")
        if fl is None or ce is None:
            return None
        pts = [fl.matrix_world @ Vector(c) for c in fl.bound_box] + [ce.matrix_world @ Vector(c) for c in ce.bound_box]
        return Vector([min(p[a] for p in pts) for a in range(3)]), Vector([max(p[a] for p in pts) for a in range(3)])

    def keep(self, *things, scenes=1):
        """Props of this scene that stay on screen through the next `scenes` scenes (the contract still on the desk
        while the camera moves on to the owner), instead of going when this scene ends."""
        for t in things:  # with everything printed or built on it (a card's board and text)
            for o in [t] + list(getattr(t, "children_recursive", [])):
                self._b.keep[o.name] = min(self.i + scenes, len(self._b.scenes) - 1)


class Build:
    def __init__(self, project, mode, only=None):
        self.dir = project
        self.mode = mode
        self.only = only  # scene indexes to build (a render part), or None for all
        self.scenes = json.load(open(os.path.join(project, "scenes.json")))["scenes"]
        self.words = json.load(open(os.path.join(project, "audio", "words.json")))
        self.cast_looks = json.load(open(os.path.join(project, "blender", "cast.json")))
        self.places = {}
        self.figures = {}
        self.needs = []
        self.on_screen = [set() for _ in self.scenes]
        self.where = {}  # cast member → the place they were last put in
        self.keep = {}   # prop name → the last scene it shows in (k.keep)
        self.sounds = [[] for _ in self.scenes]
        self.errors = {}
        self.light_keys = []
        self.impacts = []
        self.end = int(round(self.scenes[-1]["end"] * FPS)) + 1

    def place(self, location, kind):
        if location not in self.places:
            n = len(self.places)
            origin = (n * SPACING, 0.0, 0.0)
            self.places[location] = sets.BUILDERS[kind](location, origin)
        return self.places[location]

    def figure(self, name):
        if name not in self.figures:
            if name not in self.cast_looks:
                raise ValueError(f"{name} isn't in the cast ({', '.join(self.cast_looks)})")
            f = figure.cast(name, self.cast_looks[name], at=(0, 0, -50))
            self.figures[name] = f
        return self.figures[name]

    def mood_of(self, i, name):
        for c in self.scenes[i].get("cast", []):
            if c["name"] == name:
                return c["mood"]
        return "neutral"

    def set_light(self, preset, f, blend=0):
        if self.light_keys and self.light_keys[-1][0] == preset:
            return
        world.preset(preset, f, blend)
        self.light_keys.append((preset, f))

    def unshadow_outdoor_lamps(self):
        """Outdoors only the sun casts shadows. Each shadowed lamp redraws the whole place (the lawn's grass and all)
        into its own shadow maps every sample: the house's 13 porch, window and street lamps were ~70% of a frame
        (14.8 → 4.6 s, measured 2026-11-30) for shadows nobody sees against the sun. Lamps inside a room (its floor
        and ceiling) keep theirs: without them the office's ceiling lights blow the faces out to white."""
        rooms = []
        for loc in self.places:
            fl, ce = bpy.data.objects.get(f"{loc}_floor"), bpy.data.objects.get(f"{loc}_ceiling")
            if fl is not None and ce is not None:
                pts = [fl.matrix_world @ Vector(c) for c in fl.bound_box] + [ce.matrix_world @ Vector(c) for c in ce.bound_box]
                rooms.append((Vector([min(p[a] for p in pts) for a in range(3)]), Vector([max(p[a] for p in pts) for a in range(3)])))
        for o in bpy.data.objects:
            if o.type == "LIGHT" and o.data.type != "SUN":
                p = o.matrix_world.translation
                if not any(all(lo[a] - 0.2 <= p[a] <= hi[a] + 0.2 for a in range(3)) for lo, hi in rooms):
                    o.data.use_shadow = False

    def offstage(self, i, f0, f1):
        """Whoever this scene doesn't k.put leaves the set for it: left where their last scene put them, they stood in
        the next shot of that place behind or inside the people the line is about. Parked under the ground (the
        figure's own parts key their own visibility), then back where they were for their next scene."""
        for name, fig in self.figures.items():
            if name in self.on_screen[i]:
                continue
            r = fig.root
            for fc in geo.fcurves(r):  # a pose's hop that spills into this scene
                if fc.data_path == "location":
                    for kp in reversed(list(fc.keyframe_points)):
                        if f0 - 0.5 < kp.co[0] < f1 - 0.5:
                            fc.keyframe_points.remove(kp)
            was = Vector([geo.value_at(r, "location", f0 - 1, a) for a in range(3)])
            geo.key(r, "location", tuple(was), f0 - 1, "CONSTANT")
            geo.key(r, "location", (was.x, was.y, -50.0), f0, "CONSTANT")
            geo.key(r, "location", (was.x, was.y, -50.0), f1 - 1, "CONSTANT")
            if not any(kp.co[0] >= f1 - 0.5 for fc in geo.fcurves(r) if fc.data_path == "location" for kp in fc.keyframe_points):
                geo.key(r, "location", tuple(was), f1, "CONSTANT")

    def run(self):
        samples, scale = {"render": (16, 100), "still": (32, 100), "preview": (4, 40)}.get(self.mode, (4, 25))
        sc = world.setup(samples=samples, scale=scale)
        sc.frame_start, sc.frame_end = 1, self.end
        grade.finish()
        world.moon()
        self.cam = kcamera.Camera(sc)
        cast = list(self.cast_looks)
        for i, s in enumerate(self.scenes):
            if self.only is not None and i not in self.only:
                continue
            path = os.path.join(self.dir, "draw", f"scene-{i + 1:02d}.py")
            k = Scene(self, i, s)
            k.light()
            if not os.path.exists(path):
                self.errors[i] = "no scene file"
                continue
            src = open(path).read()
            bad = safety.check(src, cast)
            if bad:
                self.errors[i] = "unsafe: " + "; ".join(bad[:3])
                continue
            g = {"__builtins__": SAFE_BUILTINS, "__name__": f"scene{i + 1}"}
            before = set(bpy.data.objects)
            try:
                exec(compile(src, path, "exec"), g)  # checked above: kit, math and random only
                got = g["scene"](k)
                self.sounds[i] = [x for x in (got or []) if isinstance(x, dict) and "id" in x]
            except Exception as e:  # a broken scene is reported and redrawn, never stops the others
                tb = traceback.extract_tb(e.__traceback__)
                line = next((t.lineno for t in reversed(tb) if t.filename == path), "?")
                self.errors[i] = f"line {line}: {type(e).__name__}: {e}"[:400]
            own_props(set(bpy.data.objects) - before, k.f0, k.f1, {n: int(round(self.scenes[j]["end"] * FPS)) + 1 for n, j in self.keep.items()})
            self.offstage(i, k.f0, k.f1)
        for fig in self.figures.values():  # after every pose and look: breathing, sway, blinks on top
            fig.alive(self.end)
        self.unshadow_outdoor_lamps()
        fit_camera(self, sc)  # once everyone and everything is where it will be, before any shake
        cull_sightlines(self, sc)  # then whatever still stands between the lens and the cast goes, for those frames
        for f, strength in self.impacts:  # after all camera keys exist
            fx.shake(self.cam.ob, f, strength)
        # smoke, steam, dust and fire: simulated once everything that moves is in place
        fx.CACHE_DIR = os.path.join(self.dir, "blender", "cache")
        for dom in fx._sims:
            dom.modifiers["fluid"].domain_settings.cache_directory = os.path.join(fx.CACHE_DIR, dom.name)
        fx.bake_sims(lambda l: print(l, flush=True))
        return sc


def fit_camera(b, sc, margin=0.07, min_lens=14.0, passes=3):
    """The camera fits what each line names: for every landing beat, everything its scene k.need()s on a word during
    that beat (and the beat's own subject) must be in the picture. If something falls outside, the whole beat
    (its landing, hold and drift keys) turns towards it and widens the lens just enough (not wider than min_lens),
    the same for every key so the move stays smooth and the hold stays still. Scenes are written blind; this is what
    keeps a person 3 cm past the edge from failing the checks."""
    from bpy_extras.object_utils import world_to_camera_view
    from mathutils import Euler, Matrix
    cam = b.cam.ob
    lands = sorted(lf for _, lf in b.cam.lands)
    if not lands:
        return
    cuts = sorted(b.cam.cuts)
    r = sc.render
    aspect = r.resolution_x / r.resolution_y

    def beat_of(i, f):
        """The beat a word at frame f belongs to: the one holding then, or (said while the camera travels) the one it
        is travelling to. Grouped by landing alone, a word said on the way to the second beat turned the first."""
        mine = sorted((lf, end) for k, lf, end in b.cam.beats if k == i)
        for lf, end in mine:
            if lf <= f < end:
                return lf
        after = [lf for lf, _ in mine if lf > f]
        return after[0] if after else (mine[-1][0] if mine else None)

    def keys_of(lf):
        """The camera keys that hold this beat's pose: from its landing to the next landing or cut."""
        hi = min([x for x in lands if x > lf] + [c for c in cuts if c > lf] + [b.end + 1])
        # the first beat after a cut also owns the cut's approach key: the words right after a cut see that pose
        lo = max([c for c in cuts if c <= lf and not any(c <= x < lf for x in lands)], default=lf)
        frames = set()
        for fc in geo.fcurves(cam) + geo.fcurves(cam.data):
            if fc.data_path in ("rotation_euler", "lens"):
                frames |= {round(kp.co[0]) for kp in fc.keyframe_points if lo <= round(kp.co[0]) < hi}
        return sorted(frames)

    def shift(fc, f, fn):
        for kp in fc.keyframe_points:
            if round(kp.co[0]) == f:
                new = fn(kp.co[1])
                dv = new - kp.co[1]
                kp.co[1] = new
                kp.handle_left[1] += dv
                kp.handle_right[1] += dv
        fc.update()

    for _ in range(passes):
        groups = {}
        for i, thing, f, _word in b.needs:
            if isinstance(thing, str):
                thing = bpy.data.objects.get(thing)
                if thing is None:
                    continue
            lf = beat_of(i, f)
            if lf is not None:
                groups.setdefault(lf, []).append((thing, f))
        changed = False
        for lf, items in groups.items():
            pts = []
            for thing, f in items + [(b.cam.aims[lf], lf)] if lf in b.cam.aims else items:
                sc.frame_set(f)
                world_pts = [Vector(p) for p in _points(thing)]
                if f < lf:  # said while the camera travels here: fit it to where the camera lands, not mid-flight
                    sc.frame_set(lf)
                for p in world_pts:
                    v = world_to_camera_view(sc, cam, p)
                    # behind the camera, or so far off (a point level with the lens) that only a new shot would show
                    # it: a small turn can't fix those, and chasing them swung whole shots round by 90 degrees
                    if v.z > 0.3 and -1.0 < v.x < 2.0 and -1.0 < v.y < 2.0:
                        pts.append((v.x, v.y))
            if not pts:
                continue
            xs, ys = [p[0] for p in pts], [p[1] for p in pts]
            if min(xs) >= margin and max(xs) <= 1 - margin and min(ys) >= margin and max(ys) <= 1 - margin:
                continue
            sc.frame_set(lf)
            lens = cam.data.lens
            # zoom out (about the centre) until the spread fits, then turn just enough to bring it all inside
            s = max(1.0, (max(xs) - min(xs)) / (1 - 2 * margin), (max(ys) - min(ys)) / (1 - 2 * margin))
            new_lens = max(min_lens, lens / s)
            s = lens / new_lens
            zx = [0.5 + (x - 0.5) / s for x in xs]
            zy = [0.5 + (y - 0.5) / s for y in ys]
            def need(lo, hi):
                return lo - margin if lo < margin else (hi - (1 - margin) if hi > 1 - margin else 0.0)
            dx, dy = need(min(zx), max(zx)), need(min(zy), max(zy))
            tan_v = (kcamera.SENSOR / 2) / new_lens
            cap = math.radians(20)  # a nudge, never a new shot
            ax = max(-cap, min(cap, math.atan(2 * dx * tan_v * aspect)))
            ay = max(-cap, min(cap, math.atan(2 * dy * tan_v)))
            turn = Matrix.Rotation(-ax, 3, "Y") @ Matrix.Rotation(ay, 3, "X")
            rot = [fc for fc in geo.fcurves(cam) if fc.data_path == "rotation_euler"]
            lfc = [fc for fc in geo.fcurves(cam.data) if fc.data_path == "lens"]
            for kf in keys_of(lf):
                old = Euler([next((kp.co[1] for kp in fc.keyframe_points if round(kp.co[0]) == kf), fc.evaluate(kf)) for fc in sorted(rot, key=lambda c: c.array_index)], "XYZ")
                new = (old.to_matrix() @ turn).to_euler("XYZ", old)
                for fc in rot:
                    shift(fc, kf, lambda v, a=fc.array_index: new[a])
                for fc in lfc:
                    shift(fc, kf, lambda v: v / s)
            changed = True
        if not changed:
            break


NEVER_CULL = ("floor", "ground", "ceiling", "lawn", "street", "sidewalk", "road", "terrain", "grass", "sky", "field_")


def _glass(ob):
    """See-through: a window pane, glass, anything with transmission."""
    m = ob.active_material
    if any(w in ob.name.lower() for w in ("glass", "pane", "window_")):
        return True
    if m is not None and m.use_nodes:
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        tr = bsdf.inputs.get("Transmission Weight") if bsdf else None
        return bool(tr is not None and not tr.is_linked and tr.default_value > 0.5)
    return False


def cull_sightlines(b, sc, every=2, pad=3, near=1.2, biggest=2.5, small=1.6):
    """Sight-line culling (the idea of claude-animated-shorts' build.ts, MIT): every few frames, rays go from the lens
    to each visible cast member's head and to the shot's subject; anything solid in between (a cabinet door, a dugout
    roof, a stack of cups, a prop the camera ended up inside) is hidden for those frames. A piece of a model hides
    with its whole model. Only clutter right at the lens goes (within `near` metres, nothing bigger than `biggest`):
    a desk or a wall further off means the shot is wrong, not the set. Floors, the sky, the cast, what a line names
    (k.need) and what someone holds never go."""
    from bpy_extras.object_utils import world_to_camera_view
    cam = b.cam.ob
    lands = sorted(lf for _, lf in b.cam.lands)
    blocked = {}  # unit (the object, or its model's empty) → frames it stood in the way
    keep = set()
    for _i, thing, _f, _w in b.needs:
        ob = bpy.data.objects.get(thing) if isinstance(thing, str) else thing
        if hasattr(ob, "children_recursive") and hasattr(ob, "name") and not hasattr(thing, "head_world"):
            while ob.parent is not None and ob.parent.type in {"EMPTY", "MESH"} and not any(c.name == "cast" for c in ob.parent.users_collection):
                ob = ob.parent  # the whole model the named thing belongs to (the newspaper, not just its headline)
            keep |= {ob.name} | {c.name for c in ob.children_recursive}

    def size(u):
        pts = [o.matrix_world @ Vector(c) for o in [u] + list(u.children_recursive) if o.type in {"MESH", "CURVE", "FONT"} for c in o.bound_box]
        return max((max(p[a] for p in pts) - min(p[a] for p in pts)) for a in range(3)) if pts else 0.0

    def unit(ob):
        p = ob.parent
        return p if p is not None and p.type == "EMPTY" and not any(c.name == "cast" for c in p.users_collection) and len(p.children_recursive) <= 60 else ob

    for f in range(1, b.end + 1, every):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        o = cam.matrix_world.translation.copy()
        targets = [fig.head_world() for fig in b.figures.values() if not fig.root.hide_render]
        lf = max([x for x in lands if x <= f], default=None)
        if lf in b.cam.aims:
            targets.append(b.cam.aims[lf])
        for t in targets:
            v = world_to_camera_view(sc, cam, t)
            if not (v.z > 0 and -0.05 < v.x < 1.05 and -0.05 < v.y < 1.05):
                continue  # not in this picture: nothing to clear for it
            d = t - o
            far = d.length - 0.35  # stop short of the target's own surface
            d.normalize()
            start, gone = o.copy(), 0.0
            for _ in range(6):
                hit, loc, n, _i, ob, _m = sc.ray_cast(dg, start, d, distance=far - gone)
                if not hit or ob is None:
                    break
                gone += (loc - start).length + 0.01
                start = loc + d * 0.01
                m = ob.active_material
                cast = any(c.name == "cast" for c in ob.users_collection)
                see_through = (m is not None and m.use_backface_culling and n.dot(d) > 0) or ob.name.startswith(("gas_", "haze", "smoke", "rain", "puff", "sparkle")) or _glass(ob)
                u = unit(ob)
                if gone > near and size(u) > small:
                    break  # a big thing further off (a desk, a wall): framing's job, not the culler's
                x, held = ob.parent, False  # in someone's hand: parented (up the chain) to a cast member
                while x is not None and not held:
                    held = any(c.name == "cast" for c in x.users_collection)
                    x = x.parent
                if cast or see_through or held or ob.name in keep or any(w in ob.name.lower() for w in NEVER_CULL):
                    continue
                if u.name in keep or size(u) > biggest:
                    continue
                blocked.setdefault(u, set()).add(f)
    for u, frames in blocked.items():
        obs = [u] + [c for c in u.children_recursive if c.type in {"MESH", "CURVE", "FONT"}]
        spans, fs = [], sorted(frames)
        for f in fs:  # frames in the way, joined across the sampling gaps, padded
            if spans and f - spans[-1][1] <= every * 3:
                spans[-1][1] = f
            else:
                spans.append([f, f])
        for ob in obs:
            for a, z in spans:
                a, z = max(1, a - pad), z + pad
                was = {fr: _hidden_at(ob, fr) for fr in (a - 1, z + 1)}
                for fr, hide in ((a - 1, was[a - 1]), (a, True), (z, True), (z + 1, was[z + 1])):
                    for attr in ("hide_render", "hide_viewport"):
                        setattr(ob, attr, hide)
                        ob.keyframe_insert(attr, frame=max(0, fr))
            for c in geo.fcurves(ob):
                if c.data_path in ("hide_render", "hide_viewport"):
                    for kp in c.keyframe_points:
                        kp.interpolation = "CONSTANT"
    if blocked:
        print("CULLED " + ", ".join(f"{u.name} ({len(fs)})" for u, fs in sorted(blocked.items(), key=lambda x: -len(x[1]))[:20]), flush=True)


def _hidden_at(ob, f):
    """Whether ob is hidden at frame f (its keyed visibility, or as it is when it has none)."""
    for c in geo.fcurves(ob):
        if c.data_path == "hide_render":
            return bool(c.evaluate(f) > 0.5)
    return bool(ob.hide_render)


def own_props(new, f0, f1, until={}):
    """What a scene file made (its props, papers, signs, lights) shows only during that scene: scenes in one place are
    built together, so scene 11's safe would otherwise stand in scene 4's shot and every scene's contract pile up on
    the desk. The cast (made on first use) stays. A prop that keys its own visibility keeps those keys inside."""
    for o in new:
        if o.name not in bpy.data.objects or any(c.name in ("cast", "library") for c in o.users_collection):
            continue
        if o.name.startswith(("gas_dom", "gas_src")):  # a smoke simulation can't bake hidden; empty, it shows nothing
            continue
        fc = o.animation_data and o.animation_data.action and any(c.data_path == "hide_render" for c in geo.fcurves(o))
        end = until.get(o.name, f1)
        keys = [(f0 - 1, True), (end, True)] if fc else [(f0 - 1, True), (f0, False), (end, True)]
        for f, hide in keys:
            for attr in ("hide_render", "hide_viewport"):
                setattr(o, attr, hide)
                o.keyframe_insert(attr, frame=max(0, f))
        for c in geo.fcurves(o):
            if c.data_path in ("hide_render", "hide_viewport"):
                for kp in c.keyframe_points:
                    kp.interpolation = "CONSTANT"


SAFE_BUILTINS = {n: getattr(__builtins__, n) if hasattr(__builtins__, n) else __builtins__[n] for n in (
    "abs", "all", "any", "bool", "dict", "enumerate", "float", "int", "isinstance", "len", "list", "max", "min", "print",
    "range", "reversed", "round", "set", "sorted", "str", "sum", "tuple", "zip", "map", "filter", "ValueError", "Exception",
    "__build_class__", "__import__")}


def _guarded_import(name, globals=None, locals=None, fromlist=(), level=0):
    if name.split(".")[0] not in safety.ALLOWED_IMPORTS or level:
        raise ImportError(f"{name} is not available in a scene")
    return __import__(name, globals, locals, fromlist, level)


SAFE_BUILTINS["__import__"] = _guarded_import


# --- checks ------------------------------------------------------------------------------------------------------

def _in_view(sc, cam, p, margin=0.04):
    from bpy_extras.object_utils import world_to_camera_view
    v = world_to_camera_view(sc, cam, Vector(p))
    return v.z > 0 and margin < v.x < 1 - margin and margin < v.y < 1 - margin, v


def _points(thing):
    if isinstance(thing, (tuple, list, Vector)):  # scenes also pass a bare world point to k.need
        return [Vector(thing)]
    if hasattr(thing, "head_world"):  # the face and the body: half a person cut off by the frame isn't "in frame"
        body = geo.bbox(thing.torso)
        return [thing.head_world(), sum(body, Vector()) / len(body)]
    obs = [thing] + list(getattr(thing, "children_recursive", []))
    pts = [o.matrix_world @ Vector(c) for o in obs if o.type in {"MESH", "CURVE", "FONT"} for c in o.bound_box]
    return [sum(pts, Vector()) / len(pts)] if pts else [thing.matrix_world.translation.copy()]


def _blocked(sc, cam, p, thing):
    """Is something solid between the camera and point p (not the thing itself)?"""
    deps = bpy.context.evaluated_depsgraph_get()
    o = cam.matrix_world.translation
    d = Vector(p) - o
    hit, loc, n, _i, ob, _m = sc.ray_cast(deps, o, d.normalized(), distance=d.length - 0.35)
    if not hit or ob is None:
        return None
    m = ob.active_material
    if ob.name.startswith("gas_") or (m is not None and m.use_backface_culling and n.dot(d) > 0) or _glass(ob):
        return None  # a smoke simulation's box, or a fourth wall seen from behind: the camera sees through both
    own = {thing.name} if thing is not None and hasattr(thing, "name") else set()
    if hasattr(thing, "root"):
        own = {c.name for c in thing.root.children_recursive} | {thing.root.name}
    if ob.name in own or ob.name.startswith(("haze", "smoke", "rain")) or "grass" in ob.name or "leaves" in ob.name:
        return None
    return ob.name


def _held(ob):
    """Is ob in someone's hand (parented, up the chain, to a cast member)? It is part of them in the picture."""
    x = ob.parent if ob is not None else None
    while x is not None:
        if any(c.name == "cast" for c in x.users_collection):
            return True
        x = x.parent
    return False


def checks(b, sc):
    cam = b.cam.ob
    out = {i: [] for i in range(len(b.scenes))}
    for i, e in b.errors.items():
        out[i].append(f"the scene didn't build: {e}")
    # every named thing on screen on its word, nothing solid in front of a face
    for i, thing, f, word in b.needs:
        if isinstance(thing, str):  # an object's name
            if thing not in bpy.data.objects:
                out[i].append(f"k.need(\"{thing}\"): there's no object with that name")
                continue
            thing = bpy.data.objects[thing]
        sc.frame_set(f)
        for k, p in enumerate(_points(thing)):
            ok, v = _in_view(sc, cam, p)
            label = getattr(thing, "name", "it")
            if not ok:
                out[i].append(f"{label} is out of frame on \"{word or f'frame {f}'}\" (x {v.x:.2f}, y {v.y:.2f}; it must be inside 0.04–0.96)")
            elif hasattr(thing, "head_world") and k == 0:  # the face (a body behind a desk is normal)
                blk = _blocked(sc, cam, p, thing)
                if blk:
                    out[i].append(f"{label}'s face is hidden behind {blk} on \"{word}\"")
    # the whole camera path, not only the landing words (a shot that is fine on its word can still sit inside a
    # cabinet, leave the room or lose its subject while it holds and drifts): every 3rd frame from each beat's landing
    # to its end, the camera is inside the room it shoots (indoors), not inside a solid, and the beat's subject is in
    # the picture with nothing solid in front of it (what someone holds is part of them). The travel between beats
    # is free to pass things: it lasts a few frames.
    from bpy_extras.object_utils import world_to_camera_view
    for i, s in enumerate(b.scenes):
        if b.only is not None and i not in b.only:
            continue
        room = Scene(b, i, s).room()
        bad = {}
        for _k, lf, end in [x for x in b.cam.beats if x[0] == i]:
            aim = b.cam.aims.get(lf)
            if aim is None:
                continue
            indoors = room is not None and all(room[0][a] <= aim[a] <= room[1][a] for a in range(3))
            sc.frame_set(lf)
            v = world_to_camera_view(sc, cam, aim)
            if v.z > 0 and not (0.22 < v.x < 0.78 and 0.2 < v.y < 0.85):
                out[i].append(f"on its landing (frame {lf}) the shot's subject sits at the edge of the picture (x {v.x:.2f}, y {v.y:.2f}); centre it")
            for f in range(lf, end, 3):
                sc.frame_set(f)
                p = cam.matrix_world.translation.copy()
                if indoors and not all(room[0][a] - 0.05 <= p[a] <= room[1][a] + 0.05 for a in range(3)):
                    bad.setdefault("the camera leaves the room and shows the set from outside", []).append(f)
                elif kcamera.Camera._inside_something(p, reach=1.5):
                    bad.setdefault("the camera is inside a piece of the set (the picture is a wall of one colour)", []).append(f)
                else:
                    v = world_to_camera_view(sc, cam, aim)
                    if not (v.z > 0 and 0.08 < v.x < 0.92 and 0.06 < v.y < 0.94):
                        bad.setdefault("the shot's subject drifts out of the picture", []).append(f)
                    else:
                        blk = _blocked(sc, cam, aim, None)
                        if blk and not _held(bpy.data.objects.get(blk)):
                            bad.setdefault(f"{blk} stands between the camera and the shot's subject", []).append(f)
        for why, fs in bad.items():
            if len(fs) >= 2:  # one sampled frame can be a pass-by; two (6+ frames) is a visible problem
                out[i].append(f"{why} (frames {fs[0]}-{fs[-1]}); frame it from a clear side or move the people")
    # the cast named in scenes.json must be placed in that scene and seen
    for i, s in enumerate(b.scenes):
        for c in s.get("cast", []):
            if c["name"] not in b.on_screen[i]:
                out[i].append(f"{c['name']} is in this scene's cast but the scene never puts them (k.put)")
    # a face within the first second
    sc.frame_set(min(30, b.end))
    faces = [f for f in b.figures.values() if _in_view(sc, cam, f.head_world())[0]]
    if not faces:
        out[0].append("no face is on screen by 1 second")
    # the camera is still on each landing word, and only cuts where the place changes
    loc_starts = {int(round(s["start"] * FPS)) + 1 for k_, s in enumerate(b.scenes) if k_ == 0 or s["location"] != b.scenes[k_ - 1]["location"]}
    for i, lf in b.cam.lands:
        if any(f - 2 <= lf <= f + 24 for f, _s in b.impacts):
            continue  # an impact's shake on purpose (fx.shake), not a camera still travelling
        sc.frame_set(lf)
        a = cam.matrix_world.translation.copy()
        sc.frame_set(min([lf + 3] + [c - 1 for c in b.cam.cuts if lf < c <= lf + 3]))  # a hold may end in a cut
        if (cam.matrix_world.translation - a).length > 0.03:
            out[i].append("the camera is still moving on its landing word; it must arrive and hold still")
    for f in b.cam.cuts:
        if f not in loc_starts and f not in b.cam.restaged and f > 1:
            i = next((k_ for k_, s in enumerate(b.scenes) if int(round(s["start"] * FPS)) + 1 <= f <= int(round(s["end"] * FPS)) + 1), 0)
            out[i].append(f"a hard camera cut at frame {f} inside one place; travel there instead")
    # no two people standing inside each other
    for i, s in enumerate(b.scenes):
        a0, a1 = int(round(s["start"] * FPS)) + 1, int(round(s["end"] * FPS)) + 1
        for f in range(a0 + 3, a1 - 2, 6):
            sc.frame_set(f)
            names = sorted(b.on_screen[i])
            boxes = {n: geo.bbox(b.figures[n].torso) for n in names}
            for x in range(len(names)):
                for y in range(x + 1, len(names)):
                    p, q = boxes[names[x]], boxes[names[y]]
                    lo = [max(min(v[a] for v in p), min(v[a] for v in q)) for a in range(3)]
                    hi = [min(max(v[a] for v in p), max(v[a] for v in q)) for a in range(3)]
                    if all(hi[a] - lo[a] > 0.03 for a in range(3)):
                        msg = f"{names[x]} and {names[y]} stand inside each other; give each their own spot (about 0.7 m apart)"
                        if msg not in out[i]:
                            out[i].append(msg)
    # no body inside a counter, trunk or car
    for i, s in enumerate(b.scenes):
        sc.frame_set((int(round(s["start"] * FPS)) + int(round(s["end"] * FPS))) // 2 + 1)
        place = b.places.get(s["location"])
        if not place:
            continue
        for name in b.on_screen[i]:
            fig = b.figures[name]
            body = geo.bbox(fig.torso)
            for solid in getattr(place, "solids", []):
                sb = geo.bbox(solid)
                lo = [max(min(p[a] for p in body), min(q[a] for q in sb)) for a in range(3)]
                hi = [min(max(p[a] for p in body), max(q[a] for q in sb)) for a in range(3)]
                if all(hi[a] - lo[a] > 0.04 for a in range(3)):
                    out[i].append(f"{name}'s body is inside {solid.name}; stand them in front of it or behind it")
    return {str(i + 1): v for i, v in out.items() if v}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    project, mode = argv[0], argv[1]
    part = [int(x) for x in argv[2].split("-")] if len(argv) > 2 and argv[2] else None  # scene numbers a-b
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    if mode in ("preview", "open"):
        nature.WIND = False
    t0 = time.time()
    b = Build(project, mode, only=set(range(part[0] - 1, part[1])) if part else None)
    sc = b.run()
    print(f"BUILT {time.time() - t0:.1f}s, {len(b.places)} places, {len(b.figures)} cast", flush=True)
    os.makedirs(os.path.join(project, "blender"), exist_ok=True)
    if mode == "check":  # the whole Short's sounds, credits and cuts (a render part only knows its own)
        bake = {"sounds": b.sounds, "models": sorted(props.USED), "end_frame": b.end, "cuts": b.cam.cuts}
        json.dump(bake, open(os.path.join(project, "blender", "bake.json"), "w"), indent=1)
    if mode == "check":
        res = checks(b, sc)
        json.dump(res, open(os.path.join(project, "blender", "checks.json"), "w"), indent=1)
        print(f"CHECKS {sum(len(v) for v in res.values())} problems in {len(res)} scenes", flush=True)
    elif mode == "open":
        if part:
            sc.frame_start = int(round(b.scenes[part[0] - 1]["start"] * FPS)) + 1
            sc.frame_end = int(round(b.scenes[part[1] - 1]["end"] * FPS)) + 1
        sc.frame_set(sc.frame_start)
        voice = os.path.join(project, "audio", "scene-00.mp3")  # story Shorts are one voice take from frame 1
        if os.path.exists(voice):
            sc.sequence_editor_create().strips.new_sound("voice", voice, 1, 1)
        sc.sync_mode = "AUDIO_SYNC"  # playback drops frames to stay with the voice
        # the fastest preview: solid view, and a light EEVEE viewport for when Z → Material Preview / Rendered is picked
        sc.eevee.taa_samples = 1
        sc.eevee.volumetric_tile_size = "16"
        sc.render.preview_pixel_size = "4"
        sc.render.use_simplify = True
        sc.render.simplify_subdivision = 0
        for win in bpy.context.window_manager.windows:
            for area in win.screen.areas:
                if area.type == "VIEW_3D":
                    v = area.spaces.active
                    v.region_3d.view_perspective = "CAMERA"
                    v.shading.type = "SOLID"
                    v.shading.color_type = "TEXTURE"  # the models' own pictures instead of plain grey
                    v.shading.use_scene_lights = v.shading.use_scene_world = True
                    region = next(r for r in area.regions if r.type == "WINDOW")
                    with bpy.context.temp_override(window=win, area=area, region=region):
                        bpy.ops.view3d.view_center_camera()  # the 9:16 frame fills the view's height
        sc.camera.data.show_passepartout = True
        sc.camera.data.passepartout_alpha = 1.0  # black outside the Short's frame: only what the video shows
    elif mode == "still":
        out = os.path.join(project, "blender", "stills")
        os.makedirs(out, exist_ok=True)
        sc.render.image_settings.file_format = "PNG"
        for i in sorted(b.only if b.only is not None else range(len(b.scenes))):
            k = Scene(b, i, b.scenes[i])
            for tag, f in (("a-start", k.f0), ("b-land", k.at(b.scenes[i]["camera"]["land"])), ("c-end", k.f1 - 1)):
                sc.frame_set(f)
                sc.render.filepath = os.path.join(out, f"scene-{i + 1:02d}-{tag}.png")
                bpy.ops.render.render(write_still=True)
        print(f"STILLS {time.time() - t0:.0f}s", flush=True)
    elif mode in ("render", "preview"):
        r = sc.render
        r.image_settings.media_type = "VIDEO"
        r.image_settings.file_format = "FFMPEG"
        r.ffmpeg.format = "MPEG4"
        r.ffmpeg.codec = "H264"
        r.ffmpeg.constant_rate_factor = "HIGH"
        r.filepath = os.path.join(project, "blender.mp4")
        sc.frame_start, sc.frame_end = 1, b.end
        if part:  # this part's frames: its first scene's first frame up to the next part's first frame
            nxt = b.scenes[part[1]]["start"] if part[1] < len(b.scenes) else None
            sc.frame_start = int(round(b.scenes[part[0] - 1]["start"] * FPS)) + 1
            sc.frame_end = int(round(nxt * FPS)) if nxt is not None else b.end
            sub = "preview" if mode == "preview" else "parts"
            os.makedirs(os.path.join(project, "blender", sub), exist_ok=True)
            r.filepath = os.path.join(project, "blender", sub, f"part-{part[0]:02d}.partial.mp4")  # renamed when done
        if mode == "preview":  # every second frame, played at 15 fps: same timing, half the frames
            sc.frame_step = 2
            r.fps = 15
        bpy.ops.render.render(animation=True)
        print(f"RENDERED {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
