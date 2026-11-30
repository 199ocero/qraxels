// @ts-nocheck: written by scripts/convert-3d.ts from the flat Sundial.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, tall } from "./kit.ts";

// A sundial's shadow sweeps across the hour lines as the sun crosses the sky: in a quiet stone court the hooded
// watcher stands by the dial, the sun arcs from left to right behind it, the dark shadow wheels across the face,
// pointing straight at us at noon (on `hit`), and the hour line it lies on lights up.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // Timing: morning at the start, noon on the hit, evening by 90% of dur.
  const end = dur * 0.9;
  const h = Math.min(Math.max(hit ?? dur * 0.5, 2), end - 2);
  const k = interpolate(f, [0, h, end], [0, 0.5, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const sunA = 160 - 140 * k;
  const D = Math.PI / 180;

  // The court: a stone floor and a low wall behind, fading into haze.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(7000, 320, 240), stone("#262626", "concrete", 8));
  wall.position.set(0, 160, -2300);
  scene.add(wall);
  for (let i = 0; i < 6; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(160, 520, 160), stone("#3a3a3a"));
    post.position.set(-2600 + i * 1040, 260, -2250 + ((i * 97) % 60));
    scene.add(post);
  }

  // The sundial: a stepped base, a round pillar, the dial plate with a bright rim.
  const step = new THREE.Mesh(new THREE.CylinderGeometry(760, 800, 50, 48), stone("#555555"));
  step.position.y = 25;
  scene.add(step);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(360, 420, 170, 40), stone("#3a3a3a"));
  pillar.position.y = 135;
  scene.add(pillar);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(640, 640, 40, 64), stone("#555555", "metal"));
  plate.position.y = 240;
  scene.add(plate);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(640, 14, 10, 80), stone("#bbbbbb", "metal"));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 260;
  scene.add(rim);

  // Hour lines fan across the half of the dial facing us; the one under the shadow lights up.
  const lit = Math.round(sunA / 18);
  for (let i = 0; i < 11; i++) {
    const a = (180 + 18 * i) * D;
    const on = i === lit;
    const line = new THREE.Mesh(new THREE.BoxGeometry(520, on ? 8 : 5, on ? 22 : 14), on ? toon("#ffffff") : stone("#999999", "metal"));
    line.position.set(Math.cos(a) * 320, 262, -Math.sin(a) * 320);
    line.rotation.y = a;
    scene.add(line);
  }

  // The shadow: a dark wedge from the gnomon's foot, pointing away from the sun, longer at morning and evening.
  const shA = (180 + sunA) * D;
  const len = 330 + 230 * (1 - Math.sin(sunA * D));
  const ux = Math.cos(shA), uy = Math.sin(shA);
  const shape = new THREE.Shape();
  shape.moveTo(-uy * 26, ux * 26);
  shape.lineTo(ux * len, uy * len);
  shape.lineTo(uy * 26, -ux * 26);
  shape.closePath();
  const shadow = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -4 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 266;
  scene.add(shadow);

  // The gnomon: a sloped blade standing on the noon line.
  const blade = new THREE.Shape();
  blade.moveTo(0, 0);
  blade.lineTo(0, 300);
  blade.lineTo(380, 0);
  blade.closePath();
  const gGeo = new THREE.ExtrudeGeometry(blade, { depth: 22, bevelEnabled: false });
  gGeo.translate(0, 0, -11);
  const gnomon = new THREE.Mesh(gGeo, stone("#dddddd", "metal"));
  gnomon.rotation.y = -Math.PI / 2;
  gnomon.position.y = 260;
  gnomon.castShadow = false;
  scene.add(gnomon);

  // The sun crosses the sky behind the dial, left to right.
  const sun = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  sun.position.set(Math.cos(sunA * D) * 2600, 950 + Math.sin(sunA * D) * 650, -2700);
  scene.add(sun);

  // The watcher stands behind-left of the dial, turned toward it, head following the shadow.
  const guy = hooded({ pose: { ...STAND, rs: 20, re: 30 }, headDown: 18 });
  guy.scale.setScalar(1.3);
  guy.position.set(-760, 0, -560);
  guy.rotation.y = -0.7 + (k - 0.5) * 0.3;
  scene.add(guy);

  // A slow glide in and down; the tall canvas stands further back so the dial and the watcher both fit.
  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(f, dur, [-600, 1750 * back, 3000 * back], [-250, 1500 * back, 2450 * back], [-150, 380, -120], 50);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

