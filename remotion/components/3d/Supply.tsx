// @ts-nocheck: written by scripts/convert-3d.ts from the flat Supply.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, stone, toon, walk, walkRate, STAND, k01, tall } from "./kit.ts";

// Factory, ship, truck, store: a box travels the chain and picks up a cost at every stop.
// One box (the only toon, glowing thing) hops from the factory dock onto a ship, onto a truck, then to the store,
// its price tag climbing $2 → $3 → $4 → $6 while the hooded character walks beside it; the camera tracks along.
const mesh = (geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
// A box sized w×h×d whose bottom sits at y.
const blk = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z);

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const isTall = tall(t);
  const scene = new THREE.Scene();
  const xs = [-1500, -500, 500, 1500];

  // The box's journey: the arrival at the store lands on the hit word, otherwise at 90% like the original.
  const end = hit != null ? Math.min(dur * 0.9, Math.max(dur * 0.4, hit)) : dur * 0.9;
  const k = k01(f, dur * 0.05, end) * 3;
  const seg = Math.min(2, Math.floor(k));
  const fr = k - seg;
  const bx = xs[seg] + (xs[seg + 1] - xs[seg]) * fr;
  const rest = [0, 160, 160, 0];
  const bob = Math.sin(f * 0.08) * 12;
  const by = rest[seg] + (rest[seg + 1] - rest[seg]) * fr + Math.sin(Math.PI * fr) * 220 + (Math.abs(bx - xs[1]) < 40 ? bob : 0);
  const stops = Math.floor(k + 0.02);
  const price = [2, 3, 4, 6][Math.min(3, stops)];

  // The world: a concrete yard with a dark water channel behind the pier for the ship.
  const floor = mesh(new THREE.PlaneGeometry(10000, 7000), stone("#3a3a3a", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const water = mesh(new THREE.PlaneGeometry(900, 1600), stone("#1a1a1a", "metal", 3), xs[1], 3, -600);
  water.rotation.x = -Math.PI / 2;
  scene.add(water);

  const wall = stone("#555555");
  const dark = stone("#262626");
  const metal = stone("#777777", "metal");
  const lit = new THREE.MeshBasicMaterial({ color: "#999999" });

  // Factory: a hall with a sawtooth roof, a chimney and a puff of smoke rising the whole time.
  scene.add(blk(700, 480, 600, wall, xs[0], 0, -450));
  for (let i = 0; i < 3; i++) {
    const tooth = blk(240, 40, 600, dark, xs[0] - 230 + i * 230, 520, -450);
    tooth.rotation.z = 0.45;
    scene.add(tooth);
  }
  scene.add(mesh(new THREE.CylinderGeometry(55, 70, 950, 16), metal, xs[0] + 250, 475, -600));
  for (let i = 0; i < 4; i++) {
    const u = (f / 90 + i / 4) % 1;
    const puff = mesh(new THREE.SphereGeometry(70 + u * 90, 14, 10), stone("#777777", "fabric"), xs[0] + 250 + u * 160, 1000 + u * 500, -600);
    puff.scale.setScalar(1 - u * 0.4);
    scene.add(puff);
  }
  scene.add(blk(220, 70, 4, lit, xs[0] - 150, 300, -148));
  scene.add(blk(200, 260, 4, dark, xs[0] + 120, 0, -148));

  // Ship: a hull on the channel with a cabin at its stern, bobbing gently.
  const ship = new THREE.Group();
  ship.add(blk(720, 160, 340, dark, 0, 0, 0));
  ship.add(blk(180, 170, 260, wall, -250, 160, 0));
  ship.add(mesh(new THREE.CylinderGeometry(25, 25, 220, 10), metal, -250, 440, 0));
  ship.position.set(xs[1], bob, 0);
  scene.add(ship);

  // Truck: a cab, a flatbed and four wheels.
  scene.add(blk(240, 280, 280, wall, xs[2] + 330, 60, 0));
  scene.add(blk(140, 90, 4, lit, xs[2] + 360, 220, 142));
  scene.add(blk(560, 60, 300, metal, xs[2], 100, 0));
  for (const wx of [-180, 180, 370]) for (const wz of [-150, 150]) {
    const wheel = mesh(new THREE.CylinderGeometry(60, 60, 50, 18), stone("#1a1a1a", "asphalt"), xs[2] + wx, 60, wz);
    wheel.rotation.x = Math.PI / 2;
    scene.add(wheel);
  }

  // Store: a shop front with a slanted awning, a lit window and a door.
  scene.add(blk(720, 440, 500, wall, xs[3], 0, -500));
  const awning = blk(780, 30, 220, stone("#999999", "fabric"), xs[3], 380, -200);
  awning.rotation.x = 0.35;
  scene.add(awning);
  scene.add(blk(300, 180, 4, lit, xs[3] - 160, 120, -248));
  scene.add(blk(150, 300, 4, dark, xs[3] + 200, 0, -248));

  // The box: the one thing that glows, with a strip of tape on top.
  const box = blk(170, 160, 170, toon("#dddddd"), bx, by, 0);
  scene.add(box);
  scene.add(blk(30, 6, 172, stone("#999999"), bx, by + 160, 0));

  // Its price, riding above it.
  const tag = label3d(`$${price}`, 150);
  tag.position.set(bx, by + 400, 0);
  scene.add(tag);

  // "+$" at the stop the box last reached.
  if (stops >= 1) {
    const plus = label3d("+$", 110, "#bbbbbb");
    plus.position.set(xs[Math.min(3, stops)], 60, 720);
    scene.add(plus);
  }

  // The character walks beside the box along the pier; phase from distance keeps feet planted.
  const sc = 1.3;
  const ph = (bx - xs[0]) / (walkRate() * sc);
  const moving = k > 0.001 && k < 3;
  const guy = hooded({ pose: moving ? walk(ph) : STAND });
  guy.scale.setScalar(sc);
  guy.position.set(bx - 300, 0, 380);
  scene.add(guy);

  // The camera tracks the box along the chain, always a little behind it, showing the depth of the yard.
  const back = isTall ? 1.2 : 1;
  const camera = new THREE.PerspectiveCamera(isTall ? 55 : 38, 1, 10, 40000);
  const drift = f * 0.8;
  camera.position.set(bx * 0.55 - 500 + drift, 1100 * back, 3300 * back);
  camera.lookAt(bx * 0.75 + drift * 0.5, 330, 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

