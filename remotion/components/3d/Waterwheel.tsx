// @ts-nocheck: written by scripts/convert-3d.ts from the flat Waterwheel.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, mix, k01, cyc, tall } from "./kit.ts";

// Water pours from a chute onto a turning mill wheel: an overshot wheel beside a stone mill house, its paddles dipping
// into the stream below. Water is pouring from the first frame; on the hit the flow swells and the wheel picks up to
// full speed while the miller on the bank points up at it. The camera glides along the bank toward the wheel.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const surge = k01(f, h - 15, h + 30);
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w, hh, d, mat, x, y, z, parent) => add(new THREE.BoxGeometry(w, hh, d), mat, x, y, z, parent);

  // The ground, the stream between two low banks, and ripples drifting downstream.
  const ground = add(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 12), 0, 0, 0);
  ground.rotation.x = -Math.PI / 2;
  box(6000, 16, 720, stone("#1a1a1a", "metal", 6), 0, 8, 0);
  box(6000, 60, 160, stone("#555555", "concrete", 8), 0, 30, 440);
  box(6000, 60, 160, stone("#555555", "concrete", 8), 0, 30, -440);
  const rip = stone("#999999", "metal");
  for (let i = 0; i < 8; i++) {
    const x = ((cyc(f, 200, 0) * 4000 + i * 530) % 4000) - 2000;
    box(180 + (i % 3) * 60, 4, 18, rip, x, 18, -260 + ((i * 97) % 520));
  }

  // The mill house behind the wheel, with a pitched roof and the axle running into its wall.
  const wall = stone("#555555", "concrete", 3);
  box(1800, 1300, 1000, wall, 300, 650, -1050);
  const tri = new THREE.Shape();
  tri.moveTo(-1000, 0);
  tri.lineTo(0, 520);
  tri.lineTo(1000, 0);
  tri.closePath();
  add(new THREE.ExtrudeGeometry(tri, { depth: 1100, bevelEnabled: false }), stone("#262626", "wood", 2), 300, 1300, -1600);
  box(260, 360, 20, new THREE.MeshBasicMaterial({ color: "#dddddd" }), 800, 800, -545);
  const axle = add(new THREE.CylinderGeometry(34, 34, 560, 16), stone("#999999", "metal"), 0, 600, -270);
  axle.rotation.x = Math.PI / 2;

  // The wheel: bright rims (the one thing that pops), wooden paddles and spokes, turning faster after the hit.
  let ang = 0;
  for (let i = 0; i < f; i++) ang += 0.012 + 0.02 * k01(i, h - 15, h + 45);
  const R = 550;
  const wheel = new THREE.Group();
  wheel.position.set(0, 600, 0);
  wheel.rotation.z = -ang;
  scene.add(wheel);
  const rim = toon("#dddddd");
  const wood = stone("#bbbbbb", "wood");
  for (const z of [-120, 120]) {
    add(new THREE.TorusGeometry(R, 22, 10, 56), rim, 0, 0, z, wheel);
    add(new THREE.TorusGeometry(R - 170, 16, 8, 48), stone("#999999", "wood"), 0, 0, z, wheel);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const b = box(200, 22, 250, wood, Math.cos(a) * (R - 60), Math.sin(a) * (R - 60), 0, wheel);
    b.rotation.z = a;
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    for (const z of [-120, 120]) {
      const s = box(R - 170, 26, 26, stone("#777777", "wood"), Math.cos(a) * (R - 170) / 2, Math.sin(a) * (R - 170) / 2, z, wheel);
      s.rotation.z = a;
    }
  }
  const hub = add(new THREE.CylinderGeometry(70, 70, 300, 20), stone("#bbbbbb", "metal"), 0, 0, 0, wheel);
  hub.rotation.x = Math.PI / 2;

  // The chute on two posts, carrying water to the top of the wheel; the falling water swells on the hit.
  const chuteY = 1350;
  const trough = stone("#262626", "wood");
  box(1650, 30, 230, trough, -675, chuteY, 0);
  box(1650, 70, 20, trough, -675, chuteY + 40, 110);
  box(1650, 70, 20, trough, -675, chuteY + 40, -110);
  for (const x of [-1350, -880]) box(50, chuteY, 50, stone("#555555", "wood"), x, chuteY / 2, -180);
  const water = stone("#dddddd", "metal");
  box(1650, 14 + 16 * surge, 190, water, -675, chuteY + 22, 0);
  const drops = 5 + Math.round(9 * surge);
  for (let i = 0; i < drops; i++) {
    const u = cyc(f, 14, (i * 5) % 14);
    box(18, 70, 18, water, 110 + (i % 3) * 26, chuteY - 30 - u * 170, -70 + (i % 4) * 45);
  }

  // The miller on the near bank looks up at the wheel and points at it as it picks up speed.
  const k = tall(t) ? 1.5 : 1.3;
  const guy = hooded({ pose: mix(STAND, { ...STAND, rs: 125, re: 140 }, surge), headDown: -18 });
  guy.position.set(-1050, 0, 780);
  guy.rotation.y = -0.45;
  guy.scale.setScalar(k);
  scene.add(guy);

  // One slow glide along the bank; the vertical canvas stands further back and higher so everything fits.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(f, dur, [-1700, 1000 * back, 3500 * back], [-500, 900 * back, 3000 * back], [-250, 650, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

