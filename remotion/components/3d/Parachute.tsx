// @ts-nocheck: written by scripts/convert-3d.ts from the flat Parachute.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, city, stone, toon, k01, pop, tall, mix, STAND, VICTORY } from "./kit.ts";

// Falling, then the parachute bursts open.
// High over a hazy city the hooded figure free-falls, limbs spread, wind streaks rushing up past it;
// on the hit the pack on its back bursts into a bright canopy, the fall slows to a gentle swaying drift,
// and the camera eases back and around to take in the whole canopy above it.

const UP = new THREE.Vector3(0, 1, 0);
function rod(a, b, r, mat) {
  const v = b.clone().sub(a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, v.length(), 6), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, v.normalize());
  return m;
}

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const at = hit ?? dur * 0.35;
  const open = f < at ? 0 : k01(f, at, at + 10, pop);
  const o = Math.min(1, Math.max(0, open));
  const scene = new THREE.Scene();

  // The world far below: a city on a dark plain, softened by haze.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), stone("#262626", "concrete", 30));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  scene.add(city());

  // Altitude: a fast drop, then a slow drift once the canopy is open.
  const y0 = 3000 - 1300 * (Math.min(f, at) / at) - 500 * k01(f, at, dur * 0.9);
  // Distance fallen through the air, for streaks and clouds (fast, then slow, no jump).
  const d = 50 * Math.min(f, at) + 6 * Math.max(0, f - at);

  // Rig: everything that falls together, swinging from a pivot above the figure.
  const rig = new THREE.Group();
  rig.position.set(0, y0 + 600, 0);
  const tumble = Math.sin(f / 9) * 0.08 * (1 - o);
  const sway = f >= at ? Math.sin((f - at) / 15) * 8 * (Math.PI / 180) * o : 0;
  rig.rotation.z = tumble + sway;
  rig.rotation.x = f >= at ? Math.sin((f - at) / 20) * 0.04 * o : 0;
  scene.add(rig);
  const swing = new THREE.Group();
  swing.position.y = -600;
  rig.add(swing);

  // The character: spread and flailing in free fall, then hands up on the risers.
  const fall = { ...VICTORY, lh: -20, rh: 20, lk: 35, rk: -15, ls: (VICTORY.ls ?? 150) + Math.sin(f / 4) * 10, rs: (VICTORY.rs ?? 150) - Math.sin(f / 4) * 10 };
  const hang = { ...STAND, ls: 165, le: 175, rs: 165, re: 175, lh: -8, rh: 8 };
  const guy = hooded({ pose: mix(fall, hang, o), headDown: -20 * o });
  guy.rotation.y = -Math.PI / 2 + 0.3;
  // The packed chute on its back, there from the first frame.
  const pack = new THREE.Mesh(new THREE.BoxGeometry(70, 170, 150), stone("#555555", "fabric"));
  pack.position.set(-115, 290, 0);
  guy.add(pack);
  swing.add(guy);

  // The canopy: bursts out of the pack and swells overhead (the one bright thing).
  const canopy = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const m = toon(i % 2 ? "#dddddd" : "#ffffff");
    m.side = THREE.DoubleSide;
    canopy.add(new THREE.Mesh(new THREE.SphereGeometry(700, 6, 10, (i * Math.PI * 2) / 10, (Math.PI * 2) / 10, 0, 1.15), m));
  }
  const cs = 0.04 + 0.96 * open;
  const from = new THREE.Vector3(0, 300, -100);
  const to = new THREE.Vector3(0, 1200, 0);
  canopy.position.copy(from.clone().lerp(to, o));
  canopy.scale.set(cs, cs * 0.6, cs);
  canopy.visible = f >= at;
  swing.add(canopy);

  // Suspension lines from the rim to the shoulders.
  if (f >= at && o > 0.05) {
    const lineMat = stone("#999999", "fabric");
    const hands = new THREE.Vector3(0, 400, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
      const rim = new THREE.Vector3(Math.sin(a) * 638 * cs, 0.6 * 285 * cs, Math.cos(a) * 638 * cs).add(canopy.position);
      swing.add(rod(rim, hands, 4, lineMat));
    }
  }

  // Wind streaks rushing up past the faller: long and fast, then short and lazy.
  const streak = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.28 });
  const len = 520 - 400 * o;
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, len, 6), streak);
    m.position.set(((i * 157) % 1800) - 900, y0 - 900 + ((i * 633 + d) % 2600), ((i * 97) % 1400) - 900);
    scene.add(m);
  }

  // A few cloud puffs drifting up past, for depth.
  const cloudMat = stone("#777777", "fabric");
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(380, 16, 10), cloudMat);
    c.scale.set(1.8, 0.45, 1);
    c.position.set(i % 2 ? 1700 : -1900, y0 - 1800 + ((i * 1100 + d * 0.7) % 4400), -1400 - (i % 3) * 500);
    scene.add(c);
  }

  // Camera: rides along with the faller in a slow arc, easing back to frame the open canopy.
  const back = tall(t) ? 1.5 : 1;
  const k = f / Math.max(1, dur);
  const ang = 0.35 + 0.3 * k;
  const dist = (1900 + 1500 * o) * back;
  const ty = y0 + 250 + 500 * o;
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 60000);
  camera.position.set(Math.sin(ang) * dist, ty + 700 + 300 * o, Math.cos(ang) * dist);
  camera.lookAt(0, ty - 120, 0);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

