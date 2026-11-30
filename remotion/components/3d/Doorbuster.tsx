// @ts-nocheck: written by scripts/convert-3d.ts from the flat Doorbuster.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, label3d, dolly, walk, walkRate, k01, tall, STAND } from "./kit.ts";

// A crowd waits at a store's closed doors; they slide open, light floods out and the crowd surges in.
// Seen from behind the crowd: a dark storefront with a SALE sign, two sliding doors that part on the hit,
// a bright interior with shelf silhouettes, a wedge of light spilling over the pavement, and the crowd walking in.
const settle = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) };

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const h = hit ?? dur * 0.5;
  const open = k01(f, h - dur * 0.1, h + dur * 0.05, settle);
  const s0 = h + dur * 0.05;
  const surge = k01(f, s0, dur * 0.9);
  const scene = new THREE.Scene();

  // Pavement, running on into the store.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // Storefront wall with a 1200-wide doorway, an awning slab and a sign board.
  const wall = stone("#3a3a3a");
  const DW = 600, DH = 720;
  scene.add(box(1900, 1500, 80, wall, -DW - 950, 750, 0));
  scene.add(box(1900, 1500, 80, wall, DW + 950, 750, 0));
  scene.add(box(DW * 2, 1500 - DH, 80, wall, 0, DH + (1500 - DH) / 2, 0));
  scene.add(box(5000, 60, 400, stone("#1a1a1a"), 0, 1520, 160));
  scene.add(box(900, 220, 40, stone("#1a1a1a", "metal"), 0, 1000, 60));
  const sign = label3d("SALE", 170, open > 0.5 ? "#dddddd" : "#777777");
  sign.position.set(0, 920, 90);
  scene.add(sign);

  // Inside: a bright back wall (the one glowing thing), shelves as dark silhouettes, side walls and a ceiling.
  const lit = 0.1 + 0.9 * open;
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(lit, lit, lit) });
  scene.add(box(3000, 1500, 40, glowMat, 0, 750, -1800));
  const shelf = stone("#1a1a1a", "wood");
  [-700, 0, 700].forEach((x) => scene.add(box(380, 420, 160, shelf, x, 210, -1300)));
  scene.add(box(40, 1500, 1800, wall, -1500, 750, -900));
  scene.add(box(40, 1500, 1800, wall, 1500, 750, -900));
  scene.add(box(3000, 40, 1800, wall, 0, 1500, -900));

  // The sliding doors: dark metal panels with a push bar, parting sideways.
  const doorMat = stone("#555555", "metal");
  const barMat = stone("#999999", "metal");
  [-1, 1].forEach((d) => {
    const x = d * (DW / 2 + open * DW * 0.92);
    scene.add(box(DW - 10, DH, 24, doorMat, x, DH / 2, 60));
    scene.add(box(DW * 0.6, 24, 30, barMat, x, 360, 80));
  });

  // The wedge of light spilling out over the pavement.
  const wedge = new THREE.Shape();
  wedge.moveTo(-DW, 0);
  wedge.lineTo(DW, 0);
  wedge.lineTo(1800, -2800);
  wedge.lineTo(-1800, -2800);
  wedge.closePath();
  const spill = new THREE.Mesh(
    new THREE.ShapeGeometry(wedge),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.16 * open, depthWrite: false }),
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(0, 3, 60);
  scene.add(spill);

  // The crowd, backs to the camera; the middle one is the hooded character. They shuffle, then walk in.
  const gap = narrow ? 210 : 300;
  const rate = walkRate(0.6);
  for (let i = 0; i < 7; i++) {
    const x0 = (i - 3) * gap + ((i * 41) % 40) - 20;
    const z0 = 520 + (i % 2) * 260 + ((i * 97) % 90);
    const ph = Math.max(0, f - s0 - (i % 3) * 4) * 0.12;
    const dist = surge > 0 ? rate * ph : 0;
    const z = z0 - dist;
    const k = Math.min(1, dist / z0);
    const pose = dist > 0 ? walk(ph + i, 0.6) : { ...STAND, ls: -10 + Math.sin(f / 10 + i) * 6, rs: 4 + Math.cos(f / 12 + i) * 5 };
    const guy = hooded({ pose, headDown: dist > 0 ? 0 : -8, color: i === 3 ? undefined : "#888888" });
    guy.position.set(x0 * (1 - 0.6 * k), 0, z);
    guy.rotation.y = Math.PI / 2;
    guy.scale.setScalar(i === 3 ? 1.05 : 0.95);
    scene.add(guy);
  }

  // A slow push in from behind the crowd; the tall canvas stands further back and higher.
  const back = narrow ? 1.55 : 1;
  const camera = dolly(f, dur, [380, 950 * back, 3500 * back], [-160, 760 * back, 2700 * back], [0, narrow ? 520 : 420, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed glow scene={scene} camera={camera} />
    </Frame>
  );
}

