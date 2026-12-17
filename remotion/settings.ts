import * as THREE from "three";
import { rainOn } from "./toon.ts";

// Where a "how to build" video happens (user, 2026-12-15: "background is just plain dark… I want something that is different
// for each video, in some buildings, in desert or snow"): its sky, the painted land far behind the sets, the ground, the light
// and the weather. Picked per video by server/howto-looks.ts and set with w.setting(name); played by remotion/World.tsx.

type Painter = (g: CanvasRenderingContext2D, c: string, r: () => number) => void;
type Layer = { paint: keyof typeof PAINT; z: number; h: number; color: string; tile: number };
export type Setting = {
  say: string; // for the writers
  sky: [string, string, string]; // top, middle, horizon
  extra?: ("stars" | "moon" | "sun" | "aurora" | "clouds")[];
  haze: string; // the fog: what the far ground fades into
  ground: string; // the surface the whole world stands on
  layers: Layer[]; // far to near
  weather?: "rain"; // no floating snow, dust, fireflies or embers: circles over the picture (user, 2026-12-16)
  sun: [string, number]; hemi: [string, string, number]; rim: [string, number];
};

const ALL = {
  desert: {
    say: "a desert at sunset: sand dunes, red rock mesas and cacti under an orange and purple sky",
    sky: ["#2a1b47", "#b44a6a", "#f6a45a"], extra: ["sun"], haze: "#b8705e", ground: "sand",
    layers: [{ paint: "mesas", z: -70, h: 42, color: "#83414c", tile: 90 }, { paint: "mesas", z: -46, h: 24, color: "#a2513f", tile: 70 }, { paint: "dunes", z: -26, h: 7, color: "#c98a5a", tile: 40 }],
    sun: ["#ffb57a", 2.4], hemi: ["#ffb99a", "#5a3a2a", 0.5], rim: ["#ff8fa8", 0.9],
  },
  snow: {
    say: "a snowy mountain town at blue dusk: deep snow, snowbanks, pine trees, white peaks behind",
    sky: ["#0d1838", "#3d5d9a", "#b4c2e2"], extra: ["stars"], haze: "#7d8db5", ground: "snow",
    layers: [{ paint: "peaks", z: -72, h: 58, color: "#4d5c88", tile: 110 }, { paint: "peaks", z: -48, h: 30, color: "#5f6f9a", tile: 70 }, { paint: "pines", z: -26, h: 15, color: "#22324c", tile: 30 }],
    sun: ["#d6e2ff", 1.7], hemi: ["#c2d0f4", "#7a8296", 0.75], rim: ["#9fc0ff", 1.0],
  },
  city: {
    say: "a big city at night in the rain: skyscrapers full of lit windows all around, wet streets",
    sky: ["#070a18", "#3a2f63", "#8a5a8e"], extra: ["clouds"], haze: "#3a3258", ground: "asphalt", weather: "rain",
    layers: [{ paint: "skyline", z: -75, h: 75, color: "#2a2a4c", tile: 80 }, { paint: "skyline", z: -50, h: 48, color: "#1c1f38", tile: 60 }, { paint: "skyline", z: -28, h: 26, color: "#11131f", tile: 45 }],
    sun: ["#c8d4ff", 1.3], hemi: ["#8f9cd8", "#2a2630", 0.4], rim: ["#ff7fd0", 1.0],
  },
  jungle: {
    say: "a tropical jungle at dusk: giant leaves, palms and vines, misty green hills",
    sky: ["#14233a", "#3f6a6a", "#e8b672"], extra: ["clouds"], haze: "#557560", ground: "grass",
    layers: [{ paint: "peaks", z: -70, h: 40, color: "#2f4c4a", tile: 90 }, { paint: "canopy", z: -44, h: 22, color: "#233d30", tile: 50 }, { paint: "palms", z: -24, h: 16, color: "#16291f", tile: 30 }],
    sun: ["#ffd29a", 1.9], hemi: ["#b8e0c0", "#3a4a2a", 0.55], rim: ["#ffb070", 0.8],
  },
  harbor: {
    say: "a harbor at night under a big moon: docks, stacked shipping containers, cranes with red lights, ships on dark water",
    sky: ["#060b1c", "#14284a", "#38597c"], extra: ["moon", "stars"], haze: "#22385a", ground: "concrete",
    layers: [{ paint: "peaks", z: -78, h: 18, color: "#13203a", tile: 120 }, { paint: "cranes", z: -48, h: 40, color: "#0f1a32", tile: 70 }, { paint: "docks", z: -27, h: 12, color: "#1a2640", tile: 45 }],
    sun: ["#bcd2ff", 1.5], hemi: ["#7f9ad0", "#2a2e38", 0.45], rim: ["#7fb0ff", 1.1],
  },
  beach: {
    say: "a tropical beach at sunset: white sand, palm trees, the ocean shining under a huge setting sun",
    sky: ["#3a2a6a", "#e0607a", "#ffc46e"], extra: ["sun", "clouds"], haze: "#d78a7a", ground: "sand",
    layers: [{ paint: "ocean", z: -80, h: 14, color: "#6a4f8c", tile: 120 }, { paint: "peaks", z: -66, h: 12, color: "#5a3a6a", tile: 110 }, { paint: "palms", z: -27, h: 18, color: "#2a1a30", tile: 34 }],
    sun: ["#ffc08a", 2.3], hemi: ["#ffc8b0", "#6a4a3a", 0.55], rim: ["#ff9fc0", 0.9],
  },
  forest: {
    say: "a pine forest in the mountains at golden hour: tall pines, blue ridges fading behind, a warm low sun",
    sky: ["#35588a", "#a3bfd8", "#f2d6a0"], extra: ["sun", "clouds"], haze: "#a8b4b0", ground: "grass",
    layers: [{ paint: "peaks", z: -74, h: 46, color: "#6a84a8", tile: 100 }, { paint: "peaks", z: -50, h: 26, color: "#4a6a6a", tile: 70 }, { paint: "pines", z: -26, h: 17, color: "#1f3a2a", tile: 28 }],
    sun: ["#ffe0a8", 2.5], hemi: ["#d0e4ff", "#4a4a30", 0.65], rim: ["#ffd29a", 0.7],
  },
  arctic: {
    say: "the frozen arctic at night: ice and snow, icebergs, green and purple northern lights across a starry sky",
    sky: ["#020a14", "#08263a", "#1f5060"], extra: ["aurora", "stars"], haze: "#24485a", ground: "snow",
    layers: [{ paint: "peaks", z: -76, h: 34, color: "#1c3a50", tile: 110 }, { paint: "icebergs", z: -40, h: 14, color: "#5f8aa6", tile: 60 }],
    sun: ["#a8ffe0", 1.4], hemi: ["#8fe0d0", "#405060", 0.6], rim: ["#d08fff", 1.1],
  },
  volcano: {
    say: "a black volcanic island at night: dark rock, a volcano glowing with lava behind",
    sky: ["#120608", "#3a0e10", "#a3341c"], extra: ["clouds"], haze: "#4a1a14", ground: "rock",
    layers: [{ paint: "volcano", z: -72, h: 55, color: "#1e0e10", tile: 150 }, { paint: "peaks", z: -42, h: 16, color: "#2a1414", tile: 60 }],
    sun: ["#ff9a6a", 1.6], hemi: ["#ff8a5a", "#201010", 0.45], rim: ["#ff5a2a", 1.2],
  },
  // The steps videos' own (2026-12-16, the reference reel's sunny town); server/howto-looks.ts keeps it out of the how-tos.
  suburb: {
    say: "a sunny American suburb in the daytime: tree-lined streets, painted wooden houses with front lawns, porches and picket fences, under a blue sky with white clouds",
    sky: ["#3f86d8", "#7fb6ec", "#d4e8f6"], extra: ["clouds"], haze: "#b9d3e6", ground: "grass",
    layers: [{ paint: "dunes", z: -78, h: 7, color: "#a7c4c0", tile: 110 }, { paint: "canopy", z: -52, h: 8, color: "#6f9e7a", tile: 60 }, { paint: "houses", z: -30, h: 8, color: "#b9c4d2", tile: 50 }],
    sun: ["#fff4e0", 2.8], hemi: ["#cfe6ff", "#6a7a4a", 1.0], rim: ["#ffffff", 0.5],
  },
  // More sunny daytime places for the steps videos (user, 2026-12-16: "same house, same world… same scenes in other projects").
  downtown: {
    say: "a sunny big-city downtown in the daytime: glass and brick apartment towers, crosswalks, a subway stair, shop fronts and rooftops under a clear blue sky",
    sky: ["#2f7fd6", "#7db8ee", "#dceaf6"], extra: ["clouds"], haze: "#b7c9dc", ground: "asphalt",
    layers: [{ paint: "skyline", z: -76, h: 70, color: "#8fa6c2", tile: 80 }, { paint: "skyline", z: -50, h: 44, color: "#6f86a6", tile: 60 }, { paint: "skyline", z: -28, h: 22, color: "#5a6a84", tile: 45 }],
    sun: ["#fff4e0", 2.7], hemi: ["#d6e8ff", "#5a5a60", 0.95], rim: ["#ffffff", 0.5],
  },
  seaside: {
    say: "a sunny seaside town at noon: a boardwalk, beach houses on stilts, a pier, palm trees and turquoise ocean under a bright blue sky",
    sky: ["#2a86d8", "#78c2ee", "#e2f2f6"], extra: ["sun", "clouds"], haze: "#a6d6e2", ground: "sand",
    layers: [{ paint: "ocean", z: -80, h: 12, color: "#2fa2c0", tile: 120 }, { paint: "peaks", z: -68, h: 10, color: "#7fa8b0", tile: 110 }, { paint: "palms", z: -27, h: 16, color: "#3f7a4a", tile: 34 }],
    sun: ["#fff2d0", 2.8], hemi: ["#d8f0ff", "#9a8a60", 1.0], rim: ["#ffffff", 0.5],
  },
  mountain: {
    say: "a sunny snowy mountain town in the daytime: log cabins, a ski lift, snowbanks and pine trees, white peaks under a deep blue sky",
    sky: ["#1f6ad0", "#6aa8ea", "#dfeaf6"], extra: ["sun", "clouds"], haze: "#c4d4e6", ground: "snow",
    layers: [{ paint: "peaks", z: -72, h: 56, color: "#8a9cc0", tile: 110 }, { paint: "peaks", z: -48, h: 28, color: "#6f84a8", tile: 70 }, { paint: "pines", z: -26, h: 15, color: "#2a4a3a", tile: 30 }],
    sun: ["#fffaf0", 2.6], hemi: ["#e0ecff", "#8a8a90", 1.0], rim: ["#ffffff", 0.5],
  },
  southwest: {
    say: "a sunny desert town in the American Southwest at midday: adobe houses, a gas station, a diner, cacti and red rock mesas under a hot blue sky",
    sky: ["#3a86d4", "#8cc2ea", "#f2e6cf"], extra: ["sun"], haze: "#e0c4a0", ground: "sand",
    layers: [{ paint: "mesas", z: -70, h: 40, color: "#c0704a", tile: 90 }, { paint: "mesas", z: -46, h: 22, color: "#d08a5a", tile: 70 }, { paint: "dunes", z: -26, h: 6, color: "#e0b080", tile: 40 }],
    sun: ["#fff0d0", 2.9], hemi: ["#ffe8cc", "#8a6a4a", 0.95], rim: ["#ffffff", 0.5],
  },
  countryside: {
    say: "sunny American farm country in the daytime: a red barn, a farmhouse, a silo, wooden fences and green rolling fields under a blue sky with white clouds",
    sky: ["#3a8ad8", "#86c0ec", "#e6f0f2"], extra: ["clouds"], haze: "#c0d6c4", ground: "grass",
    layers: [{ paint: "dunes", z: -78, h: 9, color: "#8fb48a", tile: 110 }, { paint: "dunes", z: -52, h: 6, color: "#7aa86a", tile: 70 }, { paint: "canopy", z: -30, h: 7, color: "#4f8050", tile: 50 }],
    sun: ["#fff4e0", 2.8], hemi: ["#d6ecff", "#6a7a4a", 1.0], rim: ["#ffffff", 0.5],
  },
} satisfies Record<string, Setting>;
export type SettingName = keyof typeof ALL;
export const SETTINGS: Record<SettingName, Setting> = ALL;

// ---- painting (browser only) ----
const TW = 1024, TH = 512;
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
// A line that wraps at the tile's edges: whole waves only, so the land runs on without a seam.
const wave = (r: () => number, n: number, rough = 1) => {
  const parts = Array.from({ length: n }, (_, i) => ({ k: i + 1, a: (r() + 0.3) / (i + 1) ** (1.25 - rough * 0.3), p: r() * 7 }));
  const sum = parts.reduce((s, x) => s + x.a, 0);
  return (u: number) => parts.reduce((s, x) => s + x.a * Math.sin(2 * Math.PI * x.k * u + x.p), 0) / sum; // -1..1
};
const lighter = (c: string, k: number) => `#${new THREE.Color(c).lerp(new THREE.Color("#ffffff"), k).getHexString()}`;
const ridgePath = (g: CanvasRenderingContext2D, h: (u: number) => number) => {
  g.beginPath(); g.moveTo(0, TH);
  for (let x = 0; x <= TW; x += 2) g.lineTo(x, TH * (1 - h(x / TW)));
  g.lineTo(TW, TH); g.closePath();
};
const PAINT: Record<string, Painter> = {
  peaks: (g, c, r) => {
    const w = wave(r, 14, 1);
    const h = (u: number) => 0.55 + 0.4 * w(u);
    ridgePath(g, h); g.fillStyle = c; g.fill();
    g.save(); g.clip(); // snow on the high parts, and a lit side
    g.beginPath(); g.moveTo(0, 0);
    for (let x = 0; x <= TW; x += 2) { const u = x / TW; g.lineTo(x, TH * (1 - h(u) + Math.max(0, h(u) - 0.62) * 0.9 + 0.015 * Math.sin(x * 0.21))); }
    g.lineTo(TW, 0); g.closePath(); g.fillStyle = "rgba(236,242,252,.85)"; g.fill();
    for (let x = 0; x < TW; x += 3) { const u = x / TW; if (h(u + 0.004) > h(u)) { g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(x, TH * (1 - h(u)), 3, TH); } }
    g.restore();
  },
  dunes: (g, c, r) => {
    const w = wave(r, 6, 0);
    const h = (u: number) => 0.5 + 0.38 * w(u);
    ridgePath(g, h); const q = g.createLinearGradient(0, 0, 0, TH); q.addColorStop(0, lighter(c, 0.25)); q.addColorStop(1, c); g.fillStyle = q; g.fill();
    g.strokeStyle = lighter(c, 0.45); g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= TW; x += 2) g.lineTo(x, TH * (1 - h(x / TW)) + 2); g.stroke();
  },
  mesas: (g, c, r) => {
    const w = wave(r, 7, 0.4), wob = wave(r, 30, 1.4);
    const S = (x: number) => 1 / (1 + Math.exp(-x)); // steep cliffs that still slope, never square blocks
    const h = (u: number) => { const n = w(u); return 0.16 + 0.3 * S((n + 0.2) * 28) + 0.34 * S((n - 0.28) * 28) + 0.025 * wob(u); };
    ridgePath(g, h); const q = g.createLinearGradient(0, 0, 0, TH); q.addColorStop(0, lighter(c, 0.12)); q.addColorStop(1, c); g.fillStyle = q; g.fill();
    g.save(); g.clip();
    for (let x = 0; x < TW; x += 2) { const u = x / TW, d = h(u + 0.003) - h(u); if (Math.abs(d) > 0.004) { g.fillStyle = d > 0 ? "rgba(255,220,180,.10)" : "rgba(40,10,20,.16)"; g.fillRect(x, TH * (1 - h(u)), 2, TH); } } // lit and shaded cliff faces
    for (let y = 0; y < TH; y += 22) { g.fillStyle = "rgba(40,10,10,.05)"; g.fillRect(0, y + 8 * Math.sin(y), TW, 3); } // faint rock layers
    g.restore();
  },
  skyline: (g, c, r) => {
    for (let x = 0; x < TW;) {
      const bw = Math.min(TW - x, 30 + r() * 70), top = TH * (1 - (0.3 + r() * 0.65));
      g.fillStyle = c; g.fillRect(x, top, bw, TH - top);
      const lit = r() * 0.5 + 0.15, warm = r() > 0.4;
      for (let y = top + 8; y < TH - 6; y += 12) for (let wx = x + 5; wx < x + bw - 6; wx += 9) if (r() < lit) { g.fillStyle = warm ? `rgba(255,${200 + r() * 40},${110 + r() * 60},.9)` : `rgba(${150 + r() * 60},210,255,.85)`; g.fillRect(wx, y, 5, 7); }
      if (r() > 0.7) { g.fillStyle = c; g.fillRect(x + bw / 2 - 1, top - 30, 3, 30); g.fillStyle = "#ff3030"; g.beginPath(); g.arc(x + bw / 2, top - 31, 3, 0, 7); g.fill(); }
      x += bw + (r() > 0.6 ? 2 + r() * 6 : 0);
    }
  },
  houses: (g, c, r) => {
    g.fillStyle = "#5f8f4f"; g.fillRect(0, TH * 0.88, TW, TH); // lawns
    for (let x = 6; x < TW - 40;) {
      const bw = Math.min(TW - 6 - x, 46 + r() * 36), top = TH * (0.6 + r() * 0.14), roof = bw * 0.42;
      g.fillStyle = lighter(c, r() * 0.35); g.fillRect(x, top, bw, TH - top);
      g.fillStyle = new THREE.Color(c).multiplyScalar(0.45).getStyle(); g.beginPath(); g.moveTo(x - 4, top); g.lineTo(x + bw / 2, top - roof); g.lineTo(x + bw + 4, top); g.closePath(); g.fill();
      g.fillStyle = "rgba(50,70,100,.6)"; for (const k of [0.22, 0.62]) g.fillRect(x + bw * k, top + 10, bw * 0.16, 14);
      x += bw + 10 + r() * 26;
      if (r() > 0.35) { g.fillStyle = r() > 0.5 ? "#3f7a3a" : "#4f8a44"; const k = 16 + r() * 14; g.beginPath(); g.arc(x - 8, TH * 0.86 - k, k, 0, 7); g.fill(); }
    }
  },
  pines: (g, c, r) => {
    g.fillStyle = c; g.fillRect(0, TH * 0.78, TW, TH);
    for (let i = 0; i < 70; i++) {
      const x = r() * TW, h = TH * (0.35 + r() * 0.6), wd = h * (0.22 + r() * 0.08);
      for (const o of [-TW, 0, TW]) for (let t = 0; t < 4; t++) { const y0 = TH - h + (t * h) / 4.6; g.beginPath(); g.moveTo(x + o, y0); g.lineTo(x + o - wd * (0.45 + t * 0.2), y0 + h * 0.36); g.lineTo(x + o + wd * (0.45 + t * 0.2), y0 + h * 0.36); g.closePath(); g.fill(); }
    }
  },
  palms: (g, c, r) => {
    g.fillStyle = c; g.fillRect(0, TH * 0.86, TW, TH);
    for (let i = 0; i < 14; i++) {
      const x = r() * TW, h = TH * (0.5 + r() * 0.45), bend = (r() - 0.5) * 120;
      for (const o of [-TW, 0, TW]) {
        const [tx, ty] = [x + o + bend, TH - h];
        g.strokeStyle = c; g.lineCap = "round"; g.lineWidth = 9; g.beginPath(); g.moveTo(x + o, TH); g.quadraticCurveTo(x + o + bend * 0.2, TH - h * 0.5, tx, ty); g.stroke();
        g.lineWidth = 7;
        for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const [ex, ey] = [tx + Math.cos(a) * 75, ty + Math.sin(a) * 30 + 28]; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * 45, ty - 18, ex, ey); g.stroke(); }
      }
    }
    for (let i = 0; i < 60; i++) { const x = r() * TW; g.beginPath(); g.arc(x, TH * 0.87, 12 + r() * 26, 0, 7); g.fill(); } // bushes
  },
  canopy: (g, c, r) => {
    g.fillStyle = c; g.fillRect(0, TH * 0.6, TW, TH);
    for (let i = 0; i < 90; i++) { const x = r() * TW, y = TH * (0.25 + r() * 0.4), k = 25 + r() * 50; for (const o of [-TW, 0, TW]) { g.beginPath(); g.arc(x + o, y, k, 0, 7); g.fill(); } }
    for (let i = 0; i < 40; i++) { const x = r() * TW, y = TH * (0.25 + r() * 0.3); g.fillStyle = "rgba(160,220,150,.07)"; g.beginPath(); g.arc(x, y - 6, 18 + r() * 20, 0, 7); g.fill(); }
  },
  cranes: (g, c, r) => {
    g.fillStyle = c; g.fillRect(0, TH * 0.82, TW, TH);
    for (let i = 0; i < 4; i++) {
      const x = 60 + i * 250 + r() * 60, h = TH * (0.65 + r() * 0.3), top = TH - h;
      g.strokeStyle = c; g.lineWidth = 8; g.beginPath(); g.moveTo(x, TH); g.lineTo(x, top); g.moveTo(x + 50, TH); g.lineTo(x + 50, top); g.stroke(); // legs
      g.lineWidth = 3; for (let y = top; y < TH; y += 28) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 50, y + 28); g.moveTo(x + 50, y); g.lineTo(x, y + 28); g.stroke(); }
      g.lineWidth = 10; g.beginPath(); g.moveTo(x - 120, top + 20); g.lineTo(x + 190, top + 20); g.stroke(); // the boom
      g.lineWidth = 2; g.beginPath(); g.moveTo(x + 25, top - 40); g.lineTo(x - 110, top + 20); g.moveTo(x + 25, top - 40); g.lineTo(x + 180, top + 20); g.stroke();
      g.fillStyle = "#ff2a2a"; for (const [a, b] of [[x + 25, top - 42], [x - 118, top + 18], [x + 188, top + 18]]) { g.beginPath(); g.arc(a, b, 4, 0, 7); g.fill(); }
    }
  },
  docks: (g, c, r) => {
    const box = ["#7a2a24", "#24507a", "#3a6a3a", "#8a6a24", "#5a3a6a"];
    for (let x = 0; x < TW; x += 64) for (let y = 0; y < 2 + Math.floor(r() * 4); y++) { g.fillStyle = new THREE.Color(box[Math.floor(r() * box.length)]).multiplyScalar(0.55).getStyle(); g.fillRect(x + 2, TH - 40 - (y + 1) * 34, 60, 32); g.fillStyle = "rgba(0,0,0,.25)"; for (let k = 6; k < 60; k += 6) g.fillRect(x + 2 + k, TH - 40 - (y + 1) * 34, 2, 32); }
    g.fillStyle = c; g.fillRect(0, TH - 40, TW, 40);
    for (let x = 30; x < TW; x += 140) { g.fillStyle = "rgba(255,210,140,.9)"; g.beginPath(); g.arc(x, TH - 52, 4, 0, 7); g.fill(); }
  },
  ocean: (g, c) => {
    const q = g.createLinearGradient(0, TH * 0.4, 0, TH); q.addColorStop(0, lighter(c, 0.2)); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, TH * 0.4, TW, TH);
    for (let y = TH * 0.42; y < TH; y += 7) { const k = (y - TH * 0.4) / (TH * 0.6); g.fillStyle = `rgba(255,214,150,${0.35 * (1 - k)})`; g.fillRect(TW / 2 - 40 - k * 120 + Math.sin(y) * 20, y, 80 + k * 240, 2); }
  },
  icebergs: (g, c, r) => {
    for (let i = 0; i < 9; i++) {
      const x = r() * TW, wd = 80 + r() * 160, h = TH * (0.25 + r() * 0.6);
      for (const o of [-TW, 0, TW]) { g.beginPath(); g.moveTo(x + o - wd, TH); for (let k = 0; k <= 6; k++) g.lineTo(x + o - wd + (k / 6) * wd * 2, TH - h * (k % 2 ? 1 : 0.6 + r() * 0.3) * Math.sin((k / 6) * Math.PI) ** 0.5); g.lineTo(x + o + wd, TH); g.closePath(); const q = g.createLinearGradient(x + o - wd, 0, x + o + wd, 0); q.addColorStop(0, lighter(c, 0.5)); q.addColorStop(1, c); g.fillStyle = q; g.fill(); }
    }
    g.fillStyle = lighter(c, 0.35); g.fillRect(0, TH * 0.92, TW, TH);
  },
  volcano: (g, c, r) => {
    const w = wave(r, 10, 1);
    const h = (u: number) => Math.max(0.12 + 0.05 * w(u), 0.95 - Math.abs(u - 0.5) * 2.4 + 0.03 * w(u * 3)) - (Math.abs(u - 0.5) < 0.04 ? 0.05 : 0);
    ridgePath(g, h); g.fillStyle = c; g.fill();
    g.save(); g.clip();
    g.lineCap = "round";
    for (let i = 0; i < 9; i++) { let [x, y] = [TW * (0.47 + r() * 0.06), TH * 0.1]; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 12; k++) { x += (r() - 0.5 + (x < TW / 2 ? -0.6 : 0.6)) * 26; y += 30; g.lineTo(x, y); } g.strokeStyle = "rgba(255,120,30,.9)"; g.lineWidth = 4 + r() * 4; g.stroke(); g.strokeStyle = "rgba(255,220,120,.7)"; g.lineWidth = 1.5; g.stroke(); }
    g.restore();
    const q = g.createRadialGradient(TW / 2, TH * 0.08, 4, TW / 2, TH * 0.08, 140); q.addColorStop(0, "rgba(255,170,60,.9)"); q.addColorStop(1, "rgba(255,80,20,0)"); g.fillStyle = q; g.fillRect(TW / 2 - 150, 0, 300, 200);
  },
};

function paintSky(s: Setting) {
  const [w, h] = [512, 1024];
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const g = c.getContext("2d")!;
  const q = g.createLinearGradient(0, 0, 0, h);
  q.addColorStop(0, s.sky[0]); q.addColorStop(0.55, s.sky[1]); q.addColorStop(0.85, s.sky[2]); q.addColorStop(1, s.sky[2]);
  g.fillStyle = q; g.fillRect(0, 0, w, h);
  const r = rand(5);
  const has = (x: string) => (s.extra as string[] | undefined)?.includes(x);
  if (has("stars")) for (let i = 0; i < 260; i++) { const y = r() * h * 0.6; g.fillStyle = `rgba(255,255,255,${(0.3 + r() * 0.7) * (1 - y / (h * 0.6))})`; g.fillRect(r() * w, y, r() > 0.9 ? 2 : 1, r() > 0.9 ? 2 : 1); }
  if (has("aurora")) for (let i = 0; i < 160; i++) { const x = (i / 160) * w, y = h * (0.18 + 0.08 * Math.sin(i * 0.09) + 0.04 * Math.sin(i * 0.31)); const a = g.createLinearGradient(0, y, 0, y + 260); a.addColorStop(0, "rgba(170,90,255,0)"); a.addColorStop(0.3, `rgba(80,255,170,${0.18 + 0.12 * Math.sin(i * 0.5) ** 2})`); a.addColorStop(1, "rgba(60,255,160,0)"); g.fillStyle = a; g.fillRect(x, y, w / 160 + 1, 260); }
  if (has("clouds")) for (let i = 0; i < 16; i++) { const y = h * (0.2 + r() * 0.55); g.fillStyle = `rgba(${has("sun") ? "255,200,190" : "190,180,230"},${0.05 + r() * 0.08})`; g.beginPath(); g.ellipse(r() * w, y, 80 + r() * 160, 8 + r() * 14, 0, 0, 7); g.fill(); }
  const disc = (x: number, y: number, rad: number, core: string, glow: string) => { const d = g.createRadialGradient(x, y, rad * 0.6, x, y, rad * 4); d.addColorStop(0, glow); d.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = d; g.fillRect(x - rad * 4, y - rad * 4, rad * 8, rad * 8); g.fillStyle = core; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
  if (has("sun")) disc(w * 0.66, h * 0.8, 46, "rgba(255,236,190,.95)", "rgba(255,190,110,.5)");
  if (has("moon")) disc(w * 0.72, h * 0.22, 30, "rgba(240,244,255,.95)", "rgba(170,200,255,.3)");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The sky behind everything and the painted land far behind the sets, which slides slower than the camera the further it is.
export function buildBackdrop(root: THREE.Scene, name: SettingName) {
  const s = SETTINGS[name];
  root.background = paintSky(s);
  const layers = s.layers.map((l, i) => {
    const c = Object.assign(document.createElement("canvas"), { width: TW, height: TH });
    PAINT[l.paint](c.getContext("2d")!, l.color, rand(31 + i * 7 + l.paint.length));
    const t = new THREE.CanvasTexture(c);
    Object.assign(t, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, anisotropy: 8 });
    const wide = 320;
    t.repeat.set(wide / l.tile, 1);
    const o = new THREE.Mesh(new THREE.PlaneGeometry(wide, l.h), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false }));
    o.position.set(0, l.h / 2 - 1.5, l.z);
    o.renderOrder = -10 + i;
    o.userData.noRay = true;
    o.name = "the far land";
    root.add(o);
    return { o, k: 1 - 18 / -l.z }; // how much of the camera's sideways travel it follows
  });
  return (cam: THREE.Camera) => layers.forEach(({ o, k }) => (o.position.x = cam.position.x * k));
}

// The weather, drawn over the finished frame.
export function weatherOn(g: CanvasRenderingContext2D, kind: Setting["weather"], f: number, w: number, h: number) {
  if (kind === "rain") rainOn(g, f, w, h);
}
