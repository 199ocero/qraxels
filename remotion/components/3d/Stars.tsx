// @ts-nocheck: written by scripts/convert-3d.ts from the flat Stars.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, k01, tall } from "./kit.ts";

// Stars appear and connect into a constellation: connecting the dots.
// On a dark hilltop at night the hooded figure looks up and points; one by one the stars above
// light and a bright line joins them into a constellation, its highest star joining on the hit.
const PTS = [[-340, 300], [-180, 80], [-240, -180], [-20, -300], [180, -140], [120, 120], [340, 260]];

const noFog = (m) => { m.fog = false; return m; };

// A four-point star from two crossed, stretched octahedrons.
function starMesh(r, grey) {
  const g = new THREE.Group();
  const m = noFog(new THREE.MeshBasicMaterial({ color: grey }));
  const a = new THREE.Mesh(new THREE.OctahedronGeometry(r), m);
  a.scale.set(0.22, 1, 0.22);
  const b = new THREE.Mesh(new THREE.OctahedronGeometry(r), m);
  b.scale.set(1, 0.22, 0.22);
  g.add(a, b);
  return g;
}

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const scene = new THREE.Scene();

  // The hilltop: a dark ground, a few boulders, low hills fading into the haze.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  [[-900, 300, 120], [650, -200, 90], [1100, 500, 160], [-500, -700, 70]].forEach(([x, z, r]) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r), stone("#3a3a3a"));
    rock.scale.y = 0.6;
    rock.position.set(x, r * 0.3, z);
    rock.castShadow = true;
    scene.add(rock);
  });
  [[-2200, -3600, 1400], [1600, -4200, 1800], [300, -5200, 2200]].forEach(([x, z, r]) => {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), stone("#1a1a1a"));
    hill.scale.y = 0.25;
    hill.position.set(x, 0, z);
    scene.add(hill);
  });

  // The sky: faint twinkling background stars.
  for (let i = 0; i < 40; i++) {
    const tw = Math.abs(Math.sin(f / 15 + i));
    const s = starMesh(10 + (i % 3) * 5, tw > 0.66 ? "#999999" : tw > 0.33 ? "#777777" : "#555555");
    s.position.set(((i * 211) % 5000) - 2500, 500 + ((i * 137) % 2200), -2400 - ((i * 97) % 800));
    s.scale.setScalar(0.7 + 0.5 * tw);
    scene.add(s);
  }

  // The constellation, standing in the sky ahead of the figure.
  const sx = narrow ? 2.1 : 3.2;
  const pts = PTS.map(([x, y]) => new THREE.Vector3(x * sx, 1350 - y * 2.6, -1900));

  // Progress along the chain: the first three links by the hit, the rest by 85%.
  const H = Math.min(Math.max(hit ?? dur * 0.5, 20), dur * 0.75);
  const k = f < H ? k01(f, 4, H) * 3 : 3 + k01(f, H, dur * 0.85) * 3;

  // The one bright thing: the line joining the dots.
  const lineMat = noFog(toon("#ffffff"));
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length - 1; i++) {
    const u = Math.max(0, Math.min(1, k - i));
    if (u <= 0) continue;
    const a = pts[i];
    const d = pts[i + 1].clone().sub(a);
    const len = d.length() * u;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, len, 10), lineMat);
    bar.position.copy(a.clone().add(d.clone().multiplyScalar(u / 2)));
    bar.quaternion.setFromUnitVectors(up, d.normalize());
    scene.add(bar);
  }
  pts.forEach((q, i) => {
    const lit = i <= k + 0.5;
    const s = starMesh(lit ? 95 : 55, lit ? "#ffffff" : "#777777");
    s.scale.setScalar(1 + 0.15 * Math.sin(f / 5 + i));
    s.rotation.z = Math.sin(f / 40 + i) * 0.2;
    s.position.copy(q);
    scene.add(s);
  });

  // The figure, back to the camera, looking up and slowly raising an arm to point at the stars.
  const raise = k01(f, 0, dur * 0.4);
  const point = { ...STAND, rs: 155, re: 165 };
  const guy = hooded({ pose: mix(STAND, point, raise), headDown: -20 - 15 * raise });
  guy.rotation.y = Math.PI / 2 - 0.25;
  guy.position.set(narrow ? -120 : -350, 0, 250);
  scene.add(guy);

  // One slow glide in and up from behind the figure.
  const back = narrow ? 1.45 : 1;
  const camera = dolly(
    f, dur,
    [650, 280, 1500 * back + 200],
    [350, 420, 1150 * back + 200],
    [0, 950, -1900],
    narrow ? 62 : 50,
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

