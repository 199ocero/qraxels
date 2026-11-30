// @ts-nocheck: written by scripts/convert-3d.ts from the flat Heartbeat.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, k01, tall, mix, STAND, VICTORY } from "./kit.ts";

// A heart monitor: the line flatlines, then a beat kicks back in, stronger.
// A dim ward: the hooded figure stands at a bedside monitor. The trace sweeps steadily, falls flat,
// and on the hit it comes back taller while the heart on the screen pulses bright. The camera drifts in.
const W = 840; // trace width on the screen
const P = W / 3; // one beat every third of the screen
const SPEED = 14; // sweep speed, units per frame
const lerp1 = (a, b, k) => a + (b - a) * k;

// One beat's outline, 0 = baseline, 1 = the tall spike.
const spike = (m) => {
  if (m < 0.38 || m > 0.55) return 0;
  if (m < 0.42) return lerp1(0, -0.15, (m - 0.38) / 0.04);
  if (m < 0.46) return lerp1(-0.15, 1, (m - 0.42) / 0.04);
  if (m < 0.5) return lerp1(1, -0.35, (m - 0.46) / 0.04);
  return lerp1(-0.35, 0, (m - 0.5) / 0.05);
};

const tube = (pts, mat) => {
  if (pts.length < 2) return null;
  const path = new THREE.CurvePath();
  for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
  return new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 3, 7, 6, false), mat);
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const at = hit ?? dur * 0.5;
  const flat = at * 0.4;
  const amp = (fx) => (fx < flat ? 1 : fx < at ? 0 : 1.5);
  const scene = new THREE.Scene();

  // The room: floor, back wall, a bed to the left.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(7000, 2600, 40), stone("#3a3a3a", "concrete", 8));
  wall.position.set(0, 1300, -900);
  scene.add(wall);
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1400, 160, 760), stone("#3a3a3a", "metal"));
  bedFrame.position.set(-1350, 200, -200);
  scene.add(bedFrame);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1360, 90, 720), stone("#555555", "fabric"));
  mattress.position.set(-1350, 325, -200);
  scene.add(mattress);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(260, 70, 500), stone("#777777", "fabric"));
  pillow.position.set(-800, 405, -200);
  scene.add(pillow);

  // The monitor on its stand.
  const cy = 820;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, cy - 300, 12), stone("#555555", "metal"));
  pole.position.set(0, (cy - 300) / 2, -40);
  scene.add(pole);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(220, 240, 30, 24), stone("#3a3a3a", "metal"));
  foot.position.set(0, 15, -40);
  scene.add(foot);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1040, 660, 140), stone("#3a3a3a", "metal"));
  body.position.set(0, cy, -40);
  scene.add(body);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(940, 560, 10), stone("#1a1a1a", "metal"));
  glass.position.set(0, cy, 32);
  scene.add(glass);

  // The trace: a sweeping line with a gap ahead of its bright head.
  const head = (f * SPEED + W * 0.7) % W;
  const line = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const a = [], b = [];
  let headPt = null;
  for (let i = 0; i <= 280; i++) {
    const x = (i * W) / 280;
    if (x > head && x < head + 50) continue;
    const fx = x <= head ? f - (head - x) / SPEED : f - (head + W - x) / SPEED;
    const y = spike((x % P) / P) * 130 * amp(fx);
    const v = new THREE.Vector3(x - W / 2, cy - 40 + y, 45);
    (x <= head ? a : b).push(v);
    if (x <= head) headPt = v;
  }
  [tube(a, line), tube(b, line)].forEach((m) => m && scene.add(m));
  if (headPt) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), line);
    dot.position.copy(headPt);
    scene.add(dot);
  }

  // The heart in the screen's corner: dim, then pulsing bright once the beat is back.
  const beatK = f >= at ? Math.max(0, 1 - ((f - at) % 20) / 7) : 0;
  const hs = new THREE.Shape();
  hs.moveTo(0, -60);
  hs.bezierCurveTo(-30, -30, -90, 0, -60, 45);
  hs.bezierCurveTo(-40, 75, -5, 60, 0, 30);
  hs.bezierCurveTo(5, 60, 40, 75, 60, 45);
  hs.bezierCurveTo(90, 0, 30, -30, 0, -60);
  const heart = new THREE.Mesh(
    new THREE.ExtrudeGeometry(hs, { depth: 24, bevelEnabled: true, bevelSize: 6, bevelThickness: 6 }),
    toon(f >= at ? (beatK > 0.3 ? "#ffffff" : "#bbbbbb") : "#555555"),
  );
  heart.position.set(330, cy + 180, 45);
  heart.scale.setScalar(0.8 * (1 + 0.3 * beatK));
  scene.add(heart);

  // The pulse number: steady, zero while flat, higher once it kicks back in.
  const bpm = label3d(f < flat ? "72" : f < at ? "0" : "110", 80, "#dddddd");
  bpm.position.set(-360, cy + 170, 50);
  scene.add(bpm);

  // The watcher leans in as the line dies, and lifts their arms when it returns.
  const lean = k01(f, flat, flat + 18);
  const joy = k01(f, at, at + 20);
  const pose = mix(mix(STAND, { ...STAND, t: 22, rs: 30, re: 50 }, lean), VICTORY, joy * 0.6);
  const guy = hooded({ pose, headDown: 12 * lean * (1 - joy) - 10 * joy });
  guy.scale.setScalar(1.35);
  guy.position.set(780, 0, 380);
  guy.rotation.y = Math.PI + 0.5;
  scene.add(guy);

  // A slow drift in; the tall canvas stands further back so monitor and figure both fit.
  const back = tall(t) ? 1.8 : 1;
  const camera = dolly(f, dur, [-500, 1000 * back, 3000 * back], [100, 900 * back, 2400 * back], [180, 760, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

