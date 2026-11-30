// @ts-nocheck: written by scripts/convert-3d.ts from the flat Tomb.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, k01, cyc, tall, STAND } from "./kit.ts";

// Inside a tomb: the hooded figure pushes the stone lid off the sarcophagus, it slides away and tips, light spills
// out of the open coffin and dust rises, while daylight falls in through a high opening in the wall.
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const at = hit ?? dur * 0.5;
  const open = k01(f, at * 0.4, at);
  const scene = new THREE.Scene();

  // The chamber: dark floor, back wall and a side wall, built from stone.
  scene.add(box(5000, 20, 4000, stone("#262626", "concrete", 8), 0, -10, 0));
  scene.add(box(5000, 2200, 120, stone("#3a3a3a", "concrete", 6), 0, 1100, -1000));
  scene.add(box(120, 2200, 4000, stone("#2a2a2a", "concrete", 6), -2100, 1100, 0));
  for (let i = 0; i < 4; i++) scene.add(box(160, 2200, 160, stone("#3a3a3a"), -1500 + i * 1000, 1100, -900));

  // A high opening in the back wall, and the shaft of daylight from it onto the sarcophagus.
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(380, 560), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  sky.position.set(-1100, 1550, -935);
  scene.add(sky);
  const a = new THREE.Vector3(-1100, 1550, -930);
  const b = new THREE.Vector3(150, 0, 200);
  const dir = b.clone().sub(a);
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(380, dir.length(), 220),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.07 + 0.07 * open, depthWrite: false }),
  );
  beam.position.copy(a.clone().add(b).multiplyScalar(0.5));
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  beam.castShadow = false;
  scene.add(beam);

  // The sarcophagus: a long stone chest with five raised panels on its front.
  const W = 1100, H = 380, Dp = 560;
  scene.add(box(W, H, Dp, stone("#555555"), 0, H / 2, 0));
  scene.add(box(W + 60, 40, Dp + 60, stone("#3a3a3a"), 0, 20, 0));
  for (let i = 0; i < 5; i++) scene.add(box(130, 220, 20, stone("#777777"), -400 + i * 200, H / 2, Dp / 2 + 10));

  // Light from inside the open coffin, growing as the gap opens.
  if (open > 0.15) {
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(W - 120, 8, Dp - 120),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: Math.min(1, (open - 0.15) * 1.5) }),
    );
    glow.position.set(0, H + 2, 0);
    scene.add(glow);
  }

  // The lid: the one thing that changes. It slides toward +x, lifts a little, then tips over the far end.
  const lid = box(W + 80, 80, Dp + 60, toon("#bbbbbb"), 0, 0, 0);
  lid.position.set(open * 820, H + 40 + Math.sin(open * Math.PI) * 30 - k01(open, 0.7, 1) * 60, 0);
  lid.rotation.z = -k01(open, 0.55, 1) * 0.16;
  scene.add(lid);

  // Dust: drifting in the shaft the whole time, and rising out of the open coffin once it's open.
  const dustMat = new THREE.MeshBasicMaterial({ color: "#dddddd", transparent: true, opacity: 0.6 });
  for (let i = 0; i < 8; i++) {
    const u = cyc(f, 120, i * 15);
    const pt = a.clone().lerp(b, 0.2 + ((i * 37) % 70) / 100);
    const d = new THREE.Mesh(new THREE.SphereGeometry(9, 8, 8), dustMat);
    d.position.set(pt.x + Math.sin((u + i) * 6.3) * 80, pt.y + u * 120, pt.z);
    scene.add(d);
  }
  if (open > 0.5) {
    for (let i = 0; i < 10; i++) {
      const u = cyc(f, 50, i * 5);
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(12, 8, 8),
        new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7 * (1 - u) * k01(open, 0.5, 0.8) }),
      );
      m.position.set(-420 + ((i * 97) % 840), H + 20 + u * 420, -180 + ((i * 61) % 360));
      scene.add(m);
    }
  }

  // The figure at the near end, arms out on the lid, leaning in and taking a short step as it pushes.
  const guy = hooded({ pose: { ...STAND, rs: 80, re: 80, ls: 75, le: 80, t: 15 + 10 * Math.sin(open * Math.PI) } });
  guy.scale.setScalar(1.3);
  guy.position.set(-W / 2 - 230 + open * 120, 0, 120);
  scene.add(guy);

  // A slow glide in from the doorway side; the vertical canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-900, 1100 * back, 2700 * back], [-300, 950 * back, 2100 * back], [100, 420, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

