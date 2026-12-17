import * as THREE from "three";
import { CARRIES, FEELINGS, paintAround, paintFeeling, squashOf, type Face, type Feeling } from "./faces.ts";
import { HAIRS, JOB_HATS, HATS, OUTFITS, SKINS, TOPS, AGES, frameOf, paintPerson, type Look as Painted, type State } from "./people2d.ts";
import type { V3 } from "./worldkit.ts";

// The people of a "how to build" world (user, 2026-12-11): the Pinoy drama's drawn figures (remotion/people2d.ts) on flat
// cards that turn to the camera, lit by the place's own lamps, with thin black arms that start at the shoulders' outer edge
// and reach what they hold. Painted after the camera is placed (aim), because which way they face depends on it.

export const WHO: Record<string, Painted> = {
  you: { skin: "light", hair: "side", top: "shirt", color: "#f4f0e6", bottom: "#2f4a78" },
  villain: { skin: "kayumanggi", hair: "tuft", top: "jacket", color: "#37406a", bottom: "#1f2430", outfit: "scarf" },
};
// Everyone else, in turn, so a crowd is never the same person twice in a row.
const OTHERS: Painted[] = [
  { skin: "morena", hair: "short", top: "polo", color: "#c25a3c", bottom: "#5b4a3a" },
  { age: "old", skin: "light", hair: "bald", glasses: true, mustache: true, top: "polo", color: "#5f8f6b", bottom: "#4a4a55" },
  { skin: "dark", hair: "bob", top: "dress", color: "#8d5aa8" },
  { skin: "light", hair: "curly", top: "shirt", color: "#d8913a", bottom: "#34506e" },
  { skin: "dark", hair: "short", top: "jacket", color: "#3f7d8c", bottom: "#2b2b33" },
  { skin: "kayumanggi", hair: "pony", top: "shirt", color: "#d2567a", bottom: "#34506e" },
  { age: "old", skin: "morena", hair: "bun", glasses: true, top: "dress", color: "#4f78b0" },
  { skin: "light", hair: "long", top: "shirt", color: "#6aa05a", bottom: "#5b4a3a" },
];
export const ACTS = ["stand", "carry", "hold", "push", "work", "drill", "cheer", "shock", "point", "give"] as const;
export type ActName = (typeof ACTS)[number];
const FEEL: Record<string, Feeling> = { worried: "nervous", sob: "cry", sick: "tired", shy: "smile" }; // the drama's names for a feeling
export type Who = Omit<Painted, "outfit"> & { who?: string; outfit?: (typeof OUTFITS)[number] | "glasses"; mood?: string };
type Act = { f0: number; f1: number; pose: ActName; step?: (f: number) => number; run?: boolean };
type Arm = [number, number, number]; // hand x (towards where they face), hand y, how much the arm bends; centimetres
export type Person = THREE.Group & { userData: { acts: Act[]; moods: { f: number; mood: Feeling }[]; grip: THREE.Object3D } };

const K = 1.02 / 100; // metres a painted centimetre is in the world: an adult stands 1.65 m
const [X0, X1, Y0, OVER] = [-76, 76, -8, 44]; // the painting's edges: left, right, under the feet, over the head
export const YAW: Record<string, number> = { right: -0.5, left: Math.PI + 0.5, camera: -Math.PI / 2, away: Math.PI / 2 };

export function armsOf(pose: ActName, look: Painted, side: boolean, f: number, seed: number): Arm[] {
  const { neck, hip, r, head, w } = frameOf(look);
  const chest = neck - (neck - hip) * 0.45;
  const wob = Math.sin((f + seed) * 0.22) * 1.5;
  const idle = Math.sin((f + seed) * 0.07);
  const hang: Arm = [-w * 1.95, hip + 3 + idle, 5];
  switch (pose) {
    case "push": return [[w * 3.1, chest + 4 + wob, 9], [w * 3.7, chest + 13 - wob, 7]];
    case "give": return [hang, [w * 2.9, neck + 11 + idle, 9]];
    case "point": return [hang, [w * 3.3, neck + 2 + idle, 6]];
    case "work": { const s = Math.sin(f * 0.7) * 6; return [[w * 1.9, chest - 4 + s, 12], [w * 2.8, chest + 4 - s, 10]]; }
    case "drill": { const s = Math.sin(f * 2.1); return [[w * 1.9, chest - 4 + s, 12], [w * 2.8, chest + 4 + s, 10]]; }
    case "hold": case "carry": return side ? [[w * 2.1, chest - 5, 10], [w * 2.7, chest - 1, 12]] : [[-w * 1.15, chest - 8, 14], [w * 1.15, chest - 8, -14]];
    case "cheer": { const s = Math.sin(f * 0.4) * 4; return [[-w * 2.6, neck + r * 1.4 + s, -8], [w * 2.6, neck + r * 1.4 - s, 8]]; }
    case "shock": { const s = Math.sin(f * 0.9); return [[-r * 1.14, head - r * 0.4 + s, -17], [r * 1.14, head - r * 0.4 - s, 17]]; }
    default: return [hang, [w * 1.95, hip + 3 - idle, -5]];
  }
}
const LEAN: Partial<Record<ActName, number>> = { push: 0.16, drill: 0.12 };

type Kit = { group: (at?: V3, parent?: THREE.Object3D) => THREE.Group; track: (o: THREE.Object3D) => void; late: ((f: number) => void)[] };
export function makeCast({ group, track, late }: Kit) {
  const cast: { g: Person; place: (f: number, cam?: THREE.PerspectiveCamera) => void; paint: (f: number, px: number) => void; unpaint: () => void }[] = [];
  const pick = (what: string, v: string | undefined, all: readonly string[]) => { if (v !== undefined && !all.includes(v)) throw new Error(`no ${what} "${v}"; there are ${all.join(", ")}`); };
  const feel = (m = "smile") => { pick("mood", m, [...Object.keys(FEELINGS), ...Object.keys(FEEL)]); return FEEL[m] ?? (m as Feeling); };
  let others = 0;
  const who_ = { ...WHO }; // this video's own "you" and "villain" (server/howto-looks.ts)
  const looks = (own: Record<string, Omit<Who, "who" | "mood">>) => {
    for (const [name, { outfit, ...look }] of Object.entries(own)) who_[name] = { ...look, ...(outfit === "glasses" ? { glasses: true } : outfit ? { outfit } : {}) };
  };

  const person = ({ at, face = "camera", mood, who, outfit, ...own }: Who & { at: V3; face?: string }, parent?: THREE.Object3D) => {
    pick("who", who, Object.keys(who_)); pick("face", face, Object.keys(YAW)); pick("outfit", outfit, [...OUTFITS, "glasses"]); pick("hat", own.hat, [...JOB_HATS, ...HATS]);
    pick("age", own.age, Object.keys(AGES)); pick("skin", own.skin, Object.keys(SKINS)); pick("hair", own.hair, HAIRS); pick("top", own.top, TOPS);
    const base = who ? who_[who] : OTHERS[others++ % OTHERS.length];
    const look: Painted = { ...base, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined)), ...(outfit === "glasses" ? { glasses: true } : outfit ? { outfit } : {}) };
    const g = group(at, parent) as Person;
    g.rotation.y = YAW[face];
    const seed = cast.length * 17 + 5;
    const { r, neck, hip, head, w, h } = frameOf(look);
    const tall = h + OVER - Y0;
    const tilt = group([0, 0, 0], g); // turns to the camera and leans
    const grip = group([0, 0, 0], tilt); // where their hands are
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry((X1 - X0) * K, tall * K),
      new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 1, side: THREE.DoubleSide, emissive: "#ffffff", emissiveIntensity: 0.2 }), // a little light of its own: a face is never lost in the dark
    );
    card.position.y = ((Y0 * 2 + tall) / 2) * K;
    card.castShadow = true;
    card.userData.noRay = true;
    card.visible = false;
    // Unseen shapes just behind the painting: without them the corner shading (GTAO) draws the wall's lines over the face.
    const hid = new THREE.MeshBasicMaterial({ colorWrite: false });
    const headAt = new THREE.Mesh(new THREE.CircleGeometry(r * K, 32), hid);
    const bodyAt = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.9 * K, (neck - hip) * K), hid);
    headAt.position.set(0, head * K, -0.012);
    bodyAt.position.set(0, ((neck + hip) / 2) * K, -0.012);
    headAt.userData.noRay = bodyAt.userData.noRay = true;
    const size = new THREE.Mesh(new THREE.BoxGeometry(0.5, h * K, 0.1), new THREE.MeshBasicMaterial({ visible: false })); // what the camera measures
    size.position.y = (h * K) / 2;
    const body = group([0, 0, 0], tilt); // the painting, stretched up from the feet (not grip: what they hold keeps its shape)
    body.add(card, headAt, bodyAt);
    g.add(size);
    Object.assign(g.userData, { acts: [], moods: [{ f: -1, mood: feel(mood) }], grip });
    track(g);

    // What they do on frame f, seen from a camera in direction c round them.
    const doing = (f: number, c: number) => {
      const { acts, moods } = g.userData;
      const a = g.rotation.y + parentYaw() - c;
      const side = Math.abs(Math.cos(a)) > 0.4;
      const i = acts.findLastIndex((x) => f >= x.f0 && f < x.f1);
      const now = acts[i];
      const since = now ? f - now.f0 : f - Math.max(-99, ...acts.filter((x) => x.f1 <= f).map((x) => x.f1));
      const of = (x: Act | undefined, t: number) => {
        const step = x?.step?.(t);
        const swing: Arm[] | undefined = step !== undefined && x!.pose === "stand" ? [-1, 1].map((q): Arm => [q * w * 2.1 * Math.sin(step) + w * 0.2, hip + 8, q * 4]) : undefined;
        return { arms: swing ?? armsOf(x?.pose ?? "stand", look, side, t, seed), lean: x?.run ? 0.1 : LEAN[x?.pose ?? "stand"] ?? 0, over: !side && (x?.pose === "hold" || x?.pose === "carry") };
      };
      let { arms, lean, over } = of(now, f);
      if (since < 6) { // ease out of whatever they were doing
        const t = f - since - 1, k = (since + 1) / 7, e = k * k * (3 - 2 * k);
        const was = of(acts.findLast((x) => x !== now && t >= x.f0 && t < x.f1), t);
        arms = arms.map((p, n) => p.map((v, j) => was.arms[n][j] + (v - was.arms[n][j]) * e) as Arm);
        lean = was.lean + (lean - was.lean) * e;
        if (k < 0.5) over = was.over;
      }
      const { mood: feeling, f: from } = moods.findLast((x) => f >= x.f)!;
      const turn = (Math.round(Math.cos(a) * 12) / 12) * 0.9 || 0.12;
      const { shake } = CARRIES[feeling] ?? {};
      const face: Face = { feeling, take: from < 0 ? 1 : Math.min(1, (f - from) / 10), beat: shake ? Math.floor(f / 2) * 2 + seed : 0, blink: (f + seed * 13) % 96 < 4, turn: Math.abs(turn), mirrored: turn < 0, variant: seed + moods.filter((x) => x.mood === feeling && x.f <= from).length }; // the same feeling again gets its next drawing // drawn on twos, like a hand-drawn cartoon
      const state: State = {
        turn, away: Math.sin(a) > 0.6, mood: "neutral", pose: "stand",
        step: now?.step && Math.round(now.step(f) * 12) / 12, over, arms: arms.map((p) => p.map(Math.round) as Arm),
      };
      return { state, lean, side, face };
    };
    const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3();
    const parentYaw = () => (g.parent ? e.setFromQuaternion(g.parent.getWorldQuaternion(q), "YXZ").y : 0);
    const facing = (cam?: THREE.PerspectiveCamera) => (cam ? (g.getWorldPosition(p), Math.atan2(cam.position.x - p.x, cam.position.z - p.z)) : 0);
    // How far the camera looks down on them, from their middle. A camera above sees a flat person squashed, so the card
    // stretches up by it (tipping it back instead pushed the body through the fence behind and hid what they hold).
    const above = (cam?: THREE.PerspectiveCamera) => (cam ? (g.getWorldPosition(p), p.y += (h * K) / 2, Math.max(0, Math.atan2(cam.position.y - p.y, Math.hypot(cam.position.x - p.x, cam.position.z - p.z)))) : 0);
    const place = (f: number, cam?: THREE.PerspectiveCamera) => {
      const c = facing(cam);
      const { state, lean, side } = doing(f, c);
      const dir = state.turn < 0 ? -1 : 1;
      tilt.rotation.set(0, c - parentYaw() - g.rotation.y, 0);
      tilt.rotateZ(-dir * lean);
      const stretch = Math.min(1.6, 1 / Math.cos(above(cam))); // stands taller by what the camera above squashes, up to 1.6x
      body.scale.y = stretch;
      const [a, b] = state.arms!;
      grip.position.set(side ? dir * (b[0] + 4) * K : 0, (Math.min(a[1], b[1]) - 3) * K * stretch, side ? 0.1 : 0.2);
    };
    let done = "";
    const unpaint = () => {
      const m = card.material;
      card.visible = false;
      if (!m.map) return;
      m.map.dispose();
      const cv = m.map.image as HTMLCanvasElement;
      cv.width = cv.height = 0;
      m.map = m.emissiveMap = null;
      done = "";
    };
    let cam: THREE.PerspectiveCamera | undefined;
    const paint = (f: number, px: number) => {
      const { state, face } = doing(f, facing(cam));
      card.visible = true;
      const key = JSON.stringify([state, state.away ? 0 : face]) + px;
      if (key === done || typeof document === "undefined") return;
      const m = card.material; // read here: w.fade swaps it for a copy
      const [cw, ch] = [(X1 - X0) * px, Math.round(tall * px)];
      let cv = m.map?.image as HTMLCanvasElement | undefined;
      if (!cv || cv.width !== cw) {
        unpaint();
        card.visible = true;
        cv = Object.assign(document.createElement("canvas"), { width: cw, height: ch });
        m.map = m.emissiveMap = Object.assign(new THREE.CanvasTexture(cv), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
        m.needsUpdate = true;
      }
      done = key;
      const k = cv.getContext("2d")!;
      k.setTransform(1, 0, 0, 1, 0, 0);
      k.clearRect(0, 0, cw, ch);
      k.setTransform(px, 0, 0, -px, -X0 * px, (h + OVER) * px);
      const nod = (CARRIES[face.feeling]?.nod ?? 0) + (face.feeling === "laugh" ? 0.035 * Math.sin(face.beat * 0.9) : 0);
      paintPerson(k, look, state.away ? state : { ...state, face: { paint: (q, skin) => paintFeeling(q, look, skin, face), around: (q) => paintAround(q, look, face), nod, squash: squashOf(face.take) } });
      m.map!.needsUpdate = true;
    };
    late.push((f) => void (g.visible && place(f)));
    cast.push({ g, unpaint, paint, place: (f, c) => { cam = c; place(f, c); } });
    return g;
  };

  // Once the camera is placed: everyone in or near the picture turns to it and is painted as big as they are seen; the
  // others give their painting back (they are megabytes each).
  const aim = (cam: THREE.PerspectiveCamera, f: number, pxHigh: number) => {
    cam.updateMatrixWorld();
    const seen = (o: THREE.Object3D | null): boolean => !o || (o.visible && seen(o.parent));
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const s = new THREE.Sphere(new THREE.Vector3(), 2.5); // wide enough for a shadow that falls into the picture
    for (const c of cast) {
      c.g.getWorldPosition(s.center);
      if (!seen(c.g) || !frustum.intersectsSphere(s)) { c.unpaint(); continue; }
      c.place(f, cam);
      const need = (pxHigh / (2 * Math.tan((cam.fov / 2) * (Math.PI / 180)) * Math.max(0.5, cam.position.distanceTo(s.center)))) * K;
      c.paint(f, [2, 4, 6, 9].find((x) => x >= need) ?? 9);
    }
  };
  const isPerson = (o: THREE.Object3D): o is Person => Array.isArray(o?.userData.acts);
  return { person, aim, isPerson, feel, looks };
}
