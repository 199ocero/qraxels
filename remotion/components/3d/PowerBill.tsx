// @ts-nocheck: written by scripts/convert-3d.ts from the flat PowerBill.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, room, hooded, label3d, dolly, stone, toon, k01, tall, STAND } from "./kit.ts";

// An envelope opens and the electric bill slides out; the amount due keeps climbing.
// In the living room a big envelope stands by the coffee table: its flap swings open, the bill rises out of it,
// and the amount on the bill climbs from $96 to $148 while the hooded figure leans back from it.
const usd = (n, dp = 0) => `$${n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
const climb = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) };
const settle = Easing.out(Easing.cubic);

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
const extrude = (pts, depth, mat) => {
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  sh.closePath();
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }), mat);
  m.castShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const set = room();
  scene.add(set);
  const { table } = set.userData.at;
  const ex = table.x;
  const ez = table.z + 480;

  // Beats: the flap opens, the bill slides out, then the amount climbs (its start lands on the hit word).
  const flap = k01(f, dur * 0.03, dur * 0.2, settle);
  const out = k01(f, dur * 0.1, dur * 0.36, settle);
  const c0 = Math.min(hit ?? dur * 0.36, dur * 0.6);
  const amt = interpolate(f, [c0, dur * 0.85], [96, 148], climb);
  const bump = k01(f, c0, c0 + 6) * (1 - k01(f, c0 + 6, c0 + 18));
  const shock = k01(f, c0, dur * 0.85);

  // The envelope, standing upright and facing the camera.
  const W = 600, H = 420;
  const env = new THREE.Group();
  env.position.set(ex, 0, ez);
  env.add(box(W, H, 8, stone("#262626", "fabric"), 0, H / 2, -18));
  env.add(box(W, H, 8, stone("#3a3a3a", "fabric"), 0, H / 2, 12));
  env.add(box(10, H, 38, stone("#3a3a3a", "fabric"), -W / 2, H / 2, -3));
  env.add(box(10, H, 38, stone("#3a3a3a", "fabric"), W / 2, H / 2, -3));
  env.add(box(W, 10, 38, stone("#3a3a3a", "fabric"), 0, 5, -3));
  const a = Math.atan2(220, 300);
  [-1, 1].forEach((sd) => {
    const fold = box(372, 8, 4, stone("#777777"), sd * 150, 110, 17);
    fold.rotation.z = sd * -a * -1 * (sd < 0 ? 1 : 1) * (sd < 0 ? 1 : -1);
    env.add(fold);
  });

  // The flap: hinged at the top front edge, hangs down over the front, swings up and forward.
  const pivot = new THREE.Group();
  pivot.position.set(0, H, 20);
  pivot.rotation.x = (Math.PI - 0.03) + (0.9 - (Math.PI - 0.03)) * flap;
  pivot.add(extrude([[-W / 2, 0], [W / 2, 0], [0, 240]], 6, stone("#555555", "fabric")));
  env.add(pivot);

  // The bill: rises out from between the envelope's faces.
  const bill = new THREE.Group();
  bill.position.set(0, H / 2 + out * 450, -3);
  bill.add(box(520, 400, 6, stone("#dddddd", "concrete", 2), 0, 0, 0));
  const bolt = extrude([[0, 0], [30, 60], [50, 60], [35, 20], [65, 20], [20, -50], [30, 0]], 4, stone("#1a1a1a"));
  bolt.position.set(-215, 110, 3);
  bill.add(bolt);
  [0, 1, 2].forEach((i) => {
    const wl = 300 - i * 80;
    bill.add(box(wl, 16, 4, stone("#999999"), -120 + wl / 2, 160 - i * 34, 4));
  });
  const panel = box(440, 130, 10, toon("#1a1a1a"), 0, -30, 6);
  panel.scale.setScalar(1 + 0.07 * bump);
  bill.add(panel);
  const due = label3d(usd(amt, 2), 92 * (1 + 0.07 * bump), "#ffffff");
  due.position.set(0, -30, 14);
  bill.add(due);
  env.add(bill);
  scene.add(env);

  // The figure stands beside it, looking up, and leans back as the amount climbs.
  const guy = hooded({
    pose: { ...STAND, t: -10 * shock, rs: 25 * shock, re: 70 * shock, ls: 10 * shock },
    headDown: -22 - 8 * out,
  });
  guy.position.set(ex - 560, 0, ez + 80);
  scene.add(guy);

  // One slow glide in from the left; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.4 : 1;
  const camera = dolly(
    f,
    dur,
    [ex - 1000, 750 * back, ez + 2500 * back],
    [ex - 450, 620 * back, ez + 2000 * back],
    [ex - 220, 400, ez],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

