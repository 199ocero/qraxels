// @ts-nocheck: written by scripts/convert-3d.ts from the flat Cards.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, room, dolly, toon, stone, mix, STAND, k01, tall } from "./kit.ts";

// A house of cards wobbles and collapses: in the living room, a tall house of cards stands on the coffee table
// beside the hooded figure; it sways harder and harder, then on the hit it falls apart across the table
// and the figure flinches back. The camera glides slowly in from the room.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const home = room();
  scene.add(home);
  const { table } = home.userData.at;

  // The same beats as the flat picture: a growing wobble, then a falling collapse (ease-in) on the hit.
  const at = hit ?? dur * 0.45;
  const u = k01(f, at, at + dur * 0.3);
  const fall = u * u;
  const wob = f < at ? Math.sin(f / 3) * 2.2 * (f / at) : 0;

  // Card sizes: big enough to be the subject next to the ~480-tall figure.
  const levels = 4, ch = 160, cw = 100, sp = 130, th = 7, dep = 110;
  const lean = Math.atan(cw / 2 / ch);
  const len = Math.hypot(ch, cw / 2);
  const cardMat = stone("#dddddd", "concrete");
  const flatMat = stone("#bbbbbb", "concrete");
  const topMat = toon("#ffffff");
  const box = (w, h, d, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // The whole house sways about its base on the table.
  const house = new THREE.Group();
  house.position.set(table.x, table.y, table.z);
  house.rotation.z = (wob * Math.PI) / 180;
  scene.add(house);

  for (let l = 0; l < levels; l++) {
    const n = levels - l;
    for (let c = 0; c < n; c++) {
      const x = (c - (n - 1) / 2) * sp;
      const y = l * (ch + th);
      const seed = l * 5 + c;
      const dx = fall * ((seed % 5) - 2) * 80;
      const dz = fall * (((seed * 37) % 5) - 2) * 45;
      const dy = fall * y;
      const r = fall * ((seed % 2 ? 1 : -1) * (60 + (seed % 3) * 20));
      // Each A-frame (and the flat card it carries) pivots about its middle as it falls.
      const unit = new THREE.Group();
      unit.position.set(x + dx, y + ch / 2 - dy, dz);
      unit.rotation.z = (r * Math.PI) / 180;
      unit.rotation.y = fall * (((seed * 13) % 7) - 3) * 0.15;
      const mat = l === levels - 1 ? topMat : cardMat;
      const left = box(th, len, dep, mat);
      left.position.set(-cw / 4, 0, 0);
      left.rotation.z = -lean;
      const right = box(th, len, dep, mat);
      right.position.set(cw / 4, 0, 0);
      right.rotation.z = lean;
      unit.add(left, right);
      if (l < levels - 1 && c < n - 1) {
        const flat = box(sp + 10, th, dep, flatMat);
        flat.position.set(sp / 2, ch / 2 + th / 2, 0);
        unit.add(flat);
      }
      house.add(unit);
    }
  }

  // The figure stands beside the table, watching the house; on the collapse it flinches back, hands up.
  const flinch = k01(f, at, at + 14);
  const settle = k01(f, at + dur * 0.3, at + dur * 0.42);
  const reach = { ...STAND, t: 8, rs: 55, re: 75 };
  const recoil = { ...STAND, t: -14, ls: 45, le: 110, rs: 45, re: 110 };
  const down = { ...STAND, t: 6, ls: 10, le: 15, rs: 10, re: 15 };
  const pose = flinch < 1 ? mix(reach, recoil, flinch) : mix(recoil, down, settle);
  const guy = hooded({ pose, headDown: 10 + 20 * settle - 15 * flinch * (1 - settle) });
  guy.position.set(table.x - 520 - flinch * 40, 0, table.z + 60);
  scene.add(guy);

  // One slow glide in; the tall canvas stands further back and higher so the house and the figure both fit.
  const back = tall(t) ? 1.5 : 1;
  const camera = dolly(
    f, dur,
    [table.x + 500, 850 * back, table.z + 2300 * back],
    [table.x + 200, 720 * back, table.z + 1800 * back],
    [table.x - 180, 380, table.z],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

