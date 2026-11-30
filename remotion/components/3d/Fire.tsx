// @ts-nocheck: written by scripts/convert-3d.ts from the flat Fire.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, dolly, walk, walkRate, k01, cyc, tall } from "./kit.ts";

// Walking straight through a wall of flames: the hooded figure walks down a dark street, into a band of fire
// across the road, and out the far side. The flames flare up as it passes the middle (on `hit`). The camera glides along beside it.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const road = street(6000);
  scene.add(road);
  const { road: rd } = road.userData.at;
  const gy = rd.y;

  // When the figure reaches the middle of the fire, and the flare that goes with it.
  const end = dur * 0.9;
  const mid = Math.min(Math.max(hit ?? dur * 0.5, 10), end - 10);
  const flare = k01(f, mid - 15, mid) - k01(f, mid, mid + 30);

  // The walk: from left of the fire, through its middle on the hit, out the right side; the walk phase follows the distance so the feet stay planted.
  const sc = 1.15;
  const x0 = rd.x - 1500;
  const x = interpolate(f, [0, mid, end], [x0, rd.x, rd.x + 1500], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ph = (x - x0) / (walkRate() * sc);
  const guy = hooded({ pose: f < end ? walk(ph) : undefined });
  guy.scale.setScalar(sc);
  guy.position.set(x, gy, rd.z);
  scene.add(guy);

  // The fire: a band of flickering cones along the road, a tall dim row behind the figure and a short bright row in front.
  const cone = new THREE.ConeGeometry(110, 1, 10);
  const back = new THREE.MeshBasicMaterial({ color: "#777777", transparent: true, opacity: 0.75 });
  const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const pale = new THREE.MeshBasicMaterial({ color: "#bbbbbb" });
  const flame = (fx, fz, h, o, mat) => {
    const m = new THREE.Mesh(cone, mat);
    const hh = h * (1 + 0.4 * flare);
    m.scale.set(1 + 0.2 * flare, hh, 1 + 0.2 * flare);
    m.position.set(fx + Math.sin(f / 3 + o) * 18, gy + hh / 2, fz);
    m.rotation.z = Math.sin(f / 3 + o) * 0.12;
    m.rotation.x = Math.cos(f / 4 + o) * 0.08;
    scene.add(m);
  };
  for (let i = 0; i < 9; i++) {
    flame(rd.x - 880 + i * 220, rd.z - 160, 420 + 120 * Math.sin(f / 5 + i), i, back);
    flame(rd.x - 770 + i * 220, rd.z - 260, 360 + 100 * Math.sin(f / 6 + i * 3), i * 3, back);
  }
  for (let i = 0; i < 9; i++) {
    flame(rd.x - 820 + i * 205, rd.z + 170, 230 + 90 * Math.sin(f / 4 + i * 2), i * 2, i % 2 ? white : pale);
  }

  // Embers drifting up out of the fire.
  const ember = new THREE.SphereGeometry(9, 8, 6);
  for (let i = 0; i < 12; i++) {
    const u = cyc(f, 40, i * 4);
    const m = new THREE.Mesh(ember, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 1 - u }));
    m.position.set(rd.x - 850 + ((i * 157) % 1700) + Math.sin(u * 6 + i) * 40, gy + 250 + u * 900, rd.z + ((i * 97) % 300) - 150);
    scene.add(m);
  }

  // A slow glide alongside, following the walk; the tall canvas stands further back and higher.
  const bk = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f,
    dur,
    [rd.x - 700, gy + 650 * bk, rd.z + 2600 * bk],
    [rd.x + 500, gy + 550 * bk, rd.z + 2300 * bk],
    [rd.x, gy + 300, rd.z],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

