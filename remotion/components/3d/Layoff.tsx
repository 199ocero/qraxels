// @ts-nocheck: written by scripts/convert-3d.ts from the flat Layoff.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, office, label3d, dolly, walk, walkRate, k01, tall } from "./kit.ts";

// The figure walks out of the office carrying a box of their things; behind them a screen marked AI lights up.
// Office set: the worker crosses in front of the desks toward an open doorway, box in hands; a big screen on a stand
// behind the desks is dark, then lights up white on the hit; the camera glides alongside.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const set = office();
  scene.add(set);
  const { desk, chair } = set.userData.at;
  const stone = (g, kind = "concrete") => new THREE.MeshStandardMaterial({ color: g, roughness: 0.9 });
  const mat = (g, kind) => (typeof globalThis !== "undefined" && set.userData.stone ? set.userData.stone(g, kind) : stone(g, kind));
  const add = (geo, m, x, y, z, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // The walk: phase f * 0.1 at amp 0.7, feet planted by walkRate; the door waits where the walk ends.
  const sc = tall(t) ? 1.15 : 1;
  const ph = f * 0.1;
  const step = walkRate(0.7) * sc;
  const len = step * dur * 0.1;
  const gx0 = desk.x - 700;
  const gz = chair.z + 450;
  const gx = gx0 + step * ph;
  const guy = hooded({ pose: walk(ph, 0.7), hands: [[70, -40], [95, -40]] });
  guy.scale.setScalar(sc);
  guy.position.set(gx, 0, gz);
  scene.add(guy);

  // The box of their things, held in front of the hips, a lamp neck and a plant stem poking out.
  const card = mat("#999999", "fabric");
  const bx = gx + 115 * sc;
  const by = 225 * sc;
  add(new THREE.BoxGeometry(130 * sc, 100 * sc, 120 * sc), card, bx, by, gz);
  add(new THREE.BoxGeometry(6 * sc, 4 * sc, 122 * sc), mat("#555555"), bx, by + 51 * sc, gz);
  add(new THREE.CylinderGeometry(6 * sc, 6 * sc, 70 * sc, 8), mat("#bbbbbb", "metal"), bx - 30 * sc, by + 80 * sc, gz - 20 * sc);
  add(new THREE.CylinderGeometry(6 * sc, 6 * sc, 60 * sc, 8), mat("#777777"), bx + 25 * sc, by + 75 * sc, gz + 20 * sc, 0, -0.45);
  add(new THREE.SphereGeometry(18 * sc, 10, 8), mat("#777777"), bx + 40 * sc, by + 105 * sc, gz + 20 * sc);

  // The big AI screen on a stand behind the desks: dark, then it lights up on the hit.
  const at = hit ?? dur * 0.5;
  const on = k01(f, at - 15, at + 10);
  const sx = gx0 + 520;
  const sz = desk.z - 350;
  const sy = 640;
  add(new THREE.CylinderGeometry(22, 22, sy - 160, 12), mat("#555555", "metal"), sx, (sy - 160) / 2, sz);
  add(new THREE.CylinderGeometry(140, 160, 20, 24), mat("#3a3a3a", "metal"), sx, 10, sz);
  add(new THREE.BoxGeometry(760, 470, 40), mat("#262626", "metal"), sx, sy, sz);
  const v = 0.1 + 0.9 * on;
  const panel = add(new THREE.PlaneGeometry(700, 410), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v) }), sx, sy, sz + 21);
  panel.castShadow = false;
  const swell = 1 + 0.04 * Math.sin(Math.PI * k01(f, at - 5, at + 25));
  panel.scale.set(swell, swell, 1);
  const ai = label3d("AI", 220, on > 0.5 ? "#1a1a1a" : "#3a3a3a");
  ai.position.set(sx, sy - 100, sz + 26);
  scene.add(ai);

  // The way out: an open doorway at the end of the walk.
  const dx = gx0 + len + 330 * sc;
  const frame = mat("#555555", "wood");
  add(new THREE.BoxGeometry(40, 640, 60), frame, dx - 190, 320, gz - 260);
  add(new THREE.BoxGeometry(40, 640, 60), frame, dx + 190, 320, gz - 260);
  add(new THREE.BoxGeometry(420, 40, 60), frame, dx, 640, gz - 260);
  add(new THREE.BoxGeometry(340, 600, 10), mat("#1a1a1a"), dx, 300, gz - 285);
  add(new THREE.BoxGeometry(30, 600, 340), mat("#3a3a3a", "wood"), dx + 175, 300, gz - 85, 0, 0);

  // One slow glide alongside, keeping the screen and the walker in frame; the Short stands further back and higher.
  const back = tall(t) ? 1.5 : 1;
  const mid = (sx + gx0 + len * 0.5) / 2;
  const camera = dolly(
    f,
    dur,
    [mid - 700, 900 * back, gz + 2500 * back],
    [mid + 300, 780 * back, gz + 2100 * back],
    [mid + 100, 330, (gz + sz) / 2 + 150],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

