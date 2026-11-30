// @ts-nocheck: written by scripts/convert-3d.ts from the flat Hourglass.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, STAND, k01, tall } from "./kit.ts";

// Sand runs out: a big hourglass on a plinth drains from the top bulb into a growing pile below,
// while the hooded figure walks up beside it and, on the hit, lifts its head to watch the last of it fall.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The place: a dark floor, a plinth, a few far pillars in the haze.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(760, 100, 760), stone("#3a3a3a"));
  plinth.position.set(0, 50, 0);
  scene.add(plinth);
  [-2200, -900, 900, 2200].forEach((x, i) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(260, 2400, 260), stone("#3a3a3a"));
    col.position.set(x, 1200, -2600 - (i % 2) * 500);
    scene.add(col);
  });

  // The hourglass: centre (the neck) at y = c, bulbs hh tall, hw wide.
  const hh = 380, hw = 260, c = 140 + hh;
  const wood = stone("#555555", "wood");
  [-1, 1].forEach((d) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(310, 310, 40, 48), wood);
    cap.position.set(0, c + d * (hh + 20), 0);
    scene.add(cap);
  });
  [0, 1, 2].forEach((i) => {
    const a = (i * 2 * Math.PI) / 3 + 0.5;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 2 * hh, 12), wood);
    post.position.set(Math.cos(a) * (hw + 30), c, Math.sin(a) * (hw + 30));
    scene.add(post);
  });
  const glass = new THREE.MeshStandardMaterial({
    color: "#ffffff", transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.1,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const topBulb = new THREE.Mesh(new THREE.CylinderGeometry(hw, 18, hh, 48, 1, true), glass);
  topBulb.position.set(0, c + hh / 2, 0);
  const botBulb = new THREE.Mesh(new THREE.CylinderGeometry(18, hw, hh, 48, 1, true), glass);
  botBulb.position.set(0, c - hh / 2, 0);
  scene.add(topBulb, botBulb);

  // The sand (the one bright thing): same curve as the flat original, done by 90% of dur.
  const k = interpolate(f, [0, dur * 0.9], [0.15, 0.95], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const top = Math.max(2, (hh - 20) * Math.sqrt(1 - k));
  const pile = Math.max(2, 280 * Math.sqrt(k));
  const sand = toon("#dddddd");
  const upper = new THREE.Mesh(new THREE.CylinderGeometry((hw * top) / hh, 2, top, 40), sand);
  upper.position.set(0, c + top / 2, 0);
  const lower = new THREE.Mesh(new THREE.ConeGeometry(hw - 20, pile, 40), sand);
  lower.position.set(0, c - hh + pile / 2, 0);
  scene.add(upper, lower);
  const fall = hh - pile;
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, fall, 8), sand);
  stream.position.set(0, c - fall / 2, 0);
  scene.add(stream);
  for (let i = 0; i < 6; i++) {
    const u = ((f * 1.5 + i * 9) % 40) / 40;
    const g = new THREE.Mesh(new THREE.SphereGeometry(8, 10, 8), sand);
    g.position.set(Math.sin(i * 3 + u * 9) * 14 * u, c - fall * u, Math.cos(i * 5 + u * 7) * 10 * u);
    scene.add(g);
  }

  // The figure walks up beside the plinth, then stands and looks up; on the hit it lifts its head higher.
  const steps = 10;
  const go = k01(f, 0, dur * 0.4);
  const ph = go * steps;
  const big = hit ?? dur * 0.5;
  const look = k01(f, big - 8, big + 18);
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: -8 - 22 * look });
  guy.position.set(-640 - walkRate() * (steps - ph), 0, 260);
  scene.add(guy);

  // One slow glide in; the narrow Short stands further back so both fit across.
  const back = tall(t) ? 1.4 : 1;
  const camera = dolly(
    f, dur,
    [-1000 * back, 760, 2700 * back],
    [-350 * back, 640, 2100 * back],
    [-220, 560, 0],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

