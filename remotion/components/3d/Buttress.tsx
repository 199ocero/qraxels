// @ts-nocheck: written by scripts/convert-3d.ts from the flat Buttress.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, tall, STAND } from "./kit.ts";

// A flying buttress: the vault pushes the tall wall outward (it rocks), then the arched buttress
// grows from the pier to the wall and pushes it back in; the wall settles. The camera glides along the nave.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const k = k01(f, Math.max(0, h - dur * 0.3), h);
  const scene = new THREE.Scene();

  const mesh = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const box = (w, hh, d, mat, x, y, z) => {
    const m = mesh(new THREE.BoxGeometry(w, hh, d), mat);
    m.position.set(x, y, z);
    return m;
  };

  // The ground of the cathedral close.
  const floor = mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 8));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const wallMat = stone("#777777");
  const darkMat = stone("#1a1a1a");
  const pierMat = stone("#999999");

  // The tall wall and its vault, rocking outward (+x) until the buttress takes the push.
  const sway = Math.sin(f / 8) * 0.03 * (1 - k);
  const wallG = new THREE.Group();
  wallG.position.set(100, 0, 0);
  wallG.rotation.z = -sway;
  const inner = new THREE.Group();
  inner.position.set(-100, 0, 0);
  inner.add(box(200, 1600, 800, wallMat, 0, 800, 0));
  for (let i = 0; i < 3; i++) inner.add(box(90, 240, 6, darkMat, 0, 380 + i * 400, 403));
  // The vault: a half arch springing from the wall top to an inner column.
  const vault = mesh(new THREE.TorusGeometry(600, 70, 12, 32, Math.PI), stone("#555555"));
  vault.position.set(-700, 1500, 0);
  vault.scale.set(1, 0.8, 4);
  inner.add(vault);
  inner.add(box(160, 1500, 300, stone("#555555"), -1300, 750, 0));
  wallG.add(inner);
  scene.add(wallG);

  // The pier with its pinnacle, on the outside.
  scene.add(box(300, 1000, 400, pierMat, 1150, 500, 0));
  const cap = mesh(new THREE.ConeGeometry(200, 360, 4), pierMat);
  cap.position.set(1150, 1180, 0);
  cap.rotation.y = Math.PI / 4;
  scene.add(cap);

  // The flying buttress: an arched strut growing from the pier to the wall.
  const q = (u) => {
    const a = [1000, 950], c = [500, 1550], b = [110, 1380];
    const v = 1 - u;
    return [v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]];
  };
  const N = 12;
  const grown = k * N;
  const archMat = toon("#dddddd");
  for (let i = 0; i < N; i++) {
    const part = Math.min(1, grown - i);
    if (part <= 0) break;
    const [x0, y0] = q(i / N);
    const [x1, y1] = q((i + part) / N);
    const len = Math.hypot(x1 - x0, y1 - y0) + 8;
    const seg = box(len, 90, 180, archMat, (x0 + x1) / 2, (y0 + y1) / 2, 0);
    seg.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    scene.add(seg);
  }

  // Push arrows: the vault's outward shove fades, the buttress's inward push grows.
  const arrow = (dir, amt, x, y) => {
    const g = new THREE.Group();
    const m = stone("#dddddd");
    const shaft = mesh(new THREE.CylinderGeometry(25, 25, 260, 12), m);
    shaft.position.y = 130;
    const tip = mesh(new THREE.ConeGeometry(65, 130, 16), m);
    tip.position.y = 320;
    g.add(shaft, tip);
    g.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.position.set(x, y, 450);
    g.scale.setScalar(Math.max(0.001, amt));
    scene.add(g);
  };
  arrow(1, 1 - k, -500, 1250);
  arrow(-1, k, 650, 1250);

  // The hooded visitor walks in front of the pier, then stops and looks up at the arch.
  const sc = 1.35;
  const go = k01(f, 0, dur * 0.45);
  const ph = go * 22;
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: -25 * k });
  guy.scale.setScalar(sc);
  guy.position.set(150 + walkRate() * sc * ph, 0, 650);
  guy.rotation.y = go < 1 ? 0 : -0.6;
  scene.add(guy);

  const back = tall(t) ? 1.2 : 1;
  const camera = dolly(f, dur, [-700, 1100 * back, 3700 * back], [500, 950 * back, 3200 * back], [350, 800, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

