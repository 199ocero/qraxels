// @ts-nocheck: written by scripts/convert-3d.ts from the flat Countdown.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, label3d, dolly, run, mix, STAND, k01, tall, stone, toon } from "./kit.ts";

// 3, 2, 1, GO slamming in: a big start clock stands over the road, its ring filling once per beat while each
// number slams in; the hooded runner sinks into a crouch at the line and, on GO (the hit), sprints off along the road.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // The street, shifted so the road sits at the origin.
  const st = street();
  const road = st.userData.at.road;
  st.position.set(-road.x, 0, -road.z);
  scene.add(st);

  // Beats: 3, 2, 1 evenly up to GO, which lands on the hit; GO plays out by 90% of dur.
  const goAt = Math.max(dur * 0.3, Math.min(dur * 0.8, hit ?? dur * 0.5));
  const beat = goAt / 3;
  const k = f < goAt ? Math.min(2, Math.floor(f / beat)) : 3;
  const u = f < goAt ? (f / beat) % 1 : k01(f, goAt, dur * 0.9);
  const txt = ["3", "2", "1", "GO"][k];
  const sc = 1.6 - 0.6 * Math.min(1, u * 4);

  // The start clock: a dark ring on two posts, with a bright arc filling clockwise from the top.
  const cy = 900, R = 620;
  const metal = stone("#3a3a3a", "metal");
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 42, 16, 96), metal);
  ring.position.set(0, cy, 0);
  ring.castShadow = true;
  scene.add(ring);
  [-420, 420].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(70, 460, 70), metal);
    post.position.set(x, 230, 0);
    post.castShadow = true;
    scene.add(post);
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1100, 40, 220), stone("#262626"));
  base.position.set(0, 20, 0);
  base.castShadow = true;
  scene.add(base);

  const arcMat = toon("#ffffff");
  arcMat.side = THREE.DoubleSide;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 50, 16, 96, Math.max(0.001, u * Math.PI * 2)), arcMat);
  arc.position.set(0, cy, 30);
  arc.rotation.z = Math.PI / 2;
  arc.scale.x = -1;
  scene.add(arc);

  // The number slams in from toward the camera and settles inside the ring.
  const num = label3d(txt, txt === "GO" ? 520 : 640, "#ffffff");
  num.scale.multiplyScalar(sc);
  num.position.set(0, cy, 40 + (sc - 1) * 900);
  scene.add(num);

  // The start line painted on the road.
  const line = new THREE.Mesh(new THREE.BoxGeometry(60, 4, 700), stone("#777777"));
  line.position.set(-560, 2, 500);
  scene.add(line);

  // The runner: settles into a crouch over the first beat, a small breath each beat, then sprints on GO.
  const READY = { ...STAND, t: 40, ls: -40, le: -20, rs: 50, re: 80, lh: -25, lk: -50, rh: 45, rk: -10 };
  const settle = k01(f, 0, beat);
  const breath = f < goAt ? Math.sin((f / beat) * Math.PI * 2) * 0.08 : 0;
  const dist = 1500 * k01(f, goAt, dur * 0.95, { easing: (x) => x * x });
  const ph = f >= goAt ? (f - goAt) * 0.35 : 0;
  const pose = f < goAt ? mix(STAND, READY, Math.min(1, settle + breath)) : run(ph);
  const guy = hooded({ pose, headDown: f < goAt ? -10 : 0 });
  guy.scale.setScalar(1.25);
  guy.position.set(-700 + dist, 0, 500);
  scene.add(guy);

  // One slow glide in toward the clock; the tall canvas stands further back and higher.
  const b = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [800, 750 * b, 3900 * b], [350, 650 * b, 3100 * b], [0, 700, 200]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

