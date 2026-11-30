// @ts-nocheck: written by scripts/convert-3d.ts from the flat Tablet.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// A scribe's workshop: the hooded scribe leans over a wet clay tablet on a low table and presses real cuneiform
// signs into it one by one with a reed stylus: "Ur-Namma, king of Ur, king of Sumer and Akkad", the royal title on
// Ur III building inscriptions. Each sign sinks into the clay while the stylus taps. The tablet is the one bright
// thing. The camera glides slowly in from the front right.
const TABLET = ["𒌨𒀭𒇉", "𒈗", "𒋀𒀊𒆠𒈠", "𒈗", "𒆠𒂗𒄀", "𒆠𒌵𒆤"];
const TOP = 200; // the tablet's top surface

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The workshop: a dark packed-earth floor, a low wooden table, mud bricks and a water jar behind.
  add(new THREE.BoxGeometry(7000, 10, 7000), stone("#3a3a3a", "concrete", 12), 0, -5, 0);
  add(new THREE.BoxGeometry(520, 150, 560), stone("#555555", "wood", 2), 0, 75, 0);
  add(new THREE.BoxGeometry(1600, 600, 120), stone("#262626", "concrete", 4), 200, 300, -900);
  for (let i = 0; i < 6; i++) {
    add(new THREE.BoxGeometry(240, 110, 160), stone("#555555"), 700 + (i % 3) * 250 - (i > 2 ? 125 : 0), 55 + (i > 2 ? 110 : 0), -500);
  }
  add(new THREE.CylinderGeometry(90, 70, 260, 20), stone("#777777"), -700, 130, -420);
  add(new THREE.CylinderGeometry(55, 90, 60, 20), stone("#777777"), -700, 290, -420);

  // The clay tablet, lying on the table: the bright subject.
  add(new THREE.BoxGeometry(320, 50, 440), toon("#dddddd"), 0, TOP - 25, 0);

  // Signs on a grid: rows run away from the camera (row 0 furthest), columns left to right.
  const signs = TABLET.flatMap((line, r) => Array.from(line).map((g, c) => ({ g, r, c })));
  const n = signs.length;
  const pos = (i) => [-112 + signs[i].c * 75, -178 + signs[i].r * 71];
  const kk = k01(f, 0, dur * 0.9);
  const fp = kk * n;
  const cur = Math.min(n - 1, Math.floor(fp));
  const frac = kk >= 1 ? 1 : fp - Math.floor(fp);

  // Each sign is three wedge strokes, patterned from its real code point; it sinks in while the stylus presses.
  const wedge = stone("#1a1a1a");
  signs.forEach(({ g }, i) => {
    const u = Math.max(0, Math.min(1, (fp - i - 0.3) / 0.6));
    if (u <= 0) return;
    const code = g.codePointAt(0) || 0;
    const [x, z] = pos(i);
    for (let j = 0; j < 3; j++) {
      const a = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4][(code >> (j * 2)) & 3];
      const ox = ((code * (j + 3) * 97) % 30) - 15;
      const oz = ((code * (j + 5) * 53) % 30) - 15;
      const m = add(new THREE.ConeGeometry(11, 52, 3), wedge, x + ox, TOP + 1, z + oz);
      m.rotation.set(0, a, Math.PI / 2);
      m.scale.set(u, u, u);
    }
  });

  // The stylus glides to the next sign (lifting over the clay), then taps it in.
  const mv = Math.min(1, frac / 0.3);
  const a0 = pos(Math.max(0, cur - 1));
  const a1 = pos(cur);
  const e = mv * mv * (3 - 2 * mv);
  const sx = a0[0] + (a1[0] - a0[0]) * e;
  const sz = a0[1] + (a1[1] - a0[1]) * e;
  const press = kk < 1 && mv >= 1 ? Math.abs(Math.sin(f / 3)) * 26 : 0;
  const lift = Math.sin(mv * Math.PI) * 60 + press + (kk >= 1 ? 50 : 0);
  const stylus = new THREE.Group();
  const reed = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 230, 10), stone("#bbbbbb", "wood"));
  reed.position.y = 125;
  reed.castShadow = true;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(9, 20, 3), stone("#999999", "wood"));
  tip.rotation.x = Math.PI;
  tip.position.y = 0;
  stylus.add(reed, tip);
  stylus.position.set(sx, TOP + 10 + lift, sz);
  stylus.rotation.z = 0.6;
  scene.add(stylus);

  // The scribe stands at the left of the table, facing it, arm reaching to the stylus; leans with the work.
  const guy = hooded({ pose: { ...STAND, t: 18, rs: 78, re: 108, ls: 25, le: 45 }, headDown: 25 });
  guy.position.set(-400 + (sx + 112) * 0.35, 0, sz * 0.6);
  scene.add(guy);

  // One slow glide in from the front right; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [950 * back, 1150 * back, 1650 * back], [650 * back, 950 * back, 1250 * back], [-120, 220, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

