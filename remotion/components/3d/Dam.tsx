// @ts-nocheck: written by scripts/convert-3d.ts from the flat Dam.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, k01, cyc, tall } from "./kit.ts";

// A concrete dam holds back a lake; water pours through the turbines and they spin.
// A curved concrete dam holds a still lake; as the hit lands, water runs down its face into the powerhouse,
// the two turbine wheels on its front spin up, water churns out below and the pylon's lamp flickers on.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const a = Math.max(0, h - dur * 0.2);
  const b = h + dur * 0.05;
  const k = k01(f, a, b);
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  const water = (op) => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: op });

  // The valley floor and the river bed below the dam.
  const floor = add(new THREE.PlaneGeometry(12000, 12000), stone("#262626", "concrete", 12), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(2600, 10, 700), stone("#3a3a3a", "metal", 4), 2900, 5, 0);

  // The lake behind the dam, with slow ripples drifting across it.
  add(new THREE.BoxGeometry(3400, 820, 4000), stone("#3a3a3a", "metal", 6), -1900, 410, 0);
  for (let i = 0; i < 6; i++) {
    const u = cyc(f, 120, i * 20);
    add(new THREE.BoxGeometry(30, 6, 1800 + ((i * 97) % 600)), water(0.35 * Math.sin(u * Math.PI)), -260 - u * 2600, 824, ((i * 131) % 800) - 400);
  }

  // The dam: a vertical upstream face, a crest, and a long curved downstream face.
  const sh = new THREE.Shape();
  sh.moveTo(-200, 0); sh.lineTo(-200, 1000); sh.lineTo(0, 1000);
  sh.quadraticCurveTo(250, 350, 900, 0); sh.lineTo(-200, 0);
  const dg = new THREE.ExtrudeGeometry(sh, { depth: 2400, bevelEnabled: false });
  dg.translate(0, 0, -1200);
  add(dg, stone("#777777", "concrete", 4), 0, 0, 0);
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(200, 14, 2400), stone("#555555"), -100, 250 + i * 250, 0).scale.set(1, 1, 1);
  add(new THREE.BoxGeometry(200, 40, 2400), stone("#999999"), -100, 1020, 0);

  // The powerhouse at the dam's toe.
  add(new THREE.BoxGeometry(1000, 420, 1000), stone("#3a3a3a", "concrete", 3), 1100, 210, 0);
  add(new THREE.BoxGeometry(1060, 30, 1060), stone("#555555"), 1100, 435, 0);

  // Water pouring down the dam face into the powerhouse once the gates open.
  const face = (u) => [2 * u * (1 - u) * 250 + u * u * 900 + 40, (1 - u) * (1 - u) * 1000 + 2 * u * (1 - u) * 350 + 30];
  if (k > 0) for (let i = 0; i < 16; i++) {
    const u = cyc(f, 30, i * 4) * 0.6;
    const [x, y] = face(u);
    add(new THREE.SphereGeometry(32, 12, 8), water(0.75 * k), x, y, i % 2 ? 300 : -300);
  }
  // ...and churning out below into the river.
  if (k > 0) for (let i = 0; i < 12; i++) {
    const u = cyc(f, 40, i * 3);
    add(new THREE.SphereGeometry(30, 12, 8), water(0.6 * k * (1 - u)), 1640 + u * 1400, 30 + Math.sin(u * 9 + i) * 12, ((i * 97) % 500) - 250);
  }

  // The two turbine wheels on the powerhouse front: the one bright thing. Spin integrates k so it eases up smoothly.
  let ang = 0;
  for (let i = 0; i < f; i++) ang += 0.22 * k01(i, a, b);
  [880, 1320].forEach((x, j) => {
    const g = new THREE.Group();
    g.position.set(x, 210, 520);
    g.rotation.z = -ang * (j ? 1 : 1.1);
    const mat = toon("#ffffff");
    g.add(new THREE.Mesh(new THREE.TorusGeometry(160, 18, 10, 32), mat));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 40, 20).rotateX(Math.PI / 2), mat));
    for (let n = 0; n < 3; n++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(320, 34, 24), mat);
      bl.rotation.z = (n * Math.PI) / 3;
      g.add(bl);
    }
    g.traverse((o) => { o.castShadow = true; });
    scene.add(g);
  });

  // The pylon carrying the power away, its lamp flickering on with the turbines.
  add(new THREE.BoxGeometry(50, 1200, 50), stone("#555555", "metal"), 2500, 600, -600);
  add(new THREE.BoxGeometry(400, 30, 30), stone("#555555", "metal"), 2500, 1150, -600);
  const cab = add(new THREE.CylinderGeometry(6, 6, 1500, 6), stone("#999999", "metal"), 2050, 800, -300);
  cab.rotation.z = Math.atan2(2300 - 1600, 800) + Math.PI / 2;
  cab.rotation.set(0, Math.atan2(300, 900), Math.PI / 2 - Math.atan2(700, 900));
  if (k > 0 && cyc(f, 20, 0) < 0.6) add(new THREE.SphereGeometry(45, 16, 12), water(k), 2500, 1220, -600);

  // The hooded figure stands on the river bank watching the wheels; looks up and opens its arms as they spin.
  const guy = hooded({ pose: mix(STAND, { ...STAND, ls: 35, rs: 35, le: 50, re: 50 }, k), headDown: -18 + Math.sin(f * 0.05) * 4 });
  guy.scale.setScalar(1.3);
  guy.position.set(1700, 0, 1150);
  guy.rotation.y = Math.PI * 0.78;
  scene.add(guy);

  // One slow glide in; the vertical Short stands further back and higher.
  const bk = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [2300, 1000 * bk, 3900 * bk], [1600, 800 * bk, 3100 * bk], [900, 420, 200]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

