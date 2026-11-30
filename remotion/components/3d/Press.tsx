// @ts-nocheck: written by scripts/convert-3d.ts from the flat Press.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, dolly, k01, cyc, mix, STAND, tall, stone, toon } from "./kit.ts";

// Holding up a hydraulic press that's crushing down: the hooded figure strains under the slab
// (dust trickling off it), then on the hit word drives it back up and stands tall, head lifting.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const scene = new THREE.Scene();
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const cyl = (r, h, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The workshop: concrete floor, a dark back wall, a few crates in the haze.
  box(7000, 20, 7000, stone("#3a3a3a", "concrete", 10), 0, -10, 0);
  box(7000, 2400, 60, stone("#262626", "concrete", 8), 0, 1200, -1600);
  box(300, 300, 300, stone("#555555", "wood"), -1500, 150, -900);
  box(260, 260, 260, stone("#3a3a3a", "wood"), -1450, 430, -880);
  box(340, 240, 300, stone("#555555", "wood"), 1600, 120, -1000);

  // Timing: strain under the load, then the push lands on the hit word and is done by 90%.
  const h0 = hit ?? dur * 0.5;
  const push = k01(f, h0, Math.max(h0 + 10, dur * 0.9));
  const shake = Math.sin(f * 2) * 6 * (1 - push);

  // The press frame: bed, two columns, crossbeam, ram housing.
  const colX = narrow ? 480 : 700;
  const metal = stone("#555555", "metal", 2);
  const dark = stone("#262626", "metal", 2);
  const bed = 40;
  box(colX * 2 + 260, bed, 700, dark, 0, bed / 2, 0);
  [-1, 1].forEach((d) => box(120, 1500, 160, metal, d * colX, 750, 0));
  box(colX * 2 + 300, 180, 240, metal, 0, 1560, 0);
  cyl(150, 220, dark, 0, 1360, 0);

  // The crushing slab (the one bright thing) and the ram above it.
  const plateBottom = bed + 470 + push * 90 + shake;
  const plateH = 110;
  const plate = box(colX * 2 - 140, plateH, 560, toon("#dddddd"), 0, plateBottom + plateH / 2, 0);
  plate.rotation.z = Math.sin(f * 1.3) * 0.004 * (1 - push);
  const ramTop = 1250;
  const ramLen = ramTop - (plateBottom + plateH);
  cyl(80, ramLen, stone("#999999", "metal"), 0, plateBottom + plateH + ramLen / 2, 0);

  // Dust trickling off the slab's edge while it bears down.
  if (push < 1) {
    for (let i = 0; i < 5; i++) {
      const u = cyc(f, 22, i * 5);
      const d = new THREE.Mesh(new THREE.SphereGeometry(9, 8, 8), stone("#bbbbbb"));
      d.position.set((i - 2) * 140 + ((i * 97) % 40), plateBottom - u * (plateBottom - bed), 290);
      d.scale.setScalar((1 - u) * (1 - push));
      scene.add(d);
    }
  }

  // The figure: crouched and straining, arms overhead, then standing tall as the slab goes up.
  const crouch = { ...STAND, ls: 168, le: 160, rs: 168, re: 160, lh: 35, lk: -25, rh: 10, rk: -40 };
  const tallPose = { ...STAND, ls: 176, le: 178, rs: 176, re: 178, lh: 8, lk: 0, rh: -6, rk: -6 };
  const guy = hooded({ pose: mix(crouch, tallPose, push), headDown: -10 + 20 * (1 - push) });
  guy.rotation.y = -Math.PI / 2;
  guy.position.set(Math.sin(f * 2.3) * 4 * (1 - push), bed, 60);
  scene.add(guy);

  // One slow glide across the front of the press, low, looking slightly up at the slab.
  const back = narrow ? 1.35 : 1;
  const camera = dolly(
    f,
    dur,
    [-900 * back, 420, 2700 * back],
    [700 * back, 520, 2500 * back],
    [0, narrow ? 620 : 680, 0],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

