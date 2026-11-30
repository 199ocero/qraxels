// @ts-nocheck: written by scripts/convert-3d.ts from the flat Masonry.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, k01, tickAt, tall, STAND } from "./kit.ts";

// Inca masonry: irregular stones lower into place one by one and fit with no gaps and no mortar.
// A dry-stone wall on a mountain terrace; the bottom row goes in first, and the last (top) stone, the bright one,
// drops into the last gap on the hit. The builder stands beside the wall, looking up at it, as the camera glides in.
const S = 1.6; // SVG units -> world units
const PTS = [
  [[90, 0], [330, 0], [350, 200], [70, 230]],
  [[330, 0], [620, 0], [600, 170], [350, 200]],
  [[620, 0], [990, 0], [990, 250], [600, 170]],
  [[70, 230], [350, 200], [380, 430], [90, 470]],
  [[350, 200], [600, 170], [640, 420], [380, 430]],
  [[600, 170], [990, 250], [990, 460], [640, 420]],
  [[90, 470], [380, 430], [420, 640], [90, 640]],
  [[380, 430], [640, 420], [700, 640], [420, 640]],
  [[640, 420], [990, 460], [990, 640], [700, 640]],
];
const BEV = 16;

// One stone: the polygon in world units, centred on its own middle, pulled in by the bevel so neighbours meet flush.
function block(poly, mat) {
  const pts = poly.map(([x, y]) => [(x - 530) * S, (640 - y) * S + 60]);
  const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length;
  const cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => {
    const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy);
    const ix = dx - (dx / l) * BEV, iy = dy - (dy / l) * BEV;
    if (i === 0) sh.moveTo(ix, iy);
    else sh.lineTo(ix, iy);
  });
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 240, bevelEnabled: true, bevelThickness: 22, bevelSize: BEV, bevelSegments: 3 });
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return { m, cx, cy };
}

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const n = PTS.length;
  const scene = new THREE.Scene();

  // The terrace: a stone floor, a low foundation course, boulders, and dark peaks fading into the haze.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(9000, 20, 7000), stone("#3a3a3a", "concrete", 8));
  floor.position.set(0, -10, 0);
  floor.receiveShadow = true;
  scene.add(floor);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1600, 60, 360), stone("#555555"));
  plinth.position.set(220, 30, 0);
  plinth.castShadow = plinth.receiveShadow = true;
  scene.add(plinth);
  [[-2600, -3200, 1800, 2600], [-200, -4200, 2400, 3400], [2600, -3600, 2000, 2800]].forEach(([x, z, r, h]) => {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), stone("#262626", "concrete", 4));
    peak.position.set(x, h / 2 - 20, z);
    scene.add(peak);
  });
  for (let i = 0; i < 5; i++) {
    const r = 50 + ((i * 37) % 60);
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), stone("#555555"));
    b.position.set(-1500 + ((i * 97) % 300) + i * 650, r * 0.6, 700 + ((i * 61) % 500));
    b.rotation.set(i, i * 2, 0);
    b.castShadow = b.receiveShadow = true;
    scene.add(b);
  }

  // Stones land bottom row first; the first is already set at frame 0, the last lands on the hit.
  const last = Math.max(60, hit ?? tickAt(n - 1, n, dur));
  const grey = stone("#777777");
  for (let k = 0; k < n; k++) {
    const land = (last * k) / (n - 1);
    const u = k01(f, land - 24, land, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
    if (f < land - 24) continue;
    const isLast = k === n - 1;
    const { m, cx, cy } = block(PTS[n - 1 - k], isLast ? toon("#dddddd") : grey);
    // Geometry is already in place; move the mesh down from above with a small settling tilt.
    m.geometry.translate(-cx, -cy, 0);
    m.position.set(cx + 220, cy + (1 - u) * 520, -120);
    m.rotation.z = (1 - u) * (k % 2 ? 0.12 : -0.12);
    // A tiny bump as each stone seats.
    const seat = k01(f, land, land + 8);
    m.position.y -= Math.sin(seat * Math.PI) * 6;
    scene.add(m);
  }

  // The builder beside the wall, turned toward it and the camera, looking up; leans in once the last stone sits.
  const done = k01(f, last, last + 20);
  const guy = hooded({ pose: { ...STAND, t: 8 * done }, headDown: -18 + 8 * done });
  guy.scale.setScalar(1.35);
  guy.position.set(1250, 0, 520);
  guy.rotation.y = Math.PI + 0.5;
  scene.add(guy);

  // One slow glide in; the tall canvas stands further back and higher so the wall and builder both fit.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(
    f,
    dur,
    [-1100 * back, 900 + 300 * back, 3300 * back],
    [-400 * back, 700 + 250 * back, 2700 * back],
    [380, 620, 100]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

