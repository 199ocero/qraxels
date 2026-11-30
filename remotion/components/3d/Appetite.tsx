// @ts-nocheck: written by scripts/convert-3d.ts from the flat Appetite.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, room, stone, toon, dolly, k01, pop, tall, STAND, mix } from "./kit.ts";

// An injection pen clicks once; the heaped plate beside it shrinks to a small portion.
// In the living room: the hooded guy presses the big pen on the coffee table, a ring pulses off its button,
// and the heaped plate beside it sinks to a small portion while the camera glides round the table.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = Math.min(hit ?? dur * 0.24, dur * 0.4);
  const reach = k01(f, h - dur * 0.14, h - dur * 0.02);
  const click = k01(f, h - dur * 0.04, h + dur * 0.04, pop);
  const ring = k01(f, h + dur * 0.01, h + dur * 0.2);
  const shrink = k01(f, h + dur * 0.1, Math.min(h + dur * 0.6, dur * 0.88));
  const food = 1 - shrink * 0.65;

  const scene = new THREE.Scene();
  const set = room();
  scene.add(set);
  const tb = set.userData.at.table;
  const top = tb.y;

  // The plate: a wide light dish with a rim, heaped with round helpings.
  const plate = new THREE.Group();
  plate.position.set(tb.x + 170, top, tb.z);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(290, 250, 22, 48), stone("#999999", "metal"));
  dish.position.y = 11;
  dish.castShadow = dish.receiveShadow = true;
  plate.add(dish);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(270, 14, 10, 48), stone("#bbbbbb", "metal"));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 24;
  plate.add(rim);
  const heap = new THREE.Group();
  heap.position.y = 22;
  heap.scale.setScalar(food);
  [[-120, 20, 0, 70], [0, 50, 10, 95], [120, 20, -10, 70], [-60, 110, 40, 60], [70, 120, -30, 65], [0, 180, 0, 55], [-30, 30, 120, 60], [40, 30, -120, 62]].forEach(([x, y, z, r], i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), stone(i % 2 ? "#555555" : "#777777", "fabric"));
    m.position.set(x, y * 0.8, z);
    m.castShadow = m.receiveShadow = true;
    heap.add(m);
  });
  plate.add(heap);
  scene.add(plate);

  // The pen: the one toon object, standing on the table and tilted a little, its button pressed on the hit.
  const pen = new THREE.Group();
  pen.position.set(tb.x - 260, top, tb.z + 40);
  pen.rotation.z = 12 * Math.PI / 180;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(45, 45, 380, 32), toon("#dddddd"));
  body.position.y = 210;
  pen.add(body);
  const win = new THREE.Mesh(new THREE.CylinderGeometry(47, 47, 100, 32), toon("#555555"));
  win.position.y = 170;
  pen.add(win);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 60, 32), toon("#bbbbbb"));
  btn.position.y = 430 - click * 30;
  pen.add(btn);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 30, 12), toon("#bbbbbb"));
  tip.position.y = 10;
  pen.add(tip);
  pen.traverse((m) => { m.castShadow = true; });
  scene.add(pen);

  // The click's pulse: a white ring spreading from the button and fading.
  if (ring > 0 && ring < 1) {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(40 + ring * 160, 6, 8, 48),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 1 - ring })
    );
    r.position.set(pen.position.x - 90, top + 450, pen.position.z + 20);
    scene.add(r);
  }

  // The guy stands left of the table, reaches out, presses, then draws back to watch the plate.
  const back = k01(f, h + dur * 0.12, h + dur * 0.3);
  const arm = reach * (1 - back);
  const pose = mix(STAND, { ...STAND, t: 12, rs: 125, re: 150 }, arm);
  const guy = hooded({ pose, headDown: 15 + shrink * 10 });
  guy.position.set(tb.x - 620, 0, tb.z + 40);
  scene.add(guy);

  // One slow glide round the table; the tall canvas stands further back.
  const b = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f, dur,
    [tb.x - 500, 800 * b, tb.z + 2500 * b],
    [tb.x + 300, 650 * b, tb.z + 1900 * b],
    [tb.x - 150, 220, tb.z]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

