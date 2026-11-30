// @ts-nocheck: written by scripts/convert-3d.ts from the flat Race.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, walk, walkRate, k01, tall, STAND } from "./kit.ts";

// Two bars race upward on a plinth in a grey hall, pay and prices; the hooded figure walks up and looks up at them.
// Prices pull ahead, and on the hit a dashed gap marker opens between the top of pay and the top of prices.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const tl = tall(t);
  const scene = new THREE.Scene();

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The hall: a dark concrete floor, a back wall, a few pillars fading into the haze.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#262626", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  box(14000, 4000, 100, stone("#1a1a1a", "concrete", 10), 0, 2000, -2600);
  for (let i = 0; i < 6; i++) box(260, 3600, 260, stone("#3a3a3a"), -3500 + i * 1400, 1800, -2200);

  // The plinth the bars stand on (the original's ground line).
  box(2400, 80, 1100, stone("#3a3a3a", "concrete", 3), 0, 40, 0);
  const base = 80;

  // The race: same curves as the flat picture, scaled into the world.
  const k = k01(f, dur * 0.1, dur * 0.85);
  const payH = (120 + k * 330) * 3;
  const priceH = (120 + k * k * 560 + k * 100) * 3;
  const bw = 620;
  const xs = [-480, 480];
  box(bw, payH, bw, stone("#555555", "metal", 2), xs[0], base + payH / 2, 0);
  box(bw, priceH, bw, toon("#dddddd"), xs[1], base + priceH / 2, 0);

  // The gap: a dashed line across from pay's top, then dashes down prices' left side, opening on the hit.
  const hf = hit ?? dur * 0.5;
  const open = k01(f, hf, hf + 20);
  if (open > 0) {
    const dash = stone("#bbbbbb", "metal");
    const zf = bw / 2 + 40;
    const y0 = base + payH;
    for (let i = 0; i < 4; i++) {
      const x = xs[0] + bw / 2 + 50 + i * 80;
      if (i / 4 < open) box(50, 20, 20, dash, x, y0, zf);
    }
    const xv = xs[1] - bw / 2 - 40;
    const gap = priceH - payH;
    const n = Math.max(0, Math.floor((gap * open) / 90));
    for (let i = 0; i < n; i++) box(20, 55, 20, dash, xv, y0 + 45 + i * 90, zf);
  }

  // Names on the plinth's front.
  const payL = label3d("PAY", 170, "#bbbbbb");
  payL.position.set(xs[0], 190, 700);
  scene.add(payL);
  const priceL = label3d("PRICES", 170, "#ffffff");
  priceL.position.set(xs[1], 190, 700);
  scene.add(priceL);

  // The figure walks up beside the bars, then stands looking up as prices climb away.
  const sc = tl ? 1.6 : 1.35;
  const go = k01(f, 0, dur * 0.3);
  const ph = go * 10;
  const look = k01(f, dur * 0.25, dur * 0.8);
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: -10 - look * 30 });
  guy.scale.setScalar(sc);
  guy.position.set(-1900 + walkRate() * ph * sc, 0, 650);
  guy.rotation.y = 0.35;
  scene.add(guy);

  // One slow glide in and across; the tall canvas stands further back so both bars and the figure fit.
  const b = tl ? 1.3 : 1;
  const camera = dolly(
    f,
    dur,
    [-2000 * b, 1100 * b, 4700 * b],
    [-700 * b, 1400 * b, 4000 * b],
    [-250, tl ? 1250 : 1050, 0]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

