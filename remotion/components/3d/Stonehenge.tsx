// @ts-nocheck: written by scripts/convert-3d.ts from the flat Stonehenge.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, mix, STAND, k01, tall } from "./kit.ts";

// A lintel is raised on a growing timber crib, then slid onto the two uprights.
// A hauler leans on a rope while the crib climbs log by log under the stone; once the crib is above the
// uprights the hauler walks the rope back and the lintel slides across, landing (and lighting) on its seat.
const haul = { ...STAND, t: 30, ls: 70, le: 80, rs: 80, re: 90 };
const LAYERS = 8;
const STEP = 140;
const UP_H = 1100;
const CRIB_X = 1350;

const mesh = (geo, mat) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();

  // Timing like the original (rise, pause, slide), with the landing on the hit word when there is one.
  const land = Math.min(dur * 0.9, Math.max(dur * 0.35, hit ?? dur * 0.85));
  const slideStart = land - dur * 0.2;
  const rise = k01(f, 0, slideStart - dur * 0.05);
  const slide = k01(f, slideStart, land);

  // The plain: a dark ground and a few far standing stones fading into the haze.
  const floor = mesh(new THREE.PlaneGeometry(12000, 12000), stone("#3a3a3a", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.15 + i * 0.09);
    const h = 700 + ((i * 97) % 300);
    const b = mesh(new THREE.BoxGeometry(260, h, 200), stone("#555555"));
    b.position.set(Math.cos(a) * 3600 - 300, h / 2, -Math.sin(a) * 3000 - 600);
    b.rotation.y = a;
    scene.add(b);
  }

  // The two uprights.
  [-1, 1].forEach((d) => {
    const up = mesh(new THREE.BoxGeometry(280, UP_H, 240), stone("#777777"));
    up.position.set(d * 400, UP_H / 2, 0);
    scene.add(up);
  });

  // The crib: pairs of logs crossing layer by layer; the newest one slides in from the front as it's levered up.
  const n = rise * LAYERS;
  const full = Math.floor(n);
  const frac = n - full;
  const wood = stone("#555555", "wood", 2);
  for (let i = 0; i < Math.min(LAYERS, full + 1); i++) {
    const inK = i < full ? 1 : frac;
    if (i === full && rise >= 1) break;
    [-1, 1].forEach((d) => {
      const log = mesh(new THREE.CylinderGeometry(62, 62, 560, 14), wood);
      const y = i * STEP + 62;
      if (i % 2 === 0) {
        log.rotation.x = Math.PI / 2;
        log.position.set(CRIB_X + d * 200, y, (1 - inK) * 900);
      } else {
        log.rotation.z = Math.PI / 2;
        log.position.set(CRIB_X, y, d * 200 + (1 - inK) * 900);
      }
      scene.add(log);
    });
  }

  // The lintel rides the crib smoothly, then slides onto the uprights' tops.
  const lift = Math.min(LAYERS, full + frac * frac * (3 - 2 * frac)) * STEP;
  const lx = CRIB_X - slide * CRIB_X;
  const ly = (slide > 0 ? lift + (UP_H - lift) * slide : lift) + 110;
  const lit = slide >= 1;
  const lintel = mesh(new THREE.BoxGeometry(1120, 220, 240), lit ? toon("#ffffff") : stone("#999999"));
  lintel.position.set(lx, ly, 0);
  scene.add(lintel);

  // The hauler: tugs the rope during the rise, then walks it back as the lintel slides.
  const sc = 1.4;
  const ph = slide * 12;
  const tug = 6 * Math.sin(f * 0.15);
  const pose = slide > 0 && slide < 1 ? mix(haul, walk(ph), 0.5) : { ...haul, t: 30 + tug };
  const guy = hooded({ pose });
  guy.scale.setScalar(sc);
  const gx = -1150 - walkRate() * sc * ph;
  guy.position.set(gx, 0, 260);
  guy.rotation.y = Math.PI;
  scene.add(guy);

  // The rope from the hauler's hands to the lintel's end.
  const a = new THREE.Vector3(gx + 30, 380, 260);
  const b = new THREE.Vector3(lx - 560, ly, 60);
  const dir = b.clone().sub(a);
  const rope = mesh(new THREE.CylinderGeometry(9, 9, dir.length(), 8), stone("#bbbbbb", "fabric"));
  rope.position.copy(a.clone().add(b).multiplyScalar(0.5));
  rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  scene.add(rope);

  // One slow glide across the front; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.9 : 1;
  const camera = dolly(f, dur, [-900, 800 * back, 3900 * back], [500, 650 * back, 3300 * back], [150, 550, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

