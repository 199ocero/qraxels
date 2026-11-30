// @ts-nocheck: written by scripts/convert-3d.ts from the flat Distribution.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, walk, walkRate, k01, tall, STAND } from "./kit.ts";

// An income histogram rises bar by bar on a plinth while the hooded figure walks along it; on the hit the far-right
// tail lights up, a dashed line rises at the cut and "TOP 10%" stands over it; the camera glides in slowly.
const settle = { easing: (x) => 1 - Math.pow(1 - x, 3) };

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const isTall = tall(t);
  const scene = new THREE.Scene();

  // The floor the exhibit stands on.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(9000, 20, 9000), stone("#3a3a3a", "concrete", 10));
  floor.position.set(0, -10, 0);
  scene.add(floor);

  // The histogram, as one group so it can shrink on the vertical canvas.
  const k = isTall ? 0.72 : 1;
  const hist = new THREE.Group();
  hist.scale.setScalar(k);
  scene.add(hist);

  const heights = [380, 560, 620, 540, 430, 330, 250, 190, 140, 100, 70, 50];
  const n = heights.length;
  const gap = 180;
  const bw = 150;
  const xs = (i) => (i - (n - 1) / 2) * gap;

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(n * gap + 160, 50, 320), stone("#262626", "concrete", 4));
  plinth.position.set(0, 25, 0);
  hist.add(plinth);

  const h0 = hit ?? dur * 0.5;
  const light = k01(f, h0, h0 + dur * 0.15);
  const lit = light > 0.5;
  const barMat = stone("#555555", "concrete", 2);
  const topMat = lit ? toon("#dddddd") : barMat;

  heights.forEach((h, i) => {
    const u = 0.12 + 0.88 * k01(f, i * 3, i * 3 + 18, settle);
    const hh = h * 1.6 * u;
    const top = i >= n - 3;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, hh, 200), top ? topMat : barMat);
    bar.position.set(xs(i), 50 + hh / 2, 0);
    hist.add(bar);
  });

  // The dashed cut line between the 9th bar and the tail, rising with the light.
  const cut = (xs(n - 4) + xs(n - 3)) / 2;
  const reach = 1150 * light;
  const dashMat = stone("#dddddd", "metal", 1);
  for (let d = 0; d * 70 < reach; d++) {
    const len = Math.min(42, reach - d * 70);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(14, len, 14), dashMat);
    dash.position.set(cut, 50 + d * 70 + len / 2, 130);
    hist.add(dash);
  }

  // "TOP 10%" over the tail, growing in with the light.
  if (light > 0.05) {
    const tag = label3d("TOP 10%", 130, "#ffffff");
    tag.scale.setScalar(0.4 + 0.6 * light);
    tag.position.set(xs(n - 2), 620, 60);
    hist.add(tag);
  }

  // The figure walks along the front toward the tail, stops on the hit and lifts an arm to it.
  const gs = isTall ? 1.25 : 1;
  const go = k01(f, 0, h0);
  const ph = go * 16;
  const point = k01(f, h0, h0 + dur * 0.2, settle);
  const pose = go < 1 ? walk(ph) : { ...STAND, rs: 20 + 120 * point, re: 30 + 130 * point };
  const guy = hooded({ pose, headDown: -20 * point });
  guy.scale.setScalar(gs);
  guy.position.set(-1200 * k + walkRate() * gs * ph, 0, 520);
  scene.add(guy);

  // One slow glide in from the front-left; the tall canvas stands further back.
  const back = isTall ? 1.45 : 1;
  const camera = dolly(
    f,
    dur,
    [-900, 1000 * back, 3700 * back],
    [-350, 850 * back, 3000 * back],
    [100 * k, 420 * k, 200],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

