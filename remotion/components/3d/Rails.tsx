// @ts-nocheck: written by scripts/convert-3d.ts from the flat Rails.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, walk, STAND, k01, tall } from "./kit.ts";

// A railway is laid: ties go down, rails go on, spikes are hammered in, and the line runs on.
// A gravel bed runs into the haze. One tie after another drops onto it from the stack at the far end.
// The bright rails creep along behind the ties, and the worker hammers spikes at the end of the rails,
// then steps on to the next tie. The camera follows the head of the line.

const N = 14;
const GAP = 260;
const X0 = -1700;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const back = tall(t) ? 1.35 : 1;
  const k = k01(f, 0, dur * 0.85);
  const m = 2 + k * (N - 2); // ties laid so far, continuous
  const scene = new THREE.Scene();

  // The ground and the gravel bed, graded all the way to the end from the first frame.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#3a3a3a", "concrete", 14));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const bedLen = N * GAP + 1600;
  scene.add(box(bedLen, 50, 1000, stone("#262626", "concrete", 12), X0 - 400 + bedLen / 2, 25, 0));

  // Ties: each one drops onto the bed in turn.
  const wood = stone("#555555", "wood", 2);
  for (let i = 0; i < N; i++) {
    const u = clamp01(m - i);
    if (u <= 0) continue;
    const tie = box(130, 40, 760, wood, X0 + i * GAP, 70 + (1 - u) * (1 - u) * 320, 0);
    tie.rotation.z = (1 - u) * 0.25;
    scene.add(tie);
  }

  // The stack of ties waiting at the far end; it gets lower as they're laid.
  const layers = Math.ceil((N - m) / 2);
  for (let j = 0; j < layers; j++) {
    scene.add(box(300, 40, 760, wood, X0 + N * GAP + 450, 70 + j * 44, 0));
  }

  // Rails: the one bright thing, reaching along behind the ties.
  const railEnd = X0 + (m - 1) * GAP + 40;
  const railStart = X0 - 400;
  const steel = toon("#ffffff");
  for (const z of [-230, 230]) {
    scene.add(box(railEnd - railStart, 50, 44, steel, (railStart + railEnd) / 2, 115, z));
  }

  // Spikes beside each rail on every tie the rails cover. The newest ones are driven down by the hammer.
  const base = Math.floor(m - 1);
  const swing = Math.sin(((f % 16) / 16) * Math.PI);
  const spikeMat = stone("#999999", "metal");
  for (let i = 0; i <= base; i++) {
    const sink = i === base && k < 1 ? 18 * swing : 0;
    for (const z of [-272, -188, 188, 272]) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 34, 8), spikeMat);
      sp.position.set(X0 + i * GAP + (z > 0 ? 30 : -30), 104 + sink, z);
      sp.castShadow = true;
      scene.add(sp);
    }
  }

  // The worker hammers at the end of the rails, then steps along to the next tie.
  const fr = m - 1 - base;
  const q = clamp01((fr - 0.75) / 0.25);
  const mv = q * q * (3 - 2 * q);
  const moving = q > 0 && q < 1 && k < 1;
  const pose = moving ? walk(f * 0.2) : { ...STAND, t: 30, rs: 90 + 80 * swing, re: 100 + 80 * swing };
  const guy = hooded({ pose, headDown: 15 });
  guy.position.set(X0 + (base + mv) * GAP + 60, 50, 480);
  guy.rotation.y = (Math.PI / 2) * (1 - Math.sin(q * Math.PI) * (k < 1 ? 1 : 0));
  scene.add(guy);

  // The camera follows the head of the line from behind and to the side, so the track runs off into the haze.
  const cx = X0 + (m - 1) * GAP;
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 30000);
  camera.position.set(cx - 1500 * back, 150 + 600 * back, 1100 * back);
  camera.lookAt(cx + 300, 180, 120);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

