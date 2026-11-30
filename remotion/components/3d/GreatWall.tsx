// @ts-nocheck: written by scripts/convert-3d.ts from the flat GreatWall.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, STAND, k01, cyc, tickAt, tall, pop } from "./kit.ts";

// The Great Wall snakes over the hills; signal fires light tower to tower, one after another, while the
// hooded traveller walks up below the first tower and stops to watch the fires run away over the ridges.
const PTS = [
  [-2400, 0, 1300],
  [-1400, 320, 800],
  [-550, 90, 250],
  [300, 460, -350],
  [1100, 160, -950],
  [1900, 620, -1650],
  [2900, 300, -2500],
];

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

  // The land: a dark floor and rolling hills under each bend of the wall.
  const floor = mesh(new THREE.PlaneGeometry(16000, 16000), stone("#262626", "concrete", 24), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const hillMat = stone("#3a3a3a", "concrete", 6);
  PTS.forEach(([x, y, z], i) => {
    const hill = mesh(new THREE.SphereGeometry(1, 28, 18), hillMat, x, -250, z);
    hill.scale.set(1100 + (i * 97) % 300, y + 250, 1000 + (i * 61) % 300);
    scene.add(hill);
  });

  // The wall: thick sloping segments from bend to bend, with a few battlements on top.
  const wallMat = stone("#777777", "concrete", 3);
  const capMat = stone("#999999", "concrete", 1);
  for (let i = 0; i < PTS.length - 1; i++) {
    const a = new THREE.Vector3(...PTS[i]);
    const b = new THREE.Vector3(...PTS[i + 1]);
    const len = a.distanceTo(b);
    const mid = a.clone().lerp(b, 0.5);
    const seg = mesh(new THREE.BoxGeometry(170, 420, len + 120), wallMat, mid.x, mid.y - 160, mid.z);
    seg.lookAt(b.x, b.y - 160, b.z);
    scene.add(seg);
    [0.25, 0.5, 0.75].forEach((u) => {
      const q = a.clone().lerp(b, u);
      const c = mesh(new THREE.BoxGeometry(60, 80, 90), capMat, q.x, q.y + 90, q.z);
      c.quaternion.copy(seg.quaternion);
      scene.add(c);
    });
  }

  // Towers at every bend; their fires catch one by one, each with a wisp of smoke.
  const towerMat = stone("#999999", "concrete", 2);
  const panMat = stone("#3a3a3a", "metal", 1);
  const smokeMat = stone("#555555", "concrete", 1);
  const fireMat = toon("#ffffff");
  const towers = PTS.slice(1, -1);
  towers.forEach(([x, y, z], i) => {
    scene.add(mesh(new THREE.BoxGeometry(340, 460, 340), towerMat, x, y + 110, z));
    scene.add(mesh(new THREE.CylinderGeometry(90, 70, 50, 16), panMat, x, y + 365, z));
    const at = tickAt(i, towers.length, dur);
    if (f < at) return;
    const grow = k01(f, at, at + 14, pop);
    const fl = 1 + Math.sin(f / 3 + i) * 0.12;
    const fire = mesh(new THREE.ConeGeometry(80, 260, 14), fireMat, x, y + 390 + 130 * grow * fl, z);
    fire.scale.set(grow * (2 - fl), grow * fl, grow * (2 - fl));
    fire.rotation.z = Math.sin(f / 5 + i * 2) * 0.08;
    scene.add(fire);
    [0, 1, 2].forEach((j) => {
      const u = cyc(f, 45, j * 15);
      const puff = mesh(new THREE.SphereGeometry(1, 12, 10), smokeMat, x + Math.sin(f / 12 + j) * 40 + u * 120, y + 560 + u * 500, z);
      puff.scale.setScalar((50 + j * 20 + u * 60) * grow * (1 - u * 0.6));
      scene.add(puff);
    });
  });

  // The traveller walks in toward the first tower, then stops and looks up the wall.
  const k = 1.5;
  const yaw = Math.PI / 4;
  const go = k01(f, 0, dur * 0.35);
  const ph = go * 14;
  const step = walkRate() * k * ph;
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: go < 1 ? 0 : -18 });
  guy.scale.setScalar(k);
  guy.rotation.y = yaw;
  guy.position.set(-2300 + Math.cos(yaw) * step, 0, 2050 - Math.sin(yaw) * step);
  scene.add(guy);

  // A slow glide along the wall; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(
    f,
    dur,
    [-3600 - 300 * back, 900 * back, 3700 * back],
    [-3000 - 300 * back, 1050 * back, 3100 * back],
    [-700, 350, 400],
    45,
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

