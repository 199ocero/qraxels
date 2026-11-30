// @ts-nocheck: written by scripts/convert-3d.ts from the flat Plan.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, saidAt, k01, tall, STAND } from "./kit.ts";

// A whiteboard checklist in a quiet grey room; the hooded figure points down the list and each box is ticked
// the moment its item is spoken (saidAt), while the camera glides across the board.
export default function Scene({ p, t, dur, w = [] }) {
  const f = useCurrentFrame();
  const items = p.items;
  const n = items.length;
  const said = saidAt(items, w, 0, dur / 30).map((sec) => sec * 30);
  const done = (k) => k01(f, said[k], said[k] + 8);

  const scene = new THREE.Scene();
  const add = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // The room: a wood floor, a back wall, a desk off to the side.
  const floor = add(scene, new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "wood", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  add(scene, new THREE.BoxGeometry(9000, 3200, 40), stone("#262626", "concrete", 8), 0, 1600, -700);
  add(scene, new THREE.BoxGeometry(900, 40, 420), stone("#555555", "wood"), -1600, 190, -350);
  [-1980, -1220].forEach((x) => add(scene, new THREE.BoxGeometry(40, 170, 380), stone("#3a3a3a", "metal"), x, 85, -350));

  // The whiteboard on its stand.
  const BW = 1200, row = 180, BH = n * row + 120, by0 = 260;
  const board = new THREE.Group();
  board.position.set(-150, 0, 0);
  scene.add(board);
  const metal = stone("#bbbbbb", "metal");
  [-BW / 2 + 140, BW / 2 - 140].forEach((x) => {
    add(board, new THREE.BoxGeometry(36, by0 + BH * 0.6, 36), metal, x, (by0 + BH * 0.6) / 2, -40);
    add(board, new THREE.BoxGeometry(50, 30, 360), metal, x, 15, -40);
  });
  add(board, new THREE.BoxGeometry(BW, BH, 30), stone("#1a1a1a", "concrete", 2), 0, by0 + BH / 2, 0);
  add(board, new THREE.BoxGeometry(BW + 60, 36, 50), metal, 0, by0 + BH + 18, 0);
  add(board, new THREE.BoxGeometry(BW + 60, 36, 50), metal, 0, by0 - 18, 0);
  add(board, new THREE.BoxGeometry(36, BH, 50), metal, -BW / 2 - 12, by0 + BH / 2, 0);
  add(board, new THREE.BoxGeometry(36, BH, 50), metal, BW / 2 + 12, by0 + BH / 2, 0);
  add(board, new THREE.BoxGeometry(BW * 0.5, 24, 70), metal, 0, by0 - 30, 50);

  // The rows: an empty box, a bar standing for the words, and the tick (the one thing that pops).
  const tickMat = toon("#ffffff");
  const stroke = (ax, ay, bx, by, k) => {
    if (k <= 0) return;
    const geo = new THREE.BoxGeometry(1, 22, 16);
    geo.translate(0.5, 0, 0);
    const m = add(board, geo, tickMat, ax, ay, 40);
    m.scale.x = Math.max(0.001, Math.hypot(bx - ax, by - ay) * k);
    m.rotation.z = Math.atan2(by - ay, bx - ax);
  };
  items.forEach((label, k) => {
    const d = done(k);
    const cy = by0 + BH - 60 - row / 2 - k * row;
    const cx = -BW / 2 + 130;
    const boxMat = stone(d > 0 ? "#dddddd" : "#777777", "metal");
    add(board, new THREE.BoxGeometry(110, 14, 12), boxMat, cx, cy + 48, 22);
    add(board, new THREE.BoxGeometry(110, 14, 12), boxMat, cx, cy - 48, 22);
    add(board, new THREE.BoxGeometry(14, 110, 12), boxMat, cx - 48, cy, 22);
    add(board, new THREE.BoxGeometry(14, 110, 12), boxMat, cx + 48, cy, 22);
    const lw = Math.min(BW - 330, 280 + label.length * 45);
    add(board, new THREE.BoxGeometry(lw, 44, 10), stone(d > 0.5 ? "#bbbbbb" : "#555555"), cx + 110 + lw / 2, cy, 20);
    stroke(cx - 40, cy, cx - 12, cy - 32, Math.min(1, d * 2));
    stroke(cx - 12, cy - 32, cx + 44, cy + 42, Math.max(0, d * 2 - 1));
  });

  // The figure beside the board points at the row being ticked next, the arm always bobbing.
  let c = 0;
  for (let k = 0; k < n; k++) c += done(k);
  const rowIdx = Math.min(c, n - 1);
  const ang = 95 + ((n - 1 - rowIdx) / Math.max(1, n - 1)) * 45;
  const point = Math.sin(f / 6) * 8;
  const guy = hooded({
    pose: { ...STAND, t: 4 + Math.sin(f / 20) * 2, ls: -8, le: -4, rs: ang + point, re: ang + 15 + point },
    headDown: -10 * (1 - rowIdx / Math.max(1, n - 1)),
  });
  guy.scale.setScalar(1.5);
  guy.position.set(-150 + BW / 2 + 360, 0, 220);
  guy.rotation.y = Math.PI + 0.45;
  scene.add(guy);

  // One slow glide across the board; the tall canvas stands further back so board and figure both fit.
  const back = tall(t) ? 1.7 : 1;
  const camera = dolly(f, dur, [-1100, 1000 * back, 3200 * back], [-300, 850 * back, 2600 * back], [150, 680, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

