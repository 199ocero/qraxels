// @ts-nocheck: written by scripts/convert-3d.ts from the flat Trebuchet.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, mix, STAND, k01, tall } from "./kit.ts";

// A trebuchet in an open field: the hooded operator hauls the release line, the counterweight drops, the arm whips over,
// and the sling lets go; the glowing stone arcs toward the far tower. The camera drifts slowly along the field.
const D = Math.PI / 180;

const beam = (a, b, th, mat) => {
  const d = b.clone().sub(a);
  const m = new THREE.Mesh(new THREE.BoxGeometry(th, d.length(), th), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const at = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  // The field and the far tower.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), stone("#3a3a3a", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wall = stone("#262626", "concrete", 3);
  scene.add(box(520, 1400, 640, wall, 3600, 700, 0));
  [-220, 0, 220].map((z) => scene.add(box(140, 140, 140, wall, 3600, 1470, z)));
  [0, 1, 2].map((i) => scene.add(box(90 + i * 20, 70, 90, stone("#555555"), -350 - i * 110, 35, 760 + (i * 97) % 120)));

  // The frame: two A-frames on a base, the pivot on top.
  const wood = stone("#999999", "wood", 2);
  const piv = new THREE.Vector3(0, 900, 0);
  [-170, 170].map((z) => {
    scene.add(beam(new THREE.Vector3(-420, 0, z), new THREE.Vector3(0, 900, z), 60, wood));
    scene.add(beam(new THREE.Vector3(420, 0, z), new THREE.Vector3(0, 900, z), 60, wood));
    scene.add(box(1000, 50, 60, wood, 0, 25, z));
  });
  scene.add(beam(new THREE.Vector3(0, 900, -220), new THREE.Vector3(0, 900, 220), 50, stone("#777777", "metal")));

  // The arm: long end down-back at rest, whipping up and over on the hit.
  const swing = (ff) => k01(ff, at - 12, at + 6, { easing: Easing.in(Easing.cubic) });
  const angOf = (k) => (230 - 175 * k) * D;
  const ang = angOf(swing(f));
  const arm = new THREE.Group();
  arm.position.copy(piv);
  arm.rotation.z = ang;
  arm.add(box(1220, 60, 70, stone("#bbbbbb", "wood", 2), 290, 0, 0));
  scene.add(arm);
  const longOf = (a) => new THREE.Vector3(Math.cos(a) * 900, 900 + Math.sin(a) * 900, 0);
  const longEnd = longOf(ang);
  const shortEnd = new THREE.Vector3(-Math.cos(ang) * 320, 900 - Math.sin(ang) * 320, 0);

  // The counterweight hangs straight down from the short end and drops with it.
  const metal = stone("#555555", "metal");
  scene.add(beam(shortEnd, shortEnd.clone().add(new THREE.Vector3(0, -90, 0)), 18, stone("#777777", "metal")));
  scene.add(box(300, 280, 300, metal, shortEnd.x, shortEnd.y - 230, 0));

  // The stone: in the sling until just after the hit, then it arcs to the tower.
  const rel = at + 4;
  const fly = f > rel ? k01(f, rel, dur * 0.88) : 0;
  const start = longOf(angOf(swing(rel)));
  const target = new THREE.Vector3(3320, 760, 0);
  const rockAt = (u) => start.clone().lerp(target, u).add(new THREE.Vector3(0, Math.sin(u * Math.PI) * 900, 0));
  const rock = fly > 0 ? rockAt(fly) : longEnd.clone().add(new THREE.Vector3(50, -110, 0));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(75, 24, 16), toon("#ffffff"));
  ball.position.copy(rock);
  ball.castShadow = true;
  scene.add(ball);
  if (fly === 0) scene.add(beam(longEnd, rock, 10, stone("#bbbbbb", "fabric")));
  if (fly > 0 && fly < 0.6)
    [1, 2, 3].map((i) => {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(75 - i * 15, 16, 12),
        new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.25 * (1 - fly / 0.6) })
      );
      puff.position.copy(rockAt(Math.max(0, fly - i * 0.03)));
      scene.add(puff);
    });

  // The operator hauls the release line, then straightens and watches the stone go.
  const up = k01(f, at, at + 18);
  const haul = { ...STAND, t: 30 + 5 * Math.sin(f * 0.15), ls: 70, le: 80, rs: 80, re: 90 };
  const guy = hooded({ pose: mix(haul, { ...STAND, rs: 130, re: 140 }, up), headDown: -25 * up });
  guy.scale.setScalar(1.3);
  guy.position.set(-900, 0, 520);
  scene.add(guy);
  const hand = new THREE.Vector3(-900 + 250 * (1 - up * 0.3), 300 + 60 * up, 520);
  const trig = new THREE.Vector3(-260, 120, 170);
  scene.add(beam(hand, up < 1 ? trig : hand.clone().add(new THREE.Vector3(120, -280, 0)), 8, stone("#bbbbbb", "fabric")));

  // One slow drift; the tall canvas looks down the field from behind the operator so both ends fit.
  const camera = tall(t)
    ? dolly(f, dur, [-3100, 1700, 3300], [-2600, 1500, 2700], [900, 650, 0])
    : dolly(f, dur, [200, 1250, 5400], [800, 1050, 4600], [1350, 700, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

