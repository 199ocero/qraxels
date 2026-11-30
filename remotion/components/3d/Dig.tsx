// @ts-nocheck: written by scripts/convert-3d.ts from the flat Dig.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, cyc, tall } from "./kit.ts";

// Brushing the sand away: in a trench cut through four layers of earth, a digger brushes at a mound of sand and an
// ancient pot comes out of it, top first, until it stands clear. Dust puffs off the brush; the camera drifts closer.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const k = k01(f, 0, dur * 0.8);
  const brush = Math.sin(f / 3);
  const scene = new THREE.Scene();
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The trench: its floor, a back wall and two side walls cut through four bands of earth, the ground level above.
  box(3000, 20, 2400, stone("#262626", "concrete", 8), 0, -10, 300);
  const bands = ["#3a3a3a", "#262626", "#1a1a1a", "#3a3a3a"];
  bands.forEach((g, i) => {
    const y = 480 - i * 120 - 60;
    const mat = stone(g, "concrete", 4);
    box(2400, 116, 220, mat, 0, y, -560);
    box(220, 116, 1100, mat, -1100, y, -120);
    box(220, 116, 1100, mat, 1100, y, -120);
  });
  box(3600, 30, 1600, stone("#3a3a3a", "concrete", 6), 0, 495, -1400);

  // The pot (the one bright thing), with two incised bands round its belly.
  const pot = new THREE.Vector3(250, 0, 0);
  const prof = [[0, 0], [100, 0], [165, 60], [190, 150], [170, 240], [95, 300], [70, 330], [85, 360], [70, 365]];
  const vase = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40), toon("#dddddd"));
  vase.position.copy(pot);
  vase.castShadow = true;
  scene.add(vase);
  [130, 190].forEach((y, i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(i ? 186 : 188, 7, 8, 40), stone("#555555", "metal"));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pot.x, y, pot.z);
    scene.add(ring);
  });

  // The sand that buries it sinks as it is brushed away; the rim shows from the first frame.
  const fh = 20 + 320 * (1 - k);
  box(560, fh, 560, stone("#555555", "fabric", 2), pot.x, fh / 2, pot.z);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(200, 290, 40 * (1 - k) + 2, 24), stone("#555555", "fabric", 2));
  cap.position.set(pot.x, fh + 20 * (1 - k), pot.z);
  cap.receiveShadow = true;
  scene.add(cap);

  // The brushed-off sand piles up beside the trench wall.
  const heap = new THREE.Mesh(new THREE.ConeGeometry(260, 1, 24), stone("#555555", "fabric", 2));
  const hh = 40 + 240 * k;
  heap.scale.set(0.5 + 0.5 * k, hh, 0.5 + 0.5 * k);
  heap.position.set(780, hh / 2, 120);
  heap.castShadow = true;
  scene.add(heap);

  // The brush sweeping over the sand's surface, just left of the pot.
  const top = fh + 40 * (1 - k);
  const bx = pot.x - 170 + brush * 60;
  const handle = box(30, 30, 150, stone("#999999", "wood"), bx, top + 70, 80);
  handle.rotation.set(-0.6, 0, brush * 0.4);
  box(70, 40, 40, stone("#bbbbbb", "fabric"), bx, top + 20, 30);

  // Dust puffs up off the brush and fades.
  for (let i = 0; i < 8; i++) {
    const u = cyc(f, 20, i * 3);
    const mat = stone("#bbbbbb", "fabric");
    mat.transparent = true;
    mat.opacity = (1 - u) * 0.9;
    const d = new THREE.Mesh(new THREE.SphereGeometry(10 + u * 8, 8, 8), mat);
    d.position.set(bx + u * 110 + i * 10, top + 20 + u * 170, 40 + ((i * 97) % 120) - 60);
    scene.add(d);
  }

  // The digger leans over the mound, brushing arm swinging.
  const guy = hooded({ pose: { ...STAND, t: 45, rs: 105 + brush * 18, re: 125 + brush * 25, ls: 40, le: 60 }, headDown: 25 });
  guy.position.set(pot.x - 560, 0, 60);
  scene.add(guy);

  // A slow drift in toward the pot; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-500, 950 * back, 2500 * back], [100, 820 * back, 1900 * back], [0, 220, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

