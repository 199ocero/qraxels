// @ts-nocheck: written by scripts/convert-3d.ts from the flat Stepwell.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, walk, walkRate, STAND, tall } from "./kit.ts";

// A stepwell: flights of stairs zigzag down to the water far below the dry ground.
// A square pit cut into the dry ground in six terraces. The terraces light up one by one from the rim down
// while the hooded walker zigzags down the flights along the back wall. On `hit` they reach the bottom step
// and a ripple spreads across the water. The camera sinks into the well with them.
const N = 6, H = 260, L = 300, SW = 120, SC = 1.6;
const A = (i) => 1500 - i * 190; // half-size of the opening below terrace i
const c01 = (x) => Math.max(0, Math.min(1, x));
const smoothstep = (x) => { const k = c01(x); return k * k * (3 - 2 * k); };
const mix1 = (a, b, k) => a + (b - a) * k;

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const mats = {};
  const mat = (g, rep = 2) => {
    const key = g + rep;
    if (!mats[key]) mats[key] = stone(g, "concrete", rep);
    return mats[key];
  };
  const box = (w, h, d, x, y, z, m) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // Terraces: each one is a square ring of four blocks, stepping inward as it goes down.
  // Like the flat original, they show up one by one over the first 60%: here they light from dark to grey.
  const bottom = -(N + 1) * H;
  for (let i = 0; i < N; i++) {
    const inner = A(i), outer = i ? A(i - 1) : 3400, top = -i * H;
    const h = top - bottom, cy = (top + bottom) / 2, band = outer - inner;
    const lit = i === 0 || f >= ((dur * 0.6) * i) / N;
    const m = i === 0 ? mat("#3a3a3a", 8) : lit ? mat(i % 2 ? "#555555" : "#3a3a3a", 3) : mat("#1a1a1a", 3);
    for (const sgn of [-1, 1]) {
      box(2 * outer, h, band, 0, cy, sgn * (inner + band / 2), m);
      box(band, h, 2 * inner, sgn * (inner + band / 2), cy, 0, m);
    }
  }
  box(2 * A(N - 1), H, 2 * A(N - 1), 0, -N * H - 60 - H / 2, 0, mat("#1a1a1a"));

  // Flights of stairs against the back wall of each terrace, switching direction every level.
  const stairM = mat("#777777");
  for (let i = 0; i < N; i++) {
    const dir = i % 2 === 0 ? 1 : -1, z = -(A(i) - SW / 2);
    const base = i === N - 1 ? -N * H - 60 : -(i + 1) * H;
    for (let k = 0; k < 5; k++) {
      const top = -i * H - ((k + 1) * H) / 6;
      box(SW, top - base, SW, dir * (-L + (k + 0.5) * SW), (top + base) / 2, z, stairM);
    }
  }

  // The walker goes down the flights from dur*0.2 and reaches the water on `hit`.
  const arrive = Math.min(hit ?? dur * 0.85, dur * 0.9);
  const start = Math.min(dur * 0.2, arrive - 30);
  const u = c01((f - start) / Math.max(1, arrive - start));
  const seg = Math.min(u * N, N - 1e-6);
  const i = Math.floor(seg), loc = seg - i;
  const dir = i % 2 === 0 ? 1 : -1, last = i === N - 1;
  const xs = c01(loc / (last ? 1 : 0.8));
  const tz = last ? 0 : c01((loc - 0.8) / 0.2);
  const wx = dir * mix1(-L, L, xs);
  const wy = Math.max(-i * H - H * xs, -N * H + H / 6);
  const wz = mix1(-(A(i) - SW / 2), -(A(i + 1) - SW / 2), tz);
  const yd = dir > 0 ? 0 : -Math.PI;
  const yaw = tz < 0.5 ? mix1(yd, -Math.PI / 2, tz * 2) : mix1(-Math.PI / 2, dir > 0 ? -Math.PI : 0, tz * 2 - 1);
  const moving = f > start && f < arrive;
  const ph = (u * N * (2 * L + 190)) / (walkRate() * SC);
  const guy = hooded({ pose: moving ? walk(ph) : STAND, headDown: f >= arrive ? 25 : 0 });
  guy.scale.setScalar(SC);
  guy.position.set(wx, wy, wz);
  guy.rotation.y = yaw;
  scene.add(guy);

  // The water: the one bright thing. It bobs gently, small rings drift across it, and a ripple spreads on arrival.
  const water = toon("#dddddd"), ringM = toon("#ffffff");
  const sy = -N * H + 60 + Math.sin(f * 0.08) * 4;
  box(2 * A(N - 1) - 4, 12, 2 * A(N - 1) - 4, 0, sy - 6, 0, water);
  const ring = (r, x, z) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 9, 8, 48), ringM);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, sy + 4, z);
    scene.add(m);
  };
  for (let j = 0; j < 2; j++) ring(60 + (((f + j * 45) % 90) / 90) * 360, 0, 120);
  for (let j = 0; j < 3; j++) {
    const k = c01((f - arrive - j * 12) / 50);
    if (f >= arrive && k < 1) ring(50 + k * 520, -L + 60, -(A(N - 1) - SW / 2) + 60);
  }

  // The camera sinks from above the rim down into the well, following the descent.
  const q = smoothstep(f / Math.min(dur, arrive + dur * 0.15));
  const back = tall(t) ? 1.35 : 1;
  const T = new THREE.Vector3(mix1(0, -100, q), mix1(-150, -1400, q), mix1(-1250, -500, q));
  const off = new THREE.Vector3(mix1(700, 500, q), 1650, mix1(3350, 1200, q)).multiplyScalar(back);
  const camera = new THREE.PerspectiveCamera(50, 1, 10, 30000);
  camera.position.copy(T).add(off);
  camera.lookAt(T);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

