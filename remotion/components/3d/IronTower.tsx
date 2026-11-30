// @ts-nocheck: written by scripts/convert-3d.ts from the flat IronTower.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, mix, k01, tall } from "./kit.ts";

// An iron lattice tower rises, criss-crossed girders section by section, while the hooded builder looks up from its foot;
// the newest section glows, a rivet light blinks at the top until it's done, then the builder points up at it.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const scene = new THREE.Scene();
  const H = 2900, segs = 12;
  const wAt = (u) => 60 + 640 * (1 - u) ** 2;
  const end = hit != null ? Math.min(Math.max(hit, dur * 0.3), dur * 0.85) : dur * 0.85;
  const k = k01(f, 0, end);
  const built = 1 + k * (segs - 1);
  const top = Math.ceil(built - 1e-6);

  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const up = v(0, 1, 0);
  const beam = (a, b, r, mat) => {
    const d = b.clone().sub(a);
    const m = new THREE.Mesh(new THREE.BoxGeometry(r, d.length(), r), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, d.normalize());
    m.castShadow = true;
    scene.add(m);
    return m;
  };

  // The yard: a wide concrete floor, a few far sheds fading into the haze, a pile of spare girders.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const shed = stone("#262626", "concrete", 2);
  for (let i = 0; i < 6; i++) {
    const h = 500 + ((i * 97) % 300) * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(1400, h, 900), shed);
    b.position.set(-5000 + i * 2000, h / 2, -6000 - ((i * 53) % 4) * 400);
    scene.add(b);
  }
  const spare = stone("#777777", "metal");
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(900, 40, 50), spare);
    g.position.set(700 + (i % 3) * 10, 20 + Math.floor(i / 2) * 42, 1150 + (i % 2) * 70 + Math.floor(i / 2) * 25);
    g.rotation.y = 0.15;
    g.castShadow = g.receiveShadow = true;
    scene.add(g);
  }

  // The tower: four curving legs and X-braced faces, section by section; the newest one glows as it grows.
  const iron = stone("#999999", "metal");
  const deck = stone("#555555", "metal");
  const glow = toon("#ffffff");
  const C = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  let tipY = 0, tipW = wAt(0);
  for (let i = 0; i < top; i++) {
    const frac = Math.min(1, built - i);
    const u0 = i / segs, u1 = (i + frac) / segs;
    const y0 = u0 * H, y1 = u1 * H, w0 = wAt(u0), w1 = wAt(u1);
    const mat = i === top - 1 ? glow : iron;
    const r = i < 2 ? 46 : 30;
    for (let j = 0; j < 4; j++) {
      const [ax, az] = C[j], [bx, bz] = C[(j + 1) % 4];
      beam(v(ax * w0, y0, az * w0), v(ax * w1, y1, az * w1), r, mat);
      beam(v(ax * w0, y0, az * w0), v(bx * w1, y1, bz * w1), r * 0.55, mat);
      beam(v(bx * w0, y0, bz * w0), v(ax * w1, y1, az * w1), r * 0.55, mat);
    }
    if (frac === 1 && (i === 2 || i === 6)) {
      const pw = 2 * (w1 + 70);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(pw, 50, pw), deck);
      slab.position.set(0, y1, 0);
      slab.castShadow = slab.receiveShadow = true;
      scene.add(slab);
    }
    tipY = y1; tipW = w1;
  }

  // The arches between the feet rise once the third section is up.
  const archK = Math.min(1, Math.max(0, built - 3));
  if (archK > 0) {
    const wf = wAt(1.1 / segs), R = wf * 0.92, ah = (2.2 * H) / segs;
    for (let j = 0; j < 4; j++) {
      const a = new THREE.Mesh(new THREE.TorusGeometry(R, 22, 6, 28, Math.PI), stone("#bbbbbb", "metal"));
      a.scale.set(1, (ah / R) * archK + 0.001, 1);
      a.rotation.y = (j * Math.PI) / 2;
      a.position.set(Math.sin((j * Math.PI) / 2) * wf, 0, Math.cos((j * Math.PI) / 2) * wf);
      a.castShadow = true;
      scene.add(a);
    }
  }

  // The rivet light blinks at the working top until the tower is done.
  if (k < 1 && f % 6 < 3) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(34, 12, 10), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    lamp.position.set(tipW, tipY, tipW);
    scene.add(lamp);
  }

  // The builder at the foot, head tilting up as it rises, then pointing to the top.
  const point = { ...STAND, rs: 150, re: 168 };
  const guy = hooded({ pose: mix(STAND, point, k01(f, end, end + 20)), headDown: -10 - 35 * k });
  guy.scale.setScalar(1.5);
  const gx = narrow ? -250 : -800, gz = 1300;
  guy.position.set(gx, 0, gz);
  guy.rotation.y = Math.atan2(gz, -gx);
  scene.add(guy);

  // A slow glide in and down; the tall canvas stands a little further back with a taller view.
  const b = narrow ? 1.1 : 1;
  const camera = dolly(f, dur, [-900 * b, 500, 5000 * b], [-500 * b, 450, 4300 * b], [0, 1150, 0], narrow ? 62 : 50);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

