// @ts-nocheck: written by scripts/convert-3d.ts from the flat Flood.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, k01, tall, mix, STAND, VICTORY } from "./kit.ts";

// Prices rise like a flood around the steps the figure has climbed: each raise is a step, the water rises faster.
// Four concrete steps in a drowned plain, the hooded figure on the top one; the bright water climbs faster and faster,
// PRICES riding its surface, and on the hit the figure looks down at it. The camera glides slowly around the steps.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const H = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  // The plain: a dark concrete floor and a low row of blocks far behind, for depth.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  for (let i = 0; i < 7; i++) {
    const h = 400 + ((i * 97) % 500);
    const b = new THREE.Mesh(new THREE.BoxGeometry(700, h, 500), stone("#3a3a3a"));
    b.position.set(-2800 + i * 900, h / 2, -2200 - ((i * 53) % 400));
    b.castShadow = b.receiveShadow = true;
    scene.add(b);
  }

  // The steps: each raise is one block higher than the last.
  const W = 300, STEP = 170;
  for (let i = 0; i < 4; i++) {
    const h = (i + 1) * STEP;
    const m = new THREE.Mesh(new THREE.BoxGeometry(W, h, 520), stone(i % 2 ? "#555555" : "#3a3a3a"));
    m.position.set(-450 + i * W, h / 2, 0);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  const top = 4 * STEP;

  // The water rises faster and faster (ease-in), ending just under the top step's edge.
  const r = k01(f, dur * 0.1, dur * 0.9);
  const level = 20 + 600 * r * r;

  // The body of the water: a dim, see-through block so the drowned steps still show.
  const bodyMat = stone("#555555");
  bodyMat.transparent = true;
  bodyMat.opacity = 0.4;
  const body = new THREE.Mesh(new THREE.BoxGeometry(9000, level, 9000), bodyMat);
  body.position.y = level / 2;
  scene.add(body);

  // The surface: the one bright thing, with slow travelling waves.
  const geo = new THREE.PlaneGeometry(9000, 9000, 90, 60);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, Math.sin(x * 0.006 + f * 0.12) * 10 + Math.sin(z * 0.009 - f * 0.08) * 6);
  }
  geo.computeVertexNormals();
  const surfMat = toon("#dddddd");
  surfMat.transparent = true;
  surfMat.opacity = 0.7;
  const surf = new THREE.Mesh(geo, surfMat);
  surf.position.y = level;
  surf.receiveShadow = true;
  scene.add(surf);

  // PRICES rides the water, bobbing in front of the low steps.
  const word = label3d("PRICES", 170, "#dddddd");
  word.position.set(-500, level + 30 + Math.sin(f * 0.12) * 10, 600);
  scene.add(word);

  // The figure stands on the top step facing us, chest out; on the hit it looks down at the water.
  const look = k01(f, H, H + 24);
  const guy = hooded({
    pose: mix(mix(STAND, VICTORY, 0.25), STAND, look),
    headDown: 15 + 25 * look + Math.sin(f * 0.08) * 3,
  });
  guy.position.set(450, top, 40);
  guy.rotation.y = -Math.PI / 2 + 0.25;
  scene.add(guy);

  // A slow glide around the steps; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.5 : 1;
  const camera = dolly(
    f,
    dur,
    [-1500 * back, 1200 * back, 3300 * back],
    [-600 * back, 950 * back, 3000 * back],
    [100, 420, 0],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

