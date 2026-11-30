// @ts-nocheck: written by scripts/convert-3d.ts from the flat Trireme.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, k01, cyc, mix, STAND, tall } from "./kit.ts";

// A trireme: three banks of oars sweep together, the bronze ram cuts the waves.
// The ship rides a grey sea, bobbing, oars stroking; on the hit the rowers surge, the ram (the one glowing thing)
// throws a bow wave and spray, and the captain on deck points ahead. The camera glides in from off the bow.
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const surge = k01(f, h - 10, h + 20);
  const extra = Math.max(0, f - h);
  const phase = (f + 0.6 * extra) / 7;
  const travel = f * 12 + 16 * extra;
  const scene = new THREE.Scene();

  // The sea: a dark floor with wave crests rolling past the ship.
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), stone("#262626", "concrete", 10));
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);
  const crestMat = stone("#555555");
  for (let i = 0; i < 9; i++) {
    const crest = new THREE.Mesh(new THREE.CylinderGeometry(14, 22, 7000, 8), crestMat);
    crest.rotation.x = Math.PI / 2;
    crest.position.set((((i * 700 - travel) % 6300) + 6300) % 6300 - 3200, 4 + Math.sin(f / 10 + i) * 4, 0);
    scene.add(crest);
  }

  // The ship, bobbing and pitching gently.
  const ship = new THREE.Group();
  ship.position.y = Math.sin(f / 12) * 14;
  ship.rotation.z = Math.sin(f / 12 + 1) * 0.012;
  scene.add(ship);
  const hullMat = stone("#3a3a3a", "wood", 4);
  const hull = box(2200, 400, 440, hullMat);
  hull.position.set(-100, 120, 0);
  ship.add(hull);
  const bow = box(311, 400, 311, hullMat);
  bow.rotation.y = Math.PI / 4;
  bow.position.set(1000, 120, 0);
  ship.add(bow);
  const stern = box(460, 90, 300, hullMat);
  stern.rotation.z = -0.6;
  stern.position.set(-1330, 400, 0);
  ship.add(stern);
  const rail = box(2300, 30, 460, stone("#777777", "wood"));
  rail.position.set(-80, 335, 0);
  ship.add(rail);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(22, 26, 1300, 12), stone("#999999", "wood"));
  mast.position.set(100, 980, 0);
  ship.add(mast);
  const sail = box(900, 620, 16, stone("#bbbbbb", "fabric"));
  sail.position.set(100, 1150, 0);
  ship.add(sail);

  // The bronze ram at the waterline: the one bright toon thing.
  const ram = new THREE.Mesh(new THREE.ConeGeometry(75, 380, 16), toon("#ffffff"));
  ram.rotation.z = -Math.PI / 2;
  ram.position.set(1330, 10, 0);
  ship.add(ram);

  // Three banks of oars on the near side, sweeping together.
  const oarMat = stone("#bbbbbb", "wood");
  const sweep = Math.sin(phase);
  const dip = 0.62 + 0.16 * Math.cos(phase);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 9; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(-900 + i * 210 + row * 60, 110 + row * 80, 220 + row * 12);
      pivot.rotation.order = "YXZ";
      pivot.rotation.y = sweep * 0.42;
      pivot.rotation.x = dip - row * 0.08;
      const len = 640 + row * 90;
      const oar = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, len, 6), oarMat);
      oar.rotation.x = Math.PI / 2;
      oar.position.z = len / 2;
      pivot.add(oar);
      const blade = box(16, 20, 110, oarMat);
      blade.position.z = len - 40;
      blade.scale.set(1, 3, 1);
      pivot.add(blade);
      ship.add(pivot);
    }
  }

  // The captain on deck, pointing ahead as the ship surges.
  const guy = hooded({ pose: mix(STAND, { ...STAND, rs: 100, re: 95 }, surge), headDown: -5 * surge });
  guy.scale.setScalar(1.3);
  guy.position.set(-650, 350, 40);
  ship.add(guy);

  // The bow wave and spray where the ram cuts the sea, bigger after the hit.
  const foamMat = stone("#dddddd");
  [1, -1].forEach((side) => {
    const foam = box(500 + 500 * surge, 18 + 14 * surge, 40, foamMat);
    foam.rotation.y = side * 0.45;
    foam.position.set(1150 - (250 + 250 * surge) * Math.cos(0.45), 8, side * (250 + 250 * surge) * Math.sin(0.45));
    scene.add(foam);
  });
  for (let i = 0; i < 8; i++) {
    const u = cyc(f, 22, i * 3);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(18 + 10 * surge, 8, 6), foamMat);
    const spread = 0.4 + surge;
    drop.position.set(1350 - u * 300, 20 + Math.sin(u * Math.PI) * (120 + 220 * surge), ((i % 2 ? 1 : -1) * (60 + ((i * 97) % 120)) * u * spread));
    drop.scale.setScalar(1 - u * 0.6);
    scene.add(drop);
  }

  // A slow glide in from off the bow; the tall canvas stands further back.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(f, dur, [2800 * back, 800 * back, 3600 * back], [1800 * back, 950 * back, 3000 * back], [200, 450, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

