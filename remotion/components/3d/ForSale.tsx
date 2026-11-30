// @ts-nocheck: written by scripts/convert-3d.ts from the flat ForSale.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, k01, tall, STAND } from "./kit.ts";

// A house with a FOR SALE sign; the asking price keeps dropping and a tumbleweed rolls past. Nobody comes.
// The seller waits by the sign, turns to watch the tumbleweed go by, and their head drops at the end.
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };

const mesh = (geo, mat, x, y, z) => {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
};

// A plain house; (x, z) is the centre of its footprint.
const house = (x, z, wd, ht, dp) => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(wd, ht, dp), stone("#555555", "concrete", 3), x, ht / 2, z));
  const tri = new THREE.Shape();
  tri.moveTo(-wd / 2 - 80, 0);
  tri.lineTo(wd / 2 + 80, 0);
  tri.lineTo(0, wd * 0.42);
  tri.closePath();
  const roof = mesh(new THREE.ExtrudeGeometry(tri, { depth: dp + 120, bevelEnabled: false }), stone("#262626", "wood", 2), x, ht, z - dp / 2 - 60);
  g.add(roof);
  const front = z + dp / 2 + 6;
  g.add(mesh(new THREE.BoxGeometry(wd * 0.22, ht * 0.32, 12), stone("#1a1a1a", "wood"), x - wd * 0.24, ht * 0.55, front));
  g.add(mesh(new THREE.BoxGeometry(wd * 0.2, ht * 0.62, 14), stone("#262626", "wood"), x + wd * 0.2, ht * 0.31, front));
  g.add(mesh(new THREE.BoxGeometry(wd * 0.36, 60, 160), stone("#3a3a3a"), x + wd * 0.2, 30, front + 80));
  return g;
};

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const b = tall(t) ? 1.8 : 1;

  // The yard and a dusty road out front.
  scene.add(mesh(new THREE.BoxGeometry(9000, 20, 9000), stone("#3a3a3a", "concrete", 12), 0, -10, 0));
  scene.add(mesh(new THREE.BoxGeometry(9000, 6, 700), stone("#262626", "asphalt", 10), 0, 3, 1000));
  scene.add(house(-550, -700, 1200, 800, 1000));
  scene.add(house(-2600, -3200, 1000, 700, 900));
  scene.add(house(2200, -3400, 1100, 650, 900));

  // The sign: a post, the FOR SALE board, and the price board hanging below it (the one bright thing).
  const sx = 600, sz = 200;
  scene.add(mesh(new THREE.CylinderGeometry(22, 26, 1000, 12), stone("#777777", "wood"), sx, 500, sz));
  scene.add(mesh(new THREE.BoxGeometry(760, 220, 40), stone("#999999", "wood"), sx, 880, sz + 40));
  const head = label3d("FOR SALE", 120, "#1a1a1a");
  head.position.set(sx, 880, sz + 66);
  scene.add(head);

  const price = Math.round(interpolate(f, [dur * 0.15, dur * 0.85], [450, 405], clamp) / 5) * 5;
  const step = Math.floor(interpolate(f, [dur * 0.15, dur * 0.85], [0, 9], clamp));
  const sinceTick = f - (dur * 0.15 + (step / 9) * dur * 0.7);
  const jolt = step > 0 && sinceTick >= 0 ? Math.exp(-sinceTick / 12) * Math.sin(sinceTick * 0.5) * 0.08 : 0;
  const swing = new THREE.Group();
  swing.position.set(sx, 770, sz + 40);
  swing.rotation.z = Math.sin(f * 0.07) * 0.025 + jolt;
  swing.add(mesh(new THREE.CylinderGeometry(5, 5, 50, 6), stone("#bbbbbb", "metal"), -240, -25, 0));
  swing.add(mesh(new THREE.CylinderGeometry(5, 5, 50, 6), stone("#bbbbbb", "metal"), 240, -25, 0));
  swing.add(mesh(new THREE.BoxGeometry(640, 220, 40), toon("#dddddd"), 0, -160, 0));
  const tag = label3d(`$${price}K`, 150, "#1a1a1a");
  tag.position.set(0, -160, 26);
  swing.add(tag);
  scene.add(swing);

  // A tumbleweed rolls along the road, hopping a little.
  const r = 110;
  const tx = -3000 + k01(f, dur * 0.3, dur * 0.95) * 6000;
  const weed = new THREE.Group();
  weed.position.set(tx, r + Math.abs(Math.sin(tx / 260)) * 60, 850);
  weed.rotation.z = -tx / r;
  const twig = stone("#999999", "wood");
  for (let i = 0; i < 4; i++) {
    const ring = mesh(new THREE.TorusGeometry(r - i * 12, 7, 6, 20), twig, 0, 0, 0);
    ring.rotation.set(i * 0.8, i * 1.3, i * 0.5);
    weed.add(ring);
  }
  scene.add(weed);

  // The seller waits beside the sign, eyes following the tumbleweed, then the head drops.
  const gx = 120, gz = 420;
  const look = Math.max(-1, Math.min(1, (tx - gx) / 1600));
  const guy = hooded({ pose: { ...STAND, t: 4 + Math.sin(f * 0.05) * 2 }, headDown: 18 * k01(f, dur * 0.8, dur * 0.9) });
  guy.scale.setScalar(1.4);
  guy.position.set(gx, 0, gz);
  guy.rotation.y = -Math.PI / 2 + look * 0.55;
  scene.add(guy);

  // One slow glide across the yard; the tall canvas stands further back.
  const camera = dolly(f, dur, [-700, 800 * b, 3300 * b], [250, 680 * b, 2700 * b], [100, 520, -100], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

