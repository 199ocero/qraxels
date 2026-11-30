// @ts-nocheck: written by scripts/convert-3d.ts from the flat Deal.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, office, hooded, toon, dolly, walk, walkRate, mix, STAND, k01, pop, tall } from "./kit.ts";

// Two people walk in from the sides of an office floor, reach out and shake on it; as the hands
// clasp (on the hit), a ring of bright rays bursts from the handshake and the arms pump up and down.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const set = office();
  scene.add(set);
  const { desk } = set.userData.at;
  const c = new THREE.Vector3(desk.x, 0, desk.z + 1100);

  // Beats: walk in (0 → clasp), reach in the last half-second, then shake.
  const clasp = hit ?? dur * 0.5;
  const k = k01(f, 0, clasp - 12);
  const steps = 20;
  const ph = k * steps;
  const reach = k01(f, clasp - 24, clasp);
  const shaking = f >= clasp;
  const damp = 1 - k01(f, dur * 0.8, dur * 0.9);
  const bob = shaking ? Math.sin((f - clasp) / 4) * 9 * damp : 0;

  const REACH = { ...STAND, t: 8, rs: 70 + bob, re: 82 + bob };
  const pose = shaking ? REACH : mix(k < 1 ? walk(ph) : STAND, REACH, reach);

  const gap = 170;
  const run = walkRate() * (steps - ph);

  // Left: the dark-hooded one, facing +x.
  const a = hooded({ pose });
  a.position.set(c.x - gap - run, 0, c.z);
  scene.add(a);

  // Right: the light grey one, facing −x.
  const b = hooded({ pose, color: "#bbbbbb" });
  b.position.set(c.x + gap + run, 0, c.z);
  b.rotation.y = Math.PI;
  scene.add(b);

  // The one bright thing: rays bursting from the clasp.
  const burst = k01(f, clasp, clasp + 14, pop);
  if (burst > 0) {
    const mat = toon("#ffffff");
    const hy = 235;
    for (let i = 0; i < 6; i++) {
      const ang = ((i * 60 + 30) * Math.PI) / 180;
      const pulse = 1 + 0.12 * Math.sin(f / 3 + i);
      const r0 = 120 * burst;
      const len = 70 * burst * pulse;
      const ray = new THREE.Mesh(new THREE.BoxGeometry(14, len, 14), mat);
      const r = r0 + len / 2;
      ray.position.set(c.x + Math.sin(ang) * r, hy - Math.cos(ang) * r, c.z + 20);
      ray.rotation.z = ang;
      scene.add(ray);
    }
  }

  // One slow glide in from a wide angle; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(
    f,
    dur,
    [c.x - 600, 700 * back, c.z + 2500 * back],
    [c.x + 250, 520 * back, c.z + 1850 * back],
    [c.x, 240, c.z]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

