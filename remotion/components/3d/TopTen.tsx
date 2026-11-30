// @ts-nocheck: written by scripts/convert-3d.ts from the flat TopTen.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, label3d, dolly, stone, toon, STAND, VICTORY, mix, k01, tall } from "./kit.ts";

// Ten people in a row; the last one rises onto a pedestal and lights up: the top 10%.
// A plaza; the row recedes from the camera, the hooded one nearest. On the hit, the pedestal grows and lifts them.
const settle = { easing: Easing.out(Easing.cubic) };

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const back = tall(t) ? 1.55 : 1;

  // The plaza: a wide stone floor and a low back wall so the row stands in a place.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 7000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(7000, 900, 120), stone("#262626", "concrete", 6));
  wall.position.set(-1600, 450, -900);
  wall.castShadow = wall.receiveShadow = true;
  scene.add(wall);

  // Camera: starts off the front-right, glides slowly along the row.
  const from = [1500, 800 * back, 2500 * back];
  const to = [1150, 700 * back, 2050 * back];
  const target = [-900, 380, 0];
  const camera = dolly(f, dur, from, to, target);
  const face = Math.atan2(-(from[2] - 0), from[0] - (-900));

  // The lift lands on the hit word.
  const mid = hit ?? dur * 0.5;
  const lift = k01(f, mid - dur * 0.15, Math.min(mid + dur * 0.15, dur * 0.88), settle);
  const H = 420;
  const gap = 330;

  for (let i = 0; i < 10; i++) {
    const x = -(9 - i) * gap;
    const top = i === 9;
    if (top) {
      // The pedestal: a flat plinth from the first frame, growing into a column.
      const h = 24 + lift * H;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(280, h, 280), toon("#dddddd"));
      ped.position.set(x, h / 2, 0);
      ped.castShadow = ped.receiveShadow = true;
      scene.add(ped);
      const guy = hooded({ pose: mix(STAND, VICTORY, lift), headDown: -12 * lift });
      guy.position.set(x, h, 0);
      guy.rotation.y = face;
      scene.add(guy);
    } else {
      // Grey extras, gently rocking so the row stays alive.
      const sway = Math.sin(f * 0.07 + i * 1.3) * 0.06;
      const guy = hooded({ pose: { ...STAND, t: Math.sin(f * 0.05 + i) * 3 }, color: "#777777" });
      guy.position.set(x, 0, ((i * 97) % 120) - 60);
      guy.rotation.y = face + sway;
      scene.add(guy);
    }
  }

  // TOP 10% rises in above the winner.
  if (lift > 0.02) {
    const tag = label3d("TOP 10%", 130, "#ffffff");
    tag.position.set(0, 24 + lift * H + 600, 0);
    tag.rotation.y = Math.atan2(from[0], from[2]) * 0.8;
    tag.scale.setScalar(0.4 + 0.6 * lift);
    scene.add(tag);
  }

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

