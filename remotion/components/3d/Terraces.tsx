// @ts-nocheck: written by scripts/convert-3d.ts from the flat Terraces.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, STAND, k01, tall } from "./kit.ts";

// Mountain terraces: flat steps cut into a steep slope one by one from the bottom up. Each cut
// leaves a stone wall holding the step above, and grass comes up on every finished step.
// A hooded walker crosses the foot of the hill while the camera drifts up the slope.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const n = 7;
  const shown = k01(f, 0, dur * 0.8) * n;
  const scene = new THREE.Scene();

  const H = 150, D = 320, Z0 = 700, BACK = -2000, WIDE = 3000;
  const top = (j) => H * (j + 1);
  const front = (j) => Z0 - j * D;

  // Ground and far mountains in the haze.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  [[1800, -5200, 3200], [-2600, -4600, 2400], [300, -7000, 4000]].forEach(([x, z, h]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(h * 0.9, h, 7), stone("#262626", "concrete", 6));
    m.position.set(x, h / 2, z);
    scene.add(m);
  });

  // The hillside as stacked levels (the steps' final shape).
  const rock = stone("#3a3a3a", "concrete", 4);
  for (let j = 0; j <= n; j++) {
    const depth = front(j) - BACK;
    const b = new THREE.Mesh(new THREE.BoxGeometry(WIDE, top(j), depth), rock);
    b.position.set(0, top(j) / 2, BACK + depth / 2);
    scene.add(b);
  }

  // Each cut: the raw slope's wedge over step i shrinks into the corner above it, revealing the
  // flat step and the stone wall (the one bright thing) holding the next step up.
  const raw = stone("#555555", "concrete", 4);
  const wall = toon("#dddddd");
  const grass = stone("#777777", "fabric", 1);
  for (let i = 0; i < n; i++) {
    const u = Math.max(0, Math.min(1, shown - i));
    if (u < 1) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.lineTo(-D, -H);
      sh.lineTo(0, -H);
      sh.lineTo(0, 0);
      const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: WIDE, bevelEnabled: false }), raw);
      wedge.rotation.y = Math.PI / 2;
      wedge.position.set(-WIDE / 2, top(i + 1), front(i + 1));
      const k = Math.max(0.001, 1 - u);
      wedge.scale.set(k, k, 1);
      scene.add(wedge);
    }
    const face = new THREE.Mesh(new THREE.BoxGeometry(WIDE, H * Math.max(0.001, u), 14), wall);
    face.position.set(0, top(i) + (H * u) / 2, front(i + 1) + 8);
    scene.add(face);
    const g = k01(shown, i + 1, i + 1.6);
    if (g > 0) {
      for (let k = 0; k < 4; k++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(45, 110, 5), grass);
        c.scale.setScalar(g);
        c.position.set(-1150 + k * 700 + ((i * 97) % 200), top(i) + 55 * g, front(i) - 120 - ((i * 53 + k * 31) % 120));
        scene.add(c);
      }
    }
  }

  // The walker crosses the foot of the hill and stops by about 90%.
  const sc = 1.5;
  const go = k01(f, 0, dur * 0.9);
  const ph = go * dur * 0.09;
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND });
  guy.scale.setScalar(sc);
  guy.position.set(-1300 + walkRate() * sc * ph, 0, 1150);
  scene.add(guy);

  // A slow glide up and across the slope; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [-1700, 800 * back, 4000 * back], [-500, 1150 * back, 3500 * back], [0, 500, 200]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

