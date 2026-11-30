// @ts-nocheck: written by scripts/convert-3d.ts from the flat Castle.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, dolly, walk, walkRate, k01, tall, stone, toon, STAND } from "./kit.ts";

// A castle: walls and towers rise around the keep, then the drawbridge drops over the moat.
// The hooded figure waits on the far bank looking up; once the bridge lands, it walks toward the gate.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const drop0 = hit ?? dur * 0.7;
  const drop1 = drop0 + dur * 0.15;
  const k = k01(f, 0, Math.max(10, Math.min(dur * 0.65, drop0 - 10)));
  const bridge = k01(f, drop0, drop1, { easing: Easing.out(Easing.bounce) });

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const rod = (a, b, mat) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const m = add(new THREE.CylinderGeometry(9, 9, dir.length(), 8), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  };

  // Ground on both banks, with the moat's water sunk between them (z 20..480).
  const earth = stone("#3a3a3a", "concrete", 10);
  box(9000, 100, 5020, earth, 0, -50, 20 - 2510);
  box(9000, 100, 4520, earth, 0, -50, 480 + 2260);
  box(9000, 20, 470, stone("#262626", "metal", 6), 0, -50, 250);
  const ripple = stone("#777777", "metal");
  for (let i = 0; i < 14; i++) {
    const x = (((i * 397) % 3600) + f * (2 + (i % 3))) % 3600 - 1800;
    box(160 + (i * 37) % 120, 4, 10, ripple, x, -38 + Math.sin(f * 0.1 + i) * 2, 60 + ((i * 97) % 380));
  }

  // The castle rises part by part, in the original's order: wall, left tower, right tower, keep.
  const rise = (i) => 0.12 + 0.88 * Math.max(0, Math.min(1, k * 4 - i));
  const wallM = stone("#777777", "concrete", 4);
  const towerM = stone("#777777", "concrete", 3);
  const keepM = stone("#999999", "concrete", 3);

  const wallH = 900 * rise(0);
  box(1800, wallH, 200, wallM, 0, wallH / 2, -100);
  if (rise(0) >= 1) for (let x = -870; x <= 870; x += 145) box(72, 70, 210, wallM, x, wallH + 35, -100);

  [[-1000, 1], [1000, 2]].forEach(([x, i]) => {
    const h = 1300 * rise(i);
    add(new THREE.CylinderGeometry(220, 240, h, 24), towerM, x, h / 2, -100);
    if (rise(i) >= 1) for (let j = 0; j < 8; j++) {
      const a = (j / 8) * Math.PI * 2;
      box(80, 80, 80, towerM, x + Math.cos(a) * 200, h + 40, -100 + Math.sin(a) * 200);
    }
  });

  const keepH = 1700 * rise(3);
  box(760, keepH, 600, keepM, 0, keepH / 2, -700);
  if (rise(3) >= 1) for (let x = -340; x <= 340; x += 136) {
    box(68, 80, 68, keepM, x, keepH + 40, -430);
    box(68, 80, 68, keepM, x, keepH + 40, -970);
  }

  // The gate grows with the wall; the drawbridge (the one bright thing) is hinged at its foot.
  const gateK = Math.min(1, (wallH - 80) / 520);
  box(360, 520 * gateK, 12, stone("#1a1a1a"), 0, (520 * gateK) / 2, 4);
  const hinge = new THREE.Group();
  hinge.position.set(0, 0, 6);
  hinge.rotation.x = (Math.PI / 2) * bridge;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(340, 500, 30), toon("#dddddd"));
  deck.position.set(0, 250, 15);
  deck.castShadow = true;
  hinge.add(deck);
  hinge.scale.y = Math.max(0.05, gateK);
  scene.add(hinge);
  if (gateK >= 1) {
    const a = (Math.PI / 2) * bridge;
    const chain = stone("#bbbbbb", "metal");
    [-160, 160].forEach((x) => rod(new THREE.Vector3(x, 620, 12), new THREE.Vector3(x, 500 * Math.cos(a), 6 + 500 * Math.sin(a)), chain));
  }

  // The character on the near bank, turned toward the gate; it starts walking once the bridge lands.
  const sc = 1.4;
  const yaw = Math.atan2(400, 700);
  const wk = k01(f, drop1 + 4, Math.max(drop1 + 10, dur * 0.95));
  const ph = wk * 10;
  const guy = hooded({ pose: wk > 0 && wk < 1 ? walk(ph) : STAND, headDown: wk > 0 ? -5 : -18 });
  guy.scale.setScalar(sc);
  guy.rotation.y = yaw;
  const d = walkRate() * sc * ph;
  guy.position.set(-700 + Math.cos(yaw) * d, 0, 900 - Math.sin(yaw) * d);
  scene.add(guy);

  // One slow glide in from the front-right; the tall canvas stands back and widens the lens.
  const tl = tall(t);
  const b = tl ? 1.35 : 1;
  const camera = dolly(
    f,
    dur,
    [1500 * b, 1000 * b, 3700 * b],
    [900 * b, 800 * b, 3000 * b],
    [-100, 550, -150],
    tl ? 55 : 40
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

