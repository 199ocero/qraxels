// @ts-nocheck: written by scripts/convert-3d.ts from the flat Pulley.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// A block and tackle: ropes over four pulleys, so one person lifts a heavy stone. On a quarry floor a timber gantry
// carries two pulleys; two more hang in the lower block over the stone. The worker hauls hand over hand on the free end,
// the rope runs down through their hands, and the bright stone rises off the ground on its four strands. The lift ends
// at 85% of the scene, as in the original. The camera glides slowly in and round the gantry.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const mk = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Quarry floor and a half-built wall of blocks behind, so it's a place.
  const floor = mk(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 8), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  const block = stone("#555555", "concrete", 1);
  for (let i = 0; i < 9; i++) {
    const rows = 1 + ((i * 7) % 3);
    for (let r = 0; r < rows; r++) mk(new THREE.BoxGeometry(560, 300, 400), block, -2400 + i * 600 + (r % 2) * 120, 150 + r * 310, -1700 - ((i * 97) % 200));
  }
  mk(new THREE.BoxGeometry(500, 340, 420), block, 1500, 170, 500);

  // The timber gantry: two posts, braces and the beam.
  const wood = stone("#555555", "wood", 2);
  const beamY = 1720;
  [-900, 900].forEach((x) => {
    mk(new THREE.BoxGeometry(90, beamY, 90), wood, x, beamY / 2, 0);
    const brace = mk(new THREE.BoxGeometry(60, 560, 60), wood, x - Math.sign(x) * -0 + (x < 0 ? 170 : -170), beamY - 200, 0);
    brace.rotation.z = x < 0 ? Math.PI / 4 : -Math.PI / 4;
  });
  mk(new THREE.BoxGeometry(2000, 110, 120), wood, 0, beamY, 0);

  // Pulleys: a dark disc with a light rim, wheel in the x-y plane.
  const rimMat = stone("#bbbbbb", "metal", 1);
  const discMat = stone("#262626", "metal", 1);
  const R = 50;
  const pulley = (x, y) => {
    mk(new THREE.TorusGeometry(R, 12, 10, 28), rimMat, x, y, 0);
    const d = mk(new THREE.CylinderGeometry(R, R, 26, 28), discMat, x, y, 0);
    d.rotation.x = Math.PI / 2;
  };
  const rope = (x, y1, y2) => mk(new THREE.CylinderGeometry(8, 8, Math.abs(y1 - y2), 8), stone("#dddddd", "fabric", 1), x, (y1 + y2) / 2, 0);

  const k = k01(f, 0, dur * 0.85);
  const upY = 1590;
  const lowY = 570 + k * 580;
  const U = [-200, 0];
  const L = [-100, 100];
  U.forEach((x) => { pulley(x, upY); mk(new THREE.BoxGeometry(24, beamY - upY, 60), discMat, x, (beamY + upY) / 2, 0); });
  L.forEach((x) => pulley(x, lowY));
  mk(new THREE.BoxGeometry(300, 30, 50), discMat, 0, lowY - R - 20, 0);

  // Four strands hold the lower block; the fifth, the fall line, runs down to the worker's hands.
  const handY = 330;
  rope(-250, upY, handY);
  rope(-150, upY, lowY);
  rope(-50, lowY, upY);
  rope(50, upY, lowY);
  rope(150, lowY, beamY - 55);
  // Marks on the fall line run downward: the rope is being pulled, four times as far as the stone rises.
  const pulled = k * 580 * 4 + f * 0.5;
  for (let i = 0; i < 4; i++) mk(new THREE.BoxGeometry(26, 28, 26), discMat, -250, 1520 - ((i * 290 + pulled) % 1100), 0);
  // The hauled rope piles up behind the worker.
  const coil = mk(new THREE.TorusGeometry(70 + k * 50, 14, 8, 24), stone("#bbbbbb", "fabric", 1), -720, 16, 120);
  coil.rotation.x = Math.PI / 2;

  // Hook and the stone: the one bright thing.
  const hookTop = lowY - R - 35;
  rope(0, hookTop, hookTop - 120);
  const sw = Math.sin(f / 20) * 0.04 * k;
  const st = mk(new THREE.BoxGeometry(620, 400, 420), toon("#dddddd"), 0, hookTop - 120 - 200, 0);
  st.rotation.y = sw;

  // The worker leans back and hauls hand over hand.
  const h = Math.abs(Math.sin(f / 6));
  const guy = hooded({ pose: { ...STAND, t: -10 - 8 * h, rs: 150 - 40 * h, re: 170, ls: 120 + 25 * (1 - h), le: 160 }, headDown: -20 });
  guy.scale.setScalar(1.15);
  guy.position.set(-470, 0, 60);
  scene.add(guy);

  // One slow glide; the vertical Short stands a little further back, centred on the gantry.
  const tl = tall(t);
  const b = tl ? 1.15 : 1;
  const camera = dolly(
    f, dur,
    [-1300 * b, 950, 3900 * b],
    [-500 * b, 1050, 3300 * b],
    [-120, tl ? 820 : 780, 0],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

