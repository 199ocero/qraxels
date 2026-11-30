// @ts-nocheck: written by scripts/convert-3d.ts from the flat Barrel.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, dolly, stone, toon, walk, walkRate, mix, STAND, k01, tall } from "./kit.ts";

// An oil barrel; the price per barrel climbs beside a rising arrow.
// In a dim oil depot, the hooded figure walks up beside a big drum and points as the bright arrow climbs and the price ticks from $68 to $110.

const usd = (n) => `$${n.toLocaleString("en-US")}`;
const climb = { easing: Easing.in(Easing.quad) };

// A round rod from a to b.
const rod = (a, b, r, mat) => {
  const d = b.clone().sub(a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 20), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true;
  return m;
};

// A steel drum with rims, a bung on top; (x, z) is the centre of its base.
const drum = (x, z, h, r, grey, rim) => {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 40), stone(grey, "metal"));
  body.position.y = h / 2;
  g.add(body);
  [0.02, 0.33, 0.66, 0.98].forEach((v) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 4, 12, 10, 40), stone(rim, "metal"));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = h * v;
    g.add(ring);
  });
  const bung = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.12, 20, 16), stone("#1a1a1a", "metal"));
  bung.position.set(r * 0.45, h + 10, 0);
  g.add(bung);
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  g.position.set(x, 0, z);
  return g;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The depot: a concrete yard, a back wall, rows of dark drums behind.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(9000, 20, 7000), stone("#3a3a3a", "concrete", 10));
  floor.position.y = -10;
  floor.receiveShadow = true;
  scene.add(floor);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(9000, 1800, 40), stone("#262626", "concrete", 8));
  wall.position.set(0, 900, -1900);
  wall.receiveShadow = true;
  scene.add(wall);
  for (let i = 0; i < 9; i++) {
    const x = -2600 + i * 560 + ((i * 97) % 120);
    const z = -1350 + ((i * 53) % 260);
    scene.add(drum(x, z, 560, 200, "#262626", "#3a3a3a"));
    if (i % 3 === 0) scene.add(drum(x + 60, z, 560, 200, "#1a1a1a", "#3a3a3a").translateY(560));
  }

  // The subject: one big pale drum with an oil drop on its front.
  const bx = -520, R = 250, H = 700;
  scene.add(drum(bx, 0, H, R, "#777777", "#bbbbbb"));
  const dropMat = stone("#1a1a1a", "metal");
  const drop = new THREE.Mesh(new THREE.SphereGeometry(55, 24, 16), dropMat);
  drop.scale.z = 0.35;
  drop.position.set(bx, 430, R + 4);
  scene.add(drop);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(42, 90, 24), dropMat);
  tip.scale.z = 0.35;
  tip.position.set(bx, 520, R + 4);
  scene.add(tip);
  const per = label3d("PER BARREL", 46, "#dddddd");
  per.position.set(bx, 250, R + 12);
  scene.add(per);

  // The climb: slow then steep, peaking on the hit word when there is one.
  const end = hit != null ? Math.min(Math.max(hit, dur * 0.3), dur * 0.9) : dur * 0.85;
  const k = k01(f, dur * 0.1, end, climb);

  // The bright arrow: three points like the original, the last two lifted by k.
  const arrowMat = toon("#ffffff");
  const P0 = new THREE.Vector3(150, 260, 0);
  const P1 = new THREE.Vector3(520, 260 + k * 560, 0);
  const P2 = new THREE.Vector3(900, 320 + k * 760, 0);
  scene.add(rod(P0, P1, 26, arrowMat));
  scene.add(rod(P1, P2, 26, arrowMat));
  [P0, P1].forEach((q) => {
    const j = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 12), arrowMat);
    j.position.copy(q);
    scene.add(j);
  });
  const head = new THREE.Mesh(new THREE.ConeGeometry(75, 160, 24), arrowMat);
  head.position.copy(P2);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), P2.clone().sub(P1).normalize());
  head.castShadow = true;
  scene.add(head);
  scene.add(rod(new THREE.Vector3(150, 0, 0), new THREE.Vector3(150, 234, 0), 14, stone("#555555", "metal")));

  // The price rides just above the arrow's head.
  const price = label3d(usd(Math.round(68 + k * 42)), 150);
  price.position.set(P2.x, P2.y + 190, 0);
  scene.add(price);

  // The figure walks in beside the drum, then points up at the climbing arrow.
  const sc = 1.2;
  const go = k01(f, 0, dur * 0.22);
  const ph = go * 12;
  const point = { ...STAND, rs: 150, re: 168 };
  const pose = go < 1 ? walk(ph) : mix(STAND, point, k01(f, dur * 0.22, dur * 0.32));
  const guy = hooded({ pose, headDown: -25 * Math.max(k, go >= 1 ? 0.4 : 0) });
  guy.scale.setScalar(sc);
  guy.position.set(-120 - walkRate() * sc * (12 - ph), 0, 330);
  scene.add(guy);

  // One slow glide in; the vertical Short stands further back.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-900, 900 * back, 3300 * back], [-300, 760 * back, 2800 * back], [180, 620, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed glow scene={scene} camera={camera} />
    </Frame>
  );
}

