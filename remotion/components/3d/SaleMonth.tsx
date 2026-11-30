// @ts-nocheck: written by scripts/convert-3d.ts from the flat SaleMonth.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, stone, toon, dolly, walk, walkRate, mix, STAND, VICTORY, k01, tall } from "./kit.ts";

// A month on a calendar: day after day lights up as another SALE, until the whole month is one.
// A big NOVEMBER board on a shop wall between two shelves; its day tiles flip over one by one to light SALE tiles,
// the shopper walks in under it and looks up, and when the last day turns the SALE word grows over the whole month
// and the shopper throws their arms up. The camera glides slowly across the shop floor toward the board.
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
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // The shop: floor, back wall, a shelf of boxes on each side.
  const floor = box(7000, 20, 6000, stone("#3a3a3a", "concrete", 8), 0, -10, 1500);
  floor.castShadow = false;
  box(7000, 3200, 60, stone("#262626", "concrete", 8), 0, 1600, -90);
  const shelfMat = stone("#555555", "metal");
  const cardMat = stone("#777777", "wood");
  [-1500, 1500].forEach((sx, side) => {
    box(30, 1500, 320, shelfMat, sx - 150, 750, 100);
    box(30, 1500, 320, shelfMat, sx + 150, 750, 100);
    [320, 770, 1220].forEach((sy, j) => {
      box(330, 20, 320, shelfMat, sx, sy, 100);
      [-70, 70].forEach((bx, q) => {
        const h = 120 + ((side * 7 + j * 3 + q) * 97) % 90;
        box(110, h, 200, cardMat, sx + bx, sy + 10 + h / 2, 100);
      });
    });
  });

  // The calendar board, mounted on the wall above the shopper's head.
  const bottom = 650;
  const top = bottom + 1180;
  box(1560, 1180, 40, stone("#1a1a1a", "wood"), 0, bottom + 590, 0);
  box(1500, 200, 30, stone("#3a3a3a", "wood"), 0, top - 140, 30);
  const month = label3d("NOVEMBER", 120, "#ffffff");
  month.position.set(0, top - 200, 60);
  scene.add(month);

  // Day after day lights up: the same count as the flat original.
  const v = k01(f, dur * 0.05, dur * 0.85) * 30;
  const lit = Math.floor(v);
  const end = k01(f, dur * 0.85, dur * 0.93);
  const offMat = stone("#3a3a3a", "concrete");
  const onMat = stone("#dddddd", "concrete");
  const stripe = stone("#555555", "concrete");
  const gridTop = top - 260;
  const cell = (i) => [-600 + ((i + 5) % 7) * 200, gridTop - 90 - Math.floor((i + 5) / 7) * 180];
  let newestAt = cell(0);
  for (let i = 0; i < 30; i++) {
    const [x, y] = cell(i);
    const k = Math.min(1, Math.max(0, v - i));
    const on = k > 0.5;
    const newest = i === lit - 1;
    const tile = box(180, 160, 30, newest ? toon("#ffffff") : on ? onMat : offMat, x, y, 40 + (on ? 20 : 0));
    tile.rotation.y = Math.PI * k;
    if (on && !newest) box(110, 26, 6, stripe, x, y, 78);
    if (newest) newestAt = [x, y];
  }

  // The SALE word sits on the newest day, then grows over the whole month once it is all lit.
  if (lit > 0) {
    const sale = label3d("SALE", 60, "#1a1a1a");
    sale.position.set(newestAt[0] * (1 - end), newestAt[1] + (gridTop - 450 - newestAt[1]) * end, 90 + 40 * end);
    sale.scale.setScalar(1 + 2.6 * end);
    scene.add(sale);
  }

  // The shopper walks in under the board, stops, looks up, and cheers when the month is full.
  const sc = 1.3;
  const go = k01(f, 0, dur * 0.45);
  const ph = go * 24;
  const pose = go < 1 ? walk(ph) : mix(STAND, VICTORY, end);
  const guy = hooded({ pose, headDown: go < 1 ? -5 : -25 });
  guy.scale.setScalar(sc);
  guy.rotation.y = Math.PI;
  guy.position.set(620 + walkRate() * 24 * sc * (1 - go), 0, 450);
  scene.add(guy);

  // One slow glide across the shop floor; the tall canvas stands further back so board and shopper both fit.
  const b = tall(t) ? 1.55 : 1;
  const camera = dolly(f, dur, [-700, 950 * b, 3400 * b], [300, 1050 * b, 2900 * b], [150, 1050, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

