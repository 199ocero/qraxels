// @ts-nocheck: written by scripts/convert-3d.ts from the flat Pie.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, walk, walkRate, mix, STAND, k01, pop, tall } from "./kit.ts";

// A pie chart fills slice by slice; the last slice pops out.
// A giant pie stands on a plinth in a dim hall; its slices sweep in one by one while the hooded guy walks up,
// then on the hit the last slice slides out, lifts and turns bright, and he points at it. The camera glides across.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const isTall = tall(t);
  const scene = new THREE.Scene();

  // The place: a dark concrete floor and a back wall.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(9000, 40, 9000), stone("#262626", "concrete", 10));
  floor.position.y = -20;
  scene.add(floor);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(9000, 2200, 80), stone("#1a1a1a", "concrete", 8));
  wall.position.set(0, 1100, -2600);
  scene.add(wall);

  // The plinth the pie stands on, and a dashed ring of tiles around it (the original's dashed outline).
  const R = 900;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 80, R + 110, 60, 64), stone("#3a3a3a", "concrete", 3));
  base.position.y = 30;
  scene.add(base);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(110, 8, 28), stone("#777777", "metal"));
    dash.position.set(Math.sin(a) * (R + 230), 4, Math.cos(a) * (R + 230));
    dash.rotation.y = a + Math.PI / 2;
    scene.add(dash);
  }

  // Timing: the fill sweeps in before the hit; on the hit the last slice pops out.
  const popAt = Math.max(30, hit ?? dur * 0.5);
  const fill = k01(f, 0, popAt - 6);
  const out = k01(f, popAt, popAt + dur * 0.12, pop);
  const lift = k01(f, popAt, popAt + dur * 0.18);

  // Slices: same cuts as the flat picture; the last one's middle faces the camera's right.
  const cuts = [0, 0.4, 0.65, 0.85, 1];
  const off = Math.PI / 4 - 0.925 * Math.PI * 2;
  const H = 150;
  const greys = ["#3a3a3a", "#555555", "#777777"];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a0 = cuts[i];
    const a1 = Math.min(cuts[i + 1], fill);
    if (a1 - a0 <= 0.002) continue;
    const last = i === cuts.length - 2;
    const geo = new THREE.CylinderGeometry(R, R, H, 64, 1, false, a0 * Math.PI * 2 + off, (a1 - a0) * Math.PI * 2);
    const mat = last ? toon(out > 0.02 ? "#ffffff" : "#999999") : stone(greys[i], "concrete", 2);
    const slice = new THREE.Mesh(geo, mat);
    const mid = ((a0 + cuts[i + 1]) / 2) * Math.PI * 2 + off;
    const push = last ? 260 * out : 0;
    slice.position.set(Math.sin(mid) * push, 60 + H / 2 + (last ? 90 * lift : 0), Math.cos(mid) * push);
    scene.add(slice);
  }

  // The popped share, written above the slice once it is out.
  const lastMid = 0.925 * Math.PI * 2 + off;
  if (out > 0.02) {
    const tag = label3d("15%", 200, "#ffffff");
    tag.scale.setScalar(Math.max(0.01, out));
    tag.position.set(Math.sin(lastMid) * (R * 0.55 + 260), 420 + 120 * lift, Math.cos(lastMid) * (R * 0.55 + 260));
    scene.add(tag);
  }

  // The guy walks up during the fill, stops, and points at the slice as it pops.
  const sc = isTall ? 1.6 : 1.35;
  const dist = 480;
  const go = k01(f, 0, popAt * 0.8);
  const ph = (go * dist) / (walkRate() * sc);
  const point = k01(f, popAt, popAt + 20);
  const pose = go < 1 ? walk(ph) : mix(STAND, { ...STAND, rs: 105, re: 115, t: 5 }, point);
  const guy = hooded({ pose, headDown: -10 * point });
  guy.scale.setScalar(sc);
  const gx = isTall ? -1150 : -1850;
  const gz = isTall ? 1250 : 350;
  guy.position.set(gx + go * dist, 0, gz);
  guy.rotation.y = -0.35 * point;
  scene.add(guy);

  // One slow glide across; the tall canvas stands further back and higher.
  const b = isTall ? 1.8 : 1;
  const camera = isTall
    ? dolly(f, dur, [-700, 1900 * b, 3600 * b], [200, 1750 * b, 3200 * b], [-150, 150, 300])
    : dolly(f, dur, [-1100, 1700, 3700], [200, 1450, 3100], [-400, 200, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

