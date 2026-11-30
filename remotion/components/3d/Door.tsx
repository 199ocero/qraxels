// @ts-nocheck: written by scripts/convert-3d.ts from the flat Door.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, dolly, walk, walkRate, STAND, k01, tall } from "./kit.ts";

// A door swings open, light floods out across the floor, and the hooded figure walks away from us into it.
// A dark wall with one doorway on a concrete floor; the camera glides in slowly behind the walker.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const box = (wd, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(wd, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Beats, as in the original: the door opens (its big moment lands on `hit`), then the walk into the light.
  const big = Math.min(dur * 0.6, Math.max(14, hit ?? dur * 0.3));
  const open = k01(f, 4, big);
  const go = k01(f, big, dur * 0.9);

  // Floor and wall, dark so the doorway carries the eye.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wall = stone("#262626", "concrete", 6);
  const DW = 360, DH = 600;
  box(1620, 1500, 60, wall, -(DW / 2 + 810), 750, -30);
  box(1620, 1500, 60, wall, DW / 2 + 810, 750, -30);
  box(DW, 900, 60, wall, 0, DH + 450, -30);
  const trim = stone("#999999", "wood", 1);
  box(30, DH + 30, 20, trim, -DW / 2 - 15, (DH + 30) / 2, 5);
  box(30, DH + 30, 20, trim, DW / 2 + 15, (DH + 30) / 2, 5);
  box(DW + 60, 30, 20, trim, 0, DH + 15, 5);

  // The one glowing thing: the light beyond the doorway, brightening as the door opens.
  const lit = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 1000),
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.12 + 0.88 * open) })
  );
  lit.position.set(0, 500, -90);
  scene.add(lit);

  // Light spilling out over the floor: three nested trapezoids fake a fade-out.
  [1, 0.66, 0.36].forEach((len, i) => {
    const sh = new THREE.Shape();
    const L = 1700 * len, spread = 420 * len;
    sh.moveTo(-DW / 2, 0);
    sh.lineTo(DW / 2, 0);
    sh.lineTo(DW / 2 + spread, L);
    sh.lineTo(-DW / 2 - spread, L);
    sh.closePath();
    const m = new THREE.Mesh(
      new THREE.ShapeGeometry(sh),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.16 * open, side: THREE.DoubleSide, depthWrite: false })
    );
    m.rotation.x = Math.PI / 2;
    m.position.y = 1 + i;
    scene.add(m);
  });

  // The door panel, hinged on the left, swinging toward the camera.
  const hinge = new THREE.Group();
  hinge.position.set(-DW / 2, 0, -20);
  hinge.rotation.y = -open * 1.75;
  scene.add(hinge);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(DW, DH, 40), stone("#1a1a1a", "wood", 2));
  panel.position.set(DW / 2, DH / 2, 0);
  panel.castShadow = true;
  hinge.add(panel);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), stone("#dddddd", "metal", 1));
  knob.position.set(DW - 36, DH / 2, 26);
  hinge.add(knob);

  // Dust drifting in the beam once it is open.
  if (open > 0.3) {
    const dust = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55 * open });
    for (let k = 0; k < 16; k++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(5 + (k % 3) * 2, 8, 6), dust);
      const u = ((k * 157 + f * (0.6 + (k % 3) * 0.3) * 2) % 700) / 700;
      m.position.set(-300 + ((k * 97) % 600), 80 + ((k * 89 + f * 1.2) % 520), 60 + u * 1100);
      scene.add(m);
    }
  }

  // The walker: back to us, walking from the foreground into the doorway; phase from distance so feet stay planted.
  const AMP = 0.6, Z0 = 1300, Z1 = -40;
  const dist = (Z0 - Z1) * go;
  const ph = dist / walkRate(AMP);
  const guy = hooded({ pose: go > 0 && go < 1 ? walk(ph, AMP) : STAND });
  guy.rotation.y = Math.PI / 2;
  guy.position.set(0, 0, Z0 - dist);
  scene.add(guy);

  // One slow glide in behind the walker; the tall canvas stands a little further back.
  const back = tall(t) ? 1.25 : 1;
  const camera = dolly(f, dur, [260, 600 * back, 2900 * back], [-80, 460 * back, 2250 * back], [0, 380, 300]);

  return (
    <Frame p={p} t={t}>
      <Three bleed glow scene={scene} camera={camera} />
    </Frame>
  );
}

