// @ts-nocheck: written by scripts/convert-3d.ts from the flat JumpRope.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, dolly, mix, STAND, toon, stone, tall } from "./kit.ts";

// Skipping rope, faster and faster: on the pavement of a quiet street the hooded figure skips,
// the bright rope whipping round quicker each turn (ghost trails thicken as it speeds up)
// until it peaks on the hit word; the camera glides slowly around from the left.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const set = street();
  scene.add(set);
  const at = set.userData.at.near;
  const X = at.x, Z = at.z, Y = at.y || 0;

  // Turn time goes from 16 frames to 9 by the peak (the hit word, or 90% of the scene), then holds.
  // The phase is the integral of 1/rate, so the speed-up stays smooth.
  const T = Math.min(dur * 0.9, Math.max(dur * 0.3, hit ?? dur * 0.9));
  const k = Math.min(f, T) / T;
  const ph = f <= T ? (T / 7) * Math.log(16 / (16 - (7 * f) / T)) : (T / 7) * Math.log(16 / 9) + (f - T) / 9;
  const a = ph * Math.PI * 2;
  // Highest in the air just as the rope passes under the feet (a = pi).
  const up = Math.max(0, -Math.cos(a));
  const air = up * 70;

  // The skipper faces the camera; knees tuck as they leave the ground.
  const base = { ...STAND, ls: 25, le: 55, rs: 25, re: 55, lh: -8, lk: 8, rh: 8, rk: -8 };
  const tuck = { ...base, lh: 30, lk: -12, rh: 34, rk: -8 };
  const guy = hooded({ pose: mix(base, tuck, up) });
  guy.rotation.y = -Math.PI / 2;
  guy.position.set(X, Y + air, Z);
  scene.add(guy);

  // The rope: a tube from hand to hand, its middle swinging round a circle in the y-z plane.
  const py = Y + 240 + air;
  const R = 290;
  const rope = (ang, mat, r) => {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const b = Math.sin(Math.PI * u);
      const wrist = 1 - b;
      const x = X - 115 + 230 * u;
      const y = py + Math.cos(ang) * (R * b + 15 * wrist);
      const z = Z + 80 * wrist + Math.sin(ang) * (R * b + 15 * wrist);
      pts.push(new THREE.Vector3(x, Math.max(Y + 6, y), z));
    }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 8), mat);
    m.castShadow = true;
    scene.add(m);
  };
  rope(a, toon("#ffffff"), 7);

  // Ghost trails behind the rope grow as it speeds up.
  [0.35, 0.7, 1.05].forEach((lag, i) => {
    const op = k * (0.4 - i * 0.11);
    if (op > 0.02) rope(a - lag, new THREE.MeshBasicMaterial({ color: "#999999", transparent: true, opacity: op, depthWrite: false }), 5);
  });

  // Handles in the fists.
  const grip = stone("#bbbbbb", "wood");
  [-1, 1].forEach((sd) => {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 70, 10), grip);
    h.position.set(X + sd * 115, py + Math.cos(a) * 15, Z + 80 + Math.sin(a) * 15);
    h.castShadow = true;
    scene.add(h);
  });

  // A faint scuff ring on the pavement flashes each landing.
  const land = Math.max(0, Math.cos(a));
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(90 + 60 * land, 110 + 60 * land, 32),
    new THREE.MeshBasicMaterial({ color: "#777777", transparent: true, opacity: 0.25 * land * land, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(X, Y + 2, Z);
  scene.add(ring);

  // A slow glide round from the left; the tall canvas stands a little further back.
  const back = tall(t) ? 1.2 : 1;
  const camera = dolly(
    f,
    dur,
    [X - 650, Y + 480, Z + 1900 * back],
    [X + 350, Y + 380, Z + 1600 * back],
    [X, Y + 260, Z]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

