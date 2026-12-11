import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { STAND, VICTORY, hooded, mix, run, walk, type Pose } from "./components/Mono.tsx";
import type { Hat, Mood, Outfit } from "./components/Figure3D.tsx";
import type { DrawnSound } from "./drawn.tsx";
import { makeProps } from "./props3d.ts";
import { SURFACES, moneyMats, print, surface } from "./surfaces.ts";
import { TOON, toonSurface } from "./toon.ts";
import { FPS, H, W, font } from "./theme.ts";

// The kit a "how to build" Short's one world is written with (projects/{id}/draw/world.tsx; prompts/draw-howto.md
// documents it, remotion/World.tsx plays it). Units are metres, y is up, the camera looks from +z. The scene is built
// once; every animation is a pure function of the frame, so any frame can be rendered on its own.

export type V3 = [number, number, number];
type SceneIn = { start?: number; end?: number };
type WordIn = { word: string; start: number; scene: number };
type Target = THREE.Object3D | V3 | (THREE.Object3D | V3)[];
export type CamOpts = { yaw?: number; pitch?: number; fill?: number; dur?: number; cut?: boolean; follow?: boolean; size?: number };
type Shot = Required<Omit<CamOpts, "size">> & { f: number; target: Target; size: number; box?: THREE.Box3; drift: number };
type View = { c: THREE.Vector3; yaw: number; pitch: number; dist: number };
type Act = { f0: number; f1: number; pose: (f: number) => Pose; moving?: boolean };
type Look = { color?: string; hat?: Hat; outfit?: Outfit; accent?: string; mood?: Mood; pants?: string; shoes?: string };

const D = Math.PI / 180;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const span = (f: number, a: number, b: number) => (b <= a ? (f >= a ? 1 : 0) : clamp01((f - a) / (b - a)));
const smooth = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, "");
// The same "random" numbers every render.
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const PERSON = 1.7 / 480; // hooded() is ~480 units tall
export const FOV = 32;
const TAN = Math.tan((FOV / 2) * D);

// Box-projects a shape's surface in metres, so it never stretches over a long wall. Wood runs along the piece.
function metreUV(g: THREE.BufferGeometry, grain = false, sides = false) {
  const [p, n] = [g.attributes.position, g.attributes.normal];
  g.computeBoundingBox();
  const size = g.boundingBox!.getSize(new THREE.Vector3()).toArray();
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    let axis: number;
    if (sides) axis = Math.floor(i / (p.count / 6)) >> 1; // a rounded box: its six sides in order, so no seam at the edges
    else {
      const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
      axis = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2;
    }
    let [a, b] = [[2, 1], [0, 2], [0, 1]][axis];
    if (grain && size[b] > size[a]) [a, b] = [b, a];
    const at = [p.getX(i), p.getY(i), p.getZ(i)];
    uv[i * 2] = at[a];
    uv[i * 2 + 1] = at[b];
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

export type MatName = string;

// A glowing thing's own colour, how strongly it shines by itself, and the colour of the light it throws.
const GLOW = {
  green: ["#00a03c", 0.55, "#1fff6e"], gold: ["#f09000", 0.5, "#ffb02e"], red: ["#e01010", 0.6, "#ff2a1f"], blue: ["#0a62e0", 0.6, "#3a86ff"],
  warm: ["#ff9d3c", 0.8, "#ffa24a"], pink: ["#e8188c", 0.7, "#ff3fae"], cyan: ["#00a8c8", 0.6, "#35e0ff"], purple: ["#7a2be0", 0.8, "#9a55ff"],
} as const;
export type Glow = keyof typeof GLOW;
const LIGHTS = 24; // real lights at once, always this many: a changing count would rebuild every material

const MAX_CAPS = 12;
const MAX_PITS = 6;
let puffTex: THREE.Texture | undefined;
function puffMap() {
  if (puffTex) return puffTex;
  const c = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,.8)");
  r.addColorStop(0.5, "rgba(255,255,255,.3)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return (puffTex = new THREE.CanvasTexture(c));
}

// A light's halo: bright at the bulb and gone long before its edge, so it never shows as a disc.
let haloTex: THREE.Texture | undefined;
function haloMap() {
  if (haloTex) return haloTex;
  const c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 16; i++) r.addColorStop(i / 16, `rgba(255,255,255,${0.9 * (1 - i / 16) ** 3.2})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return (haloTex = new THREE.CanvasTexture(c));
}

// toon: the Pinoy drama look (remotion/drama.ts adds its people and places).
export function makeWorld({ scenes, words, toon = false }: { scenes: SceneIn[]; words: WordIn[]; toon?: boolean }) {
  const root = new THREE.Scene();
  const total = Math.ceil((scenes.at(-1)?.end ?? 1) * FPS);
  const effects: ((f: number) => void)[] = []; // run in the order they were written
  const late: ((f: number) => void)[] = []; // things carried by other things, after those have moved
  const marks: number[] = []; // frames where something starts, for the "nothing moves" check
  const shots: Shot[] = [];
  const hits: { f: number; k: number }[] = []; // heavy landings shake the camera
  const sounds: { id: string; f: number; vol: number }[] = [];
  const beds: { id: string; f0: number; f1: number; vol: number }[] = [];
  const animated = new Map<THREE.Object3D, { p: THREE.Vector3; r: THREE.Euler; s: THREE.Vector3 }>();
  const entered = new Set<THREE.Object3D>();
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const painted: (() => void)[] = []; // words are painted again once the headline font has loaded

  const num = (f: number, what: string) => {
    if (!Number.isFinite(f)) throw new Error(`${what}: the frame is ${f}, not a number`);
    return f;
  };
  // Objects an effect moves go back to where they were built at the start of each frame.
  const track = (o: THREE.Object3D) => {
    if (!(o instanceof THREE.Object3D)) throw new Error("that needs an object made by w (w.box, w.group, w.person…)");
    if (!animated.has(o)) animated.set(o, { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() });
  };
  const fx = (o: THREE.Object3D, f0: number, fn: (f: number) => void) => {
    track(o);
    marks.push(num(f0, "animation"));
    effects.push(fn);
  };
  // An object's first entrance hides it until then; later ones (a second drop) leave it be until they start.
  const enter = (o: THREE.Object3D, start: number) => {
    const first = !entered.has(o);
    entered.add(o);
    return (f: number) => {
      if (f >= start) o.visible = true;
      else if (first) o.visible = false;
      return f >= start;
    };
  };
  const add = <T extends THREE.Object3D>(o: T, parent: THREE.Object3D = root): T => (parent.add(o), o);

  // ---- the words ----
  const at = (scene: number, word: string, nth = 1) => {
    const said = words.filter((w) => w.scene === scene - 1);
    const w = said.filter((x) => norm(x.word) === norm(word))[nth - 1];
    if (!w) throw new Error(`scene ${scene} has no word "${word}"${nth > 1 ? ` #${nth}` : ""}; it says: ${said.map((x) => x.word).join(" ")}`);
    return Math.round(w.start * FPS);
  };
  const start = (scene: number) => Math.round((scenes[scene - 1]?.start ?? 0) * FPS);
  const end = (scene: number) => Math.round((scenes[scene - 1]?.end ?? total / FPS) * FPS);

  // ---- materials and shapes (pos = the middle of the shape's bottom) ----
  const mat = (name: MatName = "concrete", shade = 1) => {
    const key = `${name}${shade}`;
    if (!mats.has(key)) {
      const m = name === "glass" ? new THREE.MeshStandardMaterial({ color: "#a9c6d6", transparent: true, opacity: 0.26, roughness: 0.04, metalness: 0.1, depthWrite: false }) : toon ? (toonSurface(name, shade) as unknown as THREE.MeshStandardMaterial | null) : surface(name, shade);
      if (!m) throw new Error(`no material "${name}"; there are glass, ${(toon ? Object.keys(TOON) : SURFACES).join(", ")}, or a "#rrggbb"`);
      mats.set(key, m);
    }
    return mats.get(key)!;
  };
  // The real colours, lit from inside: the money (green, gold) and the lights of the place. Whatever is made of one
  // also throws that colour on what stands around it (see "the light").
  const glowOf = (c: Glow) => {
    if (!GLOW[c]) throw new Error(`no light colour "${c}"; there are ${Object.keys(GLOW).join(", ")}`);
    return GLOW[c];
  };
  const glowMat = (c: Glow = "green", k = 1) => {
    const key = `glow${c}${k}`;
    if (!mats.has(key)) {
      const [color, own] = glowOf(c);
      const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: own * k, roughness: 0.5 });
      m.userData.lit = { c, k };
      mats.set(key, m);
    }
    return mats.get(key)!;
  };
  type M = MatName | THREE.Material;
  // uv "own": the shape brings its own in metres; a printed material always keeps the shape's 0–1 ones.
  const mesh = (g: THREE.BufferGeometry, m: M, pos: V3, lift: number, parent?: THREE.Object3D, uv: "box" | "flat" | "own" = "flat") => {
    const own = typeof m === "string" ? mat(m) : m;
    g.translate(0, lift, 0);
    if (uv !== "own" && !own.userData.print) metreUV(g, own.userData.grain, uv === "box");
    const o = new THREE.Mesh(g, own);
    if (own.userData.grain) { // no two pieces cut from the same spot of the tree
      const [u, v] = [Math.abs(pos[0] * 7.31 + pos[1] * 3.17 + lift) % 1, Math.abs(pos[2] * 5.77 + pos[0] * 2.13 + lift * 3) % 1];
      const q = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < q.count; i++) q.setXY(i, q.getX(i) + u, q.getY(i) + v);
    }
    o.castShadow = o.receiveShadow = true;
    o.position.set(...pos);
    return add(o, parent);
  };
  // Edges are barely rounded: enough to catch the light, not enough to look like a toy.
  const box = (size: V3, pos: V3, m: M = "concrete", parent?: THREE.Object3D, round = Math.min(0.012, ...size.map((s) => s * 0.18))) =>
    mesh(new RoundedBoxGeometry(...size, 2, round), m, pos, size[1] / 2, parent, "box");
  // A shape turned on a lathe round y: [radius, height] from one end to the other. Corners stay sharp, curves smooth.
  const lathe = (profile: [number, number][], pos: V3, m: M = "steel", parent?: THREE.Object3D, seg = 48) => {
    const pts: THREE.Vector2[] = [];
    profile.forEach(([r, y], i) => {
      const [a, b] = [profile[i - 1], profile[i + 1]];
      const bend = a && b ? Math.abs(shortest(Math.atan2(b[1] - y, b[0] - r) - Math.atan2(y - a[1], r - a[0]))) : 0;
      for (let k = 0; k < (bend > 0.6 ? 2 : 1); k++) pts.push(new THREE.Vector2(Math.max(0, r), y));
    });
    if (profile.reduce((s, [r, y], i) => { const [r2, y2] = profile[(i + 1) % profile.length]; return s + r * y2 - r2 * y; }, 0) < 0) pts.reverse(); // outside out, whichever way it was written
    const g = new THREE.LatheGeometry(pts, seg);
    const own = typeof m === "string" ? mat(m) : m;
    const [p, n, q] = [g.attributes.position, g.attributes.normal, g.attributes.uv as THREE.BufferAttribute];
    const big = Math.max(...pts.map((x) => x.x));
    let run = 0;
    const along = pts.map((x, i) => (run += i ? x.distanceTo(pts[i - 1]) : 0));
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(n.getY(i)) > 0.9) q.setXY(i, p.getX(i), p.getZ(i)); // flat ends
      else {
        const round = q.getX(i) * Math.PI * 2 * big, up = along[i % pts.length];
        if (own.userData.grain) q.setXY(i, up, round);
        else q.setXY(i, round, up);
      }
    }
    return mesh(g, own, pos, 0, parent, "own");
  };
  const cyl = (r: number, h: number, pos: V3, m: M = "concrete", parent?: THREE.Object3D, r2 = r) => {
    const b = Math.min(0.01, h * 0.2, Math.min(r, r2) * 0.2);
    const k = ((r2 - r) / h) * b;
    return lathe([[0, 0], [Math.max(0, r - b), 0], [r + k, b], [r2 - k, h - b], [Math.max(0, r2 - b), h], [0, h]], pos, m, parent, r < 0.03 ? 12 : r < 0.12 ? 28 : 56);
  };
  // An upright prism: a hexagonal nut, a lamp's panes.
  const poly = (sides: number, r: number, h: number, pos: V3, m: M = "steel", parent?: THREE.Object3D, r2 = r) => mesh(new THREE.CylinderGeometry(r2, r, h, sides).toNonIndexed(), m, pos, h / 2, parent);
  const ball = (r: number, pos: V3, m: M = "concrete", parent?: THREE.Object3D) => mesh(new THREE.SphereGeometry(r, r < 0.04 ? 12 : 32, r < 0.04 ? 8 : 22), m, pos, r, parent);
  const ring = (r: number, thick: number, pos: V3, m: M = "steel", parent?: THREE.Object3D) => mesh(new THREE.TorusGeometry(r, thick, 14, 64), m, pos, 0, parent);
  // A flat outline ([x, y] points in order, facing +z) given depth, centred on pos's z: brackets, gables, blades, machine bodies.
  const extrude = (outline: [number, number][], depth: number, pos: V3, m: M = "steel", parent?: THREE.Object3D, { bevel = 0.008, holes = [], taper = 1 }: { bevel?: number; holes?: THREE.Path[]; taper?: number } = {}) => {
    const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes.push(...holes);
    const b = Math.min(bevel, depth * 0.3);
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 48 });
    g.translate(0, 0, -(depth - b * 2) / 2);
    if (taper !== 1) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 1 + (taper - 1) * (p.getZ(i) / depth + 0.5); p.setXY(i, p.getX(i) * k, p.getY(i) * k); }
    }
    return mesh(g, m, pos, 0, parent);
  };
  // A round bar bent through points: pipes, cables, handles, ropes.
  const tube = (points: V3[], r: number, m: M = "steel", parent?: THREE.Object3D) => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal"), points.length * 8, r, 12);
    const o = mesh(g, m, [0, 0, 0], 0, parent);
    for (const e of [points[0], points.at(-1)!]) mesh(new THREE.SphereGeometry(r, 12, 8), m, e, 0, o); // closed ends
    return o;
  };
  // A rough natural lump: a boulder, ore, a nugget, a heap of earth. pos is the middle of its foot.
  const lump = (r: number, pos: V3, m: M = "rock", parent?: THREE.Object3D, { rough = 0.28 }: { rough?: number } = {}) => {
    const facets = new THREE.IcosahedronGeometry(r, r > 0.25 ? 9 : 5);
    facets.deleteAttribute("normal");
    facets.deleteAttribute("uv");
    const g = mergeVertices(facets); // shared corners: smooth, not cut like a gem
    const s = pos[0] * 13.7 + pos[1] * 5.3 + pos[2] * 9.1 + r * 31;
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).divideScalar(r);
      const wave = (f: number, o: number) => Math.sin(v.x * f + s + o) * Math.sin(v.y * f * 1.13 + s * 1.7 + o) * Math.sin(v.z * f * 0.91 + s * 0.6 + o);
      v.multiplyScalar(r * (1 + rough * (wave(2.6, 0) * 1.1 + wave(5.7, 2) * 0.5 + wave(12, 4) * 0.22)));
      p.setXYZ(i, v.x, v.y * 0.82, v.z);
    }
    g.computeVertexNormals();
    return mesh(g, m, pos, r * 0.74, parent);
  };
  const sheet = (g: THREE.BufferGeometry, pos: V3, m: M, parent?: THREE.Object3D) => {
    const own = (typeof m === "string" ? mat(m) : m).clone();
    own.side = THREE.DoubleSide;
    g.computeVertexNormals();
    return mesh(g, own, pos, 0, parent, "own");
  };
  // Cloth lying on a thing [x, z] wide, hanging over its front and back by `drop` in folds; pos is the middle of its top.
  const cloth = ([cw, cd]: [number, number], pos: V3, m: M = "fabric", parent?: THREE.Object3D, { drop: hang = 0.3, folds = 9 } = {}) => {
    const full = cd + hang * 2;
    const g = new THREE.PlaneGeometry(cw, full, 72, 72);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const [x, s] = [p.getX(i), p.getY(i)];
      const over = Math.max(0, Math.abs(s) - cd / 2);
      const k = over / hang;
      const fold = Math.sin((x / cw) * Math.PI * 2 * folds + s) * 0.028 * k;
      uv.setXY(i, x, s);
      p.setXYZ(i, x + 0.012 * Math.sin(s * 9), over ? -over - 0.004 + Math.sin(x * 7) * 0.02 * k : 0.012 + 0.008 * Math.sin(x * 11 + s * 5) * Math.sin(s * 7 + x * 3), Math.sign(s) * (Math.min(Math.abs(s), cd / 2) + 0.012 * Math.min(1, over * 30) + fold + 0.02 * k));
    }
    return sheet(g, pos, m, parent);
  };
  // A curtain or banner hanging in pleats, facing +z; pos is the middle of its bottom.
  const drape = ([dw, dh]: [number, number], pos: V3, m: M = "velvet", parent?: THREE.Object3D) => {
    const g = new THREE.PlaneGeometry(dw, dh, 64, 24);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [p.getX(i), p.getY(i)];
      const a = (x / dw) * Math.PI * 2 * Math.max(3, Math.round(dw / 0.075));
      uv.setXY(i, x, y);
      p.setXYZ(i, x + Math.sin(a * 2) * 0.006, y + dh / 2, Math.sin(a) * 0.028 * (0.75 + 0.25 * Math.sin(y * 3 + 1)));
    }
    return sheet(g, pos, m, parent);
  };
  const group = (pos: V3 = [0, 0, 0], parent?: THREE.Object3D) => {
    const g = new THREE.Group();
    g.position.set(...pos);
    return add(g, parent);
  };
  // Painted words on a thing, facing +z; pos is the middle of the words.
  const text = (words: string, height: number, pos: V3, color = "#f4f4f4", parent?: THREE.Object3D, halo?: string) => {
    const c = document.createElement("canvas");
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    card.userData.noRay = true;
    card.renderOrder = 2; // after the thing it is painted on, also when that can go see-through
    const paint = () => {
      const g = c.getContext("2d")!;
      g.font = `200px ${font.impact}`;
      const pad = halo ? 70 : 0; // room for a neon word's glow
      [c.width, c.height] = [Math.ceil(g.measureText(words).width) + 20 + pad * 2, 230 + pad * 2];
      g.font = `200px ${font.impact}`; // resizing the canvas resets it
      g.fillStyle = color;
      g.textBaseline = "middle";
      if (halo) {
        [g.shadowColor, g.shadowBlur, g.lineWidth, g.strokeStyle, g.globalAlpha] = [halo, 50, 5, halo, 0.85];
        g.strokeText(words, 10 + pad, 118 + pad);
        [g.shadowBlur, g.globalAlpha] = [0, 1]; // the letters themselves stay sharp and brighter than their glow
      }
      g.fillText(words, 10 + pad, 118 + pad);
      card.scale.set((height * c.width) / 230, (height * c.height) / 230, 1);
      tex.dispose(); // its size changed
      tex.needsUpdate = true;
    };
    paint();
    painted.push(paint);
    const o = group(pos, parent);
    o.add(card);
    return o;
  };

  // ---- the light ----
  // Lit things throw their colour on what stands around them. Every frame the strongest ones near what the camera looks
  // at get the real lights; one that drops off the list fades out first, so nothing pops.
  type Lit = { c: Glow; parts: { o: THREE.Object3D; at: THREE.Vector3; area: number }[]; on?: (f: number) => number };
  const lits: Lit[] = [];
  const bulbs = Array.from({ length: LIGHTS }, () => add(new THREE.PointLight("#ffffff", 0, 1, 0.55))); // softer than real falloff, or whatever stands next to a light burns out white
  // `on`/`off`: the frames it is switched on and off; blink: an alarm's pulse.
  type LightOpts = { on?: number; off?: number; blink?: boolean };
  const switched = ({ on = -1, off = Infinity, blink = false }: LightOpts) => {
    if (on > 0) marks.push(num(on, "lamp"));
    return (f: number) => {
      if (f < on || f >= off) return 0;
      const since = f - on;
      const flick = on > 0 && since < 8 ? [1, 0.9, 0.15, 0.1, 0.8, 0.3, 0.9, 1][since] : 1; // a real tube catching
      return flick * (blink ? 0.12 + 0.88 * (0.5 + 0.5 * Math.cos(since * 0.35)) ** 2 : 1);
    };
  };
  // A bulb with a soft halo that lights up the place; pos is its middle.
  const lamp = (pos: V3, { color = "warm", power = 1, r = 0.09, parent, ...when }: { color?: Glow; power?: number; r?: number; parent?: THREE.Object3D } & LightOpts = {}) => {
    const shine = new THREE.Color(glowOf(color)[2]);
    const g = group(pos, parent);
    const m = new THREE.MeshBasicMaterial();
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloMap(), color: shine, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(r * 5 + 1.1 * Math.sqrt(power));
    halo.userData.noRay = true;
    g.add(b, halo);
    const on = switched(when);
    effects.push((f) => {
      const k = on(f);
      m.color.copy(shine).lerp(new THREE.Color("#ffffff"), color === "warm" ? 0.35 : 0.06).multiplyScalar(0.3 + (color === "warm" ? 2.4 : 1.1) * k);
      halo.material.opacity = 0.5 * k;
    });
    lits.push({ c: color, on, parts: [{ o: g, at: new THREE.Vector3(), area: (power * 2.2) ** 2 }] });
    return g;
  };
  // Glowing tube letters facing +z; pos is the middle of the words.
  const neon = (words: string, height: number, pos: V3, color: Glow = "pink", parent?: THREE.Object3D, when: LightOpts = {}) => {
    const shine = glowOf(color)[2];
    const o = text(words, height, pos, `#${new THREE.Color(shine).lerp(new THREE.Color("#ffffff"), 0.08).getHexString()}`, parent, shine);
    const m = (o.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    const on = switched(when);
    effects.push((f) => void m.color.setScalar(0.1 + 0.7 * on(f)));
    const wide = words.length * height * 0.42;
    lits.push({ c: color, on, parts: [{ o, at: new THREE.Vector3(0, 0, 0.35), area: (0.9 + wide * 0.5) ** 2 }] });
    return o;
  };
  // Everything made of a glowing material, in clumps a few metres wide (a pile of cash is one light, not 150).
  const findLits = () => {
    root.updateMatrixWorld(true);
    const clumps: (Lit & { near: THREE.Object3D; mid: THREE.Vector3 })[] = [];
    root.traverse((o) => {
      const lit = o instanceof THREE.Mesh && ([o.material].flat()[0].userData.lit as { c: Glow; k: number } | undefined);
      if (!lit) return;
      const g = (o as THREE.Mesh).geometry;
      g.computeBoundingBox();
      const z = g.boundingBox!.getSize(new THREE.Vector3());
      const at = g.boundingBox!.getCenter(new THREE.Vector3());
      const part = { o, at, area: 1.4 * (z.x * z.y + z.y * z.z + z.z * z.x) * lit.k };
      const mid = o.localToWorld(at.clone());
      const near = o.parent?.userData.bundle ? o.parent.parent! : o.parent!;
      const home = near !== root && clumps.find((x) => x.c === lit.c && x.near === near && x.mid.distanceTo(mid) < 2.5);
      if (home) home.parts.push(part);
      else clumps.push({ c: lit.c, parts: [part], near, mid });
    });
    lits.push(...clumps);
  };
  const seen = (o: THREE.Object3D | null): boolean => !o || (o.visible && seen(o.parent));
  // After pose and placeCam: puts the lights where the lit things are on this frame.
  const light = (f: number, view: View) => {
    root.updateMatrixWorld(true);
    const p = new THREE.Vector3(), box = new THREE.Box3();
    const now = lits.flatMap(({ c, parts, on }) => {
      const k = on ? on(f) : 1;
      if (k <= 0) return [];
      const mid = new THREE.Vector3();
      let area = 0;
      box.makeEmpty();
      for (const { o, at, area: a } of parts) {
        if (!seen(o)) continue;
        const own = a * (((o as THREE.Mesh).material as THREE.Material | undefined)?.opacity ?? 1);
        o.localToWorld(p.copy(at));
        mid.addScaledVector(p, own);
        area += own;
        box.expandByPoint(p);
      }
      if (area < 0.2) return []; // a single bundle or coin in the air is too small to light a room
      mid.divideScalar(area);
      if (!on) mid.set(mid.x, box.max.y + 0.6, box.max.z + 1.2); // off the thing's front, so it lights itself and the floor
      const power = Math.min(on ? 2.6 : 1.5, 0.5 * Math.sqrt(area)) * k; // a lamp may be stronger than a pile of cash
      return [{ c, mid, power, score: power / (1 + (mid.distanceTo(view.c) / (0.6 * view.dist)) ** 4) }];
    }).sort((a, b) => b.score - a.score);
    const last = now[LIGHTS]?.score ?? 0;
    bulbs.forEach((b, i) => {
      const n = now[i];
      b.intensity = n ? 1.7 * n.power * smooth(clamp01((n.score - last) / (0.3 * n.score))) : 0;
      if (!n) return;
      b.color.set(GLOW[n.c][2]);
      b.position.copy(n.mid);
      b.distance = 2.6 + 2.4 * n.power;
    });
  };

  // ---- the money ----
  // A strapped bundle: real note faces, a hundred paper edges, pinched a little under its paper band.
  let stack: { paper: THREE.BufferGeometry; band: THREE.BufferGeometry } | undefined;
  const bundle = (pos: V3, parent?: THREE.Object3D) => {
    if (!stack) {
      const paper = new THREE.BoxGeometry(0.36, 0.108, 0.17, 24, 2, 1);
      const p = paper.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const pinch = 1 - 0.1 * Math.exp(-((p.getX(i) / 0.05) ** 2)) - 0.03 * (Math.abs(p.getX(i)) / 0.18) ** 4;
        p.setXYZ(i, p.getX(i) + Math.sin(p.getY(i) * 60) * 0.0012, p.getY(i) * pinch, p.getZ(i));
      }
      paper.computeVertexNormals();
      stack = { paper: paper.translate(0, 0.054, 0), band: new RoundedBoxGeometry(0.062, 0.101, 0.175, 1, 0.002).translate(0, 0.054, 0) };
    }
    const { note, edge, end: short, band } = moneyMats();
    const g = group(pos, parent);
    g.userData.bundle = true;
    for (const [geo, m] of [[stack.paper, [short, short, note, note, edge, edge]], [stack.band, band]] as [THREE.BufferGeometry, THREE.Material | THREE.Material[]][]) {
      const o = new THREE.Mesh(geo, m);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    }
    return g;
  };
  // A pile of n bundles, cols wide and rows deep, stacked up.
  const cash = (n: number, pos: V3, { cols = 3, rows = 2, parent }: { cols?: number; rows?: number; parent?: THREE.Object3D } = {}) => {
    const g = group(pos, parent);
    const r = rand(n * 31 + 7);
    for (let i = 0; i < n; i++) {
      const c = i % cols, d = Math.floor(i / cols) % rows, y = Math.floor(i / (cols * rows));
      bundle([(c - (cols - 1) / 2) * 0.39, y * 0.115, (d - (rows - 1) / 2) * 0.21], g).rotation.y = (r() - 0.5) * 0.14;
    }
    return g;
  };
  let faces: THREE.MeshStandardMaterial | undefined, stamp: THREE.MeshStandardMaterial | undefined;
  const struck = (cw: number, ch: number, draw: (g: CanvasRenderingContext2D) => void) => { // pressed into gold: dark in the cuts, bright on the rims
    const m = print(cw, ch, (g) => { g.fillStyle = "#ffc348"; g.fillRect(0, 0, cw, ch); g.shadowColor = "#fff0b8"; g.shadowOffsetX = g.shadowOffsetY = 2; g.fillStyle = g.strokeStyle = "#9a5f0e"; g.textAlign = "center"; g.textBaseline = "middle"; draw(g); }, 0.28, 1);
    m.emissive.set("#7a4300");
    m.emissiveIntensity = 0.35;
    return m;
  };
  // A gold coin lying flat: a raised rim, a struck face, a reeded edge.
  const coin = (pos: V3, r = 0.16, parent?: THREE.Object3D) => {
    faces ??= struck(256, 256, (g) => { g.font = "900 150px Georgia"; g.fillText("$", 128, 136); g.lineWidth = 4; g.beginPath(); g.arc(128, 128, 100, 0, 7); g.stroke(); for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; g.fillRect(126 + Math.cos(a) * 110, 126 + Math.sin(a) * 110, 5, 5); } });
    const g = group(pos, parent);
    const h = r * 0.2;
    lathe([[0, h * 0.12], [r * 0.88, h * 0.12], [r * 0.9, 0], [r, h * 0.08], [r, h * 0.92], [r * 0.9, h], [r * 0.88, h * 0.88], [0, h * 0.88]], [0, 0, 0], "gold", g, 64);
    for (const s of [1, -1]) {
      const f = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, 48), faces);
      f.position.y = s > 0 ? h * 0.89 : h * 0.11;
      f.rotation.x = -s * Math.PI / 2;
      f.receiveShadow = true;
      g.add(f);
    }
    if (r >= 0.1) for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; const k = box([0.004, h * 0.8, 0.003], [Math.cos(a) * r, h * 0.1, Math.sin(a) * r], "gold", g, 0); k.rotation.y = -a; k.castShadow = false; }
    return g;
  };
  // Cast bars: sloping sides, a stamped top.
  const goldBars = (n: number, pos: V3, { cols = 3, parent }: { cols?: number; parent?: THREE.Object3D } = {}) => {
    stamp ??= struck(512, 200, (g) => { g.font = "900 54px Georgia"; g.fillText("FINE GOLD", 256, 62); g.font = "700 44px Georgia"; g.fillText("999.9", 256, 118); g.font = "700 26px Georgia"; g.fillText("N° 048217", 256, 162); g.lineWidth = 4; g.strokeRect(16, 14, 480, 172); });
    const g = group(pos, parent);
    const r = rand(n * 17 + 3);
    for (let i = 0, y = 0, c = 0, left = cols; i < n; i++) {
      const b = group([(c - (left - 1) / 2) * 0.21, y * 0.112, 0], g);
      b.rotation.y = (r() - 0.5) * 0.06;
      extrude([[-0.095, 0], [0.095, 0], [0.073, 0.11], [-0.073, 0.11]], 0.44, [0, 0, 0], "gold", b, { bevel: 0.01 });
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), stamp);
      t.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      t.position.y = 0.1112;
      t.receiveShadow = true;
      b.add(t);
      if (++c >= left) [c, y, left] = [0, y + 1, Math.max(1, left - 1)];
    }
    return g;
  };
  // A lamp's shade or an alarm's dome: coloured glass lit from inside, without throwing light itself (its lamp does).
  const shade = (color = "#ffd9a0") => {
    const key = `shade${color}`;
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.25, transparent: true, opacity: 0.82, side: THREE.DoubleSide }));
    return mats.get(key)!;
  };
  const tools = { THREE, box, cyl, ball, ring, group, text, lathe, extrude, tube, poly, lump, cloth, drape, lamp, neon, mat, shade, glow: glowMat };
  const prop = makeProps(tools);

  // ---- people: the channel's hooded figure, ~1.7 m ----
  const YAW: Record<string, number> = { right: -0.5, left: Math.PI + 0.5, camera: -Math.PI / 2, away: Math.PI / 2 };
  const POSES: Record<string, (f: number) => Pose> = {
    stand: (f) => ({ ...STAND, t: 1.5 * Math.sin(f * 0.07), rs: 8 + 3 * Math.sin(f * 0.07) }),
    carry: () => ({ ...STAND, t: -4, rs: 48, re: 92, ls: 42, le: 88 }),
    hold: () => ({ ...STAND, rs: 62, re: 100 }),
    push: (f) => ({ ...STAND, t: 20, rs: 70, re: 86, ls: 64, le: 82, lh: -24, lk: -34, rh: 16 + 3 * Math.sin(f * 0.5), rk: 2 }),
    work: (f) => { const s = Math.sin(f * 0.7); return { ...STAND, t: 12, rs: 78 + 26 * s, re: 108 + 34 * s, ls: 40, le: 74 }; },
    drill: (f) => ({ ...STAND, t: 12 + Math.sin(f * 2.1), rs: 62, re: 88 + 2 * Math.sin(f * 2.4), ls: 56, le: 84, lh: -18, lk: -26, rh: 14, rk: 4 }),
    cheer: (f) => ({ ...VICTORY, t: -4 + 3 * Math.sin(f * 0.4) }),
    shock: (f) => ({ ...STAND, t: -10, ls: 120, le: 170 + 4 * Math.sin(f * 0.9), rs: 128, re: 176 + 4 * Math.sin(f * 0.9) }),
    point: () => ({ ...STAND, rs: 88, re: 90 }),
    give: () => ({ ...STAND, t: 6, rs: 74, re: 86 }),
  };
  type Person = THREE.Group & { userData: { acts: Act[]; look: Look; moods: { f: number; mood?: Mood }[] } };
  const person = (look: Look & { at: V3; face?: "left" | "right" | "camera" | "away" }, parent?: THREE.Object3D) => {
    const g = group(look.at, parent) as Person;
    g.rotation.y = YAW[look.face ?? "camera"];
    const { at: _a, face: _f, mood, ...rest } = look;
    Object.assign(g.userData, { acts: [], look: rest, moods: [{ f: -1, mood }] });
    const cache = new Map<string, THREE.Object3D>(); // one body per pose it ever takes, shown one at a time
    let now: THREE.Object3D | undefined;
    track(g);
    late.push((f) => {
      if (now) now.visible = false;
      if (!g.visible) return;
      const { acts, moods } = g.userData;
      const idle = POSES.stand;
      const i = acts.findLastIndex((a) => f >= a.f0 && f < a.f1);
      let pose = i >= 0 ? acts[i].pose(f) : idle(f);
      const since = i >= 0 ? f - acts[i].f0 : f - Math.max(-99, ...acts.filter((a) => a.f1 <= f).map((a) => a.f1));
      if (since < 5) { // ease out of whatever it was doing
        const t = f - since - 1;
        const prev = acts.findLast((a, k) => k !== i && t >= a.f0 && t < a.f1);
        pose = mix(prev ? prev.pose(t) : idle(t), pose, (since + 1) / 6);
      }
      const m = moods.findLast((x) => f >= x.f)?.mood;
      const q = Object.fromEntries(Object.entries(pose).map(([k, v]) => [k, Math.round(v / 3) * 3])) as Pose; // 3° steps: the same bodies come round again
      const key = JSON.stringify(q) + m;
      now = cache.get(key);
      if (!now) {
        now = hooded({ pose: q, mood: m, color: "#ececec", ...g.userData.look });
        now.scale.setScalar(PERSON);
        now.traverse((o) => void (o instanceof THREE.Mesh && (o.castShadow = o.receiveShadow = true)));
        g.add(now);
        cache.set(key, now);
        if (cache.size > 90) { // shortcut: the oldest pose goes; a person in constant slow motion rebuilds bodies instead of keeping them
          const [k, old] = cache.entries().next().value!;
          g.remove(old);
          old.traverse((o) => void (o instanceof THREE.Mesh && o.geometry.dispose()));
          cache.delete(k);
        }
      }
      now.visible = true;
    });
    return g;
  };
  const isPerson = (o: THREE.Object3D): o is Person => Array.isArray(o.userData.acts);
  const act = (p: THREE.Object3D, f0: number, f1: number, pose: string) => {
    if (!isPerson(p)) throw new Error("w.act needs a w.person");
    if (!POSES[pose]) throw new Error(`no pose "${pose}"; there are ${Object.keys(POSES).join(", ")}`);
    marks.push(num(f0, "act"));
    p.userData.acts.push({ f0, f1, pose: POSES[pose] });
  };
  const mood = (p: THREE.Object3D, f: number, m?: Mood) => {
    if (!isPerson(p)) throw new Error("w.mood needs a w.person");
    p.userData.moods.push({ f, mood: m });
    p.userData.moods.sort((a, b) => a.f - b.f);
  };
  const face = (p: THREE.Object3D, f: number, way: "left" | "right" | "camera" | "away") => fx(p, f, (x) => { if (x >= f) p.rotation.y += shortest(YAW[way] - p.rotation.y) * smooth(span(x, f, f + 7)); });
  const shortest = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  // Walks (or runs) to a spot, facing the way it goes; `carry` keeps its arms out round a load.
  const go = (p: THREE.Object3D, f0: number, f1: number, to: V3, { run: fast = false, carry = false }: { run?: boolean; carry?: boolean } = {}) => {
    if (!isPerson(p)) throw new Error("w.walk needs a w.person");
    const from = new THREE.Vector3();
    const dest = new THREE.Vector3(...to);
    let len = 0;
    fx(p, f0, (f) => {
      from.copy(p.position);
      len = from.distanceTo(dest);
      if (f < f0) return;
      const k = span(f, f0, f1);
      p.position.lerp(dest, k);
      const d = dest.clone().sub(from);
      const yaw = Math.abs(d.x) > Math.abs(d.z) ? YAW[d.x > 0 ? "right" : "left"] : YAW[d.z > 0 ? "camera" : "away"];
      if (len > 0.01) p.rotation.y += shortest(yaw - p.rotation.y) * smooth(span(f, f0, f0 + 5));
    });
    const stride = fast ? 0.42 : 0.24; // metres a leg covers per radian of the cycle
    p.userData.acts.push({
      f0, f1, moving: true,
      pose: (f) => {
        const ph = (span(f, f0, f1) * len) / stride;
        const base = fast ? run(ph) : walk(ph, 1);
        return carry ? { ...base, rs: 48, re: 92, ls: 42, le: 88 } : base;
      },
    });
    const gap = fast ? 8 : 13;
    for (let f = f0 + 4; f < f1; f += gap) sounds.push({ id: "step", f, vol: 0.22 });
  };

  // ---- things happening ----
  const dust = (pos: V3, f: number, size = 1) => {
    const r = rand(Math.round(Math.abs(pos[0] * 91 + pos[2] * 37 + f * 13)) + 11);
    const n = 12;
    const puffs = Array.from({ length: n }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap(), color: "#b9b9b9", transparent: true, depthWrite: false, opacity: 0 }));
      add(s);
      return { s, a: (i / n) * Math.PI * 2 + r(), v: 0.5 + r() * 0.8, up: 0.15 + r() * 0.5, big: 0.5 + r() * 0.6 };
    });
    marks.push(f);
    effects.push((x) => {
      const t = (x - f) / 26;
      for (const { s, a, v, up, big } of puffs) {
        s.visible = t >= 0 && t < 1;
        if (!s.visible) continue;
        const out = 1 - (1 - t) ** 3;
        s.position.set(pos[0] + Math.cos(a) * out * v * size, pos[1] + 0.1 + up * out * size * 0.7, pos[2] + Math.sin(a) * out * v * size * 0.7);
        s.scale.setScalar(size * big * (0.35 + out));
        s.material.opacity = 0.5 * (1 - t) ** 1.5;
      }
    });
  };
  // Chunks thrown out of a spot (a wall breaking, a floor bursting).
  const debris = (pos: V3, f: number, { n = 18, size = 0.16, power = 1, mat: m = "rock" as M } = {}) => {
    const r = rand(Math.round(f * 7 + pos[0] * 53) + 3);
    const bits = Array.from({ length: n }, () => {
      const k = size * (0.5 + r());
      const o = box([k, k * 0.8, k], pos, m);
      return { o, vx: (r() - 0.5) * 3.2 * power, vy: (2.4 + r() * 2.6) * power, vz: (r() - 0.3) * 2 * power, sp: (r() - 0.5) * 14 };
    });
    marks.push(f);
    effects.push((x) => {
      const t = (x - f) / FPS;
      for (const { o, vx, vy, vz, sp } of bits) {
        o.visible = t >= 0 && t < 1.1;
        if (!o.visible) continue;
        o.position.set(pos[0] + vx * t, pos[1] + vy * t - 4.9 * t * t, pos[2] + vz * t);
        o.rotation.set(sp * t, sp * t * 0.7, 0);
        o.scale.setScalar(1 - span(t, 0.7, 1.1));
      }
    });
  };
  // A stream of sparks off a spot: a drill, a saw, a welder.
  const sparks = (pos: V3, f0: number, f1: number, dir: V3 = [-1, 0.6, 0.6]) => {
    const r = rand(Math.round(f0 * 3 + 17));
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5) });
    const bits = Array.from({ length: 34 }, () => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.014, 0.014), m);
      o.userData.noRay = true;
      return { o: add(o), off: r() * 14, v: new THREE.Vector3(dir[0] + (r() - 0.5) * 1.3, dir[1] + (r() - 0.5) * 1.5, dir[2] + (r() - 0.5) * 1.1).multiplyScalar(1.6 + r() * 1.8) };
    });
    marks.push(f0);
    effects.push((f) => {
      for (const { o, off, v } of bits) {
        const age = (((f + off) % 14) + 14) % 14;
        o.visible = f >= f0 && f < f1 && f - age >= f0 - 2;
        if (!o.visible) continue;
        const t = age / FPS;
        const vel = new THREE.Vector3(v.x, v.y - 9 * t, v.z);
        o.position.set(pos[0] + v.x * t, pos[1] + v.y * t - 4.5 * t * t, pos[2] + v.z * t);
        o.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), vel.normalize());
      }
    });
  };

  const bounds = (o: THREE.Object3D) => {
    const b = new THREE.Box3();
    o.updateWorldMatrix(true, true);
    o.traverseVisible((m) => { // a person keeps every body it ever took, all but one hidden
      if (m instanceof THREE.Mesh && !m.userData.noRay) b.union(new THREE.Box3().setFromObject(m));
    });
    return b;
  };
  // Falls in and lands ON frame f (put the word that names it there): a bounce, dust, a thud, a nudge of the camera.
  const drop = (o: THREE.Object3D, f: number, { from = 5, sound = "box_land", vol = 0.5, dust: d = true, heavy = 1 }: { from?: number; sound?: string | null; vol?: number; dust?: boolean; heavy?: number } = {}) => {
    const t0 = f - 11;
    const on = enter(o, t0);
    const b = bounds(o);
    const size = b.isEmpty() ? new THREE.Vector3(1, 1, 1) : b.getSize(new THREE.Vector3());
    fx(o, t0, (x) => {
      if (!on(x)) return;
      const k = span(x, t0, f);
      o.position.y += from * (1 - k * k);
      const since = x - f;
      if (since >= 0 && since < 14) {
        const sq = Math.sin((since / 14) * Math.PI * 2) * Math.exp(-since / 5) * 0.1;
        o.scale.y *= 1 - sq;
        o.position.y += Math.max(0, Math.sin((since / 8) * Math.PI)) * 0.05 * (since < 8 ? 1 : 0) * heavy;
      }
    });
    if (sound) sounds.push({ id: sound, f, vol });
    if (heavy > 0) hits.push({ f, k: heavy });
    if (d) {
      const c = b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3());
      dust([c.x, b.isEmpty() ? 0 : b.min.y, c.z + size.z / 2], f, Math.min(3, Math.max(0.5, size.x * 0.55)));
    }
    return o;
  };
  const pop = (o: THREE.Object3D, f: number, { sound = "click" as string | null, vol = 0.35 } = {}) => {
    const on = enter(o, f);
    fx(o, f, (x) => {
      if (!on(x)) return;
      const k = span(x, f, f + 9) - 1;
      o.scale.multiplyScalar(Math.max(0.001, 1 + 2.9 * k * k * k + 1.9 * k * k));
    });
    if (sound) sounds.push({ id: sound, f, vol });
    return o;
  };
  // Rises out of its own base (walls, towers, a pile filling up).
  const grow = (o: THREE.Object3D, f0: number, f1: number, { axis = "y" as "x" | "y" | "z", sound = "brick_stack" as string | null, vol = 0.4 } = {}) => {
    const on = enter(o, f0);
    fx(o, f0, (x) => { if (on(x)) o.scale[axis] *= Math.max(0.001, 1 - (1 - span(x, f0, f1)) ** 3); });
    if (sound) sounds.push({ id: sound, f: f0, vol });
    return o;
  };
  // To a spot in its parent's space; `arc` lifts it on the way (a throw), `ease: false` goes at one speed.
  const move = (o: THREE.Object3D, f0: number, f1: number, to: V3, { arc = 0, ease = true, spin = 0 }: { arc?: number; ease?: boolean; spin?: number } = {}) => {
    const dest = new THREE.Vector3(...to);
    fx(o, f0, (f) => {
      if (f < f0) return;
      const k = span(f, f0, f1);
      o.position.lerp(dest, ease ? smooth(k) : k);
      o.position.y += arc * 4 * k * (1 - k);
      if (k < 1) o.rotation.z += spin * Math.PI * 2 * k;
    });
    return o;
  };
  // Turns by that many degrees round its own origin (a door on its hinge: build it inside a group at the hinge).
  const turn = (o: THREE.Object3D, f0: number, f1: number, by: V3, { ease = true } = {}) => {
    fx(o, f0, (f) => {
      const k = ease ? smooth(span(f, f0, f1)) : span(f, f0, f1);
      o.rotation.set(o.rotation.x + by[0] * D * k, o.rotation.y + by[1] * D * k, o.rotation.z + by[2] * D * k);
    });
    return o;
  };
  const shake = (o: THREE.Object3D, f0: number, f1: number, k = 0.03) => (fx(o, f0, (f) => { if (f >= f0 && f < f1) (o.position.x += Math.sin(f * 2.7) * k, o.rotation.z += Math.sin(f * 3.3) * k * 0.4); }), o);
  const hide = (o: THREE.Object3D, f: number) => (fx(o, f, (x) => { if (x >= f) o.visible = false; }), o);
  const show = (o: THREE.Object3D, f: number) => {
    const on = enter(o, f);
    fx(o, f, (x) => void on(x));
    return o;
  };
  // Goes see-through (a front wall, to look inside); fade back with opacity 1.
  const fade = (o: THREE.Object3D, f0: number, f1: number, opacity: number) => {
    marks.push(f0);
    const own: { m: THREE.Material; mesh: THREE.Mesh }[] = [];
    o.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      if (!c.userData.faded) {
        const copy = (m: THREE.Material) => { const q = m.clone(); q.transparent = true; q.userData.solid = m.opacity; return q; }; // see-through for good: switching it later keeps the old shader, still solid
        c.material = Array.isArray(c.material) ? c.material.map(copy) : copy(c.material);
        c.userData.faded = true;
        effects.unshift(() => [c.material].flat().forEach((m) => (m.opacity = m.userData.solid))); // each frame starts solid
      }
      for (const m of [c.material].flat()) own.push({ m, mesh: c });
    });
    effects.push((f) => {
      for (const { m, mesh } of own) {
        m.opacity += (opacity * m.userData.solid - m.opacity) * smooth(span(f, f0, f1));
        mesh.castShadow = m.opacity > 0.6;
      }
    });
    return o;
  };
  // While [f0, f1), o rides on `on` (a person's hands, a truck bed), `offset` from its origin.
  const ride = (o: THREE.Object3D, on: THREE.Object3D, f0: number, f1 = Infinity, offset: V3 = [0, 0, 0]) => {
    track(o);
    marks.push(num(f0, "ride"));
    late.push((f) => {
      if (f < f0 || f >= f1) return;
      on.updateWorldMatrix(true, false);
      const p = on.localToWorld(new THREE.Vector3(...offset));
      o.position.copy(o.parent ? o.parent.worldToLocal(p) : p);
      if (on.visible === false) o.visible = false;
    });
    return o;
  };
  // In a person's hands: in front of the chest, arms out.
  const hold = (p: THREE.Object3D, o: THREE.Object3D, f0: number, f1 = Infinity) => {
    if (!isPerson(p)) throw new Error("w.hold needs a w.person");
    p.userData.acts.unshift({ f0, f1, pose: POSES.hold }); // under whatever else it does meanwhile
    return ride(o, p, f0, f1, [0.5, 0.82, 0.16]);
  };
  // A bright outline round the piece being talked about.
  const glow = (o: THREE.Object3D, f0: number, f1: number) => {
    marks.push(f0);
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { w: { value: 0 } },
      vertexShader: "uniform float w; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); p.xyz += normalize(normalMatrix * normal) * w * -p.z; gl_Position = projectionMatrix * p; }",
      fragmentShader: "void main(){ gl_FragColor = vec4(vec3(1.2), 1.0); }",
    });
    const hulls: THREE.Mesh[] = [];
    o.traverse((c) => { if (c instanceof THREE.Mesh && !c.userData.noRay) hulls.push(c); });
    const made = hulls.map((c) => {
      const h = new THREE.Mesh(c.geometry, m);
      h.userData.noRay = h.userData.hull = true;
      c.add(h);
      return h;
    });
    effects.push((f) => {
      const k = span(f, f0, f0 + 5) * (1 - span(f, f1 - 6, f1));
      m.uniforms.w.value = 0.0026 * k * (0.8 + 0.2 * Math.sin((f - f0) * 0.4));
      for (const h of made) h.visible = k > 0.01;
    });
    return o;
  };
  // A bright arrow that shoots from one spot to another and stays till f1: weight, force, where something goes.
  const arrow = (from: V3, to: V3, f0: number, f1: number, thick = 0.07) => {
    marks.push(f0);
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const len = a.distanceTo(b);
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6) });
    const g = group(from);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, 1, 16).translate(0, 0.5, 0), m);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(thick * 2.6, thick * 5, 24), m);
    g.add(shaft, tip);
    g.traverse((o) => (o.userData.noRay = true));
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    effects.push((f) => {
      g.visible = f >= f0 && f < f1;
      const k = Math.max(0.02, 1 - (1 - span(f, f0, f0 + 9)) ** 3) * (1 + 0.03 * Math.sin((f - f0) * 0.5));
      shaft.scale.y = Math.max(0.01, (len - thick * 4) * k);
      tip.position.y = shaft.scale.y + thick * 2;
    });
    return g;
  };
  const sound = (id: string, f: number, vol = 0.5) => void sounds.push({ id, f: num(f, `sound ${id}`), vol });
  const bed = (id: string, f0: number, f1: number, vol = 0.25) => void beds.push({ id, f0, f1, vol });

  // ---- the cut-open ground ----
  // Everything stands on y = 0 behind one flat cut (z = cut) that shows what's under it: soil, then rock. Holes are
  // carved out of it: tunnels along a path on the cut, square pits behind it.
  const caps = { seg: Array.from({ length: MAX_CAPS }, () => new THREE.Vector4()), r: new Array<number>(MAX_CAPS).fill(0) };
  const pits = { xy: Array.from({ length: MAX_PITS }, () => new THREE.Vector4()), z: new Array<number>(MAX_PITS).fill(0) };
  const cutZ = { value: 1.2 };
  const uniforms = { uSeg: { value: caps.seg }, uR: { value: caps.r }, uPit: { value: pits.xy }, uPitZ: { value: pits.z }, uCut: cutZ };
  let nCaps = 0, nPits = 0;
  // A material with the holes cut out of it. liner: a hole's own walls, which keep themselves but open into other holes.
  const holey = (m: THREE.MeshStandardMaterial, liner = false) => {
    const [r, e] = liner ? ["0.97", "0.03"] : ["1.0", "0.001"];
    const c = m.clone();
    c.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWorld;").replace("#include <project_vertex>", "#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vWorld; uniform vec4 uSeg[${MAX_CAPS}]; uniform float uR[${MAX_CAPS}]; uniform vec4 uPit[${MAX_PITS}]; uniform float uPitZ[${MAX_PITS}]; uniform float uCut;`)
        .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        ${liner ? "if (vWorld.y > 0.002) discard;" : ""}
        for (int i = 0; i < ${MAX_CAPS}; i++) { if (uR[i] <= 0.0) continue; vec3 a = vec3(uSeg[i].xy, uCut), b = vec3(uSeg[i].zw, uCut); vec3 pa = vWorld - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); if (length(pa - ba * h) < uR[i] * ${r}) discard; }
        for (int i = 0; i < ${MAX_PITS}; i++) { vec4 q = uPit[i]; if (q.y > q.x && vWorld.x > q.x + ${e} && vWorld.x < q.y - ${e} && vWorld.y > q.z + ${e} && vWorld.y < q.w + 0.1 && vWorld.z > uPitZ[i] + ${e}) discard; }`);
    };
    c.customProgramCacheKey = () => `holey-${liner}`;
    return c;
  };
  const inHole = (p: THREE.Vector3) => {
    for (let i = 0; i < nCaps; i++) {
      if (caps.r[i] <= 0) continue;
      const s = caps.seg[i];
      const line = new THREE.Line3(new THREE.Vector3(s.x, s.y, cutZ.value), new THREE.Vector3(s.z, s.w, cutZ.value));
      if (line.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p) < caps.r[i]) return true;
    }
    for (let i = 0; i < nPits; i++) {
      const q = pits.xy[i];
      if (q.y > q.x && p.x > q.x && p.x < q.y && p.y > q.z && p.y < q.w + 0.1 && p.z > pits.z[i]) return true;
    }
    return false;
  };
  const ground = ({ cut = 1.2, soil = 4, top = "asphalt" as MatName }: { cut?: number; soil?: number; top?: MatName } = {}) => {
    cutZ.value = cut;
    const slab = (y0: number, y1: number, m: THREE.Material) => {
      const o = new THREE.Mesh(metreUV(new THREE.BoxGeometry(160, y1 - y0, 60)), m);
      o.position.set(0, (y0 + y1) / 2, cut - 30);
      o.receiveShadow = true;
      o.userData.earth = true;
      add(o);
    };
    slab(-0.22, 0, holey(mat(top)));
    slab(-soil, -0.22, holey(mat("dirt")));
    slab(-40, -soil, holey(mat("rock")));
    // stones showing in the cut, bigger and lighter in the rock, so going down reads as going deeper
    const r = rand(77);
    const [rockA, rockB] = [holey(mat("rock", 1.5)), holey(mat("rock", 0.7))];
    for (let i = 0; i < 260; i++) {
      const deep = i > 90;
      const y = deep ? -soil - 0.3 - r() * 17 : -0.5 - r() * (soil - 0.8);
      const k = deep ? 0.18 + r() * 0.5 : 0.06 + r() * 0.16;
      const o = new THREE.Mesh(new THREE.DodecahedronGeometry(k, 0), deep ? (r() > 0.5 ? rockA : rockB) : rockA);
      o.position.set((r() - 0.5) * 44, y, cut - k * 0.55);
      o.rotation.set(r() * 6, r() * 6, 0);
      o.scale.set(1.5, 0.8, 0.7);
      o.receiveShadow = true;
      o.userData.earth = true;
      add(o);
    }
  };
  // A tunnel dug along points on the cut ([x, y], y below 0), its tip reaching the end on f1.
  const tunnel = (path: [number, number][], r: number, f0: number, f1: number) => {
    if (nCaps + path.length - 1 > MAX_CAPS) throw new Error(`the tunnels have more than ${MAX_CAPS} legs`);
    marks.push(f0);
    const liner = holey(mat("dirt", 0.8), true);
    liner.side = THREE.BackSide;
    const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
    const sum = lens.reduce((a, b) => a + b, 0);
    let before = 0;
    lens.forEach((len, i) => {
      const id = nCaps++;
      const [a, b] = [path[i], path[i + 1]];
      const from = before / sum;
      const to = (before += len) / sum;
      const tube = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 28, 1, true, Math.PI / 2, Math.PI).translate(0, 0.5, 0), liner));
      const end = add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16, Math.PI, Math.PI), liner));
      tube.receiveShadow = end.receiveShadow = true;
      tube.userData.earth = end.userData.earth = true;
      tube.position.set(a[0], a[1], cutZ.value);
      tube.rotation.z = Math.atan2(-(b[0] - a[0]), b[1] - a[1]);
      effects.push((f) => {
        const k = span(span(f, f0, f1), from, to);
        caps.r[id] = k > 0 ? r : 0;
        const tip: [number, number] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
        caps.seg[id].set(a[0], a[1], tip[0], tip[1]);
        tube.visible = k > 0;
        // gone once it has broken through the ground: the soft-shadow pass ignores cut-outs and would shade the dome
        end.visible = k > 0 && !(b[1] > a[1] && tip[1] + r > 0.3);
        tube.scale.y = Math.max(0.001, len * k);
        end.position.set(tip[0], tip[1], cutZ.value);
      });
    });
    // where the tip is at a frame, for whoever digs it
    return (f: number): [number, number] => {
      let d = span(f, f0, f1) * sum;
      for (let i = 0; i < lens.length; i++) {
        if (d <= lens[i] || i === lens.length - 1) return [path[i][0] + ((path[i + 1][0] - path[i][0]) * d) / lens[i], path[i][1] + ((path[i + 1][1] - path[i][1]) * d) / lens[i]];
        d -= lens[i];
      }
      return path[0];
    };
  };
  // A square shaft behind the cut, x0–x1 wide, `back` metres deep into the picture, sunk to y = bottom by f1.
  const pit = (x0: number, x1: number, bottom: number, back: number, f0: number, f1: number) => {
    if (nPits >= MAX_PITS) throw new Error(`more than ${MAX_PITS} pits`);
    const id = nPits++;
    marks.push(f0);
    const liner = holey(mat("rock", 1.7), true);
    liner.side = THREE.BackSide;
    const g = metreUV(new THREE.BoxGeometry(x1 - x0, -bottom, back)).translate(0, bottom / 2, 0);
    const o = add(new THREE.Mesh(g, liner));
    o.receiveShadow = true;
    o.userData.earth = true;
    o.position.set((x0 + x1) / 2, 0, cutZ.value - back / 2);
    effects.push((f) => {
      const k = smooth(span(f, f0, f1));
      o.visible = k > 0;
      o.scale.y = Math.max(0.001, k);
      pits.z[id] = cutZ.value - back;
      pits.xy[id].set(x0, k > 0 ? x1 : x0, bottom * k, 0);
    });
  };

  // ---- the camera ----
  // From frame f the camera eases to a view that fits the target, then drifts slowly till the next one. yaw 0 looks
  // straight at the cut, + from the right; pitch looks down; fill is how much of the picture the target takes.
  const cam = (f: number, target: Target, { yaw = 18, pitch = 14, fill = 0.8, dur = 26, cut = false, follow = false, size = 1 }: CamOpts = {}) => {
    num(f, "cam");
    if (shots.length && f < shots.at(-1)!.f) throw new Error(`cam(${f}) comes after cam(${shots.at(-1)!.f}): write the cameras in time order`);
    shots.push({ f, target, yaw, pitch, fill, dur, cut, follow, size, drift: shots.length % 2 ? 1 : -1 });
  };
  const boxOf = (t: Target, size: number): THREE.Box3 => {
    const all = (Array.isArray(t) && !(typeof t[0] === "number") ? t : [t]) as (THREE.Object3D | V3)[];
    const b = new THREE.Box3();
    for (const x of all) b.union(Array.isArray(x) ? new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...x), new THREE.Vector3(size, size, size)) : bounds(x));
    return b.isEmpty() ? new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1)) : b;
  };
  const ownView = (s: Shot, f: number): View => {
    const b = s.follow ? boxOf(s.target, s.size) : s.box!;
    const [c, z] = [b.getCenter(new THREE.Vector3()), b.getSize(new THREE.Vector3())];
    const [y, p] = [s.yaw * D, s.pitch * D];
    const wide = z.x * Math.abs(Math.cos(y)) + z.z * Math.abs(Math.sin(y));
    const deep = z.x * Math.abs(Math.sin(y)) + z.z * Math.abs(Math.cos(y));
    const high = z.y * Math.cos(p) + deep * Math.sin(p);
    // the captions take the lower part of the picture, so a subject may be as tall as the 62% above them
    const dist = Math.max(wide / 2 / (TAN * (W / H)), high / 2 / (TAN * 0.62)) / s.fill + deep / 2;
    const secs = Math.max(0, f - s.f) / FPS;
    return { c, yaw: s.yaw + s.drift * Math.min(7, secs * 1.6), pitch: s.pitch, dist: dist * (1 - Math.min(0.1, secs * 0.016)) };
  };
  const viewAt = (i: number, f: number): View => {
    const s = shots[i];
    const own = ownView(s, f);
    if (i === 0 || s.cut || f >= s.f + s.dur) return own;
    const was = viewAt(i - 1, f);
    const k = smooth(span(f, s.f, s.f + s.dur));
    return { c: was.c.lerp(own.c, k), yaw: was.yaw + (own.yaw - was.yaw) * k, pitch: was.pitch + (own.pitch - was.pitch) * k, dist: Math.exp(Math.log(was.dist) * (1 - k) + Math.log(own.dist) * k) };
  };
  const placeCam = (c: THREE.PerspectiveCamera, f: number) => {
    const i = Math.max(0, shots.findLastIndex((s) => f >= s.f));
    const v = viewAt(i, f);
    const [y, p] = [v.yaw * D, v.pitch * D];
    const look = v.c.clone().addScaledVector(new THREE.Vector3(0, -1, 0), v.dist * TAN * (toon ? -0.14 : 0.26)); // the subject sits above the middle; under it in a drama, whose captions are at the top
    c.position.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(v.dist).add(look);
    for (const h of hits) {
      const t = f - h.f;
      if (t >= 0 && t < 12) c.position.y += Math.sin(t * 1.9) * Math.exp(-t / 4) * 0.004 * v.dist * h.k;
    }
    c.lookAt(look);
    return { view: v, shot: shots[i] };
  };

  // ---- playing it ----
  const pose = (f: number) => {
    for (const [o, b] of animated) (o.position.copy(b.p), o.rotation.copy(b.r), o.scale.copy(b.s), (o.visible = true));
    for (const e of effects) e(f);
    for (const e of late) e(f);
  };
  // Each still camera's frame is fitted to its target as it stands once the camera has arrived.
  const ready = () => {
    if (!shots.length) throw new Error("the world has no camera: call w.cam");
    if (shots[0].f > 0) shots[0].f = 0;
    findLits();
    shots.forEach((s, i) => {
      if (s.follow) return;
      pose(Math.min(s.f + (s.cut ? 0 : s.dur), (shots[i + 1]?.f ?? total) - 1));
      s.box = boxOf(s.target, s.size);
    });
  };
  // What would look wrong without seeing a frame: a subject hidden behind something, a stretch where nothing happens.
  const check = (camera: THREE.PerspectiveCamera): string[] => {
    const out: string[] = [];
    const sceneAt = (f: number) => Math.max(1, scenes.filter((_, i) => start(i + 1) <= f).length);
    const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
    const ray = new THREE.Raycaster();
    shots.forEach((s, i) => {
      const f = Math.round(Math.min(s.f + s.dur + 6, (shots[i + 1]?.f ?? total) - 1));
      pose(f);
      const { view } = placeCam(camera, f);
      camera.updateMatrixWorld(true);
      root.updateMatrixWorld(true);
      const b = boxOf(s.target, s.size);
      const list = (Array.isArray(s.target) && !(typeof s.target[0] === "number") ? s.target : [s.target]) as (THREE.Object3D | V3)[];
      // A wide, low subject leaves the rest of a tall picture to bare soil.
      const tall = ((b.max.y - b.min.y) * Math.cos(s.pitch * D) + (b.max.z - b.min.z) * Math.sin(s.pitch * D)) / (2 * view.dist * TAN);
      if (tall < 0.25 && b.max.x - b.min.x > 8) out.push(`scene ${sceneAt(f)} (frame ${f}): the shot is ${Math.round(b.max.x - b.min.x)} m wide but what it shows is only ${Math.round(tall * 100)}% of the picture's height, the rest is soil; go in on the part the line is about (3–6 m wide)`);
      const near = b.clone().expandByScalar(0.6); // something mounted on it (a door on its wall) is no obstruction
      const mine = new Set<THREE.Object3D>();
      for (const t of list) if (!Array.isArray(t)) t.traverse((o) => void mine.add(o));
      if (mine.size && list.every((t) => Array.isArray(t) || !shown(t))) return void out.push(`scene ${sceneAt(f)} (frame ${f}): the camera looks at something that isn't there yet or is already gone`);
      let hidden = 0;
      let by = "";
      const pts = [[0.5, 0.5, 0.5], ...[0.25, 0.75].flatMap((x) => [0.25, 0.75].flatMap((y) => [0.25, 0.75].map((z) => [x, y, z])))];
      for (const [x, y, z] of pts) {
        const p = new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * x, b.min.y + (b.max.y - b.min.y) * y, b.min.z + (b.max.z - b.min.z) * z);
        const d = p.clone().sub(camera.position);
        ray.set(camera.position, d.clone().normalize());
        ray.camera = camera; // sprites (dust, eye glow) need it
        const first = ray.intersectObjects(root.children, true).find((h) => h.object instanceof THREE.Mesh && !h.object.userData.noRay && shown(h.object) && ((h.object.material as THREE.Material).opacity ?? 1) > 0.5 && !(h.object.userData.earth && inHole(h.point)));
        if (first && first.distance < d.length() - 0.05 && !mine.has(first.object) && !near.containsPoint(first.point)) (hidden++, (by = first.object.userData.earth ? "the ground" : first.object.name || first.object.parent?.name || "another piece"));
      }
      if (hidden >= 7) out.push(`scene ${sceneAt(f)} (frame ${f}): what the camera looks at is hidden behind ${by}`);
    });
    const beats = [...new Set([...marks, ...shots.map((s) => s.f), total])].filter((f) => f >= 0 && f <= total).sort((a, b) => a - b);
    beats.forEach((f, i) => {
      const gap = f - (beats[i - 1] ?? 0);
      if (gap > (toon ? 5 : 2.6) * FPS) out.push(`scene ${sceneAt(f - gap)} (frames ${beats[i - 1] ?? 0}–${f}): nothing new happens for ${(gap / FPS).toFixed(1)} s`);
    });
    return out;
  };
  // Every sound under its scene, the way the sound mix (MonoSound) takes drawings' sounds.
  const soundsByScene = (): DrawnSound[][] =>
    scenes.map((_, i) => {
      const [a, b] = [start(i + 1), end(i + 1)];
      return [
        ...beds.filter((x) => x.f0 < b && x.f1 > a).map((x) => ({ id: x.id, vol: x.vol })),
        ...sounds.filter((s) => (s.f >= a || i === 0) && (s.f < b || i === scenes.length - 1)).map((s) => ({ id: s.id, f: Math.max(0, s.f - a), vol: s.vol })),
      ];
    });

  const api = {
    THREE, total, at, start, end, mat, glowMat, lamp, neon, prop, box, cyl, ball, ring, lathe, extrude, tube, poly, lump, cloth, drape, group, text, bundle, cash, coin, goldBars, person, act, mood, face,
    walk: go, hold, ride, drop, pop, grow, move, turn, shake, hide, show, fade, glow, arrow, dust, debris, sparks, sound, bed, ground, tunnel, pit, holey, cam,
  };
  const repaint = () => painted.forEach((p) => p());
  return { api, root, total, pose, placeCam, light, ready, check, soundsByScene, repaint, kit: { add, track, effects, late, marks, sounds, painted, num, start } };
}
export type World = ReturnType<typeof makeWorld>;
export type W = World["api"];
export type Tools = Pick<W, "THREE" | "box" | "cyl" | "ball" | "ring" | "group" | "text" | "lathe" | "extrude" | "tube" | "poly" | "lump" | "cloth" | "drape" | "lamp" | "neon" | "mat"> & { shade: (color?: string) => THREE.Material; glow: W["glowMat"] };
