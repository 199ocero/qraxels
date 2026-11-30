// @ts-nocheck: written by scripts/convert-3d.ts from the flat CentralBank.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, bank, stone, toon, label3d, dolly, walk, walkRate, STAND, k01, tall } from "./kit.ts";

// A columned central bank; behind it, the rate line steps up and up.
// The hooded figure walks up to the bank's steps and stops, looking up, while a bright staircase line climbs over the roof.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // A wide ground under the set so the world never ends at the frame's edge.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#262626", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  floor.receiveShadow = true;
  scene.add(floor);

  const b = bank();
  scene.add(b);
  const { steps, sign } = b.userData.at;

  // The rate line as a staircase: flat, then a step up, four times, standing just behind the roof.
  const n = 4;
  const zLine = sign.z - 500;
  const X = (i) => -1700 + i * 850;
  const Y = (i) => sign.y + 300 + i * 190;
  const pts = [[X(0), Y(0)]];
  for (let i = 1; i <= n; i++) {
    pts.push([X(i), Y(i - 1)]);
    pts.push([X(i), Y(i)]);
  }
  const segs = pts.length - 1;
  const k = k01(f, dur * 0.1, dur * 0.85);
  const shown = k * segs;
  const lineMat = toon("#ffffff");
  const bar = (a, c) => {
    const dx = c[0] - a[0];
    const dy = c[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + 70, 70, 70), lineMat);
    m.position.set((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, zLine);
    m.rotation.z = Math.atan2(dy, dx);
    m.castShadow = true;
    scene.add(m);
  };
  const i0 = Math.min(segs - 1, Math.floor(shown));
  const fr = shown - i0;
  for (let i = 0; i < i0; i++) bar(pts[i], pts[i + 1]);
  const tip = shown >= segs
    ? pts[segs]
    : [pts[i0][0] + (pts[i0 + 1][0] - pts[i0][0]) * fr, pts[i0][1] + (pts[i0 + 1][1] - pts[i0][1]) * fr];
  bar(pts[i0], tip);

  // The bright dot at the line's tip, with the % riding beside it.
  const dot = new THREE.Mesh(new THREE.SphereGeometry(110, 24, 16), lineMat);
  dot.position.set(tip[0], tip[1], zLine);
  dot.castShadow = true;
  scene.add(dot);
  const pct = label3d("%", 220, "#ffffff");
  pct.position.set(tip[0] + 260, tip[1] + 120, zLine);
  scene.add(pct);

  // The figure walks in toward the steps, then stops and looks up at the climbing line.
  const sc = 1.4;
  const go = k01(f, 0, dur * 0.4);
  const ph = go * 14;
  const guy = hooded({
    pose: go < 1 ? walk(ph) : STAND,
    headDown: -25 * k01(f, dur * 0.4, dur * 0.55),
  });
  guy.scale.setScalar(sc);
  guy.position.set(steps.x - 1100 + walkRate() * sc * ph, 0, steps.z + 650);
  guy.rotation.y = -0.35 * k01(f, dur * 0.4, dur * 0.6);
  scene.add(guy);

  // One slow glide in; the tall canvas stands further back and higher so the roof line and the figure both fit.
  const back = tall(t) ? 1.6 : 1;
  const ty = sign.y * 0.75;
  const camera = dolly(
    f,
    dur,
    [-1100, ty + 300 * back, steps.z + 5200 * back],
    [-400, ty + 150 * back, steps.z + 4300 * back],
    [0, ty, steps.z - 200],
    42,
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

