// @ts-nocheck: written by scripts/convert-3d.ts from the flat Port.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, VICTORY, k01, tall } from "./kit.ts";

// A port crane lifts a shipping container off a ship and sets it on the dock stack.
// A dock world: a ship in dark water on the left, a gantry crane over the quay, a two-high stack on the right.
// The trolley lifts the bright container off the deck, runs it along the boom, and settles it on the stack
// (on `hit` when given); the hooded docker signals it in, then throws both arms up. The camera glides slowly.
const settle = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) };

const box = (g, w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
};

// A shipping container 700 long, 300 high, 300 deep; its origin is the bottom centre.
const container = (mat, rib) => {
  const g = new THREE.Group();
  box(g, 700, 300, 300, mat, 0, 150, 0);
  [-240, -120, 0, 120, 240].forEach((x) => box(g, 22, 250, 312, rib, x, 150, 0));
  box(g, 712, 18, 312, rib, 0, 291, 0);
  return g;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const v = tall(t);
  const scene = new THREE.Scene();

  // Beats in the original's order; the set-down lands on `hit` (original: 80% of dur).
  const land = Math.min(Math.max(hit ?? dur * 0.8, dur * 0.4), dur * 0.9);
  const up = k01(f, land * 0.125, land * 0.375);
  const across = k01(f, land * 0.375, land * 0.75);
  const down = k01(f, land * 0.75, land, settle);
  const cheer = k01(f, land, land + 12);

  const sea = stone("#1a1a1a", "concrete", 10);
  const quay = stone("#3a3a3a", "concrete", 8);
  const hull = stone("#262626", "metal", 4);
  const steel = stone("#999999", "metal", 2);
  const boxMat = stone("#555555", "metal", 2);
  const boxRib = stone("#777777", "metal", 2);
  const world = new THREE.Group();
  scene.add(world);

  // Water, the quay slab and its edge, and slow rolling wave lines.
  box(world, 9000, 20, 7000, sea, -2500, -130, 0);
  box(world, 4000, 300, 4000, quay, 2000, -150, 0);
  box(world, 40, 30, 4000, stone("#777777"), 20, 15, 0);
  for (let i = 0; i < 9; i++) {
    const x = -4200 + ((i * 530 + f * 5) % 4100);
    box(world, 360, 8, 14, stone("#555555"), x, -116, -1400 + ((i * 97) % 300) * 9);
  }

  // The ship: hull, bridge cabin, a container left on deck.
  const ship = new THREE.Group();
  ship.position.y = Math.sin(f / 22) * 6;
  world.add(ship);
  box(ship, 1900, 380, 760, hull, -1300, -70, 0);
  box(ship, 1940, 30, 790, stone("#777777", "metal"), -1300, 125, 0);
  box(ship, 300, 420, 600, stone("#3a3a3a", "metal"), -2050, 350, 0);
  box(ship, 320, 40, 620, stone("#999999", "metal"), -2050, 580, 0);
  const deckBox = container(boxMat, boxRib);
  deckBox.position.set(-1650, 140, 0);
  ship.add(deckBox);

  // The dock stack, two high.
  [0, 300].forEach((y) => {
    const c = container(boxMat, boxRib);
    c.position.set(1100, y, 0);
    world.add(c);
  });

  // The gantry crane: two leg frames straddling the lane, a long boom along x.
  const top = 1750;
  [-150, 1750].forEach((x) => {
    [-560, 560].forEach((z) => box(world, 70, top, 70, steel, x, top / 2, z));
    box(world, 90, 90, 1210, steel, x, top - 45, 0);
    box(world, 60, 60, 1190, steel, x, 600, 0);
  });
  box(world, 4600, 90, 120, steel, -150, top + 40, -480);
  box(world, 4600, 90, 120, steel, -150, top + 40, 480);
  box(world, 70, 500, 70, steel, 800, top + 300, 0);

  // Trolley, cable and spreader carrying the bright container.
  const fromX = -950, toX = 1100, fromY = 140, liftY = 1100, toY = 600;
  const cx = fromX + (toX - fromX) * across;
  const cy = down > 0 ? liftY + (toY - liftY) * down : fromY + (liftY - fromY) * up;
  const sw = Math.sin(f / 8) * 40 * up * (1 - down);
  box(world, 260, 80, 1080, stone("#bbbbbb", "metal"), cx, top + 10, 0);
  const spTop = cy + 340;
  const len = top - 30 - spTop;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, len, 8), stone("#bbbbbb", "metal"));
  cable.position.set(cx + sw / 2, spTop + len / 2, 0);
  cable.rotation.z = Math.atan2(sw, len);
  world.add(cable);
  const load = new THREE.Group();
  load.position.set(cx + sw, cy, 0);
  load.rotation.z = sw * 0.0012;
  box(load, 660, 36, 260, stone("#777777", "metal"), 0, 322, 0);
  const lifted = container(toon("#dddddd"), toon("#ffffff"));
  load.add(lifted);
  world.add(load);

  // The docker on the quay, waving the load in, then both arms up when it settles.
  const wave = { ...STAND, ls: 15, le: 25, rs: 150 + Math.sin(f / 6) * 25, re: 165 };
  const guy = hooded({ pose: mix(wave, VICTORY, cheer), headDown: -20 + cheer * 10 });
  guy.scale.setScalar(v ? 1.5 : 1.3);
  guy.position.set(v ? 600 : 500, 0, v ? 1600 : 950);
  guy.rotation.y = -2.1;
  scene.add(guy);

  // One slow glide; the tall canvas stands further back and to the right so ship, crane, stack and docker fit.
  const camera = v
    ? dolly(f, dur, [1700, 1900, 6600], [1250, 1700, 5900], [-100, 700, 0], 50)
    : dolly(f, dur, [-600, 1300, 4700], [200, 1100, 4100], [-100, 650, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

