import { useContext, useId } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Canvas, font } from "../theme.ts";
import type { Pt } from "./Mono.tsx";

// The hooded figure as a toon-shaded 3D rig, and <Three>, a three.js layer for drawn scenes. Both render with one
// shared WebGL renderer into a PNG for an SVG <image>: one WebGL context per tab however many figures a scene has,
// and the scene's glow filter, mirroring and camera moves still apply.

export type Joints = { sh: Pt; head: Pt; armL: Pt[]; armR: Pt[]; legL: Pt[]; legR: Pt[] };
export type View = "side" | "front" | "back";
export type Img = { href: string; x: number; y: number; w: number; h: number };
// The role the character plays in a story scene, shown by what's on its head.
export const HATS = ["captain", "police", "hardhat", "chef", "straw", "crown", "tophat"] as const;
export type Hat = (typeof HATS)[number];
// What tells one character from another besides the hat (story Shorts give each named character one, plus its colour).
export const OUTFITS = ["apron", "suit", "glasses", "scarf"] as const;
export type Outfit = (typeof OUTFITS)[number];
// Story Shorts' clothes below the top (the toy figure, toyRig): trousers and sneakers. Unset: from the top's colour.
export type Look = { pants?: string; shoes?: string };

// Which body rig() builds. Story Shorts use the toy figure (approved by the user 2026-11-27); every other layout keeps the
// classic hooded figure. Set by <Explainer> at the start of each render (a module flag: rig() runs inside drawings,
// which can't take a prop for it).
let toy = false;
export const setToyFigure = (on: boolean) => void (toy = on);
// No mouth, so feelings live in the glowing eyes, plus steam (angry) or a sweat drop (nervous).
export const MOODS = ["shock", "angry", "happy", "smug", "nervous"] as const;
export type Mood = (typeof MOODS)[number];

const R = 12; // half the SVG limb stroke
const EDGE = 72; // facing views: the hoodie's half-width on screen (59 with the yaw) plus the arm's R
const YAW: Record<View, number> = { side: -0.38, front: 0.28, back: -0.28 }; // turned a little so the depth shows
const FACE: Record<View, number> = { side: 0, front: -Math.PI / 2, back: Math.PI / 2 }; // rig is built facing +x

let gl: THREE.WebGLRenderer | undefined;
let ramp: THREE.DataTexture | undefined;
let halo: THREE.Texture | undefined;
let ball: THREE.SphereGeometry | undefined;
// shortcut: whole-pose cache, cleared when full; static poses hit it, walk cycles don't.
const cache = new Map<string, Img>();

const v3 = ([x, y]: Pt, z: number) => new THREE.Vector3(x, -y, z); // SVG is y-down, three is y-up
const ang = (v: Pt) => Math.atan2(v[0], -v[1]); // same angle the SVG Figure rotates the body/hood by

// Three-tone toon shading in one grey: the channel's flat-but-solid look. Use it for every solid in a 3D scene.
export function toon(color: THREE.ColorRepresentation, opacity = 1) {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return new THREE.MeshToonMaterial({ color, gradientMap: ramp, transparent: opacity < 1, opacity });
}
const flat = (color: THREE.ColorRepresentation, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });

// Soft white halo behind each eye (the SVG figure's eyeglow filter).
function glowSprite(size: number, opacity: number) {
  if (!halo) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,0.9)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    halo = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
  s.scale.set(size, size, 1);
  return s;
}

// The elbow k of shoulder a → hand e, on the `dir` side (+1 right, -1 left): mirrored across a–e if it's on the other
// side, which is IK's other solution (same bone lengths).
export function elbowOut(a: Pt, k: Pt, e: Pt, dir: number): Pt {
  const d: Pt = [e[0] - a[0], e[1] - a[1]];
  const t = ((k[0] - a[0]) * d[0] + (k[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1);
  const foot: Pt = [a[0] + t * d[0], a[1] + t * d[1]];
  return dir * (k[0] - foot[0]) < 0 ? [2 * foot[0] - k[0], 2 * foot[1] - k[1]] : k;
}

// Rubber-hose limb: the SVG's quadratic curve (passing through the joint) as a tube, plus the foot, with round caps.
function limb(g: THREE.Group, [a, k, e, toe]: Pt[], z: number, mat: THREE.Material) {
  const ctl: Pt = [2 * k[0] - (a[0] + e[0]) / 2, 2 * k[1] - (a[1] + e[1]) / 2];
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(v3(a, z), v3(ctl, z), v3(e, z)), 24, R, 12), mat));
  if (toe) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(v3(e, z), v3(toe, z)), 1, R, 12), mat));
  for (const p of toe ? [a, e, toe] : [a, e]) {
    const m = new THREE.Mesh((ball ??= new THREE.SphereGeometry(R, 16, 12)), mat);
    m.position.copy(v3(p, z));
    g.add(m);
  }
}

// The character from its 2D skeleton (hip at the origin, three's y-up), facing +x in the side view.
// limbsOnly "arms": only the arms in front of the body (both facing the camera, the near one from the side), for a
// figure's hands drawn again on top of a table it works at.
export function rig(j: Joints, view: View, color: string, back: string, opacity = 1, limbsOnly: boolean | "arms" = false, pinned = false, hat?: Hat, mood?: Mood, talk = 0, outfit?: Outfit, accent?: string, look?: Look) {
  if (toy) return toyRig(j, view, color, opacity, limbsOnly, pinned, hat, mood, talk, outfit, accent, look);
  const root = new THREE.Group();
  const near = toon(color, opacity);
  const far = toon(back, opacity);
  const trim = toon(new THREE.Color(color).multiplyScalar(0.62), opacity);
  const side = view === "side";
  // Arms hang from the hoodie's sides. Side view: just outside its 100-deep sides, the near one toward the camera.
  // Facing views: the skeleton's shoulders (26 from the centre) are inside the body, so the arm moves out 48: the body, turned
  // by the yaw, spans ±59 on screen and the arm is 12 thick, so less leaves the upper arm hidden behind it. A pinned hand
  // (IK grip on a bar or rope) stays put and only the shoulder and elbow move.
  // A pinned hand inside the body (|x| < EDGE) would be hidden by it, so that arm moves out whole, and its elbow bends
  // outward: IK may have bent it inward, behind the body, which shows as a zigzag.
  const out = (pts: Pt[], dx: number): Pt[] => {
    if (side) return pts;
    const hidden = pinned && Math.abs(pts[2][0]) < EDGE;
    if (pinned && !hidden) return pts.map((p, i) => (i === 2 ? p : [p[0] + dx, p[1]]));
    const [a, k, e] = pts.map((p): Pt => [p[0] + dx, p[1]]);
    return hidden ? [a, elbowOut(a, k, e, Math.sign(dx)), e] : [a, k, e];
  };
  const arms = limbsOnly === "arms";
  if (!(arms && side)) limb(root, out(j.armL, -48), side ? -56 : 0, far);
  if (!arms) limb(root, j.legL, side ? -22 : 0, far);
  if (!arms) limb(root, j.legR, side ? 22 : 0, near);
  limb(root, out(j.armR, 48), side ? 56 : 0, near);
  if (limbsOnly) return root;

  // Hoodie, in the torso's frame (hip at the origin, up along the torso), with its front pocket and drawstrings.
  const len = Math.hypot(j.sh[0], j.sh[1]) || 1;
  const torso = new THREE.Group();
  torso.rotation.z = -ang(j.sh);
  const facing = new THREE.Group();
  facing.rotation.y = FACE[view];
  const body = new THREE.Mesh(new RoundedBoxGeometry(80, len + 36, 100, 4, 16), near);
  body.position.y = (len + 8) / 2;
  const pocket = new THREE.Mesh(new RoundedBoxGeometry(6, 34, 62, 2, 3), trim);
  pocket.position.set(39, 30, 0);
  facing.add(body, pocket);
  for (const z of [-13, 13]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 42, 8), trim);
    cord.position.set(41, len - 8, z);
    facing.add(cord);
  }
  if (outfit === "apron" || outfit === "suit" || outfit === "scarf") facing.add(outfitMesh(outfit, len, color, accent, opacity));
  torso.add(facing);
  root.add(torso);

  // Hood, in the neck's frame: a soft rounded shell, the dark face opening on its front, two glowing eyes.
  const hood = new THREE.Group();
  hood.userData.head = true; // castCheck looks for it
  // talk (0..1, kit talking()): no mouth, so the speaker's head bobs and its eyes stretch and flare on each word.
  hood.position.copy(v3(j.head, 0)).y += 12 * talk;
  hood.rotation.z = -ang([j.head[0] - j.sh[0], j.head[1] - j.sh[1]]) - 0.1 * talk; // a nod on each word
  const hf = new THREE.Group();
  hf.rotation.y = FACE[view];
  const shell = new THREE.Mesh(new RoundedBoxGeometry(113, 109, 112, 6, 44), near);
  shell.position.set(-1.5, 6.5, 0);
  const face = new THREE.Mesh(new RoundedBoxGeometry(30, 70, 78, 4, 22), flat("#050505", opacity));
  face.position.set(42, 6, 0);
  hf.add(shell, face);
  // Eye size (tall, wide), height and glow per mood; angry tilts them in, happy draws them as ^ arcs.
  const [eh, ew, ey, gs] = mood === "shock" ? [24, 22, 8, 70] : mood === "angry" ? [8, 19, 2, 48] : mood === "smug" ? [6, 17, 2, 44] : mood === "nervous" ? [9, 11, 5, 40] : [13, 17, 5, 52];
  for (const ez of [-17, 17]) {
    const eye = mood === "happy" ? new THREE.Mesh(new THREE.TorusGeometry(8, 2.6, 8, 16, Math.PI), flat("#ffffff", opacity)) : new THREE.Mesh(new RoundedBoxGeometry(5, eh, ew, 4, mood === "shock" ? 10 : 2), flat("#ffffff", opacity));
    eye.position.set(57.5, mood === "happy" ? 2 : ey, ez);
    if (mood === "happy") eye.rotation.y = Math.PI / 2;
    if (mood === "angry") eye.rotation.x = -Math.sign(ez) * 0.45; // inner ends down: a frown, not a worried look
    eye.scale.y = 1 + 1.1 * talk;
    const glow = glowSprite(gs * (1 + 0.8 * talk), 0.85 * opacity);
    glow.position.set(62, ey, ez);
    hf.add(eye, glow);
  }
  if (mood === "angry")
    for (const z of [-1, 1])
      for (const [k, r] of [[0, 18], [1, 22], [2, 16]]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), toon("#f4f4f4", 0.9 * opacity));
        puff.position.set(-6 - k * 6, 20 + k * 22, z * (70 + k * 16)); // out of the hood's sides, rising
        hf.add(puff);
      }
  if (mood === "nervous") {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(11, 14, 10), toon("#ffffff", opacity));
    drop.scale.set(1, 1.6, 1);
    drop.position.set(36, 34, 64);
    hf.add(drop);
  }
  if (hat) hf.add(hatMesh(hat, opacity, accent));
  if (outfit === "glasses") hf.add(outfitMesh(outfit, len, color, accent, opacity, ey));
  hood.add(hf);
  root.add(hood);
  return root;
}

// Makes a character pop off the grey world: a glowing outline in a light tint of its colour (each toon part drawn
// again, back faces only, pushed out along its normals), a little self-light so its shadow side never sinks into the
// set, and no haze, so it stays crisp however far it stands.
export function rimLight(obj: THREE.Object3D, color: string, width = 5) {
  obj.userData.cast = color; // a named character: castCheck makes sure the camera sees its head
  const edge = new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.55);
  const parts: THREE.Mesh[] = [];
  obj.traverse((m) => {
    if (m instanceof THREE.Mesh && m.material instanceof THREE.MeshToonMaterial) parts.push(m);
  });
  for (const m of parts) {
    const mat = m.material as THREE.MeshToonMaterial;
    mat.fog = false;
    mat.emissive.copy(mat.color).multiplyScalar(0.18);
    const line = new THREE.MeshBasicMaterial({ color: edge, side: THREE.BackSide, fog: false, transparent: mat.transparent, opacity: mat.opacity });
    line.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed += normalize(normal) * ${width.toFixed(1)};`);
    };
    const o = new THREE.Mesh(m.geometry, line);
    m.add(o); // a child, so it follows the part's own position, turn and scale
  }
  return obj;
}

// ---------------------------------------------------------------------------------------------------------------------
// The toy figure (story Shorts): a big round hood with a lining around a glossy black screen face, a hoodie (or a blazer
// with a round helmet for "suit"), trousers with rolled hems, low-top sneakers and black gloves, all in soft fabric. Built
// on the same skeleton as the classic figure, so every pose, walk, sit and IK grip works unchanged. The torso and head
// are modelled facing +z in their own units (the look the user approved as a still) and turned to face +x like the rig.
const shade = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
const TOY_EDGE = 95; // facing views: the arm's centre clears the body (±70 on screen with the yaw) plus the sleeve
const TOY_FOOT = 12; // the sole's underside below the ankle point: the classic foot's half stroke, so HIP is unchanged

function toyRig(j: Joints, view: View, color: string, opacity: number, limbsOnly: boolean | "arms", pinned: boolean, hat?: Hat, mood?: Mood, talk = 0, outfit?: Outfit, accent?: string, look?: Look) {
  const suit = outfit === "suit";
  const fab = (c: THREE.ColorRepresentation, rep = 3) => {
    const m = stone(c, "fabric", rep);
    if (opacity < 1) Object.assign(m, { transparent: true, opacity });
    return m;
  };
  const smooth = (c: THREE.ColorRepresentation, rough = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, transparent: opacity < 1, opacity });
  const trim = accent ?? shade(color, 0.78);
  const pants = look?.pants ?? (suit ? "#2b2b33" : shade(color, 0.62));
  const shoes = look?.shoes ?? (suit ? "#1c1c1c" : "#f2f2f2");
  const side = view === "side";
  const root = new THREE.Group();
  const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: [number, number, number], r?: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p);
    if (r) m.rotation.set(...r);
    g.add(m);
    return m;
  };
  const axis = (m: THREE.Object3D, d: THREE.Vector3) => m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
  // A soft tube along the skeleton's curve (sleeve, trouser leg), as the classic limb but thick.
  const tube = (g: THREE.Group, [a, k, e]: Pt[], z: number, r: number, mat: THREE.Material) => {
    const ctl: Pt = [2 * k[0] - (a[0] + e[0]) / 2, 2 * k[1] - (a[1] + e[1]) / 2];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(v3(a, z), v3(ctl, z), v3(e, z)), 24, r, 16), mat));
    return v3(e, z).sub(v3(k, z)).normalize(); // the lower segment's direction, for the cuff
  };

  // Legs: trousers with two rolled hems, a sneaker at each ankle pointing along the foot (toward the camera when facing).
  const leg = (pts: Pt[], z: number, dx: number, far: boolean) => {
    const [a, k, e, toe] = pts.map((p): Pt => [p[0] + dx, p[1]]);
    const cloth = fab(far ? shade(pants, 0.82) : pants);
    const down = tube(root, [a, k, e], z, 25, cloth);
    for (const [u, r] of [[10, 25.5], [22, 26]] as const) axis(put(root, new THREE.TorusGeometry(r, 6.5, 10, 28), cloth, v3(e, z).addScaledVector(down, -u).toArray() as [number, number, number]), down);
    const shoe = new THREE.Group();
    shoe.position.copy(v3(e, z));
    if (side) shoe.rotation.z = Math.atan2(-(toe[1] - e[1]), toe[0] - e[0]);
    else shoe.rotation.y = view === "front" ? -Math.PI / 2 : Math.PI / 2;
    const band = fab(color, 2), lace = fab(accent ?? color, 2), upper = smooth(shoes, 0.45);
    // In the shoe's frame: x along the foot, y up, the sole's underside at y = -TOY_FOOT.
    const pill = (r: number, len: number, mat: THREE.Material, p: [number, number, number], flat: number) => {
      const m = put(shoe, new THREE.CapsuleGeometry(r, len, 8, 24), mat, p, [0, 0, Math.PI / 2]);
      m.scale.set(flat, 1, 1);
      return m;
    };
    pill(28, 64, band, [18, -TOY_FOOT + 5.6, 0], 0.2); // sole
    pill(26, 50, upper, [20, 1, 0], 0.55); // low, wide toe box
    put(shoe, rbox(52, 40, 50, 18), upper, [-14, 10, 0]); // the ankle part
    put(shoe, new THREE.TorusGeometry(20, 6.5, 10, 24), band, [-14, 30, 0], [Math.PI / 2, 0, 0]); // padded collar
    put(shoe, rbox(8, 26, 24, 4), upper, [8, 24, 0], [0, 0, -0.9]); // tongue
    for (let n = 0; n < 3; n++) put(shoe, rbox(6, 3.5, 26, 1.5), lace, [14 + n * 10, 17 - n * 3, 0], [0, 0, -0.3]);
    put(shoe, rbox(6, 18, 16, 3), band, [-41, 18, 0]); // heel tab
    root.add(shoe);
  };
  const legDx = side ? 0 : 22; // facing: the legs a little apart so the thick trousers and shoes don't merge
  if (limbsOnly !== "arms") leg(j.legL, side ? -30 : 0, -legDx, true);
  if (limbsOnly !== "arms") leg(j.legR, side ? 30 : 0, legDx, false);

  // Arms: a sleeve from a round shoulder, a cuff in the trim colour, a black glove. Facing views move them outside the
  // body as the classic rig does (a pinned hand stays on its grip).
  const out = (pts: Pt[], dx: number): Pt[] => {
    if (side) return pts;
    const hidden = pinned && Math.abs(pts[2][0]) < TOY_EDGE;
    if (pinned && !hidden) return pts.map((p, i) => (i === 2 ? p : [p[0] + dx, p[1]]));
    const [a, k, e] = pts.map((p): Pt => [p[0] + dx, p[1]]);
    return hidden ? [a, elbowOut(a, k, e, Math.sign(dx)), e] : [a, k, e];
  };
  const arm = (pts: Pt[], z: number, far: boolean) => {
    const cloth = fab(far ? shade(color, 0.82) : color);
    const [a, , e] = pts;
    put(root, new THREE.SphereGeometry(27, 20, 14), cloth, v3(a, z).toArray() as [number, number, number]);
    const down = tube(root, pts, z, 21, cloth);
    axis(put(root, new THREE.TorusGeometry(20, 5.5, 10, 24), fab(trim, 2), v3(e, z).addScaledVector(down, -9).toArray() as [number, number, number]), down);
    put(root, new THREE.SphereGeometry(16, 16, 12), smooth("#1d1d1d", 0.6), v3(e, z).addScaledVector(down, 5).toArray() as [number, number, number]);
  };
  if (!(limbsOnly === "arms" && side)) arm(out(j.armL, -65), side ? -74 : 0, true);
  if (limbsOnly) {
    arm(out(j.armR, 65), side ? 74 : 0, false);
    return root;
  }

  // Torso, in the hip's frame like the classic hoodie; modelled in the approved still's units (front +z, the torso 182
  // tall from the hem to the neck), scaled so its shoulders meet the skeleton's.
  const len = Math.hypot(j.sh[0], j.sh[1]) || 1;
  const torso = new THREE.Group();
  torso.rotation.z = -ang(j.sh);
  const facing = new THREE.Group();
  facing.rotation.y = FACE[view];
  const m = new THREE.Group(); // the still's frame
  m.rotation.y = Math.PI / 2;
  m.scale.set(0.8, (len + 36) / 182, 0.8);
  m.position.y = -14;
  const cloth = fab(color), deep = fab(shade(color, 0.78)), accentM = fab(trim, 2);
  const lathe = (pts: number[][], mat: THREE.Material, arc = Math.PI * 2) => {
    const l = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), 40, -arc / 2, arc), mat);
    l.scale.z = 0.72;
    m.add(l);
    return l;
  };
  lathe([[0, 0], [68, 0], [73, 14], [75, 70], [78, 118], [75, 146], [60, 166], [38, 178], [0, 182]], cloth);
  put(m, new THREE.TorusGeometry(70, 10, 10, 40), deep, [0, 6, 0], [Math.PI / 2, 0, 0]).scale.set(1, 0.72, 1); // hem band
  if (suit) {
    put(m, rbox(44, 98, 8, 4), fab("#141414"), [0, 118, 56]); // shirt
    for (const x of [-1, 1]) put(m, rbox(30, 112, 9, 4), deep, [x * 30, 110, 58], [0, 0, x * 0.3]); // lapels
    put(m, rbox(16, 82, 6, 3), accentM, [0, 112, 62]); // tie
    put(m, rbox(22, 16, 8, 4), accentM, [0, 156, 62]);
    put(m, rbox(22, 12, 6, 3), accentM, [-36, 136, 60]); // pocket square
    for (const y of [40, 70]) put(m, new THREE.SphereGeometry(5, 10, 8), accentM, [10, y, 60]); // buttons
  } else {
    put(m, new THREE.TorusGeometry(64, 28, 14, 40), cloth, [0, 166, -14], [Math.PI / 2, 0, 0]).scale.set(1.15, 0.6, 1); // the hood draping on the shoulders, kept behind the face
    if (outfit === "apron") {
      // A shop apron that wraps the body: front slices of shapes turned round the body's axis, just outside the hoodie.
      const canvas = new THREE.MeshStandardMaterial({ color: "#b98a55", roughness: 0.85, side: THREE.DoubleSide, transparent: opacity < 1, opacity });
      const darker = new THREE.MeshStandardMaterial({ color: "#9c7040", roughness: 0.85, side: THREE.DoubleSide, transparent: opacity < 1, opacity });
      const strap = fab("#5e3a1e", 1);
      // Skirt to above the knee, hinged at the waist and swung back so it falls onto the thighs, not out like a board.
      const skirt = lathe([[84, -88], [80, -64], [77, -36], [77, 0]], canvas, 2.3);
      const hinge = new THREE.Group();
      hinge.position.y = 40;
      hinge.rotation.x = 0.12; // more and its hem sinks into the thighs
      m.remove(skirt);
      hinge.add(skirt);
      m.add(hinge);
      lathe([[77, 40], [78, 70], [81, 118], [78, 146]], canvas, 1.15); // bib
      lathe([[80, 2], [79, 22], [79, 48]], darker, 1.25); // front pocket
      put(m, rbox(3, 46, 4, 1.5), strap, [0, 25, 0.72 * 80 + 1]);
      for (const x of [-1, 1]) {
        for (const y of [4, 46]) put(m, new THREE.SphereGeometry(3.5, 10, 8), smooth("#d9a93a", 0.3), [x * 50, y, 0.72 * 72 + 4]);
        put(m, rbox(6, 9, 70, 3), strap, [x * 78, 40, -10]); // waist tie
      }
    } else {
      put(m, rbox(104, 56, 14, 7), deep, [0, 44, 58]); // kangaroo pocket
      for (const x of [-16, 16]) {
        put(m, new THREE.CylinderGeometry(2.6, 2.6, 56, 8), accentM, [x, 118, 62]); // drawstrings, ending below the face
        put(m, new THREE.CylinderGeometry(4.5, 4.5, 10, 10), accentM, [x, 87, 62]);
      }
    }
  }
  if (outfit === "scarf") {
    put(m, new THREE.TorusGeometry(54, 18, 12, 32), accentM, [0, 156, -6], [Math.PI / 2, 0, 0]).scale.set(1.1, 0.8, 1); // low enough to stay out of the face opening
    put(m, rbox(28, 90, 10, 5), accentM, [22, 126, 52]);
  }
  facing.add(m);
  torso.add(facing);
  root.add(torso);

  // Head, in the neck's frame like the classic hood (talk bobs it and stretches the eyes).
  const hood = new THREE.Group();
  hood.userData.head = true; // castCheck looks for it
  hood.position.copy(v3(j.head, 0)).y += 12 * talk;
  hood.rotation.z = -ang([j.head[0] - j.sh[0], j.head[1] - j.sh[1]]) - 0.1 * talk;
  const hf = new THREE.Group();
  hf.rotation.y = FACE[view];
  const h = new THREE.Group(); // the still's frame, centred on the head
  h.rotation.y = Math.PI / 2;
  h.scale.setScalar(0.88);
  const screen = new THREE.MeshPhysicalMaterial({ color: "#050505", roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, transparent: opacity < 1, opacity });
  // One head: the hood (or helmet) is an ellipsoid with a rounded-square opening cut in its front; right inside it sits the
  // face, a glossy black ellipsoid a little smaller, so the opening shows only face (never the hood's inside); a soft rim
  // runs along the opening's curved edge. Sizes in the still's units: the opening's half width/height and corner radius.
  const [OW, OH, OR] = [62, 58, 30];
  const hollow = (mat: THREE.Material, key: string) => {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHole;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHole = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vHole;").replace(
        "void main() {",
        `void main() {\n  vec2 hq = abs(vHole.xy) - vec2(${OW - OR}.0, ${OH - OR}.0);\n  if (vHole.z > 0.0 && length(max(hq, 0.0)) + min(max(hq.x, hq.y), 0.0) < ${OR}.0) discard;`,
      );
    };
    mat.customProgramCacheKey = () => `toy-hole-${key}`;
    return mat;
  };
  // r: the hood's radius; s: its squash (x, y, z); z: its centre. The face sits `gap` inside it.
  const head = (r: number, sy: number, sz: number, z: number, rimMat: THREE.Material, rimR: number) => {
    const gap = 7;
    put(h, new THREE.SphereGeometry(r, 48, 36), hollow(fab(color), "shell"), [0, 0, z]).scale.set(1, sy, sz); // front faces only: its inside never shows
    put(h, new THREE.SphereGeometry(r - gap, 48, 36), screen, [0, 0, z]).scale.set(1, sy, sz); // the face
    // The rim follows the cut edge: the rounded square's outline lifted onto the hood's surface.
    const outline = new THREE.Shape();
    outline.moveTo(-OW + OR, -OH);
    outline.lineTo(OW - OR, -OH);
    outline.absarc(OW - OR, -OH + OR, OR, -Math.PI / 2, 0, false);
    outline.lineTo(OW, OH - OR);
    outline.absarc(OW - OR, OH - OR, OR, 0, Math.PI / 2, false);
    outline.lineTo(-OW + OR, OH);
    outline.absarc(-OW + OR, OH - OR, OR, Math.PI / 2, Math.PI, false);
    outline.lineTo(-OW, -OH + OR);
    outline.absarc(-OW + OR, -OH + OR, OR, Math.PI, Math.PI * 1.5, false);
    const edge = outline.getSpacedPoints(96).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y * sy, Math.sqrt(Math.max(0, r * r - p.x * p.x - p.y * p.y)) * sz + z));
    put(h, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 160, rimR, 12, true), rimMat, [0, 0, 0]);
    // A point on the face's surface (unsquashed x, y), for the eyes.
    return (x: number, y: number, lift: number): [number, number, number] => [x, y * sy, Math.sqrt(Math.max(0, (r - gap) ** 2 - x * x - y * y)) * sz + z + lift];
  };
  let onFace: (x: number, y: number, lift: number) => [number, number, number];
  if (suit) {
    onFace = head(96, 0.95, 0.92, 0, deep, 7); // round helmet, a thin rim
    for (const x of [-1, 1]) {
      put(h, new THREE.CylinderGeometry(30, 30, 20, 28), deep, [x * 94, -4, 0], [0, 0, Math.PI / 2]); // ear pods
      put(h, new THREE.TorusGeometry(22, 3, 8, 28), accentM, [x * 105, -4, 0], [0, Math.PI / 2, 0]);
    }
  } else onFace = head(104, 1.04, 0.95, -8, fab("#efe6d2", 2), 12); // round hood, its cream lining as the rim
  // Eyes on the screen: the classic figure's mood shapes, 1.6x, glowing.
  const [eh, ew, ey, gs] = mood === "shock" ? [24, 22, 8, 70] : mood === "angry" ? [8, 19, 2, 48] : mood === "smug" ? [6, 17, 2, 44] : mood === "nervous" ? [9, 11, 5, 40] : [13, 17, 5, 52];
  const white = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: opacity < 1, opacity });
  for (const x of [-28, 28]) {
    const y = ey * 1.6 - 8;
    const eye = mood === "happy" ? put(h, new THREE.TorusGeometry(14, 4.5, 8, 20, Math.PI), white, onFace(x, y - 6, 1.5)) : put(h, rbox(ew * 1.6, eh * 1.6, 6, mood === "shock" ? 12 : 4), white, onFace(x, y, 1.5));
    if (mood === "angry") eye.rotation.z = Math.sign(x) * 0.45; // inner ends down: a frown
    eye.scale.y = 1 + 1.1 * talk;
    const glow = glowSprite(gs * 1.4 * (1 + 0.8 * talk), 0.85 * opacity);
    glow.position.set(...onFace(x, y, 6));
    h.add(glow);
  }
  if (outfit === "glasses")
    for (const x of [-28, 28]) put(h, new THREE.TorusGeometry(19, 3.2, 8, 24), accentM, onFace(x, ey * 1.6 - 8, 4));
  if (mood === "angry")
    for (const x of [-1, 1])
      for (const [k, r] of [[0, 26], [1, 32], [2, 24]]) put(h, new THREE.SphereGeometry(r, 14, 10), toon("#f4f4f4", 0.9 * opacity), [x * (118 + k * 24), 30 + k * 34, -10]);
  if (mood === "nervous") put(h, new THREE.SphereGeometry(15, 14, 10), toon("#ffffff", opacity), [100, 50, 60]).scale.set(1, 1.6, 1);
  hf.add(h);
  if (hat) {
    const hm = hatMesh(hat, opacity, accent); // sized for the classic hood (top at y ≈ 61, brims at y ≈ 48)
    const tall = hat === "tophat" ? 1.15 : 1.6; // a classic-height top hat towers over the big head
    hm.scale.set(1.6, tall, 1.6);
    hm.position.y = (suit ? 72 : 86) - 48 * tall; // the brim sits just into the hood or helmet
    if (hat === "tophat") // near black, like the approved still; the band keeps its accent
      hm.traverse((o) => o instanceof THREE.Mesh && (o.material as THREE.MeshToonMaterial).color.getHexString() === "4a4a4a" && (o.material as THREE.MeshToonMaterial).color.set("#1c1c1c"));
    hf.add(hm);
  }
  hood.add(hf);
  root.add(hood);
  arm(out(j.armR, 65), side ? 74 : 0, false); // the near arm last, over the body
  return root;
}

// A hat in the hood's frame (face toward +x, the hood's top at y ≈ 61), sitting a little into the hood so it hugs it.
function hatMesh(hat: Hat, opacity: number, accent?: string) {
  const g = new THREE.Group();
  const m = (grey: string) => toon(grey, opacity);
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, [x, y, z]: [number, number, number], rz = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.z = rz;
    g.add(o);
    return o;
  };
  const cyl = (top: number, bottom: number, h: number) => new THREE.CylinderGeometry(top, bottom, h, 32);
  if (hat === "captain" || hat === "police") {
    const [top, band] = hat === "captain" ? ["#f2f2f2", accent ?? "#1a1a1a"] : ["#4a4a4a", accent ?? "#1a1a1a"];
    put(cyl(54, 54, 18), m(band), [0, 52, 0]);
    put(cyl(64, 54, 22), m(top), [0, 72, 0]);
    put(new RoundedBoxGeometry(44, 5, 84, 2, 2), m("#111111"), [62, 46, 0], -0.3); // visor over the face
    put(new RoundedBoxGeometry(6, 14, 14, 2, 2), m("#d8d8d8"), [56, 64, 0]); // badge
  } else if (hat === "hardhat") {
    put(new THREE.SphereGeometry(62, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), m("#e4e4e4"), [0, 44, 0]).scale.y = 0.85;
    put(cyl(70, 72, 5), m("#e4e4e4"), [10, 44, 0]); // brim, longer at the front
  } else if (hat === "chef") {
    put(cyl(54, 54, 28), m("#f4f4f4"), [0, 56, 0]);
    put(new THREE.SphereGeometry(62, 32, 16), m("#f4f4f4"), [0, 104, 0]).scale.y = 0.75;
  } else if (hat === "straw") {
    put(cyl(112, 112, 4), m("#c9c9c9"), [0, 48, 0]);
    put(cyl(50, 56, 34), m("#c9c9c9"), [0, 66, 0]);
    put(cyl(57, 57, 10), m(accent ?? "#2a2a2a"), [0, 54, 0]);
  } else if (hat === "crown") {
    put(cyl(56, 56, 24), m("#dcdcdc"), [0, 58, 0]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      put(new THREE.ConeGeometry(11, 30, 12), m("#dcdcdc"), [Math.cos(a) * 50, 84, Math.sin(a) * 50]);
      put(new THREE.SphereGeometry(6, 12, 8), m("#ffffff"), [Math.cos(a) * 50, 101, Math.sin(a) * 50]);
    }
  } else {
    put(cyl(82, 82, 5), m("#4a4a4a"), [0, 48, 0]); // mid grey, not black: it has to read on the dark backgrounds
    put(cyl(50, 50, 110), m("#4a4a4a"), [0, 105, 0]);
    put(cyl(51, 51, 14), m(accent ?? "#bdbdbd"), [0, 58, 0]);
  }
  return g;
}

// An outfit item. apron/suit/scarf sit in the hoodie's frame (hip at 0, up to the shoulders at `len`, front at x = 40,
// sides at z = ±50); glasses sit on the hood's face opening (eyes at x ≈ 58, y = `ey`, z = ±17). `accent` colours the
// apron, the tie, the scarf or the frames.
function outfitMesh(outfit: Outfit, len: number, color: string, accent: string | undefined, opacity: number, ey = 5) {
  const g = new THREE.Group();
  const put = (geo: THREE.BufferGeometry, c: THREE.ColorRepresentation, [x, y, z]: [number, number, number], rx = 0) => {
    const o = new THREE.Mesh(geo, toon(c, opacity));
    o.position.set(x, y, z);
    o.rotation.x = rx;
    g.add(o);
    return o;
  };
  const rb = (x: number, y: number, z: number) => new RoundedBoxGeometry(x, y, z, 2, Math.min(x, y, z) / 2 - 0.5);
  if (outfit === "apron") {
    const c = accent ?? "#333333"; // dark: a white apron vanished on the white figure (user, 2026-12-04)
    put(rb(5, len * 0.85, 70), c, [42, len * 0.38, 0]); // the bib and skirt over the hoodie's front
    put(rb(86, 8, 106), c, [0, len * 0.42, 0]); // waist tie around the body
  } else if (outfit === "suit") {
    const lapel = new THREE.Color(color).multiplyScalar(0.35);
    for (const z of [-1, 1]) put(rb(5, len * 0.55, 18), lapel, [42, len * 0.68, z * 17], z * 0.38); // the V of the jacket
    put(rb(5, len * 0.5, 13), accent ?? "#222222", [43.5, len * 0.6, 0]); // tie
    put(rb(6, 12, 16), accent ?? "#222222", [43.5, len - 6, 0]); // knot
  } else if (outfit === "scarf") {
    const c = accent ?? "#bbbbbb";
    const wrap = put(new THREE.TorusGeometry(48, 14, 10, 28), c, [0, len + 4, 0], Math.PI / 2);
    wrap.scale.set(0.9, 1.1, 1);
    put(rb(6, 80, 24), c, [44, len - 40, 16]); // the tail hanging down the front
  } else {
    const c = accent ?? "#dddddd";
    for (const z of [-17, 17]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(13, 2.6, 8, 20), toon(c, opacity));
      ring.rotation.y = Math.PI / 2;
      ring.position.set(61, ey, z);
      g.add(ring);
    }
    put(new THREE.CylinderGeometry(2.2, 2.2, 10, 8), c, [61, ey, 0], Math.PI / 2); // bridge
  }
  return g;
}

// Seeded value noise (0..1) on an n×n grid that tiles; no Math.random so every frame renders the same.
function noise(n: number, cell: number, seed: number) {
  const h = (x: number, y: number) => {
    const s = Math.sin(((x % (n / cell)) * 127.1 + (y % (n / cell)) * 311.7 + seed) * 43758.5453);
    return s - Math.floor(s);
  };
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), u = sm(gx - x0), v = sm(gy - y0);
    const a = h(x0, y0), b = h(x0 + 1, y0), c = h(x0, y0 + 1), d = h(x0 + 1, y0 + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

// Surface grain for stone(), one greyscale tile per kind, made once.
export type Kind = "concrete" | "wood" | "asphalt" | "metal" | "fabric";
const grains = new Map<string, THREE.Texture>();
function grain(kind: Kind, repeat: number) {
  const key = `${kind}${repeat}`;
  const hit = grains.get(key);
  if (hit) return hit;
  let base = grains.get(kind);
  if (!base) {
    const n = 256;
    const c = document.createElement("canvas");
    c.width = c.height = n;
    const g = c.getContext("2d")!;
    const img = g.createImageData(n, n);
    const big = noise(n, 32, 1), mid = noise(n, 8, 2), fine = noise(n, 2, 3), streak = noise(n, 4, 4);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        // 0..1 brightness; the material's colour sets the grey, this only varies it a little.
        const v =
          kind === "wood" ? 0.84 + 0.08 * Math.sin((y + big(x, y) * 30) * 0.12) + fine(x, y) * 0.08
          : kind === "metal" ? 0.82 + streak(x * 0.05, y) * 0.18
          : kind === "asphalt" ? 0.7 + fine(x, y) * 0.3 * (fine(y, x) > 0.7 ? 1.4 : 1)
          : kind === "fabric" ? 0.82 + 0.1 * ((x + y) % 4 < 2 ? 1 : 0) + fine(x, y) * 0.08
          : 0.72 + big(x, y) * 0.12 + mid(x, y) * 0.1 + fine(x, y) * 0.08;
        const b = Math.round(255 * Math.min(1, v));
        img.data.set([b, b, b, 255], (y * n + x) * 4);
      }
    g.putImageData(img, 0, 0);
    base = new THREE.CanvasTexture(c);
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    grains.set(kind, base);
  }
  const t = base.clone();
  t.repeat.set(repeat, repeat);
  t.needsUpdate = true;
  grains.set(key, t);
  return t;
}

// The world's material: a grey surface with real light, shadow and a little grain (concrete, wood, asphalt, metal,
// fabric). `repeat` tiles the grain; raise it on big surfaces (a 3000-wide floor: 8) so the grain stays fine.
// Use toon() only for the character, so it stands out from the world.
export function stone(color: THREE.ColorRepresentation, kind: Kind = "concrete", repeat = 2) {
  const t = grain(kind, repeat);
  const metal = kind === "metal";
  return new THREE.MeshStandardMaterial({ color, map: t, bumpMap: t, bumpScale: metal ? 0.3 : 0.8, roughness: metal ? 0.35 : kind === "asphalt" ? 0.95 : 0.8, metalness: metal ? 0.6 : 0 });
}

// A word or number standing in the world (a price tag, a bar's value, a sign): a flat card facing +z, `size` units
// tall, in the headline font. Turn it with rotation.y like any object.
const labels = new Map<string, THREE.CanvasTexture>();
export function label3d(text: string, size = 120, color = "#ffffff") {
  const key = `${text}|${color}`;
  let tex = labels.get(key);
  if (!tex) {
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    const f = `200px ${font.impact}`;
    g.font = f;
    c.width = Math.ceil(g.measureText(text).width) + 40;
    c.height = 260;
    g.font = f; // resizing the canvas resets it
    g.fillStyle = color;
    g.textBaseline = "middle";
    g.fillText(text, 20, 135);
    tex = new THREE.CanvasTexture(c);
    if (labels.size > 200) labels.clear();
    labels.set(key, tex);
  }
  const img = tex.image as HTMLCanvasElement;
  return new THREE.Mesh(new THREE.PlaneGeometry((size * img.width) / img.height, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
}

// Build check for 3D worlds: each named character's (rimLight) head must be in frame and not hidden behind a solid. The
// stills step (server/bots/remotion.ts renderStills) reads DRAW_BLOCKED and sends the scene back to be redrawn.
// Edge 0.78 of the view: a bled <Three> overscans 12% a side, so that's about the canvas edge.
function castCheck(scene: THREE.Scene, cam: THREE.Camera) {
  scene.updateMatrixWorld(true);
  cam.updateMatrixWorld();
  const eye = cam.getWorldPosition(new THREE.Vector3());
  const castOf = (o: THREE.Object3D | null): string | undefined => (o ? o.userData.cast ?? castOf(o.parent) : undefined);
  const solids: THREE.Object3D[] = [];
  scene.traverse((m) => {
    const mat = m instanceof THREE.Mesh ? (m.material as THREE.Material) : null;
    if (mat && !mat.transparent && mat.side !== THREE.BackSide) solids.push(m);
  });
  const ray = new THREE.Raycaster();
  ray.camera = cam;
  const out: string[] = [];
  scene.traverse((o) => {
    const who = o.userData.head ? castOf(o) : undefined;
    if (!who) return;
    const head = o.getWorldPosition(new THREE.Vector3());
    const seen = (p: THREE.Vector3) => {
      const n = p.clone().project(cam);
      return n.z < 1 && Math.abs(n.x) < 0.78 && Math.abs(n.y) < 0.78;
    };
    // Fully out of frame is a choice (a macro on a prop); the body in frame with the head cut off is a broken shot.
    let rig: THREE.Object3D | null = o;
    while (rig && !rig.userData.cast) rig = rig.parent;
    if (!seen(head)) {
      if (rig && seen(rig.getWorldPosition(new THREE.Vector3()))) out.push(`the ${who} character's head is cut off by the frame edge while its body is in view`);
      return;
    }
    const dist = eye.distanceTo(head);
    ray.set(eye, head.clone().sub(eye).normalize());
    ray.far = dist;
    const hit = ray.intersectObjects(solids, false)[0];
    if (hit && !castOf(hit.object)) { // another character in front (over the shoulder) is fine

      const size = new THREE.Box3().setFromObject(hit.object).getSize(new THREE.Vector3());
      out.push(`a solid ${size.toArray().map(Math.round).join("x")} (${hit.object.parent?.type ?? "mesh"}) blocks the camera's view of the ${who} character, ${Math.round(hit.distance)} units from the camera: the camera is behind a wall or object`);
    }
  });
  if (out.length) console.log(`DRAW_BLOCKED ${out.join("; ")}`);
}

// Renders a scene to a PNG data URL with the channel's lighting, then frees what the scene made. `world`: the 3D
// world look (soft shadows from the sun, sky/ground fill, depth haze) for <Three>; the character alone (figure3d) stays flat-lit.
export function snap(scene: THREE.Scene, cam: THREE.Camera, w: number, h: number, px: number, world = false) {
  if (cam instanceof THREE.PerspectiveCamera && cam.aspect !== w / h) {
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  // Time of day, set by a drawing as scene.userData.light: "low" is a late sun raking across (long shadows, the
  // story's climax), "night" a dim moon. Monochrome, so the light itself has to tell the hour.
  const time = world ? (scene.userData.light as string | undefined) ?? "day" : "day";
  const [power, dir, fill] = time === "low" ? [3.8, [600, 110, 220], 0.35] : time === "night" ? [0.9, [-250, 500, 300], 0.18] : [world ? 3.2 : 2.8, [250, 450, 600], 0.75];
  const sun = new THREE.DirectionalLight("#ffffff", power);
  sun.position.set(dir[0], dir[1], dir[2]);
  scene.add(new THREE.AmbientLight("#ffffff", world ? 0.15 : 0.55), sun);
  gl ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.shadowMap.enabled = world;
  if (world) {
    scene.add(new THREE.HemisphereLight("#ffffff", "#202020", fill));
    // The sun's shadow covers the scene's bounds, from the same direction as before. Ground that runs off into the
    // haze (userData.ground) is left out, or the shadow map would be spread over it and every shadow would blur.
    const b = new THREE.Box3();
    scene.traverse((m) => {
      if (m instanceof THREE.Mesh && !m.userData.ground) b.expandByObject(m);
    });
    if (b.isEmpty()) b.setFromObject(scene);
    const r = Math.max(500, b.getBoundingSphere(new THREE.Sphere()).radius);
    const c = b.getCenter(new THREE.Vector3());
    sun.position.copy(c).add(new THREE.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(r * 2));
    sun.target.position.copy(c);
    scene.add(sun.target);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = r / 1500;
    sun.shadow.radius = 1.5;
    scene.traverse((m) => {
      if (m instanceof THREE.Mesh && !(m.material instanceof THREE.MeshBasicMaterial)) m.castShadow = m.receiveShadow = true;
    });
    // Haze: things far beyond the scene fade toward black. Measured from the scene's size as well as the camera's
    // distance, so a camera inside the scene (first person) still sees across it.
    const d = Math.max(cam.position.distanceTo(c), r, 1500);
    scene.fog ??= new THREE.Fog("#000000", d * 1.5, d * 4.5);
  }
  if (world) castCheck(scene, cam);
  gl.setPixelRatio(1);
  gl.setSize(Math.round(w * px), Math.round(h * px), false);
  gl.setClearColor(0x000000, 0);
  gl.render(scene, cam);
  const href = gl.domElement.toDataURL("image/png");
  scene.traverse((m) => {
    if (!(m instanceof THREE.Mesh || m instanceof THREE.Sprite || m instanceof THREE.Line)) return;
    if (m.geometry !== ball) m.geometry.dispose();
    for (const x of [m.material].flat()) x.dispose();
  });
  return href;
}

// The SVG Figure's body as an image covering x, y, w, h in its local units (hip at 0,0, y down). `s` sets resolution.
export function figure3d(j: Joints, trail: Joints[], view: View, color: string, back: string, s: number, pinned = false, hat?: Hat, mood?: Mood, talk = 0, outfit?: Outfit, accent?: string, look?: Look, armsOnly = false): Img {
  const px = Math.min(4, Math.max(0.6, s * 2)); // pixels per local unit: 2x oversampled, up to a 2x figure (covers, avatar)
  const key = JSON.stringify([j, trail, view, color, back, px.toFixed(2), pinned, hat, mood, talk.toFixed(2), outfit, accent, look, toy, armsOnly]);
  const hit = cache.get(key);
  if (hit) return hit;

  const pts = [j, ...trail].flatMap((g) => [g.sh, g.head, ...g.armL, ...g.armR, ...g.legL, ...g.legR]);
  const m = toy ? 230 : hat || mood === "angry" ? 160 : 100; // room for the hat, the hood, the body's depth turned by the yaw, and the limb radius
  const x = Math.min(...pts.map((p) => p[0])) - m;
  const y = Math.min(...pts.map((p) => p[1])) - m;
  const w = Math.max(...pts.map((p) => p[0])) + m - x;
  const h = Math.max(...pts.map((p) => p[1])) + m - y;

  const scene = new THREE.Scene();
  const world = new THREE.Group();
  world.rotation.y = YAW[view];
  if (!armsOnly) trail.forEach((g, i) => world.add(rig(g, view, back, back, 0.2 / (i + 1), true, pinned)));
  world.add(rig(j, view, color, back, 1, armsOnly ? "arms" : false, pinned, hat, mood, talk, outfit, accent, look));
  scene.add(world);
  const cam = new THREE.OrthographicCamera(x, x + w, -y, -(y + h), 1, 4000);
  cam.position.z = 2000;
  const img = { href: snap(scene, cam, w, h, px), x, y, w, h };

  if (cache.size > 300) cache.clear();
  cache.set(key, img);
  return img;
}

// A 3D layer in a drawing: `scene` seen by `camera`, drawn into `box` (stage(t), or a box from split/row). Build the
// scene fresh every frame from useCurrentFrame(); it's lit for you (soft shadows, haze) and freed after. A perspective
// camera's aspect is set to the box's. `glow` puts the scene's glow filter on the whole layer. The layer's edges fade
// out, so a floor that runs past the view melts into the background. `bleed`: the world fills the whole canvas edge
// to edge instead (no box, no fade), with the captions on top of it.
type Box = { left: number; top: number; width: number; height: number };
export function Three({ box: given, scene, camera, glow = false, opacity = 1, bleed = false }: { box?: Box; scene: THREE.Scene; camera: THREE.Camera; glow?: boolean; opacity?: number; bleed?: boolean }) {
  const id = `three${useId().replace(/[^\w-]/g, "")}`;
  const cv = useContext(Canvas);
  // Bled worlds overscan the canvas by 12% a side, so the scene's 2D camera moves (pan, track, focus) never show an edge.
  const o = 0.12;
  const box = bleed || !given ? { left: -cv.W * o, top: -cv.H * o, width: cv.W * (1 + 2 * o), height: cv.H * (1 + 2 * o) } : given;
  // Supersampled (about 1.6 px per canvas px), so edges stay crisp when the scene's camera move zooms in.
  const href = snap(scene, camera, box.width, box.height, Math.min(1.7, 3800 / Math.max(box.width, box.height)), true);
  if (bleed || !given) return <image href={href} x={box.left} y={box.top} width={box.width} height={box.height} opacity={opacity} filter={glow ? "url(#glow)" : undefined} />;
  const fe = Math.min(box.width, box.height) * 0.09; // feather width
  return (
    <>
      <defs>
        <filter id={`${id}b`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={fe / 2} />
        </filter>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x={box.left} y={box.top} width={box.width} height={box.height}>
          <rect x={box.left + fe} y={box.top + fe} width={box.width - 2 * fe} height={box.height - 2 * fe} fill="#fff" filter={`url(#${id}b)`} />
        </mask>
      </defs>
      <g mask={`url(#${id}m)`}>
        <image href={href} x={box.left} y={box.top} width={box.width} height={box.height} opacity={opacity} filter={glow ? "url(#glow)" : undefined} />
      </g>
    </>
  );
}
