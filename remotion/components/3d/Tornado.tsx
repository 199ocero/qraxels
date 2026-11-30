// @ts-nocheck: written by scripts/convert-3d.ts from the flat Tornado.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// A tornado tears past; the figure doesn't move.
// Open grey field: the funnel sweeps right to left behind the hooded figure, passing closest on the hit,
// fence posts tip over in its wake, debris whirls round it; the figure stands planted, facing us.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const hf = Math.min(Math.max(hit ?? dur * 0.5, 12), dur - 12);

  // The field: a wide dark floor, a far barn, a row of fence posts behind the figure.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const barn = new THREE.Mesh(new THREE.BoxGeometry(900, 600, 600), stone("#262626", "wood", 2));
  barn.position.set(-2000, 300, -2600);
  scene.add(barn);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(720, 360, 4), stone("#1a1a1a", "wood"));
  roof.position.set(-2000, 780, -2600);
  roof.rotation.y = Math.PI / 4;
  scene.add(roof);

  // The funnel's path: from the right, closest pass on the hit, away to the left by the end.
  const tx = interpolate(f, [0, hf, dur], [1900, 0, -2100]);
  const tz = -900;

  for (let i = 0; i < 9; i++) {
    const x = -1800 + i * 450;
    const tip = Math.min(Math.max((x - tx) / 350, 0), 1);
    const post = new THREE.Mesh(new THREE.BoxGeometry(40, 260, 40), stone("#555555", "wood"));
    post.geometry.translate(0, 130, 0);
    post.position.set(x, 0, -380);
    post.rotation.z = tip * (1.1 + ((i * 37) % 5) * 0.08);
    scene.add(post);
  }

  // The funnel: stacked open rings, widening upward, each spinning and swaying.
  const mat = toon("#bbbbbb");
  mat.transparent = true;
  for (let i = 0; i < 14; i++) {
    const r = 55 + i * i * 3.8;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 20 + i * 1.5, 8, 40, Math.PI * 1.55), mat);
    const sway = Math.sin(f / 6 + i * 0.5) * (14 + i * 6);
    ring.position.set(tx + sway, 60 + i * 115, tz);
    ring.rotation.x = Math.PI / 2;
    ring.rotation.z = f * (0.22 + i * 0.012) + i * 0.7;
    ring.scale.set(1, 1, 1 + i * 0.02);
    scene.add(ring);
  }
  // A dust skirt where it touches the ground.
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(260, 380, 70, 24, 1, true), stone("#777777"));
  skirt.position.set(tx, 35, tz);
  skirt.rotation.y = f * 0.2;
  scene.add(skirt);

  // Debris boxes whirling round the funnel.
  for (let i = 0; i < 8; i++) {
    const a = f / 4 + i * 0.8;
    const r = 260 + ((i * 97) % 300);
    const box = new THREE.Mesh(new THREE.BoxGeometry(70, 45, 55), stone("#999999", "wood"));
    box.position.set(tx + Math.cos(a) * r, 300 + i * 120 + Math.sin(a * 1.3) * 40, tz + Math.sin(a) * r);
    box.rotation.set(f * 0.3 + i, f * 0.2 + i * 0.8, i * 0.5);
    scene.add(box);
  }

  // The figure: feet apart, planted, facing the camera; it never moves.
  const guy = hooded({ pose: { ...STAND, lh: -14, lk: -14, rh: 14, rk: 14 }, headDown: -5 });
  guy.position.set(320, 0, 450);
  guy.rotation.y = -Math.PI / 2;
  guy.scale.setScalar(1.15);
  scene.add(guy);

  // One slow glide in; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(
    f,
    dur,
    [400, 700 * back, 3300 * back],
    [100, 620 * back, 2700 * back],
    [0, tall(t) ? 650 : 560, -200],
    tall(t) ? 55 : 45,
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

