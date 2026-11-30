// @ts-nocheck: written by scripts/convert-3d.ts from the flat Vise.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// A wallet squeezed in a bench vise in a grey workshop: the hooded worker cranks the handle, the jaws close in,
// the wallet bulges and, on the hit, coins start popping out of it and bouncing onto the bench.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const hitF = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  // The workshop: concrete floor, a back wall with a shelf, a heavy wooden bench.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  box(9000, 2600, 40, stone("#3a3a3a", "concrete", 8), 0, 1300, -900);
  box(1600, 30, 220, stone("#555555", "wood", 3), -700, 900, -780);
  [-1200, -900, -550].forEach((x, i) => box(140 + i * 30, 160 + i * 40, 140, stone("#555555", "metal"), x, 995 + i * 20, -780));
  const wood = stone("#555555", "wood", 4);
  box(2400, 40, 640, wood, 0, 170, 0);
  [-1100, 1100].forEach((x) => [-260, 260].forEach((z) => box(50, 150, 50, stone("#3a3a3a", "wood"), x, 75, z)));

  // The squeeze: 40% of the way by the hit, closed by 85% of the scene.
  const k = 0.4 * k01(f, dur * 0.1, hitF) + 0.6 * k01(f, hitF, dur * 0.85);
  const gap = 360 - k * 170;

  // The vise: base, two jaws closing in, the screw and its turning handle.
  const metal = stone("#777777", "metal");
  const dark = stone("#3a3a3a", "metal");
  box(900, 60, 300, dark, 0, 220, 0);
  const jawT = 130;
  [-1, 1].forEach((d) => {
    box(jawT, 280, 300, metal, d * (gap / 2 + jawT / 2), 390, 0);
    box(jawT + 20, 40, 320, stone("#999999", "metal"), d * (gap / 2 + jawT / 2), 545, 0);
  });
  const rodX0 = gap / 2 + jawT;
  const rodEnd = 620;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, rodEnd - rodX0, 16), stone("#999999", "metal"));
  rod.rotation.z = Math.PI / 2;
  rod.position.set((rodX0 + rodEnd) / 2, 390, 0);
  scene.add(rod);
  const crank = new THREE.Group();
  crank.position.set(rodEnd, 390, 0);
  crank.rotation.x = k * Math.PI * 3;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 380, 12), stone("#bbbbbb", "metal"));
  crank.add(bar);
  [-1, 1].forEach((d) => {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), stone("#bbbbbb", "metal"));
    knob.position.y = d * 190;
    crank.add(knob);
  });
  scene.add(crank);

  // The wallet (the one glowing thing): narrows with the gap and bulges up as it is crushed.
  const squash = 1 - gap / 360;
  const wallet = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(360, 210, 200), toon("#dddddd"));
  wallet.add(body);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(364, 20, 204), toon("#999999"));
  flap.position.y = 50;
  wallet.add(flap);
  wallet.scale.set(gap / 360, 1 + squash * 0.9, 1 + squash * 0.25);
  wallet.position.set(0, 255 + (210 * wallet.scale.y) / 2, 0);
  scene.add(wallet);
  const top = 255 + 210 * wallet.scale.y;

  // Coins pop out of the wallet's top from the hit on, arc out and drop onto the bench.
  const coinMat = stone("#bbbbbb", "metal");
  for (let i = 0; i < 6; i++) {
    const since = f - hitF - i * 6;
    if (since < 0) continue;
    const u = (since % 32) / 32;
    const dir = i % 2 ? 1 : -1;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 10, 20), coinMat);
    const spread = 1 + ((i * 97) % 40) / 100;
    c.position.set(dir * (40 + u * 420 * spread), top + Math.sin(u * Math.PI) * 300 - u * (top - 200), ((i * 53) % 160) - 80);
    c.rotation.set(u * 9 + i, 0, u * 7 * dir);
    scene.add(c);
  }

  // The worker cranks the handle from the right, facing the vise; arms bob while the screw turns.
  const turning = f > dur * 0.1 && f < dur * 0.85 ? 1 : 0;
  const bob = Math.sin(f * 0.25) * 12 * turning;
  const guy = hooded({ pose: { ...STAND, t: 14, ls: 72 + bob, le: 88 + bob, rs: 78 - bob, re: 95 - bob }, headDown: 18 });
  guy.position.set(rodEnd + 250, 0, 60);
  guy.rotation.y = Math.PI;
  scene.add(guy);

  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // One slow glide in from the left front; the vertical canvas stands further back and higher.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(
    f,
    dur,
    [-900, 800 * back, 2600 * back],
    [-300, 700 * back, 2200 * back],
    [180, tall(t) ? 520 : 440, 0],
    40,
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

