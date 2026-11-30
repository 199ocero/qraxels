// @ts-nocheck: written by scripts/convert-3d.ts from the flat Fork.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, walk, walkRate, k01, tall } from "./kit.ts";

// A road forks; the dim sign on the left, the lit one on the right, and you take the right.
// The hooded walker comes up the road to the fork, turns onto the right branch on `hit`
// (the lit sign gives a small pop), and walks on toward the haze while the camera follows behind.

const A = 0.6, SA = Math.sin(A), CA = Math.cos(A);
// The point s units along the path: up the trunk from z0 to the fork at the origin, then out the right branch.
const along = (s, z0) => (s < z0 ? [0, z0 - s] : [SA * (s - z0), -CA * (s - z0)]);
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const isTall = tall(t);
  const h = Math.min(Math.max(hit ?? dur * 0.5, 30), dur * 0.8);
  const end = Math.max(dur * 0.9, h + 20);

  // The ground and the forked road.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#1a1a1a", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const asphalt = stone("#2a2a2a", "asphalt", 6);
  const trunk = box(520, 4, 2900, asphalt);
  trunk.position.set(0, 2, 1350);
  scene.add(trunk);
  for (const side of [-1, 1]) {
    const road = box(480, 4, 3600, asphalt);
    road.rotation.y = -side * A;
    road.position.set(side * SA * 1800, 3, -CA * 1800);
    scene.add(road);
    // Posts along the outer edge: dull on the left, pale on the right.
    const postMat = stone(side > 0 ? "#bbbbbb" : "#555555", "wood");
    const postGeo = new THREE.CylinderGeometry(16, 16, 220, 10);
    for (let k = 0; k < 6; k++) {
      const s = 350 + k * 500;
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(side * SA * s + side * CA * 340, 110, -CA * s + SA * 340);
      scene.add(post);
    }
  }

  // Dashes running up the trunk and out the right branch, always moving.
  const dashMat = stone("#bbbbbb");
  const dashGeo = new THREE.BoxGeometry(26, 4, 90);
  const DZ = 2700, DL = 6000, N = 26;
  for (let k = 0; k < N; k++) {
    const s = (k * (DL / N) + f * 4) % DL;
    const [x, z] = along(s, DZ);
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.position.set(x, 6, z);
    d.rotation.y = s < DZ ? 0 : -A;
    scene.add(d);
  }

  // Dark trees scattered off the roads for depth.
  const treeMat = stone("#3a3a3a");
  for (let i = 1; i < 16; i++) {
    const x = ((i * 977) % 7000) - 3500, z = ((i * 613) % 6000) - 3500;
    const onTrunk = z > -200 && Math.abs(x) < 650;
    const onBranch = z < 300 && (Math.abs(x * CA + z * SA) < 600 || Math.abs(x * CA - z * SA) < 600);
    if (onTrunk || onBranch) continue;
    const th = 500 + ((i * 53) % 500);
    const tree = new THREE.Mesh(new THREE.ConeGeometry(140 + ((i * 37) % 120), th, 12), treeMat);
    tree.position.set(x, th / 2, z);
    scene.add(tree);
  }

  // The two signs at the fork: the left one dim and tilted, the right one lit (the one toon thing).
  const bump = k01(f, h - 8, h + 4) - k01(f, h + 4, h + 24);
  for (const side of [-1, 1]) {
    const on = side > 0;
    const text = (on ? p.right : p.left).toUpperCase();
    const g = new THREE.Group();
    g.position.set(side * 560, 0, -200);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 760, 12), stone("#555555", "metal"));
    post.position.y = 380;
    g.add(post);
    const board = new THREE.Group();
    board.position.y = 680;
    const bw = Math.max(340, text.length * 52 + 100);
    board.add(box(bw, 170, 30, on ? toon("#ffffff") : stone("#262626", "wood")));
    const word = label3d(text, 90, on ? "#1a1a1a" : "#777777");
    word.position.z = 20;
    board.add(word);
    if (on) board.scale.setScalar(1 + 0.12 * bump);
    else board.rotation.z = 0.06;
    g.add(board);
    scene.add(g);
  }

  // The walker: up the trunk to the fork by `hit`, then out along the right branch.
  const L1 = 1800, L2 = 1400;
  const dist = f < h ? (L1 * f) / h : L1 + L2 * Math.min(1, (f - h) / (end - h));
  const ph = dist / walkRate();
  const guy = hooded({ pose: f < end ? walk(ph) : undefined });
  const [gx, gz] = along(dist, L1);
  guy.position.set(gx, 0, gz);
  guy.rotation.y = Math.PI / 2 - A * k01(f, h - 12, h + 12);
  scene.add(guy);

  // One slow follow behind the walker; the tall canvas stands further back and higher.
  const q = Math.min(1, Math.max(0, f / dur));
  const e = q * q * (3 - 2 * q);
  const from = isTall ? [0, 1300, 4900] : [0, 1100, 3700];
  const to = isTall ? [300, 1150, 2100] : [450, 950, 1500];
  const aimA = [0, 300, 200];
  const aimB = isTall ? [400, 250, -800] : [700, 250, -900];
  const camera = new THREE.PerspectiveCamera(42, 1, 10, 40000);
  camera.position.set(...lerp3(from, to, e));
  camera.lookAt(new THREE.Vector3(...lerp3(aimA, aimB, e)));

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

