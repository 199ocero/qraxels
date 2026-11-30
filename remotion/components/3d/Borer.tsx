// @ts-nocheck: written by scripts/convert-3d.ts from the flat Borer.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, STAND, k01, cyc, tall } from "./kit.ts";

// A tunnel boring machine grinds forward through rock, lining the tunnel behind it with rings.
// A cut-away diorama: the far half of the tunnel is shown in section, the spinning cutter head chews the rock face,
// chips spray off it, concrete rings pop into place behind the shield, and the hooded worker walks along behind.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const R = 500;
  const isTall = tall(t);

  const mesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // The machine's head advances steadily and settles by 90% of the scene.
  const go = k01(f, 0, dur * 0.9);
  const mx = -300 + 1000 * go;
  const tail = mx - 1150;

  // The world: a dark floor, solid rock ahead, the bored tunnel cut open toward the camera.
  const rock = stone("#262626", "concrete", 6);
  const floor = mesh(new THREE.PlaneGeometry(9000, 7000), stone("#1a1a1a", "concrete", 8), 0, 0, 1000);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const aheadW = 4000 - (mx + 40);
  scene.add(box(aheadW, 1600, 1300, rock, mx + 40 + aheadW / 2, 800, -650));
  const backW = mx + 4000;
  scene.add(box(backW, 1600, 800, rock, -4000 + backW / 2, 800, -R - 40 - 400));
  scene.add(box(backW, 1600 - 2 * R - 40, 1300, rock, -4000 + backW / 2, 2 * R + 40 + (1600 - 2 * R - 40) / 2, -650));
  for (let i = 0; i < 6; i++) {
    const b = box(90 + (i * 37) % 80, 60 + (i * 53) % 70, 90, stone("#3a3a3a"), mx + 300 + (i * 211) % 900, 30, 300 + (i * 131) % 500);
    b.rotation.y = i * 0.7;
    scene.add(b);
  }

  // The lining: half rings (far side) placed behind the shield, each popping in as the tail passes.
  const ringMat = stone("#999999");
  for (let i = 0; i < 30; i++) {
    const xi = -2800 + i * 170;
    const k = Math.min(1, (tail - 40 - xi) / 170);
    if (k <= 0) break;
    const ring = mesh(new THREE.TorusGeometry(R, 26, 8, 28, Math.PI), ringMat, xi, R, 0);
    ring.rotation.set(0, Math.PI / 2, -Math.PI / 2);
    ring.scale.setScalar(0.6 + 0.4 * k);
    scene.add(ring);
  }

  // The machine: a steel shield, a trailing conveyor with muck riding back, and the cutter head.
  const shield = mesh(new THREE.CylinderGeometry(R - 40, R - 40, 1100, 32), stone("#777777", "metal"), mx - 600, R, 0);
  shield.rotation.z = Math.PI / 2;
  scene.add(shield);
  scene.add(box(1500, 50, 140, stone("#555555", "metal"), tail - 750, 260, -260));
  for (let i = 0; i < 5; i++) {
    const u = cyc(f, 40, i * 8);
    scene.add(box(80, 50, 90, stone("#555555"), tail - u * 1500, 310, -260));
  }

  // The cutter head: the one bright thing, spinning and shuddering against the rock face.
  const head = new THREE.Group();
  head.position.set(mx + Math.sin(f * 1.7) * 4, R, 0);
  head.rotation.x = f * 0.08;
  const disc = mesh(new THREE.CylinderGeometry(R - 10, R - 10, 70, 36), toon("#bbbbbb"), 0, 0, 0);
  disc.rotation.z = Math.PI / 2;
  head.add(disc);
  for (let i = 0; i < 4; i++) {
    const spoke = mesh(new THREE.BoxGeometry(60, 2 * R - 40, 60), toon("#ffffff"), 45, 0, 0);
    spoke.rotation.x = (i * Math.PI) / 4;
    head.add(spoke);
  }
  head.add(mesh(new THREE.SphereGeometry(80, 16, 12), toon("#ffffff"), 60, 0, 0));
  scene.add(head);

  // Rock chips spraying off the face toward the camera and falling.
  const chip = stone("#999999");
  for (let i = 0; i < 10; i++) {
    const u = cyc(f, 16, i * 2);
    const c = box(40, 40, 40, chip, mx + 40 - u * 120, R + ((i * 47) % 700) - 350 - u * u * 300, 150 + u * 500);
    c.rotation.set(f * 0.3 + i, f * 0.2, i);
    c.scale.setScalar(Math.max(0.05, 1 - u));
    scene.add(c);
  }

  // The worker walks along behind the shield, keeping pace; feet planted by walkRate.
  const sc = isTall ? 1.15 : 1;
  const ph = (mx + 300) / (walkRate() * sc);
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND });
  guy.scale.setScalar(sc);
  guy.position.set(mx - 1500, 0, 160);
  scene.add(guy);

  // One slow glide along the tunnel; the tall canvas stands further back.
  const back = isTall ? 1.35 : 1;
  const camera = dolly(f, dur, [-1300, 900 * back, 3200 * back], [500, 750 * back, 2700 * back], [-450, 600, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

