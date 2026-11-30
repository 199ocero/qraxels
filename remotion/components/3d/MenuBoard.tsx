// @ts-nocheck: written by scripts/convert-3d.ts from the flat MenuBoard.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, store, label3d, dolly, walk, walkRate, mix, STAND, VICTORY, k01, pop, tall, toon, stone } from "./kit.ts";

// A menu board over the shop counter: the sandwich in its slot sinks away (GONE), the slot sits empty with a dashed
// outline while the shopper shrugs, then on the hit it springs back in under a turning starburst (BACK).
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const shop = store();
  scene.add(shop);
  const { counter } = shop.userData.at;

  // Timing: gone at 20-30% like the original, back lands on the hit.
  const h = hit ?? dur * 0.5;
  const g0 = Math.min(dur * 0.2, h * 0.4);
  const g1 = Math.min(dur * 0.3, h * 0.7);
  const gone = k01(f, g0, g1);
  const back = k01(f, h, h + dur * 0.1, pop);
  const show = gone < 1 ? 1 - gone : back;

  // The board, mounted high behind the counter.
  const B = new THREE.Vector3(counter.x, 1050, counter.z - 350);
  const board = new THREE.Group();
  board.position.copy(B);
  scene.add(board);
  const bar = (x, y, w, hh, m, d = 16, z = 40) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    b.receiveShadow = true;
    board.add(b);
  };
  bar(0, 0, 1560, 1160, stone("#999999", "metal"), 50, -10);
  bar(0, 0, 1500, 1100, stone("#262626", "wood"), 60, 0);
  [-500, 500].forEach((x) => bar(x, 900, 20, 800, stone("#555555", "metal"), 20, -20));
  // Price rows under the slot.
  [0, 1, 2].forEach((i) => {
    const y = -200 - i * 120;
    bar(-250, y, 760, 50, stone("#555555"));
    bar(470, y, 280, 50, stone("#777777"));
  });
  // The slot: solid outline when full, dashed while empty.
  const sy = 190;
  const SW = 1300, SH = 600;
  bar(0, sy, SW, SH, stone("#1a1a1a"), 10, 32);
  const edge = stone("#777777", "metal");
  if (show < 0.05) {
    for (let i = 0; i < 11; i++) {
      const x = -SW / 2 + 60 + i * ((SW - 120) / 10);
      bar(x, sy + SH / 2, 70, 22, edge);
      bar(x, sy - SH / 2, 70, 22, edge);
    }
    for (let i = 0; i < 5; i++) {
      const y = sy - SH / 2 + 60 + i * ((SH - 120) / 4);
      bar(-SW / 2, y, 22, 70, edge);
      bar(SW / 2, y, 22, 70, edge);
    }
  } else {
    bar(0, sy + SH / 2, SW, 22, edge);
    bar(0, sy - SH / 2, SW, 22, edge);
    bar(-SW / 2, sy, 22, SH, edge);
    bar(SW / 2, sy, 22, SH, edge);
  }

  // Starburst behind the returning sandwich.
  if (back > 0) {
    const star = new THREE.Shape();
    for (let i = 0; i < 24; i++) {
      const r = i % 2 ? 190 : 300;
      const a = (i / 24) * Math.PI * 2;
      i ? star.lineTo(Math.cos(a) * r * 1.4, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r * 1.4, Math.sin(a) * r);
    }
    const burst = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.2 }));
    burst.position.set(0, sy, 45);
    burst.rotation.z = f * 0.01;
    burst.scale.setScalar(Math.max(0.001, back));
    board.add(burst);
  }

  // The sandwich: the one bright toon thing. Sinks and shrinks away, springs back.
  if (show > 0.01) {
    const sw = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), toon("#dddddd"));
    top.scale.set(1, 0.55, 0.8);
    top.position.y = 40;
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(265, 265, 50, 32), toon("#777777"));
    fill.scale.z = 0.8;
    fill.position.y = 15;
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(250, 235, 70, 32), toon("#bbbbbb"));
    bot.scale.z = 0.8;
    bot.position.y = -45;
    [top, fill, bot].forEach((m) => { m.castShadow = true; sw.add(m); });
    sw.position.set(0, sy - 10 - (1 - show) * 160, 220);
    sw.rotation.set(0.3, Math.sin(f * 0.03) * 0.35, 0);
    sw.scale.setScalar(Math.max(0.001, show));
    board.add(sw);
  }

  // Labels: GONE while empty, BACK once it returns.
  if (gone >= 1 && back === 0) {
    const g = label3d("GONE", 220, "#777777");
    g.position.set(B.x, B.y + sy - 100, B.z + 120);
    scene.add(g);
  }
  if (back > 0.5) {
    const b = label3d("BACK", 150);
    b.position.set(B.x, B.y - 170 + 150, B.z + 300);
    scene.add(b);
  }

  // The shopper steps up, looks up at the board, shrugs at the empty slot, cheers when it returns.
  const yaw = 1.95;
  const go = k01(f, 0, dur * 0.2);
  const ph = go * 12;
  const step = walkRate() * (ph - 12);
  const end = new THREE.Vector3(counter.x + 450, 0, counter.z + 500);
  const empty = k01(f, g1, g1 + 15) * (1 - back);
  const shrug = { ...STAND, ls: 35, le: 110, rs: 35, re: 110 };
  const pose = go < 1 ? walk(ph) : back > 0.5 ? VICTORY : mix(STAND, shrug, empty);
  const guy = hooded({ pose, headDown: -20 });
  guy.position.set(end.x + Math.cos(yaw) * step, 0, end.z - Math.sin(yaw) * step);
  guy.rotation.y = yaw;
  scene.add(guy);

  // One slow glide in; the tall canvas stands further back so board and shopper both fit.
  const k = tall(t) ? 1.35 : 1;
  const camera = dolly(
    f, dur,
    [counter.x + 1000, 900, counter.z + 3200 * k],
    [counter.x + 550, 820, counter.z + 2600 * k],
    [counter.x, 750, counter.z],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

