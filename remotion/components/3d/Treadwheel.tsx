// @ts-nocheck: written by scripts/convert-3d.ts from the flat Treadwheel.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, tall } from "./kit.ts";

// A Roman treadwheel crane: a worker walks inside the wheel, the rope winds up, and the stone rises to the top.
// A timber wheel on an A-frame, shear-leg jib beside it; the cut block lifts off the ground and lights up as it
// reaches the pulley (on `hit`), then sways a little on the rope while the camera glides past.

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A square timber (or a rope, when thin) from point a to point b.
const beam = (a, b, th, mat) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.BoxGeometry(th, d.length(), th), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const scene = new THREE.Scene();

  // Timing: the stone reaches the top on the hit word (or half way), never later than 90% of the scene.
  const arrive = Math.min(Math.max(hit ?? dur * 0.5, 30), dur * 0.9);
  const k = Math.min(1, Math.max(0, f / arrive));
  const lit = f >= arrive;

  const wood = stone("#777777", "wood");
  const darkWood = stone("#555555", "wood");
  const rimWood = stone("#999999", "wood");
  const rope = stone("#bbbbbb", "fabric");

  // The building site floor.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Layout: tighter on the vertical Short so wheel, worker and stone all fit.
  const R = 650;
  const cx = narrow ? -430 : -650;
  const cy = 700;
  const jx = narrow ? 420 : 650;
  const jy = 2000;

  // The A-frame that carries the axle, one on each side of the wheel.
  [-330, 330].forEach((z) => {
    scene.add(beam(V(cx - 430, 0, z), V(cx, cy, z), 50, darkWood));
    scene.add(beam(V(cx + 430, 0, z), V(cx, cy, z), 50, darkWood));
    scene.add(beam(V(cx - 460, 20, z), V(cx + 460, 20, z), 50, darkWood));
  });

  // The worker walks on the inner tread; the wheel turns under the feet at the same speed, so they stay planted.
  const sc = 1.15;
  const ph = Math.min(f, arrive) * 0.12;
  const ang = (walkRate() * sc * ph) / R;

  const wheel = new THREE.Group();
  wheel.position.set(cx, cy, 0);
  wheel.rotation.z = -ang;
  [-240, 240].forEach((z) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 28, 12, 56), rimWood);
    rim.position.z = z;
    wheel.add(rim);
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(2 * R, 30, 30), wood);
      sp.position.z = z;
      sp.rotation.z = (i * Math.PI) / 4;
      wheel.add(sp);
    }
  });
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const slat = new THREE.Mesh(new THREE.BoxGeometry(70, 20, 500), wood);
    slat.position.set(Math.sin(a) * (R - 10), -Math.cos(a) * (R - 10), 0);
    slat.rotation.z = a;
    wheel.add(slat);
  }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(110, 110, 420, 20), darkWood);
  drum.rotation.x = Math.PI / 2;
  wheel.add(drum);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 780, 12), stone("#555555", "metal"));
  axle.rotation.x = Math.PI / 2;
  wheel.add(axle);
  scene.add(wheel);

  const guy = hooded({ pose: lit ? undefined : walk(ph) });
  guy.scale.setScalar(sc);
  guy.position.set(cx, cy - R + 20, 0);
  scene.add(guy);

  // Shear-leg jib: two legs meeting at the pulley above the stone.
  const tip = V(jx, jy, 0);
  scene.add(beam(V(cx + 650, 0, -420), tip, 55, darkWood));
  scene.add(beam(V(cx + 650, 0, 420), tip, 55, darkWood));
  const pulley = new THREE.Mesh(new THREE.CylinderGeometry(70, 70, 60, 18), stone("#555555", "metal"));
  pulley.rotation.x = Math.PI / 2;
  pulley.position.copy(tip);
  scene.add(pulley);

  // Rope from the top of the drum over the pulley.
  scene.add(beam(V(cx, cy + 110, 0), tip, 12, rope));

  // The stone hangs from the pulley; it rises with the wheel, then sways a little once it is up.
  const sh = 260;
  const bottom = k * 1400;
  const hang = new THREE.Group();
  hang.position.copy(tip);
  const since = Math.max(0, f - arrive);
  hang.rotation.z = lit ? 0.05 * Math.exp(-since / 70) * Math.sin(since * 0.09) : 0;
  const len = jy - (bottom + sh);
  hang.add(beam(V(0, 0, 0), V(0, -len, 0), 12, rope));
  const block = new THREE.Mesh(new THREE.BoxGeometry(380, sh, 300), lit ? toon("#dddddd") : stone("#777777"));
  block.position.y = -len - sh / 2;
  hang.add(block);
  scene.add(hang);

  // A few cut blocks waiting on the ground; on the wide canvas, the half-built wall the crane is feeding.
  [[-1, 0], [1, 1]].forEach(([s, i]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(320, 220, 260), stone("#555555"));
    b.position.set(jx + s * 150 + 60, 110, 520 + i * 260);
    b.rotation.y = 0.3 * s;
    scene.add(b);
  });
  if (!narrow) {
    for (let i = 0; i < 9; i++) {
      const row = Math.floor(i / 3);
      const b = new THREE.Mesh(new THREE.BoxGeometry(380, 260, 320), stone("#555555"));
      b.position.set(1350 + (i % 3) * 400 + (row % 2) * 120, 130 + row * 262, -500);
      scene.add(b);
    }
  }

  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  ground.castShadow = false;

  // One slow glide across the site, low enough that the worker in the wheel reads.
  const camera = narrow
    ? dolly(f, dur, [-500, 1200, 4700], [200, 1400, 4100], [0, 1000, 0])
    : dolly(f, dur, [-800, 1150, 4300], [300, 1400, 3700], [0, 1000, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

