// @ts-nocheck: written by scripts/convert-3d.ts from the flat Gauge.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, STAND, mix, tall } from "./kit.ts";

// A speedometer needle sweeps into the red and shakes there.
// A giant gauge stands on a plinth in a grey yard; the hooded character looks up at it as the needle
// sweeps from 0 to the red zone, which brightens and flashes, and the needle shakes against the stop.
const D = Math.PI / 180;

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const land = hit ?? dur * 0.5;
  const k = interpolate(f, [4, Math.max(land, 6)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const ang = -120 + 240 * k + (k > 0.98 ? Math.sin(f * 2.3) * 3 : 0);
  const flash = k > 0.85 && Math.floor(f / 4) % 2 === 0;
  const isTall = tall(t);

  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // The yard: floor and a far back wall.
  const floor = add(new THREE.PlaneGeometry(9000, 9000), stone("#3a3a3a", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(9000, 2200, 80), stone("#262626", "concrete", 8), 0, 1100, -1600);

  // The gauge on its plinth, face toward +z.
  const C = [0, 950];
  const R = 700;
  add(new THREE.BoxGeometry(1000, 260, 500), stone("#555555", "concrete", 2), 0, 130, 0);
  add(new THREE.BoxGeometry(260, 120, 160), stone("#3a3a3a", "metal"), 0, 300, 0);
  const face = add(new THREE.CylinderGeometry(R, R, 60, 64), stone("#1a1a1a", "metal"), C[0], C[1], 0);
  face.rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(R, 34, 16, 96), stone("#999999", "metal"), C[0], C[1], 30);

  // Ticks: 13 marks from -120° to +120° (0° = straight up), every third one long.
  for (let i = 0; i < 13; i++) {
    const a = (-120 + i * 20) * D;
    const long = i % 3 === 0;
    const len = long ? 90 : 50;
    const r = R - 40 - len / 2;
    const tk = add(new THREE.BoxGeometry(long ? 22 : 12, len, 16), stone("#dddddd", "metal"), C[0] + Math.sin(a) * r, C[1] + Math.cos(a) * r, 40);
    tk.rotation.z = -a;
  }

  // The red zone: an arc from 72° to 120°, brighter as the needle rises, flashing at the top.
  const zoneGrey = flash ? null : ["#3a3a3a", "#555555", "#777777", "#999999"][Math.min(3, Math.floor(k * 4))];
  const zone = add(
    new THREE.TorusGeometry(R - 140, 36, 12, 48, 48 * D),
    flash ? new THREE.MeshBasicMaterial({ color: "#ffffff" }) : stone(zoneGrey, "metal"),
    C[0], C[1], 36
  );
  zone.rotation.z = -30 * D;

  // Two numbers at the ends of the scale.
  const zero = label3d("0", 110, "#999999");
  zero.position.set(C[0] + Math.sin(-120 * D) * 470, C[1] + Math.cos(-120 * D) * 470 - 50, 50);
  scene.add(zero);
  const top = label3d("100", 110, "#ffffff");
  top.position.set(C[0] + Math.sin(120 * D) * 470, C[1] + Math.cos(120 * D) * 470 - 50, 50);
  scene.add(top);

  // The needle: the one thing the shot is about.
  const pivot = new THREE.Group();
  pivot.position.set(C[0], C[1], 70);
  pivot.rotation.z = -ang * D;
  scene.add(pivot);
  add(new THREE.BoxGeometry(34, 600, 24), toon("#ffffff"), 0, 230, 0, pivot);
  add(new THREE.BoxGeometry(50, 120, 24), toon("#ffffff"), 0, -60, 0, pivot);
  const hub = add(new THREE.CylinderGeometry(70, 70, 50, 32), stone("#dddddd", "metal"), C[0], C[1], 90);
  hub.rotation.x = Math.PI / 2;

  // The character beside the plinth, looking up; leans back and raises arms as it hits the red.
  const shock = interpolate(k, [0.85, 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const sway = Math.sin(f * 0.08) * 3;
  const pose = mix({ ...STAND, t: 4 + sway }, { ...STAND, t: -12, ls: 60, le: 110, rs: 50, re: 100 }, shock);
  const guy = hooded({ pose, headDown: -20 - 10 * shock });
  guy.scale.setScalar(1.3);
  guy.position.set(isTall ? 720 : 980, 0, 520);
  guy.rotation.y = Math.PI + 0.45;
  scene.add(guy);

  // One slow glide in; the vertical canvas stands further back and higher.
  const b = isTall ? 1.5 : 1;
  const camera = dolly(
    f,
    dur,
    [-1300 * b, 1150 * b, 3600 * b],
    [-600 * b, 1050 * b, 2900 * b],
    [isTall ? 250 : 350, isTall ? 1000 : 820, 0]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

