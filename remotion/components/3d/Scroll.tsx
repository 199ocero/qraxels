// @ts-nocheck: written by scripts/convert-3d.ts from the flat Scroll.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, k01, tall, STAND } from "./kit.ts";

// A scroll unrolls to show its lines of writing: on a long reading table, the lower roller rolls toward the camera and
// uncovers line after line of dark script. The hooded reader stands behind the table looking down at it, and the
// camera glides in over the table.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const box = (w, h, d, mat, x, y, z, parent = scene) => {
    const m = add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
    parent.add(m);
    return m;
  };

  // The room: a dark wood floor, a back wall and a tall shelf in the haze.
  const floor = add(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "wood", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const wall = stone("#262626", "concrete", 6);
  box(9000, 2400, 60, wall, 0, 1200, -1900);
  const shelfWood = stone("#3a3a3a", "wood", 2);
  for (let i = 0; i < 4; i++) box(1400, 30, 300, shelfWood, -1500, 250 + i * 330, -1700);
  for (let i = 0; i < 14; i++) {
    const row = i % 4;
    box(70, 200, 220, stone(i % 3 ? "#555555" : "#3a3a3a"), -2100 + Math.floor(i / 4) * 300 + ((i * 97) % 180), 365 + row * 330, -1700);
  }

  // The reading table.
  const TOP = 150;
  const wood = stone("#555555", "wood", 3);
  box(1100, 30, 1900, wood, 0, TOP - 15, 100);
  [[-500, -800], [500, -800], [-500, 1000], [500, 1000]].forEach(([x, z]) => box(50, TOP - 30, 50, wood, x, (TOP - 30) / 2, z));

  // The unroll: eased over the first part of the scene, finished on the hit when there is one.
  const end = Math.max(30, hit ?? dur * 0.6);
  const k = k01(f, 0, end);
  const zTop = -600;
  const L = 80 + 1200 * k;

  // The paper and its lines of writing, revealed as the paper grows.
  box(700, 4, L, stone("#dddddd", "fabric", 2), 0, TOP + 2, zTop + L / 2);
  const ink = stone("#262626");
  const n = Math.max(0, Math.floor((L - 80) / 90));
  for (let i = 0; i < n; i++) {
    const wLine = 480 - ((i * 73) % 160);
    box(wLine, 4, 26, ink, -260 + wLine / 2, TOP + 5, zTop + 70 + i * 90);
  }

  // The two rollers: the bright thing in the shot. The top one is fixed, the lower one turns as it rolls forward
  // and slims as the paper comes off it.
  const rollerMat = toon("#bbbbbb");
  const knob = stone("#999999", "wood");
  const roller = (z, r, spin) => {
    const g = new THREE.Group();
    g.position.set(0, TOP + r, z);
    g.rotation.x = spin;
    const c = add(new THREE.CylinderGeometry(r, r, 780, 32), rollerMat, 0, 0, 0);
    c.rotation.z = Math.PI / 2;
    g.add(c);
    box(780, 8, 10, stone("#555555"), 0, r, 0, g);
    [-1, 1].forEach((d) => g.add(add(new THREE.SphereGeometry(36, 20, 14), knob, d * 420, 0, 0)));
    scene.add(g);
  };
  roller(zTop, 44, 0);
  const r2 = 40 + 34 * (1 - k);
  roller(zTop + L, r2, L / r2);

  // The reader stands behind the table, arms forward, head down at the page.
  const guy = hooded({ pose: { ...STAND, t: 10, ls: 45, le: 70, rs: 45, re: 70 }, headDown: 30 + 8 * k });
  guy.scale.setScalar(1.25);
  guy.rotation.y = -Math.PI / 2;
  guy.position.set(0, 0, zTop - 330);
  scene.add(guy);

  // One slow glide in over the table; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.5 : 1;
  const camera = dolly(f, dur, [900 * back, 1500 * back, 2700 * back], [450 * back, 1250 * back, 2100 * back], [0, 260, -50]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

