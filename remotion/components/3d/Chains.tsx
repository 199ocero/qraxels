// @ts-nocheck: written by scripts/convert-3d.ts from the flat Chains.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, VICTORY, k01, tall } from "./kit.ts";

// In a walled yard the hooded figure leans back, wrists chained to two wooden posts, straining;
// at 45% (or on the hit word) the chains snap: links fly toward the posts, a flash at each wrist, arms go up.
// The camera glides in slowly from the front, the posts flanking the figure.
const SC = 1.25;
const HIPY = 185;
const POST_X = 650, POST_Z = 620, RING_Y = 560;
const N = 12;
const r = (d) => (d * Math.PI) / 180;

// Where the wrists are in the character's own units (x forward, y up), from its pose.
function handsOf(pose) {
  const sh = [Math.sin(r(pose.t)) * 140, HIPY + Math.cos(r(pose.t)) * 140];
  const end = (a, b) => [sh[0] + (Math.sin(r(a)) + Math.sin(r(b))) * 74, sh[1] - (Math.cos(r(a)) + Math.cos(r(b))) * 74];
  return [end(pose.ls, pose.le), end(pose.rs, pose.re)];
}

const add = (scene, geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const snap = hit ?? dur * 0.45; // the chains break on the line's hit word when it has one
  const u = k01(f, snap, snap + 10);
  const age = f - snap;
  const pull = f < snap ? Math.sin(f * 1.8) : 0;

  // The yard: a concrete floor, a dark wall behind, a couple of crates.
  const floor = add(scene, new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  add(scene, new THREE.BoxGeometry(80, 900, 5000), stone("#262626", "concrete", 6), -1300, 450, 0);
  add(scene, new THREE.BoxGeometry(260, 220, 260), stone("#555555", "wood"), -1000, 110, -1300);
  add(scene, new THREE.BoxGeometry(200, 170, 200), stone("#3a3a3a", "wood"), -900, 85, 1350);

  // Two wooden posts on concrete footings, each with an iron ring; they shudder while the chains pull.
  [-1, 1].forEach((side, k) => {
    const post = new THREE.Group();
    post.position.set(POST_X, 0, side * POST_Z);
    const wood = stone("#555555", "wood");
    const pm = new THREE.Mesh(new THREE.CylinderGeometry(40, 48, 900, 16), wood);
    pm.position.y = 450;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(200, 60, 200), stone("#777777"));
    foot.position.y = 30;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(28, 8, 8, 16), stone("#999999", "metal"));
    ring.position.set(0, RING_Y, -side * 45);
    [pm, foot, ring].forEach((m) => { m.castShadow = m.receiveShadow = true; post.add(m); });
    if (f < snap) post.rotation.x = side * Math.sin(f * 2.1 + k) * 0.012;
    scene.add(post);
  });

  // The figure: leaning back and bracing, pulling on the jitter; arms fly up as the chains go.
  const strain = { ...STAND, t: -14 + pull * 3, ls: 62, le: 55, rs: 62, re: 55, lh: 10, lk: 4, rh: -12, rk: -6 };
  const guy = hooded({ pose: mix(strain, VICTORY, u), headDown: 20 * (1 - u) });
  guy.scale.setScalar(SC);
  scene.add(guy);

  // Chains: taut links from each wrist to its post ring; after the snap they fly, spin and shrink away.
  const hands = handsOf(strain);
  const linkGeo = new THREE.TorusGeometry(24, 7, 8, 16);
  const linkMat = toon("#dddddd");
  const X = new THREE.Vector3(1, 0, 0);
  [-1, 1].forEach((side, h) => {
    const a = new THREE.Vector3(hands[h][0] * SC + pull * 6, hands[h][1] * SC, side * 32 * SC);
    const b = new THREE.Vector3(POST_X, RING_Y, side * (POST_Z - 45));
    const d = b.clone().sub(a).normalize();
    for (let j = 0; j < N; j++) {
      const k = age > 0 ? 1 - age / 25 : 1;
      if (k <= 0) break;
      const q = a.clone().lerp(b, (j + 0.5) / N);
      if (age > 0) {
        q.addScaledVector(d, (5 + j * 1.2) * age);
        q.y = Math.max(15, q.y + (12 - j * 0.5) * age - 1.3 * age * age);
      }
      const m = add(scene, linkGeo, linkMat, q.x, q.y, q.z);
      m.quaternion.setFromUnitVectors(X, d);
      if (j % 2) m.rotateX(Math.PI / 2);
      if (age > 0) m.rotateZ(age * 0.3 * ((j % 3) + 1) * side);
      m.scale.set(1.5 * k, k, k);
    }
    // The break: a white ring bursting at the wrist and sparks of metal shooting out.
    if (age > 0 && age < 12) {
      const flash = add(scene, new THREE.TorusGeometry(30, 6, 8, 24), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 1 - age / 12 }), a.x + 10, a.y, a.z);
      flash.rotation.y = Math.PI / 2;
      flash.scale.setScalar(1 + age * 0.8);
      flash.castShadow = false;
    }
    if (age > 0 && age < 18) {
      for (let i = 0; i < 8; i++) {
        const ang = r(-60 + i * 17);
        const rr = 20 + age * (14 + i);
        const s = add(scene, new THREE.BoxGeometry(26, 6, 6), new THREE.MeshBasicMaterial({ color: "#ffffff" }), a.x + Math.cos(ang) * rr * 0.4, a.y - Math.sin(ang) * rr - age * age * 0.6, a.z + side * Math.cos(ang) * rr);
        s.rotation.set(0, side * ang, ang);
        s.scale.setScalar(1 - age / 18);
        s.castShadow = false;
      }
    }
  });

  // A slow glide in from the front; the narrow Short stands further back so both posts fit.
  const back = tall(t) ? 1.6 : 1;
  const target = new THREE.Vector3(250, 420, 0);
  const pt = (x, y, z) => [target.x + (x - target.x) * back, target.y + (y - target.y) * back, target.z + (z - target.z) * back];
  const camera = dolly(f, dur, pt(2900, 860, 700), pt(2300, 640, 250), [target.x, target.y, target.z]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

