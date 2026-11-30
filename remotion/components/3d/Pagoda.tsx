// @ts-nocheck: written by scripts/convert-3d.ts from the flat Pagoda.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, k01, tall, mix, STAND } from "./kit.ts";

// A pagoda in an earthquake: the tiers sway like a snake around the free-hanging central pillar, and it stands.
// A temple courtyard; the hooded figure braces at the pagoda's foot while the camera glides in.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const big = tall(t);
  const peak = hit ?? dur * 0.3;
  const quake = k01(f, Math.max(0, peak - dur * 0.1), peak) * (1 - k01(f, dur * 0.75, dur * 0.9));
  const gx = Math.sin(f * 1.3) * 14 * quake;

  const scene = new THREE.Scene();
  const mesh = (geo, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);

  // The courtyard floor, a gravel path to the steps, a low back wall and two stone lanterns.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const world = new THREE.Group();
  world.position.x = gx;
  scene.add(world);
  const dark = stone("#262626");
  const mid = stone("#555555");
  box(700, 4, 2600, stone("#555555", "concrete", 4), 0, 2, 1950, world);
  box(6500, 260, 140, dark, 0, 130, -1900, world);
  for (const x of [-1400, 1400]) {
    box(110, 260, 110, mid, x, 130, -300, world);
    box(220, 60, 220, dark, x, 290, -300, world);
  }
  box(1300, 150, 1300, mid, 0, 75, 0, world);
  box(600, 70, 220, mid, 0, 35, 750, world);

  // Five tiers, each an open frame (slab, four posts, a square roof) swaying opposite to its neighbour.
  const slab = stone("#3a3a3a", "wood");
  const post = stone("#1a1a1a", "wood");
  const roof = stone("#777777");
  for (let i = 0; i < 5; i++) {
    const wd = 1000 - i * 130;
    const y0 = 150 + i * 320;
    const sw = Math.sin(f / 4 + i * 1.4) * 40 * quake * (i % 2 ? 1 : -1);
    const tier = new THREE.Group();
    tier.position.set(sw, 0, 0);
    tier.rotation.z = -sw * 0.0006;
    world.add(tier);
    box(wd * 0.8, 30, wd * 0.8, slab, 0, y0 + 15, 0, tier);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(40, 220, 40, post, a * wd * 0.35, y0 + 140, b * wd * 0.35, tier);
    const r = mesh(new THREE.ConeGeometry(wd * 0.78, 120, 4), roof, 0, y0 + 310, 0, tier);
    r.rotation.y = Math.PI / 4;
    // Bells hang from the eaves of the lower two roofs and swing all the time, wildly in the quake.
    if (i < 2) {
      const c = (wd * 0.78) / Math.SQRT2;
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b], k) => {
        const piv = new THREE.Group();
        piv.position.set(a * c * 0.95, y0 + 255, b * c * 0.95);
        piv.rotation.z = Math.sin(f / 9 + k * 1.7) * 0.25 + Math.sin(f / 3 + k) * 0.6 * quake;
        tier.add(piv);
        const bell = mesh(new THREE.ConeGeometry(28, 70, 8), dark, 0, -45, 0, piv);
        bell.rotation.x = Math.PI;
      });
    }
    if (i === 4) {
      mesh(new THREE.CylinderGeometry(12, 12, 420, 8), stone("#999999", "metal"), 0, y0 + 500, 0, tier);
      for (let j = 0; j < 4; j++) mesh(new THREE.CylinderGeometry(70 - j * 12, 70 - j * 12, 16, 16), stone("#999999", "metal"), 0, y0 + 400 + j * 60, 0, tier);
    }
  }

  // The central pillar, hanging free above the plinth: the one bright thing, barely moving.
  const pillar = mesh(new THREE.CylinderGeometry(36, 36, 1610, 16), toon("#ffffff"), Math.sin(f / 4) * 6 * quake, 1015, 0, world);
  pillar.castShadow = true;

  // The hooded figure braces at the foot of the pagoda and looks up at it.
  const brace = { ...STAND, t: 10, ls: 50, le: 75, rs: 30, re: 55, lh: 18, lk: -6, rh: -14, rk: -22 };
  const guy = hooded({ pose: mix(STAND, brace, quake), headDown: -25 });
  guy.scale.setScalar(1.35);
  guy.position.set((big ? -520 : -950) + gx * 0.6, 0, big ? 1100 : 800);
  guy.rotation.y = -0.35;
  scene.add(guy);

  const b = big ? 1.35 : 1;
  const camera = dolly(f, dur, [1600 * b, 900 * b, 4300 * b], [800 * b, 700 * b, 3600 * b], [big ? -100 : -200, big ? 1000 : 1050, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

