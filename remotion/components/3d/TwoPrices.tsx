// @ts-nocheck: written by scripts/convert-3d.ts from the flat TwoPrices.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, store, label3d, dolly, stone, toon, STAND, k01, pop, tall } from "./kit.ts";

// Two shoppers look at the same product; one tag stays put, the other jumps for the same thing.
// In a store aisle, a grey shopper and the hooded shopper face one boxed product on a plinth; a price tag hangs
// over each. The left tag stays at $12; on the hit the right one jolts, swells and flips to $18 as the camera glides in.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const big = hit ?? dur * 0.5;
  const k = k01(f, big - 8, big + 14, pop);
  const jumped = f >= big;
  const narrow = tall(t);

  const scene = new THREE.Scene();
  const shop = store();
  scene.add(shop);
  const a = shop.userData.at.aisle;
  const cx = a.x, cz = a.z;
  const spread = narrow ? 430 : 620;

  // The product: one plain cardboard box on a low plinth, between the two shoppers.
  const mesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  mesh(new THREE.BoxGeometry(280, 140, 280), stone("#3a3a3a"), cx, 70, cz);
  mesh(new THREE.BoxGeometry(200, 220, 200), stone("#777777", "fabric"), cx, 250, cz);
  mesh(new THREE.BoxGeometry(24, 6, 206), stone("#999999"), cx, 362, cz);

  // The shoppers: a grey extra on the left, the hooded one on the right, both turned a little toward the camera.
  const left = hooded({ pose: STAND, headDown: 8, color: "#888888" });
  left.position.set(cx - spread, 0, cz);
  left.rotation.y = -0.35;
  left.scale.setScalar(1.1);
  scene.add(left);

  const lookUp = k01(f, big, big + 20);
  const right = hooded({ pose: { ...STAND, t: -6 * lookUp }, headDown: 8 - 22 * lookUp });
  right.position.set(cx + spread, 0, cz);
  right.rotation.y = Math.PI + 0.35;
  right.scale.setScalar(1.1);
  scene.add(right);

  // Dotted sight lines flowing from each shopper's head to the box.
  [-1, 1].forEach((side) => {
    const hx = cx + side * (spread - 120);
    for (let i = 0; i < 8; i++) {
      const u = ((i + f / 18) % 8) / 8;
      const x = hx + (cx + side * 110 - hx) * u;
      const y = 440 + (380 - 440) * u + Math.sin(u * Math.PI) * 140;
      mesh(new THREE.SphereGeometry(11, 10, 8), stone("#777777"), x, y, cz);
    }
  });

  // The two tags hang from strings above the shoppers and sway gently; the right one jolts on the hit.
  const tagY = 800;
  [-1, 1].forEach((side) => {
    const x = cx + side * spread;
    const g = new THREE.Group();
    g.position.set(x, 1150, cz + 40);
    const jolt = side > 0 ? Math.sin(k * Math.PI * 3) * 0.12 * (1 - k01(f, big, big + 40)) : 0;
    g.rotation.z = Math.sin(f * 0.07 + side) * 0.05 + jolt;
    const sc = side > 0 ? 1 + k * 0.15 : 1;
    g.scale.setScalar(sc);
    scene.add(g);

    const string = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 260, 6), stone("#bbbbbb"));
    string.position.set(0, -130, 0);
    g.add(string);

    const lit = side > 0 && jumped;
    const board = new THREE.Mesh(new THREE.BoxGeometry(300, 210, 14), lit ? toon("#777777") : stone("#3a3a3a"));
    board.position.set(0, -(1150 - tagY), 0);
    board.castShadow = true;
    g.add(board);

    const price = label3d(side > 0 && jumped ? "$18" : "$12", 140);
    price.position.set(0, -(1150 - tagY) - 10, 14);
    g.add(price);
  });

  // One slow glide in toward the box; the vertical canvas stands further back so both shoppers and tags fit.
  const back = narrow ? 1.35 : 1;
  const camera = dolly(
    f,
    dur,
    [cx - 500, 900 * back, cz + 3300 * back],
    [cx - 150, 760 * back, cz + 2700 * back],
    [cx, 560, cz]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

