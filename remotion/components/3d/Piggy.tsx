// @ts-nocheck: written by scripts/convert-3d.ts from the flat Piggy.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, room, stone, toon, label3d, dolly, cyc, tall, STAND } from "./kit.ts";

// Coins drop into a piggy bank; it wobbles with each one.
// In the living room: the hooded figure stands at the coffee table feeding a big piggy bank one coin every 20 frames;
// the pig rocks on its feet after each coin lands, and the count above it ticks up. The camera glides in slowly.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const home = room();
  scene.add(home);
  const { table } = home.userData.at;

  // Same rhythm as the original: a coin every 20 frames, the pig wobbles right after each one lands.
  const u = cyc(f, 20);
  const wob = Math.sin((f / 20) * Math.PI * 2) * 3 * Math.max(0, 1 - u * 3);
  const count = Math.min(999, Math.floor(f / 20));

  // The piggy bank, built from simple solids. The group sits at its base so the wobble rocks it on its feet.
  const body = stone("#bbbbbb", "concrete");
  const dark = stone("#1a1a1a", "metal");
  const pig = new THREE.Group();
  pig.position.set(table.x, table.y, table.z);
  pig.rotation.z = (wob * Math.PI) / 180;
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    pig.add(m);
    return m;
  };
  const torso = add(new THREE.SphereGeometry(130, 32, 24), body, 0, 175, 0);
  torso.scale.set(1.4, 1, 1);
  add(new THREE.CylinderGeometry(42, 50, 50, 24), body, 190, 170, 0, 0, 0, Math.PI / 2); // snout
  add(new THREE.CylinderGeometry(12, 12, 6, 12), dark, 216, 180, -16, 0, 0, Math.PI / 2); // nostrils
  add(new THREE.CylinderGeometry(12, 12, 6, 12), dark, 216, 180, 16, 0, 0, Math.PI / 2);
  add(new THREE.ConeGeometry(34, 70, 16), body, 105, 290, -55, 0, 0, -0.3); // ears
  add(new THREE.ConeGeometry(34, 70, 16), body, 105, 290, 55, 0, 0, -0.3);
  [[-100, -60], [-100, 60], [100, -60], [100, 60]].forEach(([x, z]) =>
    add(new THREE.CylinderGeometry(30, 32, 70, 16), body, x, 35, z)); // legs
  add(new THREE.TorusGeometry(22, 7, 8, 16, Math.PI * 1.5), body, -185, 200, 0, 0, Math.PI / 2, 0); // tail
  add(new THREE.BoxGeometry(110, 14, 22), dark, 0, 305, 0); // coin slot
  scene.add(pig);

  // The one bright thing: the coin falling into the slot (accelerating, like the original's u * u).
  const top = table.y + 305;
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 10, 32), toon("#dddddd"));
  coin.rotation.x = Math.PI / 2;
  coin.position.set(table.x, top + 360 - u * u * 340, table.z);
  coin.castShadow = true;
  coin.visible = u < 0.97;
  scene.add(coin);

  // The figure at the table's side, arm out over the slot, nodding a little with each drop.
  const guy = hooded({
    pose: { ...STAND, t: 8, rs: 75 - u * 10, re: 95 - u * 10, ls: 10, le: 20 },
    headDown: 22,
  });
  guy.position.set(table.x - 420, 0, table.z + 40);
  scene.add(guy);

  // The running count, standing above the pig in mid grey like the original's number.
  const tag = label3d(`${count}`, 130, "#999999");
  tag.position.set(table.x, table.y + 470, table.z);
  scene.add(tag);

  // One slow glide in; the tall canvas stands further back and higher so pig, coin and figure all fit.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f,
    dur,
    [table.x + 500, table.y + 700 * back, table.z + 2600 * back],
    [table.x + 150, table.y + 550 * back, table.z + 2000 * back],
    [table.x - 150, table.y + 220, table.z],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

