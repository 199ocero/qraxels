// @ts-nocheck: written by scripts/convert-3d.ts from the flat Cash.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, StatCounter, stage, tall } from "./kit.ts";

// Bills drop one by one onto a growing stack on a vault-like concrete floor; the hooded figure keeps feeding it.
// Without a stat, loose bills flutter down behind; with one, the number counts up over the scene.
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };

function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const s = stage(t);
  const scene = new THREE.Scene();

  // The room: a dark concrete floor and a back wall with a few heavy metal panels.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wall = box(9000, 2600, 60, stone("#262626", "concrete", 8));
  wall.position.set(0, 1300, -900);
  scene.add(wall);
  for (let i = 0; i < 4; i++) {
    const panel = box(700, 1100, 30, stone("#1a1a1a", "metal", 2));
    panel.position.set(-1500 + i * 1000, 750, -860);
    scene.add(panel);
  }

  // Same timing as the flat original: 13 bundles, evenly spaced, the stack full by ~80% of the scene.
  const max = 13;
  const every = Math.max(4, Math.floor((dur * 0.8) / max));
  const n = Math.min(max, Math.floor(f / every) + 1);
  const drop = n < max ? interpolate(f % every, [0, 5], [1, 0], { ...clamp, easing: Easing.in(Easing.quad) }) : 0;
  const reach = Math.sin((f / every) * Math.PI * 2);
  const bh = 40;
  const cx = 150;

  const paper = stone("#777777", "fabric", 1);
  const band = stone("#dddddd", "fabric", 1);
  for (let k = 0; k < n; k++) {
    const top = k === n - 1;
    const y = k * bh + bh / 2 + (top ? drop * 600 : 0);
    const g = new THREE.Group();
    // The newest bundle is the one bright toon thing; it tilts a little as it falls.
    const body = box(380, bh - 4, 180, top ? toon("#dddddd") : paper);
    g.add(body);
    if (k % 3 === 1 && !top) {
      const b = box(50, bh, 186, band);
      g.add(b);
    }
    if (top && drop === 0) {
      // A shine sweeping across the top bundle once it has landed.
      const sh = new THREE.Mesh(new THREE.BoxGeometry(40, 4, 182), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
      sh.position.set(-170 + ((f * 30) % 360), bh / 2, 0);
      g.add(sh);
    }
    g.position.set(cx + ((k * 37) % 23) * 1.5 - 16, y, ((k * 53) % 19) - 9);
    g.rotation.y = (((k * 29) % 11) - 5) * 0.012;
    if (top) g.rotation.z = drop * 0.25;
    scene.add(g);
  }

  // Loose bills fluttering down behind the stack when no number is shown.
  if (!p.stat) {
    for (let i = 0; i < 4; i++) {
      const u = ((f + i * 24) % 96) / 96;
      const bill = box(220, 4, 100, stone("#555555", "fabric", 1));
      bill.position.set(-1100 + i * 700 + Math.sin(f / 12 + i) * 60, 1500 - u * 1450, -500);
      bill.rotation.set(Math.sin(f / 9 + i) * 0.8, (f * 3 + i * 80) * (Math.PI / 180), Math.cos(f / 11 + i) * 0.5);
      scene.add(bill);
    }
  }

  // The figure beside the stack, arms swinging in to feed it.
  const guy = hooded({ pose: { ...STAND, rs: 95 + 25 * reach, re: 110 + 25 * reach, ls: 80 + 15 * reach, le: 100 } });
  guy.position.set(-380, 0, 40);
  scene.add(guy);

  // A slow glide round to the front; the tall canvas stands further back so stack and figure both fit.
  const back = tall(t) ? 1.4 : 1;
  const camera = dolly(f, dur, [-1000, 750 * back, 2600 * back], [-250, 620 * back, 2150 * back], [-80, 300, 0]);

  return (
    <Frame p={p} t={t} over={p.stat ? <StatCounter stat={p.stat} t={t} dur={dur} y={s.top} /> : undefined}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

