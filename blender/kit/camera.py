# The camera language of the Blender Shorts (Ricks Clips grammar): one camera that TRAVELS from moment to moment inside
# a place (eases in, lands and holds still on the key word, then keeps drifting), and only hard-cuts when the story
# changes place. Wide lenses close to the cast. No whips, slides or wipes.
import math
import bpy
from mathutils import Vector
from . import geo

# How much of the subject fills the frame's height (metres) for each framing.
FRAMING = {"extreme_close": 0.5, "close": 0.95, "medium": 1.7, "full": 2.6, "wide": 6.5, "establish": 18.0}
SENSOR = 24.0
HOLD = 4  # frames the camera stays still after landing, then it keeps drifting (never a parked camera)


class Camera:
    def __init__(self, scene):
        d = bpy.data.cameras.new("cam")
        d.sensor_fit = "VERTICAL"
        d.sensor_height = SENSOR
        d.clip_start = 0.05
        d.clip_end = 3000
        d.lens = 24
        d.dof.use_dof = True
        d.dof.aperture_fstop = 4.0
        self.ob = geo.obj("cam", d, coll="camera")
        scene.camera = self.ob
        self.location = None  # the set the camera is in, for travel vs cut
        self.last = None      # (pos, target, lens, frame)
        self.cuts = []        # frames where the camera cuts (checks: only at location changes or a restage)
        self.restaged = []    # cuts inside a place because a scene moved the cast (a jump of the people, not a glitch)
        self.lands = []       # (scene index, frame) the camera must be still on
        self.aims = {}        # landing frame → the point that beat frames (the fit pass keeps it in the picture)
        self.beats = []       # (scene index, landing frame, end frame): the frames each beat holds its subject
        self.room = None      # (lo, hi) corners of the indoor room this shot is in: the camera never leaves it

    # -- keys -------------------------------------------------------------------------------------------------------
    def _key(self, pos, target, lens, f, interp="BEZIER"):
        ob = self.ob
        pos = self._in_room(Vector(target), Vector(pos))  # approach and drift poses stay in the room too
        ob.location = pos
        ob.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        if self.last:  # keep the rotation continuous (no 360° spins between keys)
            prev = self.last[3]
            prev_rot = [geo.value_at(ob, "rotation_euler", prev, i) for i in range(3)]
            rot = list(ob.rotation_euler)
            for i in range(3):
                while rot[i] - prev_rot[i] > math.pi:
                    rot[i] -= 2 * math.pi
                while rot[i] - prev_rot[i] < -math.pi:
                    rot[i] += 2 * math.pi
            ob.rotation_euler = rot
        ob.data.lens = lens
        ob.data.dof.focus_distance = (Vector(target) - Vector(pos)).length
        for path, data in (("location", ob), ("rotation_euler", ob)):
            data.keyframe_insert(path, frame=f)
        ob.data.keyframe_insert("lens", frame=f)
        ob.data.dof.keyframe_insert("focus_distance", frame=f)
        for fc in geo.fcurves(ob) + geo.fcurves(ob.data):
            for kp in fc.keyframe_points:
                if abs(kp.co[0] - f) < 0.01:
                    kp.interpolation = interp
                    if interp == "BEZIER":
                        kp.easing = "EASE_IN_OUT"
        self.last = (Vector(pos), Vector(target), lens, f)

    # -- framing ----------------------------------------------------------------------------------------------------
    @staticmethod
    def target_of(subject, part="face"):
        """A point to look at: a Figure (its face, chest or whole body), an object (its middle) or a point."""
        if hasattr(subject, "head_world"):
            bpy.context.view_layer.update()
            h = subject.head_world()
            return h if part == "face" else h - Vector((0, 0, 0.35 if part == "chest" else 0.7))
        if hasattr(subject, "matrix_world"):
            bpy.context.view_layer.update()
            obs = [subject] + list(subject.children_recursive)
            pts = [o.matrix_world @ Vector(c) for o in obs if o.type in {"MESH", "CURVE", "FONT"} for c in o.bound_box]
            if pts:
                return sum(pts, Vector()) / len(pts)
            return subject.matrix_world.translation.copy()
        return Vector(subject)

    @staticmethod
    def facing_of(subject):
        """The direction a subject faces (its -Y), flat on the ground; world -Y for a point."""
        ob = getattr(subject, "root", subject)
        if hasattr(ob, "matrix_world"):
            bpy.context.view_layer.update()
            d = ob.matrix_world.to_3x3() @ Vector((0, -1, 0))
            d.z = 0
            if d.length > 1e-6:
                return d.normalized()
        return Vector((0, -1, 0))

    @staticmethod
    def width_of(subject, tgt, h, side):
        """How wide (metres, across the view along `side`) the parts of `subject` inside the framed band are: the
        meshes lying wholly within h/2 of the target's height (a close-up fits the hat and beard, not the arms below).
        0 for a point."""
        ob = getattr(subject, "root", subject)
        if not hasattr(ob, "matrix_world"):
            return 0.0
        bpy.context.view_layer.update()
        xs = []
        for o in [ob] + list(ob.children_recursive):
            if o.type not in {"MESH", "CURVE", "FONT"}:
                continue
            pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
            if min(p.z for p in pts) >= tgt.z - h / 2 and max(p.z for p in pts) <= tgt.z + h / 2:
                xs += [(p - tgt).dot(side) for p in pts]
        return (max(xs) - min(xs)) if xs else 0.0

    def frame(self, subject, framing="medium", yaw=0.0, pitch=4.0, lens=24.0, height=None, part=None):
        """The camera position and target that frame `subject`. yaw: degrees round the subject from straight in front
        of its face (+ = towards its left); pitch: degrees the camera looks down (negative = low angle looking up)."""
        part = part or ("face" if framing in ("extreme_close", "close") else "chest" if framing == "medium" else "body")
        tgt = self.target_of(subject, part)
        h = FRAMING[framing]
        fwd = self.facing_of(subject)
        a = math.radians(yaw)
        d = Vector((fwd.x * math.cos(a) - fwd.y * math.sin(a), fwd.x * math.sin(a) + fwd.y * math.cos(a), 0))
        # the Short is 9:16, narrower than tall: back off until the subject's width (hat brim, beard, arms) fits too
        r = bpy.context.scene.render
        h = max(h, self.width_of(subject, tgt, h, Vector((-d.y, d.x, 0))) * 1.15 * r.resolution_y / r.resolution_x)
        dist = h * lens / SENSOR
        p = math.radians(pitch)
        pos = tgt + d * dist * math.cos(p) + Vector((0, 0, dist * math.sin(p)))
        if height is not None:
            pos.z = height
        pos.z = max(pos.z, 0.25)
        return pos, tgt

    # -- the shot ---------------------------------------------------------------------------------------------------
    def shot(self, location, subject, start, land, end, framing="medium", yaw=0.0, pitch=4.0, move="push", lens=24.0, over=None, scene_index=None, cut=False, room=None, at=None):
        """One camera beat: from `start` the camera travels (same location) or cuts (new location, or `cut`: the cast
        was moved) to frame `subject`, lands still at frame `land`, holds, then drifts with `move` until `end`.
        room: the indoor room's (lo, hi) corners, which the camera never leaves."""
        self.room = room
        # aim where the subject is at the landing (people are moved between scenes): evaluate the scene at that frame
        bpy.context.scene.frame_set(max(land, start + 1))
        if move == "low":
            pitch = min(pitch, -12.0)
        if at is not None:
            # the director's mark: the camera stands exactly here and frames the subject (the lens sets the framing)
            part = "face" if framing in ("extreme_close", "close") else "chest" if framing == "medium" else "body"
            tgt = self.target_of(subject, part)
            pos = Vector(at)
            h = FRAMING[framing] if isinstance(framing, str) else float(framing)  # or the picture's height in metres
            lens = max(14.0, min(85.0, SENSOR * (pos - tgt).length / h))
        elif move == "pov" and hasattr(subject, "head_world"):
            eye = subject.head_world() + self.facing_of(subject) * -0.25
            pos, tgt = eye, eye + self.facing_of(subject) * 5
        elif move == "over_shoulder" and over is not None and not hasattr(subject, "head_world"):
            pos, tgt = self.frame(over, framing, yaw, pitch, lens)  # onto a prop: the person using it (it is in their hands)
        elif move == "over_shoulder" and over is not None:
            # a three-quarter two-shot, not a shoulder: at our figures' size a head 1.5 m from the lens fills most
            # of the 9:16 picture. Both faces, side by side, from the subject's front turned away from the other one.
            a, c = self.target_of(subject, "face"), self.target_of(over, "face")
            tgt = (a + c) / 2 - Vector((0, 0, 0.25))
            fwd = self.facing_of(subject)
            gap = c - a
            gap.z = 0
            # from the side of the line between them (they face each other across a desk), turned a little towards
            # the subject's face: both people in profile-to-three-quarter, neither with their back to the lens
            perp = Vector((-gap.y, gap.x, 0)).normalized() if gap.length > 1e-3 else fwd.copy()
            if perp.dot(fwd) < 0:
                perp = -perp
            d = (perp + fwd * 0.5).normalized()
            r = bpy.context.scene.render
            side_dir = Vector((-d.y, d.x, 0))
            h = max(FRAMING.get(framing, 1.7), 1.7, (abs(gap.dot(side_dir)) + 0.9) * 1.15 * r.resolution_y / r.resolution_x)
            dist = h * lens / SENSOR
            p = math.radians(max(pitch, 4))
            pos = tgt + d * dist * math.cos(p) + Vector((0, 0, dist * math.sin(p)))
        else:
            pos, tgt = self.frame(subject, framing, yaw, pitch, lens)
        if move != "pov" and at is None:
            eye = subject.head_world() if hasattr(subject, "head_world") else tgt
            far = (pos - tgt).length

            def settle(p):
                return self._out_of_things(tgt, self._in_room(tgt, self._clear(eye, p)))
            if (self._clear(eye, pos) - tgt).length < far * 0.6:  # a wall (not the room's size) stopped it close:
                cands = [pos] + self._swings(tgt, pos, far)  # try round the subject for a clear view
                pos = max(cands, key=lambda p: ((self._clear(eye, p) - tgt).length, p is pos))
            pos = settle(pos)
            if room is None:
                pos = settle(self._off_sun(tgt, pos))  # and a swing away from the sun must not end inside a shop
            if (pos - tgt).length < far - 0.05:  # it had to come closer: a wider lens keeps the framing
                lens = max(14.0, lens * (pos - tgt).length / far)
        if self.location == location and self.last is not None and (pos - self.last[0]).length > 4.5:
            cut = True  # a long flight crosses the room through furniture and walls: cut there instead
        land = max(land, start + 1)
        if self.last is not None and start < self.last[3]:
            self._trim(start)
        same = self.location == location and self.last is not None and not cut
        if same:
            # travel: hold the last pose until the move starts, then fly to the new one
            lp, lt, ll, lf = self.last
            if start > lf:
                self._key(lp, lt, ll, start)
            else:  # the last beat's drift ends on this frame: ease out of it, never a constant-speed glide
                self._set_interp(lf, "BEZIER")
            travel_from = start
        else:
            # hard cut to an approach pose, eased into the landing
            ap, at_ = self._approach(move, pos, tgt)
            if room is None:
                ap = self._off_sun(at_, ap)
            if self.last is not None:
                if self.last[3] >= start:  # the last beat ends on the cut: end it a frame before, or it glides into the new shot
                    self._trim(start - 1)
                lp, lt, ll, lf = self.last
                if start - 1 > lf:
                    self._key(lp, lt, ll, start - 1, "CONSTANT")
                else:
                    self._set_interp(lf, "CONSTANT")
            self._key(ap, at_, lens, start)
            self.cuts.append(start)
            if cut and self.location == location:
                self.restaged.append(start)
            self.location = location
            travel_from = start
        # never a whip: a long flight needs time (10 frames, +1.2 per metre, up to 26); if the word comes sooner the
        # camera lands a little after it rather than whipping
        if same and self.last is not None:
            need = int(min(26, 10 + 1.2 * (pos - self.last[0]).length))
        else:
            need = 10
        if land - travel_from < need:
            land = travel_from + need
        self._key(pos, tgt, lens, land)
        if scene_index is not None:
            self.lands.append((scene_index, land))
            self.beats.append((scene_index, land, end))
            self.aims[land] = tgt.copy()
        hold_end = min(end, land + HOLD)
        if hold_end > land:
            self._key(pos, tgt, lens, hold_end)
        if end > hold_end + 4:
            dp, dt = self._drift(move, pos, tgt)
            self._key(dp, dt, lens, end, "LINEAR")
        return pos, tgt

    def _in_room(self, tgt, pos, margin=0.35):
        """Back along the line from the subject to the camera until the camera is inside the room (indoors only):
        behind a wall the picture shows the set from outside, the floor's edge and the sky."""
        if not self.room:
            return pos
        lo, hi = self.room
        lo, hi = lo + Vector((margin, margin, margin)), hi - Vector((margin, margin, margin))
        inside = lambda p: all(lo[a] <= p[a] <= hi[a] for a in range(3))
        if inside(pos):
            return pos
        if not inside(tgt):
            return pos  # not this room's shot (the last pose of the place before a cut)
        t_lo, t_hi = 0.0, 1.0  # the furthest point along tgt → pos still inside
        for _ in range(20):
            t = (t_lo + t_hi) / 2
            t_lo, t_hi = (t, t_hi) if inside(tgt + (pos - tgt) * t) else (t_lo, t)
        return tgt + (pos - tgt) * t_lo

    @staticmethod
    def _inside_something(p, reach=4.0):
        """Is p inside a solid (a counter, a cabinet, a dugout)? A ray out of it meets the back of a face."""
        sc = bpy.context.scene
        dg = bpy.context.evaluated_depsgraph_get()
        for d in (Vector((1, 0, 0)), Vector((-1, 0, 0)), Vector((0, 1, 0)), Vector((0, -1, 0)), Vector((0, 0, 1))):
            hit, _loc, n, _i, ob, _m = sc.ray_cast(dg, p, d, distance=reach)
            if not hit or ob is None or any(c.name == "cast" for c in ob.users_collection):
                continue
            m = ob.active_material
            if n.dot(d) > 0 and not (m is not None and m.use_backface_culling) and not ob.name.startswith(("gas_", "haze")):
                return True
        return False

    def _out_of_things(self, tgt, pos, step=0.25):
        """Steps the camera towards the subject until it is not inside anything (never closer than 0.6 m)."""
        d = tgt - pos
        for _ in range(int(max(0.0, d.length - 0.6) / step)):
            if not self._inside_something(pos):
                return pos
            pos = pos + d.normalized() * step
        return pos

    @staticmethod
    def _swings(tgt, pos, far, angles=(40, -40, 80, -80)):
        """Candidate camera spots at the same height and the wanted distance, swung round the subject."""
        d = pos - tgt
        d.z = 0
        d = d.normalized() * math.sqrt(max(0.01, far * far - (pos.z - tgt.z) ** 2))
        out = []
        for a in angles:
            r = math.radians(a)
            out.append(tgt + Vector((d.x * math.cos(r) - d.y * math.sin(r), d.x * math.sin(r) + d.y * math.cos(r), pos.z - tgt.z)))
        return out

    @staticmethod
    def _off_sun(tgt, pos, cone=45.0, swing=40.0):
        """Outdoors, never straight into the sun: if the shot looks within `cone` degrees of it, swing round the
        subject (the side that turns furthest from it)."""
        sun = bpy.data.objects.get("sun")
        if sun is None:
            return pos
        to_sun = (sun.matrix_world.to_3x3() @ Vector((0, 0, 1))).normalized()
        if to_sun.z < 0:
            return pos  # below the horizon
        look = lambda p: (tgt - p).normalized().dot(to_sun)
        if look(pos) < math.cos(math.radians(cone)):
            return pos
        d = pos - tgt
        swung = [tgt + Vector((d.x * math.cos(a) - d.y * math.sin(a), d.x * math.sin(a) + d.y * math.cos(a), d.z)) for a in (math.radians(swing), -math.radians(swing), math.radians(2 * swing), -math.radians(2 * swing))]
        return min(swung, key=look)

    def _over(self, sh, tgt, back, side, lens):
        """Over the shoulder, by measurement: behind the near person and to the side until their head sits on the
        edge of the picture (its centre about 0.9 across), not filling it. Their heads are big."""
        r = bpy.context.scene.render
        tan_h = (SENSOR / 2) / lens * r.resolution_x / r.resolution_y
        best = None
        for k in range(0, 13):
            s = 0.2 + 0.1 * k
            pos = sh + back * 1.5 + side * s + Vector((0, 0, 0.3))
            fwd = (tgt - pos).normalized()
            right = fwd.cross(Vector((0, 0, 1))).normalized()
            rel = sh - pos
            depth = rel.dot(fwd)
            if depth <= 0.1:
                continue
            x = 0.5 + rel.dot(right) / depth / (2 * tan_h)
            edge = abs(x - 0.5)
            if best is None or abs(edge - 0.4) < abs(best[0] - 0.4):
                best = (edge, pos)
        return best[1] if best else sh + back * 1.5 + side * 0.56 + Vector((0, 0, 0.3))

    @staticmethod
    def _clear(tgt, pos, margin=0.25):
        """The camera never ends up behind a wall, a cabinet or a door: looking from the subject back towards the
        camera, the first solid thing near the camera's end (not the cast, not what stands by the subject) stops it."""
        sc = bpy.context.scene
        dg = bpy.context.evaluated_depsgraph_get()
        d = pos - tgt
        far = d.length
        d.normalize()
        o, gone = tgt.copy(), 0.0
        for _ in range(8):
            hit, loc, _n, _i, ob, _m = sc.ray_cast(dg, o, d, distance=far - gone)
            if not hit:
                return pos
            gone += (loc - o).length
            m = ob.active_material
            see_through = (m is not None and m.use_backface_culling) or ob.name.startswith(("gas_", "haze", "smoke", "rain", "puff", "sparkle")) or "grass" in ob.name or "leaves" in ob.name
            # from a person's head (above the desk in front of them, not their held props), anything solid on the way
            # to the camera stops it: a wall the bench stands against, a cabinet, a door
            if see_through or gone < 0.3 or any(c.name == "cast" for c in ob.users_collection):
                o = loc + d * 0.01  # through a cast member, a fourth wall seen from behind, smoke (as the checks do) and on
                gone += 0.01
                continue
            return tgt + d * max(0.6, gone - margin)
        return pos

    def _trim(self, f):
        """A new beat starts at f, before the last one finished: the old beat's later keys go (left in, the camera
        bounced between the two shots), and the camera continues from where it was at f."""
        bpy.context.scene.frame_set(f)
        m = self.ob.matrix_world.copy()
        lens = self.ob.data.lens
        d = (self.last[1] - self.last[0]).length
        for fc in geo.fcurves(self.ob) + geo.fcurves(self.ob.data):
            for i in reversed(range(len(fc.keyframe_points))):
                if fc.keyframe_points[i].co[0] > f - 0.5:
                    fc.keyframe_points.remove(fc.keyframe_points[i])
        self.lands = [(i, lf) for i, lf in self.lands if lf < f]
        self.beats = [(i, lf, min(e, f)) for i, lf, e in self.beats if lf < f]
        self.aims = {lf: p for lf, p in self.aims.items() if lf < f}
        pos = m.translation.copy()
        self.last = (pos, pos + m.to_3x3() @ Vector((0, 0, -d)), lens, f)
        self._key(pos, self.last[1], lens, f)

    def _set_interp(self, f, interp):
        for fc in geo.fcurves(self.ob) + geo.fcurves(self.ob.data):
            for kp in fc.keyframe_points:
                if abs(kp.co[0] - f) < 0.01:
                    kp.interpolation = interp

    @staticmethod
    def _approach(move, pos, tgt):
        """Where a cut-in shot starts before it eases into its landing pose: a short, readable move (a big swing
        read as the camera wandering)."""
        d = pos - tgt
        side = Vector((d.y, -d.x, 0)).normalized()
        if move == "push":
            return tgt + d * 1.2, tgt
        if move == "pull":
            return tgt + d * 0.85, tgt
        if move == "orbit":
            return tgt + (d - side * d.length * 0.3), tgt
        if move == "crane":
            return pos + Vector((0, 0, 0.6)), tgt
        if move == "track":
            return pos + side * d.length * 0.25, tgt + side * d.length * 0.25
        if move == "low":
            return tgt + d * 1.15 - Vector((0, 0, max(0.0, pos.z - 0.35) * 0.5)), tgt
        if move == "reveal":
            return pos + side * 0.6 + (tgt - pos) * 0.15, tgt + side * 0.3
        return pos.copy(), tgt.copy()

    @staticmethod
    def _drift(move, pos, tgt):
        """The slow move after the landing hold: a few centimetres of breathing that keeps the subject centred (a
        big drift slid what the line names off-centre and read as a random camera)."""
        d = pos - tgt
        side = Vector((d.y, -d.x, 0)).normalized()
        if move in ("push", "low", "reveal", "pov"):
            return tgt + d * 0.96, tgt
        if move == "pull":
            return tgt + d * 1.04, tgt
        if move == "orbit":
            return tgt + d + side * d.length * 0.06, tgt
        if move == "crane":
            return pos - Vector((0, 0, 0.08)), tgt
        if move == "track":
            return pos - side * d.length * 0.05, tgt - side * d.length * 0.03
        if move == "static":
            return pos, tgt
        return tgt + d * 0.97, tgt
