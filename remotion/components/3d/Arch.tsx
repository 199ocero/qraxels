// @ts-nocheck: written by scripts/convert-3d.ts from the flat Arch.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, mix, STAND, k01, tickAt, tall } from "./kit.ts";

// Wedge stones go onto a wooden frame one by one, the keystone drops in, the frame comes out, and the arch holds.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const at = hit ?? dur * 0.5;
  const R = 440, T3 = 170, PH = 520, D = 320, N = 9;
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // The building site: a stone yard floor, spare cut blocks lying in the haze.
  const floor = add(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1;
    const b = add(new THREE.BoxGeometry(220, 120, 160), stone("#555555"), side * (1100 + ((i * 97) % 500)), 60, -600 - ((i * 211) % 1400));
    b.rotation.y = ((i * 37) % 90) * (Math.PI / 180);
  }

  // The two piers with their caps.
  const pierMat = stone("#555555");
  [-1, 1].forEach((d) => {
    add(new THREE.BoxGeometry(T3, PH, D), pierMat, d * (R + T3 / 2), PH / 2, 0);
    add(new THREE.BoxGeometry(T3 + 40, 30, D + 40), pierMat, d * (R + T3 / 2), PH - 15, 0);
  });

  // One wedge stone (voussoir) of the arch.
  const wedge = (i, dy, mat) => {
    const g = 0.006, a0 = Math.PI - (i * Math.PI) / N - g, a1 = Math.PI - ((i + 1) * Math.PI) / N + g, Ro = R + T3;
    const s = new THREE.Shape();
    s.moveTo(R * Math.cos(a0), R * Math.sin(a0));
    s.absarc(0, 0, R, a0, a1, true);
    s.lineTo(Ro * Math.cos(a1), Ro * Math.sin(a1));
    s.absarc(0, 0, Ro, a1, a0, false);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false, curveSegments: 6 });
    geo.translate(0, 0, -D / 2);
    return add(geo, mat, 0, PH + dy, 0);
  };

  // Both sides at once, toward the top; each stone is lowered onto the frame.
  const order = [0, 8, 1, 7, 2, 6, 3, 5];
  const blockMat = stone("#999999");
  order.forEach((i, j) => {
    const t0 = tickAt(j, order.length, at * 0.9);
    if (f < t0) return;
    const k = k01(f, t0, t0 + 10, { easing: Easing.out(Easing.quad) });
    wedge(i, (1 - k) * 900, blockMat);
  });

  // The keystone hangs on its rope from the start, is lowered in on the hit, then the rope lifts away.
  const key = k01(f, at - 24, at, { easing: Easing.inOut(Easing.quad) });
  const sway = (1 - key) * Math.sin(f * 0.08) * 0.03;
  const ks = wedge(4, (1 - key) * 380, toon("#ffffff"));
  ks.rotation.z = sway;
  const ropeUp = k01(f, at + 4, at + 20) * 1800;
  add(new THREE.CylinderGeometry(6, 6, 2600, 6), stone("#777777", "metal"), 0, PH + R + T3 + (1 - key) * 380 + 1300 + ropeUp, 0);

  // The wooden centering: beam, posts, two curved ribs, struts. Lowered, then pulled out the back.
  const drop = k01(f, at + 8, at + 8 + dur * 0.06, { easing: Easing.inOut(Easing.quad) });
  const pull = k01(f, at + 8 + dur * 0.06, at + dur * 0.2, { easing: Easing.in(Easing.quad) });
  if (pull < 1) {
    const cg = new THREE.Group();
    cg.position.set(0, -drop * 50, -pull * 1000);
    scene.add(cg);
    const wood = stone("#bbbbbb", "wood").clone();
    wood.transparent = pull > 0;
    wood.opacity = 1 - pull;
    add(new THREE.BoxGeometry(2 * R - 20, 30, D * 0.8), wood, 0, PH - 15, 0, cg);
    [-100, 100].forEach((z) => {
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(28, PH - 30, 28), wood, -R + 60 + (i * (2 * R - 120)) / 4, (PH - 30) / 2, z, cg);
      add(new THREE.TorusGeometry(R - 18, 14, 8, 40, Math.PI), wood, 0, PH, z, cg);
      [45, 90, 135].forEach((deg) => {
        const a = (deg * Math.PI) / 180, L = R - 30;
        const st = add(new THREE.BoxGeometry(20, L, 20), wood, (Math.cos(a) * L) / 2, PH + (Math.sin(a) * L) / 2, z, cg);
        st.rotation.z = a - Math.PI / 2;
      });
    });
  }

  // The builder guides the stones in, looks up at the keystone, then walks under the finished arch.
  const sc = 1.1, start = [600, 600], end = [0, -700];
  const dx = end[0] - start[0], dz = end[1] - start[1], L = Math.hypot(dx, dz);
  const ws = at + dur * 0.2;
  const ph = Math.max(0, f - ws) * 0.12;
  const dist = Math.min(walkRate() * sc * ph, L);
  const walking = f > ws && dist < L;
  const guide = { ...STAND, ls: 115, le: 140, rs: 100, re: 125 };
  const pose = walking ? walk(ph) : f < at ? mix(STAND, guide, 0.5 + 0.5 * Math.sin(f * 0.15)) : STAND;
  const guy = hooded({ pose, headDown: walking || dist >= L ? 0 : -25 });
  guy.scale.setScalar(sc);
  guy.position.set(start[0] + (dx * dist) / L, 0, start[1] + (dz * dist) / L);
  guy.rotation.y = f > ws ? Math.atan2(-dz, dx) : Math.atan2(start[1], -start[0]);
  scene.add(guy);

  // A slow glide across the front; the tall canvas stands further back.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [1000, 750 * back, 3200 * back], [-600, 650 * back, 2800 * back], [0, 560, 0], 38);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

