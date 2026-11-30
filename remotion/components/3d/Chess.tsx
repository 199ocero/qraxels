// @ts-nocheck: written by scripts/convert-3d.ts from the flat Chess.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, mix, STAND, VICTORY, k01, tall } from "./kit.ts";

// The pawn crosses the board and becomes a queen; the king tips over.
// A big chessboard on a grey floor: the hooded character walks beside a white pawn as it slides from the near rank to the far one;
// on the hit it turns into a glowing queen, the dark king beside it tips over, and the character raises both arms. The camera glides in from front-right.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const n = 6, cell = 220, x0 = -(n * cell) / 2, top = 40;
  const at = hit ?? dur * 0.5;
  const k = k01(f, 4, at * 0.9);
  const tip = k01(f, at + 6, at + 20, { easing: Easing.in(Easing.quad) });
  const cheer = k01(f, at + 20, at + 34);

  const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // The room: a wide dark floor and a back wall for depth.
  scene.add(mesh(new THREE.BoxGeometry(7000, 20, 7000), stone("#262626", "concrete", 8), 0, -10, 0));
  scene.add(mesh(new THREE.BoxGeometry(7000, 1600, 60), stone("#1a1a1a", "concrete", 6), 0, 800, -2200));

  // The board: a wooden rim and 36 squares.
  scene.add(mesh(new THREE.BoxGeometry(n * cell + 80, top - 6, n * cell + 80), stone("#555555", "wood", 3), 0, (top - 6) / 2, 0));
  const light = stone("#3a3a3a", "concrete", 1), dark = stone("#1a1a1a", "concrete", 1);
  for (let i = 0; i < n * n; i++) {
    const c = i % n, r = Math.floor(i / n);
    scene.add(mesh(new THREE.BoxGeometry(cell, 12, cell), (c + r) % 2 ? dark : light, x0 + (c + 0.5) * cell, top - 6, x0 + (r + 0.5) * cell));
  }

  // Pieces, built with their base at y = 0.
  const piece = (kind, mat) => {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(78, 85, 40, 32), mat, 0, 20, 0));
    if (kind === "pawn") {
      g.add(mesh(new THREE.CylinderGeometry(32, 58, 120, 32), mat, 0, 100, 0));
      g.add(mesh(new THREE.SphereGeometry(52, 32, 20), mat, 0, 195, 0));
    } else {
      g.add(mesh(new THREE.CylinderGeometry(38, 66, 250, 32), mat, 0, 165, 0));
      g.add(mesh(new THREE.CylinderGeometry(72, 44, 40, 32), mat, 0, 310, 0));
      if (kind === "queen") {
        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * Math.PI * 2;
          g.add(mesh(new THREE.SphereGeometry(20, 16, 12), mat, Math.cos(a) * 60, 345, Math.sin(a) * 60));
        }
        g.add(mesh(new THREE.SphereGeometry(28, 16, 12), mat, 0, 360, 0));
      } else {
        g.add(mesh(new THREE.BoxGeometry(30, 130, 30), mat, 0, 390, 0));
        g.add(mesh(new THREE.BoxGeometry(100, 30, 30), mat, 0, 410, 0));
      }
    }
    return g;
  };

  // The pawn slides from the near rank to the far one, and is a queen from the hit on.
  const px = x0 + 2.5 * cell;
  const pz = x0 + (n - 0.5) * cell - k * (n - 1) * cell;
  const queen = f >= at;
  const mover = queen ? piece("queen", toon("#ffffff")) : piece("pawn", stone("#dddddd"));
  const popK = 1 + 0.18 * (queen ? 1 - k01(f, at, at + 10) : 0);
  mover.scale.setScalar(popK);
  mover.position.set(px, top, pz);
  scene.add(mover);

  // The dark king on the far rank tips over toward +x, pivoting on its base's edge.
  const kx = x0 + 4.5 * cell, kz = x0 + 0.5 * cell;
  const pivot = new THREE.Group();
  pivot.position.set(kx + 80, top, kz);
  const king = piece("king", stone("#777777"));
  king.position.set(-80, 0, 0);
  pivot.add(king);
  pivot.rotation.z = -tip * (80 * Math.PI) / 180;
  scene.add(pivot);

  // The character walks beside the pawn toward the far rank, then cheers once the king falls.
  const sc = 1.1;
  const dist = k * (n - 1) * cell;
  const ph = dist / (walkRate() * sc);
  const moving = k > 0 && k < 1;
  const pose = moving ? { ...walk(ph), t: 12 } : mix(STAND, VICTORY, cheer);
  const guy = hooded({ pose, headDown: moving ? 10 : -10 * cheer });
  guy.scale.setScalar(sc);
  guy.rotation.y = Math.PI / 2;
  guy.position.set(px - 230, top, pz + 40);
  scene.add(guy);

  // One slow glide in from front-right; the tall canvas stands further back.
  const b = tall(t) ? 1.35 : 1;
  const camera = dolly(f, dur, [1900 * b, 1400 * b, 2600 * b], [1300 * b, 1100 * b, 2000 * b], [0, 140, -40]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

