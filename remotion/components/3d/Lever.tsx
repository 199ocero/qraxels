// @ts-nocheck: written by scripts/convert-3d.ts from the flat Lever.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, mix, STAND, k01, tall } from "./kit.ts";

// A long lever over a fulcrum: one person lifts a stone many times their weight.
// In a quiet quarry yard the hooded worker leans on the long end of a bright beam; the short end, under a huge block,
// rises as the beam tips, the block fully up on the hit; the camera glides slowly along the lever.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const mesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // The quarry yard: a dark floor and a few rough blocks scattered into the haze.
  const floor = mesh(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  for (let i = 0; i < 7; i++) {
    const sz = 220 + ((i * 97) % 260);
    const b = mesh(new THREE.BoxGeometry(sz, sz * 0.8, sz), stone(i % 2 ? "#262626" : "#3a3a3a"), -2200 + i * 820, sz * 0.4, -1400 - ((i * 131) % 1200));
    b.rotation.y = ((i * 53) % 90) * (Math.PI / 180);
    scene.add(b);
  }

  // Timing: the lift finishes on the hit, then the beam breathes a little under the load.
  const H = 280;
  const hf = hit ?? dur * 0.5;
  const k = k01(f, dur * 0.08, Math.min(hf, dur * 0.88));
  const after = k01(f, hf, hf + 20);
  const ang = (7 - 12 * k + after * 1.0 * Math.sin((f - hf) / 22)) * (Math.PI / 180);

  // The fulcrum: a stone wedge.
  const tri = new THREE.Shape();
  tri.moveTo(-190, 0);
  tri.lineTo(190, 0);
  tri.lineTo(0, H);
  tri.closePath();
  const wedge = mesh(new THREE.ExtrudeGeometry(tri, { depth: 320, bevelEnabled: false }), stone("#555555"), 0, 0, -160);
  scene.add(wedge);

  // The lever: short arm toward -x (under the block), long arm toward +x (the worker). The beam is the one bright thing.
  const lever = new THREE.Group();
  lever.position.set(0, H, 0);
  lever.rotation.z = ang;
  lever.add(mesh(new THREE.BoxGeometry(2300, 64, 130), toon("#dddddd"), 400, 32, 0));
  const block = mesh(new THREE.BoxGeometry(520, 520, 520), stone("#555555", "concrete", 2), -470, 64 + 260, 0);
  lever.add(block);
  const cap = mesh(new THREE.BoxGeometry(540, 40, 540), stone("#777777"), -470, 64 + 530, 0);
  cap.rotation.y = 0.04;
  lever.add(cap);
  scene.add(lever);

  // The worker at the long end, leaning harder as the beam goes down, facing -x toward the fulcrum.
  const sc = 1.4;
  const longX = Math.cos(ang) * 1540;
  const pose = mix(
    { ...STAND, t: 12, ls: 125, le: 140, rs: 130, re: 145 },
    { ...STAND, t: 38, ls: 80, le: 70, rs: 85, re: 75, lh: -10, lk: -5, rh: 15, rk: 5 },
    k
  );
  const guy = hooded({ pose, headDown: 10 });
  guy.scale.setScalar(sc);
  guy.position.set(longX + 190, 0, 60);
  guy.rotation.y = Math.PI;
  scene.add(guy);

  // The two arm lengths, standing on the ground in front of the lever.
  const short = label3d("SHORT", 110, "#777777");
  short.position.set(-260, 70, 420);
  scene.add(short);
  const long = label3d("LONG", 110, "#bbbbbb");
  long.position.set(800, 70, 420);
  scene.add(long);

  // One slow glide along the lever; the vertical canvas stands further back and higher.
  const back = tall(t) ? 1.75 : 1;
  const camera = dolly(
    f,
    dur,
    [-500, 950 * back, 3900 * back],
    [350, 800 * back, 3300 * back],
    [420, tall(t) ? 520 : 380, 0]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

