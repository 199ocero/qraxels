// @ts-nocheck: written by scripts/convert-3d.ts from the flat Fly.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, city, stone, toon, dolly, k01, tall, STAND } from "./kit.ts";

// Flying through the clouds, cape-style, fist forward: the hooded hero soars high over a hazy city,
// clouds and speed lines streaming past; on the hit they surge ahead with a ring of air bursting off the fist.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const H = 2400;
  const scene = new THREE.Scene();
  const hitF = hit ?? dur * 0.5;

  // Distance flown: a steady cruise, then a smooth surge on the hit.
  const surge = k01(f, hitF - 8, hitF + 22);
  const d = f * 30 + Math.max(0, f - hitF + 8) * 30 * surge;

  // The city far below, drifting slowly backward.
  const town = city();
  town.position.set(1500 - d * 0.12, 0, -2600);
  scene.add(town);

  // Clouds: puffs of three spheres, streaming past at different speeds and depths.
  const cloudMat = stone("#bbbbbb", "fabric");
  for (let i = 0; i < 11; i++) {
    const fg = i >= 9;
    const x = 3600 - ((i * 830 + d * (0.8 + (i % 3) * 0.3)) % 7200);
    const y = fg ? H - 750 - (i % 2) * 150 : H - 900 + ((i * 373) % 1700);
    const z = fg ? 700 : -3000 + ((i * 577) % 2500);
    const c = new THREE.Group();
    [-1, 0, 1].forEach((k) => {
      const r = k === 0 ? 260 : 180;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), cloudMat);
      m.position.set(k * 230, k === 0 ? 90 : 0, (k * 61) % 40);
      m.scale.y = 0.75;
      c.add(m);
    });
    c.position.set(x, y, z);
    scene.add(c);
  }

  // Speed lines rushing past.
  const lineMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35 });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(420, 7, 7), lineMat);
    m.position.set(2600 - ((i * 610 + d * 1.6) % 5200), H - 450 + ((i * 113) % 900), -900 + ((i * 271) % 1300));
    scene.add(m);
  }

  // The hero: left fist forward, right arm back, legs trailing, laid out flat along +x with a gentle bob.
  const bob = Math.sin(f / 10) * 30;
  const push = 70 * k01(f, hitF - 8, hitF + 14) - 70 * k01(f, hitF + 20, hitF + 70);
  const guy = hooded({ pose: { ...STAND, ls: 178, le: 178, rs: 10, re: 20, lh: -4, lk: -10, rh: 6, rk: -30 } });

  // The cape: hangs off the shoulders, ripples and trails behind (the one thing that pops).
  const cg = new THREE.PlaneGeometry(200, 380, 6, 12);
  cg.rotateY(Math.PI / 2);
  const pos = cg.attributes.position;
  for (let v = 0; v < pos.count; v++) {
    const u = (190 - pos.getY(v)) / 380;
    pos.setX(v, -45 - u * 90 - Math.sin(f / 3 + u * 5) * 32 * u);
    pos.setY(v, 320 - u * 380);
    pos.setZ(v, pos.getZ(v) * (1 + u * 0.6));
  }
  cg.computeVertexNormals();
  const capeMat = toon("#dddddd");
  capeMat.side = THREE.DoubleSide;
  guy.add(new THREE.Mesh(cg, capeMat));

  guy.rotation.z = -80 * (Math.PI / 180);
  guy.position.set(-180 + push, H + bob, 0);
  scene.add(guy);

  // On the hit: a ring of air bursts off the fist and spreads back over the body.
  if (f >= hitF - 2) {
    const k = k01(f, hitF, hitF + 30);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(120 + k * 520, 10, 8, 48),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: (1 - k) * 0.8 })
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.set(guy.position.x + 360 - k * 300, H + bob + 60, 0);
    scene.add(ring);
  }

  // A slow glide alongside the flyer; the tall canvas stands further back and a little higher.
  const back = tall(t) ? 1.5 : 1;
  const camera = dolly(
    f,
    dur,
    [-700, H + 520 * back, 1900 * back],
    [650, H + 260 * back, 1500 * back],
    [0, H + 120, 0]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

