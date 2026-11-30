// @ts-nocheck: written by scripts/convert-3d.ts from the flat Shield.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, cyc, tall } from "./kit.ts";

// Arrows rain on a raised shield and bounce off; on the hit word a full volley strikes and the shield jolts back.
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = v(0, 1, 0);

function mesh(geo, mat, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

// One arrow, tip at the origin, pointing +y.
function arrow() {
  const g = new THREE.Group();
  const shaft = mesh(new THREE.CylinderGeometry(6, 6, 230, 8), stone("#bbbbbb", "wood"));
  shaft.position.y = -155;
  const head = mesh(new THREE.ConeGeometry(16, 44, 10), stone("#dddddd", "metal"));
  head.position.y = -22;
  g.add(shaft, head);
  for (const r of [0, Math.PI / 2]) {
    const fl = mesh(new THREE.BoxGeometry(4, 50, 34), stone("#999999", "fabric"));
    fl.position.y = -245;
    fl.rotation.y = r;
    g.add(fl);
  }
  return g;
}

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const hitF = hit ?? dur * 0.5;
  const bump = k01(f, hitF - 3, hitF) * (1 - k01(f, hitF, hitF + 18));

  // A walled stone yard.
  const floor = mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10), false);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  for (let i = 0; i < 9; i++) {
    const h = 500 + ((i * 97) % 3) * 120;
    const wall = mesh(new THREE.BoxGeometry(560, h, 260), stone(i % 2 ? "#555555" : "#3a3a3a"));
    wall.position.set(-2200 + i * 580, h / 2, -1500 - ((i * 53) % 4) * 40);
    scene.add(wall);
  }

  // The defender, braced, shield arm forward; pushed back a step by the volley.
  const back = -50 * bump;
  const guy = hooded({ pose: { ...STAND, t: 10 + 12 * bump, rs: 80, re: 80, ls: 60, le: 70, lh: -20, lk: -10, rh: 25, rk: 10 } });
  guy.position.set(back, 0, 0);
  scene.add(guy);

  // The shield: a tall kite, the one bright toon thing.
  const sh = new THREE.Shape();
  sh.moveTo(0, 170);
  sh.quadraticCurveTo(120, 170, 120, 115);
  sh.lineTo(120, -10);
  sh.quadraticCurveTo(120, -120, 0, -200);
  sh.quadraticCurveTo(-120, -120, -120, -10);
  sh.lineTo(-120, 115);
  sh.quadraticCurveTo(-120, 170, 0, 170);
  const shield = new THREE.Group();
  const face = mesh(new THREE.ExtrudeGeometry(sh, { depth: 22, bevelEnabled: true, bevelSize: 6, bevelThickness: 6, bevelSegments: 2 }), toon("#dddddd"));
  const boss = mesh(new THREE.SphereGeometry(34, 16, 12), stone("#777777", "metal"));
  boss.position.z = 30;
  shield.add(face, boss);
  shield.rotation.y = Math.PI / 2;
  shield.rotation.x = -0.12 * bump;
  shield.position.set(165 + back, 270, 0);
  scene.add(shield);

  // An arrow at progress u (0..0.5 flying in, 0.5..1 bouncing off and falling).
  const fire = (i, u, key) => {
    const start = v(2300, 1700, -260 + ((i * 97) % 5) * 110);
    const imp = v(200 + back, 190 + (i % 3) * 65, -70 + ((i * 41) % 5) * 35);
    const a = arrow();
    let q = new THREE.Quaternion().setFromUnitVectors(UP, imp.clone().sub(start).normalize());
    if (u < 0.5) {
      const k = u / 0.5;
      a.position.copy(start.clone().lerp(imp, k));
      a.position.y += Math.sin(k * Math.PI) * 160;
    } else {
      const b = u - 0.5;
      const y = imp.y + 700 * b - 3600 * b * b;
      a.position.set(imp.x + 1100 * b, Math.max(10, y), imp.z + (i % 2 ? 1 : -1) * 260 * b);
      if (y <= 10) q = new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), -Math.PI / 2);
      else q.multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), b * 16));
      a.scale.setScalar(1 - k01(u, 0.9, 1));
      // Sparks fly off the shield face at the strike.
      const sp = k01(u, 0.5, 0.62);
      if (sp < 1) {
        for (let j = 0; j < 6; j++) {
          const ang = (j * Math.PI * 2) / 6 + i;
          const l = 40 + 90 * sp;
          const s = new THREE.Mesh(new THREE.BoxGeometry(6, 50 * (1 - sp) + 6, 6), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
          s.position.set(imp.x + 15, imp.y + Math.cos(ang) * l, imp.z + Math.sin(ang) * l);
          s.rotation.x = -ang;
          scene.add(s);
        }
      }
    }
    a.quaternion.copy(q);
    a.name = key;
    scene.add(a);
  };

  // The steady rain, stopping near the end.
  for (let i = 0; i < 6; i++) {
    const u = cyc(f, 24, i * 4);
    if (f - u * 24 < dur * 0.85) fire(i, u, `r${i}`);
  }
  // The volley that lands on the hit.
  for (let i = 0; i < 5; i++) {
    const u = (f - (hitF - 12) + i) / 24;
    if (u >= 0 && u < 1) fire(i + 7, u, `v${i}`);
  }

  // One slow glide across the yard; the tall canvas stands further back and higher.
  const bk = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-700, 650 * bk, 2500 * bk], [300, 750 * bk, 2200 * bk], [450, 380, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

