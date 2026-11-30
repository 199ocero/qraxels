// @ts-nocheck: written by scripts/convert-3d.ts from the flat Split.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, label3d, dolly, run, k01, tall } from "./kit.ts";

// You vs them, shown as one set split by a wall. On the left, a grey figure lies in bed at night and scrolls a glowing phone.
// On the right, the hooded character runs down a road at dawn while the road keeps scrolling past.
// The sun climbs, and on the hit the runner's label turns bright.
const RUN_RATE = 72;
const runAir = (ph) => 14 * Math.max(0, -Math.cos(2 * ph));

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const T = tall(t);
  const hitF = hit ?? dur * 0.5;
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  const half = T ? 950 : 1750;
  const sc = T ? 1.25 : 1.1;

  // ---- The place: a bedroom (x < 0) and a road at dawn (x > 0), split by one wall ----
  box(half + 400, 20, 3000, stone("#3a3a3a", "wood", 6), -(half + 400) / 2, -10, -600);
  box(4200, 20, 5600, stone("#1a1a1a", "concrete", 8), 2100, -10, -1200);
  box(4200, 4, 700, stone("#262626", "asphalt", 6), 2100, 1, 0);
  box(half + 400, 1400, 30, stone("#262626"), -(half + 400) / 2, 700, -900);
  box(40, 1400, 2600, stone("#555555"), 0, 700, -400);

  // Bedroom window with a moon.
  const bedCx = T ? -520 : -900;
  const Lb = T ? 760 : 1000;
  box(440, 340, 20, stone("#555555", "wood"), bedCx, 780, -880);
  box(390, 290, 10, new THREE.MeshBasicMaterial({ color: "#1a1a1a" }), bedCx, 780, -868);
  add(new THREE.SphereGeometry(48, 24, 16), new THREE.MeshBasicMaterial({ color: "#999999" }), bedCx - 80, 840, -860);

  // The bed: frame, mattress, pillow, and a blanket over the legs.
  const top = 150;
  box(Lb, 70, 520, stone("#3a3a3a", "wood"), bedCx, 45, 0);
  box(Lb - 20, 70, 500, stone("#555555", "fabric"), bedCx, top - 35, 0);
  box(160, 50, 320, stone("#999999", "fabric"), bedCx + Lb / 2 - 100, top + 25, 0);

  // The scroller: lying on their side, phone held up over their face.
  const lsc = sc * 0.9;
  const hipX = bedCx - Lb * 0.08;
  const hipY = top + 38 * lsc;
  const lie = { t: 90, ls: 150, le: 200, rs: 160, re: 210, lh: -90, lk: -90, rh: -95, rk: -95 };
  const sleeper = hooded({ pose: lie, hands: [[150, -90], [160, -100]], color: "#888888" });
  sleeper.scale.setScalar(lsc);
  sleeper.position.set(hipX, hipY - 185 * lsc, 0);
  scene.add(sleeper);
  box(Lb * 0.45, 60, 520, stone("#3a3a3a", "fabric"), bedCx - Lb * 0.27, top + 25, 0);

  // The glowing phone: it flickers and bobs as the thumb scrolls.
  const glow = 0.6 + 0.4 * Math.sin(f / 4);
  const phone = box(60, 100, 10, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: glow }),
    hipX + 150 * lsc, hipY + 145 * lsc + Math.sin(f / 9) * 4, 40);
  phone.rotation.z = -0.25;

  // ---- The runner side: the road scrolls past a runner held in place, so their feet stay planted ----
  const ph = f * 0.32;
  const off = ph * RUN_RATE * sc;
  const xa = 120;
  const xb = half + 700;
  const R = xb - xa;
  const edge = (x) => Math.max(0.001, Math.min(1, (x - xa) / 250, (xb - x) / 250));
  const dashMat = stone("#bbbbbb");
  for (let i = 0; i < Math.ceil(R / 380); i++) {
    const x = xa + (((i * 380 - off) % R) + R) % R;
    box(200 * edge(x), 6, 34, dashMat, x, 4, 300);
  }
  const postMat = stone("#777777", "metal");
  for (let i = 0; i < 4; i++) {
    const x = xa + (((i * (R / 4) - off) % R) + R) % R;
    const e = edge(x);
    add(new THREE.CylinderGeometry(16, 20, 700 * e, 10), postMat, x, 350 * e, -520);
    box(120 * e, 24, 40, postMat, x + 50 * e, 700 * e, -520);
  }

  const rx = T ? 500 : 900;
  const runner = hooded({ pose: run(ph) });
  runner.scale.setScalar(sc);
  runner.position.set(rx, runAir(ph) * sc, 0);
  scene.add(runner);

  // The sun is clear of the horizon by the hit and keeps climbing slowly until about 90% of dur.
  const sunY = -200 + 650 * k01(f, 0, hitF) + 220 * k01(f, hitF, dur * 0.9);
  add(new THREE.SphereGeometry(260, 32, 20), new THREE.MeshBasicMaterial({ color: "#dddddd" }), rx + 450, sunY, -3300);

  // ---- The two names: "them" stays dim, "you" turns bright on the hit ----
  const ly = T ? 1050 : 900;
  const sz = (s) => Math.min(T ? 140 : 170, (half * 0.85) / (0.6 * Math.max(1, s.length)));
  const left = String(p.left).toUpperCase();
  const right = String(p.right).toUpperCase();
  const lt = label3d(left, sz(left), "#777777");
  lt.position.set(-half / 2, ly, -200);
  scene.add(lt);
  const rt = label3d(right, sz(right), f >= hitF ? "#ffffff" : "#999999");
  rt.position.set(half / 2, ly, -200);
  scene.add(rt);

  // One slow glide from the bedroom side toward the road; the Short stands further back so both halves fit.
  const camera = T
    ? dolly(f, dur, [-220, 1000, 4900], [160, 860, 4500], [0, 460, 0])
    : dolly(f, dur, [-380, 820, 3300], [260, 660, 2900], [0, 380, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

