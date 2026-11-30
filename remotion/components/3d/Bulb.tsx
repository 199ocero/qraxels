// @ts-nocheck: written by scripts/convert-3d.ts from the flat Bulb.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, room, stone, dolly, mix, STAND, VICTORY, k01, tall } from "./kit.ts";

// A dead bulb hangs over the living room, swaying on its cord. It flickers, sparks inside the glass,
// then blazes on with the hit word (or at 45%). The hooded character below throws up its arms as the light hits.
// The camera glides slowly in on the pair.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const at = hit ?? dur * 0.45; // blazes on with the line's hit word when it has one, after flickering
  const flick = f >= at - dur * 0.15 && f < at;
  const blink = (f * 7) % 5 < 2;
  const on = f >= at ? 1 : flick ? (blink ? 0.7 : 0) : 0;

  const scene = new THREE.Scene();
  const set = room();
  scene.add(set);
  const { table } = set.userData.at;

  // A rod between two points (cord, filament, rays, sparks).
  const seg = (a, b, r, mat) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    return m;
  };
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);

  // The lamp hangs from a pivot high above the table and sways gently the whole time.
  const lamp = new THREE.Group();
  lamp.position.set(table.x, 2000, table.z);
  lamp.rotation.z = 0.07 * Math.sin(f / 22) * (1 - 0.5 * k01(f, at, at + 40));
  scene.add(lamp);

  const R = 200;
  const cy = -1140; // bulb centre, local (world y ≈ 860)
  lamp.add(seg(V(0, 0), V(0, -800), 10, stone("#1a1a1a", "fabric")));

  // Screw base with its threads.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(95, 85, 170, 24), stone("#999999", "metal"));
  base.position.set(0, -885, 0);
  base.castShadow = true;
  lamp.add(base);
  [0, 1, 2].forEach((i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(94, 9, 8, 32), stone("#555555", "metal"));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -840 - i * 45, 0);
    lamp.add(ring);
  });

  // The glass: dark see-through while dead, pale on a flicker, pure white when lit.
  let glassMat;
  if (on === 1) glassMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  else if (on > 0) glassMat = new THREE.MeshBasicMaterial({ color: "#bbbbbb", transparent: true, opacity: 0.85 });
  else {
    glassMat = stone("#3a3a3a", "metal");
    glassMat.transparent = true;
    glassMat.opacity = 0.55;
  }
  const glass = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28), glassMat);
  glass.position.set(0, cy, 0);
  glass.castShadow = true;
  lamp.add(glass);

  // The zigzag filament inside.
  const fil = stone(on > 0 ? "#dddddd" : "#777777", "metal");
  const zz = [[-50, 35], [-25, -40], [0, 25], [25, -40], [50, 35]];
  zz.slice(1).forEach(([x, y], i) => lamp.add(seg(V(zz[i][0], cy + zz[i][1]), V(x, cy + y), 7, fil)));

  const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  // Sparks jump inside the glass while it flickers.
  if (flick) {
    const sp = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: blink ? 1 : 0.3 });
    [0, 1, 2, 3].forEach((k) => {
      const a = (((f * 47 + k * 90) % 360) * Math.PI) / 180;
      lamp.add(seg(V(Math.cos(a) * 55, cy + Math.sin(a) * 55, 40), V(Math.cos(a) * 120, cy + Math.sin(a) * 120, 40), 6, sp));
    });
  }
  // Rays wheel around the bulb once it has light.
  if (on > 0) {
    for (let i = 0; i < 12; i++) {
      const a = ((i * 30 + f) * Math.PI) / 180;
      const r2 = 340 + 30 * Math.sin(f / 4 + i);
      lamp.add(seg(V(Math.cos(a) * 265, cy + Math.sin(a) * 265), V(Math.cos(a) * r2, cy + Math.sin(a) * r2), 11, white));
    }
  }

  // The character stands beside the table, looking up; arms go up as the light blazes.
  const joy = on === 1 ? k01(f, at, at + dur * 0.15) : 0;
  const guy = hooded({ pose: mix(STAND, VICTORY, joy), headDown: -15 });
  guy.position.set(table.x - 520, 0, table.z + 150);
  scene.add(guy);

  // A slow glide in; the tall canvas stands further back so the bulb and the guy both fit.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f,
    dur,
    [table.x + 350, 620 + 150 * back, table.z + 2700 * back],
    [table.x + 120, 580 + 150 * back, table.z + 2100 * back],
    [table.x - 200, 560, table.z],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

