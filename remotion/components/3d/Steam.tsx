// @ts-nocheck: written by scripts/convert-3d.ts from the flat Steam.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, tall } from "./kit.ts";

// A steam engine: the piston slides, the rod turns the flywheel, steam puffs out of the chimney. The engine starts
// slowly and comes up to full speed on the hit, when the glowing flywheel spins fastest and the steam is thickest.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const isTall = tall(t);
  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Speed ramps from slow to full by the hit, then holds; the angle is the exact integral, so frames match.
  const H = Math.max(1, hit ?? dur * 0.5);
  const w0 = (2 * Math.PI) / 120, w1 = (2 * Math.PI) / 40;
  const fc = Math.min(f, H);
  const a = w0 * fc + ((w1 - w0) * fc * fc) / (2 * H) + w1 * Math.max(0, f - H);
  const spd = Math.min(1, f / H);

  // The engine house: concrete floor and a dark back wall.
  add(new THREE.BoxGeometry(9000, 20, 8000), stone("#2a2a2a", "concrete", 10), 0, -10, 0);
  add(new THREE.BoxGeometry(9000, 3600, 40), stone("#1a1a1a", "concrete", 8), 0, 1800, -1700);

  const metal = stone("#bbbbbb", "metal");
  const dark = stone("#3a3a3a", "metal");
  const mid = stone("#555555", "metal");
  const WX = 500, WY = 600, R = 220, L = 800, Z = 120;

  // Boiler and chimney, behind and to the left; a steam pipe runs to the cylinder.
  add(new THREE.CylinderGeometry(360, 360, 1000, 32), dark, -1350, 500, -650);
  add(new THREE.CylinderGeometry(80, 95, 700, 20), mid, -1350, 1350, -650);
  add(new THREE.BoxGeometry(60, 60, 770), mid, -950, 900, -265);
  add(new THREE.BoxGeometry(60, 180, 60), mid, -950, 820, Z);

  // The steam cylinder on its stand, guide bars, and the axle pedestal.
  add(new THREE.CylinderGeometry(140, 140, 600, 28), mid, -900, WY, Z).rotation.z = Math.PI / 2;
  add(new THREE.BoxGeometry(500, WY - 140, 260), dark, -900, (WY - 140) / 2, Z);
  add(new THREE.BoxGeometry(580, 24, 60), dark, -310, WY + 85, Z);
  add(new THREE.BoxGeometry(580, 24, 60), dark, -310, WY - 85, Z);
  add(new THREE.BoxGeometry(560, WY - 100, 160), dark, -310, (WY - 100) / 2, Z);
  add(new THREE.BoxGeometry(220, WY, 180), dark, WX, WY / 2, -160);
  add(new THREE.CylinderGeometry(40, 40, 260, 16), metal, WX, WY, -110).rotation.x = Math.PI / 2;

  // Crank geometry: the crosshead slides so the rod always reaches the crank pin.
  const px = WX + R * Math.cos(a), py = WY + R * Math.sin(a);
  const xh = px - Math.sqrt(L * L - (py - WY) * (py - WY));
  add(new THREE.BoxGeometry(120, 130, 130), metal, xh, WY, Z);
  const prLen = Math.max(10, xh - -600);
  add(new THREE.CylinderGeometry(22, 22, prLen, 12), metal, -600 + prLen / 2, WY, Z).rotation.z = Math.PI / 2;
  const rod = add(new THREE.BoxGeometry(L, 50, 40), metal, (xh + px) / 2, (WY + py) / 2, Z);
  rod.rotation.z = Math.atan2(py - WY, px - xh);

  // The flywheel: the one bright thing, turning with the crank.
  const wheel = new THREE.Group();
  wheel.position.set(WX, WY, 0);
  wheel.rotation.z = a;
  scene.add(wheel);
  add(new THREE.TorusGeometry(450, 40, 16, 64), toon("#ffffff"), 0, 0, 0, wheel);
  for (let i = 0; i < 6; i++) {
    const b = (i * Math.PI) / 3;
    add(new THREE.BoxGeometry(450, 36, 30), stone("#999999", "metal"), Math.cos(b) * 225, Math.sin(b) * 225, 0, wheel).rotation.z = b;
  }
  add(new THREE.CylinderGeometry(75, 75, 120, 20), metal, 0, 0, 0, wheel).rotation.x = Math.PI / 2;
  add(new THREE.BoxGeometry(260, 60, 40), metal, 110, 0, 70, wheel);
  add(new THREE.CylinderGeometry(28, 28, 140, 12), metal, R, 0, 110, wheel).rotation.x = Math.PI / 2;

  // Steam puffs from the chimney, one train per turn of the wheel, thicker as the engine speeds up.
  const rev = a / (2 * Math.PI);
  for (let i = 0; i < 5; i++) {
    const u = (rev * 0.6 + i / 5) % 1;
    const mat = new THREE.MeshStandardMaterial({ color: "#bbbbbb", roughness: 1, transparent: true, opacity: 0.6 * (1 - u) * (0.35 + 0.65 * spd), depthWrite: false });
    const puff = add(new THREE.SphereGeometry(1, 20, 14), mat, -1350 + Math.sin(u * 3 + i) * 90 + u * 200, 1720 + u * 1000, -650);
    puff.scale.setScalar(70 + u * 230);
    puff.castShadow = false;
  }

  // The character watches the engine and points up at the wheel as it reaches full speed.
  const point = k01lin(f, H - 12, H + 12);
  const guy = hooded({ pose: mix(STAND, { ...STAND, rs: 125, re: 110 }, point), headDown: -15 });
  guy.scale.setScalar(isTall ? 1.4 : 1.3);
  guy.position.set(isTall ? 1000 : 1250, 0, isTall ? 1200 : 500);
  guy.rotation.y = -0.85 * Math.PI;
  scene.add(guy);

  // One slow glide; the vertical canvas stands further back with a wider lens so the whole engine fits.
  const camera = isTall
    ? dolly(f, dur, [500, 1600, 6200], [-100, 1400, 5600], [-300, 850, 0], 45)
    : dolly(f, dur, [-1100, 1400, 4200], [-200, 1200, 3600], [-300, 800, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

function k01lin(f, a, b) {
  const x = Math.min(1, Math.max(0, (f - a) / Math.max(1, b - a)));
  return x * x * (3 - 2 * x);
}

