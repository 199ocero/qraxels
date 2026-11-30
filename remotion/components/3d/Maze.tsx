// @ts-nocheck: written by scripts/convert-3d.ts from the flat Maze.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, tall, mix, STAND, VICTORY, pop } from "./kit.ts";

// A dot finds its way through a maze, top-down: the hooded walker threads the same maze along the same route,
// a pale trail growing behind, until they reach the pulsing goal in the far corner and it pops.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const N = 7, C = 600, X0 = -(N * C) / 2, WH = 280;
  const end = Math.min(Math.max(hit ?? dur * 0.85, dur * 0.3), dur * 0.9);

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The ground and the maze's base plate.
  const floor = add(new THREE.PlaneGeometry(14000, 14000), stone("#262626", "concrete", 12), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  const plate = add(new THREE.PlaneGeometry(N * C, N * C), stone("#3a3a3a", "concrete", 6), 0, 2, 0);
  plate.rotation.x = -Math.PI / 2;

  // Outer border.
  const bMat = stone("#777777");
  const W = N * C + 70;
  add(new THREE.BoxGeometry(W, WH + 40, 70), bMat, 0, (WH + 40) / 2, X0);
  add(new THREE.BoxGeometry(W, WH + 40, 70), bMat, 0, (WH + 40) / 2, -X0);
  add(new THREE.BoxGeometry(70, WH + 40, W), bMat, X0, (WH + 40) / 2, 0);
  add(new THREE.BoxGeometry(70, WH + 40, W), bMat, -X0, (WH + 40) / 2, 0);

  // Inner walls, the same formula as the flat picture: dir 0 = right wall, 1 = bottom wall.
  const wMat = stone("#555555");
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const h = (r * 7 + c * 13 + r * c) % 5;
    if (c < N - 1 && h < 2 && r !== 3)
      add(new THREE.BoxGeometry(50, WH, C + 50), wMat, X0 + (c + 1) * C, WH / 2, X0 + r * C + C / 2);
    if (r < N - 1 && h === 3 && c !== 0 && c !== N - 1)
      add(new THREE.BoxGeometry(C + 50, WH, 50), wMat, X0 + c * C + C / 2, WH / 2, X0 + (r + 1) * C);
  }

  // The route, walked over time; the trail is what's been walked so far.
  const route = [[0, 0], [0, 3], [3, 3], [3, 1], [6, 1], [6, 6]];
  const segs = route.slice(1).map((q, i) => Math.abs(q[0] - route[i][0]) + Math.abs(q[1] - route[i][1]));
  const total = segs.reduce((a, b) => a + b, 0);
  const walked = k01(f, 4, end) * total;
  let left = walked;
  const trail = [route[0]];
  let dir = [0, 1];
  for (let i = 0; i < segs.length && left > 0; i++) {
    const u = Math.min(1, left / segs[i]);
    const a = route[i], b = route[i + 1];
    trail.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
    dir = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
    left -= segs[i];
  }
  const px = (q) => [X0 + q[0] * C + C / 2, X0 + q[1] * C + C / 2];

  const tMat = stone("#bbbbbb");
  for (let i = 1; i < trail.length; i++) {
    const [ax, az] = px(trail[i - 1]), [bx, bz] = px(trail[i]);
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1) continue;
    const horiz = Math.abs(bx - ax) > Math.abs(bz - az);
    add(new THREE.BoxGeometry(horiz ? len + 90 : 90, 8, horiz ? 90 : len + 90), tMat, (ax + bx) / 2, 6, (az + bz) / 2);
  }

  // The goal: a pad and a beacon that pulse, then pop when the walker arrives.
  const arrived = k01(f, end, end + 18, pop);
  const [gx, gz] = px([6, 6]);
  const gMat = toon("#ffffff");
  const pad = add(new THREE.BoxGeometry(C - 140, 10, C - 140), gMat, gx, 7, gz);
  const pulse = 1 + 0.12 * Math.sin(f / 4);
  pad.scale.set(pulse, 1, pulse);
  const beacon = add(new THREE.BoxGeometry(170, 170, 170), gMat, gx, 900 + 40 * Math.sin(f / 10) + 150 * arrived, gz);
  beacon.scale.setScalar(pulse + 0.6 * arrived);
  beacon.rotation.set(0.6, f * 0.03, 0.6);

  // The walker: feet planted with walkRate, facing the way they go.
  const sc = 1.5;
  const ph = (walked * C) / (walkRate() * sc);
  const moving = walked < total - 0.001;
  const guy = hooded({ pose: moving ? walk(ph) : mix(STAND, VICTORY, k01(f, end, end + 20)) });
  guy.scale.setScalar(sc);
  const [hx, hz] = px(trail[trail.length - 1]);
  guy.position.set(hx, moving ? 0 : 10, hz);
  guy.rotation.y = moving ? Math.atan2(-dir[1], dir[0]) : -Math.PI / 2;
  scene.add(guy);

  // One slow high glide; the narrow canvas stands back and drifts after the walker.
  const tl = tall(t);
  const follow = tl ? 0.6 : 0.2;
  const tx = hx * follow, tz = hz * follow;
  const back = tl ? 1.15 : 1;
  const camera = dolly(
    f, dur,
    [tx - 900 * back, 4300 * back, tz + 3900 * back],
    [tx - 250 * back, 3800 * back, tz + 3400 * back],
    [tx, 0, tz + 150],
    40,
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

