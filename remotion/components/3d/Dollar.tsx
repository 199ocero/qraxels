// @ts-nocheck: written by scripts/convert-3d.ts from the flat Dollar.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, dolly, STAND, mix, k01, tall } from "./kit.ts";

// A dollar bill shrinks inside the outline of what it used to be. In a quiet gallery, the bill hangs on a dark
// display panel inside a dashed outline of its old size. Over the scene it slowly shrinks while its value under it
// counts down from 100¢ to 78¢. The hooded viewer leans in as the loss sinks in, and the camera glides past.
const W = 820;
const H = 380;

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

// Dashes along a rectangle's edges, centred on (cx, cy) at depth z.
const dashedRect = (cx, cy, z, w, h, mat) => {
  const g = new THREE.Group();
  const edge = (len, horiz, ox, oy) => {
    const n = Math.floor(len / 76);
    const start = -((n - 1) * 76) / 2;
    for (let i = 0; i < n; i++) {
      const u = start + i * 76;
      g.add(horiz ? box(44, 9, 8, mat, ox + u, oy, z) : box(9, 44, 8, mat, ox, oy + u, z));
    }
  };
  edge(w, true, cx, cy + h / 2);
  edge(w, true, cx, cy - h / 2);
  edge(h - 40, false, cx - w / 2, cy);
  edge(h - 40, false, cx + w / 2, cy);
  return g;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const k = k01(f, dur * 0.15, dur * 0.85);
  const sc = 1 - k * 0.45;
  const big = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  // The gallery: a concrete floor, a far wall, a plinth and a dark display panel.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), stoneOf("#3a3a3a", "concrete", 8));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(box(7000, 2400, 60, stoneOf("#262626", "concrete", 6), 0, 1200, -1400));
  scene.add(box(1250, 180, 320, stoneOf("#555555"), 0, 90, 0));
  scene.add(box(1100, 640, 40, stoneOf("#1a1a1a", "wood"), 0, 500, -60));

  // The outline of what the bill used to be.
  scene.add(dashedRect(0, 500, -34, W, H, stoneOf("#999999", "metal")));

  // The bill: the one bright thing, shrinking and wobbling gently.
  const bill = new THREE.Group();
  bill.add(box(W, H, 10, toonOf("#bbbbbb"), 0, 0, 0));
  const edge = stoneOf("#dddddd");
  bill.add(box(W - 60, 8, 4, edge, 0, H / 2 - 30, 7));
  bill.add(box(W - 60, 8, 4, edge, 0, -H / 2 + 30, 7));
  bill.add(box(8, H - 60, 4, edge, -W / 2 + 30, 0, 7));
  bill.add(box(8, H - 60, 4, edge, W / 2 - 30, 0, 7));
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 6, 48), stoneOf("#dddddd"));
  seal.rotation.x = Math.PI / 2;
  seal.position.z = 8;
  bill.add(seal);
  [-1, 1].forEach((d) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 6, 32), stoneOf("#999999"));
    c.rotation.x = Math.PI / 2;
    c.position.set(d * (W / 2 - 85), H / 2 - 80, 8);
    bill.add(c);
  });
  const one = label3d("$1", 110, "#1a1a1a");
  one.position.set(0, 0, 14);
  bill.add(one);
  bill.position.set(0, 500, 0);
  bill.scale.set(sc, sc, 1);
  bill.rotation.z = (Math.sin(f / 20) * 2 * Math.PI) / 180;
  scene.add(bill);

  // What the dollar is worth now, on the plinth.
  const worth = label3d(`${Math.round(100 - k * 22)}¢`, 130, "#dddddd");
  worth.position.set(0, 90, 165);
  scene.add(worth);

  // The viewer: stands looking at the bill, then leans in, head down, from the big moment.
  const lean = k01(f, big, big + 40);
  const guy = hooded({
    pose: mix(STAND, { ...STAND, t: 14, ls: 20, le: 40, rs: 20, re: 40 }, lean),
    headDown: -8 + lean * 22,
  });
  guy.position.set(-880 + lean * 60, 0, 320);
  guy.rotation.y = -0.25;
  guy.scale.setScalar(1.1);
  scene.add(guy);

  // One slow glide across; the vertical canvas stands further back so the bill and the viewer both fit.
  const back = tall(t) ? 1.8 : 1;
  const camera = dolly(
    f,
    dur,
    [-500, 650 + 150 * (back - 1), 2500 * back],
    [250, 560 + 150 * (back - 1), 2150 * back],
    [-300, 380, 0],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

// Kit materials, imported lazily so helpers above stay plain.
import { stone, toon } from "./kit.ts";
function stoneOf(grey, kind = "concrete", repeat) {
  return stone(grey, kind, repeat);
}
function toonOf(grey) {
  return toon(grey);
}

