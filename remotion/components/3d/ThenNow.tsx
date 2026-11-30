// @ts-nocheck: written by scripts/convert-3d.ts from the flat ThenNow.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, store, label3d, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// Then and now: the same item side by side; the old price sits still, the new one counts up.
// In the shop, two boxes stand on plinths before the counter. The shopper looks at the old one, then turns to
// the new one, whose tag climbs from $2.49 and finishes on the hit. The camera glides in slowly.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const shop = store();
  scene.add(shop);
  const { counter } = shop.userData.at;
  const cx = counter.x;
  const cz = counter.z + 520;

  // The count ends on the hit (the original's own ending point is 0.8 of the scene); it starts at a quarter, as before.
  const land = Math.min(Math.max(hit ?? dur * 0.8, dur * 0.35), dur * 0.9);
  const start = Math.min(dur * 0.25, land - 30);
  const k = k01(f, start, land, { easing: (x) => x * x });

  // A plinth with a cardboard box on it; the NOW box is the one bright, toon-lit thing.
  const plinth = (x, now) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(320, 200, 320), stone(now ? "#3a3a3a" : "#262626"));
    base.position.y = 100;
    g.add(base);
    const top = new THREE.Mesh(new THREE.BoxGeometry(360, 20, 360), stone("#555555", "metal"));
    top.position.y = 210;
    g.add(top);
    const item = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(200, 240, 180), now ? toon("#dddddd") : stone("#555555", "fabric"));
    body.position.y = 120;
    item.add(body);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(36, 6, 184), now ? toon("#777777") : stone("#3a3a3a"));
    tape.position.y = 243;
    item.add(tape);
    const flapTape = new THREE.Mesh(new THREE.BoxGeometry(36, 80, 4), now ? toon("#777777") : stone("#3a3a3a"));
    flapTape.position.set(0, 200, 92);
    item.add(flapTape);
    item.position.y = 220;
    // The old one sits still and a little askew; the new one turns slowly on its plinth.
    item.rotation.y = now ? -0.35 + Math.sin(f * 0.02) * 0.3 : 0.18;
    g.add(item);
    g.position.set(x, 0, cz);
    for (const m of [base, top, body]) { m.castShadow = true; m.receiveShadow = true; }
    return g;
  };
  scene.add(plinth(cx - 480, false));
  scene.add(plinth(cx + 480, true));

  // The two prices: the old one still and grey, the new one climbing and growing a touch as it goes.
  const old = label3d("$2.49", 110, "#999999");
  old.position.set(cx - 480, 620, cz);
  scene.add(old);
  const price = label3d(`$${(2.49 + k * 1.8).toFixed(2)}`, 110 + 30 * k, "#ffffff");
  price.position.set(cx + 480, 620 + 15 * k, cz);
  scene.add(price);

  // The shopper stands between them, looks at the old box, then turns to the new one before it climbs.
  const turn = k01(f, dur * 0.1, start, { easing: (x) => x * x * (3 - 2 * x) });
  const guy = hooded({ pose: { ...STAND, t: 6 + 4 * Math.sin(f * 0.05) }, headDown: 10 - 25 * k });
  guy.position.set(cx, 0, cz + 330);
  guy.rotation.y = -Math.PI + 0.7 + turn * (Math.PI - 1.4);
  scene.add(guy);

  // One slow glide in; the vertical canvas stands further back and higher so both plinths and the guy fit.
  const back = tall(t) ? 1.9 : 1;
  const camera = dolly(
    f,
    dur,
    [cx - 350, 950 * back, cz + 2900 * back],
    [cx + 250, 750 * back, cz + 2300 * back],
    [cx, 330, cz + 120]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

