// @ts-nocheck: written by scripts/convert-3d.ts from the flat PowerMeter.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, mix, STAND, k01, cyc, tall } from "./kit.ts";

// An electric meter on the wall: its disc spins faster and faster and the kWh count races up.
// The hooded character stands under it, looking up; on the hit the meter starts to hum and the character flinches back.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const big = hit ?? dur * 0.5;
  // Integral of the rising speed, so the disc never jumps backwards.
  const phase = 0.03 * f + ((0.4 - 0.03) / (2 * dur)) * f * f;
  const kwh = Math.round(4210 + phase * 40);

  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // The place: a concrete utility wall with a floor in front of it.
  const floor = add(new THREE.PlaneGeometry(5000, 4000), stone("#262626", "concrete", 8), 0, 0, 1500);
  floor.rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(5000, 2400, 40), stone("#3a3a3a", "concrete", 8), 0, 1200, -20);
  add(new THREE.BoxGeometry(5000, 40, 30), stone("#555555", "wood"), 0, 20, 15);
  // Conduit running up from the meter, and a small breaker box beside it.
  add(new THREE.CylinderGeometry(22, 22, 1400, 16), stone("#555555", "metal"), 0, 1640, 40);
  add(new THREE.BoxGeometry(220, 300, 60), stone("#262626", "metal"), 520, 700, 30);
  add(new THREE.CylinderGeometry(14, 14, 500, 12), stone("#555555", "metal"), 520, 1100, 40);

  // The meter: a metal plate, a round glass face, four dials, a display and the spinning disc.
  const meter = new THREE.Group();
  meter.position.set(0, 560, 0);
  scene.add(meter);
  add(new THREE.BoxGeometry(580, 800, 60), stone("#3a3a3a", "metal"), 0, 0, 30, meter);
  const face = add(new THREE.CylinderGeometry(260, 260, 50, 48), stone("#1a1a1a", "metal"), 0, 0, 85, meter);
  face.rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(262, 16, 12, 48), stone("#bbbbbb", "metal"), 0, 0, 110, meter);

  [-130, -45, 45, 130].forEach((x, i) => {
    const dial = add(new THREE.CylinderGeometry(36, 36, 10, 24), stone("#000000", "metal"), x, 140, 115, meter);
    dial.rotation.x = Math.PI / 2;
    const hand = new THREE.Group();
    hand.position.set(x, 140, 124);
    hand.rotation.z = -phase * (i + 1) * 0.7;
    meter.add(hand);
    add(new THREE.BoxGeometry(8, 30, 6), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 0, 14, 0, hand);
  });

  add(new THREE.BoxGeometry(380, 110, 20), stone("#000000", "metal"), 0, 20, 118, meter);
  const count = label3d(`${kwh} kWh`, 64, "#ffffff");
  count.position.set(0, -12, 132);
  meter.add(count);

  // The disc, the one bright toon thing, with a black mark so its spin reads.
  const disc = new THREE.Group();
  disc.position.set(0, -150, 120);
  disc.rotation.y = phase * 1.4;
  meter.add(disc);
  add(new THREE.CylinderGeometry(190, 190, 16, 48), toon("#dddddd"), 0, 0, 0, disc);
  add(new THREE.BoxGeometry(34, 22, 60), stone("#000000", "metal"), 0, 0, 170, disc);
  add(new THREE.CylinderGeometry(8, 8, 60, 12), stone("#777777", "metal"), 0, 0, 0, disc);

  // Once it's racing (on the hit), hum arcs pulse off the meter's right side.
  if (f > big) {
    [0, 1, 2].forEach((i) => {
      const u = cyc(f, 10, i * 3);
      const arc = add(
        new THREE.TorusGeometry(40 + i * 30, 6, 8, 16, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: "#cccccc", transparent: true, opacity: 1 - u }),
        330 + i * 40 + u * 30, -40 + i * 50, 120, meter,
      );
      arc.rotation.z = -Math.PI / 4;
      arc.castShadow = false;
    });
  }

  // The character looks up at the meter, then rears back a little as it races.
  const shock = k01(f, big, big + 20);
  const guy = hooded({
    pose: mix(STAND, { ...STAND, t: -10, ls: 35, le: 70, rs: 35, re: 70 }, shock),
    headDown: -18 + shock * -6,
  });
  guy.position.set(-520 - shock * 40, 0, 320);
  guy.rotation.y = 0.45;
  scene.add(guy);

  // A slow glide in; the tall canvas stands further back so the meter and the character both fit.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-700, 760 * back, 2300 * back], [-250, 660 * back, 1750 * back], [-180, 470, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

