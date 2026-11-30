// @ts-nocheck: written by scripts/convert-3d.ts from the flat Anvil.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, dolly, STAND, k01, tall } from "./kit.ts";

// A hammer strikes glowing metal on an anvil; sparks fly.
// In a dim stone forge the hooded smith swings a hammer down on a white-hot bar every 24 frames;
// sparks spray from each blow, and on the hit the biggest blow lands: the bar flattens and the sparks burst wide.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const H = hit ?? dur * 0.5;
  const scene = new THREE.Scene();
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The forge: stone floor, a dark back wall, a cold hearth, a water barrel, a rack of tools.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  box(6000, 1600, 60, stone("#262626", "concrete", 8), 0, 800, -800);
  box(520, 420, 300, stone("#555555", "concrete", 2), 900, 210, -600);
  box(320, 160, 40, stone("#1a1a1a"), 900, 200, -440);
  box(140, 900, 140, stone("#555555", "concrete", 2), 900, 870, -620);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(110, 100, 220, 24), stone("#555555", "wood"));
  barrel.position.set(-650, 110, -450);
  barrel.castShadow = true;
  scene.add(barrel);
  box(700, 30, 60, stone("#555555", "wood"), -250, 600, -760);
  for (let i = 0; i < 4; i++) box(18, 260, 18, stone("#777777", "metal"), -500 + i * 150, 460, -740);

  // The anvil on its wooden stump.
  const AX = 300;
  const iron = stone("#777777", "metal");
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(120, 130, 90, 24), stone("#555555", "wood"));
  stump.position.set(AX, 45, 0);
  stump.castShadow = stump.receiveShadow = true;
  scene.add(stump);
  box(200, 40, 130, iron, AX, 110, 0);
  box(100, 60, 80, iron, AX, 160, 0);
  box(300, 40, 110, iron, AX, 210, 0);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(48, 150, 20), iron);
  horn.rotation.z = -Math.PI / 2;
  horn.position.set(AX + 225, 215, 0);
  horn.castShadow = true;
  scene.add(horn);

  // The swing: lift for 60% of each 24-frame beat, then drop fast; a strike lands exactly on the hit.
  const u = ((((f - H) % 24) + 24) % 24) / 24;
  const lift = u < 0.6 ? Math.sin((u / 0.6) * Math.PI * 0.5) : 1 - ((u - 0.6) / 0.4) ** 2;
  const a = 92 + 100 * lift;
  const since = u * 24;
  const big = f >= H && f < H + 24;

  // The one glowing thing: the white-hot bar, flattened and lengthened by the big blow.
  const flat = k01(f, H - 1, H + 6);
  const squish = since < 4 ? 1 - 0.25 * (1 - since / 4) : 1;
  const bar = box(150 + 60 * flat, 20 * (1 - 0.35 * flat) * squish, 44 + 10 * flat, new THREE.MeshBasicMaterial({ color: "#ffffff" }), AX - 20, 0, 0);
  bar.position.y = 230 + bar.geometry.parameters.height * bar.scale.y / 2;

  // The smith, both arms following the hammer.
  const lean = 8 + 14 * (1 - lift);
  const guy = hooded({ pose: { ...STAND, t: lean, ls: a, le: a, rs: a, re: a }, headDown: 10 });
  guy.position.set(-40, 0, 0);
  scene.add(guy);

  // The hammer pivots at the shoulders; handle runs from the hands to the head.
  const ham = new THREE.Group();
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(10, 12, 210, 12), stone("#999999", "wood"));
  wood.position.y = -215;
  wood.castShadow = true;
  ham.add(wood);
  const head = new THREE.Mesh(new THREE.BoxGeometry(56, 90, 60), stone("#bbbbbb", "metal"));
  head.position.y = -330;
  head.castShadow = true;
  ham.add(head);
  ham.position.set(-20, 280, 30);
  ham.rotation.z = (a * Math.PI) / 180;
  scene.add(ham);

  // Sparks fly from every blow; the big one throws twice as many, twice as far.
  const sparkMat = new THREE.MeshBasicMaterial({ color: "#dddddd" });
  const n = big ? 26 : 12;
  const sp = big ? 1.7 : 1;
  if (since < 15) {
    for (let i = 0; i < n; i++) {
      const dx = ((i * 37) % 13 - 6) / 6;
      const dz = ((i * 53) % 11 - 5) / 5;
      const up = 0.7 + ((i * 29) % 7) / 10;
      const s = since;
      const m = new THREE.Mesh(new THREE.SphereGeometry(big ? 8 : 6, 8, 6), sparkMat);
      m.position.set(AX - 20 + dx * s * 16 * sp, 250 + up * s * 15 * sp - 1.2 * s * s, dz * s * 11 * sp);
      if (m.position.y > 0) scene.add(m);
    }
  }

  // A slow glide in from the front-left; the Short stands further back so smith and anvil both fit.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [-520, 700 * back, 1550 * back], [-160, 580 * back, 1250 * back], [180, 300, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

