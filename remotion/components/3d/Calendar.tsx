// @ts-nocheck: written by scripts/convert-3d.ts from the flat Calendar.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, walk, walkRate, mix, STAND, k01, tall } from "./kit.ts";

// A month fills with X's day by day; without a label the header counts the days.
// A big wall calendar stands on a grey floor. Its torn pages flutter off the top corner, and the hooded figure walks past below it.
// One bright X after another crosses out the days. The camera glides slowly across the front.
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const c01 = (v) => Math.max(0, Math.min(1, v));

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const scene = new THREE.Scene();
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The place: a concrete floor and a dark back wall fading into the haze.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  box(9000, 3000, 40, stone("#262626", "concrete", 8), 0, 1500, -2600);

  // The calendar: a board on two feet, a light header, binder rings and a 7-column grid.
  const cw = 1400, cell = cw / 7, head = 200, rh = 200, top = 1300, x0 = -cw / 2;
  const gridTop = top - head - 10;
  box(cw, 1020, 40, stone("#262626", "wood", 3), 0, top - head - 510, 0);
  box(cw, head, 50, stone("#dddddd", "fabric", 2), 0, top - head / 2, 5);
  [-500, 500].forEach((x) => {
    box(60, top - 1000 + 80, 30, stone("#555555", "metal"), x, (top - 1020 - head + 80) / 2, -30);
    box(140, 60, 420, stone("#555555", "metal"), x, 30, 0);
  });
  const ringMat = stone("#999999", "metal");
  for (let k = 0; k < 6; k++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 90, 16), ringMat);
    r.position.set(x0 + 150 + k * 220, top, 0);
    r.castShadow = true;
    scene.add(r);
  }
  const lineMat = stone("#555555", "metal");
  for (let c = 1; c < 7; c++) box(6, 1000, 6, lineMat, x0 + c * cell, gridTop - 500, 22);
  for (let r = 1; r < 5; r++) box(cw, 6, 6, lineMat, 0, gridTop - r * rh, 22);

  // The days: each X draws itself stroke by stroke as the count passes it (the one bright thing).
  const count = interpolate(f, [6, dur * 0.85], [0, 31], clamp);
  const xs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), toon("#ffffff"), 62);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);
  const len = Math.hypot(130, 130);
  for (let k = 0; k < 31; k++) {
    const cx = x0 + (k % 7) * cell + cell / 2;
    const cy = gridTop - Math.floor(k / 7) * rh - rh / 2;
    const pr = c01(count - k);
    [[cx - 65, cy + 65, cx + 65, cy - 65], [cx + 65, cy + 65, cx - 65, cy - 65]].forEach(([a, b, c, d], j) => {
      const u = c01(pr * 2 - j);
      const ang = Math.atan2(d - b, c - a);
      const pos = new THREE.Vector3(a + Math.cos(ang) * len * u / 2, b + Math.sin(ang) * len * u / 2, 34);
      q.setFromAxisAngle(zAxis, ang);
      const sc = u > 0 ? new THREE.Vector3(len * u, 26, 16) : new THREE.Vector3(0, 0, 0);
      xs.setMatrixAt(k * 2 + j, m4.compose(pos, q, sc));
    });
  }
  xs.instanceMatrix.needsUpdate = true;
  xs.castShadow = true;
  scene.add(xs);

  // The header counts the days unless a label is given (Frame stamps the label).
  if (!p.label) {
    const day = label3d(`DAY ${Math.max(1, Math.ceil(count))}`, 130, "#1a1a1a");
    day.position.set(0, top - head / 2, 34);
    scene.add(day);
  }

  // Torn pages flutter off the top-right corner, over and over.
  for (let k = 0; k < 3; k++) {
    const age = ((f + k * 14) % 42) / 42;
    const pg = box(260, 180, 4, stone("#bbbbbb", "fabric"), 0, 0, 0);
    pg.position.set(480 + age * 700, top - 60 + age * 520 + Math.sin(age * 9 + k) * 80, 40 + age * 300);
    pg.rotation.set(age * 1.5, age * 0.8, -(age * 2.8 + k * 0.7));
    pg.scale.setScalar(Math.max(0.05, 1 - age * 0.8));
  }

  // The figure walks past in front of the calendar, then settles to a stand.
  const s = narrow ? 1.15 : 1;
  const walkEnd = dur * 0.9;
  const rate = Math.min(0.1, 1700 / (walkRate(0.9) * s * walkEnd));
  const ph = Math.min(f, walkEnd) * rate;
  const span = walkRate(0.9) * s * walkEnd * rate;
  const pose = mix(walk(ph, 0.9), STAND, k01(f, walkEnd, walkEnd + 12));
  const guy = hooded({ pose });
  guy.scale.setScalar(s);
  guy.position.set(-span / 2 + walkRate(0.9) * s * ph, 0, 520);
  scene.add(guy);

  // One slow glide across the front; the vertical canvas stands further back so the full width fits.
  const back = narrow ? 1.5 : 1;
  const camera = dolly(f, dur, [-600, 900, 3400 * back], [350, 800, 2800 * back], [0, narrow ? 760 : 680, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

