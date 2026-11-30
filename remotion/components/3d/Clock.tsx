// @ts-nocheck: written by scripts/convert-3d.ts from the flat Clock.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, street, hooded, stone, toon, label3d, dolly, walk, walkRate, k01, tall } from "./kit.ts";

// Time is running out: a tall street clock towers over the pavement, its pendulum swinging and its hands spinning,
// hour and minute hands meeting at 12 on the hit (the clock jolts), while the hooded figure keeps walking past, head down.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const H = hit ?? dur * 0.5;
  const scene = new THREE.Scene();
  const road = street();
  scene.add(road);
  const { near, far } = road.userData.at;

  const add = (geo, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    (parent ?? scene).add(m);
    return m;
  };

  // The clock: a tall dark case on the far pavement, round face up top, pendulum below.
  const clock = new THREE.Group();
  clock.position.set(0, 0, far.z);
  const bump = Math.sin(k01(f, H, H + 18) * Math.PI) * 0.05;
  clock.scale.setScalar(1 + bump);
  scene.add(clock);
  const wood = stone("#2a2a2a", "wood", 2);
  add(new THREE.BoxGeometry(1240, 2000, 300), wood, 0, 1000, 0, clock);
  add(new THREE.BoxGeometry(1400, 80, 380), stone("#3a3a3a"), 0, 40, 0, clock);
  add(new THREE.BoxGeometry(1400, 80, 380), stone("#3a3a3a"), 0, 2040, 0, clock);
  add(new THREE.BoxGeometry(700, 760, 40), stone("#1a1a1a"), 0, 560, 160, clock);

  const R = 480;
  const cy = 1450;
  const fz = 170;
  const face = add(new THREE.CylinderGeometry(R, R, 40, 64), stone("#1a1a1a"), 0, cy, fz, clock);
  face.rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(R, 34, 16, 64), stone("#999999", "metal"), 0, cy, fz + 20, clock);

  // Hour ticks, the quarters longer and bolder.
  const tickMat = stone("#bbbbbb");
  for (let i = 0; i < 12; i++) {
    const big = i % 3 === 0;
    const a = i * 30 * (Math.PI / 180);
    const len = big ? 90 : 50;
    const rr = R - 50 - len / 2;
    const m = add(new THREE.BoxGeometry(big ? 26 : 14, len, 14), tickMat, Math.sin(a) * rr, cy + Math.cos(a) * rr, fz + 26, clock);
    m.rotation.z = -a;
  }
  const twelve = label3d("12", 110, "#bbbbbb");
  twelve.position.set(0, cy + R - 230, fz + 26);
  clock.add(twelve);

  // Hands: hour and minute meet at 12 on the hit; the second hand ticks.
  const handMat = toon("#ffffff");
  const hand = (deg, len, wdt, z) => {
    const g = new THREE.Group();
    g.position.set(0, cy, fz + z);
    g.rotation.z = -deg * (Math.PI / 180);
    add(new THREE.BoxGeometry(wdt, len + 40, 14), handMat, 0, len / 2 - 20, 0, g);
    clock.add(g);
  };
  const hourDeg = 300 + 60 * (f / Math.max(1, H));
  hand(hourDeg, 260, 40, 40);
  hand(hourDeg * 12, 390, 26, 58);
  hand(Math.floor(f / 5) * 30, 410, 10, 74);
  add(new THREE.SphereGeometry(34, 20, 16), handMat, 0, cy, fz + 80, clock);

  // Pendulum swinging below the face.
  const pend = new THREE.Group();
  pend.position.set(0, cy - R - 20, 200);
  pend.rotation.z = Math.sin(f / 10) * 0.35;
  add(new THREE.CylinderGeometry(9, 9, 560, 10), stone("#999999", "metal"), 0, -280, 0, pend);
  const bob = add(new THREE.CylinderGeometry(80, 80, 24, 32), stone("#dddddd", "metal"), 0, -580, 0, pend);
  bob.rotation.x = Math.PI / 2;
  clock.add(pend);

  // The figure keeps walking along the near pavement, head down; walkRate keeps the feet planted.
  const sc = 1.3;
  const rate = walkRate(0.9) * sc;
  const sp = Math.min(0.12, 2400 / (rate * Math.max(1, dur)));
  const ph = f * sp;
  const guy = hooded({ pose: walk(ph, 0.9), headDown: 15 });
  guy.scale.setScalar(sc);
  guy.position.set(-1200 + rate * ph, 0, near.z);
  scene.add(guy);

  // A slow sideways glide that follows the walk and shows the depth between the figure and the clock.
  const b = tall(t) ? 1.6 : 1;
  const mid = (near.z + far.z) / 2;
  const camera = dolly(
    f,
    dur,
    [-1000, 1200 * b, near.z + 3200 * b],
    [800, 1000 * b, near.z + 2700 * b],
    [0, 950, mid],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

