// @ts-nocheck: written by scripts/convert-3d.ts from the flat Gears.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, tall, STAND } from "./kit.ts";

// Interlocking gears turning together: three big gears mesh on a workshop wall, the character walks up and
// looks up at them; on the hit the train spins faster, the big lit gear driving the other two.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  // The workshop: a concrete floor and a dark steel back plate the gears are mounted on.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2600, 1900, 60), stone("#262626", "metal", 4));
  plate.position.set(0, 950, -220);
  plate.castShadow = plate.receiveShadow = true;
  scene.add(plate);
  for (const x of [-1250, 1250]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(120, 2000, 160), stone("#555555", "metal"));
    post.position.set(x, 1000, -180);
    post.castShadow = true;
    scene.add(post);
  }

  // Speed: a slow steady turn, then after the hit it eases up to a faster spin (smooth, no jump).
  const u = f - h;
  const extra = u > 0 ? u - 15 * (1 - Math.exp(-u / 15)) : 0;
  const theta = 0.012 * f + 0.028 * extra;

  const gear = (cx, cy, r, teeth, angle, mat) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 80, 56), mat);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    for (let i = 0; i < teeth; i++) {
      const a = (i * Math.PI * 2) / teeth;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(72, 110, 80), mat);
      tooth.position.set(Math.sin(a) * (r + 18), Math.cos(a) * (r + 18), 0);
      tooth.rotation.z = -a;
      g.add(tooth);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 110, 32), stone("#1a1a1a", "metal"));
    hub.rotation.x = Math.PI / 2;
    g.add(hub);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 240, 16), stone("#777777", "metal"));
    axle.rotation.x = Math.PI / 2;
    axle.position.z = -100;
    g.add(axle);
    g.traverse((m) => { m.castShadow = true; m.receiveShadow = true; });
    g.position.set(cx, cy, 0);
    g.rotation.z = angle;
    scene.add(g);
  };

  // Meshing train: each gear turns opposite its neighbour, at a speed inverse to its radius.
  const A = [-250, 1000], rA = 400;
  const B = [342, 556], rB = 280;
  const C = [-488, 361], rC = 220;
  gear(A[0], A[1], rA, 14, theta, toon("#ffffff"));
  gear(B[0], B[1], rB, 10, -theta * (rA / rB) + Math.PI / 10, stone("#777777", "metal"));
  gear(C[0], C[1], rC, 8, -theta * (rA / rC) + Math.PI / 8, stone("#555555", "metal"));

  // The character walks in from the right, stops beside the gears and looks up at them.
  const k = 1.3;
  const go = k01(f, 0, dur * 0.4);
  const ph = go * 12;
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: go < 1 ? 0 : -25 * k01(f, dur * 0.4, dur * 0.5) });
  guy.scale.setScalar(k);
  guy.rotation.y = Math.PI;
  guy.position.set(950 + walkRate() * k * (12 - ph), 0, 320);
  scene.add(guy);

  // One slow glide across the front; the tall canvas stands further back so gears and character fit.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(f, dur, [-900, 900 * back, 3300 * back], [500, 1050 * back, 2800 * back], [150, 750, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

