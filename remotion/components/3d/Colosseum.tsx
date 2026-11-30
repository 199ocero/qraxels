// @ts-nocheck: written by scripts/convert-3d.ts from the flat Colosseum.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, tall } from "./kit.ts";

// The Colosseum's facade rises tier by tier: three rows of arches and a solid top. A curved stretch of the outer
// ring grows up out of the ground while the hooded figure walks along its foot. The solid attic tops it off on the
// hit, then the poles for the awning rise along the rim. The camera glides past the curve.

const R = 2600, TH = 380, N = 7, SPAN = 1.2, DA = SPAN / N;
const BW = 2 * R * Math.sin(DA / 2) + 8;

// One bay of the wall, extruded from a flat shape: an arched opening for the arcades, a small window for the attic.
function bay(arch) {
  const s = new THREE.Shape();
  s.moveTo(-BW / 2, 0); s.lineTo(BW / 2, 0); s.lineTo(BW / 2, TH); s.lineTo(-BW / 2, TH); s.lineTo(-BW / 2, 0);
  const h = new THREE.Path();
  if (arch) {
    const hw = BW / 2 - 70, ys = TH - 70 - hw;
    h.moveTo(-hw, 30); h.lineTo(hw, 30); h.lineTo(hw, ys); h.absarc(0, ys, hw, 0, Math.PI, false); h.lineTo(-hw, 30);
  } else {
    const hw = BW / 2 - 120;
    h.moveTo(-hw, 150); h.lineTo(hw, 150); h.lineTo(hw, 240); h.lineTo(-hw, 240); h.lineTo(-hw, 150);
  }
  s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth: 90, bevelEnabled: false });
}

// A point on the ring at angle a (0 = straight toward the camera), r from the arena's centre.
const onRing = (a, r) => [r * Math.sin(a), r * Math.cos(a) - R];

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const isTall = tall(t);
  const scene = new THREE.Scene();

  // Timing: the arcades climb, the solid top lands on the hit, then the poles go up. Finished by about 90%.
  const top = Math.min(Math.max(hit ?? dur * 0.5, 30), dur * 0.8);
  const k = 0.6 + k01(f, 0, top) * 3.4;
  const tier = (r) => Math.max(0, Math.min(1, k - r));
  const mast = k01(f, top, Math.min(dur * 0.9, top + dur * 0.25));

  // The ground: a big dark worksite floor with a few cut blocks lying about.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  [[-1500, 900], [1300, 1100], [1700, 700], [-900, 1400], [400, 1500]].forEach(([x, z], i) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(220, 130, 160), stone("#555555"));
    b.position.set(x, 65, z);
    b.rotation.y = (i * 37) % 90 * 0.02;
    scene.add(b);
  });

  // The facade: three arcade tiers and the solid attic. Each one grows up from the tier below.
  const arch = bay(true), attic = bay(false);
  const wall = stone("#999999");
  const glowTop = toon("#dddddd");
  for (let r = 0; r < 4; r++) {
    const u = tier(r);
    if (u <= 0.001) continue;
    for (let i = 0; i < N; i++) {
      const a = -SPAN / 2 + DA * (i + 0.5);
      const [x, z] = onRing(a, R - 45);
      const m = new THREE.Mesh(r < 3 ? arch : attic, r < 3 ? wall : glowTop);
      m.position.set(x, r * TH, z);
      m.rotation.y = a;
      m.scale.y = u;
      scene.add(m);
    }
  }

  // Half-columns between the bays climb with the arcades.
  const built = (tier(0) + tier(1) + tier(2)) * TH;
  const colMat = stone("#777777");
  for (let j = 0; j <= N; j++) {
    const a = -SPAN / 2 + DA * j;
    const [x, z] = onRing(a, R + 70);
    const c = new THREE.Mesh(new THREE.BoxGeometry(70, Math.max(built, 1), 60), colMat);
    c.position.set(x, built / 2, z);
    c.rotation.y = a;
    scene.add(c);
  }

  // The dark inside of the ring, seen through the arches.
  const height = (built + tier(3) * TH) || 1;
  const innerMat = stone("#1a1a1a");
  innerMat.side = THREE.DoubleSide;
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R - 320, R - 320, height, 32, 1, true, -SPAN / 2, SPAN), innerMat);
  inner.position.set(0, height / 2, -R);
  scene.add(inner);

  // The awning poles rise along the rim once the top is on.
  if (mast > 0.001) {
    const poleMat = stone("#bbbbbb", "wood");
    for (let j = 0; j < 8; j++) {
      const a = -SPAN / 2 + (SPAN / 7) * j;
      const [x, z] = onRing(a, R + 30);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 340 * mast, 10), poleMat);
      pole.position.set(x, 4 * TH + 170 * mast, z);
      pole.rotation.z = -0.15;
      scene.add(pole);
    }
  }

  // The figure walks along the foot of the wall until the top is on, then stops and looks up at it.
  const sc = isTall ? 1.6 : 1.3;
  const ph = Math.min(f, top + 20) * 0.1;
  const walking = f < top + 20;
  const guy = hooded({ pose: walking ? walk(ph) : undefined, headDown: walking ? 0 : -25 });
  guy.scale.setScalar(sc);
  guy.position.set(-1000 + walkRate() * sc * ph, 0, isTall ? 1100 : 750);
  scene.add(guy);

  // One slow glide past the curve. The tall canvas stands further back.
  const back = isTall ? 1.45 : 1;
  const camera = dolly(f, dur, [-1300, 800, 4300 * back], [700, 1000, 3500 * back], [0, 850, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

