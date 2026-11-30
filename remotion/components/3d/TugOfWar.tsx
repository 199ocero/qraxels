// @ts-nocheck: written by scripts/convert-3d.ts from the flat TugOfWar.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, k01, tall } from "./kit.ts";

// Tug of war: a grey team on one side of a chalk line. You dig in and lean back, the rope
// shudders, and as the big moment lands (hit), the rope's marker and the front grey puller
// get dragged over the line. Then the whole team stumbles across after it.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  const mesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The field: a dark packed-earth floor, a chalk line across it, stakes at its ends, a low fence far back.
  const floor = mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 18), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  mesh(new THREE.BoxGeometry(26, 3, 1800), stone("#dddddd"), 0, 1.5, 0);
  [-900, 900].forEach((z) => mesh(new THREE.CylinderGeometry(14, 14, 160, 12), stone("#999999", "wood"), 0, 80, z));
  for (let i = 0; i < 14; i++) {
    const x = -3200 + i * 500;
    mesh(new THREE.BoxGeometry(30, 220, 30), stone("#555555", "wood"), x, 110, -1600);
  }
  mesh(new THREE.BoxGeometry(6600, 26, 20), stone("#555555", "wood"), 100, 190, -1600);
  mesh(new THREE.BoxGeometry(6600, 26, 20), stone("#555555", "wood"), 100, 100, -1600);
  [[-2200, -900], [1900, -1100], [2600, -700]].forEach(([x, z], i) =>
    mesh(new THREE.BoxGeometry(260, 170, 180), stone(i % 2 ? "#555555" : "#3a3a3a", "fabric"), x, 85, z));

  // The pull: a shuddering stalemate, then the rope drags toward you. The marker crosses the line on the hit.
  const strain = 1 - k01(f, h, dur * 0.9);
  const jitter = Math.sin(f / 3) * 8 * strain;
  const off = -230 * k01(f, dur * 0.15, h) - 290 * k01(f, h, dur * 0.9) + jitter;

  // You: facing the team (+x), leaning back, heels dug in, stepping back as the rope comes.
  const dig = { ...STAND, t: -28, ls: 80, le: 85, rs: 88, re: 95, lh: 25, lk: 5, rh: -28, rk: -5 };
  const me = hooded({ pose: dig, headDown: -8 });
  me.position.set(-700 + off, 0, 0);
  scene.add(me);

  // The rope, from your hands past the last grey puller.
  const ropeY = 225;
  const x0 = -560 + off, x1 = 1350 + off;
  const rope = mesh(new THREE.CylinderGeometry(10, 10, x1 - x0, 10), stone("#bbbbbb", "fabric", 6), (x0 + x1) / 2, ropeY + jitter * 0.3, 0);
  rope.rotation.z = Math.PI / 2;

  // The marker ribbon on the rope: the one thing that matters, it crosses the line.
  const flag = mesh(new THREE.BoxGeometry(34, 110, 34), toon("#ffffff"), 230 + off, ropeY - 55, 0);
  flag.rotation.z = Math.sin(f / 4) * 0.12 * strain + (1 - strain) * 0.25;

  // The grey team, facing you (−x): resisting at first, then pitched forward and stumbling over.
  const resist = { ...STAND, t: -24, ls: 80, le: 85, rs: 88, re: 95, lh: 22, lk: 5, rh: -24, rk: -5 };
  const stumble = { ...STAND, t: 30, ls: 70, le: 80, rs: 75, re: 85, lh: 35, lk: -20, rh: -10, rk: 5 };
  [0, 1, 2].forEach((i) => {
    const give = k01(f, h - 8 + i * 6, h + 22 + i * 6);
    const g = hooded({ pose: mix(resist, stumble, give), color: "#888888", headDown: give * 20 });
    g.scale.setScalar(0.85);
    g.position.set(300 + i * 330 + off, 0, (i % 2 ? 40 : -40));
    g.rotation.y = Math.PI;
    scene.add(g);
  });

  // Camera: a slow glide. Wide sees the rope side-on; the tall Short looks along it from behind you.
  const camera = tall(t)
    ? dolly(f, dur, [-2300, 950, 1900], [-2050, 820, 1500], [100, 230, 0], 42)
    : dolly(f, dur, [-500, 760, 2700], [-150, 640, 2250], [-80, 230, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

