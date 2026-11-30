// @ts-nocheck: written by scripts/convert-3d.ts from the flat Canal.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, mix, k01, tall } from "./kit.ts";

// A canal lock: the chamber fills, the boat rises, the upper gate lifts on its frame and the boat sails on upstream,
// while the keeper on the bank winds the winch; the camera drifts along the lock from the low side.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const H = Math.min(Math.max(hit ?? dur * 0.6, dur * 0.3), dur * 0.7);
  const fill = k01(f, 0, H);
  const gate = k01(f, H, H + dur * 0.15);
  const go2 = k01(f, H + dur * 0.15, dur * 0.92);
  const low = -300, high = -60;
  const lvl = low + (high - low) * fill;
  const isTall = tall(t);

  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z, parent?) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);

  // The banks, the canal bed and the stone coping along both edges of the cut.
  const bank = stone("#3a3a3a", "concrete", 10);
  const cope = stone("#777777", "concrete", 6);
  const metal = stone("#555555", "metal");
  const wood = stone("#555555", "wood");
  const water = stone("#262626", "metal", 4);
  box(7000, 400, 2650, bank, 0, -200, 1675);
  box(7000, 400, 2650, bank, 0, -200, -1675);
  box(7000, 40, 700, stone("#1a1a1a"), 0, -420, 0);
  box(7000, 30, 90, cope, 0, 15, 395);
  box(7000, 30, 90, cope, 0, 15, -395);

  // Warehouses on the far bank, fading into the haze.
  for (let i = 0; i < 5; i++) {
    const h = 700 + ((i * 97) % 300) * 2;
    box(1100, h, 600, stone("#3a3a3a", "concrete", 3), -2800 + i * 1400, h / 2, -1700 - ((i * 53) % 300));
  }

  // Water: the low canal, the chamber (rising), the high canal behind the upper gate.
  box(2630, 100, 700, water, -2185, -350, 0);
  box(2630, high + 400, 700, water, 2185, (high - 400) / 2, 0);
  box(1740, lvl + 400, 700, water, 0, (lvl - 400) / 2, 0);

  // Gates: the lower one stays shut; the upper one lifts up its frame.
  const gateMat = stone("#555555", "wood", 2);
  box(60, 440, 700, gateMat, -900, -180, 0);
  box(500, 30, 30, wood, -1150, 60, 330);
  box(60, 440, 700, gateMat, 900, -180 + gate * 480, 0);
  box(80, 900, 80, metal, 900, 450, 430);
  box(80, 900, 80, metal, 900, 450, -430);
  box(90, 80, 960, metal, 900, 900, 0);
  box(16, 900 - (40 + gate * 480), 16, metal, 900, (900 + 40 + gate * 480) / 2, 0);

  // Water rushing in under the upper gate while the chamber fills.
  if (fill < 1) {
    for (let i = 0; i < 7; i++) {
      const u = ((f + i * 4.3) % 30) / 30;
      const b = add(new THREE.SphereGeometry(26, 12, 8), stone("#dddddd"), 840 - u * 380, lvl + 8 + Math.sin(u * Math.PI) * 30, ((i * 97) % 500) - 250);
      b.scale.setScalar(1.2 - u);
    }
  }

  // The boat: the one bright thing, riding on the water level, then sailing out upstream.
  const boat = new THREE.Group();
  const hull = new THREE.Shape();
  hull.moveTo(-560, 60);
  hull.lineTo(560, 60);
  hull.lineTo(440, -120);
  hull.lineTo(-440, -120);
  hull.closePath();
  const hg = new THREE.ExtrudeGeometry(hull, { depth: 320, bevelEnabled: false });
  hg.translate(0, 0, -160);
  add(hg, toon("#dddddd"), 0, 0, 0, boat);
  box(400, 190, 250, toon("#999999"), -120, 155, 0, boat);
  box(40, 140, 40, toon("#555555"), 200, 130, 0, boat);
  boat.position.set(-40 + go2 * (isTall ? 1900 : 2300), lvl + Math.sin(f * 0.08) * 6, 0);
  boat.rotation.z = Math.sin(f * 0.06) * 0.012;
  scene.add(boat);

  // The keeper's winch beside the gate frame, its wheel turning while the paddles and gate are wound.
  const winding = gate < 1;
  box(70, 170, 70, metal, 1070, 85, 620);
  const wheel = add(new THREE.TorusGeometry(70, 12, 8, 24), metal, 1070, 190, 665);
  wheel.rotation.z = winding ? f * (fill < 1 ? 0.12 : 0.25) : H * 0.2;
  box(140, 14, 14, metal, 1070, 190, 665).rotation.z = wheel.rotation.z;

  // The keeper winds, then straightens up to watch the boat go.
  const c = Math.sin(f * (fill < 1 ? 0.12 : 0.25));
  const crank = { ...STAND, t: 22, ls: 75 + 25 * c, le: 100 + 25 * c, rs: 75 - 25 * c, re: 100 - 25 * c };
  const rest = k01(f, H + dur * 0.15, H + dur * 0.22);
  const guy = hooded({ pose: mix(crank, STAND, rest), headDown: rest > 0.5 ? -5 : 15 });
  guy.scale.setScalar(1.6);
  guy.position.set(1260, 0, 640);
  guy.rotation.y = Math.PI - rest * 0.5;
  scene.add(guy);

  // A slow drift along the lock from the low side; the aim follows the boat as it leaves.
  const back = isTall ? 1.45 : 1;
  const camera = dolly(f, dur, [-1600, 2200 * back, 4200 * back], [-700, 1700 * back, 3400 * back], [200, -150, 0]);
  camera.lookAt(200 + go2 * 600, -150, 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

