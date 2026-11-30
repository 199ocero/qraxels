// @ts-nocheck: written by scripts/convert-3d.ts from the flat Phone.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, tall } from "./kit.ts";

// A giant phone stands in a dim room. The feed on its screen keeps scrolling up, notifications drop in, hearts float off it.
// The hooded character beside it flicks the feed upward again and again. On the hit, the scrolling speeds up and more hearts rise.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const basic = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o });

  // The room: a dark floor and a back wall.
  const floor = add(new THREE.PlaneGeometry(8000, 8000), stone("#262626", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(8000, 3200, 60), stone("#1a1a1a", "concrete", 8), 0, 1600, -1000);

  // The giant phone on a low stand. Its rim is the one toon piece, so it stands out.
  const W = 540, H = 1000, cy = 580;
  add(new THREE.BoxGeometry(W * 0.7, 60, 260), stone("#3a3a3a", "metal"), 0, 30, 0);
  add(new THREE.BoxGeometry(W + 28, H + 28, 30), toon("#dddddd"), 0, cy, -14);
  add(new THREE.BoxGeometry(W, H, 50), stone("#262626", "metal"), 0, cy, 0);
  const sw = W - 50, yb = cy - 435, yt = cy + 435;
  add(new THREE.PlaneGeometry(sw, yt - yb), basic("#000000"), 0, cy, 26);
  add(new THREE.BoxGeometry(130, 26, 10), basic("#bbbbbb"), 0, cy + H / 2 - 32, 28);

  // Part of a flat rectangle on the screen, cut to the screen's edges.
  const rect = (x, y0, y1, wd, c, z = 28) => {
    const lo = Math.max(y0, yb + 6), hi = Math.min(y1, yt - 6);
    if (hi - lo > 1) add(new THREE.PlaneGeometry(wd, hi - lo), basic(c), x, (lo + hi) / 2, z);
  };

  // The feed never ends. It speeds up from the hit on, with no jump.
  const scroll = 10 * f + 14 * Math.max(0, f - h);
  for (let k = 0; k < 5; k++) {
    const top = yb - 330 + ((k * 330 + scroll) % 1650);
    const cw = sw - 40;
    rect(0, top - 300, top, cw, "#262626", 27);
    rect(0, top - 190, top - 20, cw - 40, k % 2 ? "#999999" : "#777777");
    rect(-(cw - 40) * 0.1, top - 240, top - 215, (cw - 40) * 0.8, "#bbbbbb");
    rect(-(cw - 40) * 0.25, top - 280, top - 255, (cw - 40) * 0.5, "#777777");
  }

  // Notifications drop in at the top of the screen, then slide away.
  for (let k = 0; k < 2; k++) {
    const age = ((f + k * 30) % 60) / 60;
    if (age >= 0.85) continue;
    const y = yt - 10 - Math.min(1, age * 5) * 50 + Math.max(0, age - 0.8) * 600;
    rect(0, y - 70, y, sw - 30, "#ffffff", 32);
    if (y - 35 < yt - 20) {
      add(new THREE.CircleGeometry(18, 20), basic("#555555"), -sw / 2 + 50, y - 35, 34);
      rect(-sw / 2 + 80 + (sw - 150) * 0.35, y - 30, y - 18, (sw - 150) * 0.7, "#777777", 34);
    }
  }

  // Hearts float up beside the phone. There are more of them after the hit.
  const heart = new THREE.Shape();
  heart.moveTo(0, -30);
  heart.bezierCurveTo(-60, 10, -40, 50, 0, 25);
  heart.bezierCurveTo(40, 50, 60, 10, 0, -30);
  const hg = new THREE.ExtrudeGeometry(heart, { depth: 14, bevelEnabled: false });
  const n = f > h ? 6 : 3;
  for (let k = 0; k < n; k++) {
    const age = ((f + k * 17) % 50) / 50;
    const x = -W / 2 - 140 + Math.sin(age * 6 + k) * 50 - (k % 3) * 40;
    add(hg, basic("#ffffff", 0.85 * (1 - age)), x, cy - 100 + age * 700, 60 + (k % 2) * 60);
  }

  // The character stands at the phone's right and faces it. Each flick swings the arm up across the screen.
  const u = (f % 14) / 14;
  const e = Easing.out(Easing.quad)(u);
  const guy = hooded({ pose: { ...STAND, t: 6, rs: 55 + 95 * e, re: 75 + 95 * e, ls: -10, le: 10 }, headDown: -12 });
  guy.scale.setScalar(1.25);
  guy.rotation.y = Math.PI;
  guy.position.set(W / 2 + 230, 0, 240);
  scene.add(guy);

  // The camera glides slowly across the front. On the tall canvas it stands further back.
  const b = tall(t) ? 1.35 : 1;
  const camera = dolly(f, dur, [-900 * b, 900 * b, 2700 * b], [700 * b, 1000 * b, 2500 * b], [120, 640, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

