// @ts-nocheck: written by scripts/convert-3d.ts from the flat Dome.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, dolly, STAND, k01, tall } from "./kit.ts";

// A dome built ring by ring, thinner toward the top, around an open eye of light.
// A cutaway rotunda: the rings climb one after another over the drum, each thinner than the last, leaving the
// round eye open at the crown; then a slanting beam drops through the eye onto the floor beside the hooded figure.
const DEG = Math.PI / 180;
const R = 900, DRUM = 700, RINGS = 7, TOP = 80;
const CUT0 = 50 * DEG, CUTLEN = 260 * DEG; // the front of the building is cut away so we see inside

// A closed cross-section from elevation a0 to a1, swept around the cutaway.
function ringGeo(a0, a1, th) {
  const pts = [];
  const n = 8;
  for (let j = 0; j <= n; j++) {
    const a = (a0 + ((a1 - a0) * j) / n) * DEG;
    pts.push(new THREE.Vector2(R * Math.cos(a), DRUM + R * Math.sin(a)));
  }
  for (let j = n; j >= 0; j--) {
    const a = (a0 + ((a1 - a0) * j) / n) * DEG;
    pts.push(new THREE.Vector2((R + th) * Math.cos(a), DRUM + (R + th) * Math.sin(a)));
  }
  pts.push(pts[0].clone());
  return new THREE.LatheGeometry(pts, 64, CUT0, CUTLEN);
}

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const back = tall(t) ? 1.6 : 1;

  // Timing: rings rise until the big moment, then the light pours in through the eye.
  const bh = Math.max(dur * 0.3, Math.min(dur * 0.78, hit ?? dur * 0.7));
  const k = 0.6 + (RINGS - 0.6) * k01(f, 0, bh);
  const beam = k01(f, bh, bh + dur * 0.12);

  // The ground around the building.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // The drum: a thick round wall, cut open at the front.
  const wall = [[R, 0], [R + 140, 0], [R + 140, DRUM], [R, DRUM], [R, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  scene.add(new THREE.Mesh(new THREE.LatheGeometry(wall, 64, CUT0, CUTLEN), stone("#555555", "concrete", 4)));

  // Piers standing along the inside of the wall.
  for (let i = 0; i < 6; i++) {
    const a = CUT0 + 0.12 + (i * (CUTLEN - 0.24)) / 5;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(45, 50, DRUM, 16), stone("#777777"));
    col.position.set(Math.sin(a) * (R - 60), DRUM / 2, Math.cos(a) * (R - 60));
    scene.add(col);
  }

  // The rings, laid one after another, each thinner toward the top.
  for (let i = 0; i < RINGS; i++) {
    const u = Math.max(0, Math.min(1, k - i));
    if (u <= 0) continue;
    const a0 = (i * TOP) / RINGS, a1 = ((i + 1) * TOP) / RINGS;
    const ring = new THREE.Mesh(ringGeo(a0, a0 + (a1 - a0) * u, 150 - i * 16), stone(i % 2 ? "#bbbbbb" : "#dddddd", "concrete", 3));
    scene.add(ring);
  }

  // A few spare blocks waiting outside, so the place reads as a building site.
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(220, 120, 160), stone("#777777"));
    b.position.set(-1500 - (i % 2) * 260, 60 + Math.floor(i / 2) * 120, 700 + ((i * 97) % 120));
    b.rotation.y = ((i * 37) % 20) * DEG;
    scene.add(b);
  }

  // The beam through the open eye, and the bright pool it makes on the floor.
  const sx = 180 + 160 * beam;
  if (beam > 0) {
    const topP = new THREE.Vector3(0, DRUM + R * Math.sin(TOP * DEG), 0);
    const botP = new THREE.Vector3(sx, 2, 120);
    const dir = topP.clone().sub(botP);
    const len = dir.length();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(140, 230, len, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.22 * beam, depthWrite: false, side: THREE.DoubleSide })
    );
    shaft.position.copy(topP.clone().add(botP).multiplyScalar(0.5));
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    scene.add(shaft);
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(240, 48),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75 * beam, depthWrite: false })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.scale.set(1.15, 0.8, 1);
    pool.position.set(sx, 3, 120);
    scene.add(pool);
  }

  // The hooded figure inside, looking up at the crown as it closes.
  const guy = hooded({ pose: { ...STAND, t: -6 }, headDown: -30 + 10 * beam });
  guy.scale.setScalar(1.5);
  guy.position.set(-420, 0, 260);
  guy.rotation.y = -0.25;
  scene.add(guy);

  // One slow glide across the open front, showing the depth of the cut.
  const camera = dolly(f, dur, [-1500, 900 * back, 3600 * back], [700, 1150 * back, 3100 * back], [0, 850, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

