// @ts-nocheck: written by scripts/convert-3d.ts from the flat Fist.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// A fist clenches tight and trembles.
// In a dim boxing gym the hooded figure holds a hand out toward us. The fingers curl and the thumb locks across,
// shut tight on the hit word; then the fist trembles with a ring of strain lines around it while the camera creeps in.
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

function fist(k, mat) {
  const g = new THREE.Group();
  g.add(box(90, 130, 120, mat));
  // Four fingers, two joints each, curling down and back under the knuckles.
  for (let i = 0; i < 4; i++) {
    const knuckle = new THREE.Group();
    knuckle.position.set(45, 48, -45 + i * 30);
    knuckle.rotation.z = -k * Math.PI * 0.5;
    knuckle.add(box(62, 34, 27, mat, 31, 0, 0));
    const tip = new THREE.Group();
    tip.position.set(62, 0, 0);
    tip.rotation.z = -k * Math.PI * 0.5;
    tip.add(box(55, 30, 26, mat, 27, 0, 0));
    knuckle.add(tip);
    g.add(knuckle);
  }
  // The thumb swings from sticking out to the side to locking across the front.
  const thumb = new THREE.Group();
  thumb.position.set(50, -25, 62);
  thumb.rotation.y = -0.7 + 2.05 * k;
  thumb.add(box(82, 32, 32, mat, 40, 0, 0));
  g.add(thumb);
  return g;
}

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const shut = Math.max(hit ?? dur * 0.5, 12);
  const k = k01(f, 4, shut);
  const sh = k >= 1 ? Math.sin(f * 2.7) * 5 : 0;
  const scene = new THREE.Scene();

  // The gym: a dark floor, a back wall, a hanging bag that sways, a bench.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), stone("#2a2a2a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(box(6000, 2200, 40, stone("#3a3a3a", "concrete", 8), 0, 1100, -1300));
  const hang = new THREE.Group();
  hang.position.set(-850, 1150, -550);
  hang.rotation.z = Math.sin(f / 22) * 0.06;
  hang.rotation.x = Math.sin(f / 31) * 0.04;
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 250), stone("#777777", "metal"));
  chain.position.y = -125;
  hang.add(chain);
  const bag = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 480, 24), stone("#555555", "fabric"));
  bag.position.y = -490;
  bag.castShadow = true;
  hang.add(bag);
  scene.add(hang);
  scene.add(box(700, 95, 180, stone("#555555", "wood"), 750, 48, -800));

  // The figure, turned a little toward us, right arm held forward; the fist sits at its hand.
  const guy = hooded({ pose: { ...STAND, t: 6, rs: 80, re: 90 }, headDown: 8 });
  guy.position.set(sh * 0.4, 0, 0);
  guy.rotation.y = -0.55;
  const hand = fist(k, toon("#dddddd"));
  hand.position.set(190, 270 + sh * 0.3, 60 + sh);
  hand.scale.setScalar(1.3);
  guy.add(hand);
  scene.add(guy);
  guy.updateMatrixWorld(true);
  const c = new THREE.Vector3(30, 0, 0);
  hand.localToWorld(c);

  // A slow creep in toward the hand; the Short stands further back so the figure fits too.
  const back = tall(t) ? 1.5 : 1;
  const tgt = [c.x * 0.6, 250, c.z * 0.6];
  const camera = dolly(f, dur, [tgt[0] + 900, 560, tgt[2] + 2300 * back], [tgt[0] + 650, 440, tgt[2] + 1600 * back], tgt);

  // Once shut, a ring of strain lines pulses around the fist, facing the camera.
  if (k >= 1) {
    const ring = new THREE.Group();
    ring.position.copy(c);
    ring.lookAt(camera.position);
    const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const r0 = 175;
    const r1 = 235 + 20 * Math.sin(f / 3);
    for (let i = 0; i < 12; i++) {
      const a = ((i * 360) / 12 + f) * (Math.PI / 180);
      const line = new THREE.Mesh(new THREE.BoxGeometry(r1 - r0, 9, 2), white);
      const r = (r0 + r1) / 2;
      line.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      line.rotation.z = a;
      ring.add(line);
    }
    scene.add(ring);
  }

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

