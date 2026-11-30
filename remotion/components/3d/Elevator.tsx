// @ts-nocheck: written by scripts/convert-3d.ts from the flat Elevator.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, STAND, VICTORY, mix, k01, tall } from "./kit.ts";

// Elevator doors part at the top floor; light pours out.
// Inside the cab, behind the rider: the floor number climbs 1 → 99, the doors slide apart onto pure white light,
// the light spills across the cab floor and the rider throws up both arms. The camera creeps in over the rider's shoulder.
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const H = hit ?? dur * 0.5;
  const open = k01(f, H, Math.min(H + dur * 0.25, dur * 0.8));
  const cheer = k01(f, Math.min(H + dur * 0.25, dur * 0.8), Math.min(H + dur * 0.4, dur * 0.9));
  const floor = Math.min(99, Math.floor(interpolate(f, [0, H], [1, 99], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) })));
  const riding = f < H ? 1 : 0;

  const scene = new THREE.Scene();
  const wall = stone("#3a3a3a", "metal");
  const DW = 600, DH = 900, CW = 1200, CD = 1500, CH = 1250;

  // The ground and the cab: a cutaway with no back wall and no ceiling, so the camera sees in.
  scene.add(box(4000, 20, 4000, stone("#262626", "concrete", 8), 0, -10, 600));
  scene.add(box(40, CH, CD, wall, -CW / 2, CH / 2, CD / 2));
  scene.add(box(40, CH, CD, wall, CW / 2, CH / 2, CD / 2));
  scene.add(box(CW, 30, CD, stone("#1a1a1a", "metal"), 0, 2, CD / 2));
  // The front wall with the door opening.
  const side = (CW - DW) / 2;
  scene.add(box(side, CH, 40, wall, -(DW + side) / 2, CH / 2, 0));
  scene.add(box(side, CH, 40, wall, (DW + side) / 2, CH / 2, 0));
  scene.add(box(DW, CH - DH, 40, wall, 0, DH + (CH - DH) / 2, 0));
  // A thin frame around the doorway.
  const trim = stone("#777777", "metal");
  scene.add(box(20, DH, 60, trim, -DW / 2 - 10, DH / 2, 10));
  scene.add(box(20, DH, 60, trim, DW / 2 + 10, DH / 2, 10));
  scene.add(box(DW + 40, 20, 60, trim, 0, DH + 10, 10));

  // The light beyond the doors: the one thing that gives light.
  const light = new THREE.Mesh(new THREE.PlaneGeometry(3000, 2400), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  light.position.set(0, 1000, -260);
  scene.add(light);
  scene.add(box(DW + 80, 10, 260, new THREE.MeshBasicMaterial({ color: "#dddddd" }), 0, 2, -130));

  // The two doors slide apart behind the front wall.
  const door = stone("#555555", "metal");
  const half = DW / 2;
  scene.add(box(half, DH, 24, door, -half / 2 - half * open * 1.02, DH / 2, -32));
  scene.add(box(half, DH, 24, door, half / 2 + half * open * 1.02, DH / 2, -32));

  // Light spills across the cab floor as the doors part.
  const sh = new THREE.Shape();
  sh.moveTo(-half * open, 0);
  sh.lineTo(half * open, 0);
  sh.lineTo(half * open + 380 * open, CD);
  sh.lineTo(-half * open - 380 * open, CD);
  const spillGeo = new THREE.ShapeGeometry(sh);
  spillGeo.rotateX(Math.PI / 2);
  const spill = new THREE.Mesh(spillGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.32 * open, depthWrite: false, side: THREE.DoubleSide }));
  spill.position.set(0, 20, 0);
  if (open > 0.01) scene.add(spill);

  // The floor indicator over the doors, counting up; bright when it reaches 99.
  scene.add(box(300, 160, 20, toon("#1a1a1a"), 0, 1080, 30));
  const num = label3d(`${floor}`, 120, floor === 99 ? "#ffffff" : "#777777");
  num.position.set(0, 1030, 50);
  scene.add(num);

  // The rider faces the doors, back to the camera, and cheers once they are open.
  const guy = hooded({ pose: mix(STAND, VICTORY, cheer), headDown: -12 * cheer });
  guy.rotation.y = Math.PI / 2;
  guy.scale.setScalar(1.15);
  guy.position.set(0, 0, 560);
  scene.add(guy);

  // A slow creep in over the shoulder, with a faint hum of the ride until the top floor.
  const back = tall(t) ? 1.45 : 1;
  const camera = dolly(f, dur, [260, 760 * back, 2700 * back], [140, 640 * back, 2050 * back], [0, 520, 0]);
  camera.position.y += Math.sin(f * 0.8) * 3 * riding;

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

