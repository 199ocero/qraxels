// @ts-nocheck: written by scripts/convert-3d.ts from the flat Skeleton.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, mix, STAND, VICTORY, k01, tall } from "./kit.ts";

// A colossal statue (torch raised, crown, tablet) on its pedestal: an iron skeleton stands inside, then thin copper
// skin panels go on from the feet up behind a bright rising seam. The frame-and-skin build of the Statue of Liberty.
// A visitor walks up, looks up at it, and raises their arms when the last panel is on.
const UP = new THREE.Vector3(0, 1, 0);
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const cl = (x) => Math.max(0, Math.min(1, x));
const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const shade = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
const strut = (a, b, r, mat, r2 = r) => {
  const A = V(a), d = V(b).sub(A);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, Math.max(1, d.length()), 10), mat);
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return shade(m);
};
const ring = (y, r, tube, mat) => {
  const m = shade(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 48), mat));
  m.rotation.x = Math.PI / 2;
  m.position.y = y;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const iron = stone("#262626", "metal");
  const skin = stone("#999999", "metal", 2);
  const seam = stone("#555555", "metal");

  // The plaza: a dark stone floor, a stepped pedestal, low blocks far off in the haze.
  const floor = shade(new THREE.Mesh(new THREE.PlaneGeometry(10000, 10000), stone("#3a3a3a", "concrete", 10)));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const step = shade(new THREE.Mesh(new THREE.BoxGeometry(1500, 80, 1500), stone("#3a3a3a")));
  step.position.y = 40;
  const ped = shade(new THREE.Mesh(new THREE.BoxGeometry(1100, 300, 1100), stone("#555555")));
  ped.position.y = 150;
  scene.add(step, ped);
  for (let i = 0; i < 6; i++) {
    const h = 500 + ((i * 97) % 600);
    const b = shade(new THREE.Mesh(new THREE.BoxGeometry(900, h, 700), stone("#262626")));
    b.position.set(-3800 + i * 1500, h / 2, -3600 - ((i * 53) % 500));
    scene.add(b);
  }

  // The skin climbs from the feet (300) to the torch (2400); it is all on by the hit (or 85% of the scene).
  const end = hit != null ? Math.max(dur * 0.3, Math.min(hit, dur * 0.9)) : dur * 0.85;
  const k = k01(f, Math.min(dur * 0.1, end - 20), end);
  const y0 = 300, y1 = 1530, r0 = 300, r1 = 170;
  const skinY = y0 + (2400 - y0) * k;
  const rAt = (y) => r0 + (r1 - r0) * (y - y0) / (y1 - y0);

  // Iron skeleton of the robe: posts, rings, cross braces and a central pylon.
  const N = 10, B = 6, hb = (y1 - y0) / B;
  const pt = (i, y, inset = 22) => {
    const a = (i / N) * Math.PI * 2, r = rAt(y) - inset;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  for (let i = 0; i < N; i++) scene.add(strut(pt(i, y0), pt(i, y1), 12, iron));
  for (let j = 0; j <= B; j++) scene.add(ring(y0 + j * hb, rAt(y0 + j * hb) - 22, 9, iron));
  for (let i = 0; i < N; i++) for (let j = 0; j < B; j++)
    if ((i + j) % 2 === 0) scene.add(strut(pt(i, y0 + j * hb), pt(i + 1, y0 + (j + 1) * hb), 7, iron));
  scene.add(strut([0, y0, 0], [0, 1660, 0], 30, iron), strut([-170, 1470, 0], [190, 1470, 0], 18, iron));

  // Copper skin of the robe, up to the seam, with panel joints.
  const sy = Math.min(skinY, y1);
  if (sy > y0 + 2) {
    const robe = shade(new THREE.Mesh(new THREE.CylinderGeometry(rAt(sy), r0, sy - y0, 48), skin));
    robe.position.y = (y0 + sy) / 2;
    scene.add(robe);
    for (let j = 1; j < B; j++) if (y0 + j * hb < sy) scene.add(ring(y0 + j * hb, rAt(y0 + j * hb) + 2, 6, seam));
  }

  // Head: an iron cage, then a skin cap that fills from the chin up.
  const hc = 1660, hr = 130;
  for (let i = 0; i < 3; i++) {
    const c = shade(new THREE.Mesh(new THREE.TorusGeometry(hr - 12, 7, 8, 32), iron));
    c.position.y = hc;
    c.rotation.set(i === 0 ? Math.PI / 2 : 0, (i * Math.PI) / 3, 0);
    scene.add(c);
  }
  if (skinY > hc - hr) {
    const th = Math.acos(Math.max(-1, Math.min(1, (skinY - hc) / hr)));
    const head = shade(new THREE.Mesh(new THREE.SphereGeometry(hr, 32, 20, 0, Math.PI * 2, th, Math.PI - th), skin));
    head.position.y = hc;
    scene.add(head);
  }
  // Crown: seven rays that turn bright once the whole statue is clad.
  const ray = k > 0.95 ? stone("#dddddd", "metal") : skinY > 1900 ? skin : iron;
  for (let i = 0; i < 7; i++) {
    const a = ((-60 + i * 20) * Math.PI) / 180;
    const d = [Math.sin(a), Math.cos(a), 0.25];
    scene.add(strut([d[0] * 120, hc + 60 + d[1] * 60, 30], [d[0] * 290, hc + 60 + d[1] * 230, 80], 22, ray, 3));
  }

  // Limbs: an iron bar, skin creeping along it from its lower end as the seam passes.
  const limb = (lo, hi, r) => {
    scene.add(strut(lo, hi, 18, iron));
    const kk = cl((skinY - lo[1]) / (hi[1] - lo[1]));
    if (kk > 0.01) scene.add(strut(lo, lerp3(lo, hi, kk), r, skin, r * 0.9));
  };
  limb([-160, 1450, 0], [-380, 2260, 40], 58);
  limb([-385, 2260, 40], [-400, 2340, 40], 40);
  limb([250, 1150, 120], [175, 1460, 0], 52);
  if (skinY > 2330) {
    const cup = shade(new THREE.Mesh(new THREE.CylinderGeometry(80, 45, 60, 24), skin));
    cup.position.set(-400, 2360, 40);
    scene.add(cup);
  }
  // The torch flame gives light: the one glowing thing.
  const fl = 1 + 0.08 * Math.sin(f * 0.5) + 0.05 * Math.sin(f * 1.3);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(50, 150, 16), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  flame.position.set(-405, 2465, 40);
  flame.scale.set(1, fl, 1);
  scene.add(flame);

  // Tablet: an iron frame, skin rising up it.
  const tab = new THREE.Group();
  tab.position.set(270, 1230, 150);
  tab.rotation.z = -0.25;
  [[-80, -150, -80, 150], [80, -150, 80, 150], [-80, -150, 80, -150], [-80, 0, 80, 0], [-80, 150, 80, 150]].forEach(([a, b, c, d]) =>
    tab.add(strut([a, b, 0], [c, d, 0], 10, iron)));
  const th = cl((skinY - 1080) / 300) * 300;
  if (th > 2) {
    const slab = shade(new THREE.Mesh(new THREE.BoxGeometry(180, th, 40), skin));
    slab.position.set(0, -150 + th / 2, 10);
    tab.add(slab);
  }
  scene.add(tab);

  // The rising seam where panels are going on: a bright hoop around the statue.
  if (k < 1) scene.add(ring(skinY, 470, 9, toon("#ffffff")));

  // The visitor walks up, turns to look up, and cheers when the last panel is on.
  const sc = 1.7, dist = 700;
  const go = k01(f, 0, dur * 0.4);
  const ph = go * (dist / (walkRate() * sc));
  const cheer = k01(f, end, end + 20);
  const guy = hooded({ pose: go < 1 ? walk(ph) : mix(STAND, VICTORY, cheer), headDown: -30 });
  guy.scale.setScalar(sc);
  guy.position.set(1550 - walkRate() * sc * ph, 0, 950);
  guy.rotation.y = Math.PI - 0.35 * Math.PI * k01(f, dur * 0.4, dur * 0.5);
  scene.add(guy);

  // One slow glide across the front; the tall canvas stands further back.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [1700, 1000, 4300 * back], [-900, 1400, 3800 * back], [150, 1350, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

