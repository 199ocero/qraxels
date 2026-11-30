// @ts-nocheck: written by scripts/convert-3d.ts from the flat Valve.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, k01, tall, STAND } from "./kit.ts";

// Coins flow through a pipe; a big valve wheel turns and the flow slows to a trickle.
// In a dim pump room, coins roll along an open steel channel through a valve housing. The hooded worker
// cranks the big wheel on top (the one bright thing); as it turns the coins slow and thin out to a trickle,
// the slowdown landing on `hit`. The camera glides slowly across the channel.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const a = Math.max(0, h - dur * 0.3);
  const b = Math.min(dur * 0.85, h + dur * 0.2);
  const turnAt = (g) => k01(g, a, b);
  const turn = turnAt(f);
  const flow = 1 - turn * 0.85;

  // Coins travel at a speed that falls with the flow: position is the running sum of the speed.
  let dist = 0;
  for (let g = 0; g < f; g++) dist += 26 * (1 - 0.85 * turnAt(g));

  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The room: a concrete floor, a back wall and a few tall pipes in the haze.
  add(new THREE.BoxGeometry(9000, 20, 7000), stone("#262626", "concrete", 10), 0, -10, 0);
  add(new THREE.BoxGeometry(9000, 2600, 60), stone("#1a1a1a", "concrete", 8), 0, 1300, -1600);
  const steel = stone("#555555", "metal");
  [-2200, -1500, 1700, 2400].forEach((x, i) => add(new THREE.CylinderGeometry(90, 90, 2600, 20), stone("#3a3a3a", "metal"), x, 1300, -1300 + (i % 2) * 200));

  // The channel: a floor and two walls on stands (the front wall low so the coins show).
  const L = 2800;
  add(new THREE.BoxGeometry(L, 40, 300), steel, 0, 240, 0);
  add(new THREE.BoxGeometry(L, 200, 30), steel, 0, 360, -150);
  add(new THREE.BoxGeometry(L, 70, 30), steel, 0, 295, 150);
  [-1100, -600, 600, 1100].forEach((x) => add(new THREE.BoxGeometry(80, 220, 220), stone("#3a3a3a", "metal"), x, 110, 0));
  // A bin at the end that catches the coins.
  add(new THREE.BoxGeometry(360, 300, 420), stone("#3a3a3a", "metal"), L / 2 + 180, 150, 0);

  // The coins, rolling on edge; as the flow drops the extras shrink away until two are left.
  const coinMat = stone("#bbbbbb", "metal");
  const coinGeo = new THREE.CylinderGeometry(80, 80, 26, 28);
  const keep = Math.max(2, 8 * flow);
  for (let i = 0; i < 8; i++) {
    const x = -L / 2 + ((dist + (i * L) / 8) % L);
    const edge = Math.min(1, (x + L / 2) / 150, (L / 2 - x) / 150);
    const k = Math.max(0, Math.min(1, keep - i)) * Math.max(0, edge);
    if (k < 0.02) continue;
    const c = add(coinGeo, coinMat, x, 260 + 80 * k, 0);
    c.rotation.x = Math.PI / 2;
    c.rotation.z = -dist / 80 - i;
    c.scale.setScalar(k);
  }

  // The valve housing the coins pass through, and its stem.
  add(new THREE.BoxGeometry(320, 380, 360), stone("#555555", "metal"), 0, 370, 0);
  add(new THREE.BoxGeometry(380, 40, 400), stone("#777777", "metal"), 0, 580, 0);
  add(new THREE.CylinderGeometry(30, 30, 200, 16), stone("#999999", "metal"), 0, 680, 0);

  // The wheel: the one bright thing, turning one and a half times.
  const wheel = new THREE.Group();
  const wm = toon("#ffffff");
  const R = 230;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 26, 16, 48), wm);
  wheel.add(rim);
  [0, 60, 120].forEach((deg) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(R * 2, 26, 26), wm);
    s.rotation.z = (deg * Math.PI) / 180;
    wheel.add(s);
  });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(50, 50, 60, 20), wm);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  wheel.children.forEach((m) => (m.castShadow = true));
  wheel.position.set(0, 800, 60);
  wheel.rotation.z = -turn * Math.PI * 3;
  scene.add(wheel);

  // The worker behind the channel, reaching up to crank the rim; the arms heave while it turns.
  const busy = turn > 0 && turn < 1 ? 1 : 0;
  const ph = turn * 18;
  const heave = busy * Math.sin(ph) * 14;
  const guy = hooded({
    pose: { ...STAND, t: 12 + busy * 6, rs: 140 + heave, re: 150 + heave, ls: 135 - heave, le: 145 - heave },
    headDown: -20,
  });
  guy.scale.setScalar(1.5);
  guy.position.set(-560, 0, -330);
  scene.add(guy);

  // A slow glide across; the tall canvas stands further back so the channel and the worker both fit.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(f, dur, [-900, 1100 * back, 3400 * back], [500, 950 * back, 2900 * back], [0, 450, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

