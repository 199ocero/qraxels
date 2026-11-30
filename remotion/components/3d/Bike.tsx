// @ts-nocheck: written by scripts/convert-3d.ts from the flat Bike.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, tall } from "./kit.ts";

// Pedalling a bike up a steep hill: the hooded rider leans into the bars and grinds the pedals round,
// wheels turning, while the tilted road, its dashes and the fence posts creep past downhill;
// the camera drifts slowly along beside the climb.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const R = Math.PI / 180;
  const slope = 14;
  const v = 8; // road speed, units per frame
  const ph = f / 8; // pedal phase, as in the original
  const wrap = (x, n) => ((x % n) + n) % n;
  const scene = new THREE.Scene();

  const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  // A round tube from a to b (x, y) at depth z.
  const bar = (a, b, th, mat, z = 0) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const m = mesh(new THREE.BoxGeometry(Math.hypot(dx, dy), th, th), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
    m.rotation.z = Math.atan2(dy, dx);
    return m;
  };

  // The hill: everything rides in a group tipped up toward +x.
  const hill = new THREE.Group();
  hill.rotation.z = slope * R;
  scene.add(hill);
  hill.add(mesh(new THREE.BoxGeometry(9000, 60, 1000), stone("#3a3a3a", "asphalt", 10), 0, -30, 0));
  hill.add(mesh(new THREE.BoxGeometry(9000, 60, 3000), stone("#262626", "concrete", 10), 0, -40, -2000));
  hill.add(mesh(new THREE.BoxGeometry(9000, 60, 3000), stone("#262626", "concrete", 10), 0, -40, 2000));
  // An embankment rising behind the road.
  const bank = mesh(new THREE.BoxGeometry(9000, 500, 600), stone("#1a1a1a", "concrete", 8), 0, 120, -1100);
  bank.rotation.x = -0.35;
  hill.add(bank);

  // Road dashes and fence posts scroll downhill: the climb.
  const dashMat = stone("#bbbbbb", "concrete", 1);
  for (let i = 0; i < 16; i++) {
    const x = wrap(i * 500 - f * v, 8000) - 4000;
    hill.add(mesh(new THREE.BoxGeometry(240, 6, 30), dashMat, x, 3, 320));
  }
  const postMat = stone("#555555", "wood", 1);
  for (let i = 0; i < 18; i++) {
    const x = wrap(i * 420 - f * v, 7560) - 3780;
    hill.add(mesh(new THREE.BoxGeometry(30, 220, 30), postMat, x, 110, -560));
  }
  hill.add(mesh(new THREE.BoxGeometry(9000, 18, 14), postMat, 0, 190, -560));

  // The bike: the one bright thing.
  const bike = new THREE.Group();
  hill.add(bike);
  const frameMat = toon("#dddddd");
  const tyreMat = stone("#1a1a1a", "fabric", 1);
  const spokeMat = stone("#999999", "metal", 1);
  const Rw = 95;
  const rear = [-170, Rw], front = [170, Rw], crank = [-20, Rw];
  const seat = [-95, 250], head = [120, 250], bars = [105, 300];
  [rear, front].forEach((c) => {
    bike.add(mesh(new THREE.TorusGeometry(Rw, 10, 10, 40), tyreMat, c[0], c[1], 0));
    const spokes = new THREE.Group();
    spokes.position.set(c[0], c[1], 0);
    spokes.rotation.z = -(f * v) / Rw;
    [0, 60, 120].forEach((a) => {
      const s = mesh(new THREE.BoxGeometry(Rw * 2, 4, 4), spokeMat);
      s.rotation.z = a * R;
      spokes.add(s);
    });
    bike.add(spokes);
    bike.add(mesh(new THREE.CylinderGeometry(10, 10, 30, 12).rotateX(Math.PI / 2), spokeMat, c[0], c[1], 0));
  });
  [[rear, crank], [crank, seat], [seat, rear], [seat, head], [crank, head], [head, front], [head, bars]].forEach(([a, b]) => bike.add(bar(a, b, 14, frameMat)));
  bike.add(bar([seat[0] - 35, seat[1] + 12], [seat[0] + 30, seat[1] + 12], 22, frameMat));
  bike.add(mesh(new THREE.BoxGeometry(14, 14, 120), frameMat, bars[0], bars[1], 0));
  bike.add(mesh(new THREE.CylinderGeometry(24, 24, 20, 20).rotateX(Math.PI / 2), frameMat, crank[0], crank[1], 0));
  // Cranks and pedals turning.
  [0, Math.PI].forEach((o, i) => {
    const a = -ph + o;
    const end = [crank[0] + Math.cos(a) * 45, crank[1] + Math.sin(a) * 45];
    const z = i ? -26 : 26;
    bike.add(bar(crank, end, 10, spokeMat, z));
    bike.add(mesh(new THREE.BoxGeometry(40, 10, 30), spokeMat, end[0], end[1], z * 1.6));
  });

  // The rider, hips on the saddle, leaning into the bars, legs following the pedals.
  const leg = (o) => [55 + 25 * Math.sin(ph + o), 12 + 22 * Math.sin(ph + o + 1.2)];
  const [lh, lk] = leg(0);
  const [rh, rk] = leg(Math.PI);
  const guy = hooded({ pose: { ...STAND, t: 35, rs: 75, re: 60, ls: 70, le: 55, lh, lk, rh, rk }, headDown: -10 });
  guy.position.set(seat[0], seat[1] + 12 - 185, 0);
  bike.add(guy);
  // A little effort: the whole bike rocks with each stroke.
  bike.rotation.z = Math.sin(ph * 2) * 0.008;

  // A slow drift along the climb; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-900, 450 * back, 2100 * back], [350, 600 * back, 1900 * back], [0, 230, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

