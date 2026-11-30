// @ts-nocheck: written by scripts/convert-3d.ts from the flat Suspension.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, k01, cyc, tall } from "./kit.ts";

// A suspension bridge: towers stand, the main cables are spun across, then the deck is hung from them.
// The worker on the near shore hauls while the glowing main cable creeps from tower to tower, then looks up as the
// deck grows out from mid-span on the hit; the camera glides in along the shore.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const cEnd = Math.min(dur * 0.45, h - 10);
  const cable = k01(f, Math.min(dur * 0.15, cEnd - 20), cEnd);
  const deck = k01(f, h, Math.min(dur * 0.88, h + dur * 0.35));
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  const L = 1200, top = 1550, deckY = 500, low = deckY + 70, Z = 170;
  const sag = (x) => low + (top - low) * (x / L) ** 2;

  // The sea, slow ripples on it, and a dark far shore in the haze.
  add(new THREE.PlaneGeometry(14000, 10000), stone("#262626", "metal", 12), 0, 0, 0).rotation.x = -Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    add(new THREE.BoxGeometry(2600, 6, 18), stone("#555555", "metal"), -400 + ((i * 97) % 600) + 220 * Math.sin(f * 0.02 + i), 4 + 3 * Math.sin(f * 0.06 + i * 1.7), 500 + i * 320 - 1800 * (i % 2));
  }
  for (let i = 0; i < 6; i++) {
    add(new THREE.BoxGeometry(1400, 300 + ((i * 97) % 400), 600), stone("#3a3a3a"), -4000 + i * 1600, 200, -4200);
  }

  // Shore abutments with their road sections, and the anchor blocks the backstays tie into.
  const rock = stone("#3a3a3a", "concrete", 3);
  const road = stone("#555555", "asphalt", 3);
  [-1, 1].forEach((sd) => {
    add(new THREE.BoxGeometry(1300, deckY, 900), rock, sd * 2000, deckY / 2, 0);
    add(new THREE.BoxGeometry(1300, 50, 460), road, sd * 2000, deckY + 25, 0);
    add(new THREE.BoxGeometry(260, 160, 600), stone("#262626"), sd * 2450, deckY + 80, 0);
  });

  // The two towers: twin legs on a pier, cross-beams at mid height and the top.
  const grey = stone("#999999", "concrete", 2);
  [-L, L].forEach((x) => {
    add(new THREE.BoxGeometry(260, 160, 560), rock, x, 80, 0);
    [-Z, Z].forEach((z) => add(new THREE.BoxGeometry(90, top + 80, 90), grey, x, (top + 80) / 2, z));
    [1050, top + 20].forEach((y) => add(new THREE.BoxGeometry(100, 70, Z * 2 + 90), grey, x, y, 0));
  });

  // Main cables, spun from the left tower toward the right one: the glowing subject.
  const hot = toon("#ffffff");
  const steel = stone("#bbbbbb", "metal");
  const tube = (pts, r, mat) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, r, 8), mat);
    m.castShadow = true;
    scene.add(m);
  };
  const tipX = -L + 2 * L * cable;
  [-Z, Z].forEach((z) => {
    if (cable > 0.01) {
      const n = Math.max(2, Math.ceil(40 * cable) + 1);
      tube(Array.from({ length: n }, (_, i) => { const x = -L + ((tipX + L) * i) / (n - 1); return new THREE.Vector3(x, sag(x), z); }), 16, hot);
    }
    tube([new THREE.Vector3(-L, top, z), new THREE.Vector3(-2450, deckY + 130, z)], 14, steel);
    if (cable >= 1) tube([new THREE.Vector3(L, top, z), new THREE.Vector3(2450, deckY + 130, z)], 14, steel);
  });
  // The spinning wheel running out along the cable while it is being spun.
  if (cable > 0 && cable < 1) {
    const wh = add(new THREE.TorusGeometry(45, 14, 8, 16), steel, tipX, sag(tipX) + 10, 0);
    wh.rotation.z = -f * 0.3;
    add(new THREE.BoxGeometry(14, 14, Z * 2), steel, tipX, sag(tipX) + 10, 0);
  }

  // The deck hangs from mid-span outward, hangers dropping as it reaches them.
  for (let i = 2; i < 40; i += 2) {
    if (Math.abs(i - 20) / 20 > deck) continue;
    const x = -L + (i * 2 * L) / 40;
    const len = sag(x) - deckY;
    [-Z, Z].forEach((z) => add(new THREE.CylinderGeometry(7, 7, len, 6), steel, x, deckY + len / 2, z));
  }
  if (deck > 0) {
    add(new THREE.BoxGeometry(2 * L * deck, 60, 440), stone("#777777", "concrete", 4), 0, deckY + 20, 0);
  }

  // The worker on the near shore: hauls while the cable is spun, then straightens and looks up at the span.
  const big = tall(t) ? 1.55 : 1.3;
  const pull = cable > 0 && cable < 1 ? Math.sin(cyc(f, 30, 0) * Math.PI * 2) : 0;
  const haul = { ...STAND, t: 30 + pull * 8, ls: 70 + pull * 15, le: 80, rs: 80 + pull * 15, re: 90 };
  const easeOut = k01(f, cEnd, cEnd + 25);
  const guy = hooded({ pose: mix(cable > 0 ? haul : STAND, STAND, easeOut), headDown: -15 * easeOut });
  guy.scale.setScalar(big);
  guy.position.set(-1750, deckY + 50, 130);
  guy.rotation.y = -0.35;
  scene.add(guy);

  // A slow glide in along the near shore; the tall canvas stands further back and higher.
  const b = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-2900 * b, 1250 * b, 3400 * b], [-2300 * b, 1100 * b, 2900 * b], [-300, 850, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

