// @ts-nocheck: written by scripts/convert-3d.ts from the flat Qanat.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, STAND, mix, k01, cyc, tall } from "./kit.ts";

// A qanat in cutaway: under the sloping hills a long, gently falling tunnel carries groundwater down to the village,
// with shafts dotting the surface above it. The water creeps along the tunnel and reaches the village on the hit,
// then fills the village basin while the villager leans in to draw it. The camera follows the water downhill.
const XL = -2200, X1 = 1300;
const g = (x) => 220 + ((X1 - x) / (X1 - XL)) * 1000; // ground surface over the tunnel
const tun = (x) => 80 + ((X1 - x) / (X1 - XL)) * 300; // tunnel centre line
const HALF = 55;

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const land = hit ?? dur * 0.5;
  const flow = k01(f, 0, land);
  const fill = k01(f, land, land + dur * 0.3);
  const lean = k01(f, land + 10, land + 40);
  const scene = new THREE.Scene();
  const water = toon("#ffffff");
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const slab = (pts, mat) => {
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const m = add(new THREE.ExtrudeGeometry(shape, { depth: 1200, bevelEnabled: false }), mat, 0, 0, -1200);
    return m;
  };

  // The world: a dark floor, a far hill, and the earth cut open along the tunnel.
  const earth = stone("#3a3a3a", "concrete", 6);
  box(9000, 20, 7000, stone("#262626", "concrete", 8), 400, -10, -1000);
  add(new THREE.ConeGeometry(1500, 1900, 7), stone("#3a3a3a"), -2100, 950, -2200);
  slab([[XL, tun(XL) + HALF], [X1, tun(X1) + HALF], [X1, g(X1)], [XL, g(XL)]], earth);
  slab([[XL, -400], [X1 + 60, -400], [X1 + 60, 0], [X1, 0], [X1, tun(X1) - HALF], [XL, tun(XL) - HALF]], earth);
  const ang = Math.atan2(tun(X1) - tun(XL), X1 - XL);
  const len = (X1 - XL) / Math.cos(ang);
  const back = box(len, 2 * HALF + 20, 20, stone("#000000"), (XL + X1) / 2, tun((XL + X1) / 2), -500);
  back.rotation.z = ang;

  // Groundwater under the hills where the tunnel begins: it breathes gently.
  box(900, 150, 10, stone("#555555"), -1750, tun(-1750) - HALF - 80 + Math.sin(f * 0.12) * 8, 4);

  // The shafts: dark slots up through the cut face, spoil rings on the slope.
  [-1300, -650, 0, 650].forEach((x) => {
    box(60, g(x) - tun(x) - HALF, 6, stone("#000000"), x, (g(x) + tun(x) + HALF) / 2, 3);
    add(new THREE.CylinderGeometry(70, 120, 60, 16), stone("#777777"), x, g(x) + 10, -200);
    add(new THREE.CylinderGeometry(48, 48, 66, 16), stone("#000000"), x, g(x) + 12, -200);
  });

  // The water: a bright band creeping down the tunnel floor.
  const xa = -1800, xw = xa + (X1 - xa) * flow;
  if (xw - xa > 2) {
    const m = (xa + xw) / 2;
    const band = box((xw - xa) / Math.cos(ang), 46, 300, water, m, tun(m) - HALF + 24, -150);
    band.rotation.z = ang;
  }

  // The village: a low basin at the tunnel mouth, houses behind.
  const wall = stone("#777777");
  box(500, 80, 30, wall, X1 + 300, 40, 260);
  box(500, 80, 30, wall, X1 + 300, 40, -260);
  box(30, 80, 550, wall, X1 + 550, 40, 0);
  box(470, 12 + fill * 50, 490, water, X1 + 300, 6 + fill * 25, 0);
  if (flow >= 1) {
    for (let i = 0; i < 3; i++) {
      const u = cyc(f, 45, i * 15);
      const ring = add(new THREE.TorusGeometry(40 + u * 160, 6, 6, 32), water, X1 + 300, 14 + fill * 50, 0);
      ring.rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 5; i++) {
      const u = cyc(f, 20, i * 4);
      add(new THREE.SphereGeometry(14, 10, 8), water, X1 + 20 + u * 140, tun(X1) - 20 - u * u * 60, -60 + i * 40);
    }
  }
  [[2400, -700, 700], [3100, -500, 900], [2700, -1500, 800]].forEach(([x, z, h]) => {
    box(700, h, 600, stone("#555555"), x, h / 2, z);
    const roof = add(new THREE.ConeGeometry(560, 300, 4), stone("#3a3a3a"), x, h + 150, z);
    roof.rotation.y = Math.PI / 4;
  });

  // The villager by the basin; leans in to draw water once it arrives.
  const guy = hooded({ pose: mix(STAND, { ...STAND, t: 35, ls: 55, le: 75, rs: 60, re: 80 }, lean), headDown: 10 + lean * 15 });
  guy.scale.setScalar(1.5);
  guy.position.set(X1 + 820, 0, 330);
  guy.rotation.y = Math.PI;
  scene.add(guy);
  add(new THREE.CylinderGeometry(55, 45, 110, 16), stone("#999999", "metal"), X1 + 650, 55, 420);

  // One slow move downhill with the water; the tall canvas follows it more closely.
  const k = k01(f, 0, dur);
  const L = (a, b) => a + (b - a) * k;
  const tl = tall(t);
  const from = tl ? [-300, 900, 4300, -300, 500] : [-200, 1000, 4600, 100, 450];
  const to = tl ? [1300, 650, 3900, 1300, 350] : [400, 850, 4100, 300, 400];
  const camera = new THREE.PerspectiveCamera(tl ? 45 : 40, tl ? 1080 / 1920 : 16 / 9, 10, 30000);
  camera.position.set(L(from[0], to[0]), L(from[1], to[1]), L(from[2], to[2]));
  camera.lookAt(L(from[3], to[3]), L(from[4], to[4]), 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

