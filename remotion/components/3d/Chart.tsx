// @ts-nocheck: written by scripts/convert-3d.ts from the flat Chart.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, k01, tall, walk, walkRate, mix, STAND } from "./kit.ts";

// A line graph built as a glowing rail grows across a dark wall; the hooded figure walks along its tip.
// "comeback" dips hard (bottoming out on the hit word), then rockets past the GOAL line.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const isTall = tall(t);
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Same curve as the flat chart: 10 points, zig-zag noise, clamped.
  const trend = p.trend ?? "up";
  const N = 10;
  const shape = (u) => (trend === "down" ? 0.9 - 0.8 * u : trend === "comeback" ? (u < 0.45 ? 0.55 - 1.1 * u : 0.05 + 1.7 * (u - 0.45)) : 0.1 + 0.8 * u);
  const v = (i) => Math.min(0.97, Math.max(0.03, shape(i / (N - 1)) + (i && i < N - 1 ? (i % 2 ? 0.06 : -0.04) : 0)));
  const x0 = -1200, x1 = 1200, base = 80;
  const H = p.label ? 950 : 1100;
  const Y = (u) => base + H * u;
  const pts = Array.from({ length: N }, (_, i) => [x0 + ((x1 - x0) * i) / (N - 1), Y(v(i))]);

  // The line draws itself; on "comeback" it reaches the bottom of the dip on the hit word.
  const h = Math.min(dur * 0.7, Math.max(12, hit ?? dur * 0.5));
  const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) };
  const k = trend === "comeback" ? interpolate(f, [4, h, dur * 0.75], [0, 0.45, 1], ease) : interpolate(f, [4, dur * 0.75], [0, 1], ease);
  const at = (pos) => {
    const i = Math.min(N - 2, Math.floor(pos));
    const q = pos - i;
    return [i, [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * q, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * q]];
  };
  const pos = k * (N - 1);
  const [i, tip] = at(pos);

  // The room: dark floor and a back wall with faint grid grooves.
  add(new THREE.BoxGeometry(9000, 20, 6000), stone("#1a1a1a", "concrete", 8), 0, -10, 0);
  add(new THREE.BoxGeometry(3800, 2200, 80), stone("#262626", "concrete", 4), 0, 1100, -340);
  [0.25, 0.5, 0.75, 1].forEach((g) => {
    add(new THREE.BoxGeometry(x1 - x0, 10, 20), stone("#3a3a3a"), 0, Y(g), -295);
    add(new THREE.BoxGeometry(60, 18, 40), stone("#777777"), x0 - 45, Y(g), -40);
  });
  // Axes: an upright post and a floor bar.
  add(new THREE.BoxGeometry(34, H + 260, 60), stone("#bbbbbb", "metal"), x0, (H + 260) / 2, -40);
  add(new THREE.BoxGeometry(x1 - x0 + 60, 30, 60), stone("#bbbbbb", "metal"), 30, 15, -40);

  // GOAL: a dashed bar across the wall near the top, with its word.
  const gy = Y(0.92);
  for (let d = 0; d < 11; d++) add(new THREE.BoxGeometry(120, 16, 20), stone("#999999"), x0 + 110 + d * 210, gy, -220);
  const goal = label3d("GOAL", 90, "#999999");
  goal.position.set(x1 - 160, gy + 80, -220);
  scene.add(goal);

  // The area under the line: a solid grey hill growing behind the rail.
  if (tip[0] - x0 > 4) {
    const sh = new THREE.Shape();
    sh.moveTo(x0, 0);
    pts.slice(0, i + 1).forEach((q) => sh.lineTo(q[0], q[1]));
    sh.lineTo(tip[0], tip[1]);
    sh.lineTo(tip[0], 0);
    sh.lineTo(x0, 0);
    add(new THREE.ExtrudeGeometry(sh, { depth: 120, bevelEnabled: false }), stone("#3a3a3a"), 0, 0, -150);
  }

  // The line itself: the one bright thing, a rail of toon segments.
  const rail = toon("#ffffff");
  const shown = [...pts.slice(0, i + 1), tip];
  for (let j = 0; j < shown.length - 1; j++) {
    const [a, b] = [shown[j], shown[j + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1) continue;
    add(new THREE.BoxGeometry(len + 34, 36, 170), rail, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  add(new THREE.SphereGeometry(52, 24, 16), rail, tip[0], tip[1], 40);
  // Sparks spinning round the tip.
  for (let s = 0; s < 4; s++) {
    const ang = ((s * 90 + f * 6) * Math.PI) / 180;
    const r = 95 + 25 * Math.sin(f / 3 + s);
    add(new THREE.BoxGeometry(50, 14, 14), stone("#dddddd"), tip[0] + Math.cos(ang) * r, tip[1] + Math.sin(ang) * r, 60, ang);
  }

  // The walker, just behind the tip, feet on the rail; walks while the line grows, then settles.
  const sc = isTall ? 1.05 : 0.9;
  const [, foot] = at(Math.max(0, pos - 80 / ((x1 - x0) / (N - 1))));
  const ph = (foot[0] - x0) / (walkRate() * sc);
  const settle = k01(f, dur * 0.75, dur * 0.75 + 14);
  const guy = hooded({ pose: mix(walk(ph), STAND, settle) });
  guy.scale.setScalar(sc);
  guy.position.set(foot[0], foot[1] + 18, 10);
  scene.add(guy);

  // One slow sideways glide; the tall canvas stands back and drifts with the tip so both fit.
  const glide = k01(f, 0, dur);
  const tx = tip[0] * (isTall ? 0.55 : 0.25);
  const camera = new THREE.PerspectiveCamera(38, 1, 10, 30000);
  camera.position.set(tx - 700 + 1100 * glide, isTall ? 1150 : 950, (isTall ? 4400 : 3400) - 400 * glide);
  camera.lookAt(new THREE.Vector3(tx, isTall ? 850 : 700, 0));

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

