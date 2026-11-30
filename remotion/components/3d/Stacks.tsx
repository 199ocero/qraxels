// @ts-nocheck: written by scripts/convert-3d.ts from the flat Stacks.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, VICTORY, k01, tall } from "./kit.ts";

// Coin stacks rise left to right, each taller than the last; the hooded figure rides the tallest
// stack up, hopping as each coin slides in beneath, and throws its arms up on the hit.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
  const big = Math.min(Math.max(hit ?? dur * 0.8, 40), dur * 0.85);
  const scene = new THREE.Scene();

  const add = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // The place: a dark concrete floor and a back wall, so the stacks stand in a room, not on black.
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 8)));
  floor.rotation.x = -Math.PI / 2;
  const wall = add(new THREE.Mesh(new THREE.BoxGeometry(9000, 3200, 80), stone("#262626", "concrete", 6)));
  wall.position.set(0, 1600, -1600);

  const n = 5;
  const gap = narrow ? 330 : 420;
  const r = narrow ? 135 : 150;
  const th = 34;
  const coinGeo = new THREE.CylinderGeometry(r, r, th * 0.86, 40);
  const metal = stone("#999999", "metal", 2);
  const bright = toon("#dddddd");
  const x0 = -((n - 1) * gap) / 2;

  // A few loose coins lie on the floor around the stacks.
  for (let i = 0; i < 6; i++) {
    const c = add(new THREE.Mesh(coinGeo, stone("#777777", "metal", 2)));
    c.position.set(-1500 + ((i * 97) % 300) * 10, th * 0.43, 500 + ((i * 53) % 7) * 70);
    c.scale.setScalar(0.6);
  }

  let figY = 0;
  for (let k = 0; k < n; k++) {
    const x = x0 + k * gap;
    const topV = 4 + k * k * 1.6;
    const v = interpolate(f, [k * 6, big], [1, topV], clamp);
    const h = Math.floor(v);
    const frac = v - h;
    const last = k === n - 1;
    const mat = last ? bright : metal;
    const coin = (j, y) => {
      const m = add(new THREE.Mesh(coinGeo, mat));
      m.position.set(x + (((k * 7 + j * 13) % 5) - 2) * 4, y + th * 0.43, (((k * 5 + j * 11) % 5) - 2) * 4);
      m.rotation.y = j * 0.7;
    };
    for (let j = 0; j < h; j++) coin(j, j * th);
    if (!last) {
      // The next coin drops onto the stack from above.
      if (v < topV && h + 1 <= topV) coin(h, h * th + 650 * (1 - frac * frac));
    } else {
      // The tallest stack: the figure hops and a coin slides in under its feet.
      if (v < topV && h + 1 <= topV && frac > 0.5) coin(h, h * th);
      const ease = frac * frac * (3 - 2 * frac);
      figY = v < topV && h + 1 <= topV ? h * th + th * ease + Math.sin(frac * Math.PI) * 55 : h * th;
    }
  }

  // The character on top of the tallest stack, arms up on the hit.
  const win = k01(f, big, big + dur * 0.1);
  const guy = hooded({ pose: mix(STAND, VICTORY, win), headDown: -10 * win });
  guy.scale.setScalar(narrow ? 1.15 : 1);
  guy.position.set(x0 + (n - 1) * gap, figY, 0);
  guy.rotation.y = -Math.PI / 2 - 0.3;
  scene.add(guy);

  // A slow glide in from the front-left, showing the depth of the row of stacks.
  const b = narrow ? 1.45 : 1;
  const camera = dolly(
    f,
    dur,
    [-1300 * b, 750 * b, 3500 * b],
    [-550 * b, 650 * b, 3050 * b],
    [100, narrow ? 900 : 780, 0],
    40
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

