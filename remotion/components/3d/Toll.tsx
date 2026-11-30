// @ts-nocheck: written by scripts/convert-3d.ts from the flat Toll.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, label3d, dolly, k01, tall, STAND, mix, pop } from "./kit.ts";

// A container truck stops at a toll gate; coins walk off the buyer's stack into the booth before the bar lifts.
const settle = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) };
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const road = street(9000);
  scene.add(road);
  const { road: R, near: N } = road.userData.at;
  const gx = R.x;
  const side = Math.sign(R.z - N.z) || -1;

  // Beats: roll in, pay, the bar lifts on the hit, drive off.
  const H = Math.min(Math.max(hit ?? dur * 0.5, dur * 0.45), dur * 0.75);
  const roll = k01(f, 0, dur * 0.25, settle);
  const payA = dur * 0.28, payB = H - dur * 0.03;
  const pay = k01(f, payA, payB);
  const lift = k01(f, H, H + dur * 0.1, pop);
  const go2 = k01(f, H + dur * 0.1, dur * 0.95);

  // The truck: cab in front (+x), a ribbed container behind, wheels that turn with the distance.
  const dist = roll * 2050 + go2 * 3800;
  const truck = new THREE.Group();
  truck.position.set(gx - 2200 + dist, 0, R.z);
  const dark = stone("#1a1a1a", "metal");
  truck.add(box(450, 400, 380, stone("#777777", "metal"), -225, 280, 0));
  truck.add(box(30, 160, 300, stone("#999999", "metal"), 0, 380, 0));
  truck.add(box(1300, 520, 400, stone("#555555", "metal"), -1150, 340, 0));
  [-1400, -1150, -900, -650].forEach((x) => truck.add(box(24, 500, 410, stone("#777777", "metal"), x, 340, 0)));
  [-130, -650, -1600].forEach((x) =>
    [-190, 190].forEach((z) => {
      const g = new THREE.CylinderGeometry(78, 78, 60, 20);
      g.rotateX(Math.PI / 2);
      const wh = new THREE.Mesh(g, dark);
      wh.position.set(x, 78, z);
      wh.rotation.z = -dist / 78;
      wh.castShadow = true;
      truck.add(wh);
    })
  );
  scene.add(truck);

  // The booth on the near pavement, a lit hatch on the buyer's side, TARIFF on top.
  const bx = gx + 260;
  scene.add(box(340, 700, 340, stone("#3a3a3a"), bx, 350, N.z));
  scene.add(box(420, 40, 420, stone("#555555"), bx, 720, N.z));
  scene.add(box(10, 160, 200, new THREE.MeshBasicMaterial({ color: "#ffffff" }), bx + 172, 430, N.z));
  const sign = label3d("TARIFF", 90, "#dddddd");
  sign.position.set(bx, 800, N.z);
  scene.add(sign);

  // The barrier: a striped arm across the road, swinging up about its post.
  scene.add(box(50, 330, 50, stone("#555555", "metal"), gx, 165, N.z));
  const arm = new THREE.Group();
  arm.position.set(gx, 330, N.z);
  const L = Math.min(Math.max(Math.abs(R.z - N.z) * 1.7 + 300, 800), 1500);
  for (let i = 0; i < 6; i++) arm.add(box(40, 40, L / 6, stone(i % 2 ? "#262626" : "#dddddd", "metal"), 0, 0, side * (i + 0.5) * (L / 6)));
  arm.rotation.x = -side * lift * 1.4;
  scene.add(arm);

  // The buyer's coin stack on a crate: three of six coins hop into the hatch, one at a time.
  const sx = gx + 600, sz = N.z + 60;
  scene.add(box(200, 160, 200, stone("#555555", "wood"), sx, 80, sz));
  const coinMat = toon("#dddddd");
  const coin = (x, y, z) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(70, 70, 26, 24), coinMat);
    c.position.set(x, y, z);
    c.castShadow = true;
    scene.add(c);
  };
  const left = 6 - Math.floor(pay * 3);
  for (let i = 0; i < left; i++) coin(sx, 173 + i * 30, sz);
  if (pay > 0 && pay < 1) {
    const u = (pay * 3) % 1;
    const y0 = 173 + left * 30;
    coin(sx + (bx + 180 - sx) * u, y0 + (430 - y0) * u + Math.sin(u * Math.PI) * 300, sz + (N.z - sz) * u);
  }

  // The buyer stands by the stack, reaching toward it while paying, head bowed.
  const reach = k01(f, payA, payA + 10) * (1 - k01(f, payB, payB + 10));
  const guy = hooded({ pose: mix(STAND, { ...STAND, t: 10, rs: 70, re: 85 }, reach), headDown: 10 });
  guy.scale.setScalar(1.3);
  guy.position.set(gx + 900, 0, N.z + 150);
  guy.rotation.y = Math.PI + 0.4;
  scene.add(guy);

  // A slow glide in from the front-right; the tall canvas stands further back.
  const b = tall(t) ? 1.45 : 1;
  const tz = (N.z + R.z) / 2;
  const camera = dolly(
    f, dur,
    [gx + 150 + 1350 * b, 1000 * b, tz + 3400 * b],
    [gx + 150 + 800 * b, 800 * b, tz + 2800 * b],
    [gx + 150, 380, tz]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

import { stone, toon } from "./kit.ts";

