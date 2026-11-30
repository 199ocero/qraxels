// @ts-nocheck: written by scripts/convert-3d.ts from the flat Concrete.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, dolly, stone, toon, STAND, k01, tall } from "./kit.ts";

// Roman concrete: lime and volcanic ash are mixed, poured into wooden formwork, and the boards come off a solid wall.
// The hooded worker stirs lime and ash in a trough while a bucket pours into the wooden form; on the hit the boards fall away from the wall.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const sA = Math.min(Math.max(hit ?? dur * 0.7, dur * 0.3), dur * 0.8);
  const sB = Math.min(sA + dur * 0.2, dur * 0.92);
  const fill = k01(f, dur * 0.1, Math.min(dur * 0.65, sA - dur * 0.05));
  const strip = k01(f, sA, sB);
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };

  // The building site: a wide concrete floor and two old walls in the haze behind.
  const floor = add(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(1400, 900, 260), stone("#262626"), -1400, 450, -2200);
  add(new THREE.BoxGeometry(1800, 1300, 260), stone("#262626"), 1500, 650, -2600);

  // The formwork and the concrete rising inside it.
  const W = 800, H = 1100, Dp = 260, cx = 350;
  const lvl = Math.max(2, H * fill);
  add(new THREE.BoxGeometry(W, lvl, Dp), toon("#bbbbbb"), cx, lvl / 2, 0);
  const agg = stone("#777777");
  for (let i = 0; i < 12; i++) {
    const y = 60 + ((i * 97) % 980);
    if (y < lvl - 30) add(new THREE.SphereGeometry(18 + (i % 3) * 8, 12, 8), agg, cx - W / 2 + 60 + ((i * 53) % (W - 120)), y, Dp / 2 - 6);
  }
  const wood = stone("#555555", "wood", 2);
  const fall = strip * 1.52;
  [[0, Dp / 2 + 16, 1], [0, -Dp / 2 - 16, -1]].forEach(([, z, d]) => {
    const g = new THREE.Group();
    g.position.set(cx, 0, z);
    g.rotation.x = d * fall;
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(W / 6 - 8, H, 30), wood);
      b.position.set(-W / 2 + (i + 0.5) * (W / 6), H / 2, d * 15);
      b.castShadow = b.receiveShadow = true;
      g.add(b);
    }
    scene.add(g);
  });
  [-1, 1].forEach((d) => {
    const g = new THREE.Group();
    g.position.set(cx + d * (W / 2 + 16), 0, 0);
    g.rotation.z = -d * fall;
    const b = new THREE.Mesh(new THREE.BoxGeometry(30, H, Dp + 64), wood);
    b.position.set(d * 15, H / 2, 0);
    b.castShadow = b.receiveShadow = true;
    g.add(b);
    scene.add(g);
  });

  // The bucket on its rope, tipping and pouring a stream down to the level.
  const tip = k01(f, dur * 0.04, dur * 0.1) * (1 - k01(f, sA - dur * 0.05, sA));
  add(new THREE.CylinderGeometry(6, 6, 1400), stone("#999999", "metal"), cx, 2200, 0);
  const bucket = add(new THREE.CylinderGeometry(110, 80, 170, 20), stone("#777777", "metal"), cx - 60, 1500, 0);
  bucket.rotation.z = -tip * 0.9;
  if (fill > 0 && fill < 1) {
    const top = 1440, len = top - lvl;
    add(new THREE.CylinderGeometry(22, 26, len, 12), stone("#999999"), cx, lvl + len / 2, 0);
  }

  // Lime and ash tubs, the mixing trough and its paddle.
  const tub = stone("#555555", "wood");
  add(new THREE.CylinderGeometry(150, 130, 220, 20), tub, -1050, 110, -250);
  add(new THREE.SphereGeometry(140, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), stone("#dddddd"), -1050, 210, -250).scale.y = 0.5;
  add(new THREE.CylinderGeometry(150, 130, 220, 20), tub, -650, 110, -250);
  add(new THREE.SphereGeometry(140, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), stone("#777777"), -650, 210, -250).scale.y = 0.5;
  const lime = label3d("LIME", 90, "#dddddd"); lime.position.set(-1050, 380, -250); scene.add(lime);
  const ash = label3d("ASH", 90, "#dddddd"); ash.position.set(-650, 380, -250); scene.add(ash);
  add(new THREE.BoxGeometry(480, 130, 280), tub, -560, 65, 250);
  add(new THREE.BoxGeometry(440, 20, 240), stone("#999999"), -560, 125, 250);
  const mixing = f < sA;
  const sw = Math.sin(f * 0.18);
  const paddle = add(new THREE.CylinderGeometry(10, 10, 420), stone("#777777", "wood"), -620 + (mixing ? sw * 70 : 0), 260, 250);
  paddle.rotation.z = 0.7;

  // The worker stirs while the form fills, then stands and watches the boards come off.
  const k = 1.3;
  const pose = mixing ? { ...STAND, t: 25, ls: 60 + 15 * sw, le: 80, rs: 70 + 15 * sw, re: 90 } : STAND;
  const guy = hooded({ pose, headDown: mixing ? 20 : -10 });
  guy.scale.setScalar(k);
  guy.position.set(-1000, 0, 300);
  scene.add(guy);

  // One slow glide toward the site; the vertical Short stands further back.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [-1500, 1500 * back, 3600 * back], [-500, 1250 * back, 3100 * back], [-250, 500, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

