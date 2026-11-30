// @ts-nocheck: written by scripts/convert-3d.ts from the flat Cart.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, store, hooded, dolly, k01, tickAt, stage, tall, stone, STAND, font } from "./kit.ts";

// Groceries drop one by one into a cart in the store's aisle while the total above it climbs;
// the shopper holds the cart's handle and watches, and the camera glides slowly in.
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const climb = { ...clamp, easing: Easing.in(Easing.quad) };
const usd = (n, dp = 0) => `$${n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;

const block = (g, mat, w, h, d, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
};

// A wire cart facing +x, the handle at its back (-x); the basket floor at y 190, the rim at y 420.
function cart() {
  const g = new THREE.Group();
  const wire = stone("#bbbbbb", "metal");
  const dark = stone("#262626", "metal");
  block(g, stone("#555555", "metal"), 520, 12, 340, 0, 190, 0);
  for (const z of [-170, 170]) {
    for (const y of [195, 305, 420]) block(g, wire, 540, 12, 12, 0, y, z);
    for (let i = 0; i <= 5; i++) block(g, wire, 10, 230, 10, -260 + i * 104, 305, z);
  }
  for (const x of [-265, 265]) {
    for (const y of [195, 305, 420]) block(g, wire, 12, 12, 350, x, y, 0);
    for (let i = 1; i < 4; i++) block(g, wire, 10, 230, 10, x, 305, -170 + i * 85);
  }
  for (const x of [-230, 230]) for (const z of [-150, 150]) {
    block(g, wire, 14, 150, 14, x, 115, z);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(38, 38, 26, 20), dark);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(x, 38, z);
    wh.castShadow = true;
    g.add(wh);
  }
  block(g, wire, 500, 14, 14, 0, 60, -150);
  block(g, wire, 500, 14, 14, 0, 60, 150);
  for (const z of [-150, 150]) block(g, wire, 120, 12, 12, -320, 440, z);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 360, 16), dark);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(-380, 450, 0);
  bar.castShadow = true;
  g.add(bar);
  return g;
}

// One grocery: 0 a cereal box, 1 a bottle, 2 a round cabbage; its base at y = 0.
function grocery(kind) {
  const g = new THREE.Group();
  if (kind === 0) block(g, stone("#dddddd", "fabric"), 110, 190, 70, 0, 95, 0);
  if (kind === 1) {
    const mat = stone("#999999", "metal");
    const body = new THREE.Mesh(new THREE.CylinderGeometry(42, 42, 150, 20), mat);
    body.position.y = 75;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(16, 34, 70, 16), mat);
    neck.position.y = 185;
    body.castShadow = neck.castShadow = true;
    g.add(body, neck);
  }
  if (kind === 2) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(68, 24, 18), stone("#bbbbbb", "fabric"));
    ball.position.y = 66;
    ball.castShadow = true;
    g.add(ball);
  }
  return g;
}

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const s = stage(t);
  const n = 6;
  const landed = Array.from({ length: n }, (_, i) => f >= tickAt(i, n, dur)).filter(Boolean).length;
  const total = interpolate(f, [tickAt(0, n, dur), tickAt(n - 1, n, dur)], [0, 187], clamp);

  const scene = new THREE.Scene();
  const shop = store();
  scene.add(shop);
  const { aisle } = shop.userData.at;

  // The cart stands in the aisle, ready from the first frame.
  const c = cart();
  c.position.set(aisle.x, 0, aisle.z);
  scene.add(c);

  // Groceries fall in one by one, two rows of three, each landing on its beat with a little squash.
  for (let i = 0; i < n; i++) {
    const at = tickAt(i, n, dur);
    if (f < at - 14) continue;
    const u = interpolate(f, [at - 14, at], [0, 1], climb);
    const squash = f >= at ? 0.18 * (1 - k01(f, at, at + 8)) : 0;
    const item = grocery(i % 3);
    item.position.set(aisle.x - 170 + (i % 3) * 170, 196 + (1 - u) * 900, aisle.z + (i < 3 ? -75 : 75));
    item.rotation.y = ((i * 37) % 60 - 30) * Math.PI / 180;
    item.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
    scene.add(item);
  }

  // The shopper holds the handle and follows each item down with a nod.
  const look = 18 + 10 * Math.sin(f * 0.06);
  const guy = hooded({ pose: { ...STAND, t: 12, ls: 65, le: 80, rs: 65, re: 80 }, headDown: look });
  guy.position.set(aisle.x - 560, 0, aisle.z + 40);
  scene.add(guy);

  // A slow glide in from the front; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f, dur,
    [aisle.x + 500, 900 * back, aisle.z + 2400 * back],
    [aisle.x + 150, 750 * back, aisle.z + 1900 * back],
    [aisle.x - 150, 330, aisle.z],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
      <g filter="url(#glow)">
        <text x={s.cx} y={s.top + 170} textAnchor="middle" fontSize={120} fontFamily={font.impact} fill="#fff">
          {usd(landed ? total : 0, 2)}
        </text>
      </g>
    </Frame>
  );
}

