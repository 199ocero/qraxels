// @ts-nocheck: written by scripts/convert-3d.ts from the flat Pushup.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, label3d, dolly, STAND, k01, tall, D } from "./kit.ts";

// Push-ups, rep after rep: in a quiet grey gym the hooded figure does push-ups on a mat, pivoting on the toes.
// The rep count above them goes up with every rep, and sweat drips at the bottom of each one. The camera drifts slowly around.
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
const cyl = (r, len, mat, x, y, z, rotZ = 0, rotX = 0) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), mat);
  m.position.set(x, y, z);
  m.rotation.z = rotZ;
  m.rotation.x = rotX;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The gym: a concrete floor, a back wall with high bright windows, a rack of dumbbells and a bench.
  const floorMat = stone("#262626", "concrete", 10);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wall = stone("#3a3a3a", "concrete", 6);
  scene.add(box(7000, 1800, 40, wall, 0, 900, -1000));
  const lit = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  for (let i = 0; i < 5; i++) scene.add(box(420, 160, 10, lit, -1800 + i * 900, 1350, -975));
  const metal = stone("#555555", "metal", 2);
  const dark = stone("#1a1a1a", "metal", 2);
  scene.add(box(1400, 20, 160, metal, -900, 160, -760));
  scene.add(box(20, 160, 160, metal, -1590, 80, -760));
  scene.add(box(20, 160, 160, metal, -210, 80, -760));
  for (let i = 0; i < 6; i++) {
    const x = -1450 + i * 220;
    const r = 30 + i * 4;
    scene.add(cyl(10, 160, metal, x, 200 + r, -760, 0, Math.PI / 2));
    scene.add(cyl(r, 30, dark, x, 200 + r, -820, 0, Math.PI / 2));
    scene.add(cyl(r, 30, dark, x, 200 + r, -700, 0, Math.PI / 2));
  }
  const bench = stone("#3a3a3a", "fabric", 2);
  scene.add(box(700, 40, 160, bench, 1300, 110, -500));
  scene.add(box(40, 90, 120, metal, 1020, 45, -500));
  scene.add(box(40, 90, 120, metal, 1580, 45, -500));

  // The mat under the figure.
  scene.add(box(1000, 12, 360, stone("#555555", "fabric", 3), 180, 6, 0));

  // One rep every 30 frames: k is 0 at the top, 1 at the bottom.
  const k = (1 - Math.cos((f / 30) * Math.PI * 2)) / 2;
  const tilt = 34 - 12 * k;
  const arm = 90 - tilt;
  const guy = hooded({
    pose: { ...STAND, t: 0, lh: 0, lk: 0, rh: 0, rk: 0, ls: arm + 30 * k, le: arm - 45 * k, rs: arm + 30 * k, re: arm - 45 * k },
    headDown: 10,
  });
  guy.position.set(-150, 12, 0);
  guy.rotation.z = -(90 - tilt) * D;
  scene.add(guy);

  // Sweat drips from the face at the bottom of each rep.
  const headX = -150 + Math.cos(tilt * D) * 380;
  const drip = new THREE.MeshStandardMaterial({ color: "#dddddd", roughness: 0.2, metalness: 0.1 });
  if (k > 0.6) {
    const u = (k - 0.6) / 0.4;
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(10, 12, 10), drip);
      d.position.set(headX + 30 + i * 30, 120 - u * 80 - i * 15, 60 - i * 40);
      scene.add(d);
    }
  }

  // The rep count over the figure, with a small pop each time it ticks up.
  const n = Math.floor(f / 30) + 1;
  const popK = 1 + 0.18 * (1 - k01(f % 30, 0, 10));
  const tag = label3d(String(n), 200, "#ffffff");
  tag.scale.setScalar(popK);
  tag.position.set(130, 470, 0);
  scene.add(tag);

  // A slow drift around the mat; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(f, dur, [900 * back, 520 * back, 1350 * back], [-350 * back, 450 * back, 1250 * back], [130, 220, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

