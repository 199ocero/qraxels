// @ts-nocheck: written by scripts/convert-3d.ts from the flat Screw.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, k01, cyc, tall, STAND } from "./kit.ts";

// An Archimedes screw: turning the crank lifts water up the tube from the river to the field.
// The figure on the raised field turns the crank and the screw spins. Water climbs from the river in the pockets of
// the screw and reaches the top on the hit. Then it spills into the field's channel, which fills toward the camera.

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};
const post = (x, y0, y1, z, mat) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(22, 26, y1 - y0, 10), mat);
  m.position.set(x, (y0 + y1) / 2, z);
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const tl = tall(t);
  const H = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  // The screw runs from the river (lo) up to the field's edge (hi); steeper on the narrow Short.
  const lo = tl ? new THREE.Vector3(-650, 40, 0) : new THREE.Vector3(-1000, 40, 0);
  const hi = tl ? new THREE.Vector3(450, 820, 0) : new THREE.Vector3(650, 700, 0);
  const dir = hi.clone().sub(lo);
  const len = dir.length();
  const ang = Math.atan2(dir.y, dir.x);
  dir.normalize();
  const top = hi.y - 170;
  const R = 140;

  // Lower ground and the river, its ripples flowing along it.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const rx = lo.x - 300;
  scene.add(box(1400, 20, 6000, stone("#262626", "metal", 6), rx, 5, 0));
  const ripple = stone("#555555", "metal");
  for (let i = 0; i < 12; i++) scene.add(box(1100 - (i % 3) * 200, 8, 26, ripple, rx + ((i * 97) % 300) - 150, 18, -3000 + ((i * 500 + f * 6) % 6000)));

  // The raised field: a terrace with rows of crops behind, and an empty channel running toward the camera.
  scene.add(box(2600, top, 5000, stone("#2a2a2a", "concrete", 6), hi.x - 120 + 1300, top / 2, 0));
  const crop = stone("#777777", "fabric");
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 5; j++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(45, 110, 8), crop);
      c.position.set(hi.x + 250 + j * 230, top + 55, -350 - i * 260);
      scene.add(c);
    }
  const cx = hi.x + 40;
  scene.add(box(130, 12, 1500, stone("#1a1a1a", "concrete"), cx, top + 6, 750));

  // Supports under the tube.
  const wood = stone("#555555", "wood");
  const mid = lo.clone().lerp(hi, 0.5);
  for (const z of [-R - 40, R + 40]) {
    scene.add(post(mid.x, 0, mid.y - 20, z, wood));
    scene.add(post(hi.x - 60, top, hi.y - 20, z, wood));
  }

  // The screw: casing hoops stay put; shaft, helix, staves and crank spin together.
  const screw = new THREE.Group();
  screw.position.copy(lo);
  screw.rotation.z = ang;
  scene.add(screw);
  const spin = f * 0.12;
  const rot = new THREE.Group();
  rot.rotation.x = spin;
  screw.add(rot);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, len + 260, 16), stone("#777777", "wood"));
  shaft.rotation.z = -Math.PI / 2;
  shaft.position.x = len / 2 + 130;
  rot.add(shaft);
  const turns = Math.round(len / 200);
  const n = turns * 24;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * turns * Math.PI * 2;
    return new THREE.Vector3((i / n) * len, Math.cos(a) * (R - 15), Math.sin(a) * (R - 15));
  });
  rot.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 16, 8), stone("#bbbbbb", "wood")));
  for (let k = 0; k < 8; k++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, len, 6), wood);
    s.rotation.z = -Math.PI / 2;
    s.position.set(len / 2, Math.cos((k * Math.PI) / 4) * R, Math.sin((k * Math.PI) / 4) * R);
    rot.add(s);
  }
  const hoop = stone("#999999", "metal");
  for (let j = 0; j <= 5; j++) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(R + 4, 12, 8, 32), hoop);
    h.rotation.y = Math.PI / 2;
    h.position.x = (j * len) / 5;
    screw.add(h);
  }
  const metal = stone("#dddddd", "metal");
  rot.add(box(24, 150, 24, metal, len + 130, 75, 0));
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 90, 10), metal);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(len + 170, 150, 0);
  rot.add(handle);

  // The water (the one bright thing): it rides up in the screw's pockets, its front reaching the top on the hit.
  const wet = toon("#ffffff");
  const pitch = len / turns;
  const off = (f * pitch * 0.12) / (Math.PI * 2) % pitch;
  const front = len * (0.12 + 0.88 * k01(f, 0, H));
  for (let i = 0; i <= turns; i++) {
    const x = i * pitch + off;
    if (x > front || x > len - 30) continue;
    const b = new THREE.Mesh(new THREE.SphereGeometry(50, 14, 10), wet);
    b.scale.set(1.5, 0.6, 1.3);
    b.position.set(x, -R + 45, 0);
    screw.add(b);
  }

  // After the hit it spills from the mouth and fills the channel across the field.
  const fill = k01(f, H, dur * 0.9);
  if (f > H) {
    for (let i = 0; i < 6; i++) {
      const u = cyc(f, 18, i * 3);
      const d = new THREE.Mesh(new THREE.SphereGeometry(18 * (1 - u * 0.5), 10, 8), wet);
      d.position.set(hi.x + 10 + u * 30, hi.y - 60 - u * u * (hi.y - 60 - top), (i % 3) * 20 - 20);
      scene.add(d);
    }
    scene.add(box(96, 14, Math.max(1500 * fill, 1), wet, cx, top + 9, (1500 * fill) / 2));
  }

  // The farmer stands on the field facing the screw, both hands circling with the crank.
  const sw = Math.sin(spin);
  const guy = hooded({ pose: { ...STAND, t: 15, rs: 70 + 25 * sw, re: 95 + 25 * sw, ls: 65 + 25 * sw, le: 90 + 25 * sw }, headDown: 10 });
  const crank = hi.clone().addScaledVector(dir, 130);
  const k = tl ? 1.4 : 1.35;
  guy.scale.setScalar(k);
  guy.position.set(crank.x + 270, top, 0);
  guy.rotation.y = Math.PI;
  scene.add(guy);

  // A slow glide across the slope; the Short stands further back with a wider lens.
  const tx = (lo.x + hi.x) / 2 + 200;
  const camera = tl
    ? dolly(f, dur, [tx - 300, 1400, 4500], [tx + 300, 1600, 4000], [tx, 700, 0], 50)
    : dolly(f, dur, [tx - 400, 1000, 3100], [tx + 400, 1200, 2700], [tx, 520, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

