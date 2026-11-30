// @ts-nocheck: written by scripts/convert-3d.ts from the flat Hurdles.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, run, VICTORY, tall } from "./kit.ts";

// Sprinting and clearing hurdle after hurdle: the hooded runner sprints down a stadium lane, the hurdles
// keep coming and they leap each one; one leap peaks right on the hit, while the camera drifts along beside them.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const v = 40; // track units per frame
  const gap = 1400; // between hurdles
  const scroll = f * v;
  const hitF = hit ?? dur * 0.5;
  const phase0 = (hitF * v) % gap; // a hurdle passes under the runner exactly at the hit

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The track: dark asphalt, long lane lines, scrolling distance marks.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 6000), stone("#262626", "asphalt", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const lineMat = stone("#777777", "concrete", 4);
  [-900, -300, 300, 900].forEach((z) => box(14000, 3, 14, lineMat, 0, 1, z));
  const markMat = stone("#555555");
  for (let i = -12; i <= 12; i++) {
    const x = i * 500 - (scroll % 500);
    box(60, 3, 14, markMat, x, 2, 300);
    box(60, 3, 14, markMat, x, 2, -300);
  }

  // The stands behind the track for depth, scrolling slowly past.
  const standMat = stone("#3a3a3a", "concrete", 6);
  [0, 1, 2, 3].forEach((k) => box(16000, 120 + k * 140, 220, standMat, -((scroll * 0.6) % 800), (120 + k * 140) / 2, -1500 - k * 220));
  const seatMat = stone("#555555");
  for (let i = -8; i <= 8; i++) box(300, 30, 200, seatMat, i * 800 - ((scroll * 0.6) % 800), 470, -2160);

  // The hurdles: grey posts and feet, bright crossbars (the thing being cleared).
  const postMat = stone("#999999", "metal");
  const barMat = toon("#dddddd");
  const hh = 160;
  for (let i = -3; i <= 5; i++) {
    const x = i * gap + phase0 - (scroll % gap);
    [-170, 170].forEach((z) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, hh, 10), postMat);
      post.position.set(x, hh / 2, z);
      post.castShadow = true;
      scene.add(post);
      box(120, 10, 16, postMat, x - 40, 5, z);
    });
    box(28, 44, 380, barMat, x, hh, 0);
  }

  // The runner: sprints in place on the treadmill of the world, leaps as each hurdle arrives.
  const u = (((scroll - phase0) % gap) + gap) % gap / gap;
  const j = ((u + 0.5) % 1) - 0.5; // 0 when a hurdle is right under the runner
  const win = 0.16;
  const inAir = Math.abs(j) < win;
  const air = inAir ? Math.cos((j / win) * (Math.PI / 2)) * 280 : 0;
  const leap = { ...VICTORY, t: 25, ls: 120, le: 140, rs: -40, re: -20, lh: 80, lk: 80, rh: -40, rk: -110 };
  const guy = hooded({ pose: inAir && air > 30 ? leap : run(f * 0.38) });
  guy.position.set(0, air, 0);
  scene.add(guy);

  // One slow drift alongside the runner; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(
    f,
    dur,
    [-1100 * back, 520 * back, 2500 * back],
    [700 * back, 420 * back, 2150 * back],
    [250, 380, 0],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

