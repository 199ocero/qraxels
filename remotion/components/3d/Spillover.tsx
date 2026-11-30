// @ts-nocheck: written by scripts/convert-3d.ts from the flat Spillover.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, stone, toon, label3d, dolly, walk, walkRate, STAND, k01, cyc, tickAt, pop, tall } from "./kit.ts";

// One price jumps, and the jump spreads: in a market square the big tag on the centre stand jumps from $4.10 to $5.30,
// rings ripple out across the paving, and one by one the six stalls around it lift their tags to a higher price.
const mk = (geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

// A price tag hanging from its string; the group's origin is the top of the string, the body hangs below, facing +z.
const hangTag = (sc, mat) => {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(90, -60); s.lineTo(90, -200); s.lineTo(-90, -200); s.lineTo(-90, -60); s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, -38, 12, 0, Math.PI * 2, false);
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 16, bevelEnabled: false });
  geo.translate(0, 0, -8);
  const g = new THREE.Group();
  g.add(mk(new THREE.CylinderGeometry(3, 3, 60 * sc, 6), stone("#bbbbbb", "metal"), 0, -30 * sc, 0));
  const body = mk(geo, mat, 0, -60 * sc, 0);
  body.scale.setScalar(sc);
  g.add(body);
  return g;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const tl = tall(t);
  const scene = new THREE.Scene();

  // The square: dark paving, with a street of shop fronts behind it in the haze.
  const floor = mk(new THREE.PlaneGeometry(9000, 4400), stone("#262626", "concrete", 14), 0, -3, 0);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const road = street(7000);
  road.position.set(0, 0, -3700);
  scene.add(road);

  // The big moment: the centre price jumps (on the hit word if there is one).
  const jump = Math.min(hit ?? dur * 0.2, dur * 0.45);
  const first = k01(f, jump - 10, jump, pop);

  // Centre stand: plinth, gallows post, and the one bright tag.
  scene.add(mk(new THREE.CylinderGeometry(240, 260, 100, 40), stone("#555555", "metal"), 0, 50, 0));
  scene.add(mk(new THREE.CylinderGeometry(16, 16, 1250, 12), stone("#777777", "metal"), -330, 625, 0));
  scene.add(mk(new THREE.BoxGeometry(350, 18, 18), stone("#777777", "metal"), -165, 1240, 0));
  const sc = 2.4;
  const big = hangTag(sc, toon("#ffffff"));
  const lift = -120 + 120 * first;
  big.position.set(0, 1240 + lift, 0);
  big.rotation.z = Math.sin(f * 0.06) * 0.03;
  scene.add(big);
  const price = label3d(f < jump ? "$4.10" : "$5.30", 120, "#1a1a1a");
  price.position.set(0, 1240 + lift - 60 * sc - 135 * sc, 8 * sc + 6);
  scene.add(price);

  // Rings ripple out over the paving once the price has jumped.
  [0, 1, 2].forEach((i) => {
    const u = cyc(f, 45, i * 15);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(260 + u * 1300, 10, 4, 96),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: (1 - u) * 0.55 * first, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 4;
    scene.add(ring);
  });

  // Six stalls in a ring; each tag ticks up in turn after the jump.
  const n = 6;
  const rx = tl ? 680 : 1150;
  const rz = tl ? 820 : 620;
  const span = Math.max(dur * 0.88 - jump - 15, n * 10);
  let latest = -1;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + Math.PI / 6;
    const x = Math.cos(a) * rx;
    const z = Math.sin(a) * rz;
    const at = jump + 15 + tickAt(i, n, span);
    const u = k01(f, at - 8, at, pop);
    if (f >= at) latest = i;
    [0.35, 0.55, 0.75].forEach((k) => {
      const d = mk(new THREE.BoxGeometry(70, 4, 16), stone("#777777"), x * k, 2, z * k);
      d.rotation.y = -Math.atan2(z, x);
      scene.add(d);
    });
    scene.add(mk(new THREE.BoxGeometry(300, 150, 180), stone("#3a3a3a", "wood"), x, 75, z));
    scene.add(mk(new THREE.CylinderGeometry(10, 10, 700, 8), stone("#777777", "metal"), x - 140, 350, z - 60));
    scene.add(mk(new THREE.BoxGeometry(200, 12, 12), stone("#777777", "metal"), x - 50, 694, z - 60));
    const tg = hangTag(1.1, stone(u > 0.5 ? "#dddddd" : "#555555"));
    tg.position.set(x, 694 + u * 60, z - 60);
    tg.scale.setScalar(1 + u * 0.12);
    tg.rotation.z = Math.sin(f * 0.08 + i * 1.7) * 0.05;
    scene.add(tg);
  }
  // The stall that just ticked shows its new price.
  if (latest >= 0) {
    const a = (latest / n) * Math.PI * 2 - Math.PI / 2 + Math.PI / 6;
    const tag = label3d(`$${5 + latest}`, 70, "#1a1a1a");
    tag.position.set(Math.cos(a) * rx, 694 + 60 - 66 * 1.12 - 140 * 1.12, Math.sin(a) * rz - 60 + 16);
    scene.add(tag);
  }

  // The shopper walks into the square, stops, and looks up as the price jumps.
  const gs = tl ? 1.25 : 1.1;
  const go = k01(f, 0, dur * 0.35);
  const dist = 500;
  const ph = (go * dist) / (walkRate() * gs);
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: -18 * k01(f, jump - 10, jump + 10) });
  guy.scale.setScalar(gs);
  guy.position.set(-700 + go * dist, 0, tl ? 1100 : 950);
  scene.add(guy);

  // One slow glide across the square; the tall canvas stands further back and higher.
  const back = tl ? 1.4 : 1;
  const camera = dolly(f, dur, [-500, 1000 * back, 3900 * back], [400, 900 * back, 3300 * back], [0, 500, 100]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

