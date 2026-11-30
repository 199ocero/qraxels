// @ts-nocheck: written by scripts/convert-3d.ts from the flat Timeline.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, walk, walkRate, STAND, k01, tickAt, pop, tall } from "./kit.ts";

// A timeline: a long stone track runs across a grey plaza with a post for each date. The hooded figure walks along it
// and a bright line grows behind them. As each date is reached its post rises and its year stands up above it.
// The camera slides along the track with them.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const ev = p.events;
  const n = ev.length;
  const SP = 700;
  const X = (k) => (k - (n - 1) / 2) * SP;
  const at = (k) => tickAt(k, n, dur);
  const reached = ev.filter((_, k) => f >= at(k) - 6).length;
  const start = X(0) - 600;
  const end = X(n - 1) + 400;

  // The marker (and the walker) reaches post k exactly on its beat.
  const ins = [0];
  const outs = [start];
  for (let k = 0; k < n; k++) {
    ins.push(Math.max(ins[ins.length - 1] + 1, at(k)));
    outs.push(X(k));
  }
  const mx = interpolate(f, ins, outs, { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const moving = f < ins[n];

  const scene = new THREE.Scene();

  // The plaza floor and far monoliths in the haze, for depth.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  for (let i = 0; i < 9; i++) {
    const h = 600 + ((i * 97) % 500);
    const m = new THREE.Mesh(new THREE.BoxGeometry(320, h, 320), stone("#3a3a3a"));
    m.position.set(-3600 + i * 900, h / 2, -1700 - ((i * 53) % 700));
    scene.add(m);
  }

  // The track: a dark stone rail, and the bright line that has travelled along it so far.
  const L = end - start;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 24, 90), stone("#3a3a3a", "metal"));
  rail.position.set(start + L / 2, 12, 0);
  scene.add(rail);
  const lit = Math.max(1, mx - start);
  const line = new THREE.Mesh(new THREE.BoxGeometry(lit, 30, 60), toon("#ffffff"));
  line.position.set(start + lit / 2, 20, 0);
  scene.add(line);

  // A post for each date; it rises with a springy pop when it is reached.
  const postH = (k) => 140 + 200 * k01(f, at(k) - 6, at(k) + 4, pop);
  for (let k = 0; k < n; k++) {
    const on = k < reached;
    const h = postH(k);
    const post = new THREE.Mesh(new THREE.BoxGeometry(170, h, 170), stone(on ? "#bbbbbb" : "#3a3a3a", "concrete"));
    post.position.set(X(k), h / 2, 0);
    scene.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(150, 170, 30, 24), stone("#555555"));
    base.position.set(X(k), 15, 0);
    scene.add(base);
  }

  // The year (and what happened) of the date just reached stands above its post.
  const cur = reached - 1;
  if (cur >= 0) {
    const u = Math.max(0.01, k01(f, at(cur) - 6, at(cur) + 4, pop));
    const top = postH(cur);
    const yr = label3d(ev[cur].year.toUpperCase(), 210, "#ffffff");
    yr.position.set(X(cur), top + 290, 0);
    yr.scale.setScalar(u);
    scene.add(yr);
    const lb = label3d(ev[cur].label.toUpperCase(), 72, "#bbbbbb");
    lb.position.set(X(cur), top + 110, 0);
    lb.scale.setScalar(u);
    scene.add(lb);
  }

  // The walker keeps pace with the marker, just in front of the track; the walk phase comes from distance, so no sliding.
  const ph = (mx - start) / walkRate();
  const guy = hooded({ pose: moving ? walk(ph) : STAND });
  guy.position.set(mx - 200, 0, 230);
  scene.add(guy);

  // One slow slide along the track; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.7 : 1;
  const e = k01(f, 0, dur * 0.92);
  const camX = X(0) - 100 + (X(n - 1) - X(0)) * e;
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 10, 30000);
  camera.position.set(camX - 350, 650 * back, 2700 * back);
  camera.lookAt(camX, 300, 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

