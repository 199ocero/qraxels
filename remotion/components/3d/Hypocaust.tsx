// @ts-nocheck: written by scripts/convert-3d.ts from the flat Hypocaust.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, tall, k01, cyc, mix, STAND } from "./kit.ts";

// A Roman hypocaust: a furnace sends hot air under a floor raised on stacks of tiles, heating the room above.
// Cutaway: the furnace's fire flickers at the left, hot air rolls under the raised floor between the tile stacks,
// heat rises through the floor, and the hooded figure standing on it opens its arms as the warmth arrives (on `hit`).
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const T = tall(t);
  const k = k01(f, 0, hit ?? dur * 0.6);
  const scene = new THREE.Scene();

  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Layout: narrower on the vertical Short so furnace, floor and figure all fit.
  const Wd = T ? 1600 : 3200;
  const Dp = 1200;
  const H = 220;
  const top = H + 40;

  // The ground of the cellar and the world around it.
  add(new THREE.BoxGeometry(7000, 20, 5000), stone("#262626", "concrete", 10), 0, -10, 0);

  // Pilae: stacks of five square tiles holding the floor up.
  const tileMat = stone("#555555", "concrete", 1);
  const nx = T ? 6 : 8;
  const th = H / 5;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < 3; j++) {
      const x = -Wd / 2 + 140 + i * ((Wd - 280) / (nx - 1));
      const z = (j - 1) * 420;
      for (let q = 0; q < 5; q++) add(new THREE.BoxGeometry(130, th - 8, 130), tileMat, x, q * th + th / 2, z);
    }
  }

  // The raised floor slab, the back wall of the room, and the flue.
  add(new THREE.BoxGeometry(Wd, 40, Dp), stone("#3a3a3a", "concrete", 6), 0, H + 20, 0);
  add(new THREE.BoxGeometry(Wd, 900, 40), stone("#262626", "concrete", 6), 0, top + 450, -Dp / 2 + 20);
  add(new THREE.BoxGeometry(120, top + 1000, 80), stone("#3a3a3a", "concrete", 2), Wd / 2 - 100, (top + 1000) / 2, -Dp / 2 + 80);

  // The furnace at the left end, its mouth facing the camera.
  const fx = -Wd / 2 - 260;
  add(new THREE.BoxGeometry(500, 520, 800), stone("#1a1a1a", "concrete", 2), fx, 260, 0);
  add(new THREE.BoxGeometry(240, 260, 10), new THREE.MeshBasicMaterial({ color: "#000000" }), fx, 140, 401);
  // The fire: the one thing that gives light.
  const fire = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  for (let i = 0; i < 3; i++) {
    const fl = 1 + Math.sin(f / 3 + i * 2) * 0.15;
    const c = add(new THREE.ConeGeometry(55 - i * 10, 200, 12), fire, fx - 60 + i * 60, 30 + 100 * fl, 420);
    c.scale.y = fl * (i === 1 ? 1.15 : 0.85);
    c.castShadow = false;
  }

  // Hot air rolling from the furnace under the floor, between the stacks.
  const heat = toon("#dddddd");
  for (let i = 0; i < 12; i++) {
    const u = cyc(f, 60, i * 5);
    const r = 55 * (0.25 + 0.75 * k) * Math.sin(u * Math.PI) + 1;
    const x = -Wd / 2 - 40 + u * (Wd + 20);
    const y = 60 + ((i * 37) % 120) + Math.sin(u * 12) * 15;
    const z = (((i * 53) % 3) - 1) * 300 + 200;
    const b = add(new THREE.SphereGeometry(1, 14, 10), heat, x, y, z);
    b.scale.set(r * 1.6, r, r);
  }

  // Warmth rising through the floor into the room.
  const rise = toon("#ffffff");
  for (let i = 0; i < 6; i++) {
    const u = cyc(f, 40, i * 7);
    const r = 32 * k * (1 - u) + 1;
    const x = -Wd / 2 + 200 + i * ((Wd - 400) / 5);
    const z = ((i * 71) % 400) - 100;
    const b = add(new THREE.SphereGeometry(1, 12, 8), rise, x + Math.sin(u * 8 + i) * 25, top + 20 + u * 520, z);
    b.scale.set(r, r * 1.8, r);
  }

  // The figure on the warm floor, opening its arms as the heat arrives.
  const guy = hooded({ pose: mix(STAND, { ...STAND, ls: -40, le: -60, rs: 40, re: 60 }, k) });
  guy.scale.setScalar(T ? 1.3 : 1);
  guy.position.set(T ? 150 : 200, top, 180);
  guy.rotation.y = -0.6;
  scene.add(guy);

  // A slow glide in from the front of the cutaway.
  const camera = T
    ? dolly(f, dur, [-350, 1300, 5000], [-150, 1100, 4400], [-150, 420, 0])
    : dolly(f, dur, [-900, 1000, 3800], [-300, 800, 3000], [-200, 380, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

