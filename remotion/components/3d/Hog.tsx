// @ts-nocheck: written by scripts/convert-3d.ts from the flat Hog.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, dolly, stone, STAND, k01, tall } from "./kit.ts";

// A pig stands on a scale; the price per pound underneath slides down.
// In a dim barn the pig breathes on a floor scale while the hooded farmer watches the readout
// on its post count down from $1.10/LB to $0.78/LB; the camera glides slowly across the pen.
const mesh = (geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const k = k01(f, dur * 0.15, dur * 0.85);
  const bob = Math.sin(f / 10) * 6;
  const narrow = tall(t);
  const scene = new THREE.Scene();

  // The barn: plank floor, a back wall of boards, a fence rail and a few hay bales.
  const floor = mesh(new THREE.PlaneGeometry(7000, 7000), stone("#262626", "wood", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  scene.add(mesh(new THREE.BoxGeometry(7000, 1600, 60), stone("#1a1a1a", "wood", 8), 0, 800, -1400));
  [300, 650].forEach((y) => scene.add(mesh(new THREE.BoxGeometry(5000, 50, 40), stone("#3a3a3a", "wood", 4), 0, y, -1000)));
  [-2400, -1200, 0, 1200, 2400].forEach((x) => scene.add(mesh(new THREE.BoxGeometry(60, 760, 60), stone("#3a3a3a", "wood"), x, 380, -1000)));
  const hay = stone("#555555", "fabric", 2);
  [[-1700, -700], [-1250, -760], [1600, -650]].forEach(([x, z], i) => scene.add(mesh(new THREE.BoxGeometry(400, 220, 260), hay, x, 110 + (i === 1 ? 220 : 0) * 0, z)));
  scene.add(mesh(new THREE.BoxGeometry(400, 220, 260), hay, -1480, 330, -730));

  // The floor scale: a metal platform the pig's weight presses a touch with each breath.
  const press = 1 - 0.04 * (0.5 + 0.5 * Math.sin(f / 10));
  const plate = mesh(new THREE.BoxGeometry(1000, 50, 560), stone("#3a3a3a", "metal"), 0, 25 * press, 0);
  plate.scale.y = press;
  scene.add(plate);
  const top = 50 * press;

  // The pig, a few bold solids, breathing.
  const pig = new THREE.Group();
  const hide = stone("#999999", "concrete", 2);
  const body = mesh(new THREE.SphereGeometry(1, 32, 20), hide, 0, 300, 0);
  body.scale.set(290, 170, 175);
  pig.add(body);
  pig.add(mesh(new THREE.SphereGeometry(115, 28, 18), hide, 290, 340, 0));
  const snout = mesh(new THREE.CylinderGeometry(55, 60, 70, 24), stone("#bbbbbb"), 400, 320, 0);
  snout.rotation.z = Math.PI / 2;
  pig.add(snout);
  [-1, 1].forEach((sd) => {
    const ear = mesh(new THREE.ConeGeometry(42, 90, 4), hide, 270, 460, sd * 60);
    ear.rotation.z = -0.5;
    pig.add(ear);
  });
  [[-170, -90], [-170, 90], [170, -90], [170, 90]].forEach(([x, z]) => pig.add(mesh(new THREE.CylinderGeometry(34, 30, 180, 16), hide, x, 90, z)));
  const tail = mesh(new THREE.TorusGeometry(30, 9, 8, 20, Math.PI * 1.6), hide, -300, 360, 0);
  tail.rotation.z = f / 20;
  pig.add(tail);
  pig.position.set(0, top + bob * 0.3, 0);
  body.scale.y = 170 + bob;
  scene.add(pig);

  // The readout on its post beside the scale: the price per pound slides down.
  const px = narrow ? -560 : -720;
  scene.add(mesh(new THREE.CylinderGeometry(22, 22, 560, 12), stone("#555555", "metal"), px, 280, 150));
  scene.add(mesh(new THREE.BoxGeometry(560, 210, 40), stone("#1a1a1a", "metal"), px, 650, 150));
  const price = label3d(`$${(1.1 - k * 0.32).toFixed(2)}/LB`, 130, "#ffffff");
  price.position.set(px, 600, 185);
  scene.add(price);

  // The farmer on the other side, half-turned to the readout.
  const guy = hooded({ pose: { ...STAND, rs: 10 + Math.sin(f / 25) * 4 }, headDown: -8 });
  guy.scale.setScalar(narrow ? 1.3 : 1.1);
  guy.position.set(narrow ? 600 : 780, 0, 260);
  guy.rotation.y = Math.PI * 0.82;
  scene.add(guy);

  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  const b = narrow ? 1.65 : 1;
  const camera = dolly(f, dur, [-700, 900 * b, 3100 * b], [500, 780 * b, 2700 * b], [0, 330, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

