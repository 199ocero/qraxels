// @ts-nocheck: written by scripts/convert-3d.ts from the flat Faucet.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, room, sitOn, stone, toon, dolly, k01, cyc, tall } from "./kit.ts";

// A tap drips money into a growing pool: income while you sleep.
// In the living room, the hooded figure lounges on the sofa while a big metal tap beside it drips coins
// into a mound on the floor that keeps growing; ripples spread with each coin. The camera glides in slowly.
export default function Scene({ p, t, dur, w = [] }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const home = room();
  scene.add(home);
  const { sofa } = home.userData.at;

  // The figure relaxes on the sofa (facing +z, toward the camera).
  const guy = sitOn(home, "sofa");
  scene.add(guy);

  // The tap stands to the right of the sofa, a little forward.
  const fx = sofa.x + 720;
  const fz = sofa.z + 260;
  const metal = stone("#999999", "metal");
  const dark = stone("#3a3a3a", "metal");
  const add = (geo, mat, x, y, z, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  // Upright pipe, base plate, the spout reaching left, the nozzle pointing down, the handle on top.
  add(new THREE.CylinderGeometry(60, 60, 900, 24), dark, fx + 300, 450, fz);
  add(new THREE.CylinderGeometry(130, 150, 40, 24), dark, fx + 300, 20, fz);
  add(new THREE.CylinderGeometry(50, 50, 320, 24), metal, fx + 150, 760, fz, Math.PI / 2);
  add(new THREE.SphereGeometry(62, 24, 16), metal, fx - 10, 760, fz);
  add(new THREE.CylinderGeometry(46, 56, 110, 24), metal, fx - 10, 690, fz);
  add(new THREE.CylinderGeometry(22, 22, 90, 12), metal, fx + 150, 840, fz);
  const turn = (f * 0.004) % (Math.PI * 2);
  const handle = add(new THREE.BoxGeometry(240, 30, 40), metal, fx + 150, 890, fz);
  handle.rotation.y = turn;

  // The money: one toon material so it pops like the character.
  const money = toon("#dddddd");

  // The pool of coins grows steadily, done by about 90% of the scene.
  const grow = k01(f, 0, dur * 0.9);
  const r = 90 + grow * 360;
  const h = 20 + grow * 110;
  const mound = new THREE.Mesh(new THREE.ConeGeometry(r, h, 40), money);
  mound.position.set(fx - 10, h / 2, fz);
  mound.castShadow = true;
  mound.receiveShadow = true;
  scene.add(mound);
  // A flat rim of coins around the mound.
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.08, r * 1.1, 14, 40), toon("#bbbbbb"));
  rim.position.set(fx - 10, 7, fz);
  rim.receiveShadow = true;
  scene.add(rim);

  // Three coins drip from the nozzle, tumbling as they fall.
  const top = 630;
  [0, 1, 2].forEach((k) => {
    const u = cyc(f, 18, k * 6);
    const y = top - u * u * (top - h);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(45, 45, 12, 24), money);
    c.position.set(fx - 10, y, fz);
    c.rotation.x = u * 3 + k;
    c.rotation.z = k * 0.7;
    c.castShadow = true;
    scene.add(c);
  });

  // A ripple ring spreading on the pool each drip.
  const rip = cyc(f, 18);
  const ringMat = toon("#ffffff");
  ringMat.transparent = true;
  ringMat.opacity = 1 - rip;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 48), ringMat);
  const rr = r * (0.3 + rip * 0.8);
  ring.scale.set(rr, rr, rr * 0.6);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(fx - 10, h * (1 - rip) * 0.6 + 10, fz);
  scene.add(ring);

  // One slow glide in, framing the sofa and the tap; the tall canvas stands further back.
  const back = tall(t) ? 1.6 : 1;
  const target = [sofa.x + 380, 330, sofa.z + 150];
  const camera = dolly(
    f,
    dur,
    [sofa.x - 300, 900 * back, sofa.z + 2900 * back],
    [sofa.x + 200, 750 * back, sofa.z + 2400 * back],
    target
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

