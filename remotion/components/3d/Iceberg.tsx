// @ts-nocheck: written by scripts/convert-3d.ts from the flat Iceberg.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, k01, pop, tall, STAND } from "./kit.ts";

// The tip of an iceberg above the water; the camera drops below to show the mass under it.
// A hooded watcher stands on a small floe looking up at the bright tip; the camera sinks through
// the surface and, on the hit, "90%" lands on the huge dark mass that was hiding underneath.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const beat = hit ?? dur * 0.5;
  const bob = Math.sin(f / 20) * 14;

  const mesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // The sea: a dark seabed far below and a see-through surface at y = 0.
  scene.add(mesh(new THREE.BoxGeometry(24000, 40, 24000), stone("#1a1a1a", "concrete", 10), 0, -3400, 0));
  const water = stone("#3a3a3a", "metal", 10).clone();
  water.transparent = true;
  water.opacity = 0.5;
  water.side = THREE.DoubleSide;
  water.depthWrite = false;
  const sea = mesh(new THREE.PlaneGeometry(24000, 24000), water, 0, 0, 0);
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);

  // The iceberg, bobbing as one piece.
  const berg = new THREE.Group();
  berg.position.y = bob;
  // The tip: the bright toon part, the only thing that pops.
  const tipMat = toon("#dddddd");
  const tip = mesh(new THREE.ConeGeometry(520, 760, 5), tipMat, 0, 360, 0);
  tip.rotation.y = 0.4;
  berg.add(tip);
  berg.add(mesh(new THREE.ConeGeometry(320, 480, 5), tipMat, 300, 220, 120));
  // The mass under the water: dark, wide and deep.
  const iceMat = stone("#555555", "concrete", 4);
  const body = mesh(new THREE.ConeGeometry(1450, 2700, 7), iceMat, 0, -1370, 0);
  body.rotation.x = Math.PI;
  berg.add(body);
  const lump = mesh(new THREE.DodecahedronGeometry(900), iceMat, 650, -1000, 200);
  lump.scale.set(1.2, 0.9, 1);
  berg.add(lump);
  berg.add(mesh(new THREE.DodecahedronGeometry(700), iceMat, -700, -1500, -150));
  scene.add(berg);

  // Ripples spreading out from the berg the whole time.
  for (let i = 0; i < 3; i++) {
    const u = ((f + i * 30) % 90) / 90;
    const rm = stone("#bbbbbb", "concrete").clone();
    rm.transparent = true;
    rm.opacity = 0.6 * (1 - u);
    const ring = mesh(new THREE.TorusGeometry(700 + u * 900, 10, 6, 48), rm, 0, 6, 0);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = false;
    scene.add(ring);
  }

  // The watcher on a small floe, looking up at the tip.
  const floeBob = Math.sin(f / 17 + 1) * 10;
  scene.add(mesh(new THREE.CylinderGeometry(330, 370, 70, 7), stone("#999999", "concrete"), -1350, floeBob, 500));
  const guy = hooded({ pose: { ...STAND, t: -4, rs: 10, ls: -6 }, headDown: -18 });
  guy.scale.setScalar(1.15);
  guy.position.set(-1400, 35 + floeBob, 500);
  guy.rotation.y = -0.35;
  scene.add(guy);

  // The numbers: 10% beside the tip, 90% lands on the hidden mass at the hit.
  const ten = label3d("10%", 220, "#ffffff");
  ten.position.set(820, 520 + bob, 200);
  scene.add(ten);
  const k90 = k01(f, beat - 8, beat + 14, pop);
  const ninety = label3d("90%", 420, "#999999");
  ninety.position.set(0, -1300 + bob, 1500);
  ninety.scale.setScalar(Math.max(0.001, k90));
  scene.add(ninety);

  // Camera: starts at the surface on the tip, sinks below the water by the hit, then drifts.
  const back = tall(t) ? 1.5 : 1;
  const drop = k01(f, Math.min(dur * 0.15, beat - 20), beat);
  const drift = k01(f, beat, dur * 0.9);
  const lerp = (a, b, k) => a + (b - a) * k;
  const camera = new THREE.PerspectiveCamera(50, 1, 10, 40000);
  camera.position.set(
    lerp(-500, 300, drop) + drift * 250,
    lerp(700, -800, drop) * (drop > 0.5 ? back : 1),
    lerp(3400, 4600, drop) * back - drift * 200
  );
  camera.lookAt(lerp(-300, 0, drop), lerp(250, -850, drop), 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

