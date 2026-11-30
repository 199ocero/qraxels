// @ts-nocheck: written by scripts/convert-3d.ts from the flat Seesaw.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// A seesaw tips back and forth: balance. A heavy crate sits on one end and the hooded figure stands on the other.
// The plank rocks, and from the hit it settles level and stays there. The camera glides around the playground.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const D = Math.PI / 180;
  const scene = new THREE.Scene();

  // The place: a concrete playground floor, with a row of posts and a few trees fading into the haze.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), stone("#3a3a3a", "concrete", 14));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  for (let i = 0; i < 9; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(60, 420, 60), stone("#555555", "wood"));
    post.position.set(-3200 + i * 800, 210, -1900);
    post.castShadow = true;
    scene.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(6600, 40, 40), stone("#555555", "wood"));
  rail.position.set(0, 380, -1900);
  scene.add(rail);
  for (let i = 0; i < 5; i++) {
    const x = -3600 + i * 1800 + ((i * 97) % 300);
    const z = -3000 - ((i * 53) % 700);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(50, 70, 500, 10), stone("#262626", "wood"));
    trunk.position.set(x, 250, z);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(420, 1200, 12), stone("#3a3a3a", "fabric"));
    crown.position.set(x, 1000, z);
    trunk.castShadow = crown.castShadow = true;
    scene.add(trunk, crown);
  }

  // The pivot: a solid triangular wedge.
  const pivotH = 260;
  const tri = new THREE.Shape();
  tri.moveTo(-190, 0);
  tri.lineTo(0, pivotH);
  tri.lineTo(190, 0);
  tri.lineTo(-190, 0);
  const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 280, bevelEnabled: false }), stone("#555555", "metal"));
  wedge.position.z = -140;
  wedge.castShadow = wedge.receiveShadow = true;
  scene.add(wedge);

  // The tilt: rocks like the original, then damps to level from the hit to ~90%.
  const h = hit ?? dur * 0.5;
  const calm = k01(f, h, Math.max(h + 20, dur * 0.9));
  const a = Math.sin(f / 18) * 14 * (1 - calm);
  const rz = -a * D;

  // The plank (the one thing that matters: toon, so it pops) and the crate ride together.
  const L = 1600;
  const beam = new THREE.Group();
  beam.position.set(0, pivotH, 0);
  beam.rotation.z = rz;
  const plank = new THREE.Mesh(new THREE.BoxGeometry(L, 40, 260), toon("#dddddd"));
  plank.position.y = 20;
  plank.castShadow = true;
  beam.add(plank);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(300, 280, 260), stone("#555555", "wood"));
  crate.position.set(-(L / 2 - 190), 40 + 140, 0);
  crate.castShadow = crate.receiveShadow = true;
  beam.add(crate);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 320, 16), stone("#777777", "metal"));
  axle.rotation.x = Math.PI / 2;
  beam.add(axle);
  scene.add(beam);

  // The figure stands upright on the right end, facing the crate; arms come forward while it wobbles.
  const sc = 1.2;
  const x0 = L / 2 - 170;
  const wob = Math.abs(a) / 14;
  const guy = hooded({ pose: { ...STAND, ls: 15 + 35 * wob, le: 25 + 35 * wob, rs: 15 + 35 * wob, re: 25 + 35 * wob } });
  guy.scale.setScalar(sc);
  guy.position.set(x0 * Math.cos(rz), pivotH + x0 * Math.sin(rz) + 40, 0);
  guy.rotation.y = Math.PI;
  scene.add(guy);

  // One slow glide; the narrow vertical canvas stands further back so the whole seesaw fits.
  const back = tall(t) ? 1.5 : 1;
  const camera = dolly(f, dur, [-900 * back, 900 * back, 3000 * back], [600 * back, 700 * back, 2800 * back], [0, 380, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

