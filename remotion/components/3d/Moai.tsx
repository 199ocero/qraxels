// @ts-nocheck: written by scripts/convert-3d.ts from the flat Moai.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, dolly, k01, tall, STAND, walk } from "./kit.ts";

// A moai "walks": ropes on both sides rock the statue from side to side and it shuffles forward.
// Two haulers on each side lean into their rope in turn; the statue tips over one base corner, then the other,
// and inches toward the camera, leaving a drag track behind it on a grey hillside.
const DEG = Math.PI / 180;

const solid = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

// The moai's profile from the flat original, extruded into a block, with brow, nose, lip and ears.
const moai = (grey, scale = 1) => {
  const g = new THREE.Group();
  const sh = new THREE.Shape();
  sh.moveTo(-240, 0);
  sh.lineTo(-280, 600);
  sh.lineTo(-320, 1120);
  sh.quadraticCurveTo(-300, 1400, 0, 1400);
  sh.quadraticCurveTo(300, 1400, 320, 1120);
  sh.lineTo(280, 600);
  sh.lineTo(240, 0);
  sh.closePath();
  const body = new THREE.ExtrudeGeometry(sh, { depth: 320, bevelEnabled: false });
  body.translate(0, 0, -160);
  const mat = stone(grey);
  g.add(solid(body, mat));
  g.add(solid(new THREE.BoxGeometry(560, 70, 90), mat, 0, 1060, 170));
  g.add(solid(new THREE.BoxGeometry(100, 300, 100), mat, 0, 890, 190));
  g.add(solid(new THREE.BoxGeometry(300, 45, 60), mat, 0, 680, 170));
  [-1, 1].forEach((d) => g.add(solid(new THREE.BoxGeometry(50, 320, 110), mat, d * 320, 940, 0)));
  g.scale.setScalar(scale);
  return g;
};

const rope = (a, b) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = solid(new THREE.CylinderGeometry(10, 10, d.length(), 6), stone("#dddddd", "fabric"));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const isTall = tall(t);
  const scene = new THREE.Scene();

  // The hillside: a wide grey floor, low hills, and a row of distant moai on their platform.
  const floor = solid(new THREE.PlaneGeometry(14000, 14000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  [[-3800, -4200, 1400], [2600, -5200, 1900], [5200, -3000, 1100]].forEach(([x, z, r]) => {
    const h = solid(new THREE.SphereGeometry(r, 24, 12), stone("#262626"), x, -r * 0.7, z);
    scene.add(h);
  });
  scene.add(solid(new THREE.BoxGeometry(2600, 160, 500), stone("#262626"), -1800, 80, -3200));
  [-2700, -1800, -900].forEach((x) => {
    const m = moai("#555555", 0.55);
    m.position.set(x, 160, -3200);
    scene.add(m);
  });

  // The walk: rocking side to side, shuffling forward, done by 90% of dur.
  const rock = Math.sin(f / 10) * 7;
  const go = k01(f, 0, dur * 0.9);
  const mz = -500 + go * 800;
  const track = solid(new THREE.BoxGeometry(460, 6, 1200 + go * 800), stone("#262626"), 0, 3, -1100 + go * 400);
  scene.add(track);

  // Tip over the base corner on the side it leans toward (swapping corners at 0 degrees, so no jump).
  const sg = rock >= 0 ? 1 : -1;
  const ang = -rock * DEG;
  const pivot = new THREE.Group();
  pivot.position.set(sg * 240, 0, mz);
  pivot.rotation.z = ang;
  const statue = moai("#bbbbbb");
  statue.position.set(-sg * 240, 0, 0);
  pivot.add(statue);
  scene.add(pivot);

  // Ropes from the sides of the head through two haulers' hands each, then slack to the ground.
  const spread = isTall ? 0.8 : 1;
  const ks = 1.15;
  [-1, 1].forEach((d) => {
    const local = new THREE.Vector3(d * 230 - sg * 240, 1180, 120);
    const attach = local.applyAxisAngle(new THREE.Vector3(0, 0, 1), ang).add(pivot.position);
    const pull = Math.max(0, d * Math.sin(f / 10));
    const pts = [attach];
    [0, 1].forEach((i) => {
      const hx = d * (950 + i * 330) * spread;
      const hz = mz + 260 + i * 80;
      const legs = walk(f * 0.1 + i * 1.5, 0.35);
      const guy = hooded({
        pose: { ...STAND, t: 30 + pull * 12, ls: 105, le: 115, rs: 110, re: 120, lh: legs.lh, lk: legs.lk, rh: legs.rh, rk: legs.rk },
        color: i ? "#888888" : undefined,
      });
      guy.scale.setScalar(ks);
      guy.rotation.y = d > 0 ? -0.45 : Math.PI + 0.45;
      const back = pull * 25;
      guy.position.set(hx + d * back, 0, hz);
      scene.add(guy);
      const hand = new THREE.Vector3(hx + d * (back + 140 * ks * Math.cos(0.45)), 290 * ks, hz + 140 * ks * Math.sin(0.45));
      pts.push(hand);
    });
    pts.push(new THREE.Vector3(d * 1650 * spread, 12, mz + 420));
    for (let i = 0; i < pts.length - 1; i++) scene.add(rope(pts[i], pts[i + 1]));
  });

  // One slow diagonal glide from front-right, showing the depth; the Short stands further back.
  const b = isTall ? 1.35 : 1;
  const camera = dolly(f, dur, [2700 * b, 1250 * b, 3500 * b], [1700 * b, 1000 * b, 4000 * b], [0, 820, mz * 0.3], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

