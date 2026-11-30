// @ts-nocheck: written by scripts/convert-3d.ts from the flat Petra.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, cyc, tall } from "./kit.ts";

// Petra: the facade is carved straight out of the cliff, from the top down.
// A mason stands on the uncarved rock and chisels; the cut line sinks, and the temple front appears above it
// (urn, pediment, columns, then the dark doorway), until he stands on the sand under the finished facade.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const k = k01(f, 0, dur * 0.85);
  const TOP = 2200;
  const cutY = TOP * (1 - k);

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const cyl = (r, h, mat, x, y, z, top = r) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(top, r, h, 28), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The desert floor.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#3a3a3a", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // The cliff, with a few ledges and boulders so it reads as rock.
  const rock = stone("#2a2a2a", "concrete", 6);
  box(6000, 3000, 1600, rock, 0, 1500, -800);
  [[-1600, 2500, 300], [1700, 2300, 260], [-2300, 900, 400], [2200, 700, 350], [0, 2750, 200]].forEach(([x, y, d], i) =>
    box(900 + (i * 97) % 300, 500 + (i * 53) % 200, d, rock, x, y, d / 2 - 40));
  [[-1300, 4], [1250, 1], [-2000, 3]].forEach(([x, i]) => {
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(120 + i * 30), rock);
    b.position.set(x, 80, 500 + i * 60);
    b.castShadow = true;
    scene.add(b);
  });

  // The carved facade (already there, hidden behind the uncarved rock below the cut).
  const back = stone("#555555", "concrete", 4);
  const carve = stone("#999999", "concrete", 3);
  box(1600, TOP, 40, back, 0, TOP / 2, 20);
  cyl(170, 420, carve, 0, 1830, 110);
  cyl(230, 170, carve, 0, 2120, 110, 20);
  box(1600, 80, 140, carve, 0, 1560, 80);
  const tri = new THREE.Shape();
  tri.moveTo(-750, 0);
  tri.lineTo(0, 260);
  tri.lineTo(750, 0);
  tri.closePath();
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 70, bevelEnabled: false }), carve);
  ped.position.set(0, 1250, 50);
  ped.castShadow = true;
  scene.add(ped);
  box(1600, 90, 150, carve, 0, 1200, 80);
  for (let i = 0; i < 6; i++) cyl(50, 1155, carve, -625 + i * 250, 577, 100);
  box(210, 620, 30, new THREE.MeshBasicMaterial({ color: "#000000" }), 0, 310, 50);

  // The uncarved rock: a slab in front of the facade whose top sinks with the cut.
  if (cutY > 2) {
    box(1700, cutY, 180, stone("#2a2a2a", "concrete", 4), 0, cutY / 2, 90);
    // The fresh cut edge: the one bright thing.
    box(1710, 18, 190, toon("#ffffff"), 0, cutY, 90);
    // Chips of stone falling from the cut.
    for (let i = 0; i < 7; i++) {
      const u = cyc(f, 20, i * 3);
      const chip = new THREE.Mesh(new THREE.SphereGeometry(18 * (1 - u) + 2, 8, 6), stone("#bbbbbb"));
      chip.position.set(-650 + ((i * 197) % 1300), Math.max(10, cutY - u * 500), 220 + ((i * 37) % 80));
      scene.add(chip);
    }
  }

  // The mason, chiselling as he paces along the cut; at the end he steps forward onto the sand.
  const working = k < 1;
  const guy = hooded({
    pose: working ? { ...STAND, t: 15, rs: 120 + 40 * Math.sin(f * 0.5), re: 140 } : STAND,
    headDown: working ? 25 : -20,
  });
  guy.scale.setScalar(1.4);
  const step = k01(f, dur * 0.83, dur * 0.88);
  guy.position.set(-520 * Math.cos(f * 0.025) * (1 - step) + 300 * step, cutY, 90 + 420 * step);
  guy.rotation.y = working ? -0.5 + Math.sin(f * 0.025) * 0.2 : -Math.PI / 2 + 0.4;
  scene.add(guy);

  // A slow glide across the cliff face; the tall canvas stands further back.
  const b = tall(t) ? 1.3 : 1;
  const camera = dolly(f, dur, [-1300, 900, 4200 * b], [700, 800, 3500 * b], [0, 1250, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

