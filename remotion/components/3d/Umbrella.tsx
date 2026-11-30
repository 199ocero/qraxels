// @ts-nocheck: written by scripts/convert-3d.ts from the flat Umbrella.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, stone, toon, dolly, k01, tall, mix, STAND, VICTORY } from "./kit.ts";

// Standing in the rain under an umbrella on a wet street; the sun breaks through, the rain stops and the umbrella folds shut.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const narrow = tall(t);
  const scene = new THREE.Scene();
  const road = street();
  scene.add(road);
  const { near } = road.userData.at;

  // The big moment: the sun breaks through on the hit (or halfway), done by 90% of the scene.
  const h = hit ?? dur * 0.5;
  const sun = k01(f, h, Math.min(h + dur * 0.3, dur * 0.9));
  const fold = sun;

  // The character, facing the camera, arm up on the umbrella, then both arms up to the sun.
  const guy = hooded({ pose: mix({ ...STAND, rs: 150, re: 170 }, VICTORY, sun), headDown: -10 * sun });
  guy.rotation.y = -Math.PI / 2;
  guy.position.set(near.x, 0, near.z);
  scene.add(guy);

  // The umbrella: the one bright thing. The canopy narrows and stretches as it folds.
  const ux = near.x + 110;
  const uz = near.z + 40;
  const brolly = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 560, 10), stone("#bbbbbb", "metal"));
  shaft.position.set(0, 500, 0);
  brolly.add(shaft);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(34, 9, 8, 16, Math.PI), stone("#bbbbbb", "metal"));
  hook.rotation.z = Math.PI;
  hook.position.set(34, 220, 0);
  brolly.add(hook);
  const r = 1 - fold * 0.85;
  const sy = 1 + fold * 1.6;
  const skin = toon("#dddddd");
  skin.side = THREE.DoubleSide;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(340, 150, 8, 1, true), skin);
  canopy.scale.set(r, sy, r);
  canopy.position.set(0, 640 - fold * 140 + 75 * sy, 0);
  canopy.castShadow = true;
  brolly.add(canopy);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 60, 8), stone("#bbbbbb", "metal"));
  tip.position.set(0, 640 - fold * 140 + 150 * sy + 30, 0);
  brolly.add(tip);
  brolly.position.set(ux, 0, uz);
  scene.add(brolly);

  // The sun behind the haze: a dull disc that brightens as it breaks through.
  const disc = new THREE.Mesh(
    new THREE.SphereGeometry(260, 24, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color("#3a3a3a").lerp(new THREE.Color("#ffffff"), sun) })
  );
  disc.position.set(near.x + (narrow ? 350 : 1100), narrow ? 2100 : 1500, near.z - 2600);
  scene.add(disc);

  // Rain: thin falling streaks, none under the open canopy; they thin out as the sun comes.
  const drop = new THREE.MeshBasicMaterial({ color: "#bbbbbb", transparent: true, opacity: 0.55 * (1 - sun) });
  const streak = new THREE.BoxGeometry(5, 70, 5);
  const reach = 340 * r;
  const canopyY = 640 - fold * 140;
  if (sun < 1) {
    for (let i = 0; i < 90; i++) {
      const y = 1500 - ((i * 211 + f * 45) % 1500);
      const x = near.x - 1400 + ((i * 157) % 2800);
      const z = near.z - 900 + ((i * 97) % 1600);
      if (Math.abs(x - ux) < reach && Math.abs(z - uz) < reach && y < canopyY) continue;
      const m = new THREE.Mesh(streak, drop);
      m.position.set(x, y, z);
      m.rotation.z = 0.12;
      scene.add(m);
    }
  }

  // A slow glide in and slightly up; the tall canvas stands further back so the sun and the umbrella both fit.
  const back = narrow ? 1.6 : 1;
  const camera = dolly(
    f,
    dur,
    [near.x - 700, 420, near.z + 2100 * back],
    [near.x - 250, 520, near.z + 1700 * back],
    [near.x + 60, narrow ? 620 : 470, near.z]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

