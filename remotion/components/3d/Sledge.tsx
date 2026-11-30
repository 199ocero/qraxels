// @ts-nocheck: written by scripts/convert-3d.ts from the flat Sledge.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, cyc, tall } from "./kit.ts";

// A stone block dragged on a wooden sledge; a worker pours water on the sand ahead to cut the friction.
// The haulers strain and the sledge creeps; on the hit the worker tips the jar, the sand ahead turns wet and bright,
// and the sledge slides onto it and picks up speed. The camera glides alongside with the sledge.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const scene = new THREE.Scene();
  const g = new THREE.Group();
  scene.add(g);

  // Distance travelled: a slow creep on dry sand, then a smooth surge once the sand is wet.
  const T = (x) => 1.4 * x + 420 * k01(x, h, dur * 0.9);
  const x0 = -400 + T(f);
  const ph = T(f) / walkRate(0.5);

  const mesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const box = (w, hh, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, hh, d), mat, x, y, z);

  // The desert: sand floor, low dunes and a pyramid in the haze, a few pebbles.
  const sand = stone("#555555", "concrete", 14);
  const floor = mesh(new THREE.PlaneGeometry(24000, 12000), sand, 0, 0, -2000);
  floor.rotation.x = -Math.PI / 2;
  const dune = stone("#3a3a3a", "concrete", 4);
  [[-2500, -3500, 1600], [1800, -4200, 2200], [5200, -3200, 1400]].forEach(([x, z, r]) => {
    const d = mesh(new THREE.SphereGeometry(r, 24, 12), dune, x, -r * 0.8, z);
    d.scale.y = 0.9;
  });
  const pyr = mesh(new THREE.ConeGeometry(2000, 1700, 4), stone("#777777", "concrete", 3), 2200, 850, -7500);
  pyr.rotation.y = Math.PI / 4;
  const pebble = stone("#3a3a3a");
  for (let i = 0; i < 12; i++) box(30 + (i % 3) * 15, 20, 30, pebble, -1600 + ((i * 397) % 4200), 10, -600 + ((i * 211) % 1300));

  // The sledge: two runners with upturned noses, cross-beams, and the stone block on top.
  const wood = stone("#777777", "wood", 2);
  [-190, 190].forEach((z) => {
    box(1000, 50, 70, wood, x0, 25, z);
    const nose = box(200, 50, 70, wood, x0 + 560, 70, z);
    nose.rotation.z = 0.5;
  });
  [-380, -130, 130, 380].forEach((dx) => box(80, 40, 470, wood, x0 + dx, 70, 0));
  box(700, 520, 460, stone("#999999", "concrete", 2), x0, 350, 0);

  // The haulers lean into ropes tied to the sledge's nose.
  const rope = stone("#bbbbbb", "fabric");
  const line = (a, b) => {
    const d = b.clone().sub(a);
    const m = mesh(new THREE.CylinderGeometry(9, 9, d.length(), 6), rope, 0, 0, 0);
    m.position.copy(a.clone().add(b).multiplyScalar(0.5));
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  const lean = 36 - 12 * k01(f, h, h + 30);
  [[850, -170], [1150, 170], [1450, 0]].forEach(([dx, z], i) => {
    const man = hooded({ pose: { ...walk(ph + i, 0.5), t: lean, ls: 70, le: 80, rs: 80, re: 90 }, color: "#888888" });
    man.position.set(x0 + dx, 0, z);
    scene.add(man);
    line(new THREE.Vector3(x0 + 600, 100, z * 0.6), new THREE.Vector3(x0 + dx + 60, 250, z));
  });

  // The worker walks just ahead of the sledge, turned toward its path, and tips the jar on the hit.
  const th = 0.9;
  const tip = k01(f, h - 25, h);
  const px = x0 + 650;
  const pz = 340;
  const guy = hooded({ pose: { ...walk(ph * 0.8, 0.3), t: 10, ls: 60, le: 100, rs: 70 + 50 * tip, re: 100 + 45 * tip } });
  guy.position.set(px, 0, pz);
  guy.rotation.y = th;
  scene.add(guy);
  const jar = new THREE.Mesh(new THREE.SphereGeometry(55, 20, 14), stone("#bbbbbb", "concrete", 1));
  jar.scale.set(0.8, 1.1, 0.8);
  jar.position.set(115 + 30 * tip, 240 + 50 * tip, 0);
  jar.rotation.z = -tip * 1.7;
  jar.castShadow = true;
  guy.add(jar);

  // The water (the one bright thing): drops falling from the jar and the wet strip spreading ahead of the sledge.
  const water = toon("#ffffff");
  if (f > h - 8) {
    for (let i = 0; i < 7; i++) {
      const u = cyc(f, 14, i * 2);
      const d = new THREE.Mesh(new THREE.SphereGeometry(15, 10, 8), water);
      d.position.set(170 + u * 30, 250 + 50 * tip - u * 250, 0);
      guy.add(d);
    }
  }
  const landX = (x) => -400 + T(x) + 650 + Math.cos(th) * 190;
  const landZ = pz - Math.sin(th) * 190;
  const grow = k01(f, h - 8, h + 12);
  if (grow > 0) {
    const a = landX(h) - 60 * grow;
    const b = landX(f) + 60 * grow;
    const zA = -280 * grow;
    const zB = landZ + 50;
    box(b - a, 5, zB - zA, water, (a + b) / 2, 3, (zA + zB) / 2);
  }

  // A slow glide that travels with the sledge; the tall canvas looks along the line from the front corner.
  const back = tall(t);
  const camera = back
    ? dolly(f, dur, [2900, 1300, 2500], [2300, 1100, 1950], [450, 250, 0])
    : dolly(f, dur, [-300, 1000, 3400], [300, 850, 2900], [450, 260, 0]);
  camera.position.x += T(f) - 400 + 400;
  camera.updateMatrixWorld();

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

