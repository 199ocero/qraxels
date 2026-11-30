// @ts-nocheck: written by scripts/convert-3d.ts from the flat Tree.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, STAND, k01, pop, tall, dolly } from "./kit.ts";

// A seed becomes a tree: branches split as it grows, leaves pop at the end.
// A seed sits in a low mound on an open grey field and the hooded figure watches it. A trunk rises, splits again and
// again into a 3D crown, and surface roots creep out. On the hit the leaves pop, then a few leaves drift down. The camera glides in slowly.
const D = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const big = tall(t);
  const scene = new THREE.Scene();
  const add = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Timing: branches grow up to the hit, leaves pop on it, then leaves fall.
  const leafAt = Math.max(30, Math.min(hit ?? dur * 0.5, dur * 0.8));
  const g = interpolate(f, [4, leafAt], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const leafK = k01(f, leafAt, leafAt + 20, pop);
  const fallAt = leafAt + 20;

  // The field: dark ground, a few boulders fading into the haze.
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#2a2a2a", "concrete", 12)));
  ground.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const r = 250 + ((i * 53) % 250);
    const b = add(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), stone("#3a3a3a")));
    b.scale.set(1.4, 0.6, 1);
    b.position.set(-2600 + i * 1050, 0, -2300 - ((i * 97) % 900));
  }

  // The mound and the seed.
  const tx = big ? 200 : 250;
  const mound = add(new THREE.Mesh(new THREE.SphereGeometry(170, 18, 12), stone("#3a3a3a")));
  mound.scale.set(1, 0.22, 1);
  mound.position.set(tx, 0, 0);
  if (g < 0.05) {
    const seed = add(new THREE.Mesh(new THREE.SphereGeometry(26, 14, 10), stone("#dddddd")));
    seed.scale.set(1, 0.65, 1);
    seed.position.set(tx, 40, 0);
  }

  // Surface roots creep outward early on.
  const bark = stone("#bbbbbb", "wood", 2);
  const rootMat = stone("#777777", "wood", 2);
  for (let k = 0; k < 4; k++) {
    const rl = Math.min(1, g * 3) * (220 + (k % 2) * 140);
    if (rl < 2) continue;
    const az = k * (Math.PI / 2) + 0.4;
    const dir = new THREE.Vector3(Math.cos(az), -0.1, Math.sin(az)).normalize();
    const m = add(new THREE.Mesh(new THREE.CylinderGeometry(8, 30, rl, 8), rootMat));
    m.quaternion.setFromUnitVectors(UP, dir);
    m.position.set(tx, 22, 0).addScaledVector(dir, rl / 2);
  }

  // The tree: each branch grows, then splits in two, five levels deep; leaves at the tips.
  const leafMat = toon("#ffffff");
  const grow = (start, dir, len, d, i) => {
    const k = Math.max(0, Math.min(1, g * 5 - d));
    if (k <= 0) return;
    const r = (5 - d) * 13;
    const m = add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.75, r, len * k, 10), bark));
    m.quaternion.setFromUnitVectors(UP, dir);
    m.position.copy(start).addScaledVector(dir, (len * k) / 2);
    const end = start.clone().addScaledVector(dir, len * k);
    if (d === 4) {
      if (leafK > 0) {
        const leaf = add(new THREE.Mesh(new THREE.SphereGeometry(115 + ((i * 37) % 45), 18, 12), leafMat));
        leaf.scale.setScalar(Math.max(0.01, leafK));
        leaf.position.copy(end);
      }
      return;
    }
    if (k < 1) return;
    const az = d * 1.9 + i * 2.4;
    const axis = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)).cross(dir).normalize();
    const kid = (deg) => {
      const v = dir.clone().applyAxisAngle(axis, deg * D);
      v.y += 0.25;
      return v.normalize();
    };
    grow(end, kid(28 + (d % 2 ? 6 : -4)), len * 0.72, d + 1, i * 2);
    grow(end, kid(-26), len * 0.72, d + 1, i * 2 + 1);
  };
  grow(new THREE.Vector3(tx, 0, 0), UP.clone(), 430, 0, 0);

  // Once the crown is full, a few leaves drift down.
  if (f >= fallAt) {
    for (let k = 0; k < 3; k++) {
      const age = ((f - fallAt + k * 20) % 60) / 60;
      const lf = add(new THREE.Mesh(new THREE.SphereGeometry(38, 10, 8), leafMat));
      lf.scale.set(1, 0.3, 0.7);
      lf.position.set(tx + (k - 1) * 360 + Math.sin(age * 8 + k) * 70, 1050 - age * 1020, 160 + k * 90);
      lf.rotation.set(age * 5 + k, age * 3, age * 2);
    }
  }

  // The hooded watcher looks down at the seed, then up at the crown.
  const guy = hooded({ pose: STAND, headDown: interpolate(g, [0, 1], [15, -25]) });
  guy.position.set(big ? -480 : -650, 0, 260);
  guy.rotation.y = -0.35;
  guy.scale.setScalar(big ? 1.15 : 1);
  scene.add(guy);

  // One slow glide in; the tall canvas stands further back and higher.
  const b = big ? 1.3 : 1;
  const camera = dolly(f, dur, [-900, 700 * b, 3300 * b], [-300, 560 * b, 2900 * b], [-150, 640, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

