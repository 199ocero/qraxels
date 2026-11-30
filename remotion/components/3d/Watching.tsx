// @ts-nocheck: written by scripts/convert-3d.ts from the flat Watching.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, store, label3d, dolly, walk, walkRate, k01, tall, STAND, stone, toon, pop } from "./kit.ts";

// A security camera swivels to follow the figure along the aisle; when they stop, the shelf price ticks up.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const shop = store();
  scene.add(shop);
  const A = shop.userData.at.aisle;

  // Timing: the walk stops a little before the price ticks up (on the hit word when given).
  const bumpAt = hit ?? dur * 0.5;
  const stopAt = Math.max(10, Math.min(dur * 0.55, bumpAt - 15));
  const sc = 1.2;
  const travel = 1100;
  const go = k01(f, 0, stopAt);
  const ph = go * (travel / (walkRate(0.7) * sc));
  const startX = A.x - 700;
  const gx = startX + walkRate(0.7) * sc * ph;
  const gz = A.z + 150;
  const walking = f < stopAt;

  // The shopper, walking the aisle, then standing and looking up at the shelf.
  const guy = hooded({ pose: walking ? walk(ph, 0.7) : STAND, headDown: walking ? 0 : -10 });
  guy.scale.setScalar(sc);
  guy.position.set(gx, 0, gz);
  scene.add(guy);

  // The shelf where the walk ends, with goods on three boards.
  const shelfX = startX + travel + 120;
  const shelfZ = A.z - 260;
  const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  mesh(new THREE.BoxGeometry(520, 720, 200), stone("#262626", "wood"), shelfX, 360, shelfZ);
  for (let r = 0; r < 3; r++) {
    mesh(new THREE.BoxGeometry(540, 16, 220), stone("#555555", "wood"), shelfX, 140 + r * 210, shelfZ + 10);
    for (let c = 0; c < 4; c++) {
      const h = 90 + ((r * 3 + c) * 37) % 50;
      mesh(new THREE.BoxGeometry(90, h, 90), stone(c % 2 ? "#3a3a3a" : "#555555", "fabric"), shelfX - 180 + c * 120, 148 + r * 210 + h / 2, shelfZ + 50);
    }
  }

  // The price tag hanging above the shelf: "$5" until the stop, then it pops to "$7".
  const bump = k01(f, bumpAt, bumpAt + 12, pop);
  const swell = 1 + 0.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, bump)));
  const tagY = 1020;
  mesh(new THREE.CylinderGeometry(4, 4, 160, 8), stone("#999999", "metal"), shelfX, tagY + 170, shelfZ + 60);
  const card = mesh(new THREE.BoxGeometry(280, 190, 12), stone("#bbbbbb"), shelfX, tagY, shelfZ + 60);
  card.scale.setScalar(swell);
  const tag = label3d(f >= bumpAt + 4 ? "$7" : "$5", 140, "#1a1a1a");
  tag.position.set(shelfX, tagY - 10, shelfZ + 72);
  tag.scale.multiplyScalar(swell);
  scene.add(tag);

  // The security camera on a wall bracket near the start of the aisle; it swivels to keep the shopper in view.
  const cam = new THREE.Vector3(startX - 300, 900, A.z - 300);
  mesh(new THREE.CylinderGeometry(14, 14, 400, 12), stone("#777777", "metal"), cam.x - 200, cam.y + 80, cam.z);
  mesh(new THREE.BoxGeometry(200, 22, 22), stone("#777777", "metal"), cam.x - 100, cam.y + 70, cam.z);
  mesh(new THREE.CylinderGeometry(12, 12, 70, 12), stone("#777777", "metal"), cam.x, cam.y + 35, cam.z);
  const aimAt = new THREE.Vector3(gx, 300, gz);
  const yawG = new THREE.Group();
  yawG.position.copy(cam);
  yawG.rotation.y = Math.atan2(-(aimAt.z - cam.z), aimAt.x - cam.x);
  const pitchG = new THREE.Group();
  pitchG.rotation.z = Math.atan2(aimAt.y - cam.y, Math.hypot(aimAt.x - cam.x, aimAt.z - cam.z));
  yawG.add(pitchG);
  const body = new THREE.Mesh(new THREE.BoxGeometry(220, 100, 100), toon("#dddddd"));
  body.position.x = 80;
  body.castShadow = true;
  pitchG.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 30, 24), stone("#1a1a1a", "metal"));
  lens.rotation.z = Math.PI / 2;
  lens.position.x = 200;
  pitchG.add(lens);
  scene.add(yawG);

  // Its faint cone of view, from the lens down to the shopper.
  const lensW = new THREE.Vector3(200, 0, 0);
  pitchG.updateMatrixWorld(true);
  yawG.updateMatrixWorld(true);
  lensW.applyMatrix4(pitchG.matrixWorld);
  const foot = new THREE.Vector3(gx, 0, gz);
  const dir = new THREE.Vector3().subVectors(lensW, foot);
  const len = dir.length();
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(260, len, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.copy(foot).add(lensW).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  scene.add(beam);

  // One slow glide along the aisle; the tall canvas stands further back so camera, shopper and shelf all fit.
  const b = tall(t) ? 1.8 : 1;
  const mid = (startX - 300 + shelfX) / 2;
  const camera = dolly(f, dur, [mid - 500, 800 * b, A.z + 2600 * b], [mid + 300, 700 * b, A.z + 2200 * b], [mid + 100, 480, A.z]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

