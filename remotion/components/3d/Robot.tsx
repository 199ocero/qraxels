// @ts-nocheck: written by scripts/convert-3d.ts from the flat Robot.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, office, dolly, STAND, k01, tall } from "./kit.ts";

// A boxy robot slides into the desk chair and starts typing; the figure is left standing beside it.
// In the office: the robot glides in from the right and settles onto the seat; on the hit its screen lights
// and lines of text fill it as its arms type, while the hooded figure stands to the side, head down.
const settle = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) };

// A box from a to b in the robot's y-z plane (length along y), at side x.
const limb = (x, a, b, thick, mat) => {
  const dy = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dy, dz);
  const m = new THREE.Mesh(new THREE.BoxGeometry(thick, len, thick), mat);
  m.position.set(x, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  m.rotation.x = Math.atan2(dz, dy);
  m.castShadow = true;
  return m;
};
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const set = office();
  scene.add(set);
  const { chair, desk, screen } = set.userData.at;

  const typeAt = hit ?? dur * 0.45;
  const slide = k01(f, dur * 0.1, Math.min(dur * 0.4, typeAt - 4), settle);
  const typing = f > typeAt;
  const lit = k01(f, typeAt, typeAt + 8);

  // The robot: hips on the seat, facing -z toward the desk.
  const bot = new THREE.Group();
  const shell = toonish("#bbbbbb");
  const dark = toonish("#555555");
  const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  bot.add(box(190, 220, 130, shell, 0, 120, 0));
  bot.add(box(160, 140, 130, dark, 0, 320, -5));
  [-38, 38].forEach((x) => bot.add(box(40, 20, 6, white, x, 335, -72)));
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 60, 8), shell);
  ant.position.set(0, 420, 0);
  bot.add(ant);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), white);
  tip.position.set(0, 458, 0);
  bot.add(tip);
  // Legs: thighs forward to the knee, shins down to the floor.
  const floor = -chair.y;
  [-50, 50].forEach((x) => {
    bot.add(limb(x, [10, 0], [10, -130], 44, dark));
    bot.add(limb(x, [10, -130], [floor + 10, -140], 40, dark));
  });
  // Arms reach to the desk; they tap while typing.
  const hy = desk.y - chair.y, hz = desk.z - chair.z;
  [-1, 1].forEach((side, i) => {
    const tap = typing ? Math.sin(f / 2 + i * Math.PI) * 14 : 0;
    const hand = slide > 0.9 ? [hy + 10 + tap, hz] : [130, -60];
    bot.add(limb(side * 115, [200, 0], hand, 34, shell));
  });
  bot.position.set(chair.x + (1 - slide) * 1700, chair.y, chair.z);
  bot.rotation.z = (1 - slide) * slide * 0.4;
  scene.add(bot);

  // The screen: dark until the robot types, then bright, with lines of text running across it.
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(250, 160),
    lit > 0 ? new THREE.MeshBasicMaterial({ color: "#ffffff" }) : new THREE.MeshBasicMaterial({ color: "#1a1a1a" }));
  scr.position.set(screen.x, screen.y, screen.z + 10);
  scene.add(scr);
  if (typing) {
    const ink = new THREE.MeshBasicMaterial({ color: "#555555" });
    [0, 1, 2, 3].forEach((i) => {
      const wdt = (((f * 6 + i * 50) % 180) + 20) * 1.1;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(wdt, 14), ink);
      line.position.set(screen.x - 105 + wdt / 2, screen.y + 50 - i * 32, screen.z + 12);
      scene.add(line);
    });
  }

  // The figure, left standing beside the desk, head down, turned a little toward us.
  const guy = hooded({ pose: STAND, headDown: 12 });
  guy.position.set(chair.x - 520, 0, chair.z + 180);
  guy.rotation.y = -0.35;
  scene.add(guy);

  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(f, dur,
    [chair.x + 1400 * back, 1100 * back, chair.z + 1900 * back],
    [chair.x + 900 * back, 950 * back, chair.z + 1500 * back],
    [chair.x - 180, 280, chair.z - 120]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

// The robot is the one subject, so it gets the character's flat toon look.
import { toon } from "./kit.ts";
function toonish(g) {
  return toon(g);
}

