// @ts-nocheck: written by scripts/convert-3d.ts from the flat Truck.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, street, sitAt, stone, toon, label3d, dolly, k01, cyc, tall } from "./kit.ts";

const D = Math.PI / 180;
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

// A diesel truck rolls along a street (the road scrolls under it, wheels turning, exhaust puffing) with the driver
// in the open cab, while the big fuel gauge on its cargo box sinks from F toward E; the camera glides alongside.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The street scrolls backwards under the truck so the truck stays in frame.
  const v = 40;
  const road = street(8000 + dur * v);
  road.position.x = 4000 + (dur * v) / 2 - 1500 - f * v;
  scene.add(road);
  const z0 = road.userData.at.road.z;

  const fuel = 1 - k01(f, 0, dur * 0.9);
  const ang = -70 + fuel * 140;
  const bob = Math.sin(f / 3) * 4;

  const truck = new THREE.Group();
  truck.position.set(0, 0, z0);
  scene.add(truck);
  const body = new THREE.Group();
  body.position.y = bob;
  truck.add(body);

  const paint = stone("#3a3a3a", "metal");
  const dark = stone("#262626", "metal");
  const trim = stone("#777777", "metal");

  // Chassis, cargo box, cab.
  body.add(box(2100, 90, 560, dark, 525, 175, 0));
  body.add(box(1350, 800, 600, paint, 175, 640, 0));
  body.add(box(40, 600, 600, paint, 890, 520, 0));
  body.add(box(340, 180, 600, paint, 1080, 310, 0));
  body.add(box(300, 340, 600, paint, 1400, 390, 0));
  body.add(box(40, 120, 560, trim, 1560, 330, 0));
  body.add(box(540, 40, 620, paint, 1140, 820, 0));
  for (const zz of [-285, 285]) body.add(box(30, 300, 30, trim, 1395, 660, zz));
  body.add(box(160, 95, 300, dark, 1040, 267, 0));
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(70, 12, 8, 24), dark);
  wheelRing.position.set(1300, 520, 0);
  wheelRing.rotation.y = Math.PI / 2;
  wheelRing.rotation.x = -0.5;
  body.add(wheelRing);

  // Exhaust stack and its puffs, trailing back as the truck moves.
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 700, 16), trim);
  stack.position.set(860, 900, 330);
  stack.castShadow = true;
  body.add(stack);
  for (let i = 0; i < 3; i++) {
    const u = cyc(f, 18, i * 6);
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(40 + u * 90, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#999999", transparent: true, opacity: 0.5 * (1 - u) })
    );
    puff.position.set(860 - u * 500, 1270 + u * 300, 330);
    body.add(puff);
  }

  // Wheels turn with the road speed.
  for (const wx of [-300, 20, 1330]) {
    for (const zz of [-250, 250]) {
      const wheel = new THREE.Group();
      wheel.position.set(wx, 130, zz);
      wheel.rotation.z = (-f * v) / 130;
      const geo = new THREE.CylinderGeometry(130, 130, 120, 24);
      geo.rotateX(Math.PI / 2);
      const tyre = new THREE.Mesh(geo, stone("#1a1a1a", "fabric"));
      tyre.castShadow = true;
      wheel.add(tyre);
      wheel.add(box(200, 34, 10, trim, 0, 0, zz > 0 ? 62 : -62));
      truck.add(wheel);
    }
  }

  // The fuel gauge on the cargo box: E left, F right, the needle is the one bright thing.
  const g = new THREE.Group();
  g.position.set(175, 560, 302);
  body.add(g);
  const face = new THREE.Mesh(new THREE.CircleGeometry(300, 32, 0, Math.PI), stone("#1a1a1a"));
  g.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(300, 14, 8, 32, Math.PI), stone("#bbbbbb", "metal"));
  g.add(rim);
  const ng = new THREE.BoxGeometry(24, 250, 16);
  ng.translate(0, 125, 0);
  const needle = new THREE.Mesh(ng, toon("#ffffff"));
  needle.position.z = 20;
  needle.rotation.z = -ang * D;
  g.add(needle);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), stone("#dddddd", "metal"));
  hub.position.z = 20;
  g.add(hub);
  const e = label3d("E", 100, "#999999");
  e.position.set(-220, 60, 10);
  g.add(e);
  const full = label3d("F", 100, "#999999");
  full.position.set(220, 60, 10);
  g.add(full);

  // The driver, hips on the cab seat, facing forward (+x).
  const driver = sitAt(new THREE.Vector3(1100, 315 + bob, z0), 0);
  scene.add(driver);

  // A slow glide alongside; the vertical canvas stands further back and more to the front quarter.
  const camera = tall(t)
    ? dolly(f, dur, [1900, 1300, z0 + 5000], [1300, 1200, z0 + 4600], [550, 700, z0])
    : dolly(f, dur, [-900, 950, z0 + 3300], [700, 850, z0 + 3000], [500, 680, z0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

