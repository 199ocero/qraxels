// @ts-nocheck: written by scripts/convert-3d.ts from the flat Road.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, k01, cyc, tickAt, pop, tall, STAND } from "./kit.ts";

// A Roman road in cross-section, built layer by layer from big stones up to the paving: a worker tamps beside the
// kerbs while each course drops into place, and the cambered paving lands last as the bright one.
const HW = 700; // half the road's width
const LEN = 4000; // the road runs away from the camera along -z; its cut face is at z = 0
const LAYERS = [
  { h: 200, g: "#1a1a1a", name: "BIG STONES", n: 7, r: 70 },
  { h: 150, g: "#262626", name: "RUBBLE", n: 12, r: 30 },
  { h: 120, g: "#3a3a3a", name: "GRAVEL + LIME", n: 16, r: 14 },
  { h: 90, g: "#dddddd", name: "PAVING", n: 0, r: 0 },
];

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The ground the road is built on.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), stone("#262626", "concrete", 16));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -2000;
  scene.add(ground);

  // The kerb walls on both sides are there from the first frame: the box the layers fill.
  const kerbMat = stone("#555555", "concrete", 4);
  [-1, 1].forEach((d) => {
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(90, 600, LEN), kerbMat);
    kerb.position.set(d * (HW + 45), 300, -LEN / 2);
    scene.add(kerb);
  });

  // Each layer drops in on its beat, like the flat original.
  const rock = stone("#555555", "concrete", 1);
  const slab = toon("#dddddd");
  let base = 0;
  let shown = -1;
  LAYERS.forEach((l, i) => {
    const at = tickAt(i, LAYERS.length, dur);
    const u = k01(f, at - 8, at, pop);
    const y0 = base;
    base += l.h;
    if (u <= 0) return;
    shown = i;
    const g = new THREE.Group();
    g.position.y = Math.max(0, 1 - u) * 500;
    if (i < 3) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, l.h, LEN), stone(l.g, "concrete", 8));
      body.position.set(0, y0 + l.h / 2, -LEN / 2);
      g.add(body);
      // Stones showing in the cut face: big, then smaller, then fine.
      for (let j = 0; j < l.n; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(l.r, 12, 8), rock);
        s.scale.set(1.3, 0.8, 0.5);
        s.position.set(-HW + 60 + ((j * 211) % (HW * 2 - 120)), y0 + 30 + ((j * 47) % Math.max(1, l.h - 60)), 0);
        g.add(s);
      }
    } else {
      // The paving: slabs across the road, higher in the middle (the camber) so rain runs off.
      for (let j = 0; j < 8; j++) {
        const xc = -HW + (j + 0.5) * (HW / 4);
        const hh = l.h + 40 * (1 - (xc / HW) ** 2);
        const m = new THREE.Mesh(new THREE.BoxGeometry(HW / 4 - 14, hh, LEN), slab);
        m.position.set(xc, y0 + hh / 2, -LEN / 2);
        g.add(m);
      }
    }
    scene.add(g);
  });

  // The worker tamps the whole time with a wooden rammer beside the road.
  const lift = 0.5 + 0.5 * Math.sin(cyc(f, 30, 0) * Math.PI * 2);
  const k = 1.15;
  const gx = HW + 330;
  const guy = hooded({
    pose: { ...STAND, t: 10 + lift * 6, ls: 55 + lift * 55, le: 85 + lift * 55, rs: 60 + lift * 55, re: 90 + lift * 55 },
    headDown: 15,
  });
  guy.scale.setScalar(k);
  guy.rotation.y = Math.PI;
  guy.position.set(gx, 0, -150);
  scene.add(guy);
  const rammer = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 380, 12), stone("#777777", "wood", 1));
  rammer.position.set(gx - 175, 190 + lift * 110, -150);
  scene.add(rammer);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(45, 45, 60, 16), stone("#555555", "wood", 1));
  foot.position.set(gx - 175, 30 + lift * 110, -150);
  scene.add(foot);

  // The name of the course that just landed.
  if (shown >= 0) {
    const tag = label3d(LAYERS[shown].name, 110, "#dddddd");
    tag.position.set(0, 860, 0);
    scene.add(tag);
  }

  // A slow glide in toward the cut face; the tall canvas stands further back.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [1800 * back, 1200 * back, 3000 * back], [1300 * back, 950 * back, 2300 * back], [150, 320, -400]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

