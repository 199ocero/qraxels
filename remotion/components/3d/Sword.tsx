// @ts-nocheck: written by scripts/convert-3d.ts from the flat Sword.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// A sword is drawn from its sheath and gleams.
// In a dim stone hall a sheathed sword stands upright in a stone block. The hooded figure grips it and draws it
// up into the air; on the hit, a white gleam runs down the drawn blade. The camera glides in slowly.
const mesh = (geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The draw, then the gleam on the hit (or halfway).
  const k = k01(f, 4, dur * 0.45);
  const g0 = hit ?? dur * 0.5;
  const g1 = Math.min(g0 + dur * 0.2, dur * 0.9);
  const gleam = k01(f, g0, g1);

  // The hall: a stone floor, a back wall and a row of columns fading into haze.
  const floor = mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 12), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  scene.add(mesh(new THREE.BoxGeometry(7000, 1800, 80), stone("#262626"), 0, 900, -1700));
  for (let i = 0; i < 5; i++) {
    const x = -1600 + i * 800;
    scene.add(mesh(new THREE.CylinderGeometry(90, 100, 1600, 20), stone("#3a3a3a"), x, 800, -1250));
    scene.add(mesh(new THREE.BoxGeometry(260, 60, 260), stone("#555555"), x, 30, -1250));
  }

  // The stone block with the sheath standing in it.
  scene.add(mesh(new THREE.BoxGeometry(380, 70, 320), stone("#555555"), 0, 35, 0));
  scene.add(mesh(new THREE.CylinderGeometry(46, 52, 200, 24), stone("#262626", "metal"), 0, 50, 0));
  const mouth = mesh(new THREE.TorusGeometry(48, 9, 10, 24), stone("#999999", "metal"), 0, 150, 0);
  mouth.rotation.x = Math.PI / 2;
  scene.add(mouth);

  // The sword, lifted out of the sheath by k.
  const L = k * 390;
  const sword = new THREE.Group();
  sword.position.set(0, L, 0);
  const blade = toon("#ffffff");
  sword.add(mesh(new THREE.BoxGeometry(62, 360, 14), blade, 0, -35, 0));
  const tip = mesh(new THREE.ConeGeometry(44, 80, 4), blade, 0, -255, 0);
  tip.rotation.x = Math.PI;
  tip.rotation.y = Math.PI / 4;
  tip.scale.set(1, 1, 0.25);
  sword.add(tip);
  sword.add(mesh(new THREE.BoxGeometry(230, 30, 54), stone("#bbbbbb", "metal"), 0, 160, 0));
  sword.add(mesh(new THREE.CylinderGeometry(20, 22, 110, 16), stone("#777777", "wood"), 0, 230, 0));
  sword.add(mesh(new THREE.SphereGeometry(32, 20, 16), stone("#bbbbbb", "metal"), 0, 310, 0));

  // The gleam: a white four-point star sliding from the guard down to the tip, swelling and fading.
  if (gleam > 0 && gleam < 1) {
    const star = new THREE.Group();
    const lit = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const a = new THREE.Mesh(new THREE.BoxGeometry(150, 14, 4), lit);
    const b = new THREE.Mesh(new THREE.BoxGeometry(14, 150, 4), lit);
    a.rotation.z = Math.PI / 4;
    b.rotation.z = Math.PI / 4;
    star.add(a, b, new THREE.Mesh(new THREE.BoxGeometry(18, 120, 4), lit), new THREE.Mesh(new THREE.BoxGeometry(120, 18, 4), lit));
    star.children[2].rotation.z = 0;
    const sz = Math.sin(Math.PI * gleam);
    star.scale.setScalar(0.2 + sz);
    star.rotation.z = gleam * Math.PI;
    star.position.set(0, 140 - gleam * 380, 14);
    sword.add(star);
  }
  scene.add(sword);

  // The figure: reaches for the hilt, then hauls it up overhead and holds it there, breathing.
  const breathe = Math.sin(f * 0.08) * 3;
  const reach = k01(f, 0, 4);
  const rs = 40 + reach * 20 + k * 105;
  const guy = hooded({
    pose: { ...STAND, t: 8 - k * 14 + breathe, rs, re: rs + 10 - k * 10, ls: 20 + k * 15, le: 35, lh: -6, lk: 0, rh: 8, rk: 10 },
    headDown: 10 - k * 40,
  });
  guy.scale.setScalar(1.4);
  guy.position.set(-250, 0, 60);
  scene.add(guy);

  // A slow glide in from the right; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [800, 520 * back, 2100 * back], [420, 600 * back, 1650 * back], [-90, 400, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

