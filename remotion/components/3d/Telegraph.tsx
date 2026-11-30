// @ts-nocheck: written by scripts/convert-3d.ts from the flat Telegraph.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, sitAt, stone, dolly, k01, stage, tall, font } from "./kit.ts";

// A telegraph key taps; dots and dashes run along the wire from pole to pole.
// The operator sits at a field desk with the key; a line of poles crosses the field behind, and glowing
// dots and dashes run along the sagging wire. The camera glides slowly along the line.
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};
const cyl = (r, h, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), mat);
  m.position.set(x, y, z);
  return m;
};

const WZ = -700; // the pole line
const TOP = 1060; // wire height at a pole
const SPAN = 1400;
const wireY = (x) => {
  const fr = ((((x + 2100) % SPAN) + SPAN) % SPAN) / SPAN;
  return TOP - 110 * Math.sin(Math.PI * fr);
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const s = stage(t);
  const down = f % 12 < 5;
  const code = [1, 0, 1, 1, 0, 0, 1, 0, 1, 0]; // 1 = dash, 0 = dot
  const scene = new THREE.Scene();

  // The field.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(10000, 7000), stone("#3a3a3a", "concrete", 12));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Poles with crossarms and insulators.
  const wood = stone("#777777", "wood");
  const pale = stone("#bbbbbb", "metal");
  for (let k = -1; k <= 4; k++) {
    const x = -2100 + k * SPAN;
    scene.add(cyl(26, TOP + 60, wood, x, (TOP + 60) / 2, WZ));
    scene.add(box(320, 30, 40, wood, x, TOP + 10, WZ));
    scene.add(cyl(14, 40, pale, x + 110, TOP + 40, WZ));
    scene.add(cyl(14, 40, pale, x - 110, TOP + 40, WZ));
  }

  // The wire, sagging between poles.
  const wireMat = stone("#dddddd", "metal");
  const pts = [];
  for (let x = -3700; x <= 3700; x += 70) pts.push(new THREE.Vector3(x, wireY(x), WZ));
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 6, 6), wireMat));

  // The lead from the desk out to the nearest pole.
  const lead = new THREE.CatmullRomCurve3([
    new THREE.Vector3(330, 175, -110), new THREE.Vector3(500, 20, -380),
    new THREE.Vector3(690, 20, WZ + 20), new THREE.Vector3(700, TOP - 10, WZ + 10),
  ]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(lead, 40, 5, 6), stone("#999999", "metal")));

  // The desk and the stool.
  const deskMat = stone("#555555", "wood");
  scene.add(box(520, 20, 320, deskMat, 260, 170, 0));
  for (const [dx, dz] of [[20, -140], [500, -140], [20, 140], [500, 140]]) scene.add(box(24, 160, 24, deskMat, dx, 80, dz));
  const hip = new THREE.Vector3(-150, 107, 0);
  scene.add(box(160, 95, 160, stone("#262626", "wood"), hip.x - 30, 47, 0));

  // The key: a base, and a lever that taps down on its pivot.
  scene.add(box(280, 30, 130, stone("#262626", "metal"), 170, 195, 0));
  const lever = new THREE.Group();
  lever.position.set(290, 225, 0); // pivot at the back
  lever.rotation.z = down ? 0.12 : 0;
  lever.add(box(240, 16, 44, stone("#bbbbbb", "metal"), -120, 0, 0));
  lever.add(cyl(34, 22, stone("#dddddd", "metal"), -230, 18, 0));
  scene.add(lever);

  // The operator at the key.
  const guy = sitAt(hip, 0);
  scene.add(guy);

  // Dots and dashes running along the wire: the one bright thing.
  const lit = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  code.forEach((c, i) => {
    const x = ((f * 14 + i * 300) % 4800) - 2400;
    const m = c
      ? new THREE.Mesh(new THREE.CapsuleGeometry(22, 70, 6, 12), lit)
      : new THREE.Mesh(new THREE.SphereGeometry(26, 16, 12), lit);
    if (c) m.rotation.z = Math.PI / 2;
    m.position.set(x, wireY(x), WZ);
    scene.add(m);
  });

  // One slow glide along the line; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(
    f, dur * 0.9,
    [-700, 650 * back, 2500 * back],
    [400, 600 * back, 2100 * back],
    [150, 560, -250],
  );
  const glow = k01(f, 0, 6) * (down ? 1 : 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
      <text x={s.cx} y={s.cy + 400} textAnchor="middle" fontSize={70} fontFamily={font.impact} fill={glow ? "#fff" : "#777"}>·– ·· –·</text>
    </Frame>
  );
}

