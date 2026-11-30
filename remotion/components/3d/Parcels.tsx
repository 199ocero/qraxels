// @ts-nocheck: written by scripts/convert-3d.ts from the flat Parcels.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, mix, STAND, k01, tickAt, tall } from "./kit.ts";

// Parcels drop onto the doorstep one after another and pile up against the door; the hooded resident walks up
// and stops to look up at the growing pile, while the camera drifts in toward the door.
const climb = { easing: Easing.in(Easing.quad) };
const SPOTS = [[-280, 0, 220, 170], [-40, 0, 200, 150], [180, 0, 180, 190], [-200, 170, 180, 140], [10, 150, 200, 130], [-110, 310, 160, 120], [190, 190, 150, 110]];
const K = 0.75;
const STEP = 30;

const solid = (scene, geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const n = SPOTS.length;
  const landed = SPOTS.filter((_, i) => f >= tickAt(i, n, dur)).length;
  const big = hit ?? dur * 0.5;

  // The place: a street-level floor, a house wall, a door in its frame, a lamp, and a low step.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  solid(scene, new THREE.BoxGeometry(3600, 1700, 60), stone("#3a3a3a", "concrete", 6), 0, 850, -30);
  solid(scene, new THREE.BoxGeometry(700, 660, 40), stone("#555555", "wood", 2), 0, 330, 10);
  solid(scene, new THREE.BoxGeometry(560, 600, 30), stone("#1a1a1a", "wood", 2), 0, 300, 35);
  solid(scene, new THREE.SphereGeometry(16, 16, 12), stone("#bbbbbb", "metal"), 190, 300, 60);
  solid(scene, new THREE.BoxGeometry(70, 50, 40), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 460, 620, 20);
  solid(scene, new THREE.BoxGeometry(1000, STEP, 360), stone("#555555", "concrete", 2), 0, STEP / 2, 180);

  // The parcels: each falls in fast, squashes a little as it lands, and stacks against the door.
  const card = stone("#777777", "concrete", 1);
  const tape = stone("#999999", "concrete", 1);
  SPOTS.forEach(([dx, dy, w, h], i) => {
    const at = tickAt(i, n, dur);
    if (f < at - 12) return;
    const u = k01(f, at - 12, at, climb);
    const sq = 1 - 0.14 * Math.sin(Math.PI * k01(f, at, at + 8));
    const bw = w * K, bh = h * K, bd = Math.min(bw * 0.9, 240);
    const g = new THREE.Group();
    const latest = i === landed - 1;
    const body = solid(g, new THREE.BoxGeometry(bw, bh, bd), latest ? toon("#dddddd") : card, 0, bh / 2, 0);
    body.castShadow = true;
    solid(g, new THREE.BoxGeometry(bw * 0.14, 6, bd + 4), tape, 0, bh + 2, 0);
    g.position.set(dx * K + 30, STEP + dy * K + (1 - u) * 1600, 150 + ((i * 37) % 60) - 30);
    g.rotation.y = (((i * 53) % 20) - 10) * Math.PI / 180;
    g.scale.set(1 + (1 - sq) * 0.5, sq, 1 + (1 - sq) * 0.5);
    scene.add(g);
  });

  // The resident walks in from the right, stops by the step, and leans back to look up at the pile on the big beat.
  const go = k01(f, 0, dur * 0.35);
  const ph = go * 14;
  const look = k01(f, big - 10, big + 15);
  const pose = go < 1 ? walk(ph) : mix(STAND, { ...STAND, t: -8, ls: 15, rs: 15 }, look);
  const guy = hooded({ pose, headDown: -22 * look });
  guy.rotation.y = Math.PI;
  guy.position.set(1350 - walkRate() * ph, 0, 330);
  scene.add(guy);

  // A slow drift in toward the doorstep; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(f, dur, [1000, 650 * back, 2700 * back], [550, 520 * back, 2100 * back], [250, 300, 120]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

