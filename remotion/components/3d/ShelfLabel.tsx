// @ts-nocheck: written by scripts/convert-3d.ts from the flat ShelfLabel.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, store, label3d, stone, toon, dolly, k01, cyc, tall, STAND } from "./kit.ts";

// An electronic shelf label: the price on its screen flickers and changes again and again,
// while the shopper stands in the aisle watching it; the camera drifts in toward the label.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The store sits behind our own shelf unit, so its shelves and till fill the depth.
  const shop = store();
  const aisle = shop.userData.at.aisle;
  shop.position.set(-aisle.x, 0, -aisle.z - 1500);
  scene.add(shop);

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Floor patch under the shot so the shelf stands on something even if the store floor ends.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5000, 4000), stone("#262626", "concrete", 8));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 1, 600);
  floor.receiveShadow = true;
  scene.add(floor);

  // The shelf unit: two uprights, a back panel, three boards with front rails, packs on each board.
  const metal = stone("#3a3a3a", "metal");
  const W = 1700, D = 500, front = D / 2;
  box(40, 1000, D, metal, -W / 2, 500, 0);
  box(40, 1000, D, metal, W / 2, 500, 0);
  box(W, 1000, 20, stone("#1a1a1a", "metal"), 0, 500, -D / 2);
  const boards = [60, 440, 780];
  boards.forEach((by, i) => {
    box(W, 20, D, metal, 0, by, 0);
    box(W, 50, 16, stone("#262626", "metal"), 0, by - 15, front + 8);
    [-600, -200, 200, 600].forEach((dx, j) => {
      const h = i === 2 ? 170 : 250 - ((i * 3 + j) * 37) % 60;
      box(260, h, 300, stone(j % 2 ? "#555555" : "#3a3a3a", "fabric"), dx, by + 10 + h / 2, -40);
      box(262, h * 0.3, 302, stone("#777777", "fabric"), dx, by + 10 + h * 0.6, -40);
    });
  });
  // Two plain unlit labels on the rails, for context.
  box(200, 90, 20, stone("#555555", "metal"), -560, boards[1] - 60, front + 22);
  box(200, 90, 20, stone("#555555", "metal"), 560, boards[2] - 60, front + 22);

  // The price sequence, timed like the original.
  const prices = ["$3.49", "$3.79", "$4.29", "$3.99", "$4.59"];
  const n = prices.length;
  const k = Math.min(n - 1, Math.floor(k01(f, dur * 0.05, dur * 0.85) * n));
  const since = f - (dur * 0.05 + (k / n) * dur * 0.8);
  const flick = k > 0 && since >= 0 && since < 6 && Math.floor(since) % 2 === 0;

  // The electronic label hangs from the middle board's rail: a casing, then the glowing screen.
  const ly = boards[1] - 170;
  box(500, 270, 36, stone("#bbbbbb", "metal"), 0, ly, front + 30);
  const screen = box(440, 210, 10, flick ? stone("#777777", "metal") : toon("#ffffff"), 0, ly, front + 52);
  screen.castShadow = false;
  if (!flick) {
    const price = label3d(prices[k], 130, "#000000");
    price.position.set(0, ly - 5, front + 62);
    scene.add(price);
  }
  // The little status dot blinking in the corner.
  const dot = new THREE.Mesh(new THREE.SphereGeometry(11, 16, 12), stone("#000000", "metal"));
  dot.position.set(185, ly + 80, front + 60);
  dot.scale.setScalar(cyc(f, 20) > 0.5 ? 1 : 0.35);
  scene.add(dot);

  // The shopper stands in the aisle, turned toward the label, head following the flicker a touch.
  const guy = hooded({ pose: { ...STAND, t: 6, rs: 8, ls: -4 }, headDown: 12 + Math.sin(f * 0.05) * 4 });
  guy.position.set(-780, 0, front + 330);
  guy.rotation.y = 0.55;
  scene.add(guy);

  // A slow drift in toward the label; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(
    f,
    dur,
    [-1000, 650 * back, 2400 * back],
    [-450, 520 * back, 1850 * back],
    [-300, 330, front],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

