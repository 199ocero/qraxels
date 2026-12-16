import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

// The Pinoy drama look (layout "drama", remotion/drama.ts): painted surfaces in three flat tones, ink lines on every edge,
// and a time of day that sets the sky, the sun and how the people are tinted.

// The barangay episodes' clean look (user, 2026-12-12, after the "Dito sa Barangay Namin" reel): crisp navy ink, the drawn
// lines of every surface without the dusty smudges, brighter paints (CLEAN), clouds, the "baryo" times. A flat first try
// was "lifeless": the reel's life is in its lines and colours. shortcut: one flag for the whole tab, set by World.tsx before a world is
// built; fine while a tab renders one video, upgrade to a per-world option if two looks ever share a tab.
export const LOOK = { clean: false };
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
type Ctx = CanvasRenderingContext2D;
const N = 512;

// ---- painted surfaces: each tile is drawn on white in soft darks and lights, then tinted ----
type Kind = { size: number; grain?: boolean; own?: boolean; draw: (g: Ctx, r: () => number) => void };
const blot = (g: Ctx, r: () => number, n: number, dark = 0.07, light = 0.1) => {
  if (LOOK.clean) { for (let i = 0; i < n * 4; i++) r(); return; } // same lines after it either way
  [dark, light] = [dark * 0.5, light * 0.6];
  for (let i = 0; i < n; i++) {
    const [x, y, a, b] = [r() * N, r() * N, 40 + r() * 110, 24 + r() * 70];
    g.fillStyle = r() > 0.5 ? `rgba(40,24,10,${dark * (0.5 + r())})` : `rgba(255,250,235,${light * (0.5 + r())})`;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.beginPath(); g.ellipse(x + ox, y + oy, a, b, r() * 0.01 + i, 0, 7); g.fill(); }
  }
};
const strokes = (g: Ctx, r: () => number, n: number, len: number, w: number, style: string, angle = 0) => {
  g.strokeStyle = style;
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const [x, y, l, a] = [r() * N, r() * N, len * (0.4 + r()), angle + (r() - 0.5) * 0.3];
    g.lineWidth = w * (0.5 + r());
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
};
const line = (g: Ctx, x0: number, y0: number, x1: number, y1: number, w = 3, a = 0.45) => { g.strokeStyle = `rgba(35,20,10,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
const KINDS: Record<string, Kind> = {
  plain: { size: 1.6, draw: (g, r) => blot(g, r, 9, 0.05, 0.07) },
  scratched: { size: 1.1, draw: (g, r) => { blot(g, r, 8); strokes(g, r, 16, 34, 3, "rgba(255,245,220,.45)", 0.5); strokes(g, r, 10, 18, 5, "rgba(60,25,10,.35)", 1.2); } },
  wall: { size: 3.2, draw: (g, r) => { blot(g, r, 16, 0.08, 0.1); for (let i = 0; i < 9; i++) { const x = r() * N; const h = 60 + r() * 160; const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "rgba(60,40,20,.11)"); q.addColorStop(1, "rgba(60,40,20,0)"); g.fillStyle = q; g.fillRect(x, 0, 8 + r() * 26, h); } strokes(g, r, 5, 50, 2.5, "rgba(40,25,12,.35)", 1.3); } },
  planks: { size: 0.9, grain: true, draw: (g, r) => { for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(40,20,5,${0.03 + r() * 0.16})`; g.fillRect(0, i * 128, N, 128); line(g, 0, i * 128, N, i * 128, 5, 0.6); const x = r() * N; line(g, x, i * 128, x, i * 128 + 128, 3.5, 0.45); } strokes(g, r, 46, 120, 2, "rgba(50,25,8,.24)"); } },
  blocks: { size: 1.2, draw: (g, r) => { blot(g, r, 12, 0.09, 0.1); for (let i = 0; i < 4; i++) { line(g, 0, i * 128, N, i * 128, 4, 0.34); for (let k = 0; k < 2; k++) { const x = (k * 256 + (i % 2) * 128) % N; line(g, x, i * 128, x, i * 128 + 128, 4, 0.34); } } } },
  brick: { size: 0.9, draw: (g, r) => { for (let i = 0; i < 8; i++) for (let k = -1; k < 4; k++) { g.fillStyle = `rgba(50,15,5,${r() * 0.25})`; g.fillRect(k * 128 + (i % 2) * 64 + 3, i * 64 + 3, 122, 58); } for (let i = 0; i < 8; i++) { line(g, 0, i * 64, N, i * 64, 5, 0.4); for (let k = 0; k < 4; k++) { const x = k * 128 + (i % 2) * 64; line(g, x, i * 64, x, i * 64 + 64, 5, 0.4); } } } },
  roof: { size: 1.2, draw: (g, r) => { for (let x = 0; x < N; x += 32) { g.fillStyle = "rgba(30,15,8,.2)"; g.fillRect(x, 0, 12, N); g.fillStyle = "rgba(255,240,215,.14)"; g.fillRect(x + 18, 0, 7, N); } blot(g, r, 12, 0.14, 0.05); line(g, 0, 2, N, 2, 4, 0.35); } },
  ground: { size: 5, draw: (g, r) => { blot(g, r, 20, 0.08, 0.08); strokes(g, r, 34, 9, 5, "rgba(40,28,15,.2)"); strokes(g, r, 26, 8, 4, "rgba(255,245,220,.22)"); for (let i = 0; i < 3; i++) { let [x, y] = [r() * N, r() * N]; for (let k = 0; k < 6; k++) { const [a, b] = [x + (r() - 0.5) * 70, y + r() * 46]; line(g, x, y, a, b, 2.2, 0.3); [x, y] = [a, b]; } } } },
  grass: { size: 2.4, draw: (g, r) => { blot(g, r, 18, 0.1, 0.12); strokes(g, r, 150, 20, 3.5, "rgba(30,50,10,.3)", -1.5); strokes(g, r, 110, 16, 3, "rgba(250,250,190,.3)", -1.4); } },
  tiles: { size: 1.2, draw: (g, r) => { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(60,40,20,${0.02 + r() * 0.08})`; g.fillRect(i * 128, k * 128, 128, 128); } for (let i = 0; i < 4; i++) { line(g, i * 128, 0, i * 128, N, 3, 0.3); line(g, 0, i * 128, N, i * 128, 3, 0.3); } blot(g, r, 5, 0.05, 0.06); } },
  gingham: { size: 0.32, own: true, draw: (g) => { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { g.fillStyle = (i + k) % 2 ? "#d93a1f" : "#fbd9a0"; g.fillRect(i * 128, k * 128, 128, 128); } } },
  floral: { size: 0.5, draw: (g, r) => { for (let i = 0; i < 22; i++) { const [x, y] = [r() * N, r() * N]; g.fillStyle = r() > 0.5 ? "rgba(255,250,235,.85)" : "rgba(120,20,50,.55)"; for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.257) * 11, y + Math.sin(p * 1.257) * 11, 8, 0, 7); g.fill(); } } } },
  cloth: { size: 0.8, draw: (g, r) => { blot(g, r, 8, 0.05, 0.08); strokes(g, r, 10, 80, 5, "rgba(40,25,15,.13)", 1.4); } },
  leaf: { size: 0.6, draw: (g, r) => { blot(g, r, 14, 0.16, 0.16); strokes(g, r, 30, 30, 5, "rgba(20,45,10,.28)", 0.8); } },
};
// The clean look's paints: brighter, so each thing keeps its colour under the night light.
const CLEAN: Record<string, string> = {
  greenwall: "#7fd39c", pinkwall: "#f79a8e", yellowwall: "#ffd65e", bluewall: "#6fbdf0", hollowblock: "#dcd5c8", plaster: "#f6e6c0", whitewall: "#f6f2e8", concrete: "#d2cdc2",
  pavement: "#c2bcb2", road: "#a8a39b", asphalt: "#a8a39b", yero: "#3fb0c2", roof: "#e65a3a", greenroof: "#4fa86e", planks: "#efcf98", wood: "#e8bf85", darkwood: "#b07a4c",
  timber: "#d8a46a", plywood: "#f2d6a2", greenpaint: "#3fbf88", dirt: "#d8b07c", grass: "#8fd060", brick: "#e0704a", stone: "#d6d0c6", rock: "#a8a298", leaf: "#4fb058",
};
// Every material name the kits use, as [kind, colour]; "#rrggbb" is plain paint.
export const TOON: Record<string, [keyof typeof KINDS, string]> = {
  wood: ["planks", "#b57a45"], darkwood: ["planks", "#6b4228"], planks: ["planks", "#b57a45"], timber: ["planks", "#8a6038"], plywood: ["planks", "#dcae72"], oak: ["planks", "#b98449"], bamboo: ["planks", "#d6b468"],
  concrete: ["wall", "#b3ab9c"], plaster: ["wall", "#e3d3a8"], greenwall: ["wall", "#8f9f72"], bluewall: ["wall", "#86a6ad"], pinkwall: ["wall", "#d9a58e"], yellowwall: ["wall", "#f0c766"], whitewall: ["wall", "#e9e4d6"],
  hollowblock: ["blocks", "#aaa290"], brick: ["brick", "#b3623f"], yero: ["roof", "#9d8f80"], roof: ["roof", "#a14a33"], greenroof: ["roof", "#3f6b4c"],
  asphalt: ["ground", "#7c756a"], road: ["ground", "#6d675e"], dirt: ["ground", "#ab8657"], pavement: ["ground", "#b9a98a"], grass: ["grass", "#8ea653"], rock: ["wall", "#7d766b"], stone: ["wall", "#b6ae9f"], marble: ["wall", "#e4dfd3"],
  tile: ["tiles", "#e4dcc8"], tiles: ["tiles", "#e4dcc8"], greentile: ["tiles", "#9cb598"], redtile: ["tiles", "#b4573f"],
  gingham: ["gingham", "#ffffff"], floral: ["floral", "#e08a94"], fabric: ["cloth", "#e6dfcf"], carpet: ["cloth", "#a3333a"], felt: ["cloth", "#2d7a52"], redfelt: ["cloth", "#b02a34"], bluefelt: ["cloth", "#2d5aa8"], velvet: ["cloth", "#8d2230"], leaf: ["leaf", "#5f8a3c"], darkleaf: ["leaf", "#3f6a34"],
  steel: ["scratched", "#bcbdba"], iron: ["scratched", "#5f6164"], chrome: ["plain", "#d6d9da"], brass: ["plain", "#cf9f48"], gold: ["plain", "#f2bb45"], copper: ["plain", "#c9784a"], rust: ["scratched", "#a0603c"],
  white: ["plain", "#efe9db"], black: ["plain", "#2a2523"], rubber: ["plain", "#312c2a"], leather: ["plain", "#7a4628"], redleather: ["plain", "#97302a"], enamel: ["scratched", "#46695a"], yellowpaint: ["scratched", "#eab02c"], redpaint: ["scratched", "#bf3d28"], bluepaint: ["scratched", "#3b6ba6"], greenpaint: ["scratched", "#4d7d5c"],
};
const tiles = new Map<string, THREE.Texture>();
function tile(kind: string) {
  const key = kind + LOOK.clean;
  let t = tiles.get(key);
  if (!t) {
    const c = Object.assign(document.createElement("canvas"), { width: N, height: N });
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, N, N);
    KINDS[kind].draw(g, rand(kind.length * 971 + kind.charCodeAt(0) * 31));
    t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / KINDS[kind].size); // the shapes' uvs are in metres
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    tiles.set(key, t);
  }
  return t;
}
// Three tones: in shade, half lit, lit.
let ramp: THREE.DataTexture | undefined;
export const tones = () => {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([70, 70, 70, 80, 80, 175, 255, 255]), 8, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
};
export function toonSurface(name: string, shade = 1): THREE.MeshToonMaterial | null {
  const [kind, tint] = TOON[name] ?? (/^#[0-9a-f]{6}$/i.test(name) ? ["plain", name] : []);
  if (!kind) return null;
  const m = new THREE.MeshToonMaterial({ map: typeof document === "undefined" ? null : tile(kind), gradientMap: tones(), color: new THREE.Color((LOOK.clean && CLEAN[name]) || tint).multiplyScalar(shade) });
  m.userData.grain = !!KINDS[kind].grain;
  return m;
}

// ---- the time of day ----
// pane: what the windows show then (left out: daylight).
// sky: top, middle, bottom of the picture · sun and fill: colour and strength · tint: what the people are multiplied by.
export type Time = { sky: [string, string, string]; sun: [string, number]; fill: [string, string, number]; tint: string; dir: [number, number, number]; fog: [number, number]; sat?: number; vig?: number; rain?: boolean; film?: boolean; pane?: string; about: string };
export const TIMES: Record<string, Time> = {
  umaga: { about: "warm clear morning, outdoors", sky: ["#a9bcc0", "#e6dfca", "#efe2c2"], sun: ["#ffe9c2", 2.5], fill: ["#f3ead6", "#a08a68", 1.5], tint: "#fffaf2", dir: [-0.7, 0.9, 0.7], fog: [24, 90] },
  hapon: { about: "golden late afternoon, outdoors, long shadows", sky: ["#e0a868", "#f6cf8c", "#fbdfa6"], sun: ["#ffc37a", 2.8], fill: ["#f2cf9c", "#8a6248", 1.25], tint: "#ffe9cc", dir: [-1, 0.55, 0.6], fog: [22, 80] },
  dapithapon: { about: "purple dusk after sunset, outdoors", sky: ["#5c5878", "#a98a94", "#d8a48c"], sun: ["#d7a6a0", 1.3], fill: ["#a59cc0", "#5c4c54", 1.35], tint: "#d9c6cf", dir: [-0.9, 0.6, 0.5], fog: [18, 70], vig: 0.6 },
  gabi: { about: "dark blue night, outdoors; add lamps", sky: ["#141a30", "#232c48", "#3a3f58"], sun: ["#8fa4dc", 0.7], fill: ["#6c7cae", "#3a3444", 0.95], tint: "#b9bfd8", dir: [0.5, 0.9, 0.6], fog: [16, 60], vig: 0.75, pane: "#27304d" },
  ulan: { about: "grey rain, outdoors (rain falls in the picture)", sky: ["#6d7b82", "#8b979a", "#9aa19c"], sun: ["#c4d2d6", 0.9], fill: ["#b4c2c6", "#5e625e", 1.45], tint: "#cfd9da", dir: [-0.4, 1, 0.5], fog: [12, 48], sat: 0.72, vig: 0.6, rain: true },
  loob: { about: "warm daylight inside a home", sky: ["#f3d48e", "#f3d48e", "#e8bf74"], sun: ["#ffe0a2", 2.1], fill: ["#fbe3b2", "#b98c5c", 1.5], tint: "#fff4e0", dir: [0.75, 0.9, 0.9], fog: [30, 90] },
  loob_gabi: { about: "evening inside a home, dim and warm; add a lamp", sky: ["#3a2c28", "#4a3830", "#3a2a24"], sun: ["#ffb872", 1.05], fill: ["#a9826a", "#5b443a", 1.0], tint: "#e6c4a4", dir: [0.4, 1, 0.8], fog: [20, 60], vig: 0.7, pane: "#27304d" },
  puti: { about: "cold white light inside a hospital or office", sky: ["#c9d6d6", "#d9e2de", "#c8d2ce"], sun: ["#eef6f4", 1.7], fill: ["#dbe8e6", "#97a29e", 1.5], tint: "#f2f6f4", dir: [0.3, 1, 0.9], fog: [30, 90], sat: 0.85 },
  lungkot: { about: "the sad part, in or out: dark brown, little colour, the people still clear", sky: ["#2c2824", "#443b32", "#38302a"], sun: ["#e6c09a", 1.35], fill: ["#a8937a", "#5c4c40", 1.3], tint: "#e6caae", dir: [-0.3, 0.8, 1], fog: [14, 50], sat: 0.82, vig: 0.7, pane: "#8d8873" },
  baryo_gabi: { about: "the barangay street at night: a deep blue sky, but the street lit warm-white by its lamps and windows so every colour shows; add street lamps", sky: ["#2c3290", "#4a55b0", "#8c8fcf"], sun: ["#fff3e0", 2.4], fill: ["#f1ecff", "#a39486", 1.9], tint: "#ffffff", dir: [0.6, 0.9, 0.7], fog: [34, 120], sat: 1.32, vig: 0, pane: "#ffcf7a" },
  baryo_brownout: { about: "the barangay at night in a brownout: the same street dimmer and cooler, every window dark, colours still clear", sky: ["#1f2470", "#343d8f", "#646aae"], sun: ["#efe8f2", 1.9], fill: ["#ddd6ea", "#7d7268", 1.65], tint: "#f4f1f8", dir: [0.6, 0.9, 0.7], fog: [28, 105], sat: 1.28, vig: 0, pane: "#262a5c" },
  baryo_araw: { about: "the barangay street on a clear sunny day: clean bright colours", sky: ["#76c0f0", "#b4def6", "#e6f3fa"], sun: ["#fff4dc", 2.6], fill: ["#e6f0ff", "#9a8f80", 1.5], tint: "#ffffff", dir: [-0.7, 0.9, 0.7], fog: [30, 110], sat: 1.12, vig: 0 },
  baryo_hapon: { about: "the barangay street at sunset: clean orange and pink sky", sky: ["#f08a5c", "#f7b77e", "#fbd9a8"], sun: ["#ffc994", 2.5], fill: ["#f6d2b6", "#7d6276", 1.35], tint: "#fff0e2", dir: [-1, 0.55, 0.6], fog: [24, 95], sat: 1.1, vig: 0 },
  alaala: { about: "a memory: warm faded film with dark corners", sky: ["#d8bd80", "#ecd59c", "#e8c987"], sun: ["#ffe0a2", 2.3], fill: ["#f4dcaa", "#a88058", 1.6], tint: "#ffefcf", dir: [-0.3, 0.75, 1], fog: [20, 80], sat: 0.88, vig: 0.65, film: true },
};

// ---- ink lines ----
// Every edge of the 3D place gets a thin dark line, found from its normals and depth. The people are drawings with their
// own outline: they only cover the lines behind them (userData.card, with a cut-out material in userData.ink).
class Ink extends Pass {
  private normals = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  private target: THREE.WebGLRenderTarget;
  private quad: FullScreenQuad;
  private mat: THREE.ShaderMaterial;
  constructor(private root: THREE.Scene, private cam: THREE.PerspectiveCamera, w: number, h: number) {
    super();
    this.target = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tN: { value: this.target.texture }, tD: { value: this.target.depthTexture }, px: { value: new THREE.Vector2(1 / w, 1 / h) }, thick: { value: (w / 1080) * (LOOK.clean ? 1.35 : 1.5) }, strength: { value: LOOK.clean ? 0.95 : 0.88 }, navy: { value: LOOK.clean ? 1 : 0 }, near: { value: cam.near }, far: { value: cam.far }, gone: { value: 60 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform sampler2D tDiffuse, tN, tD; uniform vec2 px; uniform float thick, strength, navy, near, far, gone; varying vec2 vUv;
        float z(vec2 o){ float d = texture2D(tD, vUv + o * px * thick).r; return 1.0 / (near * far / (far - d * (far - near))); } // 1/distance: straight on any flat surface
        vec3 n(vec2 o){ return texture2D(tN, vUv + o * px * thick).xyz * 2.0 - 1.0; }
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          float m = z(vec2(0.0));
          float bend = max(abs(z(vec2(1.0, 0.0)) + z(vec2(-1.0, 0.0)) - 2.0 * m), abs(z(vec2(0.0, 1.0)) + z(vec2(0.0, -1.0)) - 2.0 * m)) / m;
          vec3 a = n(vec2(1.0, 0.0)) - n(vec2(-1.0, 0.0)), b = n(vec2(0.0, 1.0)) - n(vec2(0.0, -1.0));
          float e = max(smoothstep(0.012, 0.05, bend), smoothstep(0.35, 0.8, sqrt(dot(a, a) + dot(b, b))));
          e *= (1.0 - smoothstep(gone * 0.35, gone, 1.0 / m)) * texture2D(tN, vUv).a; // far things keep softer lines, people cover them
          gl_FragColor = vec4(mix(c.rgb, mix(c.rgb * 0.12 + vec3(0.006, 0.003, 0.002), vec3(0.09, 0.08, 0.22), navy), e * strength), 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  far(d: number) { this.mat.uniforms.gone.value = d; }
  render(gl: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const { root, cam } = this;
    const hidden: THREE.Object3D[] = [];
    const cards: THREE.Mesh[] = [];
    root.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (o.userData.card) cards.push(mesh);
      else if ((o as THREE.Sprite).isSprite || o.userData.noRay || (mesh.isMesh && !Array.isArray(mesh.material) && mesh.material.transparent)) hidden.push(o);
    });
    for (const o of [...hidden, ...cards]) o.visible = false;
    const [sky, auto, clear, shadows] = [root.background, root.overrideMaterial, gl.autoClear, gl.shadowMap.autoUpdate];
    gl.shadowMap.autoUpdate = false;
    root.background = null;
    root.overrideMaterial = this.normals;
    gl.setRenderTarget(this.target);
    gl.setClearColor("#8080ff", 1);
    gl.autoClear = false;
    gl.clear();
    gl.render(root, cam);
    root.overrideMaterial = null;
    cam.layers.set(1);
    const own = cards.map((c) => c.material);
    for (const c of cards) (c.visible = true, c.material = c.userData.ink);
    if (cards.length) gl.render(root, cam);
    cards.forEach((c, i) => (c.material = own[i]));
    cam.layers.set(0);
    for (const o of hidden) o.visible = true;
    Object.assign(root, { background: sky, overrideMaterial: auto });
    gl.autoClear = clear;
    gl.shadowMap.autoUpdate = shadows;
    this.mat.uniforms.tDiffuse.value = read.texture;
    gl.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(gl);
  }
}

const FINISH = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1 }, vig: { value: 0.4 }, film: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, vig, film; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, sat * 0.84);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
      c = mix(c, c * vec3(1.04, 0.97, 0.8) + vec3(0.03, 0.02, 0.0), film * 0.6);
      float d = distance(vUv, vec2(0.5, 0.46));
      c *= 1.0 - vig * 0.75 * smoothstep(0.3, 0.8, d);
      vec2 q = abs(vUv - 0.5) * 2.0;
      c *= 1.0 - film * smoothstep(0.955, 0.985, max(q.x * 0.985, q.y)); // an old film's frame
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

function skyOf(t: Time) {
  const c = Object.assign(document.createElement("canvas"), { width: LOOK.clean ? 512 : 8, height: 512 });
  const g = c.getContext("2d")!;
  const q = g.createLinearGradient(0, 0, 0, 512);
  t.sky.forEach((x, i) => q.addColorStop(i / 2, x));
  g.fillStyle = q;
  g.fillRect(0, 0, c.width, 512);
  if (LOOK.clean) { // soft clouds, like the reference's sky
    const r = rand(7);
    g.fillStyle = "rgba(235,235,255,0.22)";
    for (let i = 0; i < 7; i++) { const [x, y] = [r() * 512, 60 + r() * 230]; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + k * 26 - 40, y + (k % 2) * 6, 34 + r() * 20, 11 + r() * 5, 0, 0, 7); g.fill(); } }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// The renderer for a drama world: frame() draws one frame of it, after the world has been posed and lit.
export function toonStage(root: THREE.Scene, cam: THREE.PerspectiveCamera, [w, h]: [number, number], fast: boolean) {
  const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  gl.setPixelRatio(1);
  gl.setSize(w, h, false);
  gl.toneMapping = THREE.NoToneMapping; // the paints come out the colour they were mixed
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  const sun = new THREE.DirectionalLight("#ffffff", 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2;
  const fill = new THREE.HemisphereLight("#ffffff", "#888888", 1);
  root.add(sun, sun.target, fill);
  const fog = (root.fog = new THREE.Fog("#ffffff", 20, 80));
  const composer = new EffectComposer(gl, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: fast ? 0 : 4 }));
  composer.setSize(w, h);
  composer.addPass(new RenderPass(root, cam));
  const ink = new Ink(root, cam, w, h);
  composer.addPass(ink);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(FINISH);
  composer.addPass(finish);
  const skies = new Map<Time, THREE.Texture>();
  return {
    composer,
    frame(t: Time, at: THREE.Vector3, dist: number) {
      if (!skies.has(t)) skies.set(t, skyOf(t));
      root.background = skies.get(t)!;
      sun.color.set(t.sun[0]);
      sun.intensity = t.sun[1];
      fill.color.set(t.fill[0]);
      fill.groundColor.set(t.fill[1]);
      fill.intensity = t.fill[2];
      fog.color.set(t.sky[2]);
      [fog.near, fog.far] = [t.fog[0] + dist, t.fog[1] + dist];
      ink.far(fog.far);
      finish.uniforms.sat.value = t.sat ?? 1;
      finish.uniforms.vig.value = t.vig ?? 0.4;
      finish.uniforms.film.value = t.film ? 1 : 0;
      const reach = Math.min(22, Math.max(5, dist * 0.9));
      const step = (reach * 2) / 4096; // whole shadow-map steps, so shadows don't crawl as the camera moves
      const c = at.clone().set(Math.round(at.x / step) * step, Math.round(at.y / step) * step, Math.round(at.z / step) * step);
      sun.target.position.copy(c);
      sun.position.copy(c).add(new THREE.Vector3(...t.dir).normalize().multiplyScalar(45));
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 110 });
      sun.shadow.camera.updateProjectionMatrix();
      composer.render();
    },
  };
}

// Rain in front of the lens, drawn on the finished frame: the same streaks for the same frame every time.
export function rainOn(g: Ctx, f: number, w: number, h: number) {
  const r = rand(4711);
  g.lineCap = "round";
  for (let i = 0; i < 170; i++) {
    const [x, off, speed, len, near] = [r() * w * 1.1, r(), 0.028 + r() * 0.022, 0.03 + r() * 0.05, r()];
    const y = ((off + f * speed) % 1.15) * h - h * 0.08;
    g.strokeStyle = `rgba(226,236,238,${0.16 + near * 0.34})`;
    g.lineWidth = (1 + near * 2.4) * (w / 1080);
    g.beginPath();
    g.moveTo(x - y * 0.04, y);
    g.lineTo(x - (y + len * h) * 0.04, y + len * h);
    g.stroke();
  }
}
