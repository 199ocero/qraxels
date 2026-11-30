// @ts-nocheck: written by scripts/convert-3d.ts from the flat Ladder.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, k01, tall } from "./kit.ts";

// Everyone's on a ladder; yours keeps going. Three ladders rise out of a misty grey field. The two climbers on the
// side ladders reach the tops of theirs on the hit and stop there. Yours, the bright one, has no top. You keep
// climbing past them and the camera rises with you.
export default function Scene({ p, t, dur = 300, hit }) {
  const f = useCurrentFrame();
  const hitF = hit ?? dur * 0.5;
  const narrow = tall(t);
  const scene = new THREE.Scene();

  const box = (w, h, d, m, x, y, z) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    b.receiveShadow = true;
    return b;
  };

  // A misty field to stand the ladders in.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Low cloud banks hang behind at different heights; you pass them as you climb.
  const cloudMat = stone("#3a3a3a", "fabric");
  [900, 1900, 2900, 3900].forEach((y, i) => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(400, 20, 12), cloudMat);
    c.scale.set(1.4, 0.22, 0.5);
    c.position.set(((i * 970) % 2400) - 1200, y, -1900);
    scene.add(c);
  });

  // A side ladder: wooden rails with rungs that end at `top`.
  const sideMat = stone("#555555", "wood");
  const sideLadder = (x, top) => {
    const g = new THREE.Group();
    const hw = 110;
    g.add(box(18, top, 18, sideMat, -hw, top / 2, 0));
    g.add(box(18, top, 18, sideMat, hw, top / 2, 0));
    for (let y = 140; y < top; y += 140) g.add(box(hw * 2, 12, 12, sideMat, 0, y, 0));
    g.position.set(x, 0, -500);
    scene.add(g);
  };

  // The climbing pose: arms reach up the rails, legs step one after the other.
  const climbPose = (sw) => ({
    t: 5, ls: 150 + 15 * sw, le: 165, rs: 150 - 15 * sw, re: 165,
    lh: 20 + 30 * sw, lk: -10, rh: 20 - 30 * sw, rk: -10,
  });

  // The two side climbers climb until the hit, then stop at the top of their ladders.
  const sideX = narrow ? 620 : 1000;
  const sides = [
    { x: -sideX, top: 1300, from: 300, stop: 980 },
    { x: sideX, top: 1700, from: 600, stop: 1380 },
  ];
  const ks = k01(f, 0, hitF);
  sides.forEach((sd) => {
    sideLadder(sd.x, sd.top);
    const y = sd.from + (sd.stop - sd.from) * ks;
    const g = hooded({ pose: climbPose(Math.sin((y / 140) * Math.PI)), headDown: 30, color: "#888888" });
    g.scale.setScalar(0.75);
    g.rotation.y = Math.PI / 2;
    g.position.set(sd.x, y, -500 + 80);
    scene.add(g);
  });

  // Your ladder: the bright one, and it never ends. Only the rungs near you are built.
  const heroY = (2400 * f) / dur;
  const rung = 120;
  const hw = 150;
  const mine = toon("#dddddd");
  scene.add(box(22, 9000, 22, mine, -hw, 4500, 0));
  scene.add(box(22, 9000, 22, mine, hw, 4500, 0));
  const k0 = Math.max(1, Math.floor((heroY - 900) / rung));
  for (let k = k0; k < k0 + 24; k++) scene.add(box(hw * 2, 14, 14, mine, 0, k * rung, 0));

  // You, from behind, climbing at a steady pace that doesn't stop.
  const sw = Math.sin((heroY / rung) * Math.PI);
  const me = hooded({ pose: climbPose(sw), headDown: -10 });
  me.rotation.y = Math.PI / 2;
  me.position.set(0, heroY, 110);
  scene.add(me);

  // The camera rises with you, a little below and drifting sideways so the depth between the ladders shows.
  const back = narrow ? 1.35 : 1;
  const drift = k01(f, 0, dur);
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 20000);
  camera.position.set(-500 + 1000 * drift, heroY + 150, 2800 * back);
  camera.lookAt(0, heroY + 470, 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

