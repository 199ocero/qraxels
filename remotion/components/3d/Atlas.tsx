// @ts-nocheck: written by scripts/convert-3d.ts from the flat Atlas.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, stone, toon, walk, walkRate, k01, tall } from "./kit.ts";

// Carrying the world on your shoulders, still walking.
// The hooded figure walks down a long empty street, arms up, head bowed, holding a heavy globe over their head;
// the globe bobs with each step and keeps turning while the camera walks alongside and slowly swings round to the side.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The walk: same phase and amplitude as the flat original; walkRate keeps the feet planted.
  const amp = 0.35;
  const ph = f * 0.06;
  const rate = walkRate(amp);
  const x0 = -1200;
  const gx = x0 + rate * ph;
  const total = rate * dur * 0.06;

  // A long street that never runs out under the walker.
  const L = total + 9000;
  const road = street(L);
  road.position.set(x0 + total / 2, 0, 0);
  scene.add(road);
  const rz = road.userData.at.road.z + road.position.z;

  const guy = hooded({
    pose: { ...walk(ph, amp), t: 18, rs: 160, re: 170, ls: 150, le: 165 },
    headDown: 30,
  });
  guy.position.set(gx, 0, rz);
  scene.add(guy);

  // The world they carry: bobbing with each step, rolling forward the whole time.
  const bob = Math.abs(Math.sin(ph)) * 14;
  const R = 230;
  const globe = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), toon("#dddddd"));
  ball.castShadow = true;
  globe.add(ball);
  const lineMat = stone("#555555", "metal");
  [-0.5, 0, 0.5].forEach((k) => {
    const rr = Math.sqrt(1 - k * k) * R + 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 6, 8, 64), lineMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = k * R;
    globe.add(ring);
  });
  [0, Math.PI / 2].forEach((a) => {
    const mer = new THREE.Mesh(new THREE.TorusGeometry(R + 2, 6, 8, 64), lineMat);
    mer.rotation.y = a;
    globe.add(mer);
  });
  // Two flat landmasses on the surface, mid grey.
  const landMat = stone("#777777");
  [
    [0.6, 0.4, 0.7, 1.4],
    [-0.5, -0.3, 0.8, 1.1],
    [0.1, 0.2, -1, 1.2],
  ].forEach(([ux, uy, uz, sc], i) => {
    const land = new THREE.Mesh(new THREE.SphereGeometry(70 * sc, 16, 12), landMat);
    const n = new THREE.Vector3(ux, uy, uz).normalize();
    land.position.copy(n.clone().multiplyScalar(R - 12));
    land.lookAt(n.clone().multiplyScalar(R * 2));
    land.scale.set(1, 0.7 + (i % 2) * 0.3, 0.25);
    globe.add(land);
  });
  globe.rotation.z = -f * 0.012;
  globe.rotation.x = 0.35;
  globe.position.set(gx + 40, 480 + R - 230 + 230 + bob, rz);
  scene.add(globe);

  // The camera walks with them and slowly swings from a three-quarter front view to the side.
  const back = tall(t) ? 1.3 : 1;
  const k = k01(f, 0, dur * 0.9);
  const ang = (55 - 35 * k) * (Math.PI / 180);
  const r = 2500 * back;
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 30000);
  camera.position.set(gx + Math.sin(ang) * r, 520 + 380 * back - 200 * k, rz + Math.cos(ang) * r);
  camera.lookAt(gx + 60, 520, rz);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

