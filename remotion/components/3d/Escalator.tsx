// @ts-nocheck: written by scripts/convert-3d.ts from the flat Escalator.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, dolly, run, walk, walkRate, STAND, k01, tall } from "./kit.ts";

// Everyone rides the down escalator; you run up it.
// A mall escalator climbs from the ground floor to a mezzanine. Its steps roll downward and a
// line of grey riders stands still on them, heads bowed, carried down and off across the floor.
// The hooded character sprints up the near lane against the flow, gaining ground slowly over the
// whole scene while the camera rises and glides in.

const X0 = -1100, X1 = 1100, H = 1300, N = 12, RUN = X1 - X0;
const STEP_FRAMES = 40; // one step length every 40 frames
const SPEED = RUN / N / STEP_FRAMES; // the riders' speed along x, matching the steps
const md = (a, n) => ((a % n) + n) % n;
const lineY = (x) => H * Math.min(1, Math.max(0, (x - X0) / RUN));

function box(w, h, d, mat, x, y, z, rz = 0, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.z = rz;
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The hall: a dark floor, a back wall with strip lights, and the mezzanine block on the right.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 9000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(box(14000, 4000, 40, stone("#1a1a1a", "concrete", 8), 0, 2000, -1600));
  const lampMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  [-3200, -1200, 800, 2800].forEach((x) => scene.add(box(700, 30, 30, lampMat, x, 3000, -1570, 0, false)));
  scene.add(box(3600, H, 2000, stone("#2a2a2a", "concrete", 4), X1 + 1800, H / 2, 0));

  // The escalator: a truss along the slope, low skirts, glass sides and handrails.
  const L = Math.hypot(RUN, H), a = Math.atan2(H, RUN), c = Math.cos(a);
  scene.add(box(L + 200, 300, 660, stone("#3a3a3a", "metal"), 0, H / 2 - 270 / c, 0, a));
  const glass = new THREE.MeshStandardMaterial({ color: "#bbbbbb", transparent: true, opacity: 0.12, roughness: 0.1 });
  const skirt = stone("#555555", "metal");
  const rail = stone("#1a1a1a", "fabric");
  [-320, 320].forEach((z) => {
    scene.add(box(L, 120, 20, skirt, 0, H / 2 + 20 / c, z, a));
    scene.add(box(L, 380, 16, glass, 0, H / 2 + 260 / c, z, a, false));
    scene.add(box(L + 120, 40, 60, rail, 0, H / 2 + 450 / c, z, a));
  });
  const plate = stone("#777777", "metal");
  scene.add(box(320, 16, 640, plate, X0 - 160, 8, 0));
  scene.add(box(320, 16, 640, plate, X1 + 160, H + 8, 0));

  // The steps roll down, one step length every 40 frames, and wrap under the comb plates.
  const tread = stone("#555555", "metal");
  const nose = stone("#999999", "metal");
  const sw = RUN / N;
  for (let i = 0; i < N; i++) {
    const k = md(i - f / STEP_FRAMES, N) / N;
    const x = X0 + RUN * k, y = H * k;
    scene.add(box(sw, 100, 600, tread, x, y - 50, 0));
    scene.add(box(18, 10, 600, nose, x - sw / 2 + 12, y + 3, 0));
  }

  // The crowd, standing still and heads bowed on the far lane, rides down at the steps' speed,
  // then walks off across the ground floor; each one comes back in off-screen on the mezzanine.
  const cycle = 8000;
  for (let i = 0; i < 5; i++) {
    const X = 4000 - md(i * 1600 + 700 + f * SPEED, cycle);
    const onEsc = X > X0 && X < X1;
    const ph = (4000 - X) / (walkRate() * 1.2);
    const guy = hooded({ pose: onEsc ? STAND : walk(ph), headDown: onEsc ? 30 : 10, color: "#777777" });
    guy.scale.setScalar(1.2);
    guy.rotation.y = Math.PI;
    guy.position.set(X, lineY(X), -130);
    scene.add(guy);
  }

  // You: sprinting up the near lane, against the flow, slowly gaining ground.
  const me = 0.2 + 0.55 * k01(f, 0, dur * 0.9);
  const mx = X0 + RUN * me;
  const hero = hooded({ pose: { ...run(f * 0.32), t: 25 } });
  hero.scale.setScalar(1.35);
  hero.position.set(mx, lineY(mx), 140);
  scene.add(hero);

  // One slow rise and glide in from the lower left; the tall canvas stands further back.
  const b = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [-1900, 1500 * b, 3700 * b], [-700, 1800 * b, 3200 * b], [150, 900, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

