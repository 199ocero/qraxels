// @ts-nocheck: written by scripts/convert-3d.ts from the flat Pit.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, k01, mix, STAND, tall } from "./kit.ts";

// Climbing up out of a deep hole into the light: a square shaft cut into a concrete plain. The hooded climber
// works up its far wall, hand over hand, out of the dark. On the big moment he hauls over the lit rim
// and turns round on the ground in the light. The camera looks down into the shaft and sinks slowly toward it.
const HX = 450; // half-width of the hole (x)
const HZ = 350; // half-depth of the hole (z)
const DEPTH = 1300; // pit floor below ground

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The ground, built as four blocks around the hole; their inner faces are the shaft's walls.
  const ground = stone("#3a3a3a", "concrete", 8);
  scene.add(box(3000, 1600, 7000, ground, -HX - 1500, -800, 0));
  scene.add(box(3000, 1600, 7000, ground, HX + 1500, -800, 0));
  scene.add(box(2 * HX, 1600, 3150, ground, 0, -800, -HZ - 1575));
  scene.add(box(2 * HX, 1600, 3150, ground, 0, -800, HZ + 1575));
  scene.add(box(2 * HX, 40, 2 * HZ, stone("#1a1a1a", "concrete", 3), 0, -DEPTH - 20, 0));

  // Rough stones jutting from the walls: holds on the far wall, a few on the sides.
  const rock = stone("#555555", "concrete", 2);
  for (let i = 0; i < 10; i++) {
    const sz = 70 + ((i * 53) % 70);
    scene.add(box(sz * 1.4, sz * 0.6, 60, rock, ((i * 97) % 640) - 320, -140 - i * 115, -HZ + 30));
  }
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? 1 : -1;
    const sz = 80 + ((i * 41) % 60);
    scene.add(box(60, sz * 0.6, sz * 1.5, rock, d * (HX - 30), -200 - ((i * 173) % 1000), ((i * 89) % 500) - 250));
  }

  // The one bright thing: the lit lip of the hole, where the light begins.
  const lip = toon("#ffffff");
  scene.add(box(2 * HX + 60, 14, 30, lip, 0, 7, -HZ - 15));
  scene.add(box(2 * HX + 60, 14, 30, lip, 0, 7, HZ + 15));
  scene.add(box(30, 14, 2 * HZ, lip, -HX - 15, 7, 0));
  scene.add(box(30, 14, 2 * HZ, lip, HX + 15, 7, 0));

  // Timing: climb until the big moment, then haul over the rim and turn round in the light.
  const top = Math.max(30, Math.min(hit ?? dur * 0.6, dur * 0.9 - 50));
  const k = k01(f, 0, top);
  const over = k01(f, top, top + 22);
  const turn = k01(f, top + 20, top + 50);
  const settle = k01(f, top, top + 30);

  const u = Math.sin(Math.min(f, top) / 5);
  const climb = {
    ...STAND, t: 12,
    ls: 160 + 15 * u, le: 170 + 15 * u, rs: 160 - 15 * u, re: 170 - 15 * u,
    lh: 35 + 30 * u, lk: -10 + 15 * u, rh: 35 - 30 * u, rk: -10 - 15 * u,
  };
  const guy = hooded({ pose: mix(climb, STAND, settle), headDown: -20 * (1 - turn), color: k > 0.7 ? undefined : "#999999" });
  guy.scale.setScalar(1.2);
  const climbY = -DEPTH + k * (DEPTH - 200);
  guy.position.set(
    40 * Math.sin(k * 6),
    climbY + over * 200 + Math.sin(over * Math.PI) * 60,
    -HZ + 120 - over * 300,
  );
  guy.rotation.y = Math.PI / 2 - Math.PI * turn;
  scene.add(guy);

  // Looking steeply down into the shaft, sinking slowly; the tall canvas stands further back.
  const b = tall(t) ? 1.35 : 1;
  const camera = dolly(f, dur, [320, 3300 * b, 1750 * b], [-220, 2900 * b, 1500 * b], [0, -380, -360]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

