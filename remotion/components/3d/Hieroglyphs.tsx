// @ts-nocheck: written by scripts/convert-3d.ts from the flat Hieroglyphs.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, tall, STAND } from "./kit.ts";

// A wall of real hieroglyphs lights up sign by sign under a torch, read in columns top to bottom: "life, prosperity,
// health" (ankh wedja seneb), "the good god" (netjer nefer), and Thutmose III's throne name Menkheperre in a cartouche.
// The hooded reader walks along the tomb wall toward the torch; the cartouche lights on the hit.
const GLYPH_COLUMNS = [{ signs: "𓋹𓍑𓋴" }, { signs: "𓊹𓄤" }, { signs: "𓇳𓏠𓆣", cartouche: true }, { signs: "𓋹𓍑𓋴" }];
const CW = 300, RH = 250, TOP = 1250;

const part = (g, geo, m, x, y, z = 0, rz = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.z = rz;
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return o;
};
const bx = (w, h, d = 26) => new THREE.BoxGeometry(w, h, d);

// Each sign as bold carved relief, built from simple solids.
function sign(ch, m) {
  const g = new THREE.Group();
  if (ch === "𓋹") {
    part(g, new THREE.TorusGeometry(32, 12, 10, 24), m, 0, 50).scale.set(0.8, 1.2, 1);
    part(g, bx(120, 22), m, 0, 6);
    part(g, bx(24, 110), m, 0, -52);
  } else if (ch === "𓍑") {
    part(g, bx(22, 180), m, 0, 0);
    part(g, new THREE.TorusGeometry(50, 9, 8, 20, Math.PI), m, 0, 30, 0, Math.PI / 2);
    part(g, new THREE.SphereGeometry(26, 14, 10), m, 0, -78);
  } else if (ch === "𓋴") {
    part(g, bx(60, 130), m, 0, -20);
    part(g, new THREE.SphereGeometry(34, 14, 10), m, 0, 55).scale.set(1, 0.8, 0.6);
  } else if (ch === "𓊹") {
    part(g, bx(24, 180), m, -20, 0);
    part(g, bx(64, 80), m, 22, 45, 0, -0.15);
  } else if (ch === "𓄤") {
    part(g, new THREE.SphereGeometry(46, 16, 12), m, 0, -40).scale.set(1, 1.1, 0.5);
    part(g, bx(20, 110), m, 0, 50);
    part(g, bx(66, 18), m, 0, 70);
  } else if (ch === "𓇳") {
    const d = part(g, new THREE.CylinderGeometry(70, 70, 24, 32), m, 0, 0);
    d.rotation.x = Math.PI / 2;
    part(g, new THREE.SphereGeometry(18, 12, 10), m, 0, 0, 20);
  } else if (ch === "𓏠") {
    part(g, bx(180, 44), m, 0, -20);
    for (let i = 0; i < 5; i++) part(g, bx(20, 44), m, -64 + i * 32, 26);
  } else {
    part(g, new THREE.SphereGeometry(62, 16, 12), m, 0, -10).scale.set(0.75, 1, 0.45);
    part(g, new THREE.SphereGeometry(26, 12, 10), m, 0, 70).scale.set(1, 0.8, 0.5);
    for (let i = 0; i < 3; i++) part(g, bx(150, 12, 14), m, 0, -40 + i * 30, -4, (i - 1) * 0.25);
  }
  return g;
}

function capsule(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The tomb: dark floor, a carved wall, two pillars and a lintel.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), stone("#1a1a1a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const room = new THREE.Group();
  scene.add(room);
  part(room, bx(2200, 1700, 80), stone("#262626", "concrete", 5), 0, 850, -40);
  part(room, bx(2400, 160, 300), stone("#3a3a3a"), 0, 1760, 60);
  for (const x of [-1020, 1020]) part(room, new THREE.CylinderGeometry(95, 110, 1700, 24), stone("#3a3a3a"), x, 850, 200);

  // When each sign lights: the run before the cartouche ends on the hit, the cartouche and the last column after it.
  const signs = GLYPH_COLUMNS.flatMap((col, c) => Array.from(col.signs).map((g, r) => ({ g, c, r })));
  const n = signs.length, k0 = signs.findIndex((x) => GLYPH_COLUMNS[x.c].cartouche);
  const H = Math.min(dur * 0.7, Math.max(dur * 0.2, hit ?? dur * 0.5));
  const at = (i) => (i < k0 ? (i / k0) * H : H + ((i - k0) / (n - k0)) * (dur * 0.9 - H));
  const shown = signs.filter((_, i) => f >= at(i)).length;

  const dark = stone("#3a3a3a"), lit = stone("#dddddd"), now = toon("#ffffff");
  signs.forEach(({ g, c, r }, i) => {
    const on = i < shown, cur = i === shown - 1;
    const m = sign(g, cur ? now : on ? lit : dark);
    const bump = on ? 1 + 0.18 * (1 - k01(f, at(i), at(i) + 14)) : 1;
    m.scale.setScalar(1.05 * bump);
    m.position.set((c - 1.5) * CW, TOP - r * RH, 20);
    scene.add(m);
  });

  // The cartouche ring around Menkheperre, lit with its first sign.
  const ring = capsule(250, 3 * RH + 30, 125);
  ring.holes.push(capsule(214, 3 * RH - 6, 107));
  const cart = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: 20, bevelEnabled: false }), shown > k0 ? lit : dark);
  cart.position.set(0.5 * CW, TOP - RH, 6);
  cart.castShadow = true;
  scene.add(cart);

  // The torch in its wall bracket, flame flickering.
  part(scene, bx(26, 260, 26), stone("#555555", "wood"), 820, 620, 70, -0.25);
  part(scene, new THREE.CylinderGeometry(40, 24, 60, 16), stone("#555555", "metal"), 852, 760, 70);
  const flame = part(scene, new THREE.ConeGeometry(40, 150, 16), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 852, 860, 70, Math.sin(f / 5) * 0.12);
  flame.castShadow = false;
  flame.scale.set(1 + 0.08 * Math.sin(f / 2.3), 1 + 0.15 * Math.sin(f / 3), 1);

  // The reader walks along the wall toward the torch, looking up at the signs as they light.
  const sc = 1.4;
  const prog = k01(f, 0, dur * 0.9);
  const dist = prog * 1100;
  const ph = dist / (walkRate() * sc);
  const guy = hooded({ pose: prog < 1 ? walk(ph, 0.8) : STAND, headDown: -25 });
  guy.scale.setScalar(sc);
  guy.position.set(-650 + dist, 0, 380);
  scene.add(guy);

  // A slow glide across the wall; the tall canvas stands further back so the whole wall and the reader fit.
  const tl = tall(t);
  const camera = tl
    ? dolly(f, dur, [-450, 950, 4300], [250, 880, 3800], [0, 860, 0], 45)
    : dolly(f, dur, [-550, 850, 2800], [300, 800, 2400], [0, 820, 0], 45);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

