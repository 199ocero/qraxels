// @ts-nocheck: written by scripts/convert-3d.ts from the flat Pylons.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, STAND, k01, cyc, tall } from "./kit.ts";

// Power lines march across the land: pulses of current run along the wires past a dimming house into a glowing
// data centre, while the hooded figure walks up beside the house and looks up at the line.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const pull = k01(f, dur * 0.2, dur * 0.85);
  const scene = new THREE.Scene();

  // The line runs diagonally into the distance: DIR along it, PERP across it (toward the wide camera).
  const DIR = new THREE.Vector3(0.781, 0, -0.625).normalize();
  const PERP = new THREE.Vector3(-DIR.z, 0, DIR.x);
  const th = Math.atan2(-DIR.z, DIR.x);
  const base = new THREE.Vector3(-1500, 0, 600);
  const along = (u, side = 0, y = 0) => base.clone().addScaledVector(DIR, u).addScaledVector(PERP, side).setY(y);

  const metal = stone("#999999", "metal");
  const beam = (a, b, r, mat = metal) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(r, r, a.distanceTo(b)), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.lookAt(b);
    return m;
  };

  // Open land.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000), stone("#262626", "concrete", 40));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Three lattice pylons, arms across the line.
  const us = [0, 1500, 3000];
  const arms = [[1700, 380], [1450, 280]];
  const half = (y) => 220 - 180 * (y / 1800);
  us.forEach((u) => {
    const g = new THREE.Group();
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(beam(V(sx * 220, 0, sz * 220), V(sx * 40, 1850, sz * 40), 44));
    const y0 = 250, y1 = 1150, a = half(y0), b = half(y1);
    for (const s of [-1, 1]) {
      g.add(beam(V(-a, y0, s * a), V(b, y1, s * b), 26));
      g.add(beam(V(a, y0, s * a), V(-b, y1, s * b), 26));
      g.add(beam(V(s * a, y0, -a), V(s * b, y1, b), 26));
      g.add(beam(V(s * a, y0, a), V(s * b, y1, -b), 26));
    }
    arms.forEach(([y, w]) => g.add(beam(V(0, y, -w - 40), V(0, y, w + 40), 40)));
    g.position.copy(along(u));
    g.rotation.y = th;
    scene.add(g);
  });

  // The data centre at the end of the line; its windows are the one bright thing.
  const dcU = 4300;
  const dc = new THREE.Group();
  dc.add(new THREE.Mesh(new THREE.BoxGeometry(900, 1000, 1000), stone("#3a3a3a", "concrete", 2)));
  dc.children[0].position.y = 500;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(940, 40, 1040), toon("#555555"));
  roof.position.y = 1020;
  dc.add(roof);
  for (let i = 0; i < 24; i++) {
    const k = i % 12, col = (k % 3) - 1, row = Math.floor(k / 3);
    const on = ((i * 37 + Math.floor(f / 6)) % 5) > 1 ? 1 : 0.3;
    const v = 0.15 + 0.85 * pull * on;
    const win = new THREE.Mesh(new THREE.BoxGeometry(i < 12 ? 170 : 16, 60, i < 12 ? 16 : 170), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v) }));
    if (i < 12) win.position.set(col * 280, 220 + row * 200, 505);
    else win.position.set(-455, 220 + row * 200, col * 280);
    dc.add(win);
  }
  dc.position.copy(along(dcU));
  dc.rotation.y = th;
  scene.add(dc);

  // Wires: sagging between pylons, the last span dropping onto the data centre's roof.
  const wireMat = stone("#777777", "metal");
  const path = [];
  arms.forEach(([y, w]) => [-1, 1].forEach((sd) => {
    const pts = [...us.map((u) => along(u, sd * w, y)), along(dcU - 450, sd * w, 950)];
    for (let i = 0; i < 3; i++) {
      const a = pts[i], b = pts[i + 1];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      mid.y -= 380;
      const c = new THREE.QuadraticBezierCurve3(a, mid, b);
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 12, 5), wireMat));
      if (y === 1700 && sd === 1) path.push(c);
    }
  }));

  // Pulses of current running along the near top wire, quicker and brighter as the pull grows.
  for (let i = 0; i < 6; i++) {
    const u = cyc(f, 40 - pull * 22, i * 7) * 2.999;
    const pt = path[Math.floor(u)].getPoint(u % 1);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(48, 16, 12), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.4 + pull * 0.6 }));
    ball.position.copy(pt);
    scene.add(ball);
  }

  // The house beside the first pylon; its window dims as the current is pulled away.
  const house = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(900, 600, 800), stone("#555555", "concrete", 2));
  walls.position.y = 300;
  house.add(walls);
  const tri = new THREE.Shape();
  tri.moveTo(-520, 0); tri.lineTo(520, 0); tri.lineTo(0, 420); tri.closePath();
  const rf = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 880, bevelEnabled: false }), stone("#3a3a3a", "wood"));
  rf.position.set(0, 600, -440);
  house.add(rf);
  const lit = new THREE.Color("#ffffff").lerp(new THREE.Color("#262626"), pull * 0.85);
  const winMat = new THREE.MeshBasicMaterial({ color: lit });
  const w1 = new THREE.Mesh(new THREE.BoxGeometry(220, 180, 16), winMat);
  w1.position.set(-180, 340, 405);
  const w2 = new THREE.Mesh(new THREE.BoxGeometry(16, 180, 220), winMat);
  w2.position.set(-455, 340, 0);
  house.add(w1, w2);
  house.position.set(-2000, 0, 1300);
  house.rotation.y = th;
  scene.add(house);

  // The figure walks up beside the house, then stops and looks up at the line.
  const sc = 1.5;
  const go = k01(f, 0, dur * 0.4);
  const ph = go * 12;
  const end = new THREE.Vector3(-1300, 0, 1300);
  const guy = hooded({ pose: go < 1 ? walk(ph) : STAND, headDown: -20 * k01(f, dur * 0.4, dur * 0.55) });
  guy.scale.setScalar(sc);
  guy.position.copy(end).addScaledVector(DIR, -walkRate() * sc * (12 - ph));
  guy.rotation.y = th;
  scene.add(guy);

  scene.traverse((o) => { if (o.isMesh && o !== ground) { o.castShadow = true; o.receiveShadow = true; } });
  ground.receiveShadow = true;

  // Wide: from the side, the whole line in view. Tall: from behind the house, looking down the line.
  const camera = tall(t)
    ? dolly(f, dur, [-3600, 1300, 3800], [-3200, 1200, 3300], [600, 900, -1400])
    : dolly(f, dur, [2600, 1100, 4200], [2200, 1000, 3800], [-400, 700, -300]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

