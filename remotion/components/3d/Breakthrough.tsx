// @ts-nocheck: written by scripts/convert-3d.ts from the flat Breakthrough.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, street, hooded, run, mix, STAND, dolly, k01, tall, stone } from "./kit.ts";

// Running full speed and smashing through a brick wall.
// A brick wall stands across an empty street; the hooded runner sprints down the road and, on the hit,
// bursts through it: the bricks in the middle fly out ahead and tumble onto the asphalt while a white ring flashes.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const scene = new THREE.Scene();
  const road = street(5000);
  scene.add(road);
  const rz = road.userData.at.road.z;
  const wx = road.userData.at.road.x + 300;

  // The beat: impact on the hit word (or halfway), finished by 90% of the scene.
  const at = Math.min(hit ?? dur * 0.5, dur * 0.8);
  const end = dur * 0.9;
  const age = f - at;
  const blown = age >= 0;

  // The wall: staggered rows of bricks across the road.
  const BW = 230, BH = 110, BT = 140, ROWS = 8, COLS = 6;
  const brickGeo = new THREE.BoxGeometry(BT, BH - 10, BW - 10);
  const brickMat = stone("#999999", "concrete", 1);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS + 1; c++) {
      const z0 = rz + (c - COLS / 2) * BW - (r % 2) * (BW / 2);
      if (Math.abs(z0 - rz) > (COLS / 2) * BW) continue;
      const y0 = BH / 2 + r * BH;
      const b = new THREE.Mesh(brickGeo, brickMat);
      const out = blown && Math.abs(z0 - rz) < 380 && y0 < 720;
      if (out) {
        // Faked burst: forward speed, a little lift, gravity, then rest on the ground.
        const vx = 26 + ((r * 7 + c * 3) % 10) * 2;
        const vy = ((r * 5 + c) % 9) * 2 - 2;
        const vz = ((c * 11 + r * 3) % 9 - 4) * 3;
        const g = 1.6;
        const land = (vy + Math.sqrt(vy * vy + 2 * g * (y0 - BH / 2))) / g;
        const a = Math.min(age, land);
        const slide = Math.max(0, age - land);
        const coast = Math.min(slide, 12) * (1 - Math.min(slide, 12) / 24);
        b.position.set(wx + vx * a + vx * 0.4 * coast, Math.max(BH / 2, y0 + vy * a - (g * a * a) / 2), z0 + vz * a);
        const spin = (r + c) % 2 ? 1 : -1;
        b.rotation.set(spin * 0.08 * a, spin * 0.05 * a, -0.15 * a);
      } else {
        b.position.set(wx, y0, z0);
      }
      b.castShadow = true;
      b.receiveShadow = true;
      scene.add(b);
    }
  }

  // The runner: sprints in, through the hole, and pulls up beyond it.
  const lead = narrow ? 1200 : 2000;
  const tail = narrow ? 900 : 1400;
  const x = interpolate(f, [0, at, end], [wx - lead, wx - 160, wx + tail], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ph = (x - (wx - lead)) / 85;
  const guy = hooded({ pose: mix(run(ph), STAND, k01(f, end - 4, end + 8)), headDown: 10 });
  guy.scale.setScalar(1.3);
  guy.position.set(x, 0, rz);
  scene.add(guy);

  // The flash at impact: a white ring that blooms and fades.
  if (blown && age < 12) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(260, 22, 12, 48),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 1 - age / 12 }),
    );
    ring.position.set(wx + 40, 360, rz);
    ring.rotation.y = Math.PI / 2;
    ring.scale.setScalar(1 + age * 0.45);
    scene.add(ring);
  }

  // One slow glide in toward the wall; the tall canvas stands further back.
  const back = narrow ? 1.5 : 1;
  const camera = dolly(
    f,
    dur,
    [wx - 1400, 850 * back, rz + 3000 * back],
    [wx - 400, 600 * back, rz + 2400 * back],
    [wx - 150, 360, rz],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

