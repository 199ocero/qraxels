// @ts-nocheck: written by scripts/convert-3d.ts from the flat Feast.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, room, hooded, label3d, dolly, walk, walkRate, k01, tall, stone, toon, STAND, mix } from "./kit.ts";

// A holiday table set around a roast turkey in the living room; the price tag hanging over it keeps climbing
// ($48 → $64) while the hooded guy steps up to the table and looks up at it; the camera glides slowly in.
const climb = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) };

const mesh = (geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const home = room();
  scene.add(home);
  const base = home.userData.at.table;
  const cx = base.x;
  const cz = base.z + 650;
  const top = 200;

  // The table: a long wooden top on four legs, a cloth runner, two side plates and two candles.
  const wood = stone("#3a3a3a", "wood", 3);
  scene.add(mesh(new THREE.BoxGeometry(1500, 36, 620), wood, cx, top - 18, cz));
  for (const dx of [-680, 680]) for (const dz of [-250, 250]) {
    scene.add(mesh(new THREE.BoxGeometry(44, top - 36, 44), wood, cx + dx, (top - 36) / 2, cz + dz));
  }
  scene.add(mesh(new THREE.BoxGeometry(1300, 4, 260), stone("#555555", "fabric", 2), cx, top + 2, cz));
  const plate = stone("#bbbbbb", "metal");
  for (const dx of [-480, 480]) scene.add(mesh(new THREE.CylinderGeometry(110, 95, 14, 32), plate, cx + dx, top + 8, cz + 60));
  const wax = stone("#dddddd");
  const flame = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  for (const dx of [-640, 640]) {
    scene.add(mesh(new THREE.CylinderGeometry(16, 16, 180, 16), wax, cx + dx, top + 90, cz - 120));
    const fl = mesh(new THREE.SphereGeometry(16, 12, 12), flame, cx + dx, top + 196 + Math.sin(f / 5 + dx) * 3, cz - 120);
    fl.scale.set(1, 1.7, 1);
    scene.add(fl);
  }

  // The roast: a big platter, a rounded body, two drumsticks with white knuckle ends.
  scene.add(mesh(new THREE.CylinderGeometry(300, 270, 20, 40), stone("#999999", "metal"), cx, top + 10, cz));
  const bird = mesh(new THREE.SphereGeometry(170, 32, 24), stone("#777777"), cx, top + 120, cz);
  bird.scale.set(1.35, 0.8, 1);
  scene.add(bird);
  const leg = stone("#555555");
  for (const d of [-1, 1]) {
    const stick = mesh(new THREE.CylinderGeometry(42, 60, 190, 16), leg, cx + d * 200, top + 190, cz + 40);
    stick.rotation.z = -d * 0.75;
    scene.add(stick);
    for (const dz of [-16, 16]) scene.add(mesh(new THREE.SphereGeometry(24, 12, 12), wax, cx + d * 275, top + 262, cz + 40 + dz));
  }

  // The price tag swinging over the roast; it is the one bright toon thing, and its number climbs.
  const price = Math.round(interpolate(f, [dur * 0.15, dur * 0.85], [48, 64], climb));
  const hang = new THREE.Group();
  hang.position.set(cx, 1150, cz);
  hang.rotation.z = Math.sin(f / 14) * 0.1;
  hang.add(mesh(new THREE.CylinderGeometry(4, 4, 170, 8), stone("#bbbbbb"), 0, -85, 0));
  const card = mesh(new THREE.BoxGeometry(320, 230, 16), toon("#dddddd"), 0, -285, 0);
  hang.add(card);
  hang.add(mesh(new THREE.CylinderGeometry(12, 12, 20, 16), stone("#1a1a1a"), 0, -195, 0).rotateX(Math.PI / 2));
  const num = label3d(`$${price}`, 120, "#1a1a1a");
  num.position.set(0, -300, 14);
  hang.add(num);
  scene.add(hang);
  scene.add(mesh(new THREE.BoxGeometry(260, 14, 14), stone("#555555"), cx, 1150, cz));

  // The guy walks up beside the table, then stands looking up at the price, shoulders sinking as it climbs.
  const go = k01(f, 0, dur * 0.3);
  const ph = go * 14;
  const sag = k01(f, dur * 0.4, dur * 0.9);
  const pose = go < 1 ? walk(ph) : mix(STAND, { ...STAND, t: 8, ls: 12, rs: 12, le: 20, re: 20 }, sag);
  const sc = 1.15;
  const guy = hooded({ pose, headDown: -25 + sag * 10 });
  guy.scale.setScalar(sc);
  const dir = new THREE.Vector3(-0.707, 0, 0.707);
  const start = new THREE.Vector3(cx + 1250, 0, cz + 80);
  const walked = walkRate() * sc * 14 * go;
  guy.position.set(start.x - walked * 0.707, 0, start.z + walked * 0.707 * 0.3);
  guy.rotation.y = go < 1 ? Math.PI : -Math.PI * 0.8;
  scene.add(guy);

  // One slow glide in toward the table; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(
    f,
    dur,
    [cx - 350, 900 * back, cz + 2700 * back],
    [cx + 150, 760 * back, cz + 2100 * back],
    [cx + 150, 480, cz],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

