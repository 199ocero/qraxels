// @ts-nocheck: written by scripts/convert-3d.ts from the flat Scale.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, STAND, mix, k01, tall, D } from "./kit.ts";

// A balance in a bare grey hall: the light thing sits on the left pan, the heavy block drops onto the right pan,
// and the beam swings down to the right; the hooded character watches, then points at the heavy side.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
  const isTall = tall(t);
  const land = Math.max(hit ?? dur * 0.5, 14);
  const scene = new THREE.Scene();

  const shade = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  const add = (geo, mat, x, y, z) => { const m = shade(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); scene.add(m); return m; };
  const rod = (a, b, r, mat) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = shade(new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat));
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    scene.add(m);
    return m;
  };

  // The hall: a concrete floor, a dark back wall, a low plinth under the scale, a few pillars into the haze.
  const floor = add(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(9000, 3200, 60), stone("#262626", "concrete", 8), 0, 1600, -1800);
  for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(160, 2600, 160), stone("#555555"), -2400 + i * 1200, 1300, -1500);
  add(new THREE.BoxGeometry(1100, 60, 700), stone("#555555"), 0, 30, 0);

  // The balance.
  const metal = stone("#999999", "metal");
  const panMat = stone("#bbbbbb", "metal");
  const pv = new THREE.Vector3(0, 980, 0);
  const arm = 700, hang = 440;
  const base = add(new THREE.ConeGeometry(280, 170, 4), metal, 0, 60 + 85, 0);
  base.rotation.y = Math.PI / 4;
  rod(new THREE.Vector3(0, 60, 0), pv, 24, metal);
  const a = interpolate(f, [6, land], [-8, 12], { ...clamp, easing: Easing.out(Easing.back(2)) });
  const beam = add(new THREE.BoxGeometry(arm * 2 + 60, 34, 34), metal, pv.x, pv.y, pv.z);
  beam.rotation.z = -a * D;
  add(new THREE.SphereGeometry(40, 20, 16), panMat, pv.x, pv.y, pv.z + 20);
  const end = (d) => new THREE.Vector3(pv.x + d * arm * Math.cos(a * D), pv.y - d * arm * Math.sin(a * D), 0);
  const pans = [-1, 1].map((d) => {
    const q = end(d);
    const b = new THREE.Vector3(q.x, q.y - hang, 0);
    [0, 120, 240].forEach((g) => rod(q, new THREE.Vector3(b.x + Math.cos(g * D) * 210, b.y, Math.sin(g * D) * 210), 5, stone("#bbbbbb")));
    add(new THREE.CylinderGeometry(235, 140, 36, 32), panMat, b.x, b.y - 18, 0);
    return b;
  });
  const [pl, pr] = pans;

  // The light thing, and the heavy block that drops in from just above at the start.
  add(new THREE.BoxGeometry(140, 140, 140), stone("#777777"), pl.x, pl.y + 70, 0);
  const drop = interpolate(f, [0, 8], [700, 0], { ...clamp, easing: Easing.in(Easing.quad) });
  add(new THREE.BoxGeometry(320, 260, 320), toon("#ffffff"), pr.x, pr.y + 130 + drop, 0);
  if (f > 8 && f < 22) {
    const k = (f - 8) / 14;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(250 + k * 320, 7, 8, 48), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 1 - k }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pr.x, pr.y + 4, 0);
    scene.add(ring);
  }

  // The names over each pan: the light one dim, the heavy one bright.
  const lt = label3d(String(p.left ?? "").toUpperCase(), 110, "#777777");
  lt.position.set(pl.x, pl.y + 300, 40);
  scene.add(lt);
  const rt = label3d(String(p.right ?? "").toUpperCase(), 110, "#ffffff");
  rt.position.set(pr.x, pr.y + 260 + 160 + drop, 40);
  scene.add(rt);

  // The character watches the block fall, then raises an arm toward the heavy side as the beam settles.
  const point = k01(f, land - 6, land + 14);
  const sway = 2 * Math.sin(f * 0.08);
  const pose = mix({ ...STAND, t: sway }, { ...STAND, t: 4 + sway, rs: 115, re: 100 }, point);
  const guy = hooded({ pose, headDown: -12 + 10 * point });
  guy.scale.setScalar(1.25);
  guy.position.set(isTall ? -560 : -1180, 0, isTall ? 820 : 320);
  guy.rotation.y = -0.45;
  scene.add(guy);

  // One slow glide across the hall; the vertical canvas stands further back so the beam, pans and character fit.
  const back = isTall ? 1.75 : 1;
  const camera = dolly(f, dur, [-600, 1100 * back, 3400 * back], [350, 950 * back, 2800 * back], [isTall ? -120 : -260, 640, 0], 40);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

