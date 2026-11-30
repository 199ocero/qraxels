// @ts-nocheck: written by scripts/convert-3d.ts from the flat Windcatcher.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, sitAt, stone, toon, dolly, k01, cyc, tall } from "./kit.ts";

// A windcatcher tower: the breeze is caught up top, pushed down over water, and the room below stays cool.
// A cutaway house with its tall tower. A stream of air enters the vents, drops down the shaft, crosses the pool
// and reaches the hooded figure on the bench. On the hit, the air past the water turns bright and cool.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const big = hit ?? dur * 0.5;
  const coolK = k01(f, big - 10, big + 20);
  const scene = new THREE.Scene();

  const box = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The land, the room (cut open at the front) and its tower.
  const ground = stone("#262626", "concrete", 8);
  const wall = stone("#555555");
  const tower = stone("#999999");
  box(9000, 20, 9000, 0, -10, 0, ground);
  box(1950, 20, 700, -325, 10, -50, stone("#3a3a3a", "wood", 3));
  box(1950, 600, 40, -325, 300, -420, wall);
  box(40, 600, 700, -1300, 300, -50, wall);
  box(1650, 40, 740, -475, 620, -50, wall);
  // Tower over the right end: back, right, left wall below the vents, a lintel above them, and the cap.
  box(340, 1340, 40, 450, 1250, -320, tower);
  box(40, 1960, 640, 620, 980, -20, tower);
  box(40, 850, 640, 300, 1065, -20, tower);
  box(40, 100, 640, 300, 1850, -20, tower);
  box(420, 60, 700, 450, 1930, -20, tower);
  // Vent bars across the opening, like the slots up top in the original.
  [0, 1].forEach((i) => box(44, 310, 30, 300, 1645, -180 + i * 300, tower));

  // The pool of water at the foot of the shaft, rippling.
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(240, 240, 24, 40), stone("#777777", "metal"));
  pool.position.set(200, 22, 0);
  pool.receiveShadow = true;
  scene.add(pool);
  [0, 1, 2].forEach((i) => {
    const u = cyc(f, 60, i * 20);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(40 + u * 180, 6, 6, 40), stone("#bbbbbb"));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(200, 36, 0);
    ring.scale.setScalar(1);
    ring.visible = u < 0.95;
    scene.add(ring);
  });

  // A bench in the room and the figure on it, facing the tower.
  box(200, 95, 180, -850, 47, 60, stone("#3a3a3a", "wood"));
  scene.add(sitAt(new THREE.Vector3(-800, 107, 60), 0));

  // The sun, high up behind the tower.
  const sun = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 16), new THREE.MeshBasicMaterial({ color: "#dddddd" }));
  sun.position.set(2600, 3400, -3000);
  scene.add(sun);

  // The air's path: in from the left, through the vents, down the shaft, over the water, into the room.
  const path = [[-2400, 1650], [320, 1650], [460, 1480], [460, 360], [200, 110], [-650, 280]];
  const lens = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i][0], q[1] - path[i][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  const along = (u) => {
    let d = u * total;
    for (let i = 0; i < lens.length; i++) {
      if (d <= lens[i] || i === lens.length - 1) {
        const k = Math.min(1, d / lens[i]);
        const a = path[i], b = path[i + 1];
        return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
      }
      d -= lens[i];
    }
  };
  const warm = stone("#bbbbbb");
  const cold = toon("#ffffff");
  // Where the stream has passed the water: ~ the last stretch of the path.
  const coolFrom = (total - lens[4] - lens[3] * 0.1) / total;
  for (let i = 0; i < 14; i++) {
    const u = cyc(f, 120, i * (120 / 14));
    const { x, y, ang } = along(u);
    const cool = u > coolFrom && f >= big - 10;
    const s = cool ? 1 + 0.6 * coolK : 1;
    const puff = new THREE.Mesh(new THREE.BoxGeometry(140, 18, 18), cool ? cold : warm);
    puff.position.set(x, y + Math.sin(u * 40 + i) * 14, ((i * 97) % 300) - 150);
    puff.rotation.z = ang;
    puff.scale.set(s, s, s);
    puff.castShadow = false;
    scene.add(puff);
  }

  // A slow sideways glide; the tall canvas stands further back so the tower and the room both fit.
  const camera = tall(t)
    ? dolly(f, dur, [-1300, 1500, 5700], [200, 1300, 5400], [-350, 900, 0])
    : dolly(f, dur, [-1900, 1300, 4300], [300, 1100, 3900], [-500, 850, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

