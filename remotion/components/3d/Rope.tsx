// @ts-nocheck: written by scripts/convert-3d.ts from the flat Rope.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, stone, toon, STAND, tall } from "./kit.ts";

// Climbing a rope hand over hand: in a dim gym the hooded climber pulls up a bright rope,
// hands taking turns. The feet counter beside them goes from 0 FT to 40 FT, and the camera rises with them.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const rod = (r, h, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The gym: a dark floor, a back wall lined with wall bars, a beam overhead and a mat under the rope.
  box(6000, 20, 4000, stone("#3a3a3a", "wood", 8), 0, -10, 0);
  box(6000, 3600, 40, stone("#262626", "concrete", 8), 0, 1800, -700);
  const barMat = stone("#555555", "wood");
  for (let i = 0; i < 8; i++) {
    const x = -1900 + i * 160 + (i > 3 ? 2400 : 0);
    rod(14, 2600, barMat, x, 1300, -640);
  }
  for (let j = 0; j < 12; j++) {
    box(560, 18, 18, barMat, -1660, 200 + j * 200, -640);
    box(560, 18, 18, barMat, 1220, 200 + j * 200, -640);
  }
  box(4000, 120, 160, stone("#555555", "metal"), 0, 2760, 0);
  box(900, 50, 700, stone("#555555", "fabric"), 0, 25, 0);

  // The rope: the one bright thing, hanging from the beam, swaying a touch from the top.
  const rope = new THREE.Group();
  rope.position.set(0, 2700, 0);
  rope.rotation.z = 0.004 * Math.sin(f / 9);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 2640, 16), toon("#dddddd"));
  cord.position.y = -1320;
  cord.castShadow = true;
  rope.add(cord);
  for (let k = 0; k < 4; k++) {
    const knot = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), toon("#dddddd"));
    knot.position.y = -2560 - k * 0;
    if (k === 0) rope.add(knot);
  }
  scene.add(rope);

  // The climb: steady, like the original, finished by 90% of the scene.
  const climb = interpolate(f, [0, dur * 0.9], [0, 1400], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const u = Math.sin(f / 6);
  const feetY = 140 + climb;
  const guy = hooded({
    pose: { ...STAND, lh: 30 + 30 * u, lk: -40, rh: 50 - 30 * u, rk: -60 },
    hands: [[45, -320 - 50 * u], [45, -270 + 50 * u]],
    headDown: -20,
  });
  guy.position.set(-45, feetY, 0);
  scene.add(guy);

  // The height, counting up beside the climber.
  const ft = label3d(`${Math.round(climb / 35)} FT`, 150, "#bbbbbb");
  ft.position.set(520, feetY + 420, 0);
  scene.add(ft);

  // The camera rises with the climber and swings slowly round, looking a little down so the floor falls away.
  const back = tall(t) ? 1.2 : 1;
  const a = interpolate(f, [0, dur], [0.45, 0.15]);
  const r = 2000 * back;
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 20000);
  camera.position.set(Math.sin(a) * r + 150, feetY + 520, Math.cos(a) * r);
  camera.lookAt(150, feetY + 230, 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

