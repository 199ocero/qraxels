// @ts-nocheck: written by scripts/convert-3d.ts from the flat Aqueduct.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, cyc, tall } from "./kit.ts";

// Water flows along the channel on top of a two-tier aqueduct and pours into a basin.
// The water front runs along the channel, reaches the end on the hit and pours down; the basin fills by ~90%.
// The hooded traveller walks along the foot of the arches toward the basin; the camera glides alongside.
const X0 = -2200;
const L = 3600;
const TOP = 1200;

// One tier: a long wall with n round arches cut out of its bottom edge, extruded to a depth.
function tier(y, h, n, depth, band, grey) {
  const w = L / n;
  const pt = w * 0.22;
  const r = (w - pt) / 2;
  const sy = h - band - r;
  const s = new THREE.Shape();
  s.moveTo(X0, 0);
  for (let i = 0; i < n; i++) {
    const a = X0 + i * w + pt / 2;
    s.lineTo(a, 0);
    s.lineTo(a, sy);
    s.absarc(a + r, sy, r, Math.PI, 0, true);
    s.lineTo(a + 2 * r, 0);
  }
  s.lineTo(X0 + L, 0);
  s.lineTo(X0 + L, h);
  s.lineTo(X0, h);
  s.lineTo(X0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(g, stone(grey, "concrete", 6));
  m.position.y = y;
  return m;
}

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  // The world: a wide stone plain.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#3a3a3a", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // The aqueduct: four big arches below, seven smaller ones above, the channel on top.
  scene.add(tier(0, 700, 4, 340, 120, "#777777"));
  scene.add(tier(700, 500, 7, 280, 80, "#999999"));
  const chan = stone("#777777", "concrete", 4);
  scene.add(box(L, 30, 280, chan, X0 + L / 2, TOP + 15, 0));
  scene.add(box(L, 90, 30, chan, X0 + L / 2, TOP + 45, 125));
  scene.add(box(L, 90, 30, chan, X0 + L / 2, TOP + 45, -125));
  scene.add(box(170, 30, 140, chan, X0 + L + 85, TOP + 15, 0)); // spout

  // The basin at the foot of the end pier.
  const bx = X0 + L + 150;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(320, 340, 160, 40, 1, true), stone("#555555", "concrete", 3));
  rim.position.set(bx, 80, 0);
  scene.add(rim);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(290, 290, 10, 40), stone("#1a1a1a", "concrete", 2));
  inner.position.set(bx, 6, 0);
  scene.add(inner);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(330, 16, 8, 40), stone("#777777", "concrete", 2));
  lip.rotation.x = Math.PI / 2;
  lip.position.set(bx, 160, 0);
  scene.add(lip);

  // The water: the one bright thing. Its front runs along the channel and reaches the spout on the hit.
  const water = toon("#ffffff");
  const front = X0 + 1400 + (L + 150 - 1400) * k01(f, 0, h);
  const wl = front - X0;
  scene.add(box(wl, 36, 210, water, X0 + wl / 2, TOP + 50, 0));
  for (let i = 0; i < 12; i++) {
    const x = X0 + ((i * 330 + f * 14) % L);
    if (x + 120 < front) scene.add(box(120, 10, 40 + (i * 37) % 60, water, x + 60, TOP + 72, ((i * 97) % 140) - 70));
  }

  // After the hit it pours: the stream drops to the basin, which fills.
  const pour = k01(f, h, h + 20);
  const fill = k01(f, h + 15, dur * 0.9);
  const sx = X0 + L + 150;
  if (pour > 0) {
    const len = (TOP + 30 - 20) * pour;
    const st = new THREE.Mesh(new THREE.CylinderGeometry(36, 46, len, 16), water);
    st.position.set(sx, TOP + 30 - len / 2, 0);
    scene.add(st);
    for (let i = 0; i < 5; i++) {
      const u = cyc(f, 18, i * 4);
      const d = new THREE.Mesh(new THREE.SphereGeometry(22, 10, 8), water);
      d.position.set(sx + 50 + u * 60, TOP - u * (TOP - 150), ((i * 53) % 60) - 30);
      if (u * (TOP - 150) < len) scene.add(d);
    }
  }
  const lvl = 10 + fill * 130;
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(300, 300, lvl, 40), water);
  pool.position.set(bx, lvl / 2, 0);
  scene.add(pool);
  if (pour > 0) {
    const u = cyc(f, 24, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(60 + u * 200, 8, 6, 32), water);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx, lvl + 4, 0);
    scene.add(ring);
  }

  // The traveller walks along the arches toward the basin, then stops and looks up at the pour.
  const k = 1.3;
  const go = k01(f, 0, dur * 0.7);
  const span = 1900;
  const ph = go * (span / (walkRate() * k));
  const guy = hooded({ pose: go < 1 ? walk(ph) : undefined, headDown: go < 1 ? 0 : -20 });
  guy.scale.setScalar(k);
  guy.position.set(-1100 + span * go, 0, 520);
  scene.add(guy);

  // One slow glide along the aqueduct; the tall canvas stands further back.
  const b = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-700, 900 * b, 4300 * b], [400, 750 * b, 3500 * b], [350, 650, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

