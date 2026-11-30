// @ts-nocheck: written by scripts/convert-3d.ts from the flat Start.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, run, mix, k01, tall, font, stage } from "./kit.ts";

// Crouched in the starting blocks; the gun fires, you explode out.
// A grey running track in haze: READY, then SET (hips rise), then on the hit the starter's pistol flashes BANG
// and the runner bursts out of the blocks, the camera sliding along beside them.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const s = stage(t);
  const at = hit ?? dur * 0.5;
  const go2 = f >= at;
  const since = Math.max(0, f - at);
  const scene = new THREE.Scene();

  // The track: a long dark floor, lane lines running along x, a white start line.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(14000, 20, 4000), stone("#262626", "asphalt", 16));
  floor.position.set(2500, -10, 0);
  floor.receiveShadow = true;
  scene.add(floor);
  const lineMat = stone("#999999", "concrete", 4);
  [-900, -300, 300, 900].forEach((z) => {
    const ln = new THREE.Mesh(new THREE.BoxGeometry(14000, 4, 22), lineMat);
    ln.position.set(2500, 2, z);
    scene.add(ln);
  });
  const start = new THREE.Mesh(new THREE.BoxGeometry(30, 4, 1800), stone("#dddddd"));
  start.position.set(-1250, 3, 0);
  scene.add(start);
  // Stands far behind the track, for depth.
  for (let i = 0; i < 6; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(1800, 260 + i * 160, 300), stone("#3a3a3a", "concrete", 4));
    st.position.set(2500, (260 + i * 160) / 2, -1500 - i * 300);
    scene.add(st);
  }

  // Starting blocks behind the runner's feet: two wedges on a rail.
  const blockMat = stone("#777777", "metal", 2);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(360, 20, 40), blockMat);
  rail.position.set(-1530, 10, 0);
  scene.add(rail);
  [[-1620, 70, -60], [-1470, 55, 60]].forEach(([x, h, z]) => {
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(30, h * 2, 110), blockMat);
    wedge.position.set(x, h * 0.7, z);
    wedge.rotation.z = 0.7;
    wedge.castShadow = true;
    scene.add(wedge);
  });

  // The runner: READY crouch, hips rise on SET, then a sprint that keeps accelerating.
  const READY = { t: 70, ls: 95, le: 95, rs: 95, re: 95, lh: 70, lk: -50, rh: 100, rk: -20 };
  const SETP = { t: 78, ls: 100, le: 100, rs: 100, re: 100, lh: 85, lk: -25, rh: 115, rk: 5 };
  const rise = k01(f, at * 0.5, at * 0.5 + 12);
  const dx = since ** 1.5 * 5;
  const ph = dx / 55 + since * 0.15;
  const k = 1.25;
  const guy = hooded({ pose: go2 ? mix(SETP, run(ph), k01(f, at, at + 4)) : mix(READY, SETP, rise) });
  guy.scale.setScalar(k);
  guy.position.set(-1500 + dx, 0, 0);
  scene.add(guy);

  // The starter's pistol on a post beside the line: the one thing the line is about.
  const gx = -700, gy = 620, gz = -650;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, gy, 12), stone("#555555", "metal"));
  post.position.set(gx, gy / 2, gz);
  post.castShadow = true;
  scene.add(post);
  const kick = go2 ? Math.max(0, 1 - since / 10) : 0;
  const gun = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(150, 40, 40), toon("#dddddd"));
  barrel.position.set(40, 30, 0);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(40, 90, 36), toon("#dddddd"));
  grip.position.set(-10, -20, 0);
  grip.rotation.z = -0.3;
  gun.add(barrel, grip);
  gun.position.set(gx, gy + 40, gz);
  gun.rotation.z = Math.PI / 2 - 0.2 + kick * 0.5; // pointing up at the sky, recoils on the shot
  scene.add(gun);

  // BANG: a flash and rays bursting from the muzzle for a moment.
  if (go2 && since < 10) {
    const mx = gx - 20, my = gy + 230;
    const flashMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const flash = new THREE.Mesh(new THREE.SphereGeometry(40 + since * 8, 16, 12), flashMat);
    flash.position.set(mx, my, gz);
    scene.add(flash);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI * 2) / 10;
      const r = 110 + since * 25;
      const ray = new THREE.Mesh(new THREE.BoxGeometry(90, 14, 14), flashMat);
      ray.position.set(mx + Math.cos(a) * r, my + Math.sin(a) * r, gz);
      ray.rotation.z = a;
      scene.add(ray);
    }
    const bang = label3d("BANG", 220, "#ffffff");
    bang.position.set(mx + 250, my + 200, gz);
    scene.add(bang);
  }

  // Camera beside the track: a slow push in while they wait, then it slides after the runner.
  const back = tall(t) ? 1.6 : 1;
  const push = k01(f, 0, at) * 300;
  const follow = dx * 0.75;
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 30000);
  camera.position.set(-1150 + follow, 650 * back, (2700 - push) * back);
  camera.lookAt(-1150 + follow + dx * 0.1, 330, -150);

  const word = !go2 ? (f < at * 0.5 ? "READY" : "SET") : null;
  return (
    <Frame
      p={p}
      t={t}
      over={word ? <div style={{ position: "absolute", left: 0, right: 0, top: s.top + 140, textAlign: "center", font: `400 150px ${font.impact}`, color: "#fff" }}>{word}</div> : undefined}
    >
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

