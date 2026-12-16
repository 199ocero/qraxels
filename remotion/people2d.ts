import { LOOK } from "./toon.ts";
// The Pinoy drama cast (layout "drama"): flat drawn people with a big round head, dot eyes, a thick ink outline and
// stick arms and legs, painted on a canvas (remotion/drama.ts stands them up in the 3D place). Units are centimetres,
// x to the right, y up from the floor; `turn` -1 to 1 is how far they face left or right.

type Ctx = CanvasRenderingContext2D;
type P = [number, number];
export const INK = "#1c1310";
export const SKINS = { morena: "#a9673a", kayumanggi: "#b8763f", light: "#d19a64", dark: "#8a5230", fair: "#f6d3ae", tan: "#e9bb8c" } as const; // fair, tan: the barangay episodes' brighter cartoon skins
export const HAIRS = ["short", "tuft", "side", "curly", "bald", "bun", "bob", "long", "pony"] as const;
export const TOPS = ["shirt", "polo", "uniform", "duster", "sando", "toga", "gown", "coat", "jacket", "dress"] as const;
export const HATS = ["gradcap", "cap", "salakot", "veil"] as const;
export const JOB_HATS = ["captain", "police", "hardhat", "chef", "straw", "crown", "tophat"] as const; // "how to build" people (remotion/cast.ts)
export const OUTFITS = ["apron", "suit", "scarf"] as const; // theirs too, worn over the top
export const AGES = { baby: 62, kid: 112, teen: 142, adult: 162, old: 154 } as const;
export const MOODS = ["neutral", "smile", "happy", "laugh", "sad", "worried", "cry", "sob", "tired", "sick", "angry", "shock", "shy", "asleep"] as const;
export const POSES = ["stand", "hold", "give", "point", "wave", "shoulder", "eat", "phone", "hug", "pray", "cover", "work", "hips", "down"] as const;
export const BASES = ["stand", "sit", "bed"] as const;
export type Base = (typeof BASES)[number];
export type Mood = (typeof MOODS)[number];
export type Look = {
  age?: keyof typeof AGES; skin?: keyof typeof SKINS; hair?: (typeof HAIRS)[number]; hairColor?: string; top?: (typeof TOPS)[number]; color?: string; bottom?: string;
  glasses?: boolean; mustache?: boolean; hat?: (typeof HATS)[number] | (typeof JOB_HATS)[number]; outfit?: (typeof OUTFITS)[number]; bag?: string; towel?: boolean; shoes?: string;
};
// Everything that changes from frame to frame.
// arms: [back, front] hands as [x, y, bend], for people who reach past the poses (remotion/cast.ts); over: in front of the body.
// face: a bigger one drawn instead of the mood's, with what flies round the head, how far it nods and its squash (remotion/faces.ts).
export type State = { face?: { paint: (g: Ctx, skin: string) => void; around: (g: Ctx) => void; nod: number; squash: number }; turn: number; away?: boolean; mood: Mood; pose: (typeof POSES)[number]; from?: (typeof POSES)[number]; k?: number; base?: Base; step?: number; beat?: number; talk?: number; arms?: [number, number, number][]; over?: boolean; blink?: boolean; tear?: number; look?: number; gaze?: [number, number] }; // gaze: where the eyes look, -1..1 (x right, y up)

// Where the parts are for that age.
export function frameOf(look: Look) {
  const h = AGES[look.age ?? "adult"];
  const r = h * ({ baby: 0.27, kid: 0.222, teen: 0.2, adult: 0.189, old: 0.196 } as const)[look.age ?? "adult"]; // the head's radius
  const neck = h - r * 2 + 2;
  return { h, r, neck, hip: neck * ({ baby: 0.3, kid: 0.5, teen: 0.52, adult: 0.52, old: 0.5 } as const)[look.age ?? "adult"], head: h - r, w: h * 0.098 };
}
const shade = (hex: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(Math.max(0, Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, "0")).join("")}`;

function curve(g: Ctx, pts: P[], close = false) { // a smooth line through points
  g.beginPath();
  const n = pts.length;
  const at = (i: number) => (close ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  g.moveTo(...at(0));
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  if (close) g.closePath();
}
// A single even bend from a to b, its middle pulled to the point between (a smile, a closed eye).
function bow(g: Ctx, a: P, through: P, b: P) { g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(2 * through[0] - (a[0] + b[0]) / 2, 2 * through[1] - (a[1] + b[1]) / 2, ...b); }
const ink = (g: Ctx, w: number, style = INK) => { g.strokeStyle = style; g.lineWidth = w; g.lineJoin = g.lineCap = "round"; g.stroke(); };
const fill = (g: Ctx, style: string | CanvasGradient) => { g.fillStyle = style; g.fill(); };

// Hands for a pose: [back hand, front hand], x towards where they face.
export const TABLE = 58; // the drama tables' top: low enough that a seated child's face shows over it
export function handsOf(pose: State["pose"], look: Look, beat = 0, base: Base = "stand"): [P, P] {
  const { neck, hip, r, head, w } = frameOf(look);
  const s = Math.sin(beat);
  const chest = neck - (neck - hip) * 0.45;
  const top = base === "sit" ? TABLE + 2 - liftOf(base, look) : hip + 10;
  switch (pose) {
    case "hold": return [[w * 0.2, chest - 1], [w * 1.15, chest - 3]];
    case "give": return [[-w * 1.2, hip + 2], [w * 3.1, chest + 4]];
    case "point": return [[-w * 1.2, hip + 2], [w * 3.3, neck]];
    case "wave": return [[-w * 1.2, hip + 2], [w * 2.3 + s * 5, neck + r * 1.1]];
    case "shoulder": return [[-w * 1.15, hip + 4], [-w * 0.2, neck + r * 0.35]];
    case "eat": return [[w * 0.9, top], [w * 1.2 - Math.max(0, s) * w * 0.75, top + 1 + Math.max(0, s) * (neck + r * 0.28 - top - 1)]];
    case "phone": return [[-w * 1.1, hip + 3], [r * 0.93, head - r * 0.3]];
    case "hug": return [[w * 1.9, chest + 6], [w * 2.3, chest - 4]];
    case "pray": return [[w * 0.35, chest + 4], [w * 0.65, chest + 4]];
    case "cover": return [[-r * 0.2, head - r * 0.1], [r * 0.46, head - r * 0.1]];
    case "work": return [[w * 0.9, top + s * 2], [w * 1.7 + s * 4, top + 1 - s * 2]];
    case "hips": return [[-w * 1.05, hip + 7], [w * 1.05, hip + 7]];
    case "down": return [[-w * 0.5, hip - 3], [w * 0.75, hip - 4]];
    default: return base !== "stand" ? [[w * 0.6, hip + 7], [w * 1.5, hip + 6]] : [[-w * 1.35, hip + 1 + s], [w * 1.35, hip + 1 - s]];
  }
}
const SEAT = 45; // a chair's seat
// How far the body moves up or down for the pose.
export const liftOf = (base: Base, look: Look) => (base === "sit" ? SEAT - frameOf(look).hip : base === "bed" ? 4 - frameOf(look).hip : 0);

export function paintPerson(g: Ctx, look: Look, s: State) {
  const { r, neck, hip, head, w } = frameOf(look);
  const skin: string = SKINS[look.skin ?? "kayumanggi"];
  const dir = s.turn < 0 ? -1 : 1;
  const t = Math.abs(s.turn);
  const X = r * 0.095; // the outline
  const k = s.k ?? 1;
  const ease = k * k * (3 - 2 * k);
  const was = s.from ?? s.pose;
  const base = s.base ?? "stand";
  const lift = liftOf(base, look);
  const [a0, b0] = handsOf(was, look, s.beat, base);
  const [a1, b1] = handsOf(s.pose, look, s.beat, base);
  const swing = s.step === undefined ? 0 : Math.sin(s.step);
  const mixP = (a: P, b: P): P => [a[0] + (b[0] - a[0]) * ease, a[1] + (b[1] - a[1]) * ease];
  let [back, front] = [mixP(a0, a1), mixP(b0, b1)];
  if (s.step !== undefined && s.pose === "stand") [back, front] = [[-w * 0.5 + swing * w * 1.2, hip + 2], [w * 0.5 - swing * w * 1.2, hip + 2]];
  const color = look.color ?? "#7c9a5e";
  const bottom = look.bottom ?? "#3a4a6b";
  const long = look.top === "duster" || look.top === "dress" || look.top === "toga" || look.top === "gown" || look.top === "coat";
  const hem = look.top === "toga" ? hip * 0.3 : look.top === "coat" ? hip * 0.62 : hip * 0.42;

  g.save();
  g.translate(0, lift + (s.step === undefined ? 0 : Math.abs(Math.cos(s.step)) * 1.6));
  g.scale(dir, 1); // drawn facing right
  const limb = (a: P, b: P, bend: number, lw = w * 0.31) => {
    const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    g.beginPath();
    g.moveTo(...a);
    g.quadraticCurveTo(mx + ((b[1] - a[1]) / len) * bend, my - ((b[0] - a[0]) / len) * bend, ...b);
    ink(g, lw);
  };
  const hand = (p: P) => { g.beginPath(); g.ellipse(p[0], p[1], w * 0.3, w * 0.33, 0, 0, 7); fill(g, INK); };
  // a palm over an eye, fingers up: skin, or two dark blobs would read as holes in the face
  const palm = (p: P, side: number) => {
    g.save();
    g.translate(...p);
    g.rotate(-side * 0.16);
    curve(g, [[-r * 0.27, -r * 0.3], [-r * 0.31, r * 0.1], [-r * 0.24, r * 0.36], [0, r * 0.42], [r * 0.24, r * 0.36], [r * 0.31, r * 0.1], [r * 0.27, -r * 0.3], [0, -r * 0.4]], true);
    fill(g, shade(skin, 1.04));
    ink(g, X * 0.8);
    for (const x of [-0.12, 0.01, 0.14]) { g.beginPath(); g.moveTo(x * r, r * 0.36); g.lineTo(x * r, r * 0.06); ink(g, X * 0.5); }
    g.restore();
  };
  const full = (neck - hip) * 1.12; // an arm at full length bends less
  const arm = (from: P, to: P, side: number) => { limb(from, to, side * Math.max(1.5, (full - Math.hypot(to[0] - from[0], to[1] - from[1])) * 0.55)); hand(to); };

  // ---- legs ----
  const shoe = (x: number, y: number) => { g.beginPath(); g.ellipse(x + w * 0.16, y + w * 0.13, w * 0.42, w * 0.2, 0, 0, 7); fill(g, look.shoes ?? INK); ink(g, 1.2); };
  if (base === "bed") {
    // under a blanket: legs stretched out where they face
    curve(g, [[-w * 1.3, hip - 5], [-w * 1.1, hip + 9], [w * 1.4, hip + 12], [w * 4.4, hip + 8], [w * 6.6, hip + 13], [w * 7.1, hip + 2], [w * 6.9, hip - 5]], true);
    fill(g, "#e9e2cf");
    ink(g, X * 0.8);
    for (const x of [1.2, 2.9, 4.6]) { curve(g, [[w * x, hip + 9], [w * (x + 0.35), hip + 2], [w * (x + 0.2), hip - 3]]); ink(g, 1.2, "#b3a68c"); }
  } else if (base === "sit") {
    const out = w * (0.5 + 1.5 * t);
    for (const q of [-0.5, 0.5]) { limb([w * q, hip + 3], [w * q + out, hip + 2], 0); limb([w * q + out, hip + 2], [w * q + out + 1, -lift + 2], 0); shoe(w * q + out + 1, -lift); }
  } else {
    const spread = 0.46;
    const [f1, f2]: P[] = [[-w * spread - swing * w * 1.35, Math.max(0, swing) * 4], [w * spread + swing * w * 1.35, Math.max(0, -swing) * 4]];
    limb([-w * spread, hip + 3], f1, s.step === undefined ? 0 : -2.5);
    limb([w * spread, hip + 3], f2, s.step === undefined ? 0 : -2.5);
    shoe(...f1);
    shoe(...f2);
  }

  // ---- behind the body ----
  const shoulder = neck - r * 0.26;
  const sticks = () => s.arms?.forEach(([x, y, bend], i) => { limb([(i ? 1 : -1) * w * 0.92, neck - r * 0.4], [x, y], bend, w * 0.33); hand([x, y]); }); // from the shoulders' outer edge
  if (s.arms && !s.over) sticks();
  if (!s.arms) { if (s.away) arm([w * 0.75, shoulder], front, 1); arm([-w * 0.72, shoulder], back, -1); }
  if (look.bag && !s.away) { curve(g, [[-w * 1.5, hip + 5], [-w * 1.62, neck - 8], [-w * 0.7, neck - 3], [-w * 0.2, hip + 4]], true); fill(g, look.bag); ink(g, X * 0.7); }
  if (look.hair === "long" || look.hair === "bob" || look.hat === "veil") {
    const low = look.hat === "veil" ? neck - r * 0.8 : look.hair === "long" ? neck - r * 0.42 : neck + r * 0.12;
    curve(g, [[-r * 1.12, head + r * 0.2], [-r * 1.16, (head + low) / 2], [-r * 0.94, low], [0, low - 2], [r * (0.94 - t * 0.3), low], [r * (1.1 - t * 0.16), (head + low) / 2], [r * 1.1, head + r * 0.2], [0, head + r]], true);
    fill(g, look.hat === "veil" ? "#e9e2d2" : look.hairColor ?? "#231a18");
    ink(g, X);
  }
  if (look.hair === "pony") { curve(g, [[-r * 0.8, head + r * 0.6], [-r * 1.45, head + r * 0.45], [-r * 1.5, head - r * 0.3], [-r * 1.15, head - r * 0.55], [-r * 1.05, head]], true); fill(g, look.hairColor ?? "#231a18"); ink(g, X * 0.8); }

  // ---- the body ----
  const torso = () => curve(g, [[-w * 0.62, neck + 3], [-w * 1.0, neck - r * 0.34], [-w * 1.14, (neck + hip) / 2], [-w * 1.02, hip + 3], [-w * 0.6, hip - 2], [w * 0.6, hip - 2], [w * 1.02, hip + 3], [w * 1.14, (neck + hip) / 2], [w * 1.0, neck - r * 0.34], [w * 0.62, neck + 3]], true);
  const skirt = () => curve(g, [[-w * 0.6, neck + 3], [-w * 1.02, neck - r * 0.34], [-w * 1.2, (neck + hip) / 2], [-w * 1.36, hem + 4], [-w * 1.2, hem], [0, hem - 2], [w * 1.2, hem], [w * 1.36, hem + 4], [w * 1.2, (neck + hip) / 2], [w * 1.02, neck - r * 0.34], [w * 0.6, neck + 3]], true);
  const body = long && base === "stand" ? skirt : torso;
  g.save();
  body();
  g.clip();
  g.fillStyle = look.top === "uniform" ? "#f0ece0" : look.top === "toga" ? "#1e2338" : look.top === "gown" ? "#a9cdd2" : look.top === "coat" ? "#eef0ea" : color;
  g.fillRect(-w * 3, -5, w * 6, neck + 12);
  const c = t * w * 0.3; // the middle of the chest moves with the turn
  const mid = (neck + hip) / 2;
  if (!long) { g.fillStyle = bottom; g.fillRect(-w * 3, -5, w * 6, hip + (neck - hip) * 0.24 + 5); }
  if (s.away) {
    if (look.bag) { curve(g, [[-w * 0.75, hip + 6], [-w * 0.8, neck - 7], [w * 0.8, neck - 7], [w * 0.75, hip + 6]], true); fill(g, look.bag); ink(g, 2); }
  } else switch (look.top ?? "shirt") {
    case "polo": case "uniform":
      g.beginPath(); g.moveTo(c, neck); g.lineTo(c, hip); ink(g, 0.8, shade(color, 0.6));
      for (const y of [0.66, 0.42]) { g.beginPath(); g.arc(c, hip + (neck - hip) * y, 1.1, 0, 7); fill(g, "#f6f0dc"); ink(g, 0.6); }
      g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(c + w * 0.26, mid + 1, w * 0.44, w * 0.46);
      if (look.top === "uniform") { g.beginPath(); g.arc(c + w * 0.48, mid + 4, w * 0.2, 0, 7); fill(g, "#e2b54a"); ink(g, 0.7); }
      curve(g, [[c - w * 0.6, neck + 2], [c - w * 0.42, neck - r * 0.3], [c, neck - r * 0.1], [c + w * 0.42, neck - r * 0.3], [c + w * 0.6, neck + 2]]); fill(g, shade(look.top === "uniform" ? "#f0ece0" : color, 1.14)); ink(g, 1);
      break;
    case "duster": case "gown": case "dress": {
      const dots = look.top === "gown" ? "#6f9ea6" : "#fbeedd";
      for (let i = 0; i < 26; i++) { const [x, y] = [((i * 37.7) % 60) - 30, hem + 3 + (i / 26) * (neck - hem - 4)]; g.beginPath(); g.arc((x / 30) * w * 1.25, y, look.top === "dress" ? 0 : look.top === "gown" ? 0.8 : 1.7, 0, 7); fill(g, dots); if (look.top === "duster") { g.beginPath(); g.arc((x / 30) * w * 1.25, y, 0.6, 0, 7); fill(g, "#c8472f"); } }
      curve(g, [[c - w * 0.5, neck + 3], [c, neck - r * 0.24], [c + w * 0.5, neck + 3]]); fill(g, skin); ink(g, 1);
      break;
    }
    case "sando": curve(g, [[c - w * 0.52, neck + 3], [c - w * 0.3, neck - r * 0.36], [c + w * 0.3, neck - r * 0.36], [c + w * 0.52, neck + 3]]); fill(g, skin); ink(g, 1); break;
    case "toga":
      g.fillStyle = "#e3ab35"; g.fillRect(c - w * 0.66, -5, w * 0.36, neck + 10); g.fillRect(c + w * 0.3, -5, w * 0.36, neck + 10);
      for (const x of [-0.66, -0.3, 0.3, 0.66]) { g.beginPath(); g.moveTo(c + w * x, 0); g.lineTo(c + w * x, neck + 5); ink(g, 0.8); }
      break;
    case "coat": case "jacket":
      curve(g, [[c - w * 0.34, neck + 4], [c - w * 0.2, hip - 8], [c + w * 0.2, hip - 8], [c + w * 0.34, neck + 4]]); fill(g, look.top === "coat" ? "#7fa8b4" : "#efe7d4"); ink(g, 1);
      break;
    default: curve(g, [[c - w * 0.42, neck + 3], [c, neck - r * 0.14], [c + w * 0.42, neck + 3]]); fill(g, skin); ink(g, 1);
  }
  if (look.outfit === "suit" && !s.away) {
    curve(g, [[c - w * 0.5, neck + 4], [c, mid], [c + w * 0.5, neck + 4]]); fill(g, "#f6f2e8"); ink(g, 1);
    g.beginPath(); g.moveTo(c - w * 0.12, neck); g.lineTo(c + w * 0.12, neck); g.lineTo(c + w * 0.16, mid + 5); g.lineTo(c, mid); g.lineTo(c - w * 0.16, mid + 5); g.closePath(); fill(g, "#b8322a"); ink(g, 0.8);
  }
  if (look.outfit === "apron" && !s.away) { curve(g, [[c - w * 0.5, neck - 6], [c - w * 0.82, mid - 2], [c - w * 0.86, 0], [c + w * 0.86, 0], [c + w * 0.82, mid - 2], [c + w * 0.5, neck - 6]], true); fill(g, "#f2ecdc"); ink(g, 1.4); }
  if (look.towel && !s.away) { curve(g, [[c - w * 0.95, neck + 4], [c - w * 0.9, mid - 3], [c - w * 0.38, mid - 4], [c - w * 0.3, neck + 4]], true); fill(g, "#f2ecdc"); ink(g, 1); g.beginPath(); g.moveTo(c - w * 0.9, mid + 2); g.lineTo(c - w * 0.36, mid + 1); ink(g, 1.2, "#c8472f"); }
  if (look.bag && !s.away) for (const x of [-0.72, 0.62]) { g.beginPath(); g.moveTo(c + w * x, neck + 3); g.lineTo(c + w * x * 1.1, hip + 6); ink(g, w * 0.2, look.bag); }
  const dim = g.createLinearGradient(-w, 0, w * 1.2, 0); // a soft shade down the back
  dim.addColorStop(0, "rgba(30,15,10,.26)"); dim.addColorStop(0.45, "rgba(30,15,10,0)");
  g.fillStyle = dim;
  g.fillRect(-w * 3, -5, w * 6, neck + 12);
  g.restore();
  body();
  ink(g, X * 0.9);
  if (base === "bed") { curve(g, [[-w * 1.25, hip + 7], [0, hip + 12], [w * 1.5, hip + 10]]); ink(g, X * 0.8); }

  // ---- the head ----
  const hold = s.pose === "cover" || s.pose === "phone" || (s.pose === "eat" && front[1] > neck);
  if (s.arms && s.over) sticks();
  if (!s.arms && !hold && !s.away) arm([w * 0.78, shoulder], front, 1);
  g.save();
  const nod = { sad: -0.06, cry: -0.07, sob: -0.12, tired: -0.07, sick: -0.1, shy: -0.1, asleep: -0.16, laugh: 0.07, happy: 0.03 }[s.mood as string] ?? 0;
  const tip = s.face ? s.face.nod : nod;
  g.translate(0, neck);
  g.rotate(tip + (s.mood === "sob" ? Math.sin((s.beat ?? 0) * 3) * 0.02 : 0));
  if (s.face) g.scale(2 - s.face.squash, s.face.squash); // as wide as it is pressed down
  g.translate(0, -neck);
  paintHead(g, look, s, skin, t, X);
  s.face?.around(g);
  g.restore();
  if (s.pose === "phone" && !s.away && ease > 0.5) { g.save(); g.translate(front[0] + w * 0.1, front[1] + r * 0.12); g.rotate(0.12); g.beginPath(); g.roundRect(-w * 0.2, -w * 0.62, w * 0.4, w * 1.3, w * 0.1); fill(g, "#4a5663"); ink(g, X * 0.6); g.restore(); }
  if (look.outfit === "scarf") {
    if (!s.away) { g.beginPath(); g.roundRect(w * 0.15 - w * 0.28, neck - 30, w * 0.56, 27, 3); fill(g, "#f2c521"); ink(g, X * 0.9); }
    g.beginPath(); g.roundRect(-w * 1.08, neck - 11, w * 2.16, 11.5, 5.5); fill(g, "#f2c521"); ink(g, X * 0.9);
  }
  if (!s.arms && hold && !s.away) arm([w * 0.78, shoulder], front, 1);
  if (s.pose === "cover" && !s.away && ease > 0.6) (palm(back, -1), palm(front, 1));
  g.restore();
}

function paintHead(g: Ctx, look: Look, s: State, skin: string, t: number, X: number) {
  const { r, head: y0 } = frameOf(look);
  const old = look.age === "old";
  const hair = look.hairColor ?? (old ? "#8d8a86" : "#231a18");
  const ring = (k = 1, sx = 1.04): P[] => Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; const q = r * k * (1 + 0.012 * Math.sin(a * 3 + 1) + 0.008 * Math.sin(a * 5)); return [Math.cos(a) * q * sx, y0 + Math.sin(a) * q]; });
  curve(g, ring(), true);
  const q = g.createRadialGradient(r * 0.25, y0 + r * 0.25, r * 0.2, 0, y0, r * 1.15);
  q.addColorStop(0, shade(skin, s.mood === "sick" ? 1.02 : LOOK.clean ? 1.04 : 1.1));
  q.addColorStop(0.65, skin);
  q.addColorStop(1, shade(skin, LOOK.clean ? 0.9 : 0.74)); // the clean look is painted flatter
  fill(g, q);
  ink(g, X * 1.25);
  if (!s.away) {
    g.save();
    curve(g, ring(), true);
    g.clip();
    if (s.face) s.face.paint(g, skin);
    else paintFace(g, look, s, t, skin);
    g.restore();
  }
  paintHair(g, look.hair ?? "short", r, y0, t, hair, old, !!s.away, X);
  if (look.hat) paintHat(g, look.hat, r, y0, t, X);
}

// Where a face's two eyes are (their middle and width) and its lines: shared with remotion/faces.ts.
function spotsOf(look: Look, t: number, glance = 0) {
  const { r, head: y0 } = frameOf(look);
  const cx = t * r * 0.3 + glance * r * 0.05; // the face slides round the head as it turns
  const gap = r * 0.34 * (1 - t * 0.16);
  const eyes: [number, number][] = [[cx - gap, 1 - t * 0.12], [cx + gap, 1 - t * 0.2]];
  return { r, y0, cx, ey: y0 - r * 0.04, L: r * 0.058, eyes };
}
export function paintWrinkles(g: Ctx, look: Look, t: number, skin: string, glance = 0) { // lines of a long life
  const { r, cx, ey, L, eyes } = spotsOf(look, t, glance);
  const old = look.age === "old";
  const crease = shade(skin, 0.62);
  for (const [i, [x]] of eyes.entries()) {
    const o = i ? 1 : -1;
    curve(g, [[x - r * 0.15, ey - r * 0.2], [x, ey - r * 0.245], [x + r * 0.15, ey - r * 0.2]]); ink(g, L * 0.7, crease);
    if (old) {
      for (const a of [-0.1, 0.04, 0.17]) { g.beginPath(); g.moveTo(x + o * r * 0.24, ey + r * a * 0.8); g.lineTo(x + o * r * 0.35, ey + r * a * 1.5); ink(g, L * 0.6, crease); }
      curve(g, [[cx + o * r * 0.22, ey - r * 0.26], [cx + o * r * 0.36, ey - r * 0.44], [cx + o * r * 0.34, ey - r * 0.64]]); ink(g, L * 0.75, crease);
    }
  }
  if (old) for (const b of [0.44, 0.53]) { curve(g, [[cx - r * 0.26, ey + r * b], [cx, ey + r * (b + 0.03)], [cx + r * 0.26, ey + r * b]]); ink(g, L * 0.55, crease); }
}
export function paintGlasses(g: Ctx, look: Look, t: number, glance = 0) {
  const { r, ey, L, eyes } = spotsOf(look, t, glance);
  for (const [x] of eyes) { g.beginPath(); g.ellipse(x, ey, r * 0.25, r * 0.25, 0, 0, 7); fill(g, "rgba(255,255,255,.14)"); ink(g, L * 0.95); } g.beginPath(); g.moveTo(eyes[0][0] + r * 0.25, ey + 1); g.lineTo(eyes[1][0] - r * 0.25, ey + 1); ink(g, L); g.beginPath(); g.moveTo(eyes[0][0] - r * 0.25, ey); g.lineTo(-r, ey + r * 0.08); ink(g, L);
}
export function paintMustache(g: Ctx, look: Look, t: number, glance = 0) {
  const { r, y0, cx: mx } = spotsOf(look, t, glance);
  const my = y0 - r * 0.46;
  curve(g, [[mx - r * 0.26, my + r * 0.07], [mx - r * 0.1, my + r * 0.18], [mx, my + r * 0.14], [mx + r * 0.1, my + r * 0.18], [mx + r * 0.26, my + r * 0.07], [mx, my + r * 0.1]], true); fill(g, look.age === "old" ? "#9a9692" : INK);
}

function paintFace(g: Ctx, look: Look, s: State, t: number, skin: string) {
  const { r, y0, cx, ey, L, eyes } = spotsOf(look, t, s.look);
  const old = look.age === "old";
  const m = s.mood;
  const crease = shade(skin, 0.62);
  if (old || m === "tired" || m === "sick") paintWrinkles(g, look, t, skin, s.look);
  const closed = s.blink || m === "asleep";
  const arcEye = (x: number, up: number) => { bow(g, [x - r * 0.14, ey - up * r * 0.05], [x, ey + up * r * 0.08], [x + r * 0.14, ey - up * r * 0.05]); ink(g, L * 1.5); };
  for (const [i, [x, k]] of eyes.entries()) {
    const o = i ? 1 : -1;
    const [ex, eh] = [r * 0.092 * k, r * 0.152];
    if (m === "sob") { g.beginPath(); g.moveTo(x + o * r * 0.13, ey + r * 0.11); g.lineTo(x - o * r * 0.1, ey); g.lineTo(x + o * r * 0.13, ey - r * 0.1); ink(g, L * 1.5); }
    else if (m === "happy" || m === "laugh") arcEye(x, 1);
    else if (closed) arcEye(x, -0.7);
    else {
      if (m === "shock") { g.beginPath(); g.ellipse(x, ey, r * 0.19, r * 0.23, 0, 0, 7); fill(g, "#fbf6e8"); ink(g, L); }
      const lid = m === "tired" || m === "sick" || m === "shy" || m === "angry";
      g.save();
      if (lid) { g.beginPath(); g.rect(x - r, ey - r, r * 2, r * (1.05 + Math.max(0, s.gaze?.[1] ?? 0) * 0.1)); g.clip(); }
      g.beginPath();
      const [gx, gy] = [(s.gaze?.[0] ?? 0) * r * 0.06, (s.gaze?.[1] ?? 0) * r * 0.06];
      g.ellipse(x + gx, ey + gy - (m === "shy" ? r * 0.05 : 0), ex, eh, 0, 0, 7);
      fill(g, INK);
      g.restore();
      g.beginPath();
      g.arc(x + gx + r * 0.03, ey + gy + r * (lid ? -0.01 : 0.055), r * 0.028, 0, 7);
      fill(g, m === "cry" ? "#ffffff" : "rgba(255,255,255,.55)");
      if (lid) { // a heavy lid
        const tilt = m === "angry" ? -o * 0.06 : o * 0.03;
        g.beginPath(); g.moveTo(x - r * 0.15, ey + r * (0.05 + tilt)); g.lineTo(x + r * 0.15, ey + r * (0.05 - tilt)); ink(g, L * 1.1);
      }
      if (m === "cry") { curve(g, [[x - r * 0.12, ey - r * 0.16], [x, ey - r * 0.2], [x + r * 0.12, ey - r * 0.16]]); ink(g, L, "rgba(190,222,236,.95)"); }
    }
    // brows: inner end up when sad, down when angry
    const worry = { sad: 0.13, worried: 0.12, cry: 0.15, sob: 0.1, sick: 0.1, shy: 0.08, tired: 0.05, shock: 0.04, angry: -0.13 }[m as string] ?? 0;
    const up = { shock: 0.12, laugh: 0.07, happy: 0.06, smile: 0.03, angry: -0.07 }[m as string] ?? 0;
    const by = ey + r * (0.31 + up);
    curve(g, [[x - o * r * 0.17, by + r * worry], [x, by + r * (worry * 0.45 + 0.035)], [x + o * r * 0.17, by - r * worry * 0.35]]);
    ink(g, L * (old ? 1.4 : 1.65), old ? shade("#5a534e", 0.8) : INK);
    if ((m === "happy" || m === "laugh" || m === "smile") && !old) { g.beginPath(); g.ellipse(x + o * r * 0.17, ey - r * 0.28, r * 0.12, r * 0.07, 0, 0, 7); fill(g, "rgba(214,84,52,.2)"); }
  }
  if (look.glasses) paintGlasses(g, look, t, s.look);
  // the mouth
  const my = y0 - r * 0.46, mx = cx;
  const open = s.talk ?? 0;
  const D = (w: number, h: number) => {
    const lips = () => { g.beginPath(); g.moveTo(mx - w, my + r * 0.05); g.quadraticCurveTo(mx, my - r * 0.02, mx + w, my + r * 0.05); g.quadraticCurveTo(mx + w * 0.8, my - h, mx, my - h); g.quadraticCurveTo(mx - w * 0.8, my - h, mx - w, my + r * 0.05); g.closePath(); };
    lips(); fill(g, "#3d1512");
    g.save(); lips(); g.clip(); g.fillStyle = "#fbf6e8"; g.fillRect(mx - w, my - r * 0.035, w * 2, r * 0.12); g.beginPath(); g.ellipse(mx, my - h, w * 0.55, h * 0.4, 0, 0, 7); fill(g, "#b5473c"); g.restore();
    lips(); ink(g, L);
  };
  if (m === "laugh") D(r * 0.34, r * 0.3);
  else if (m === "happy") D(r * 0.28, r * (0.17 + open * 0.08));
  else if (m === "shock") { g.beginPath(); g.ellipse(mx, my - r * 0.03, r * 0.1, r * 0.14, 0, 0, 7); fill(g, "#3d1512"); ink(g, L); }
  else if (m === "sob") { const w = r * 0.24, j = Math.sin((s.beat ?? 0) * 5) * r * 0.02; curve(g, [[mx - w, my - r * 0.12], [mx - w * 0.6, my + r * 0.04 + j], [mx, my + r * 0.08], [mx + w * 0.6, my + r * 0.04 - j], [mx + w, my - r * 0.12], [mx, my - r * 0.07]], true); fill(g, "#3d1512"); ink(g, L); }
  else if (open > 0.08) { g.beginPath(); g.ellipse(mx, my, r * (0.12 + 0.05 * open), r * (0.03 + 0.1 * open), 0, 0, 7); fill(g, "#3d1512"); ink(g, L); }
  else {
    const bend = { smile: -0.11, neutral: -0.015, sad: 0.1, worried: 0.06, cry: 0.11, tired: 0.02, sick: 0.04, angry: 0.08, shy: 0.03, asleep: -0.03 }[m as string] ?? 0;
    const w = r * (m === "smile" ? 0.27 : 0.17);
    bow(g, [mx - w, my - bend * r * 0.5], [mx, my + bend * r * 0.7], [mx + w, my - bend * r * 0.5]);
    ink(g, L * 1.3);
    if (bend > 0.07) { bow(g, [mx - r * 0.09, my - r * 0.18], [mx, my - r * 0.145], [mx + r * 0.09, my - r * 0.18]); ink(g, L * 0.7, crease); }
  }
  if (look.mustache) paintMustache(g, look, t, s.look);
  // tears: one that rolls (cry), or two streams with drops running down (sob)
  const tear = s.tear ?? 0;
  if (m === "sob" || (m === "cry" && tear > 0)) for (const [i, [x]] of eyes.entries()) {
    if (m === "cry" && i) continue;
    const top = ey - r * 0.17, low = y0 - r * 0.9;
    const end = m === "sob" ? low : top + (low - top) * Math.min(1, tear);
    curve(g, [[x, top], [x - r * 0.02, (top + end) / 2], [x + r * 0.01, end]]);
    ink(g, r * 0.06, "rgba(176,214,232,.85)");
    for (const d of m === "sob" ? [0, 0.5] : [0.999]) { const y = m === "sob" ? top + (low - top) * (((s.beat ?? 0) * 0.42 + d + i * 0.2) % 1) : end; g.beginPath(); g.ellipse(x, y, r * 0.062, r * 0.085, 0, 0, 7); fill(g, "#d4edf7"); ink(g, L * 0.45, "rgba(70,120,150,.7)"); }
  }
}

function paintHair(g: Ctx, style: NonNullable<Look["hair"]>, r: number, y0: number, t: number, color: string, old: boolean, away: boolean, X: number) {
  const top = (k: number, a0: number, a1: number, n = 12, bump = 0): P[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; const q = r * k * (1 + (i % 2 ? bump : 0)); return [Math.cos(a) * q * 1.04, y0 + Math.sin(a) * q]; });
  const at = (x: number, y: number): P => [x * r, y0 + y * r];
  const sh = t * 0.14; // the hairline turns with the face
  const paint = (pts: P[]) => {
    curve(g, pts, true);
    const q = g.createLinearGradient(-r, y0 + r, r * 0.6, y0);
    q.addColorStop(0, shade(color, 0.8)); q.addColorStop(0.55, shade(color, 1.25)); q.addColorStop(1, shade(color, 0.9));
    fill(g, q);
    ink(g, X * 1.1);
  };
  if (away) {
    if (style === "bald") return paint([at(-1.05, 0.1), at(-1.02, -0.42), at(0, -0.6), at(1.02, -0.42), at(1.05, 0.1), at(0, -0.1)]);
    paint([...top(1.07, -0.35, Math.PI + 0.35, 16), at(-0.5, -0.8), at(0.5, -0.8)]);
    if (style === "bun") { g.beginPath(); g.arc(0, y0 + r * 0.55, r * 0.42, 0, 7); fill(g, color); ink(g, X); }
    return;
  }
  switch (style) {
    case "bald":
      for (const o of [-1, 1]) paint([at(o * 1.06, 0.3), at(o * 1.14, 0.02), at(o * 1.04, -0.3), at(o * 0.9, -0.1), at(o * 0.93, 0.18)]);
      curve(g, [at(-0.3, 0.98), at(-0.05, 1.1), at(0.3, 1.0)]); ink(g, r * 0.035, color);
      return;
    case "curly": paint([...top(1.1, 0.12, Math.PI - 0.12, 14, 0.14), at(-0.84 + sh, 0.34), at(-0.5 + sh, 0.56), at(-0.15 + sh, 0.44), at(0.2 + sh, 0.6), at(0.55 + sh, 0.46), at(0.86, 0.34)]); break;
    case "side": paint([...top(1.09, 0.05, Math.PI - 0.05), at(-0.93, 0.36), at(-0.72 + sh, 0.6), at(-0.2 + sh, 0.46), at(0.36 + sh, 0.6), at(0.72 + sh, 0.66), at(0.9, 0.36)]); break;
    case "bun":
      g.beginPath(); g.ellipse(-r * 0.2 * t, y0 + r * 1.22, r * 0.4, r * 0.34, 0, 0, 7); fill(g, color); ink(g, X);
      paint([...top(1.06, 0.06, Math.PI - 0.06), at(-0.95, 0.28), at(-0.62 + sh, 0.58), at(0.02 + sh, 0.78), at(0.64 + sh, 0.58), at(0.95, 0.28)]);
      break;
    case "long": case "bob": paint([...top(1.08, -0.2, Math.PI + 0.2, 14), at(-0.98, 0.1), at(-0.74 + sh, 0.42), at(-0.08 + sh, 0.76), at(0.12 + sh, 0.74), at(0.72 + sh, 0.4), at(0.99, 0.1)]); break;
    case "pony": paint([...top(1.06, 0.06, Math.PI - 0.06), at(-0.94, 0.3), at(-0.55 + sh, 0.5), at(0 + sh, 0.56), at(0.5 + sh, 0.5), at(0.94, 0.3)]); break;
    case "tuft":
      curve(g, [at(-0.12, 1.0), at(-0.16, 1.3), at(0.14, 1.46), at(0.06, 1.24), at(0.16, 1.02)], true); fill(g, color); ink(g, X * 0.9);
      paint([...top(1.06, 0.1, Math.PI - 0.1), at(-0.92, 0.34), at(-0.62 + sh, 0.56), at(-0.16 + sh, 0.6), at(0.3 + sh, 0.5), at(0.66 + sh, 0.6), at(0.92, 0.34)]);
      break;
    default: paint([...top(1.06, 0.06, Math.PI - 0.06), at(-0.95, 0.32), at(-0.7 + sh, 0.58), at(-0.28 + sh, 0.62), at(0.1 + sh, 0.54), at(0.5 + sh, 0.64), at(0.8 + sh * 0.6, 0.5), at(0.95, 0.3)]);
  }
  if (old) for (let i = 0; i < 11; i++) { const a = 0.72 + (i / 10) * 1.7; const [p, q] = [0.86 + 0.05 * Math.sin(i * 2.3), 0.98]; g.beginPath(); g.moveTo(Math.cos(a) * r * p, y0 + Math.sin(a) * r * p); g.lineTo(Math.cos(a - 0.04) * r * q, y0 + Math.sin(a - 0.04) * r * q); ink(g, r * 0.03, "rgba(245,242,235,.75)"); }
  else { curve(g, [at(-0.58 + sh, 0.86), at(-0.2 + sh, 0.97), at(0.2 + sh, 0.95)]); ink(g, r * 0.035, "rgba(255,255,255,.2)"); }
}

function paintHat(g: Ctx, hat: NonNullable<Look["hat"]>, r: number, y0: number, t: number, X: number) {
  const at = (x: number, y: number): P => [x * r, y0 + y * r];
  const flat = (pts: P[], c: string) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); fill(g, c); ink(g, X); };
  const brim = (rx: number, ry: number, y: number, c: string) => { g.beginPath(); g.ellipse(0, y0 + y * r, rx * r, ry * r, 0, 0, 7); fill(g, c); ink(g, X); };
  if (hat === "gradcap") {
    flat([at(-0.86, 0.62), at(-0.84, 0.98), at(0.84, 0.98), at(0.86, 0.62), at(0.4, 0.72), at(-0.4, 0.72)], "#20253a");
    flat([at(-1.36, 1.06), at(0.05, 0.84), at(1.36, 1.1), at(0.05, 1.36)], "#2a3050");
    curve(g, [at(0.05, 1.1), at(0.7, 1.12), at(1.12, 1.04), at(1.16, 0.62)]); ink(g, r * 0.06, "#e8b23c");
    flat([at(1.08, 0.64), at(1.24, 0.64), at(1.27, 0.3), at(1.05, 0.3)], "#e8b23c");
  } else if (hat === "cap") { curve(g, [at(-1.04, 0.4), at(-0.8, 1.0), at(0, 1.24), at(0.8, 1.0), at(1.02, 0.42), at(0, 0.5)], true); fill(g, "#34568c"); ink(g, X); curve(g, [at(0.1 + t * 0.2, 0.5), at(0.9, 0.56), at(1.5, 0.36), at(0.9, 0.34)], true); fill(g, "#28436e"); ink(g, X); }
  else if (hat === "straw") { curve(g, [at(-0.86, 0.6), at(-0.78, 1.18), at(0, 1.42), at(0.78, 1.18), at(0.86, 0.6)], true); fill(g, "#e3c57c"); ink(g, X); flat([at(-0.88, 0.62), at(-0.85, 0.86), at(0.85, 0.86), at(0.88, 0.62)], "#3a2a22"); brim(1.7, 0.2, 0.6, "#e9cf8c"); }
  else if (hat === "tophat") { flat([at(-0.78, 0.66), at(-0.84, 2.05), at(0.84, 2.05), at(0.78, 0.66)], "#2a2a33"); flat([at(-0.79, 0.7), at(-0.8, 0.98), at(0.8, 0.98), at(0.79, 0.7)], "#b8322a"); brim(1.36, 0.16, 0.66, "#2a2a33"); }
  else if (hat === "chef") { curve(g, [at(-0.8, 0.8), at(-1.14, 1.42), at(-0.62, 1.92), at(0, 1.8), at(0.62, 1.92), at(1.14, 1.42), at(0.8, 0.8)], true); fill(g, "#fbf8f0"); ink(g, X); flat([at(-0.88, 0.54), at(-0.84, 0.98), at(0.84, 0.98), at(0.88, 0.54)], "#f1ece0"); }
  else if (hat === "hardhat") { curve(g, [at(-1.04, 0.5), at(-0.9, 1.1), at(0, 1.42), at(0.9, 1.1), at(1.04, 0.5)], true); fill(g, "#f2b61f"); ink(g, X); curve(g, [at(-0.16, 1.4), at(-0.2, 0.9), at(-0.2, 0.56)]); ink(g, r * 0.05, "#b98208"); curve(g, [at(0.16, 1.4), at(0.2, 0.9), at(0.2, 0.56)]); ink(g, r * 0.05, "#b98208"); brim(1.24, 0.13, 0.52, "#f2b61f"); }
  else if (hat === "police" || hat === "captain") {
    curve(g, [at(-0.96, 0.66), at(-1.3, 1.1), at(-0.7, 1.42), at(0.7, 1.42), at(1.3, 1.1), at(0.96, 0.66)], true); fill(g, hat === "police" ? "#24365f" : "#f4f1e8"); ink(g, X);
    flat([at(-1.0, 0.52), at(-0.98, 0.8), at(0.98, 0.8), at(1.0, 0.52)], "#1d1d24");
    g.beginPath(); g.arc(t * r * 0.3, y0 + r * 1.06, r * 0.17, 0, 7); fill(g, "#e8b23c"); ink(g, X * 0.7);
    curve(g, [at(-0.5 + t * 0.4, 0.54), at(0.1 + t * 0.5, 0.36), at(0.75 + t * 0.6, 0.52)], true); fill(g, "#1d1d24"); ink(g, X * 0.8);
  }
  else if (hat === "crown") flat([at(-0.82, 0.62), at(-0.98, 1.5), at(-0.46, 1.08), at(0, 1.68), at(0.46, 1.08), at(0.98, 1.5), at(0.82, 0.62)], "#f0b92b");
  else if (hat === "salakot") { curve(g, [at(-1.55, 0.42), at(0, 1.62), at(1.55, 0.42), at(0, 0.56)], true); fill(g, "#cfa661"); ink(g, X); for (const k of [0.5, 0.8]) { curve(g, [at(-1.4 * k, 1.5 - 0.95 * k), at(0, 1.62 - 0.72 * k), at(1.4 * k, 1.5 - 0.95 * k)]); ink(g, r * 0.025, "#8a6a34"); } }
  else { curve(g, [at(-1.1, 0.2), at(-0.9, 0.98), at(0, 1.2), at(0.9, 0.98), at(1.1, 0.2), at(0.7, 0.66), at(0, 0.84), at(-0.7, 0.66)], true); fill(g, "#efe8d8"); ink(g, X); }
}
