import * as THREE from "three";

// The "how to build" Shorts' surfaces (remotion/worldkit.ts), all made in code: each is painted pixel by pixel as a
// colour, a height (for the bumps) and a roughness, so wood has boards and grain, brick has mortar, steel is brushed.

type RGB = [number, number, number];
type Px = { c: RGB; h: number; r: number }; // colour 0–255, height 0–1, roughness 0–1
type Kind = { size: number; bump: number; metal?: number; grain?: boolean; paint: (n: Noise) => (u: number, v: number) => Px };
type Noise = { at: (u: number, v: number, cellsU: number, cellsV: number, seed: number) => number; fbm: (u: number, v: number, cells: number, seed: number, octaves?: number) => number; cell: (u: number, v: number, cells: number, seed: number) => { d: number; edge: number; id: number } };

const N = 1024;
const clamp = (k: number, a = 0, b = 1) => Math.max(a, Math.min(b, k));
const step = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const hex = (c: string): RGB => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const dim = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const hash = (a: number, b: number, s: number) => { const x = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x); };

// Smooth noise that wraps at the edges, so every surface tiles without a seam.
function noise(): Noise {
  const grids = new Map<string, Float32Array>();
  const at = (u: number, v: number, cu: number, cv: number, seed: number) => {
    const key = `${cu}|${cv}|${seed}`;
    let g = grids.get(key);
    if (!g) {
      g = new Float32Array(cu * cv);
      for (let y = 0; y < cv; y++) for (let x = 0; x < cu; x++) g[y * cu + x] = hash(x, y, seed);
      grids.set(key, g);
    }
    const [x, y] = [(((u % 1) + 1) % 1) * cu, (((v % 1) + 1) % 1) * cv];
    const [x0, y0] = [Math.floor(x) % cu, Math.floor(y) % cv];
    const [x1, y1] = [(x0 + 1) % cu, (y0 + 1) % cv];
    let [fx, fy] = [x - Math.floor(x), y - Math.floor(y)];
    [fx, fy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    return (g[y0 * cu + x0] * (1 - fx) + g[y0 * cu + x1] * fx) * (1 - fy) + (g[y1 * cu + x0] * (1 - fx) + g[y1 * cu + x1] * fx) * fy;
  };
  const fbm = (u: number, v: number, cells: number, seed: number, octaves = 4) => {
    let [sum, amp, all] = [0, 1, 0];
    for (let i = 0; i < octaves; i++) (sum += at(u, v, cells << i, cells << i, seed + i) * amp, all += amp, amp *= 0.5);
    return sum / all;
  };
  // Broken into cells, each round its own point: d to the point, edge to the next cell, id the cell's own number. Stones, cracks.
  const cell = (u: number, v: number, cells: number, seed: number) => {
    const [x, y] = [(((u % 1) + 1) % 1) * cells, (((v % 1) + 1) % 1) * cells];
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    let [a, b, id] = [9, 9, 0];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [gx, gy] = [(cx + i + cells) % cells, (cy + j + cells) % cells];
      const d = Math.hypot(cx + i + hash(gx, gy, seed) - x, cy + j + hash(gx, gy, seed + 1) - y);
      if (d < a) [a, b, id] = [d, a, hash(gx, gy, seed + 2)];
      else if (d < b) b = d;
    }
    return { d: a, edge: b - a, id };
  };
  return { at, fbm, cell };
}

// Wood fibres along u: long streaks, darker rings that wander, and pores.
const fibres = ({ at, fbm }: Noise, u: number, v: number, seed: number) => {
  const wander = fbm(u, v, 3, seed, 2) * 0.09;
  const ring = 0.5 + 0.5 * Math.sin((v + wander) * Math.PI * 2 * 14);
  return { ring: ring ** 3, streak: at(u, v, 6, 256, seed + 9), pore: at(u, v, 40, 512, seed + 17) };
};

// Boards laid along u: `rows` across the tile, each cut at its own two places.
const boards = (u: number, v: number, rows: number, gap: number) => {
  const row = Math.floor(v * rows);
  const off = hash(row, 3, 5);
  const x = (u + off) % 1;
  const cut = 0.35 + hash(row, 7, 2) * 0.3;
  const part = x < cut ? 0 : 1;
  const edgeV = Math.min(v * rows - row, row + 1 - v * rows) / rows;
  const edgeU = Math.min(x, Math.abs(x - cut), 1 - x);
  return { id: row * 2 + part, seam: 1 - step(gap * 0.4, gap, Math.min(edgeV, edgeU)) };
};

const brushed = (base: string, rough: number): Kind => ({
  size: 0.8, bump: 0.12, metal: 1,
  paint: ({ at, fbm }) => {
    const c = hex(base);
    return (u, v) => {
      const s = at(u, v, 5, 512, 3) * 0.6 + at(u, v, 14, 340, 4) * 0.4;
      const smudge = fbm(u, v, 4, 8, 3);
      return { c: dim(c, 0.9 + s * 0.14), h: s * 0.5, r: clamp(rough + (s - 0.5) * 0.16 + (smudge - 0.5) * 0.22, 0.08) };
    };
  },
});

const KINDS: Record<string, Kind> = {
  concrete: {
    size: 2.4, bump: 0.9,
    paint: ({ at, fbm, cell }) => (u, v) => {
      const [stain, mid, fine] = [fbm(u, v, 3, 1), fbm(u, v, 14, 2, 3), at(u, v, 400, 400, 3)];
      const air = cell(u, v, 46, 4); // the odd air bubble
      const hole = air.id > 0.9 ? 1 - step(0.04 + (air.id - 0.9) * 1.6, 0.1 + (air.id - 0.9) * 1.8, air.d) : 0;
      return { c: dim(mix([150, 147, 141], [112, 110, 106], stain), (0.9 + mid * 0.16 + fine * 0.07) * (1 - hole * 0.45)), h: 0.5 + mid * 0.2 + fine * 0.12 - hole * 0.45, r: 0.8 + mid * 0.12 };
    },
  },
  plaster: {
    size: 2.2, bump: 0.35,
    paint: ({ at, fbm }) => (u, v) => {
      const [big, roller, fine] = [fbm(u, v, 3, 11), fbm(u, v, 60, 12, 2), at(u, v, 300, 300, 13)];
      return { c: dim(mix([150, 146, 138], [132, 128, 121], big), 0.96 + roller * 0.07), h: roller * 0.4 + fine * 0.12, r: 0.86 };
    },
  },
  wood: {
    size: 2.2, bump: 0.8, grain: true,
    paint: (n) => (u, v) => {
      const { id, seam } = boards(u, v, 14, 0.0022);
      const f = fibres(n, u + hash(id, 1, 1), v * 1.4 + hash(id, 2, 1), 20);
      const tone = hash(id, 5, 9);
      const c = mix(mix([122, 88, 58], [88, 61, 40], tone), [58, 38, 24], f.ring * 0.34 + (f.pore > 0.72 ? 0.22 : 0));
      return { c: dim(c, (0.88 + f.streak * 0.22) * (1 - seam * 0.82)), h: 0.7 + f.streak * 0.12 - f.ring * 0.06 - seam * 0.7, r: 0.56 + f.streak * 0.16 + seam * 0.3 };
    },
  },
  darkwood: {
    size: 1.2, bump: 0.35, grain: true,
    paint: (n) => (u, v) => {
      const f = fibres(n, u, v, 31);
      const c = mix([88, 54, 34], [52, 31, 20], clamp(f.ring * 0.42 + n.fbm(u, v, 2, 33, 2) * 0.4));
      return { c: dim(c, 0.86 + f.streak * 0.28 - (f.pore > 0.75 ? 0.12 : 0)), h: 0.5 + f.streak * 0.2, r: 0.3 + f.streak * 0.14 };
    },
  },
  planks: {
    size: 1.4, bump: 1.3, grain: true,
    paint: (n) => (u, v) => {
      const { id, seam } = boards(u, v, 8, 0.005);
      const f = fibres(n, u + hash(id, 1, 4), v * 1.2 + hash(id, 2, 4), 41);
      const c = mix(mix([168, 132, 88], [124, 94, 62], hash(id, 5, 3)), [70, 50, 32], f.ring * 0.5 + n.fbm(u, v, 4, 44, 3) * 0.2);
      return { c: dim(c, (0.8 + f.streak * 0.34) * (1 - seam * 0.8)), h: 0.6 + f.streak * 0.35 - f.ring * 0.15 - seam * 0.8, r: 0.85 };
    },
  },
  timber: { // one rough-sawn piece, no boards
    size: 1.4, bump: 1.1, grain: true,
    paint: (n) => (u, v) => {
      const f = fibres(n, u, v, 41);
      const c = mix([142, 108, 72], [78, 55, 35], clamp(f.ring * 0.4 + n.fbm(u, v, 3, 44, 3) * 0.45));
      return { c: dim(c, 0.84 + f.streak * 0.22 - (f.pore > 0.78 ? 0.08 : 0)), h: 0.5 + f.streak * 0.3 - f.ring * 0.15, r: 0.86 };
    },
  },
  brick: {
    size: 1.04, bump: 1.5,
    paint: ({ at, fbm }) => (u, v) => {
      const rows = 14;
      const row = Math.floor(v * rows);
      const x = (u * 4 + (row % 2) * 0.5) % 4;
      const col = Math.floor(x);
      const wob = (fbm(u, v, 24, 52, 2) - 0.5) * 0.012;
      const edge = Math.min(Math.min(x - col, col + 1 - x) * 0.26, Math.min(v * rows - row, row + 1 - v * rows) * 0.074) + wob * 0.3;
      const joint = 1 - step(0.004, 0.009, edge);
      const tone = hash(col, row, 6);
      const rough = fbm(u, v, 40, 53, 3);
      const c = mix(mix([158, 72, 50], [112, 46, 34], tone), [84, 46, 40], tone > 0.86 ? 0.6 : rough * 0.3);
      return { c: mix(dim(c, 0.84 + rough * 0.3), dim([150, 143, 132], 0.8 + at(u, v, 200, 200, 54) * 0.25), joint), h: 0.75 + rough * 0.2 - joint * 0.65, r: 0.88 };
    },
  },
  asphalt: {
    size: 1.6, bump: 1.1,
    paint: ({ at, fbm, cell }) => (u, v) => {
      const st = cell(u, v, 130, 61);
      const [fine, patch] = [at(u, v, 420, 420, 62), fbm(u, v, 3, 63)];
      const stone = 1 - step(0.2, 0.48, st.d);
      return { c: dim([62, 63, 66], 0.7 + stone * (0.15 + st.id * 0.6) + fine * 0.16 - patch * 0.2), h: stone * 0.7 + fine * 0.25, r: 0.94 };
    },
  },
  dirt: {
    size: 2.6, bump: 1.6,
    paint: ({ at, fbm, cell }) => (u, v) => {
      const [big, mid, fine] = [fbm(u, v, 4, 71), fbm(u, v, 24, 72, 4), at(u, v, 380, 380, 73)];
      const [small, large] = [cell(u + mid * 0.01, v, 44, 74), cell(u + mid * 0.02, v + big * 0.02, 13, 77)];
      const pebble = small.id > 0.72 ? 1 - step(0.16, 0.34, small.d) : 0;
      const stone = large.id > 0.82 ? 1 - step(0.2, 0.34, large.d) : 0;
      const c = mix(mix([92, 68, 47], [56, 40, 28], clamp(big * 0.8 + mid * 0.5 - 0.15)), [118, 106, 92], Math.max(pebble * 0.65, stone * 0.8));
      return { c: dim(c, 0.7 + fine * 0.26 + mid * 0.28), h: mid * 0.75 + fine * 0.12 + pebble * 0.25 + stone * 0.4, r: 0.96 };
    },
  },
  rock: {
    size: 5, bump: 2.2,
    paint: ({ at, fbm, cell }) => (u, v) => {
      const bend = fbm(u, v, 3, 81, 3);
      const layer = fbm(u * 1, v * 1 + bend * 0.3, 5, 82, 5);
      const block = cell(u + bend * 0.12, v + layer * 0.08, 5, 86); // split into blocks along its cracks
      const crack = (1 - step(0, 0.03, block.edge)) * step(0.5, 0.62, layer);
      const [mid, fine] = [fbm(u, v, 22, 84, 4), at(u, v, 360, 360, 85)];
      const c = mix(mix([96, 91, 87], [62, 59, 60], layer), [104, 86, 68], step(0.55, 0.75, bend) * 0.35);
      return { c: dim(c, (0.66 + mid * 0.5 + fine * 0.1 + (block.id - 0.5) * 0.16) * (1 - crack * 0.4)), h: layer * 0.5 + mid * 0.5 + block.id * 0.1 - crack * 0.3, r: 0.9 };
    },
  },
  // the settings' grounds (remotion/settings.ts)
  sand: {
    size: 3, bump: 0.7,
    paint: ({ at, fbm }) => (u, v) => {
      const [big, ripple, fine] = [fbm(u, v, 3, 301), Math.sin((v + fbm(u, v, 4, 302, 2) * 0.08) * Math.PI * 2 * 26), at(u, v, 500, 500, 303)];
      return { c: dim(mix([226, 186, 132], [196, 150, 100], big), 0.9 + ripple * 0.04 + fine * 0.1), h: 0.5 + ripple * 0.25 + fine * 0.15, r: 0.95 };
    },
  },
  snow: {
    size: 3, bump: 0.5,
    paint: ({ at, fbm }) => (u, v) => {
      const [drift, mid, sparkle] = [fbm(u, v, 3, 311), fbm(u, v, 18, 312, 3), at(u, v, 600, 600, 313)];
      return { c: dim(mix([244, 247, 252], [206, 216, 234], drift * 0.8), 0.94 + mid * 0.08 + (sparkle > 0.93 ? 0.08 : 0)), h: drift * 0.6 + mid * 0.3, r: sparkle > 0.93 ? 0.35 : 0.8 };
    },
  },
  grass: {
    size: 1.6, bump: 1.2,
    paint: ({ at, fbm }) => (u, v) => {
      const [patch, blade, dry] = [fbm(u, v, 4, 321), at(u, v, 90, 700, 322), fbm(u, v, 9, 323, 3)];
      return { c: dim(mix([74, 118, 46], [138, 140, 70], step(0.55, 0.8, dry)), 0.72 + patch * 0.3 + blade * 0.22), h: blade * 0.8 + patch * 0.2, r: 0.9 };
    },
  },
  marble: {
    size: 2, bump: 0.05,
    paint: ({ fbm }) => (u, v) => {
      const warp = fbm(u, v, 4, 91, 4);
      const vein = (1 - Math.abs(fbm(u + warp * 0.2, v + warp * 0.25, 3, 92, 4) - 0.5) * 9);
      const thin = 1 - Math.abs(fbm(u + warp * 0.1, v, 7, 93, 4) - 0.5) * 16;
      return { c: mix(dim([222, 217, 208], 0.94 + warp * 0.08), [128, 124, 122], clamp(step(0.3, 1, vein) * 0.26 + step(0.5, 1, thin) * 0.14)), h: 0.5, r: 0.16 + warp * 0.08 };
    },
  },
  tile: {
    size: 1.2, bump: 0.6,
    paint: ({ fbm }) => (u, v) => {
      const [x, y] = [u * 4, v * 4];
      const edge = Math.min(x % 1, 1 - (x % 1), y % 1, 1 - (y % 1));
      const joint = 1 - step(0.008, 0.018, edge);
      const dark = (Math.floor(x) + Math.floor(y)) % 2 === 1;
      const cloud = fbm(u, v, 8, 96, 4);
      const c: RGB = dark ? [44, 44, 48] : [206, 200, 188];
      return { c: mix(dim(c, 0.88 + cloud * 0.2), [92, 88, 82], joint), h: 0.8 - joint * 0.6, r: 0.2 + joint * 0.6 + cloud * 0.08 };
    },
  },
  carpet: {
    size: 1.2, bump: 1,
    paint: ({ at }) => (u, v) => {
      const pile = at(u, v, 330, 330, 101);
      const [x, y] = [((u * 3) % 1) - 0.5, ((v * 3) % 1) - 0.5];
      const d = Math.abs(x) + Math.abs(y);
      const gold = Math.abs(d - 0.36) < 0.022 || d < 0.07;
      return { c: dim(gold ? [186, 138, 58] : d < 0.36 ? [112, 18, 26] : [84, 12, 20], 0.72 + pile * 0.5), h: pile, r: 0.98 };
    },
  },
  felt: { size: 0.5, bump: 0.35, paint: ({ at, fbm }) => (u, v) => { const f = at(u, v, 300, 300, 111) * 0.6 + fbm(u, v, 30, 112, 3) * 0.4; return { c: dim([255, 255, 255], 0.78 + f * 0.24), h: f, r: 0.97 }; } },
  leather: {
    size: 0.5, bump: 1,
    paint: ({ at, fbm }) => (u, v) => {
      const cell = Math.abs(fbm(u, v, 44, 121, 2) - 0.5) * 2;
      return { c: dim([255, 255, 255], 0.74 + cell * 0.2 + fbm(u, v, 4, 122, 2) * 0.1), h: step(0, 0.35, cell) * 0.8 + at(u, v, 300, 300, 123) * 0.1, r: 0.44 + (1 - cell) * 0.16 };
    },
  },
  fabric: {
    size: 0.32, bump: 0.8,
    paint: ({ at }) => (u, v) => {
      const [x, y] = [Math.sin(u * Math.PI * 2 * 90), Math.sin(v * Math.PI * 2 * 90)];
      const weave = (Math.floor(u * 90) + Math.floor(v * 90)) % 2 ? Math.abs(x) : Math.abs(y);
      return { c: dim([232, 227, 216], 0.84 + weave * 0.13 + at(u, v, 120, 120, 131) * 0.04), h: weave, r: 0.95 };
    },
  },
  paint: { size: 0.8, bump: 0.05, paint: ({ fbm, at }) => (u, v) => { const [a, b] = [fbm(u, v, 5, 141, 3), at(u, v, 220, 220, 142)]; return { c: dim([255, 255, 255], 0.93 + a * 0.08), h: b, r: 0.34 + a * 0.2 }; } },
  enamel: { // old machine paint: worn to bare metal in specks
    size: 1.1, bump: 0.25,
    paint: ({ fbm, at }) => (u, v) => { const [a, b, chip] = [fbm(u, v, 4, 151), at(u, v, 200, 200, 152), step(0.8, 0.84, fbm(u, v, 26, 153, 3))]; return { c: mix(dim([255, 255, 255], 0.84 + a * 0.18), [120, 112, 104], chip * 0.8), h: 0.6 + b * 0.15 - chip * 0.4, r: 0.4 + a * 0.22 + chip * 0.2 }; },
  },
  rust: {
    size: 1.2, bump: 1.1, metal: 0.35,
    paint: ({ fbm, at }) => (u, v) => { const [a, b] = [fbm(u, v, 5, 161), fbm(u, v, 34, 162, 3)]; return { c: dim(mix([74, 66, 62], [112, 62, 36], step(0.35, 0.65, a * 0.6 + b * 0.4)), 0.74 + b * 0.4 + at(u, v, 400, 400, 163) * 0.06), h: b, r: 0.8 }; },
  },
  steel: brushed("#a6abb2", 0.42), iron: brushed("#5b5e63", 0.5), chrome: brushed("#cfd3d8", 0.24), brass: brushed("#d8a84a", 0.3), gold: brushed("#ffc348", 0.3), copper: brushed("#d8804e", 0.3),
};

// What a name stands for: a surface above and its colour. The tinted ones start from white.
const NAMES: Record<string, [keyof typeof KINDS, string?]> = {
  white: ["paint", "#d9d6cf"], black: ["paint", "#17171a"], rubber: ["felt", "#1c1c1e"], felt: ["felt", "#0f6a3c"], redfelt: ["felt", "#a3121f"], bluefelt: ["felt", "#143f96"],
  leather: ["leather", "#6b3a20"], redleather: ["leather", "#8c1a1c"], velvet: ["felt", "#7c0f1c"], enamel: ["enamel", "#2f4a3a"], yellowpaint: ["enamel", "#e8a813"], redpaint: ["enamel", "#b5261e"], bluepaint: ["enamel", "#2b5c9c"], greenpaint: ["enamel", "#2f5d43"],
};
export const SURFACES = [...new Set([...Object.keys(KINDS), ...Object.keys(NAMES)])].filter((k) => k !== "paint");

type Maps = { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
const made = new Map<string, Maps>();
let shared: Noise | undefined;
function mapsOf(kind: string): Maps {
  const hit = made.get(kind);
  if (hit) return hit;
  const k = KINDS[kind];
  const paint = k.paint((shared ??= noise()));
  const [color, normal, rough] = Array.from({ length: 3 }, () => new Uint8ClampedArray(N * N * 4));
  const height = new Float32Array(N * N);
  for (let y = 0, i = 0; y < N; y++)
    for (let x = 0; x < N; x++, i++) {
      const p = paint(x / N, y / N);
      color.set([p.c[0], p.c[1], p.c[2], 255], i * 4);
      rough.set([0, p.r * 255, 0, 255], i * 4); // three.js reads roughness from green
      height[i] = p.h;
    }
  const steep = k.bump * 6;
  for (let y = 0, i = 0; y < N; y++)
    for (let x = 0; x < N; x++, i++) {
      const dx = (height[y * N + ((x + 1) % N)] - height[y * N + ((x + N - 1) % N)]) * steep;
      const dy = (height[((y + 1) % N) * N + x] - height[((y + N - 1) % N) * N + x]) * steep;
      const len = Math.hypot(dx, dy, 1);
      normal.set([(-dx / len) * 127 + 128, (-dy / len) * 127 + 128, (1 / len) * 127 + 128, 255], i * 4);
    }
  const texture = (data: Uint8ClampedArray, srgb = false) => {
    const t = new THREE.DataTexture(new Uint8Array(data.buffer), N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.repeat.setScalar(1 / k.size); // the shapes' uvs are in metres
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const maps = { map: texture(color, true), normalMap: texture(normal), roughnessMap: texture(rough) };
  made.set(kind, maps);
  return maps;
}

// A named surface, or a "#rrggbb" in satin paint. `shade` makes it darker or lighter.
export function surface(name: string, shade = 1): THREE.MeshStandardMaterial | null {
  const [kind, tint] = NAMES[name] ?? (KINDS[name] ? [name] : /^#[0-9a-f]{6}$/i.test(name) ? ["paint", name] : []);
  if (!kind) return null;
  const k = KINDS[kind];
  const m = new THREE.MeshStandardMaterial({ ...mapsOf(kind), color: new THREE.Color(tint ?? "#ffffff").multiplyScalar(shade), roughness: 1, metalness: k.metal ?? 0 });
  m.userData.grain = !!k.grain;
  if (kind === "gold") (m.emissive.set("#7a4300"), (m.emissiveIntensity = 0.35)); // stays gold where there is little to reflect
  return m;
}

// ---- things with print on them ----
function printed(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export const print = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, rough = 0.6, metal = 0) => {
  const m = new THREE.MeshStandardMaterial({ map: printed(w, h, draw), roughness: rough, metalness: metal });
  m.userData.print = true; // lies on the shape's own 0–1 uvs
  return m;
};

// A banknote of no real country: paper, engraved frame, portrait, seal and value.
const note = (g: CanvasRenderingContext2D, w: number, h: number) => {
  const r = g.createLinearGradient(0, 0, w, h);
  r.addColorStop(0, "#5fb06a");
  r.addColorStop(0.5, "#9ccf8e");
  r.addColorStop(1, "#56a763");
  g.fillStyle = r;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(28,104,58,.3)";
  g.lineWidth = 1;
  for (let i = 0; i < 46; i++) { // the fine wavy engraving
    g.beginPath();
    for (let x = 0; x <= w; x += 6) g.lineTo(x, (i / 45) * h + Math.sin(x * 0.04 + i * 0.7) * 5);
    g.stroke();
  }
  g.strokeStyle = "#1d6b3c";
  g.lineWidth = 9;
  g.strokeRect(14, 14, w - 28, h - 28);
  g.lineWidth = 2.5;
  g.strokeRect(26, 26, w - 52, h - 52);
  g.fillStyle = "#1a5f36"; // the portrait
  g.beginPath();
  g.ellipse(w / 2, h / 2, h * 0.27, h * 0.35, 0, 0, 7);
  g.fill();
  g.fillStyle = "#a5d398";
  g.beginPath();
  g.ellipse(w / 2, h / 2, h * 0.24, h * 0.32, 0, 0, 7);
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = "#2c7a49";
  g.beginPath();
  g.ellipse(w / 2, h * 0.86, h * 0.22, h * 0.2, 0, 0, 7);
  g.fill();
  g.beginPath();
  g.ellipse(w / 2, h * 0.46, h * 0.1, h * 0.14, 0, 0, 7);
  g.fill();
  g.restore();
  g.fillStyle = "#165a31";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${h * 0.2}px Georgia, serif`;
  for (const [x, y] of [[0.12, 0.23], [0.88, 0.23], [0.12, 0.77], [0.88, 0.77]]) g.fillText("100", w * x, h * y);
  g.font = `700 ${h * 0.07}px Georgia, serif`;
  g.fillText("ONE HUNDRED", w / 2, h * 0.09 + 12);
  for (const x of [0.29, 0.71]) {
    g.beginPath();
    g.arc(w * x, h * 0.52, h * 0.1, 0, 7);
    g.fillStyle = x < 0.5 ? "rgba(22,90,49,.85)" : "rgba(20,120,66,.85)";
    g.fill();
  }
};
let money: { note: THREE.Material; edge: THREE.Material; end: THREE.Material; band: THREE.Material } | undefined;
export function moneyMats() {
  if (money) return money;
  const own = (m: THREE.MeshStandardMaterial, k = 0.16) => ((m.emissive.set("#ffffff"), (m.emissiveMap = m.map), (m.emissiveIntensity = k)), m); // the money never sinks into the dark
  const edges = (w: number) => (g: CanvasRenderingContext2D) => { // a hundred paper edges
    g.fillStyle = "#6db873";
    g.fillRect(0, 0, w, 128);
    for (let y = 0; y < 128; y += 2) {
      g.fillStyle = `rgba(${hash(y, 1, 1) > 0.5 ? "16,82,40" : "176,222,160"},${0.2 + hash(y, 2, 2) * 0.45})`;
      g.fillRect(0, y + hash(y, 3, 3), w, 1.1);
    }
  };
  money = {
    note: own(print(768, 384, (g) => note(g, 768, 384), 0.72)),
    edge: own(print(512, 128, edges(512), 0.9)),
    end: own(print(256, 128, edges(256), 0.9)),
    band: own(print(256, 256, (g) => {
      g.fillStyle = "#ece4cf";
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = "#b98a2b";
      g.fillRect(0, 0, 22, 256);
      g.fillRect(234, 0, 22, 256);
      g.fillStyle = "#6b4c12";
      g.font = "900 52px Georgia, serif";
      g.textAlign = "center";
      g.translate(128, 128);
      g.rotate(-Math.PI / 2);
      g.fillText("10,000", 0, 18);
    }, 0.8), 0.1),
  };
  return money;
}

// Night outside: deep blue with a low glow, the moon and a few stars.
export const nightGlass = () => {
  const t = printed(256, 256, (g) => {
    const r = g.createLinearGradient(0, 0, 0, 256);
    r.addColorStop(0, "#0a1c4a");
    r.addColorStop(1, "#2b56a8");
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) (g.fillStyle = `rgba(255,255,255,${0.3 + hash(i, 1, 8) * 0.6})`, g.fillRect(hash(i, 2, 8) * 256, hash(i, 3, 8) * 170, 1.6, 1.6));
    g.shadowColor = "#dfe9ff";
    g.shadowBlur = 26;
    g.fillStyle = "#f3f1e2";
    g.beginPath();
    g.arc(178, 74, 24, 0, 7);
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = "rgba(150,150,140,.35)";
    for (const [x, y, s] of [[170, 68, 6], [186, 80, 5], [180, 62, 3]]) (g.beginPath(), g.arc(x, y, s, 0, 7), g.fill());
  });
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.85, roughness: 0.1 });
  m.userData.print = true;
  return m;
};
