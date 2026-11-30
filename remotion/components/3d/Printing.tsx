// @ts-nocheck: written by scripts/convert-3d.ts from the flat Printing.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, STAND, k01, tall } from "./kit.ts";

// A screw press: the bar turns, the platen presses paper onto inked type, and a printed page comes out.
// A wooden press on a print-shop floor: the worker hauls the bar, the platen comes down on the inked type (its
// lowest point lands on `hit`), the fresh printed sheet lifts off and lands on the pile, and PAGE n counts up.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Press cycles of 60 frames, phased so the platen bottoms out on the hit; the last one ends by ~92% of dur.
  const P = 60;
  const h = hit ?? dur * 0.5;
  const c0 = Math.floor(-h / P + 0.25);
  const m = Math.floor((dur * 0.92 - h) / P + 0.25);
  const end = Math.max(h + (m - 0.25) * P, h + 0.75 * P);
  const fe = Math.min(f, end - 1);
  const x = (fe - h) / P + 0.25;
  const c = Math.floor(x) - c0;
  const u = x - Math.floor(x);
  const down = Math.sin(Math.min(1, u * 2) * Math.PI);
  const page = c + 1;

  // The shop floor and a back wall.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), stone("#3a3a3a", "wood", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  box(7000, 1800, 60, stone("#262626", "concrete", 8), 0, 900, -1400);

  // The press: bed, inked type, two posts, a crossbeam.
  const wood = stone("#2a2a2a", "wood", 2);
  box(720, 120, 520, wood, 0, 60, 0);
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++) box(64, 20, 70, stone("#555555", "metal"), -200 + i * 80, 130, -135 + j * 90);
  [-1, 1].forEach((d) => box(100, 1000, 110, wood, d * 450, 500, 0));
  box(1060, 130, 220, wood, 0, 960, 0);

  // Platen and screw: down 0→1→0 over the first half of each cycle.
  const pb = 145 + 170 * (1 - down);
  const pt = pb + 50;
  const metal = stone("#bbbbbb", "metal");
  box(580, 50, 440, metal, 0, pb + 25, 0);
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(32, 32, 900 - pt, 20), stone("#777777", "metal"));
  screw.position.set(0, (900 + pt) / 2, 0);
  scene.add(screw);
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(36, 9, 8, 20), metal);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, pt + 90 + i * 100, 0);
    if (ring.position.y < 890) scene.add(ring);
  }
  // The bar through the screw turns as the platen comes down.
  const bar = box(720, 34, 34, stone("#dddddd", "metal"), 0, pt + 45, 0);
  bar.rotation.y = 0.7 - down * 1.0;

  // The sheet: lies on the type, is pressed (printed), lifts off and arcs onto the pile; a new blank one drops in.
  const pile = { x: 860, y: 120 };
  box(440, 120, 400, wood, pile.x, 60, 0);
  const landed = Math.min(c, 30);
  for (let i = 0; i < landed; i++) box(480, 7, 360, stone("#dddddd", "fabric"), pile.x, pile.y + 4 + i * 8, ((i * 37) % 20) - 10);
  const fly = k01(u, 0.55, 0.9);
  const printed = u > 0.3;
  const sheet = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.BoxGeometry(480, 6, 360), printed ? toon("#ffffff") : stone("#dddddd", "fabric"));
  paper.castShadow = true;
  sheet.add(paper);
  if (printed)
    for (let i = 0; i < 6; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(380 - ((i * 53) % 140), 3, 26), new THREE.MeshBasicMaterial({ color: "#1a1a1a" }));
      line.position.set(-190 + (380 - ((i * 53) % 140)) / 2, 4, -130 + i * 52);
      sheet.add(line);
    }
  const drop = u > 0.9 ? 1 - k01(u, 0.9, 1) : 0;
  if (u > 0.9) sheet.position.set(0, 143 + 300 * drop, 0);
  else sheet.position.set(pile.x * fly, 143 + (pile.y + 6 + landed * 8 - 143) * fly + 380 * Math.sin(fly * Math.PI), 0);
  sheet.rotation.z = -0.5 * Math.sin(fly * Math.PI);
  if (!(u > 0.9 && drop > 0.99)) scene.add(sheet);

  const tag = label3d(`PAGE ${page}`, 120, "#999999");
  tag.position.set(pile.x, 560, 0);
  scene.add(tag);

  // The worker hauls the near end of the bar, leaning in as it comes round.
  const guy = hooded({ pose: { ...STAND, t: 20 + down * 14, ls: 70, le: 80, rs: 80, re: 90 } });
  guy.position.set(-560 + down * 40, 0, 260);
  scene.add(guy);

  // A slow glide in from the front-right; the tall canvas stands further back.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [900, 1000 * back, 2900 * back], [450, 820 * back, 2350 * back], new THREE.Vector3(150, 330, 0));

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

