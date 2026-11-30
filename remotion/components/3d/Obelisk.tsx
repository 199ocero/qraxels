// @ts-nocheck: written by scripts/convert-3d.ts from the flat Obelisk.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// An obelisk is hauled upright with ropes over an A-frame: it starts lying on the sand and swings up on its base edge
// as two hooded workers lean back on the rope. It stands upright on the hit (or at 85% of the scene). Pyramids sit in
// the haze behind them, and the camera glides slowly in from the haulers' side.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const isTall = tall(t);
  const scene = new THREE.Scene();

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  // A cylinder stretched between two points: ropes and A-frame legs.
  const beam = (a, b, r, mat) => {
    const d = b.clone().sub(a);
    const m = add(new THREE.CylinderGeometry(r, r, d.length(), 8), mat, 0, 0, 0);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  };

  // The desert floor and pyramids far off in the haze.
  const floor = add(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), stone("#3a3a3a", "concrete", 12), 0, 0, -2000);
  floor.castShadow = false;
  const far = stone("#555555");
  add(new THREE.ConeGeometry(2000, 1700, 4).rotateY(Math.PI / 4), far, -2600, 850, -8000);
  add(new THREE.ConeGeometry(1500, 1200, 4).rotateY(Math.PI / 4), far, 2800, 600, -9500);
  // Rubble and spare blocks around the work site.
  const rub = stone("#555555");
  for (let i = 0; i < 6; i++) {
    const sz = 70 + ((i * 97) % 90);
    add(new THREE.BoxGeometry(sz, sz * 0.7, sz), rub, 600 + ((i * 331) % 1400), sz * 0.35, 420 + ((i * 173) % 300));
  }

  // The rise: lying (-90°) to upright (0°), pivoting on the base's back edge.
  const end = Math.max(30, Math.min(hit ?? dur * 0.85, dur * 0.9));
  const k = k01(f, 0, end);
  const ang = (-Math.PI / 2) * (1 - k);
  const PX = 250;
  const L = 1400;
  const hw = 130;
  const ob = new THREE.Group();
  ob.position.set(PX, 0, 0);
  ob.rotation.z = ang;
  const glow = toon("#dddddd");
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(95 * Math.SQRT2, hw * Math.SQRT2, L, 4).rotateY(Math.PI / 4), glow);
  shaft.position.set(-hw, L / 2, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(95 * Math.SQRT2, 180, 4).rotateY(Math.PI / 4), glow);
  cap.position.set(-hw, L + 90, 0);
  [shaft, cap].forEach((m) => { m.castShadow = true; ob.add(m); });
  scene.add(ob);
  // The stone footing it pivots onto.
  add(new THREE.BoxGeometry(420, 40, 420), stone("#777777"), PX - hw, 20, 0);

  // Where the rope is lashed near the top of the shaft, turned by the same angle.
  const lx = -2 * hw, ly = L * 0.85;
  const tie = new THREE.Vector3(PX + lx * Math.cos(ang) - ly * Math.sin(ang), lx * Math.sin(ang) + ly * Math.cos(ang) + 20, 0);

  // The A-frame: two timber legs spread in depth, meeting at the apex the rope runs over.
  const FX = -550;
  const apex = new THREE.Vector3(FX, 1250, 0);
  const wood = stone("#777777", "wood");
  beam(new THREE.Vector3(FX, 0, 380), apex, 34, wood);
  beam(new THREE.Vector3(FX, 0, -380), apex, 34, wood);
  beam(new THREE.Vector3(FX, 420, 260), new THREE.Vector3(FX, 420, -260), 22, wood);

  const ropeMat = stone("#bbbbbb", "fabric");
  beam(tie, apex, 10, ropeMat);

  // Two haulers lean back on the rope, facing the frame, easing back a little as it rises.
  const sc = 1.35;
  const back = k * 220;
  const hands = [];
  [0, 1].forEach((i) => {
    const lean = k < 1 ? -28 + Math.sin(f / 6 + i) * 4 : -10 + Math.sin(f / 12 + i) * 2;
    const guy = hooded({ pose: { ...STAND, t: lean, ls: 75, le: 85, rs: 80, re: 90, lh: -15, lk: -5, rh: 20, rk: 10 }, color: i ? "#888888" : undefined });
    guy.scale.setScalar(sc);
    const gx = -1250 - i * 430 - back;
    const gz = 120 - i * 60;
    guy.position.set(gx, 0, gz);
    scene.add(guy);
    hands.push(new THREE.Vector3(gx + 90 * sc, 250 * sc, gz));
  });
  beam(apex, hands[0], 10, ropeMat);
  beam(hands[0], hands[1], 10, ropeMat);
  beam(hands[1], new THREE.Vector3(hands[1].x - 300, 40, hands[1].z - 40), 10, ropeMat);

  // One slow glide in from the haulers' side; the Short stands further round so the long lying stone foreshortens.
  const camera = isTall
    ? dolly(f, dur, [-3900, 1500, 4600], [-3200, 1250, 3900], [-250, 700, 0], 45)
    : dolly(f, dur, [-1300, 1150, 4700], [-700, 1000, 3900], [-150, 650, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

