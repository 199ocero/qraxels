// @ts-nocheck: written by scripts/convert-3d.ts from the flat Heights.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, walk, walkRate, STAND, k01, tickAt, tall } from "./kit.ts";

// Heights side by side, to scale, with a person for reference: the towers rise one by one on a plaza,
// "146 M" vs "93 M" written over the two tallest; the tallest turns bright on the hit.
// A tiny grey figure at the first tower's foot is the true 1.8 m scale; the hooded guy walks up in front and looks up.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const items = p.items;
  const n = items.length;
  const max = Math.max(...items.map((i) => i.meters), 2);
  const tl = tall(t);
  const H = 2600;
  const colW = tl ? 640 : 900;
  const tw = tl ? 400 : 520;
  const x0 = -((n - 1) * colW) / 2;
  const scene = new THREE.Scene();

  // The plaza: a big dark stone floor.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#262626", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // The two tallest get a number (two labels at most).
  const order = items.map((it, k) => k).sort((a, b) => items[b].meters - items[a].meters);
  const labelled = order.slice(0, 2);
  const kMax = items.findIndex((it) => it.meters === max);
  const lightAt = kMax >= 0 ? Math.max(hit ?? dur * 0.5, tickAt(kMax, n, dur)) : Infinity;

  items.forEach((it, k) => {
    const tick = tickAt(k, n, dur);
    const u = k01(f, tick - 18, tick, { easing: Easing.out(Easing.cubic) });
    const full = (it.meters / max) * H;
    const h = Math.max(full * u, 30);
    const x = x0 + k * colW;

    // Plinth: always there, so the place reads from the first frame.
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(tw * 1.35, 40, tw * 1.35), stone("#3a3a3a"));
    plinth.position.set(x, 20, 0);
    plinth.castShadow = plinth.receiveShadow = true;
    scene.add(plinth);

    // The tower: a tapered four-sided block, grown from its base.
    const lit = k === kMax && f >= lightAt;
    const mat = lit ? toon("#dddddd") : stone(k === kMax ? "#777777" : "#555555", "concrete", 3);
    const geo = new THREE.CylinderGeometry((tw * 0.72) / Math.SQRT2, tw / Math.SQRT2, 1, 4);
    geo.translate(0, 0.5, 0);
    const tower = new THREE.Mesh(geo, mat);
    tower.rotation.y = Math.PI / 4;
    tower.scale.y = h;
    tower.position.set(x, 40, 0);
    tower.castShadow = tower.receiveShadow = true;
    scene.add(tower);

    if (labelled.includes(k) && u > 0.05) {
      const tag = label3d(`${Math.round(it.meters * u).toLocaleString("en-US")} M`, 240, "#ffffff");
      tag.position.set(x, 40 + h + 200, 0);
      scene.add(tag);
    }
  });

  // A person to scale (1.8 m), at the first tower's foot.
  const ref = hooded({ pose: STAND, color: "#888888" });
  ref.scale.setScalar(Math.max(0.08, ((1.8 / max) * H) / 480));
  ref.rotation.y = -Math.PI / 2;
  ref.position.set(x0 - tw * 0.9, 0, tw * 0.6);
  scene.add(ref);

  // The hooded guy walks up in front, then stops and looks up at the towers.
  const sc = tl ? 1.8 : 1.6;
  const go = k01(f, 0, dur * 0.3);
  const ph = go * 14;
  const yaw = Math.PI / 4;
  const step = walkRate() * sc * ph;
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: -10 - 20 * k01(f, dur * 0.25, dur * 0.4) });
  guy.scale.setScalar(sc);
  guy.rotation.y = yaw;
  guy.position.set((tl ? -700 : -1500) + Math.cos(yaw) * step, 0, 1500 - Math.sin(yaw) * step);
  scene.add(guy);

  // One slow glide back and across, showing the depth of the row.
  const b = tl ? 1.1 : 1;
  const ty = H * (tl ? 0.42 : 0.38);
  const camera = dolly(f, dur, [-900 * b, 500 * b, 4600 * b], [700 * b, 1100 * b, 5400 * b], [0, ty, 0], tl ? 50 : 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

