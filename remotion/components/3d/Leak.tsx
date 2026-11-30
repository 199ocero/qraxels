// @ts-nocheck: written by scripts/convert-3d.ts from the flat Leak.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, cyc, tall } from "./kit.ts";

// A bucket with holes: the hooded guy keeps tossing money in, and it leaks straight out the bottom.
// The money inside never rises; on the hit the leaks burst harder and the puddle under the stand spreads.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const hb = hit ?? dur * 0.5;
  const burst = k01(f, hb, hb + 20);

  // The place: a dark concrete floor and a back wall.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(9000, 3000, 60), stone("#1a1a1a"));
  wall.position.set(0, 1500, -1600);
  scene.add(wall);

  // The stand the bucket sits on, so the leaks have somewhere to fall.
  const legH = 250;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, legH, 12), stone("#555555", "metal"));
    leg.position.set(Math.cos(a) * 220, legH / 2, Math.sin(a) * 220);
    scene.add(leg);
  }

  // The bucket: open-topped, wider at the rim, with a handle.
  const bh = 500;
  const steel = stone("#bbbbbb", "metal");
  steel.side = THREE.DoubleSide;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(300, 240, bh, 40, 1, true), steel);
  body.position.y = legH + bh / 2;
  scene.add(body);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(240, 240, 10, 40), stone("#999999", "metal"));
  base.position.y = legH;
  scene.add(base);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(300, 12, 10, 48), stone("#dddddd", "metal"));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = legH + bh;
  scene.add(rim);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(300, 8, 8, 40, Math.PI), stone("#999999", "metal"));
  handle.position.y = legH + bh;
  handle.rotation.y = 0.5;
  scene.add(handle);

  // The money inside: it wobbles but never fills, and sinks a little once the leaks burst.
  const lvl = (0.25 + 0.05 * Math.sin(f / 10)) * (1 - 0.4 * burst);
  const pile = new THREE.Mesh(new THREE.CylinderGeometry(240 + 60 * lvl, 240, bh * lvl, 40), stone("#777777", "fabric"));
  pile.position.y = legH + (bh * lvl) / 2;
  scene.add(pile);

  // The hooded guy beside it, tossing bills in with his right arm.
  const sc = 1.4;
  const c = 0.5 - 0.5 * Math.cos((f / 10) * Math.PI * 2);
  const guy = hooded({ pose: { ...STAND, rs: 70 + 50 * c, re: 95 + 45 * c }, headDown: -10 });
  guy.scale.setScalar(sc);
  guy.position.set(-700, 0, 80);
  scene.add(guy);

  // Bills arc from his hand over the rim and drop into the bucket.
  const hand = [-500, 560, 70];
  const into = [0, legH + bh * lvl + 10, 0];
  for (let i = 0; i < 3; i++) {
    const u = cyc(f, 30, i * 10);
    const bill = new THREE.Mesh(new THREE.BoxGeometry(170, 5, 85), stone("#dddddd", "fabric"));
    bill.position.set(
      hand[0] + (into[0] - hand[0]) * u,
      hand[1] + (into[1] - hand[1]) * u + 4 * 520 * u * (1 - u),
      hand[2] + (into[2] - hand[2]) * u,
    );
    bill.rotation.set(0.4 * Math.sin(i * 2 + f / 6), i * 1.3 + f * 0.07, 0.6 * Math.sin(i + f / 8));
    scene.add(bill);
  }

  // The leaks: drops fall out of four holes in the bottom; more and faster after the hit. This is the one bright thing.
  const holes = [[-140, 40], [-40, -90], [60, 110], [150, -20]];
  const drip = toon("#ffffff");
  holes.forEach(([dx, dz], i) => {
    for (let j = 0; j < 6; j++) {
      const extra = j >= 3;
      const k = extra ? burst : 1;
      if (k <= 0) continue;
      const u = cyc(f, extra ? 10 : 16, i * 4 + j * 5);
      const d = new THREE.Mesh(new THREE.SphereGeometry(16, 12, 10), drip);
      d.scale.set(k, k * (1.3 + u), k);
      d.position.set(dx, legH - 10 - u * u * (legH - 10), dz);
      scene.add(d);
    }
  });

  // The puddle of lost money spreads under the stand.
  const pr = 180 + 520 * k01(f, 0, dur * 0.9);
  const puddle = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 4, 48), stone("#555555", "metal"));
  puddle.position.set(20, 2, 10);
  scene.add(puddle);

  // A slow glide around the front; the tall canvas stands further back so guy and bucket both fit.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-500, 900 * back, 2600 * back], [300, 750 * back, 2150 * back], [-250, 380, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

