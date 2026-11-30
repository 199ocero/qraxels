// @ts-nocheck: written by scripts/convert-3d.ts from the flat Ceiling.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, VICTORY, k01, tall } from "./kit.ts";

// Shattering a glass ceiling from below: the hooded figure rises with both arms up, the glass cracks,
// then bursts into shards as it punches through and keeps rising; the camera drifts up and in.
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const at = hit ?? dur * 0.5;
  const broke = f >= at;
  const age = f - at;
  const CY = 900;
  const scene = new THREE.Scene();

  // The hall: a concrete floor, a dark back wall, four pillars and a metal frame holding the glass.
  scene.add(box(7000, 20, 7000, stone("#3a3a3a", "concrete", 10), 0, -10, 0));
  scene.add(box(7000, 3200, 40, stone("#262626", "concrete", 8), 0, 1600, -1600));
  const metal = stone("#777777", "metal");
  const pillar = stone("#555555", "concrete");
  [[-950, -650], [950, -650], [-950, 650], [950, 650]].forEach(([x, z]) => scene.add(box(80, CY, 80, pillar, x, CY / 2, z)));
  scene.add(box(1980, 40, 40, metal, 0, CY, -650));
  scene.add(box(1980, 40, 40, metal, 0, CY, 650));
  scene.add(box(40, 40, 1340, metal, -950, CY, 0));
  scene.add(box(40, 40, 1340, metal, 950, CY, 0));

  // The glass ceiling: the one thing the line is about, in the bright toon grey.
  const glass = toon("#dddddd");
  glass.transparent = true;
  glass.opacity = broke ? Math.max(0, 1 - age / 40) : 0.6;
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 4; j++) {
      const gx = -750 + i * 300;
      const gz = -450 + j * 300;
      if (!broke) {
        scene.add(box(290, 16, 290, glass, gx, CY, gz));
        continue;
      }
      if (glass.opacity <= 0) continue;
      // Two shards per pane, thrown outward from the hole, arcing up then falling.
      for (let h = 0; h < 2; h++) {
        const len = Math.hypot(gx, gz) || 1;
        const sp = 10 + ((i * 97 + j * 31 + h * 53) % 12);
        const sx = gx + (h ? 70 : -70) + (gx / len) * sp * age;
        const sz = gz + (gz / len) * sp * age * 0.6;
        const sy = CY + age * (18 + ((i + j + h) % 3) * 6) - age * age * 0.8;
        const sh = box(170 - h * 40, 12, 140 + h * 30, glass, sx, Math.max(10, sy), sz);
        const dir = (i + j + h) % 2 ? 1 : -1;
        sh.rotation.set(age * 0.14 * dir, age * 0.05, age * 0.1 * -dir);
        scene.add(sh);
      }
    }
  }

  // Cracks spreading from the centre in the last moments before impact.
  const crack = k01(f, at - 24, at);
  if (!broke && crack > 0) {
    const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    for (let i = 0; i < 7; i++) {
      const a = (i * 360) / 7 * (Math.PI / 180) + 0.3;
      const L = (260 + ((i * 97) % 200)) * crack;
      const c = box(L, 6, 8, white, Math.cos(a) * L / 2, CY - 12, Math.sin(a) * L / 2);
      c.rotation.y = -a;
      c.castShadow = false;
      scene.add(c);
    }
  }

  // The shock ring at the moment of breaking.
  if (broke && age < 12) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(120 + age * 70, 14, 8, 48),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 1 - age / 12 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, CY, 0);
    scene.add(ring);
  }

  // The figure rises, accelerating into the glass, then bursts through and keeps going.
  const k = k01(f, 0, at, { easing: Easing.in(Easing.quad) });
  const after = broke ? k01(f, at, at + 40, { easing: Easing.out(Easing.cubic) }) : 0;
  const y = 30 + k * (CY - 590) + after * 520;
  const guy = hooded({ pose: { ...VICTORY, ls: 175, le: 178, rs: -175, re: -178, lh: 8, lk: -12, rh: -6, rk: -16 }, headDown: -15 });
  guy.position.set(0, y, 0);
  guy.rotation.y = -Math.PI / 2;
  scene.add(guy);

  // One slow drift up and in; the tall canvas stands further back.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [-700, 250 * back, 3000 * back], [400, 650 * back, 2500 * back], [0, 800, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

