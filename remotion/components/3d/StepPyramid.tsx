// @ts-nocheck: written by scripts/convert-3d.ts from the flat StepPyramid.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, STAND, k01, pop, tall } from "./kit.ts";

// A stepped temple-pyramid: terraces stack up, a staircase climbs the front to the shrine.
// The base terraces stand from the first frame; the rest rise one by one with the stairs climbing beside them,
// and on the hit the bright shrine rises on the top while a hooded visitor walks up and looks up at it.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const isTall = tall(t);
  const hitF = Math.min(hit ?? dur * 0.5, dur * 0.85);
  const scene = new THREE.Scene();

  // The plaza floor.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#262626", "concrete", 18));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Terraces: square slabs, each 300 narrower than the one below. Two stand already; the rest rise by the hit.
  const n = 7, lh = 180, base = 2600, step = 300;
  const k = 2 + k01(f, 0, hitF * 0.95) * (n - 2);
  const light = stone("#999999", "concrete", 4);
  const dark = stone("#777777", "concrete", 4);
  for (let i = 0; i < n; i++) {
    const u = Math.max(0, Math.min(1, k - i));
    if (u <= 0) continue;
    const w = base - i * step;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, lh, w), i % 2 ? dark : light);
    slab.scale.y = u;
    slab.position.set(0, i * lh + (lh * u) / 2, 0);
    slab.castShadow = slab.receiveShadow = true;
    scene.add(slab);
  }
  const built = Math.min(k, n) * lh;

  // The staircase up the front face: four steps per terrace, climbing as the terraces rise.
  const stairMat = stone("#555555", "concrete", 2);
  const steps = Math.floor(Math.min(k, n) * 4);
  for (let j = 0; j < steps; j++) {
    const h = (j + 1) * (lh / 4);
    const front = base / 2 + 150 - j * (step / 2 / 4);
    const st = new THREE.Mesh(new THREE.BoxGeometry(340, h, front), stairMat);
    st.position.set(0, h / 2, front / 2);
    st.castShadow = st.receiveShadow = true;
    scene.add(st);
  }
  // Low side walls framing the stairs.
  for (const sx of [-200, 200]) {
    const len = Math.hypot(built, (built / lh) * (step / 2));
    const rail = new THREE.Mesh(new THREE.BoxGeometry(60, 60, len), stone("#3a3a3a"));
    const zMid = base / 2 + 150 - ((built / lh) * (step / 2)) / 2;
    rail.position.set(sx, built / 2 + 30, zMid);
    rail.rotation.x = Math.atan2(built, (built / lh) * (step / 2));
    rail.castShadow = true;
    scene.add(rail);
  }

  // The shrine: the one bright thing, rising out of the top terrace on the hit.
  const r = k01(f, hitF, hitF + 24, pop);
  if (r > 0) {
    const topY = n * lh;
    const shrine = new THREE.Mesh(new THREE.BoxGeometry(520, 380, 460), toon("#ffffff"));
    shrine.scale.y = Math.max(0.01, r);
    shrine.position.set(0, topY + (380 * r) / 2, -60);
    shrine.castShadow = true;
    scene.add(shrine);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(600, 50, 540), toon("#dddddd"));
    roof.position.set(0, topY + 380 * r + 25 * r, -60);
    roof.scale.y = Math.max(0.01, r);
    scene.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(150, 240 * r, 20), new THREE.MeshBasicMaterial({ color: "#000000" }));
    door.position.set(0, topY + 120 * r, 172);
    scene.add(door);
  }

  // The visitor walks in from the right, stops before the steps and looks up at the top.
  const sc = isTall ? 1.5 : 1.3;
  const go = k01(f, 0, dur * 0.55);
  const ph = go * 8 * Math.PI;
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: go < 1 ? 0 : -25 });
  guy.scale.setScalar(sc);
  guy.rotation.y = Math.PI;
  guy.position.set((isTall ? 1150 : 1500) + 8 * Math.PI * walkRate() * sc * (1 - go), 0, isTall ? 2300 : 1700);
  scene.add(guy);

  // One slow glide in and around toward the front of the pyramid; the Short stands further back and higher.
  const b = isTall ? 1.6 : 1;
  const camera = dolly(
    f,
    dur,
    [2200 * b, 900 * b, 5600 * b],
    [900 * b, 1150 * b, 4700 * b],
    [isTall ? 300 : 450, isTall ? 900 : 800, 300],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

