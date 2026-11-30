// @ts-nocheck: written by scripts/convert-3d.ts from the flat Funnel.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, STAND, k01, cyc, pop, tall } from "./kit.ts";

// A crowd of products pours into a big funnel standing in a grey hall; as the line lands, one product pops out of the
// spout onto a plinth, the only bright thing in the world, the only choice left. The hooded figure watches it happen.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const big = hit ?? dur * 0.5;
  const out = k01(f, big, big + dur * 0.25, pop);
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The hall: a concrete floor, a dark back wall, a few crate stacks for depth.
  const floor = add(new THREE.PlaneGeometry(9000, 9000), stone("#2a2a2a", "concrete", 12), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(9000, 3200, 60), stone("#1a1a1a", "concrete", 8), 0, 1600, -2200);
  const crate = stone("#3a3a3a", "wood", 2);
  [[1700, -900], [1950, -500], [-2000, -1300], [-1650, -1500]].forEach(([x, z], i) => {
    for (let k = 0; k <= i % 2 + 1; k++) add(new THREE.BoxGeometry(380, 380, 380), crate, x, 190 + k * 380, z);
  });

  // The funnel: an open cone from the rim (y 1600) down to the neck (y 700), a spout below, three legs and a collar.
  const metal = stone("#999999", "metal", 3);
  metal.side = THREE.DoubleSide;
  add(new THREE.CylinderGeometry(750, 90, 900, 48, 1, true), metal, 0, 1150, 0);
  add(new THREE.CylinderGeometry(90, 90, 250, 24, 1, true), metal, 0, 575, 0);
  const rim = add(new THREE.TorusGeometry(750, 26, 12, 64), stone("#dddddd", "metal"), 0, 1600, 0);
  rim.rotation.x = Math.PI / 2;
  const collar = add(new THREE.TorusGeometry(320, 22, 10, 40), stone("#777777", "metal"), 0, 1000, 0);
  collar.rotation.x = Math.PI / 2;
  [30, 150, 270].forEach((a) => {
    const r = (a * Math.PI) / 180;
    add(new THREE.CylinderGeometry(22, 28, 1000, 12), stone("#555555", "metal"), Math.cos(r) * 320, 500, Math.sin(r) * 320);
  });

  // The plinth in front of the spout where the chosen one lands.
  add(new THREE.BoxGeometry(380, 200, 380), stone("#555555", "concrete"), 0, 100, 400);

  // The crowd of products: boxes, balls and cones raining in from all sides, shrinking as they reach the mouth.
  const greys = ["#555555", "#777777", "#3a3a3a"];
  for (let i = 0; i < 14; i++) {
    const u = cyc(f, 40, i * 11);
    const sh = i % 3;
    const geo = sh === 0 ? new THREE.BoxGeometry(170, 170, 170) : sh === 1 ? new THREE.SphereGeometry(95, 20, 14) : new THREE.ConeGeometry(100, 190, 20);
    const x0 = ((i * 137) % 1700) - 850;
    const z0 = ((i * 61) % 700) - 350;
    const m = add(geo, stone(greys[sh], "metal"), x0 * (1 - u), 2550 - u * 1100, z0 * (1 - u));
    m.scale.setScalar(1 - u * 0.6);
    m.rotation.set(u * 2 + i, u * 3 + i * 0.7, 0);
  }

  // The one that comes out: a bright toon box with a dark check, arcing from the spout onto the plinth.
  const pick = new THREE.Group();
  const prod = new THREE.Mesh(new THREE.BoxGeometry(220, 220, 220), toon("#dddddd"));
  prod.castShadow = true;
  pick.add(prod);
  const ink = new THREE.MeshBasicMaterial({ color: "#1a1a1a" });
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(70, 26, 6), ink);
  s1.position.set(-38, -10, 112);
  s1.rotation.z = -Math.PI / 4;
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(130, 26, 6), ink);
  s2.position.set(22, 10, 112);
  s2.rotation.z = Math.PI / 3.6;
  pick.add(s1, s2);
  const o = Math.min(out, 1);
  pick.position.set(0, 450 + (310 - 450) * o + Math.sin(o * Math.PI) * 160, 400 * o);
  pick.scale.setScalar(Math.max(out, 0.001));
  pick.rotation.y = (1 - o) * 1.2 - 0.25;
  scene.add(pick);

  // The watcher: looks up at the stream, then takes a few steps toward the one that came out and looks down at it.
  const step = k01(f, big, big + dur * 0.25);
  const ph = step * 8;
  const k = 1.25;
  const guy = hooded({ pose: step > 0 && step < 1 ? walk(ph) : STAND, headDown: -25 + 40 * o });
  guy.scale.setScalar(k);
  guy.position.set(-1050 + walkRate() * k * ph, 0, 450);
  scene.add(guy);

  // One slow glide across the hall; the tall canvas stands further back so the funnel and the figure both fit.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [-900, 1500 * back, 4300 * back], [350, 1250 * back, 3700 * back], [-200, 1050, 100]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

