// @ts-nocheck: written by scripts/convert-3d.ts from the flat Ruins.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, STAND, k01, tall } from "./kit.ts";

// Broken columns today; the full temple fades in over them (fullest on the hit), then back to ruins.
// The hooded visitor walks up to the ruins and looks up as the ghost temple rises; the camera glides across.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const world = new THREE.Group();
  scene.add(world);
  const add = (geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    world.add(m);
    return m;
  };

  // Ghost timing: rises from 10% of dur, fullest on the hit, gone by 90%.
  const peak = Math.min(dur * 0.85, Math.max(dur * 0.15, hit ?? dur * 0.5));
  const ghost = f < peak ? k01(f, dur * 0.1, peak) : 1 - k01(f, peak, dur * 0.9);

  // The ground and the temple's stepped platform.
  const floor = add(new THREE.PlaneGeometry(10000, 10000), stone("#3a3a3a", "concrete", 14), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  const rock = stone("#777777", "concrete", 2);
  const dark = stone("#555555", "concrete", 2);
  add(new THREE.BoxGeometry(2400, 70, 1000), dark, 0, 35, 0);
  add(new THREE.BoxGeometry(2250, 80, 880), dark, 0, 110, 0);

  // Two rows of six columns, each broken at its own height, with a tilted shard on top.
  const BASE = 150, H = 1000, R = 85;
  const xs = Array.from({ length: 6 }, (_, i) => -875 + i * 350);
  const rows = [
    { z: 230, broken: [0.9, 0.35, 1, 0.55, 0.2, 0.7] },
    { z: -230, broken: [0.6, 0.8, 0.3, 0.95, 0.45, 0.25] },
  ];
  rows.forEach(({ z, broken }) =>
    xs.forEach((x, i) => {
      const h = H * broken[i];
      add(new THREE.CylinderGeometry(R, R * 1.08, h, 20), rock, x, BASE + h / 2, z);
      if (broken[i] < 1) {
        const shard = add(new THREE.CylinderGeometry(R * 0.6, R, 70, 20), rock, x + 12, BASE + h + 25, z);
        shard.rotation.set(0.25 * ((i % 2) * 2 - 1), 0, 0.3 * (((i * 7) % 3) - 1));
      } else {
        add(new THREE.BoxGeometry(R * 2.6, 60, R * 2.6), rock, x, BASE + h + 30, z);
      }
    }),
  );

  // Fallen drums and blocks on the ground in front.
  [[-450, 760, 0.4], [300, 700, -0.7], [900, 820, 1.2]].forEach(([x, z, r], i) => {
    const d = add(new THREE.CylinderGeometry(R, R, 200 + (i * 97) % 120, 20), rock, x, R, z);
    d.rotation.set(0, r, Math.PI / 2);
  });
  const block = add(new THREE.BoxGeometry(260, 110, 160), dark, 650, 55, 620);
  block.rotation.y = 0.5;

  // The ghost temple: full columns, entablature and pediment, the one bright thing.
  if (ghost > 0.001) {
    const gm = toon("#ffffff");
    gm.transparent = true;
    gm.opacity = 0.8 * ghost;
    gm.depthWrite = false;
    rows.forEach(({ z }) => xs.forEach((x) => add(new THREE.CylinderGeometry(R + 8, R * 1.08 + 8, H, 20), gm, x, BASE + H / 2, z, false)));
    add(new THREE.BoxGeometry(2150, 150, 720), gm, 0, BASE + H + 75, 0, false);
    const tri = new THREE.Shape();
    tri.moveTo(-1075, 0);
    tri.lineTo(1075, 0);
    tri.lineTo(0, 380);
    tri.closePath();
    add(new THREE.ExtrudeGeometry(tri, { depth: 720, bevelEnabled: false }), gm, 0, BASE + H + 150, -360, false);
  }

  // The visitor walks up, stops, turns toward the temple and looks up as it rises.
  const sc = 1.25;
  const go = k01(f, 0, dur * 0.35);
  const ph = go * 20;
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: -30 * ghost - 5 });
  guy.scale.setScalar(sc);
  guy.position.set(-1150 - walkRate() * sc * (20 - ph), 0, 820);
  guy.rotation.y = 0.7 * k01(f, dur * 0.3, dur * 0.45);
  scene.add(guy);

  // One slow glide across the front; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(f, dur, [-1100, 650 * back, 3500 * back], [700, 850 * back, 3000 * back], [-150, 750, 200]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

