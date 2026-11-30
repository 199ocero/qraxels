// @ts-nocheck: written by scripts/convert-3d.ts from the flat DriveThru.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, street, hooded, stone, dolly, STAND, k01, cyc, tickAt, tall } from "./kit.ts";

// A drive-thru window glows; cars keep rolling up and the line stretches back.
// Staged on a street: the booth stands on the far kerb with its window lit, the first car waits at it,
// and three more cars roll in one by one behind it while the hooded figure watches from the pavement.
const settle = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) };

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

// A plain car facing -x (toward the window); spin turns the wheels as it rolls.
function car(x, z, lit, spin) {
  const g = new THREE.Group();
  const paint = stone(lit ? "#777777" : "#3a3a3a", "metal");
  g.add(box(1300, 280, 640, paint, 0, 250, 0));
  g.add(box(720, 250, 600, paint, 80, 515, 0));
  g.add(box(740, 150, 612, stone("#1a1a1a", "metal"), 80, 530, 0));
  const tyre = stone("#1a1a1a", "asphalt");
  [-430, 430].forEach((wx) => [-320, 320].forEach((wz) => {
    const wheel = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(115, 115, 90, 20), tyre);
    m.rotation.x = Math.PI / 2;
    m.castShadow = true;
    wheel.add(m);
    wheel.add(box(120, 30, 96, stone("#999999", "metal"), 0, 0, 0));
    wheel.position.set(wx, 115, wz);
    wheel.rotation.z = spin;
    g.add(wheel);
  }));
  g.position.set(x, 0, z);
  return g;
}

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const road = street(12000);
  scene.add(road);
  const R = road.userData.at.road;
  const near = road.userData.at.near;
  const lane = R.z - 150;
  const bx = R.x - 600;
  const bz = lane - 900;

  // The booth: walls, a canopy roof, and the one lit window facing the lane.
  const wall = stone("#262626", "concrete", 2);
  scene.add(box(1100, 1150, 900, wall, bx, 575, bz));
  scene.add(box(1400, 90, 1300, stone("#3a3a3a", "metal"), bx, 1200, bz + 150));
  scene.add(box(1500, 60, 1400, stone("#1a1a1a", "metal"), bx, 1140, bz + 150));
  scene.add(box(520, 380, 30, new THREE.MeshBasicMaterial({ color: "#ffffff" }), bx, 720, bz + 455));
  scene.add(box(600, 30, 140, stone("#555555", "metal"), bx, 515, bz + 500));

  // The menu board on its post, behind the window.
  scene.add(box(50, 900, 50, stone("#777777", "metal"), bx + 1100, 450, bz + 300));
  scene.add(box(520, 420, 60, stone("#262626", "metal"), bx + 1100, 1050, bz + 300));
  scene.add(box(440, 340, 70, stone("#3a3a3a", "metal"), bx + 1100, 1050, bz + 300));

  // The line: two cars already waiting, three roll in on even beats.
  const n = 5;
  for (let i = 0; i < n; i++) {
    const slot = bx + i * 1550;
    const at = i < 2 ? -1 : tickAt(i - 2, n - 2, dur);
    const u = at < 0 ? 1 : k01(f, at - 30, at, settle);
    if (u <= 0) continue;
    const off = (1 - u) * 2600;
    scene.add(car(slot + off, lane, i === 0, off / 115));
    // Exhaust puffs drift up from the tailpipe the whole time.
    for (let k = 0; k < 3; k++) {
      const c = cyc(f, 45, i * 11 + k * 15);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(40 + c * 60, 10, 8), stone("#555555", "fabric"));
      puff.position.set(slot + off + 700 + c * 180, 120 + c * 260, lane + 200 - c * 60);
      puff.scale.setScalar(1 - c * 0.6);
      scene.add(puff);
    }
  }

  // The hooded figure on the near pavement, watching the line grow.
  const guy = hooded({ pose: STAND, headDown: 4 + 6 * Math.sin(f * 0.05) });
  guy.scale.setScalar(1.3);
  guy.position.set(bx - 700, 0, Math.max(near.z, lane + 900));
  guy.rotation.y = -0.45;
  scene.add(guy);

  // A slow glide past the booth, looking down the line as it stretches back into the haze.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(
    f,
    dur,
    [bx - 2200 * back, 900 * back, lane + 3400 * back],
    [bx - 1500 * back, 1050 * back, lane + 2900 * back],
    [bx + 1500, 450, lane - 200]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

