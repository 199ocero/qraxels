// @ts-nocheck: written by scripts/convert-3d.ts from the flat Giza.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, cyc, tall } from "./kit.ts";

// A pyramid rises layer by layer while a block is hauled up the ramp: on a desert floor under a pale sun, a stepped
// pyramid grows inside the faint outline of its finished shape. The hooded worker stands on the top step hauling a rope,
// and a bright block slides up the earthen ramp, again and again. The ramp climbs with each new layer, and the
// camera drifts slowly around the pyramid's corner.
const mk = (geo, mat) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const layers = 8, base = 2400, lh = 200;

  // The desert floor and a pale sun low in the sky.
  const floor = mk(new THREE.PlaneGeometry(14000, 14000), stone("#3a3a3a", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6 }));
  sun.position.set(3000, 4400, -6500);
  scene.add(sun);

  // Layers grow one after another (a smooth rise instead of a pop); the first is already built.
  const g = Math.max(1, k01(f, 0, dur * 0.9) * layers);
  const hTop = g * lh;
  const mats = [stone("#777777", "concrete", 3), stone("#999999", "concrete", 3)];
  for (let i = 0; i < layers; i++) {
    const h = i === 0 ? lh : lh * Math.min(1, Math.max(0, g - i));
    if (h < 1) continue;
    const wd = base * (1 - i / layers);
    const m = mk(new THREE.BoxGeometry(wd, h, wd), mats[i % 2]);
    m.position.set(0, i * lh + h / 2, 0);
    scene.add(m);
  }

  // The outline of the finished pyramid, faint, so the goal reads from the first frame.
  const ghost = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.ConeGeometry((base / 2) * Math.SQRT2, layers * lh, 4, 1)),
    new THREE.LineBasicMaterial({ color: "#bbbbbb", transparent: true, opacity: 0.35 })
  );
  ghost.rotation.y = Math.PI / 4;
  ghost.position.y = (layers * lh) / 2;
  scene.add(ghost);

  // The ramp: a wedge of packed earth against the left face, reaching the current top step.
  const footX = -2700;
  const rampX = (-base / 2) * (1 - (g - 1) / layers) + 60;
  const sh = new THREE.Shape();
  sh.moveTo(footX, 0);
  sh.lineTo(rampX, hTop);
  sh.lineTo(rampX, 0);
  sh.lineTo(footX, 0);
  const ramp = mk(new THREE.ExtrudeGeometry(sh, { depth: 520, bevelEnabled: false }), stone("#555555", "concrete", 4));
  ramp.position.z = -260;
  scene.add(ramp);

  // Spare blocks waiting at the foot of the ramp.
  [[-3000, 0, 300], [-3280, 0, 380], [-3130, 1, 340]].forEach(([x, row, z], i) => {
    const b = mk(new THREE.BoxGeometry(260, 150, 200), stone(i % 2 ? "#555555" : "#777777"));
    b.position.set(x, 75 + row * 150, z);
    b.rotation.y = i * 0.3;
    scene.add(b);
  });

  // The hauled block (the one bright thing) slides up the ramp once every 60 frames.
  const ang = Math.atan2(hTop, rampX - footX);
  const u = cyc(f, 60);
  const q = 0.06 + 0.82 * u;
  const bx = footX + q * (rampX - footX) - Math.sin(ang) * 80;
  const by = q * hTop + Math.cos(ang) * 80;
  const blk = mk(new THREE.BoxGeometry(260, 160, 220), toon("#dddddd"));
  blk.position.set(bx, by, 0);
  blk.rotation.z = ang;
  blk.scale.setScalar(Math.min(1, u / 0.08 + 0.05));
  scene.add(blk);

  // The worker on the top step, facing down the ramp, hauling hand over hand.
  const sc = 1.2;
  const topEdge = (-base / 2) * (1 - Math.floor(Math.min(g, layers - 0.001)) / layers);
  const fx = topEdge + 190;
  const pull = Math.sin(f * 0.21);
  const guy = hooded({
    pose: { ...STAND, t: -15 + 5 * pull, ls: 70 + 15 * pull, le: 85 + 15 * pull, rs: 70 - 15 * pull, re: 85 - 15 * pull, lh: 25, lk: 10, rh: -15, rk: 5 },
  });
  guy.scale.setScalar(sc);
  guy.rotation.y = Math.PI;
  guy.position.set(fx, hTop, 0);
  scene.add(guy);

  // The rope from his hands to the block's upper end.
  const a = new THREE.Vector3(fx - 100 * sc, hTop + 200 * sc, 0);
  const b = new THREE.Vector3(bx + Math.cos(ang) * 130, by + Math.sin(ang) * 130, 0);
  const len = a.distanceTo(b);
  const rope = mk(new THREE.CylinderGeometry(9, 9, len, 8), stone("#bbbbbb", "fabric"));
  rope.position.copy(a).add(b).multiplyScalar(0.5);
  rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  scene.add(rope);

  // A slow drift around the pyramid's front-left corner; the Short stands further back.
  const back = tall(t) ? 1.25 : 1;
  const camera = dolly(
    f,
    dur,
    [-3300 * back, 1500 * back, 4300 * back],
    [-2200 * back, 1350 * back, 4100 * back],
    [-800, 750, 0],
    tall(t) ? 52 : 45
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

