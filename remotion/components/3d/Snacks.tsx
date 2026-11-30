// @ts-nocheck: written by scripts/convert-3d.ts from the flat Snacks.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, stone, toon, dolly, walk, walkRate, k01, tall, STAND } from "./kit.ts";

// A vending machine full of snacks empties row by row as nobody buys them: on the pavement a passer-by
// walks up, looks the machine over, buys nothing and walks off, while the snacks vanish row by row from the top.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const road = street();
  scene.add(road);
  const n = road.userData.at.near;
  const mx = n.x, my = n.y, mz = n.z - 150;

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // The machine: body, lit window, shelves, keypad, pick-up tray.
  const vm = new THREE.Group();
  vm.position.set(mx, my, mz);
  scene.add(vm);
  const metal = stone("#3a3a3a", "metal");
  vm.add(box(560, 900, 420, metal, 0, 450, 0));
  vm.add(box(400, 720, 14, new THREE.MeshBasicMaterial({ color: "#555555" }), -60, 520, 212));
  vm.add(box(420, 16, 30, stone("#999999", "metal"), -60, 888, 222));
  vm.add(box(420, 16, 30, stone("#999999", "metal"), -60, 152, 222));
  const shelfMat = stone("#777777", "metal");
  const rows = 5, cols = 4;
  for (let r = 0; r < rows; r++) vm.add(box(380, 8, 70, shelfMat, -60, 755 - r * 135, 245));
  vm.add(box(95, 240, 20, stone("#262626", "metal"), 202, 720, 215));
  const btnMat = stone("#777777", "metal");
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 10, 16), btnMat);
    b.rotation.x = Math.PI / 2;
    b.position.set(180 + (i % 2) * 45, 790 - Math.floor(i / 2) * 60, 228);
    vm.add(b);
  }
  vm.add(box(320, 80, 14, new THREE.MeshBasicMaterial({ color: "#000000" }), -60, 90, 212));

  // Snacks: the one bright thing. They go row by row from the top, 70% gone by 85% of the scene.
  const gone = k01(f, dur * 0.1, dur * 0.85) * rows * cols * 0.7;
  const snackA = toon("#dddddd");
  const snackB = toon("#bbbbbb");
  for (let i = 0; i < rows * cols; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const k = Math.min(1, Math.max(0, gone - i)); // 0 = still there, 1 = gone
    if (k >= 1) continue;
    const s = 1 - k * k;
    const sn = box(66, 90, 46, (r + c) % 2 ? snackA : snackB, -190 + c * 90, 755 - r * 135 + 49 - k * 30, 250 + k * 20);
    sn.scale.set(s, s, s);
    sn.rotation.x = k * 0.6;
    vm.add(sn);
  }

  // The passer-by: walks up, stands and looks, then turns and walks away.
  const inK = k01(f, 0, dur * 0.25);
  const outK = k01(f, dur * 0.75, dur * 0.95);
  const turn = k01(f, dur * 0.68, dur * 0.75);
  const inDist = 520 * inK, outDist = 420 * outK;
  const moving = (inK > 0 && inK < 1) || (outK > 0 && outK < 1);
  const ph = (inDist + outDist) / walkRate();
  const guy = hooded({ pose: moving ? walk(ph) : STAND, headDown: moving ? 0 : -12 });
  guy.position.set(mx - 1040 + inDist - outDist, my, mz + 470);
  guy.rotation.y = 0.3 + (Math.PI - 0.3) * turn;
  scene.add(guy);

  // One slow glide toward the machine; the tall canvas stands further back.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f, dur,
    [mx - 500, my + 650 * back, mz + 2700 * back],
    [mx + 150, my + 560 * back, mz + 2100 * back],
    [mx - 300, my + 430, mz + 200],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

