// @ts-nocheck: written by scripts/convert-3d.ts from the flat RateDial.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, bank, stone, toon, label3d, dolly, STAND, mix, k01, tall } from "./kit.ts";

// A big gauge marked in percent stands on a plinth outside the bank: the needle climbs from 3 to 7
// and the readout on the plinth follows, while the hooded figure watches it and points up as it rises.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The needle's climb lands on the hit word (or half way), springing a touch past and settling at 7.1.
  const end = Math.max(dur * 0.3, Math.min(dur * 0.85, hit ?? dur * 0.5));
  const start = Math.min(dur * 0.15, end - 20);
  const raw = k01(f, start, end);
  const k = Easing.out(Easing.back(1.4))(raw);
  const v = 3 + 4.1 * k;
  const settled = k01(f, end, end + 20);
  const quiver = Math.sin(f * 0.35) * 0.04 * settled;

  // The place: a dark plaza in front of the bank.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  scene.add(floor);
  const b = bank();
  b.position.set(0, 0, -3200);
  scene.add(b);

  // The plinth and the dial face: a half disc standing upright, facing the camera.
  const R = 650;
  const cy = 360;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1560, cy, 320), stone("#262626", "concrete", 2));
  plinth.position.set(0, cy / 2, 30);
  scene.add(plinth);
  const half = new THREE.Shape();
  half.moveTo(R, 0);
  half.absarc(0, 0, R, 0, Math.PI, false);
  half.lineTo(R, 0);
  const dial = new THREE.Mesh(new THREE.ExtrudeGeometry(half, { depth: 60, bevelEnabled: false }), stone("#1a1a1a", "metal"));
  dial.position.set(0, cy, -10);
  scene.add(dial);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 16, 10, 64, Math.PI), stone("#dddddd", "metal"));
  rim.position.set(0, cy, 50);
  scene.add(rim);
  const face = 55;

  // The high band from 7% to 10%.
  const band = new THREE.Mesh(new THREE.TorusGeometry(R - 60, 22, 8, 32, Math.PI * 0.3), stone("#555555", "metal"));
  band.position.set(0, cy, face);
  scene.add(band);

  // Eleven ticks, long ones at 0, 5 and 10.
  const ang = (val) => Math.PI - (val * Math.PI) / 10;
  for (let i = 0; i <= 10; i++) {
    const big = i % 5 === 0;
    const len = big ? 90 : 55;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(big ? 22 : 12, len, 14), stone(big ? "#dddddd" : "#bbbbbb", "metal"));
    const a = ang(i);
    const rr = R - 25 - len / 2;
    tick.position.set(Math.cos(a) * rr, cy + Math.sin(a) * rr, face + 4);
    tick.rotation.z = a - Math.PI / 2;
    scene.add(tick);
  }

  // The needle: the one bright thing, pivoting from the hub.
  const L = R - 90;
  const ng = new THREE.BoxGeometry(34, L, 24);
  ng.translate(0, L / 2, 0);
  const needle = new THREE.Mesh(ng, toon("#ffffff"));
  needle.position.set(0, cy, face + 20);
  needle.rotation.z = ang(v + quiver) - Math.PI / 2;
  scene.add(needle);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(48, 48, 40, 32), stone("#dddddd", "metal"));
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, cy, face + 30);
  scene.add(hub);

  // The readout on the plinth's front follows the needle.
  const read = label3d(`${v.toFixed(1)}%`, 210, "#ffffff");
  read.position.set(0, 80, 200);
  scene.add(read);

  // The hooded figure stands beside the gauge, looks up and raises an arm as the needle climbs.
  const point = { ...STAND, rs: 150, re: 165 };
  const guy = hooded({ pose: mix(STAND, point, k01(f, start, end) * (1 - 0.4 * settled)), headDown: -25 });
  guy.scale.setScalar(1.4);
  guy.position.set(-1000, 0, 330);
  guy.rotation.y = -0.45;
  scene.add(guy);

  // One slow glide in; the vertical canvas stands further back so the dial and the figure both fit.
  const back = tall(t) ? 1.75 : 1;
  const camera = dolly(f, dur, [-800, 950 * back, 3400 * back], [-250, 750 * back, 2750 * back], [-250, 480, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

