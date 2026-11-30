// @ts-nocheck: written by scripts/convert-3d.ts from the flat Sewer.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, cyc, tall } from "./kit.ts";

// An ancient sewer: rain pours through the street drains into a vaulted tunnel, the bright water
// runs along its channel toward the opening on the river; on the hit the flow surges and the river mouth brightens.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const big = hit ?? dur * 0.5;
  const R = 900, SPRING = 500, LEN = 8000, ZC = -500, TOP = SPRING + R - 10;
  const add = (geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The tunnel: floor, side walls, the barrel vault and its stone ribs (no shadows, so the sun doesn't black it out).
  add(new THREE.BoxGeometry(2 * R + 200, 40, LEN), stone("#262626", "concrete", 10), 0, -20, ZC);
  [-1, 1].forEach((sd) => add(new THREE.BoxGeometry(80, SPRING, LEN), stone("#3a3a3a", "concrete", 10), sd * (R + 40), SPRING / 2, ZC, false));
  const vaultMat = stone("#3a3a3a", "concrete", 10);
  vaultMat.side = THREE.DoubleSide;
  const vaultMesh = add(new THREE.CylinderGeometry(R, R, LEN, 32, 1, true, Math.PI / 2, Math.PI), vaultMat, 0, SPRING, ZC, false);
  vaultMesh.rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const rib = add(new THREE.TorusGeometry(R - 20, 45, 8, 32, Math.PI), stone("#555555", "concrete", 2), 0, SPRING, 3200 - i * 650, false);
    rib.scale.set(1, 1, 1);
  }

  // Walkways either side of the channel.
  [-1, 1].forEach((sd) => add(new THREE.BoxGeometry(550, 120, LEN), stone("#555555", "concrete", 10), sd * 625, 60, ZC));

  // The water: the one bright thing. It rises and runs faster on the hit.
  const surge = k01(f, big - 15, big + 30);
  const level = 55 + 50 * surge;
  add(new THREE.BoxGeometry(700, level, LEN), toon("#dddddd"), 0, level / 2, ZC, false);
  const run = f * 14 + Math.max(0, f - big) * 22 * surge;
  for (let i = 0; i < 16; i++) {
    const z = 3400 - ((i * 523 + run) % 7600);
    add(new THREE.BoxGeometry(14, 6, 260), new THREE.MeshBasicMaterial({ color: "#ffffff" }), ((i * 97) % 500) - 250, level + 4, z, false);
  }

  // Drains in the street above: light falls through the grates, rain drops pour down into the channel.
  [-300, -1900].forEach((dz, d) => {
    add(new THREE.CircleGeometry(130, 24), new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }), 0, TOP, dz, false).rotation.x = Math.PI / 2;
    [-60, 0, 60].forEach((gx) => add(new THREE.BoxGeometry(16, 20, 270), stone("#1a1a1a", "metal"), gx, TOP - 12, dz, false));
    const beam = add(new THREE.CylinderGeometry(120, 220, TOP - level, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.07, depthWrite: false }), 0, (TOP + level) / 2, dz, false);
    beam.renderOrder = 2;
    for (let i = 0; i < 7; i++) {
      const u = cyc(f, 22 - surge * 8, i * 3.1 + d * 5);
      add(new THREE.SphereGeometry(16, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffffff" }),
        ((i * 97) % 160) - 80, TOP - u * (TOP - level), dz + ((i * 53) % 120) - 60, false);
    }
  });

  // The river beyond: the far end of the tunnel opens onto daylight, brighter after the hit.
  const v = 0.72 + 0.28 * k01(f, big, big + 40);
  const mouth = new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide });
  add(new THREE.CircleGeometry(R, 32, 0, Math.PI), mouth, 0, SPRING, ZC - LEN / 2 + 5, false);
  add(new THREE.PlaneGeometry(2 * R, SPRING), mouth, 0, SPRING / 2, ZC - LEN / 2 + 5, false);

  // The hooded figure walks the left walkway toward the river, then stops and looks up at the drain.
  const S = 1.2;
  const go = k01(f, 0, dur * 0.45);
  const ph = go * 24;
  const guy = hooded({ pose: go < 1 ? walk(ph) : undefined, headDown: go < 1 ? 0 : -25 * k01(f, dur * 0.45, dur * 0.55) });
  guy.scale.setScalar(S);
  guy.rotation.y = Math.PI / 2;
  guy.position.set(-470, 120, 700 - walkRate() * S * ph);
  scene.add(guy);

  // A slow glide down the tunnel; the tall canvas stands further back.
  const b = tall(t) ? 1.35 : 1;
  const camera = dolly(f, dur, [520, 820, 2400 * b], [260, 700, 1750 * b], [-150, 380, -1300], tall(t) ? 58 : 50);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

