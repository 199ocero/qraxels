// @ts-nocheck: written by scripts/convert-3d.ts from the flat Limited.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, store, label3d, dolly, walk, walkRate, k01, tall } from "./kit.ts";

// A sandwich turns on a pedestal inside a tall countdown hoop whose bright arc drains away clockwise:
// LIMITED time, the days left on the pedestal ticking down from 30 to 1. The shopper walks up and looks up at it.

const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const shop = store();
  scene.add(shop);
  const { counter } = shop.userData.at;

  // The display stands in front of the counter.
  const c = new THREE.Vector3().copy(counter).add(new THREE.Vector3(0, 0, 600));
  c.y = 0;

  // Countdown, as in the original: drains between 5% and 90% of the scene.
  const k = k01(f, dur * 0.05, dur * 0.9);
  const left = 1 - k;
  const days = Math.max(1, Math.ceil(left * 30));

  // Pedestal.
  const pedH = 260;
  scene.add(mesh(new THREE.CylinderGeometry(120, 140, pedH, 40), stone("#555555", "concrete"), c.x, pedH / 2, c.z));
  scene.add(mesh(new THREE.CylinderGeometry(150, 150, 24, 40), stone("#3a3a3a", "concrete"), c.x, 12, c.z));

  // The sandwich: bottom bun, patty, domed top bun, slowly turning.
  const sw = new THREE.Group();
  const bun = stone("#bbbbbb", "fabric");
  sw.add(mesh(new THREE.CylinderGeometry(130, 125, 40, 40), bun, 0, 20, 0));
  sw.add(mesh(new THREE.CylinderGeometry(142, 142, 30, 40), stone("#3a3a3a", "fabric"), 0, 55, 0));
  sw.add(mesh(new THREE.CylinderGeometry(146, 146, 8, 40), stone("#777777", "fabric"), 0, 74, 0));
  const top = mesh(new THREE.SphereGeometry(132, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), bun, 0, 78, 0);
  top.scale.set(1, 0.7, 1);
  sw.add(top);
  sw.scale.setScalar(1.2);
  sw.position.set(c.x, pedH, c.z);
  sw.rotation.y = f * 0.012;
  scene.add(sw);

  // The countdown hoop behind the sandwich: a dark full track and the bright arc that drains clockwise from the top.
  const R = 300;
  const ring = new THREE.Vector3(c.x, 380, c.z - 180);
  scene.add(mesh(new THREE.TorusGeometry(R, 26, 16, 120), stone("#262626", "metal"), ring.x, ring.y, ring.z - 4));
  scene.add(mesh(new THREE.CylinderGeometry(18, 24, ring.y - R, 16), stone("#3a3a3a", "metal"), ring.x, (ring.y - R) / 2, ring.z - 4));
  const arc = left * Math.PI * 2;
  if (arc > 0.01) {
    const lit = mesh(new THREE.TorusGeometry(R, 30, 16, 160, arc), toon("#ffffff"), ring.x, ring.y, ring.z + 10);
    lit.rotation.z = Math.PI / 2 - arc;
    scene.add(lit);
    // A round cap on the moving end.
    const ea = Math.PI / 2 - arc;
    scene.add(mesh(new THREE.SphereGeometry(30, 16, 12), toon("#ffffff"), ring.x + Math.cos(ea) * R, ring.y + Math.sin(ea) * R, ring.z + 10));
  }

  // Days left on the pedestal's face; LIMITED above the hoop.
  const tag = label3d(`${days} ${days === 1 ? "DAY" : "DAYS"} LEFT`, 70);
  tag.position.set(c.x, 150, c.z + 150);
  scene.add(tag);
  const word = label3d("LIMITED", 110, "#999999");
  word.position.set(ring.x, ring.y + R + 110, ring.z);
  scene.add(word);

  // The shopper walks up beside the display, then stands looking up at the ring.
  const go = k01(f, 0, dur * 0.4);
  const ph = go * 14;
  const guy = hooded({ pose: go < 1 ? walk(ph) : undefined, headDown: go < 1 ? 0 : -18 });
  guy.position.set(c.x - 1100 + walkRate() * ph, 0, c.z + 220);
  scene.add(guy);

  // One slow glide in and across; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f,
    dur,
    [c.x - 900, 650 * back, c.z + 2500 * back],
    [c.x + 300, 520 * back, c.z + 1900 * back],
    [c.x - 180, 330, c.z],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

import { stone, toon } from "./kit.ts";

