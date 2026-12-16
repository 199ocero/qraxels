import * as THREE from "three";
import { AGES, HAIRS, HATS, MOODS, POSES, SKINS, TOPS, frameOf, liftOf, paintPerson, type Base, type Look, type Mood, type State } from "./people2d.ts";
import { LOOK, TIMES, type Time } from "./toon.ts";
import { FPS, font } from "./theme.ts";
import { armsOf, type ActName } from "./cast.ts";
import { CARRIES, FEELINGS, paintAround, paintFeeling, squashOf, type Face, type Feeling } from "./faces.ts";
import { FOV, makeWorld, type V3, type World } from "./worldkit.ts";

// The kit a Pinoy drama's world is written with (layout "drama", projects/{id}/draw/world.tsx; prompts/draw-drama.md
// documents it): worldkit's shapes and camera in the cartoon look (toon.ts), plus Filipino people, places and things.

type Way = "left" | "right" | "camera" | "away" | number;
type Pose = State["pose"];
type Opts = { color?: string; words?: string; w?: number; h?: number; d?: number; n?: number; mat?: string; people?: boolean; lit?: boolean };
type G = THREE.Group;
const TURN = { left: -0.95, right: 0.95, camera: 0.12 } as Record<string, number>;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const CARD = { stand: [-68, 68], sit: [-68, 68], bed: [-130, 130] } as Record<Base, [number, number]>; // centimetres painted left and right of a person
const APART = 200; // metres between two places, so no shot ever sees its neighbour

export const PLACES: Record<string, string> = {
  kusina: "a poor family's kitchen, 4.4 wide: plywood and hollow-block walls, barred window (left), gingham table 1.3 × 0.7 at [0,0,0] with its top at y 0.58, stools, clay stove and pots (right), plate shelf, calendar, clock, a hanging bulb. People eat at z -0.55 behind the table or x ±0.95 beside it",
  kwarto: "a small bedroom: wooden bed along the back with its mattress top at y 0.45 (someone in bed sits at [0,0.45,-1.1]), window with a curtain (left), cabinet, electric fan, framed photo",
  eskinita: "a narrow street between hollow-block and wooden houses running away from the camera (z 4 to -30), power lines, potted plants, bougainvillea, laundry, a sari-sari store on the right at z -1.5",
  eskwela: "an elementary school front: long building behind a low wall, gate at [0,0,-2.4], flagpole, trees, its name on an arch (words)",
  palengke: "a wet market: fruit and vegetable stalls left and right, signs, hanging bulbs, crates; people buy at z 0, sellers stand behind the stalls at x ±1.9",
  ospital: "a hospital ward: white bed along x with its mattress top at y 0.5 (a patient sits at [-0.55,0.5,-0.6], facing right), IV drip, green curtain, window, visitor's stool at [1.15,0,0.2]",
  opisina: "an office at night: desk at [0,0,0] with its top at y 0.58, computer, papers, chair behind it at z -0.55, windows over the lit city",
  kalsada: "a country road running away from the camera between rice fields, coconut palms, far mountains, a nipa waiting shed on the left at [-3,0,-2]",
  sementeryo: "a hillside cemetery: white tombs and crosses, the grave of the story at [0,0,-0.6] (words = the name on it), a big tree, candles",
};

export const THINGS: Record<string, string> = {
  plato: "enamel plate (color, n = 1: with food heaped on it: part.food)", manok: "a fried chicken leg 0.16 long", litson_manok: "a whole roast chicken on a plate 0.4 wide", kanin: "a bowl of rice", tutong: "a scrap of burnt rice",
  kaldero: "a sooty cooking pot 0.3 wide with a lid (part.lid lifts off)", baso: "a glass of water", baunan: "a child's lunch box (color)", supot: "a thin plastic bag, full (color)",
  mesa: "a wooden table with a cloth (w, d, h, mat = the cloth)", upuan: "a monobloc chair, seat at 0.45 (color)", bangko: "a wooden stool, seat at 0.45", aparador: "a wooden cabinet 0.9 wide, 1.7 high",
  litrato: "a framed photo 0.3 wide standing on its edge (words = a line under it)", notebook: "a worn school notebook lying flat (color)", sobre: "a brown pay envelope with bills sticking out", cellphone: "an old keypad phone standing, 0.14 high", tsinelas: "a pair of worn rubber slippers (color)",
  kandila: "a lit candle (glows)", bulaklak: "a bunch of white flowers lying down", paso: "a potted plant 0.6 high (color of the pot)", kahon: "a cardboard box (w, h, d, words)", bag: "a travel bag (color)", payong: "an open umbrella 1.1 wide, its handle's end at the origin (color)", electricfan: "a stand fan 1.1 high",
  tricycle: "a tricycle 2.2 long facing the camera, sidecar on the left (color, words on its front)", puno: "a leafy tree 4.5 high", niyog: "a coconut palm 6 high", poste: "a power pole 6.5 high", bahay: "a small house of hollow blocks and wood with a tin roof (w, h, d, color)", karatula: "a painted sign on two posts (words, color, w)",
};

type Said = { word: string; start: number; end: number };
// How open the speaker's mouth is on frame f: shut between words, one open-and-close per syllable (vowel group) while a word is said.
export const mouthAt = ({ f0, v }: { f0: number; v: Said[] }, f: number) => {
  if (!v.length) return [0.15, 0.9, 0.5, 1, 0.25, 0.7][Math.floor((f - f0) / 3) % 6]; // a span with no words in it: the old flap
  const t = f / FPS, x = v.find((x) => t >= x.start && t < x.end);
  if (!x) return 0;
  const n = Math.max(1, x.word.toLowerCase().match(/[aeiouy]+/g)?.length ?? 1);
  return Math.round(Math.sin(Math.PI * ((((t - x.start) / (x.end - x.start)) * n) % 1)) * 4) / 4 || 0.25;
};

export function makeDrama({ scenes, words }: Parameters<typeof makeWorld>[0]) {
  const said: Said[] = words.map((x, i) => ({ word: x.word, start: x.start, end: x.end ?? words[i + 1]?.start ?? x.start + 0.3 }));
  let framed = false; // the cameras are fitted: before that there is no view to ask for
  const world = makeWorld({ scenes, words, toon: true });
  const { api: w, root, kit } = world;
  const { box, cyl, ball, lathe, extrude, tube, poly, group, cloth, drape, text, lamp, mat } = w;
  const P = Math.PI;
  const R = (o: THREE.Object3D, x = 0, y = 0, z = 0) => (o.rotation.set(x, y, z), o);
  const toonPrint = (cw: number, ch: number, draw: (g: CanvasRenderingContext2D) => void, see = false) => { // a drawing on a thing
    const m = new THREE.MeshBasicMaterial({ transparent: see });
    m.userData.print = true;
    const paint = () => {
      if (typeof document === "undefined") return;
      const c = Object.assign(document.createElement("canvas"), { width: cw, height: ch });
      draw(c.getContext("2d")!);
      m.map?.dispose();
      m.map = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
      m.needsUpdate = true;
    };
    kit.painted.push(paint); // once the fonts are there
    return m;
  };
  const card = (cw: number, ch: number, pos: V3, m: THREE.Material, parent: THREE.Object3D) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), m);
    o.position.set(...pos);
    printed.push(m as THREE.MeshBasicMaterial);
    return kit.add(o, parent);
  };
  const panes: { m: THREE.MeshBasicMaterial; day: THREE.Color }[] = []; // windows: daylight, or what the time of day shows
  const printed: THREE.MeshBasicMaterial[] = []; // unlit drawings take the light's tint, like the people
  const sign = (s: string, sw: number, pos: V3, bg: string, ink: string, parent: THREE.Object3D) => {
    box([sw, sw * 0.3, 0.04], [pos[0], pos[1] - sw * 0.15, pos[2] - 0.025], bg, parent);
    return card(sw * 0.96, sw * 0.26, pos, toonPrint(768, 208, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 768, 208); g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `${Math.min(150, 1250 / s.length)}px ${font.round}`; g.fillText(s, 384, 110, 740); }), parent);
  };

  // ---- things ----
  const things: Record<string, (g: G, o: Opts) => Record<string, THREE.Object3D> | void> = {
    plato(g, { color = "#ece6d6", n = 0 }) {
      lathe([[0, 0], [0.07, 0], [0.135, 0.022], [0.14, 0.028], [0.07, 0.01], [0, 0.01]], [0, 0, 0], color, g);
      const food = group([0, 0.01, 0], g);
      const r = rand(5);
      for (let i = 0; i < 16; i++) { const a = r() * 7, q = r() * 0.05; ball(0.026, [Math.cos(a) * q - 0.02, r() * 0.03, Math.sin(a) * q], "white", food); }
      food.visible = n > 0;
      return { food };
    },
    manok(g) {
      const o = group([0, 0.035, 0], g);
      R(o, 0, 0.5, 0);
      R(lathe([[0, 0], [0.02, 0.004], [0.042, 0.03], [0.046, 0.06], [0.03, 0.095], [0.014, 0.115], [0, 0.118]], [0, 0, 0], "#b9641f", o), 0, 0, -P / 2);
      R(cyl(0.009, 0.06, [0.1, 0, 0], "white", o), 0, 0, -P / 2);
      for (const z of [-0.008, 0.008]) ball(0.011, [0.16, -0.011, z], "white", o);
    },
    litson_manok(g) {
      lathe([[0, 0], [0.12, 0], [0.2, 0.025], [0.21, 0.032], [0.12, 0.012], [0, 0.012]], [0, 0, 0], "#ece6d6", g);
      const b = ball(0.1, [0, 0.015, 0], "#b5601d", g); b.scale.set(1.25, 0.85, 0.95);
      const c = ball(0.075, [-0.08, 0.04, 0], "#c06d25", g); c.scale.set(1, 0.9, 1);
      for (const s of [-1, 1]) { const l = group([0.08, 0.06, s * 0.07], g); R(l, 0, -s * 0.5, 0.5); R(lathe([[0, 0], [0.04, 0.02], [0.042, 0.05], [0.016, 0.1], [0, 0.105]], [0, 0, 0], "#a9571a", l), 0, 0, -P / 2); R(cyl(0.009, 0.05, [0.09, 0, 0], "white", l), 0, 0, -P / 2); const q = ball(0.036, [-0.04, 0.055, s * 0.095], "#a9571a", g); q.scale.set(1.5, 0.7, 0.7); }
      for (let i = 0; i < 7; i++) { const a = (i / 7) * P * 2; const q = ball(0.032, [Math.cos(a) * 0.15, 0.012, Math.sin(a) * 0.15], "leaf", g); q.scale.set(1, 0.3, 0.7); }
    },
    kanin(g) { lathe([[0, 0], [0.045, 0], [0.09, 0.06], [0.094, 0.06], [0.085, 0.05], [0, 0.05]], [0, 0, 0], "#86a6ad", g); const r = ball(0.078, [0, 0.02, 0], "white", g); r.scale.y = 0.75; },
    tutong(g) { const a = extrude([[-0.06, -0.03], [-0.02, -0.05], [0.05, -0.035], [0.065, 0.01], [0.02, 0.045], [-0.05, 0.03]], 0.018, [0, 0.012, 0], "#5b3a1e", g); R(a, P / 2); for (let i = 0; i < 6; i++) ball(0.011, [((i * 37) % 9) / 100 - 0.04, 0.016, ((i * 23) % 7) / 100 - 0.03], "#b98a4a", g); },
    kaldero(g) {
      lathe([[0, 0], [0.12, 0], [0.148, 0.03], [0.15, 0.16], [0.158, 0.165], [0.158, 0.175], [0.14, 0.175], [0.138, 0.03], [0, 0.02]], [0, 0, 0], "steel", g);
      cyl(0.1505, 0.06, [0, 0.015, 0], "black", g, 0.1515);
      for (const s of [-1, 1]) tube([[s * 0.15, 0.12, -0.035], [s * 0.185, 0.125, -0.02], [s * 0.185, 0.125, 0.02], [s * 0.15, 0.12, 0.035]], 0.007, "iron", g);
      const lid = group([0, 0.175, 0], g);
      lathe([[0, 0.035], [0.06, 0.03], [0.15, 0.006], [0.152, 0], [0, 0]], [0, 0, 0], "steel", lid);
      ball(0.017, [0, 0.032, 0], "black", lid);
      return { lid };
    },
    baso(g) { cyl(0.032, 0.1, [0, 0, 0], "#b7d2d6", g, 0.037); },
    baunan(g, { color = "#3f7fb5" }) { box([0.2, 0.08, 0.14], [0, 0, 0], color, g, 0.015); box([0.206, 0.022, 0.146], [0, 0.08, 0], "#f0c766", g, 0.01); for (const s of [-1, 1]) box([0.012, 0.04, 0.05], [s * 0.105, 0.05, 0], "white", g); },
    supot(g, { color = "#d8dfe0" }) { extrude([[-0.1, 0], [0.1, 0], [0.13, 0.06], [0.12, 0.17], [0.07, 0.21], [0.03, 0.19], [-0.03, 0.19], [-0.07, 0.21], [-0.12, 0.17], [-0.13, 0.06]], 0.14, [0, 0, 0], color, g, { bevel: 0.025 }); for (const s of [-1, 1]) tube([[s * 0.07, 0.19, 0], [s * 0.055, 0.28, 0], [0, 0.315, 0]], 0.011, color, g); box([0.13, 0.05, 0.004], [0, 0.07, 0.07], "#c0312f", g, 0.002); },
    mesa(g, { w: W = 1.3, d: D = 0.7, h: H = 0.58, mat: m = "gingham" }) {
      box([W, 0.04, D], [0, H - 0.045, 0], "wood", g);
      for (const x of [-1, 1]) for (const z of [-1, 1]) box([0.06, H - 0.04, 0.06], [x * (W / 2 - 0.07), 0, z * (D / 2 - 0.07)], "darkwood", g);
      for (const z of [-1, 1]) box([W - 0.16, 0.08, 0.03], [0, H - 0.13, z * (D / 2 - 0.07)], "darkwood", g);
      if (m !== "none") { box([W + 0.02, 0.008, D + 0.02], [0, H - 0.006, 0], m, g, 0.003); drape([W + 0.02, 0.14], [0, H - 0.142, D / 2 + 0.02], m, g); for (const s of [-1, 1]) R(drape([D + 0.02, 0.14], [s * (W / 2 + 0.02), H - 0.142, 0], m, g), 0, s * P / 2); }
    },
    upuan(g, { color = "white" }) {
      box([0.44, 0.03, 0.42], [0, 0.42, 0], color, g, 0.015);
      for (const x of [-1, 1]) { for (const z of [-1, 1]) R(box([0.045, 0.43, 0.04], [x * 0.19, 0, z * 0.18], color, g), z * 0.05, 0, -x * 0.05); tube([[x * 0.21, 0.44, 0.18], [x * 0.23, 0.63, 0.16], [x * 0.23, 0.65, -0.1], [x * 0.2, 0.6, -0.2]], 0.018, color, g); box([0.04, 0.42, 0.03], [x * 0.19, 0.44, -0.2], color, g); }
      box([0.42, 0.07, 0.03], [0, 0.82, -0.205], color, g, 0.015);
      for (const x of [-0.11, -0.037, 0.037, 0.11]) box([0.045, 0.36, 0.015], [x, 0.46, -0.2], color, g);
    },
    bangko(g) { box([0.4, 0.04, 0.3], [0, 0.41, 0], "wood", g); for (const x of [-1, 1]) for (const z of [-1, 1]) R(box([0.045, 0.42, 0.045], [x * 0.15, 0, z * 0.1], "darkwood", g), z * 0.06, 0, -x * 0.06); box([0.3, 0.035, 0.03], [0, 0.16, 0], "darkwood", g); },
    aparador(g, { w: W = 0.9, h: H = 1.7 }) { box([W, H, 0.45], [0, 0, 0], "darkwood", g); for (const s of [-1, 1]) { box([W / 2 - 0.05, H - 0.16, 0.02], [s * W * 0.25, 0.09, 0.232], "wood", g); box([W / 2 - 0.19, H - 0.36, 0.012], [s * W * 0.25, 0.19, 0.246], "oak", g); ball(0.016, [s * 0.05, H * 0.5, 0.26], "brass", g); } box([W + 0.08, 0.05, 0.5], [0, H, 0], "wood", g); },
    litrato(g, { words: s = "" }) {
      box([0.3, 0.38, 0.025], [0, 0, 0], "darkwood", g);
      card(0.25, 0.33, [0, 0.19, 0.0145], toonPrint(400, 528, (c) => {
        c.fillStyle = "#e8d5a6"; c.fillRect(0, 0, 400, 528); c.fillStyle = "#b9c79a"; c.fillRect(0, 330, 400, 198);
        for (const [x, k, l] of [[140, 1.72, { hair: "bun", top: "duster", color: "#c9656b" }], [275, 1.72, { age: "kid", hair: "tuft", top: "uniform", bottom: "#2f4f8f" }]] as [number, number, Look][]) { c.save(); c.translate(x, 440); c.scale(k, -k); paintPerson(c, l, { turn: x < 200 ? 0.3 : -0.3, mood: "happy", pose: "stand" }); c.restore(); }
        if (s) { c.fillStyle = "#f6efdc"; c.fillRect(0, 462, 400, 66); c.fillStyle = "#3a2c22"; c.font = `46px ${font.hand}`; c.textAlign = "center"; c.fillText(s, 200, 510, 380); }
      }), g);
    },
    notebook(g, { color = "#b8433a" }) { box([0.2, 0.022, 0.27], [0, 0, 0], "white", g, 0.004); box([0.21, 0.006, 0.28], [0, 0.021, 0], color, g, 0.002); box([0.12, 0.003, 0.06], [0, 0.026, -0.05], "#f0e6c8", g, 0.001); for (let i = 0; i < 9; i++) R(w.ring(0.012, 0.002, [-0.1, 0.014, -0.11 + i * 0.027], "steel", g), 0, 0, 0); },
    sobre(g) { box([0.24, 0.012, 0.13], [0, 0, 0], "#c99a5c", g, 0.003); for (const [i, c] of ["#8fae7a", "#c98aa0", "#7fa3c9"].entries()) R(box([0.17, 0.003, 0.085], [0.07 + i * 0.012, 0.012 + i * 0.003, 0.004 * i], c, g, 0.001), 0, 0.08 * i, 0); },
    cellphone(g) { box([0.062, 0.14, 0.02], [0, 0, 0], "#3d4650", g, 0.01); box([0.045, 0.04, 0.004], [0, 0.085, 0.01], "#b9d48a", g, 0.002); for (let y = 0; y < 4; y++) for (let x = -1; x < 2; x++) box([0.012, 0.01, 0.004], [x * 0.016, 0.015 + y * 0.016, 0.01], "white", g, 0.002); },
    tsinelas(g, { color = "#4d7fb0" }) { for (const s of [-1, 1]) { const q = group([s * 0.065, 0, s * 0.02], g); R(q, 0, s * 0.12, 0); const b = cyl(0.05, 0.016, [0, 0, 0], color, q); b.scale.z = 2.3; const t = cyl(0.044, 0.004, [0, 0.016, 0], "white", q); t.scale.z = 2.35; for (const k of [-1, 1]) tube([[0, 0.022, -0.06], [k * 0.03, 0.045, -0.02], [k * 0.046, 0.018, 0.03]], 0.007, color, q); } },
    kandila(g) { cyl(0.022, 0.13, [0, 0, 0], "white", g, 0.02); cyl(0.04, 0.012, [0, 0, 0], "white", g); lamp([0, 0.165, 0], { r: 0.014, power: 0.22, parent: g }); },
    bulaklak(g) { const r = rand(9); for (let i = 0; i < 9; i++) { const a = (r() - 0.5) * 0.9, l = 0.26 + r() * 0.12; tube([[0, 0.03, 0], [Math.sin(a) * l, 0.05 + r() * 0.05, -Math.cos(a) * l]], 0.005, "leaf", g); for (let k = 0; k < 6; k++) { const q = ball(0.018, [Math.sin(a) * l + Math.cos(k) * 0.02, 0.04 + r() * 0.03, -Math.cos(a) * l + Math.sin(k) * 0.02], "white", g); q.scale.y = 0.6; } ball(0.011, [Math.sin(a) * l, 0.07, -Math.cos(a) * l], "#f0c24a", g); } box([0.07, 0.05, 0.1], [0, 0.005, 0.02], "#c9656b", g); },
    paso(g, { color = "#a5542f" }) { lathe([[0, 0], [0.08, 0], [0.115, 0.17], [0.13, 0.17], [0.13, 0.2], [0.1, 0.2], [0, 0.18]], [0, 0, 0], color, g); const r = rand(Math.round((g.position.x * 31 + g.position.z * 17) ** 2) + 3); for (let i = 0; i < 9; i++) { const a = r() * 7, l = 0.06 + r() * 0.13; const b = ball(0.085, [Math.cos(a) * l, 0.2 + r() * 0.25, Math.sin(a) * l], i % 3 ? "leaf" : "darkleaf", g); b.scale.set(1.1, 0.8, 0.8); b.rotation.z = (r() - 0.5) * 1.4; } },
    kahon(g, { w: W = 0.5, h: H = 0.4, d: D = 0.4, words: s = "", color = "#c49a62" }) { box([W, H, D], [0, 0, 0], color, g); box([0.06, H + 0.004, D + 0.004], [0, 0, 0], "#e0c48c", g); if (s) card(W * 0.9, H * 0.4, [0, H * 0.5, D / 2 + 0.006], toonPrint(512, 180, (c) => { c.fillStyle = "#3a2716"; c.font = `${Math.min(120, 900 / s.length)}px ${font.round}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, 256, 95, 500); }, true), g); },
    bag(g, { color = "#35507a" }) { box([0.55, 0.28, 0.26], [0, 0, 0], color, g, 0.06); for (const z of [-1, 1]) tube([[-0.14, 0.24, z * 0.1], [-0.12, 0.42, z * 0.05], [0.12, 0.42, z * 0.05], [0.14, 0.24, z * 0.1]], 0.013, "black", g); for (const x of [-0.15, 0.15]) box([0.035, 0.285, 0.268], [x, 0, 0], "black", g); },
    payong(g, { color = "#b8433a" }) { cyl(0.009, 0.75, [0, 0, 0], "steel", g); tube([[0, 0.02, 0], [0, -0.06, 0], [0.04, -0.09, 0], [0.07, -0.05, 0]], 0.014, "darkwood", g); poly(8, 0.56, 0.2, [0, 0.62, 0], color, g, 0.02); },
    electricfan(g) { cyl(0.18, 0.04, [0, 0, 0], "#86a6ad", g); cyl(0.016, 0.8, [0, 0.04, 0], "steel", g); for (const r of [0.2, 0.14, 0.07]) w.ring(r, 0.006, [0, 0.95, 0.05], "steel", g); const part = group([0, 0.95, 0.02], g); for (let i = 0; i < 3; i++) { const b = box([0.09, 0.17, 0.01], [0, 0.01, 0], "#86a6ad", part, 0.004); b.rotation.z = (i * P * 2) / 3; } kit.track(part); kit.effects.push((f) => void (part.rotation.z = f * 0.9)); },
    tricycle(g, { color = "#a5382c", words: s = "" }) {
      const wheel = (x: number, z: number, r = 0.25) => { const q = w.ring(r, 0.045, [x, r + 0.045, z], "rubber", g); q.rotation.y = P / 2; for (let i = 0; i < 4; i++) { const k = box([0.012, r * 2, 0.012], [x, 0.045, z], "steel", g); k.geometry.translate(0, 0, 0); k.rotation.x = 0; k.position.y = 0.045 + (i ? 0 : 0); if (i) { k.position.y = r + 0.045; k.geometry.translate(0, -r, 0); k.rotation.x = (i * P) / 4; } } };
      wheel(0.55, 0.75); wheel(0.55, -0.6); wheel(-0.75, -0.25, 0.22);
      // the motorcycle
      extrude([[-0.55, 0.5], [0.35, 0.55], [0.55, 0.85], [0.3, 0.92], [-0.1, 0.78], [-0.7, 0.78]], 0.2, [0.55, 0, 0], color, g).rotation.y = -P / 2;
      box([0.24, 0.09, 0.7], [0.55, 0.78, -0.35], "black", g, 0.03);
      for (const x of [0.49, 0.61]) tube([[x, 0.3, 0.75], [x, 0.7, 0.62], [x, 1.0, 0.5]], 0.018, "chrome", g);
      tube([[0.25, 1.06, 0.38], [0.45, 1.0, 0.5], [0.65, 1.0, 0.5], [0.85, 1.06, 0.38]], 0.018, "chrome", g);
      R(cyl(0.1, 0.08, [0.55, 0.85, 0.6], "chrome", g, 0.1), P / 2); R(cyl(0.085, 0.01, [0.55, 0.85, 0.68], "#f6e7b0", g), P / 2);
      box([0.16, 0.05, 0.5], [0.55, 0.6, 0.75], color, g, 0.02); box([0.2, 0.25, 0.3], [0.55, 0.3, 0.05], "iron", g);
      // the sidecar
      box([0.95, 0.5, 1.15], [-0.28, 0.25, -0.1], color, g, 0.04); box([0.9, 0.06, 0.4], [-0.28, 0.72, -0.4], "redleather", g); box([0.9, 0.4, 0.06], [-0.28, 0.78, -0.62], "redleather", g);
      for (const x of [-0.73, 0.17]) for (const z of [-0.64, 0.44]) cyl(0.018, 0.85, [x, 0.75, z], "chrome", g);
      box([1.95, 0.06, 1.4], [0.1, 1.6, -0.1], color, g, 0.03); box([1.99, 0.03, 1.44], [0.1, 1.575, -0.1], "#eab02c", g);
      for (const z of [-0.6]) cyl(0.018, 0.85, [0.98, 0.78, z], "chrome", g);
      for (const x of [-0.6, 0.04]) { R(cyl(0.05, 0.03, [x, 0.6, 0.48], "#f0c24a", g), P / 2); }
      if (s) sign(s, 0.8, [-0.28, 1.5, 0.63], "#f3e6c0", "#a5282a", g);
      box([0.8, 0.12, 0.01], [-0.28, 0.35, 0.48], "#eab02c", g);
    },
    puno(g) { tube([[0, 0, 0], [0.08, 1, 0], [-0.04, 2, 0.05], [0.05, 2.8, 0]], 0.15, "darkwood", g); for (const s of [-1, 1]) tube([[0, 1.9, 0], [s * 0.5, 2.5, 0], [s * 0.9, 3, 0.1]], 0.07, "darkwood", g); const r = rand(Math.round(Math.abs(g.position.x * 13 + g.position.z * 7)) + 4); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.3, q = 0.5 + r() * 0.85; const b = ball(0.6 + r() * 0.3, [Math.cos(a) * q, 2.4 + r() * 1.2, Math.sin(a) * q * 0.8], i % 3 ? "leaf" : "darkleaf", g); b.scale.y = 0.75; } },
    niyog(g, { h: H = 6 }) {
      tube([[0, 0, 0], [0.12, H * 0.35, 0], [0.4, H * 0.7, 0], [0.75, H, 0]], 0.11, "#8f7350", g);
      for (let i = 0; i < 9; i++) { // a frond: a bent blade with a ridge
        const q = group([0.75, H, 0], g); R(q, 0, (i / 9) * P * 2 + 0.3, 0);
        const pos: number[] = [], L = 1.9 + (i % 3) * 0.2;
        for (let k = 0; k < 9; k++) { const t = k / 9, u = (k + 1) / 9; const at = (v: number): V3 => [v * L, 0.35 * Math.sin(v * 2.4) - 1.1 * v * v, 0]; const wide = (v: number) => 0.3 * Math.sin(Math.min(1, v * 1.15 + 0.12) * P) + 0.02; for (const s of [-1, 1]) { const [a, b] = [at(t), at(u)]; const [c, d]: V3[] = [[b[0] + 0.1, b[1] - wide(u) * 0.5, s * wide(u)], [a[0] + 0.02, a[1] - wide(t) * 0.5, s * wide(t) * 0.6]]; pos.push(...(s > 0 ? [...a, ...d, ...b, ...b, ...d, ...c] : [...a, ...b, ...d, ...b, ...c, ...d])); } }
        const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("uv", new THREE.Float32BufferAttribute(pos.filter((_, j) => j % 3 !== 1), 2)); geo.computeVertexNormals();
        const m = mat(i % 2 ? "leaf" : "darkleaf").clone(); m.side = THREE.DoubleSide; const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; q.add(o);
      }
      for (let i = 0; i < 5; i++) ball(0.11, [0.75 + Math.cos(i * 1.3) * 0.16, H - 0.28, Math.sin(i * 1.3) * 0.16], i % 2 ? "#7a5a2c" : "#8a9a3c", g);
    },
    poste(g) { cyl(0.11, 6.5, [0, 0, 0], "#8d7b66", g, 0.08); box([1.5, 0.09, 0.09], [0, 5.7, 0], "darkwood", g); for (const x of [-0.65, -0.25, 0.25, 0.65]) cyl(0.03, 0.1, [x, 5.79, 0], "white", g); cyl(0.16, 0.45, [0.22, 4.9, 0.1], "steel", g); },
    bahay(g, { w: W = 3, h: H = 2.6, d: D = 3, color = "hollowblock" }) {
      box([W, H, D], [0, 0, 0], color, g); box([W + 0.02, H * 0.36, D + 0.02], [0, H * 0.64, 0], "planks", g);
      for (const s of [-1, 1]) R(box([W * 0.58, 0.05, D + 0.7], [s * W * 0.27, H + 0.12, 0], "yero", g), 0, 0, -s * 0.3);
      extrude([[-W / 2, 0], [W / 2, 0], [0, W * 0.16]], D, [0, H, 0], "planks", g);
      box([0.75, 1.75, 0.06], [-W * 0.22, 0, D / 2], "darkwood", g); window_([W * 0.22, 0.95, D / 2 + 0.02], 0.8, 0.7, g);
    },
    karatula(g, { words: s = "", color = "#f3e2b4", w: W = 1.4 }) { for (const x of [-1, 1]) box([0.07, 1.9, 0.07], [x * W * 0.4, 0, 0], "darkwood", g); sign(s, W, [0, 1.95, 0.08], color, "#a5282a", g); },
  };
  // A window facing +z: frame, light behind it, iron bars. pos is the middle of its sill.
  const window_ = (pos: V3, ww: number, wh: number, parent: THREE.Object3D, sky = "#f6e6b8", bars = true) => {
    const g = group(pos, parent);
    const m = new THREE.MeshBasicMaterial({ color: sky });
    panes.push({ m, day: new THREE.Color(sky) });
    const pane = box([ww, wh, 0.02], [0, 0, 0], m, g, 0.002);
    pane.castShadow = false;
    for (const y of [-0.05, wh]) box([ww + 0.14, 0.06, 0.09], [0, y, 0.02], "darkwood", g);
    for (const x of [-1, 1]) box([0.06, wh, 0.08], [x * (ww / 2 + 0.03), 0, 0.02], "darkwood", g);
    if (bars) { for (let x = 1; x < 6; x++) cyl(0.009, wh, [-ww / 2 + (x * ww) / 6, 0, 0.035], "iron", g); for (const y of [0.33, 0.67]) box([ww, 0.014, 0.014], [0, wh * y, 0.035], "iron", g); }
    else { box([0.03, wh, 0.04], [0, 0, 0.02], "white", g); box([ww, 0.03, 0.04], [0, wh * 0.5, 0.02], "white", g); }
    return m;
  };
  const prop = (name: string, pos: V3 = [0, 0, 0], opts: Opts & { parent?: THREE.Object3D } = {}): G & { part: Record<string, THREE.Object3D> } => {
    if (!things[name]) { const { parent, ...rest } = opts; return w.prop(name as never, pos, { ...rest, parent } as never) as never; }
    const g = group(pos, opts.parent);
    g.name = name;
    return Object.assign(g, { part: things[name](g, opts) ?? {} });
  };

  // ---- places ----
  const room = (g: G, W: number, D: number, H: number, back: string, side: string, floor: string) => {
    box([W + 0.4, 0.1, D + 3], [0, -0.1, 1.4], floor, g);
    box([W + 0.2, H, 0.12], [0, 0, -D / 2 - 0.06], back, g);
    for (const s of [-1, 1]) box([0.12, H, D], [s * (W / 2 + 0.06), 0, 0], side, g);
    box([W, 0.1, 0.03], [0, 0, -D / 2 + 0.015], "darkwood", g);
  };
  const beams = (g: G, W: number, D: number, H: number) => { // the underside of a tin roof, gone while the camera looks down from above it
    const roof = group([0, 0, 0], g);
    R(box([W + 0.5, 0.03, D + 0.6], [0, H + 0.1, -0.2], "yero", roof), 0.14);
    for (let x = -W / 2 + 0.3; x < W / 2; x += 0.95) R(box([0.07, 0.11, D + 0.4], [x, H, -0.2], "darkwood", roof), 0.14);
    roof.traverse((o) => void (o.castShadow = false)); // the light in the room stays the same when it goes
    const eye = new THREE.PerspectiveCamera();
    kit.late.push((f) => { if (!framed) return; world.placeCam(eye, f); roof.visible = eye.position.y < H - 0.35; });
    box([W, 0.12, 0.1], [0, H - 0.2, -D / 2 + 0.1], "darkwood", g);
  };
  const clock = (pos: V3, g: THREE.Object3D) => { const c = group(pos, g); R(cyl(0.16, 0.035, [0, 0, 0], "darkwood", c), P / 2); card(0.28, 0.28, [0, 0, 0.037], toonPrint(256, 256, (q) => { q.fillStyle = "#f6efdc"; q.beginPath(); q.arc(128, 128, 126, 0, 7); q.fill(); q.strokeStyle = q.fillStyle = "#2a201a"; for (let i = 0; i < 12; i++) { q.save(); q.translate(128, 128); q.rotate((i * P) / 6); q.fillRect(-4, -116, 8, 18); q.restore(); } q.lineCap = "round"; q.lineWidth = 9; q.beginPath(); q.moveTo(128, 128); q.lineTo(128, 62); q.stroke(); q.lineWidth = 6; q.beginPath(); q.moveTo(128, 128); q.lineTo(180, 158); q.stroke(); }, true), c); };
  const calendar = (pos: V3, g: THREE.Object3D) => card(0.34, 0.5, pos, toonPrint(340, 500, (q) => { q.fillStyle = "#f4ecd8"; q.fillRect(0, 0, 340, 500); q.fillStyle = "#c9492f"; q.fillRect(0, 0, 340, 190); q.fillStyle = "#f0c24a"; q.beginPath(); q.arc(170, 120, 52, 0, 7); q.fill(); q.fillStyle = "#4d7d5c"; q.beginPath(); q.moveTo(0, 190); q.lineTo(120, 110); q.lineTo(220, 170); q.lineTo(340, 120); q.lineTo(340, 190); q.fill(); q.fillStyle = "#2a201a"; q.font = `30px ${font.round}`; q.fillText("DISYEMBRE", 88, 226); q.font = `21px ${font.round}`; q.textAlign = "left"; for (let i = 0; i < 31; i++) { q.fillStyle = i % 7 ? "#2a201a" : "#c9492f"; q.fillText(String(i + 1), 22 + (i % 7) * 44, 262 + Math.floor(i / 7) * 46); } q.strokeStyle = "#2a201a"; q.lineWidth = 6; q.strokeRect(3, 3, 334, 494); }), g);
  const wires = (g: G, x: number, zs: number[], y = 5.85) => { for (const dx of [-0.65, -0.25, 0.25, 0.65]) for (let i = 1; i < zs.length; i++) tube([[x + dx, y, zs[i - 1]], [x + dx, y - 0.4, (zs[i - 1] + zs[i]) / 2], [x + dx, y, zs[i]]], 0.012, "black", g); };
  const hills = (g: G, z: number, color = "#a8a98c", high = 5) => { for (const [x, r, k] of [[-22, 14, 0.5], [-4, 17, 0.42], [16, 15, 0.55], [34, 16, 0.45]] as const) { const b = ball(r, [x, -r * k, z - r * 0.3], color, g); b.scale.y = (high / r) * k * 1.9; b.castShadow = false; } };
  const ground = (g: G, m: string, W = 90, D = 120, z = -35, y = 0) => { const o = box([W, 0.2, D], [0, y - 0.2, z], m, g, 0); o.castShadow = false; return o; };
  const stall = (x: number, z: number, s: string, goods: string[], g: G, yaw = 0) => {
    const q = group([x, 0, z], g); q.rotation.y = yaw;
    R(box([1.7, 0.05, 0.75], [0, 0.72, 0.05], "wood", q), 0.16); box([1.7, 0.6, 0.06], [0, 0.1, 0.36], "#d98a32", q); for (const a of [-0.8, 0.8]) { box([0.06, 2.3, 0.06], [a, 0, -0.35], "darkwood", q); box([0.06, 2.0, 0.06], [a, 0, 0.45], "darkwood", q); }
    R(box([1.95, 0.03, 1.25], [0, 2.15, 0.1], x > 0 ? "#4d7d5c" : "#3b6ba6", q), 0.2);
    const r = rand(Math.round(Math.abs(x * 100 + z * 31)) + 2);
    goods.forEach((c, i) => { const bx = -0.6 + i * 0.4; for (let k = 0; k < 11; k++) { const a = r() * 7, l = r() * 0.12; ball(0.062, [bx + Math.cos(a) * l, 0.79 + (k > 7 ? 0.07 : 0), 0.08 + Math.sin(a) * l * 1.6], c, q); } });
    sign(s, 1.2, [0, 1.95, 0.62], "#f3d16a", "#b5281f", q);
    lamp([0, 1.75, 0.2], { r: 0.045, power: 0.45, parent: q });
  };
  const bed = (g: THREE.Object3D, pos: V3, top: number, sheet: string, hospital = false) => {
    const q = group(pos, g);
    box([2.0, 0.14, 0.95], [0, top - 0.14, 0], sheet, q, 0.04); box([2.04, 0.07, 0.99], [0, top - 0.22, 0], hospital ? "steel" : "wood", q);
    for (const x of [-0.98, 0.98]) { if (hospital) { for (const z of [-0.45, 0.45]) cyl(0.022, top + 0.35, [x, 0, z], "steel", q); for (const y of [0.1, 0.22, 0.33]) box([0.02, 0.02, 0.9], [x, top + y, 0], "steel", q); } else { box([0.06, top + (x < 0 ? 0.5 : 0.2), 0.99], [x, 0, 0], "darkwood", q); } }
    R(box([0.34, 0.14, 0.7], [-0.78, top - 0.02, 0], "white", q, 0.06), 0, 0, 0.25);
    return q;
  };
  const places: Record<string, (g: G, o: Opts) => void> = {
    kusina(g, { lit = false }) {
      room(g, 4.4, 4, 2.9, "plywood", "hollowblock", "pavement"); beams(g, 4.4, 4, 2.95);
      box([4.4, 0.95, 0.03], [0, 0, -1.975], "greenwall", g);
      window_([-1.2, 1.35, -1.96], 1.0, 0.85, g);
      prop("mesa", [0, 0, 0], { parent: g });
      for (const x of [-0.95, 0.95]) prop("bangko", [x, 0, -0.05], { parent: g });
      box([1.2, 0.72, 0.55], [1.5, 0, -1.68], "hollowblock", g); box([1.26, 0.05, 0.6], [1.5, 0.72, -1.68], "concrete", g); // the counter and its stove
      lathe([[0, 0], [0.13, 0], [0.15, 0.1], [0.17, 0.16], [0.13, 0.16], [0.11, 0.08], [0, 0.08]], [1.25, 0.77, -1.66], "#a5542f", g); prop("kaldero", [1.25, 0.92, -1.66], { parent: g }); prop("kahon", [1.82, 0.77, -1.7], { w: 0.2, h: 0.24, d: 0.16, color: "#c9656b", parent: g });
      box([1.5, 0.035, 0.24], [1.2, 1.62, -1.85], "wood", g); for (const x of [0.6, 1.8]) box([0.03, 0.14, 0.2], [x, 1.48, -1.86], "darkwood", g);
      ["#d9a13b", "#7c9a5e", "#c9656b", "#86a6ad", "#e9e4d6"].forEach((c, i) => { const x = 0.62 + i * 0.28; if (i % 2) cyl(0.06, 0.16, [x, 1.655, -1.85], c, g); else R(cyl(0.12, 0.015, [x, 1.78, -1.93], c, g), P / 2 - 0.12); });
      calendar([0.18, 1.78, -1.94], g); clock([-0.22, 2.35, -1.98], g);
      for (const [x, c] of [[-2.0, "#c9656b"], [-1.84, "#86a6ad"]] as const) drape([0.26, 0.5], [x, 0.95, -1.9], c, g);
      cyl(0.17, 0.42, [-1.75, 0, -1.6], "#3b6ba6", g, 0.2); cyl(0.205, 0.02, [-1.75, 0.42, -1.6], "#2d5aa8", g); box([0.5, 0.4, 0.34], [-1.82, 0, -0.7], "#b5703a", g);
      tube([[0, 2.9, -0.2], [0, 2.25, -0.2]], 0.008, "black", g); if (lit) lamp([0, 2.2, -0.2], { r: 0.05, power: 1.1, parent: g }); else ball(0.05, [0, 2.12, -0.2], "#f2e2b0", g);
    },
    kwarto(g) {
      room(g, 4, 3.6, 2.9, "bluewall", "plywood", "planks"); beams(g, 4, 3.6, 2.95);
      bed(g, [0, 0, -1.1], 0.45, "floral"); window_([-1.25, 1.25, -1.76], 0.9, 0.9, g);
      for (const x of [-1.75, -0.78]) drape([0.28, 1.2], [x, 1.1, -1.68], "#d9a13b", g); box([1.5, 0.03, 0.03], [-1.25, 2.3, -1.68], "darkwood", g);
      prop("aparador", [1.45, 0, -1.5], { parent: g }); prop("electricfan", [1.35, 0, -0.6], { parent: g }); prop("litrato", [0.35, 1.5, -1.77], { parent: g }); clock([0.8, 2.3, -1.78], g);
    },
    eskinita(g, { words: s = "SARI-SARI STORE" }) {
      ground(g, "pavement"); hills(g, -62);
      const r = rand(21);
      for (let i = 0; i < 6; i++) for (const k of [-1, 1]) {
        const z = -1.5 - i * 5, x = k * (3.5 + r() * 0.35), H = 2.5 + r() * 0.5;
        const q = group([x, 0, z], g);
        box([2.6, H, 4.5], [0, 0, 0], ["hollowblock", "greenwall", "pinkwall", "yellowwall", "bluewall"][(i * 2 + (k > 0 ? 1 : 0)) % 5], q);
        if (i % 2 === (k > 0 ? 1 : 0)) { box([2.9, 1.9, 4.6], [-k * 0.1, H, 0], "planks", q); const v = group([-k * 1.56, H + 0.5, 0.4], q); v.rotation.y = -k * P / 2; window_([0, 0, 0], 1.1, 0.8, v); R(box([3.4, 0.05, 5], [0, H + 1.95, 0], "yero", q), 0, 0, k * 0.1); }
        else R(box([3.3, 0.05, 4.9], [-k * 0.1, H + 0.1, 0], i % 3 ? "yero" : "roof", q), 0, 0, k * 0.12);
        const d = group([-k * 1.32, 0, -1.1], q); d.rotation.y = -k * P / 2; box([0.8, 1.85, 0.05], [0, 0, 0], "darkwood", d); box([0.95, 0.07, 0.07], [0, 1.85, 0.01], "wood", d); window_([1.7, 1.05, 0.02], 0.9, 0.75, d);
        if (i || k < 0) for (let n = 0; n < 3; n++) prop("paso", [-k * 1.65, 0, -0.3 + n * 0.5], { parent: q });
      }
      // the store: a barred counter window full of things
      const st = group([2.1, 0, -1.2], g); st.rotation.y = -P / 2; box([2, 0.9, 0.4], [0, 0, 0], "greenpaint", st); box([2.1, 0.05, 0.55], [0, 0.9, 0.02], "wood", st); box([2, 1.15, 0.05], [0, 0.95, -0.18], "#4a3526", st);
      for (const y of [1.05, 1.4, 1.75]) { box([1.95, 0.02, 0.16], [0, y - 0.02, -0.08], "wood", st); for (let i = 0; i < 12; i++) box([0.1, 0.14 + 0.1 * r(), 0.08], [-0.88 + i * 0.16, y, -0.08], ["#c9492f", "#e2b54a", "#3b6ba6", "#4d7d5c", "#efe9db"][Math.floor(r() * 5)], st, 0.01); }
      for (let i = 0; i < 11; i++) cyl(0.008, 1.1, [-0.95 + i * 0.19, 0.95, 0.16], "iron", st); sign(s, 1.8, [0, 2.5, 0.24], "#f3d16a", "#b5281f", st); R(box([2.3, 0.04, 1], [0, 2.1, 0.45], "yero", st), 0.22);
      for (const z of [1, -9, -19, -29]) { prop("poste", [-2.0, 0, z], { parent: g }); } wires(g, -2.0, [6, 1, -9, -19, -29]);
      tube([[-2.1, 3.3, -5], [0, 3.1, -5], [2.1, 3.3, -5]], 0.01, "black", g); ["#c9656b", "#efe9db", "#3b6ba6", "#d9a13b", "#7c9a5e"].forEach((c, i) => drape([0.42, 0.55], [-1.5 + i * 0.7, 2.58, -5], c, g));
      for (let i = 0; i < 16; i++) ball(0.16 + r() * 0.12, [-2.05 + r() * 0.35, 2.0 + r() * 0.7, -3.6 - r() * 2], i % 3 ? "#b8437a" : "leaf", g);
    },
    eskwela(g, { words: s = "MABABANG PAARALAN" }) {
      ground(g, "pavement"); const lawn = box([40, 0.02, 14], [0, 0, -11], "grass", g, 0); lawn.castShadow = false; hills(g, -60); box([3, 0.03, 12], [0, 0, -8], "concrete", g);
      for (const k of [-1, 1]) { box([7, 1.1, 0.25], [k * 5.2, 0, -2.4], "yellowwall", g); box([7.1, 0.1, 0.33], [k * 5.2, 1.1, -2.4], "greenpaint", g); box([0.42, 2.9, 0.42], [k * 1.55, 0, -2.4], "yellowwall", g); box([0.52, 0.12, 0.52], [k * 1.55, 2.9, -2.4], "greenpaint", g); for (let i = 0; i < 3; i++) prop("paso", [k * (2.3 + i * 0.9), 0, -1.95], { parent: g }); prop("puno", [k * 5.6, 0, -6.2], { parent: g }); }
      sign(s, 3.3, [0, 3.75, -2.2], "#f5ecd0", "#24603f", g);
      box([17, 3.1, 4], [0, 0, -15], "yellowwall", g); box([17.02, 0.9, 4.02], [0, 0, -15], "greenpaint", g); R(box([18, 0.08, 3.2], [0, 3.5, -13.7], "roof", g), 0.32); for (let i = 0; i < 7; i++) { const x = -7.5 + i * 2.5; box([0.24, 3.1, 0.24], [x + 1.2, 0, -12.5], "white", g); if (i % 2) box([0.9, 2, 0.05], [x, 0, -12.97], "darkwood", g); else window_([x, 1.1, -12.97], 1.4, 1.1, g, "#8fa9a6", false); }
      cyl(0.045, 6, [2.6, 0, -8], "steel", g); box([1.3, 0.35, 0.02], [3.28, 5.55, -8], "#2d5aa8", g, 0.002); box([1.3, 0.35, 0.02], [3.28, 5.2, -8], "#c0312f", g, 0.002); extrude([[0, 0], [0.55, 0.35], [0, 0.7]], 0.03, [2.63, 5.2, -8], "white", g); ball(0.07, [2.86, 5.48, -7.99], "#f0c24a", g); cyl(0.5, 0.25, [2.6, 0, -8], "concrete", g);
    },
    palengke(g) {
      ground(g, "concrete"); box([14, 4.6, 0.1], [0, 0, -9.5], "greenwall", g);
      R(box([13, 0.04, 14], [0, 3.95, -3.5], "yero", g), 0.06); for (const x of [-3.2, 0, 3.2]) for (const z of [-7, -3.2]) box([0.14, 4, 0.14], [x, 0, z], "darkwood", g);
      const red = ["#c0312f", "#d9662f", "#8f2f4a", "#e2b54a"], green = ["#6f9a3e", "#b5c95a", "#4d7d3c", "#d98a32"], sea = ["#9fb0b5", "#c98a80", "#8a9aa0", "#b9c4c4"];
      stall(-1.9, -1.2, "GULAY", green, g, 0.75); stall(1.9, -1.2, "PRUTAS", red, g, -0.75); stall(-2.1, -4, "ISDA", sea, g, 0.6); stall(2.1, -4, "BIGAS", ["#efe9db", "#d8c49a", "#b98a5a", "#efe9db"], g, -0.6); stall(0, -7, "KARNE", ["#b5473c", "#c96a5c", "#a33a32", "#d98a7c"], g);
      for (const [x, z, c] of [[-1.2, 0.1, "#c0312f"], [1.3, 0.15, "#2d5aa8"], [1.35, -2.6, "#d98a32"]] as const) { box([0.5, 0.28, 0.36], [x, 0, z], c, g); box([0.48, 0.26, 0.34], [x + 0.03, 0.28, z - 0.02], "#d98a32", g); }
      for (const x of [-1.1, 1.1]) for (let i = 0; i < 6; i++) { const b = ball(0.045, [x + (i - 2.5) * 0.045, 2.0 - Math.abs(i - 2.5) * 0.02, -2.2], "#eac03a", g); b.scale.y = 2.2; }
    },
    ospital(g) {
      room(g, 4.6, 3.8, 3.3, "whitewall", "whitewall", "greentile"); box([4.6, 1.15, 0.03], [0, 0, -1.875], "#a9c4b4", g); box([4.6, 0.05, 0.05], [0, 1.15, -1.87], "white", g);
      bed(g, [0, 0, -0.6], 0.5, "white", true); window_([1.15, 1.45, -1.86], 1.1, 1.0, g, "#dfeceb", false);
      box([0.03, 0.03, 2.6], [-2.0, 2.45, -0.5], "steel", g); for (const z of [-1.3, -0.9]) R(drape([0.7, 1.9], [-2.0, 0.5, z], "#8fb7a6", g), 0, P / 2);
      const iv = group([-1.3, 0, -1.15], g); cyl(0.013, 1.95, [0, 0, 0], "steel", iv); box([0.3, 0.015, 0.015], [0, 1.95, 0], "steel", iv); box([0.13, 0.22, 0.04], [0.12, 1.68, 0], "#d5e6ea", iv, 0.02); for (const a of [0, 2.1, 4.2]) R(box([0.02, 0.02, 0.26], [0, 0.02, 0], "steel", iv), 0, a, 0); tube([[0.12, 1.68, 0.01], [0.16, 1.2, 0.1], [0.5, 0.75, 0.35], [0.68, 0.68, 0.5]], 0.006, "#d5e6ea", iv);
      prop("bangko", [1.15, 0, 0.2], { parent: g }); box([0.5, 0.62, 0.42], [1.5, 0, -1.4], "#b9c9c2", g); box([0.42, 0.015, 0.02], [1.5, 0.45, -1.18], "steel", g); prop("baso", [1.4, 0.62, -1.35], { parent: g });
      for (const x of [-0.9, 0.9]) box([0.9, 0.05, 0.16], [x, 3.2, -0.6], "#f7fbf6", g).castShadow = false; clock([-0.35, 2.45, -1.89], g); sign("TAHIMIK PO", 0.7, [-0.95, 2.15, -1.86], "#e9f0ea", "#2f6a52", g);
    },
    opisina(g) {
      room(g, 4.8, 4, 3.2, "#5f6a78", "#5f6a78", "#4b5363"); const city = toonPrint(1024, 512, (c) => { const r = rand(33); c.fillStyle = "#1d2440"; c.fillRect(0, 0, 1024, 512); for (let i = 0; i < 26; i++) { const [x, h, bw] = [r() * 1000, 120 + r() * 260, 50 + r() * 70]; c.fillStyle = ["#2a3150", "#343b5c", "#232a46"][i % 3]; c.fillRect(x, 512 - h, bw, h); for (let y = 512 - h + 12; y < 500; y += 20) for (let k = x + 8; k < x + bw - 10; k += 16) if (r() > 0.5) { c.fillStyle = r() > 0.3 ? "#ffd27a" : "#cfe2f2"; c.fillRect(k, y, 8, 10); } } });
      card(4.2, 1.7, [0, 1.9, -1.97], city, g); for (const x of [-2.1, -0.7, 0.7, 2.1]) box([0.06, 1.75, 0.06], [x, 1.03, -1.95], "black", g); for (const y of [1.0, 2.75]) box([4.3, 0.06, 0.08], [0, y, -1.95], "black", g);
      prop("mesa", [0, 0, 0], { mat: "none", w: 1.5, parent: g }); const pc = group([-0.4, 0.58, -0.05], g); pc.rotation.y = 0.5; box([0.2, 0.02, 0.14], [0, 0, 0], "black", pc); box([0.03, 0.12, 0.03], [0, 0.02, -0.02], "black", pc); box([0.46, 0.3, 0.03], [0, 0.11, 0], "black", pc);
      for (let i = 0; i < 5; i++) R(box([0.22, 0.012, 0.3], [0.5 + (i % 2) * 0.02, 0.58 + i * 0.012, -0.08], "white", g, 0.002), 0, i * 0.13, 0); lamp([0.5, 2.9, -0.3], { r: 0.06, power: 1.9, parent: g }); prop("aparador", [1.9, 0, -1.6], { h: 1.3, parent: g });
    },
    kalsada(g) {
      ground(g, "grass"); const rd = box([4.4, 0.02, 70], [0, 0, -30], "dirt", g, 0); rd.castShadow = false; hills(g, -58, "#8fa08c", 9);
      for (let i = 0; i < 9; i++) { const z = 0.5 - i * 4.2; prop("niyog", [(i % 2 ? 1 : -1) * (3.6 + (i % 3) * 0.6), 0, z - 3], { h: 5.2 + (i % 3) * 0.7, parent: g }); for (const k of [-1, 1]) { const p = box([8, 0.06, 3.6], [k * 8.2, 0, z - 3], i % 2 ? "#a7b35a" : "#c9bf62", g, 0); p.castShadow = false; } }
      for (const x of [-3.7, -2.3]) for (const z of [-2.6, -1.5]) box([0.1, 2.1, 0.1], [x, 0, z], "bamboo", g); for (const s of [-1, 1]) R(box([1.1, 0.09, 1.9], [-3 + s * 0.46, 2.25, -2.05], "#b59a5a", g), 0, 0, -s * 0.5); box([1.4, 0.06, 0.42], [-3, 0.42, -2.4], "bamboo", g);
      for (const z of [2, -10, -22, -34]) prop("poste", [2.9, 0, z], { parent: g }); wires(g, 2.9, [2, -10, -22, -34]);
    },
    sementeryo(g, { words: s = "" }) {
      ground(g, "grass"); hills(g, -50, "#93a383", 8); const r = rand(12);
      const tomb = (x: number, z: number, n = "") => { const q = group([x, 0, z], g); box([0.95, 0.35, 1.6], [0, 0, 0], "stone", q); box([0.85, 0.06, 1.5], [0, 0.35, 0], "white", q); box([0.7, 0.75, 0.12], [0, 0.35, -0.76], "white", q, 0.03); box([0.07, 0.42, 0.07], [0, 1.1, -0.76], "white", q); box([0.28, 0.07, 0.07], [0, 1.31, -0.76], "white", q); if (n) card(0.62, 0.5, [0, 0.73, -0.69], toonPrint(496, 400, (c) => { c.fillStyle = "#efe9db"; c.fillRect(0, 0, 496, 400); c.fillStyle = "#3a322c"; c.textAlign = "center"; c.font = `54px ${font.round}`; n.split("|").forEach((l, i) => { c.font = `${i ? 42 : 64}px ${font.round}`; c.fillText(l, 248, 120 + i * 78, 460); }); }), q); };
      tomb(0, -0.6, s || "NANAY"); for (let i = 0; i < 14; i++) { const x = (i % 5 - 2) * 2.2 + (r() - 0.5) * 0.5, z = -4 - Math.floor(i / 5) * 3; tomb(x, z); } for (const x of [-2.4, 2.4]) tomb(x, -1.1);
      prop("puno", [-3.6, 0, -4.4], { parent: g }); prop("puno", [5, 0, -8], { parent: g }); for (const x of [-0.28, 0.28]) prop("kandila", [x, 0.41, 0], { parent: g });
    },
  };
  let placed = 0;
  const place = (name: string, opts: Opts = {}) => {
    if (!places[name]) throw new Error(`no place "${name}"; there are ${Object.keys(places).join(", ")}`);
    const g = group([placed++ * APART, 0, 0]);
    g.name = name;
    places[name](g, opts);
    return g;
  };
  // A spot of a place in the world's own measure, for w.cam and w.dust.
  const spot = (g: THREE.Object3D, x: number, y: number, z: number): V3 => (g.updateWorldMatrix(true, false), g.localToWorld(new THREE.Vector3(x, y, z)).toArray() as V3);

  // ---- the time of day ----
  const times: { f: number; t: Time }[] = [];
  const time = (f: number, name: string) => {
    if (!TIMES[name]) throw new Error(`no time "${name}"; there are ${Object.keys(TIMES).join(", ")}`);
    times.push({ f: kit.num(f, "time"), t: TIMES[name] });
    times.sort((a, b) => a.f - b.f);
  };
  const timeAt = (f: number) => times.findLast((x) => f >= x.f)?.t ?? times[0]?.t ?? TIMES.umaga;

  // ---- people ----
  // Arms and faces as the how-to people have them (remotion/cast.ts, user 2026-12-12): thin black arms from the shoulders'
  // outer edge, reaching what they hold, and the how-to faces. Gestures the how-to people don't have keep the drama's arms.
  const STICK: Partial<Record<Pose, ActName>> = { stand: "stand", hold: "hold", give: "give", point: "point", work: "work" };
  const FEEL: Record<string, Feeling> = { worried: "nervous", sob: "cry", sick: "tired", shy: "smile" };
  const FACES = [...new Set([...MOODS, ...Object.keys(FEELINGS)])];
  const feelingOf = (m: string): Feeling => FEEL[m] ?? (m as Feeling);
  const armsAt = (pose: Pose, look: Look, side: boolean, f: number, seed: number, step?: number): [number, number, number][] | undefined => {
    const { w, hip } = frameOf(look);
    if (step !== undefined && pose === "stand") return [-1, 1].map((q) => [q * w * 2.1 * Math.sin(step) + w * 0.2, hip + 8, q * 4]);
    const a = STICK[pose];
    return a && armsOf(a, look, side, f, seed);
  };
  type Span<T> = { f0: number; f1: number; v: T };
  type Actor = G & { userData: { look: Look; face?: Face; moods: { f: number; v: string }[]; ways: { f: number; v: Way }[]; poses: Span<Pose>[]; bases: Span<Base>[]; talks: Span<Said[]>[]; walks: Span<(f: number) => number>[]; base: Base; card: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; state?: State; from?: V3; head: THREE.Mesh; body: THREE.Mesh; front: G; seed: number; painted?: string } };
  const cast: Actor[] = [];
  const at = <T,>(list: { f: number; v: T }[], f: number) => list.findLast((x) => f >= x.f)!;
  const during = <T,>(list: Span<T>[], f: number) => list.findLast((x) => f >= x.f0 && f < x.f1);
  // Who talks when, across the cast (filled by acting(), at ready): the eyes follow the conversation.
  let lines: { f0: number; f1: number; who: Actor }[] = [];
  const posOf = (a: Actor) => a.getWorldPosition(new THREE.Vector3());
  const lookAt = (a: Actor, f: number): [number, number] => {
    const i = lines.findLastIndex((l) => l.f0 <= f);
    if (i < 0) return [0, 0];
    // a listener looks at the one talking (or who talked last); the talker at the one they answer, else the one who answers them
    const to = lines[i].who !== a ? lines[i].who : (lines.slice(0, i).findLast((l) => l.who !== a) ?? lines.slice(i).find((l) => l.who !== a))?.who;
    if (!to) return [0, 0];
    const [p, q] = [posOf(a), posOf(to)];
    return [Math.max(-1, Math.min(1, (q.x - p.x) / 1.2)), Math.max(-1, Math.min(1, (q.y - p.y) / 1.5))];
  };
  // eased over 5 frames when the conversation turns, in quarter steps so a still face is not repainted
  const gazeAt = (a: Actor, f: number): [number, number] => {
    if (!lines.length) return [0, 0];
    const s = [0, 1, 2, 3, 4].map((d) => lookAt(a, f - d));
    return [0, 1].map((j) => Math.round((s.reduce((t, v) => t + v[j], 0) / 5) * 4) / 4) as [number, number];
  };
  // Talking hands: one gesture per sentence that fits the face, only where the person would otherwise just stand; any act the
  // file wrote wins (the gestures go in under it).
  const PLEAD = ["sad", "tired", "worried", "scared", "sick", "cry", "nervous", "shy", "sob"], BOSSY = ["smug", "proud", "angry", "furious", "evil", "greedy"];
  const acting = () => {
    lines = cast.flatMap((who) => who.userData.talks.filter((t) => t.v.length).map((t) => ({ f0: t.f0, f1: t.f1, who }))).sort((a, b) => a.f0 - b.f0);
    for (const a of cast) {
      const u = a.userData;
      const said = u.talks.flatMap((t) => { const out: Said[][] = [[]]; for (const x of t.v) { out.at(-1)!.push(x); if (/[.?!]["”]?$/.test(x.word)) out.push([]); } return out.filter((s) => s.length); });
      const added: Span<Pose>[] = [];
      for (const [n, s] of said.entries()) {
        const [f0, f1] = [Math.max(0, Math.round(s[0].start * FPS) - 3), Math.round(s.at(-1)!.end * FPS)];
        if (during(u.poses, f0)?.v !== "stand" || during(u.walks, f0)) continue;
        const mood = at(u.moods, f0).v;
        const v: Pose = PLEAD.includes(mood) ? (n % 2 ? "give" : "pray") : BOSSY.includes(mood) ? (n % 2 ? "hips" : "point") : n % 2 ? "point" : "give";
        added.push({ f0, f1: Math.max(f1, f0 + 24), v });
      }
      u.poses.splice(1, 0, ...added);
    }
  };
  const unseen = new THREE.MeshBasicMaterial({ visible: false }); // measures a person for the camera, never drawn
  const pick = <T,>(what: string, v: T | undefined, all: readonly T[]) => { if (v !== undefined && !all.includes(v)) throw new Error(`no ${what} "${v}"; there are ${all.join(", ")}`); };
  const actor = ({ at: pos, parent, face = "camera", mood = "neutral", pose = "stand", base = "stand", ...look }: Look & { at: V3; parent?: THREE.Object3D; face?: Way; mood?: Mood; pose?: Pose; base?: Base }): Actor => {
    pick("age", look.age, Object.keys(AGES) as (keyof typeof AGES)[]); pick("skin", look.skin, Object.keys(SKINS) as (keyof typeof SKINS)[]); pick("hair", look.hair, HAIRS); pick("top", look.top, TOPS); pick("hat", look.hat, HATS); pick("mood", mood, FACES); pick("pose", pose, POSES);
    const g = group(pos, parent) as Actor;
    g.name = "actor";
    const { r, h } = frameOf(look);
    const front = group([0, 0, 0], g);
    const m = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.04, side: THREE.DoubleSide });
    const c = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    const ink = new THREE.MeshBasicMaterial({ color: "#8080ff", transparent: true, opacity: 0, alphaTest: 0, depthWrite: false, blending: THREE.NoBlending, fog: false });
    ink.onBeforeCompile = (s) => void (s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nif (diffuseColor.a < 0.5 * opacity + 0.001) discard;").replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a = 0.0;"));
    c.userData = { card: true, ink, noRay: true };
    ink.opacity = 1;
    c.layers.enable(1);
    c.castShadow = true;
    front.add(c);
    const blob = new THREE.Mesh(new THREE.CircleGeometry(h * 0.0021, 28), new THREE.MeshBasicMaterial({ color: "#1c1008", transparent: true, opacity: 0.28, depthWrite: false })); // stands them on the floor
    blob.rotation.x = -P / 2; blob.scale.y = 0.45; blob.position.y = 0.006; blob.userData.noRay = true;
    g.add(blob);
    const head = new THREE.Mesh(new THREE.BoxGeometry((r * 2.1) / 100, (r * 2.1) / 100, 0.1), unseen);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, (h - r * 1.6) / 100, 0.1), unseen);
    g.add(head, body);
    Object.assign(g.userData, { look, moods: [{ f: -1, v: mood }], ways: [{ f: -1, v: face }], poses: [{ f0: -1, f1: Infinity, v: pose }], bases: [], talks: [], walks: [], base, card: c, front, head, body, seed: cast.length * 17 + 5 });
    kit.track(g);
    cast.push(g);
    kit.late.push((f) => {
      const u = g.userData;
      const b = during(u.bases, f)?.v ?? u.base;
      const lift = liftOf(b, look) / 100;
      head.position.y = (h - r) / 100 + lift;
      body.position.y = (h - r * 1.6) / 200 + (b === "stand" ? 0 : lift);
      blob.visible = b === "stand";
      const now = during(u.poses, f)!;
      const last = during(u.poses, now.f0 - 1);
      const way = at(u.ways, f), was = at(u.ways, Math.max(-1, way.f - 1));
      const turnOf = (v: Way) => (typeof v === "number" ? v : v === "away" ? 0 : TURN[v]);
      const k = clamp01((f - way.f) / 6);
      const turn = turnOf(was.v) + (turnOf(way.v) - turnOf(was.v)) * k * k * (3 - 2 * k);
      const mo = at(u.moods, f);
      const step = during(u.walks, f)?.v(f);
      const blinkAt = (f + u.seed * 13) % 96;
      const talk = during(u.talks, f);
      const mouth = talk ? mouthAt(talk, f) : 0;
      const two = Math.floor(f / 2) * 2; // drawn on twos, like a hand-drawn cartoon
      const since = f - mo.f;
      const lively = now.v === "wave" || now.v === "eat" || now.v === "work";
      const state: State = {
        turn: Math.round(turn * 12) / 12 || 0.01, away: way.v === "away", mood: ((MOODS as readonly string[]).includes(mo.v) ? mo.v : "neutral") as Mood, pose: now.v, from: last?.v, k: now.f0 < 0 ? 1 : Math.round(clamp01((f - now.f0) / 9) * 9) / 9, base: b,
        step: step === undefined ? undefined : step,
        beat: lively ? two * ({ wave: 0.32, eat: 0.14, work: 0.4 } as Record<string, number>)[now.v] : mo.v === "sob" ? two * 0.09 : Math.round(Math.sin((f + u.seed * 9) * 0.05) * 3) / 3,
        talk: mouth,
        gaze: gazeAt(g, f),
        blink: blinkAt < 4 && !lively,
        tear: 0,
      };
      // the how-to arms, eased over 6 frames out of the pose before
      const side = Math.abs(state.turn) > 0.36;
      const armsOfNow = (p: Pose, t: number) => armsAt(p, look, side, t, u.seed, during(u.walks, t)?.v(t));
      let arms = armsOfNow(now.v, f);
      const before = last && f - now.f0 < 6 ? armsOfNow(last.v, f) : undefined;
      if (arms && before) { const e = (f - now.f0 + 1) / 7; arms = arms.map((p, n) => p.map((v, j) => before[n][j] + (v - before[n][j]) * e * e * (3 - 2 * e)) as [number, number, number]); }
      if (arms) Object.assign(state, { arms: arms.map((p) => p.map(Math.round) as [number, number, number]), over: !side && now.v === "hold" });
      const feeling = feelingOf(mo.v);
      u.face = { feeling, take: mo.f < 0 ? 1 : Math.min(1, (f - mo.f) / 10), beat: CARRIES[feeling]?.shake ? two + u.seed : 0, blink: state.blink ?? false, turn: Math.abs(state.turn), mirrored: state.turn < 0 };
      u.state = state;
      const breath = 1 + 0.007 * Math.sin((f + u.seed * 9) * 0.07) + (mo.v === "sob" ? 0.012 * Math.sin(f * 0.75) : mo.v === "laugh" ? 0.014 * Math.abs(Math.sin(f * 0.5)) : 0);
      front.scale.set(1, breath, 1);
      const dir = state.turn < 0 ? -1 : 1;
      const hands = state.arms && state.pose === "hold" ? state.arms : undefined; // the hands' middle, in centimetres
      for (const x of held) if (x.p === g) { x.o.visible = f >= x.f0 && f < x.f1; if (hands) x.o.position.set(dir * ((hands[0][0] + hands[1][0]) / 200), (Math.min(hands[0][1], hands[1][1]) - 3) / 100 + lift, x.at[2]); else x.o.position.set(dir * x.at[0], x.at[1] + lift, x.at[2]); }
    });
    return g;
  };
  const held: { p: Actor; o: THREE.Object3D; f0: number; f1: number; at: V3 }[] = [];
  const isActor = (p: THREE.Object3D, what: string): Actor => { if (p?.name !== "actor") throw new Error(`w.${what} needs someone made by w.actor`); return p as Actor; };
  const mood = (p: THREE.Object3D, f: number, v: string) => { pick("mood", v, FACES); const { moods } = isActor(p, "mood").userData; kit.marks.push(kit.num(f, "mood")); moods.push({ f, v }); moods.sort((a, b) => a.f - b.f); };
  const face = (p: THREE.Object3D, f: number, v: Way) => { if (typeof v !== "number" && v !== "away" && !(v in TURN)) throw new Error(`no way "${v}"; there are left, right, camera, away, or -1 to 1`); const { ways } = isActor(p, "face").userData; kit.marks.push(kit.num(f, "face")); ways.push({ f, v }); ways.sort((a, b) => a.f - b.f); };
  const act = (p: THREE.Object3D, f0: number, f1: number, v: Pose | "sit" | "bed") => {
    const u = isActor(p, "act").userData;
    kit.marks.push(kit.num(f0, "act"));
    if (v === "sit" || v === "bed") return void u.bases.push({ f0, f1, v });
    pick("pose", v, POSES);
    u.poses.push({ f0, f1, v });
  };
  // Lip sync from the voice's own word times: the span takes every word that STARTS inside it and runs to that word's end, so a
  // long last word is not cut off and the next speaker's words are never mouthed.
  const talk = (p: THREE.Object3D, f0: number, f1: number) => {
    kit.marks.push(kit.num(f0, "talk"));
    const v = said.filter((x) => x.start * FPS >= f0 - 1 && x.start * FPS < f1);
    isActor(p, "talk").userData.talks.push({ f0, f1: Math.max(f1, ...v.map((x) => Math.ceil(x.end * FPS) + 1)), v });
  };
  const walk = (p: THREE.Object3D, f0: number, f1: number, to: V3, { run = false }: { run?: boolean } = {}) => {
    const g = isActor(p, "walk");
    const dest = new THREE.Vector3(...to);
    const from = new THREE.Vector3();
    kit.marks.push(kit.num(f0, "walk"));
    let len = 1;
    const u = g.userData;
    const start_ = u.from ?? g.position.toArray(); // where earlier walks left them, to know which way they go
    u.from = to;
    const dx = dest.x - start_[0], dz = dest.z - start_[2];
    if (Math.abs(dx) > 0.15 || dz) face(g, f0, Math.abs(dx) > Math.abs(dz) * 0.4 ? (dx > 0 ? "right" : "left") : dz < 0 ? "away" : "camera");
    kit.effects.push((f) => {
      from.copy(g.position);
      len = from.distanceTo(dest);
      if (f >= f0) g.position.lerp(dest, clamp01((f - f0) / (f1 - f0)));
    });
    u.walks.push({ f0, f1, v: (f) => (clamp01((f - f0) / (f1 - f0)) * len) / ((run ? 0.3 : 0.2) * (frameOf(u.look).h / 160)) });
    for (let f = f0 + 4; f < f1; f += run ? 8 : 13) kit.sounds.push({ id: "step", f, vol: 0.18 });
  };
  // Something in their hand from f0 to f1 (make it at [0,0,0]; its foot sits in the hand). Both hands for "hold".
  const carry = (p: THREE.Object3D, o: THREE.Object3D, f0: number, f1 = Infinity, { x = 0.17, y, z = 0.07 }: { x?: number; y?: number; z?: number } = {}) => {
    const g = isActor(p, "carry");
    const { neck, hip } = frameOf(g.userData.look);
    g.userData.poses.push({ f0, f1, v: "hold" });
    g.userData.front.add(o);
    o.position.set(0, 0, 0);
    held.push({ p: g, o, f0, f1, at: [x, y ?? (neck - (neck - hip) * 0.45 - 3) / 100, z] });
    kit.marks.push(kit.num(f0, "carry"));
    return o;
  };
  const head = (p: THREE.Object3D) => isActor(p, "head").userData.head;

  // ---- a handwritten page ----
  // 0.62 × 0.82, held up to the camera by two hands. Each line is written from its frame on; tears land on it.
  const letter = (lines: string[], { at: pos = [0, 1.2, 0.8], parent, from = [], tears = [], hands = "kayumanggi", color = "#2a3566" }: { at?: V3; parent?: THREE.Object3D; from?: number[]; tears?: number[]; hands?: keyof typeof SKINS | null; color?: string } = {}) => {
    const g = group(pos, parent);
    g.rotation.z = 0.03;
    const [CW, CH] = [930, 1230];
    const m = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const page = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.82), m);
    const back = box([0.63, 0.83, 0.006], [0, -0.415, -0.006], "#1c1310", g, 0.002);
    back.castShadow = true;
    page.position.z = 0.002;
    g.add(page);
    let c: HTMLCanvasElement | undefined, done = "";
    const r = rand(lines.join("").length + 3);
    const under = Math.min(1060, 150 + (lines.length - 0.4) * Math.min(138, 1040 / (lines.length + 0.5))); // below the writing, so it stays readable
    const drops = tears.map((f) => ({ f, x: 230 + r() * 500, y: under + r() * (1130 - under), k: 0.8 + r() * 0.6 }));
    for (const f of [...from, ...tears]) kit.marks.push(kit.num(f, "letter"));
    const paint = (f: number) => {
      if (typeof document === "undefined") return;
      const shown = lines.map((l, i) => (from[i] === undefined ? l.length : Math.round(clamp01((f - from[i]) / Math.max(12, l.length * 1.5)) * l.length)));
      const wet = drops.map((d) => Math.round(clamp01((f - d.f) / 12) * 6));
      const key = `${shown}|${wet}`;
      if (key === done) return;
      done = key;
      if (!c) { c = Object.assign(document.createElement("canvas"), { width: CW, height: CH }); m.map = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }); m.needsUpdate = true; }
      const q = c.getContext("2d")!;
      q.fillStyle = "#f3ead6"; q.fillRect(0, 0, CW, CH);
      const gap = Math.min(138, 1040 / (lines.length + 0.5));
      q.lineWidth = 3; q.strokeStyle = "#b9c3cf"; for (let y = 150; y < CH - 30; y += gap) { q.beginPath(); q.moveTo(0, y + 18); q.lineTo(CW, y + 14); q.stroke(); }
      q.strokeStyle = "#dc9a90"; q.beginPath(); q.moveTo(110, 0); q.lineTo(112, CH); q.stroke();
      wet.forEach((n, i) => { if (!n) return; const d = drops[i]; q.fillStyle = "rgba(120,130,140,.3)"; q.strokeStyle = "rgba(60,60,70,.45)"; q.lineWidth = 3; q.beginPath(); q.ellipse(d.x, d.y, 34 * d.k * (n / 6), 26 * d.k * (n / 6), 0.2, 0, 7); q.fill(); q.stroke(); });
      q.fillStyle = color;
      const size = Math.min(104, gap * 0.8, ...lines.map((l) => (CW - 190) / (l.length * 0.43)));
      q.font = `${size}px ${font.hand}`;
      lines.forEach((l, i) => { q.save(); q.translate(145 + (i % 3) * 5, 150 + i * gap); q.rotate(-0.008); q.fillText(l.slice(0, shown[i]), 0, 0); q.restore(); });
      m.map!.needsUpdate = true;
    };
    kit.painted.push(() => (done = ""));
    kit.late.push((f) => { if (g.visible) paint(f); });
    printed.push(m);
    if (hands) for (const s of [-1, 1]) { const hd = group([s * 0.325, -0.2, 0.02], g); const skin = SKINS[hands]; const o = ball(0.06, [0, -0.06, -0.02], skin, hd); o.scale.set(0.85, 1.15, 0.35); const t = ball(0.032, [-s * 0.04, 0.01, 0.012], skin, hd); t.scale.set(0.9, 1.35, 0.4); t.rotation.z = s * 0.5; }
    return g;
  };

  // ---- drawing the frame ----
  // After the camera is placed: people turn to it, are repainted if anything about them changed, and take the light's tint.
  const aim = (cam: THREE.PerspectiveCamera, f: number, pxHigh: number) => {
    const tint = new THREE.Color(timeAt(f).tint);
    for (const m of printed) m.color.copy(tint);
    const pane = timeAt(f).pane;
    for (const { m, day } of panes) pane ? m.color.set(pane) : m.color.copy(day);
    const p = new THREE.Vector3();
    // A person's painting is up to ~18 MB: let go of it when they leave, or a long video fills the memory (stopped at 4 GB, 2026-12-11).
    const unpaint = (g: THREE.Object3D) => {
      const m = g.userData.card.material;
      if (!m.map) return;
      m.map.dispose();
      m.map.image.width = m.map.image.height = 0;
      const inked = g.userData.card.userData.ink;
      m.map = inked.map = null;
      m.needsUpdate = inked.needsUpdate = true;
      g.userData.painted = "";
    };
    for (const g of cast) {
      const { card: c, front, look, state } = g.userData;
      const seen = (o: THREE.Object3D | null): boolean => !o || (o.visible && seen(o.parent));
      if (!state || !seen(g)) { unpaint(g); continue; }
      g.getWorldPosition(p);
      if (Math.abs(p.x - cam.position.x) > APART / 2) { unpaint(g); continue; }
      const q = g.parent!.getWorldQuaternion(new THREE.Quaternion());
      front.rotation.y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z) - new THREE.Euler().setFromQuaternion(q, "YXZ").y - g.rotation.y;
      const base = state.base ?? "stand";
      const [x0, x1] = CARD[base];
      const [y0, y1] = [-7, frameOf(look).h + 34];
      const need = pxHigh / (2 * Math.tan((FOV / 2) * (P / 180)) * Math.max(0.5, cam.position.distanceTo(p))) / 100; // the picture's pixels per centimetre there
      const px = [2, 4, 8, 13].find((x) => x >= need * 0.9) ?? 13;
      c.material.color.copy(tint);
      const key = JSON.stringify([state, g.userData.face]) + px;
      if (key === g.userData.painted) continue;
      g.userData.painted = key;
      const [cw, ch] = [Math.round((x1 - x0) * px), Math.round((y1 - y0) * px)];
      let cv = c.material.map?.image as HTMLCanvasElement | undefined;
      if (!cv || cv.width !== cw || cv.height !== ch) {
        unpaint(g);
        g.userData.painted = key;
        cv = Object.assign(document.createElement("canvas"), { width: cw, height: ch });
        c.material.map = Object.assign(new THREE.CanvasTexture(cv), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
        (c.userData.ink as THREE.MeshBasicMaterial).map = c.material.map;
        c.material.needsUpdate = (c.userData.ink as THREE.MeshBasicMaterial).needsUpdate = true;
        c.scale.set((x1 - x0) / 100, (y1 - y0) / 100, 1);
        c.position.set((x0 + x1) / 200, (y0 + y1) / 200 , 0);
      }
      const k = cv.getContext("2d")!;
      k.setTransform(1, 0, 0, 1, 0, 0);
      k.clearRect(0, 0, cw, ch);
      k.setTransform(px, 0, 0, -px, -x0 * px, y1 * px);
      const fc = g.userData.face;
      paintPerson(k, look, !fc || state.away ? state : { ...state, face: { paint: (q, skin) => paintFeeling(q, look, skin, { ...fc, talk: state.talk, gaze: state.gaze }), around: (q) => paintAround(q, look, fc), nod: (CARRIES[fc.feeling]?.nod ?? 0) + (state.talk ?? 0) * 0.02 + (fc.feeling === "laugh" ? 0.035 * Math.sin(fc.beat * 0.9) : 0), squash: squashOf(fc.take) } });
      c.material.map!.needsUpdate = true;
    }
  };
  // People inside the furniture (user, 2026-12-12: "why does the character go through the world objects?"): every 5 frames,
  // each standing person's feet and legs (0.3 m square, 0.12–1.1 m up) against every solid thing that isn't theirs.
  const collisions = (cam: THREE.PerspectiveCamera): string[] => {
    const out: string[] = [], seen = new Set<string>();
    const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
    const mine = new Set<THREE.Object3D>();
    for (const g of cast) g.traverse((o) => void mine.add(o));
    const solid: THREE.Mesh[] = [];
    root.traverse((o) => { if (o instanceof THREE.Mesh && !mine.has(o) && !o.userData.noRay && !o.userData.card) solid.push(o); });
    const sceneAt = (f: number) => Math.max(1, scenes.filter((_, i) => kit.start(i + 1) <= f).length);
    const nameOf = (o: THREE.Object3D | null, b: THREE.Box3): string => !o || o.name in places ? `the thing ${(b.max.x - b.min.x).toFixed(1)} m wide and ${b.max.y.toFixed(1)} m high at x ${((b.min.x + b.max.x) / 2 % APART).toFixed(1)}, z ${((b.min.z + b.max.z) / 2).toFixed(1)}` : o.name && o.name !== "actor" ? `the ${o.name}` : nameOf(o.parent, b);
    const box = new THREE.Box3(), legs = new THREE.Box3(), p = new THREE.Vector3();
    for (let f = 0; f < world.total; f += 5) {
      world.pose(f);
      world.placeCam(cam, f);
      root.updateMatrixWorld(true);
      for (const g of cast) {
        if (!shown(g) || (during(g.userData.bases, f)?.v ?? g.userData.base) !== "stand") continue;
        g.getWorldPosition(p);
        if (Math.abs(p.x - cam.position.x) > APART / 2) continue; // only the place on screen, so the scene is right
        legs.min.set(p.x - 0.15, p.y + 0.12, p.z - 0.15);
        legs.max.set(p.x + 0.15, p.y + 1.1, p.z + 0.15);
        for (const m of solid) {
          if (!shown(m)) continue;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          box.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
          if (box.max.y - box.min.y < 0.04 || box.max.x - box.min.x > 8 || box.max.z - box.min.z > 8 || !box.intersectsBox(legs)) continue; // floors, rugs, the sky
          const what = nameOf(m.parent, box), key = g.uuid + what;
          if (seen.has(key)) continue;
          seen.add(key);
          const { age = "adult", hair, top } = g.userData.look;
          out.push(`scene ${sceneAt(f)} (frame ${f}): the ${age} with ${hair ?? ""} hair and the ${top ?? ""} at x ${(p.x % APART).toFixed(1)}, z ${p.z.toFixed(1)} ${during(g.userData.walks, f) ? "walks through" : "stands inside"} ${what}; move them, or their walk, around it, 0.25 m clear of it`);
        }
      }
    }
    return out.slice(0, 12);
  };
  // The barangay look (user, 2026-12-12): no shot with a big empty floor under the people, like the reference reel.
  const framing = (cam: THREE.PerspectiveCamera): string[] => {
    if (!LOOK.clean) return [];
    const out: string[] = [], seen = new Set<unknown>(), p = new THREE.Vector3();
    const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
    for (let f = 0; f < world.total; f += 15) {
      world.pose(f);
      const { shot } = world.placeCam(cam, f);
      root.updateMatrixWorld(true);
      cam.updateMatrixWorld(true);
      let low = Infinity;
      for (const g of cast) {
        if (!shown(g)) continue;
        g.getWorldPosition(p);
        if (Math.abs(p.x - cam.position.x) > APART / 2) continue;
        p.project(cam);
        if (Math.abs(p.x) < 1 && p.z < 1) low = Math.min(low, p.y);
      }
      const floor = (low + 1) / 2; // how much of the picture is under the lowest feet
      if (low === Infinity || low < -1 || floor <= 0.25 || seen.has(shot)) continue;
      seen.add(shot);
      out.push(`scene ${Math.max(1, scenes.filter((_, i) => kit.start(i + 1) <= f).length)} (frame ${f}): empty ground fills ${Math.round(floor * 100)}% of the picture under the people's feet; aim this shot higher (at their chests or heads) or go closer, so their feet sit in the bottom quarter, or below the frame`);
    }
    return out.slice(0, 8);
  };
  const api = { ...w, prop, place, spot, time, actor, mood, face, act, talk, walk, carry, head, letter };
  for (const k of ["person", "ground", "tunnel", "pit", "holey", "hold", "debris", "sparks"]) delete (api as Record<string, unknown>)[k]; // the how-to kit's own
  return { ...world, ready: () => { acting(); world.ready(); framed = true; }, check: (cam: THREE.PerspectiveCamera) => [...world.check(cam), ...collisions(cam), ...framing(cam)], api, aim, timeAt, root, fps: FPS };
}
export type Drama = ReturnType<typeof makeDrama>;
export type { World };
