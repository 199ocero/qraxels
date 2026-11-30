// @ts-nocheck: written by scripts/convert-3d.ts from the flat Mortgage.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, stone, toon, dolly, STAND, mix, k01, tall } from "./kit.ts";

// A house key hangs from a balloon marked % that keeps swelling and rising, just out of the figure's reach.
// In a front yard before a dark house, the hooded figure reaches up; the % balloon swells and lifts the key away,
// with its big jump landing on the hit. The camera drifts slowly in and across.
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  // The yard: a wide concrete floor, a path to the door, a plain house behind, a few fence posts.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 16));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  scene.add(box(500, 6, 1400, stone("#3a3a3a", "concrete", 3), 500, 3, -500));
  const wall = stone("#3a3a3a", "concrete", 4);
  scene.add(box(1700, 1000, 900, wall, 500, 500, -1700));
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1000, 0);
  roofShape.lineTo(0, 650);
  roofShape.lineTo(1000, 0);
  roofShape.lineTo(-1000, 0);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 1000, bevelEnabled: false }), stone("#1a1a1a", "concrete", 3));
  roof.position.set(500, 1000, -2200);
  scene.add(roof);
  scene.add(box(260, 560, 20, stone("#1a1a1a", "wood", 2), 500, 280, -1245));
  const lit = new THREE.MeshBasicMaterial({ color: "#bbbbbb" });
  scene.add(box(300, 240, 10, lit, 0, 600, -1245));
  scene.add(box(300, 240, 10, lit, 1000, 600, -1245));
  const post = stone("#555555", "wood", 1);
  for (let i = 0; i < 7; i++) {
    const x = -2600 + i * 300 + (i > 3 ? 2300 : 0);
    scene.add(box(40, 260, 40, post, x, 130, -900));
  }

  // The swell: some growth before the hit, the big lift on it, settling by 85%.
  const k = 0.45 * k01(f, dur * 0.1, h) + 0.55 * k01(f, h, dur * 0.85);
  const sway = Math.sin(f / 18);
  const r = 180 + k * 140;
  const kx = 180 + sway * 40;
  const ky = 900 + k * 380;
  const by = ky + 230 + r * 1.12;

  // The key: ring on top, shaft, two teeth.
  const metal = stone("#dddddd", "metal", 1);
  const key = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(48, 15, 12, 32), metal);
  ring.position.y = -55;
  key.add(ring);
  key.add(box(24, 180, 24, metal, 0, -190, 0));
  key.add(box(55, 22, 24, metal, 34, -230, 0));
  key.add(box(40, 22, 24, metal, 26, -268, 0));
  key.position.set(kx, ky, 0);
  key.rotation.z = sway * 0.08;
  scene.add(key);

  // The string from the key's ring up to the balloon's knot.
  const len = by - r * 1.12 - ky;
  const str = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, len, 6), stone("#bbbbbb", "fabric", 1));
  str.position.set(kx, ky + len / 2, 0);
  scene.add(str);

  // The balloon: the one thing in toon, swelling, with % on its face.
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), toon("#dddddd"));
  balloon.scale.set(r, r * 1.12, r);
  balloon.position.set(kx, by, 0);
  scene.add(balloon);
  const knot = new THREE.Mesh(new THREE.ConeGeometry(22, 40, 12), toon("#bbbbbb"));
  knot.position.set(kx, by - r * 1.12 + 6, 0);
  scene.add(knot);
  const pct = label3d("%", r * 0.95, "#262626");
  pct.position.set(kx, by - r * 0.2, r + 8);
  scene.add(pct);

  // The figure reaches up, looking up at the key, just short of it.
  const reach = k01(f, 0, dur * 0.2);
  const guy = hooded({ pose: mix(STAND, { ...STAND, rs: 170, re: 172 }, reach), headDown: -25 });
  guy.scale.setScalar(1.25);
  guy.position.set(-180, 0, 60);
  scene.add(guy);

  // A slow drift in and across; the vertical canvas stands a little further back.
  const back = tall(t) ? 1.2 : 1;
  const camera = dolly(f, dur, [-700, 700, 3900 * back], [300, 900, 3300 * back], [0, 1050 + k * 200, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

