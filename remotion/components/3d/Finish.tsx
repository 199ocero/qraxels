// @ts-nocheck: written by scripts/convert-3d.ts from the flat Finish.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, run, mix, VICTORY, k01, tall } from "./kit.ts";

// Breaking the finish-line tape, arms up: the runner sprints head-on down the track toward the camera,
// snaps the glowing tape on the hit, the two halves swing away, and the arms go up in victory.
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const broke = hit ?? dur * 0.5;
  const TAPE_Y = 250, POST = 540, HALF = 500;

  // The track: dark asphalt, lane lines running toward the camera, low barriers, a checkered finish strip.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), stone("#262626", "asphalt", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const line = stone("#777777");
  [-1000, -500, 0, 500, 1000].forEach((x) => { if (x) scene.add(box(14, 2, 7000, line, x, 1, -1000)); });
  [-1, 1].forEach((d) => scene.add(box(40, 90, 6000, stone("#3a3a3a", "metal"), d * 1300, 45, -1500)));
  for (let i = 0; i < 20; i++) {
    const col = i % 10, row = Math.floor(i / 10);
    scene.add(box(100, 3, 60, stone((col + row) % 2 ? "#dddddd" : "#1a1a1a"), -450 + col * 100, 2, -30 + row * 60));
  }

  // The finish gantry: two posts, a crossbar and the word on it.
  const metal = stone("#999999", "metal");
  [-1, 1].forEach((d) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(24, 28, 900, 16), metal);
    post.position.set(d * POST, 450, 0);
    post.castShadow = true;
    scene.add(post);
  });
  scene.add(box(1200, 170, 30, stone("#3a3a3a", "metal"), 0, 900, 0));
  const sign = label3d("FINISH", 120, "#dddddd");
  sign.position.set(0, 900, 20);
  scene.add(sign);

  // A few spectators behind the barriers.
  [[-1700, -600], [-1600, -1300], [1650, -500], [1750, -1200]].forEach(([x, z], i) => {
    const e = hooded({ color: "#888888", pose: mix(undefined ?? {}, VICTORY, k01(f, broke + 4 + i * 3, broke + 20 + i * 3)) });
    e.position.set(x, 0, z);
    e.rotation.y = x < 0 ? -0.4 : -Math.PI + 0.4;
    e.scale.setScalar(0.9);
    scene.add(e);
  });

  // The runner: steady sprint up to the line, reaching it on the hit, then easing to a stop.
  const START = 900;
  const v = START / Math.max(broke, 1);
  const L = Math.max(dur * 0.22, 10);
  const u = Math.min(Math.max(f - broke, 0), L);
  const z = f < broke ? -START + v * f : v * u - (v * u * u) / (2 * L);
  const ph = (z + START) / 40;
  const up = k01(f, broke, Math.min(broke + dur * 0.18, dur * 0.88));
  const guy = hooded({ pose: f < broke ? run(ph) : mix(run(ph), VICTORY, up), headDown: f < broke ? 10 : -15 * up });
  guy.rotation.y = -Math.PI / 2;
  guy.scale.setScalar(1.1);
  guy.position.set(0, 0, z);
  scene.add(guy);

  // The tape: the one bright toon thing. Whole until the hit, then two halves swing forward and droop.
  const tapeMat = toon("#ffffff");
  const kb = k01(f, broke, broke + 18);
  const flutter = f < broke ? 0 : Math.sin(f * 0.35) * 0.06 * kb;
  if (f < broke) {
    scene.add(box(POST * 2, 14, 6, tapeMat, 0, TAPE_Y + Math.sin(f * 0.2) * 4, 0));
  } else {
    [-1, 1].forEach((d) => {
      const g = new THREE.Group();
      g.position.set(d * POST, TAPE_Y, 0);
      g.rotation.order = "YZX";
      g.rotation.set(0, d * -(0.95 * kb + flutter), d * -(0.55 * kb + flutter));
      g.add(box(HALF, 14, 6, tapeMat, -d * HALF / 2, 0, 0));
      scene.add(g);
    });
  }

  // A slow glide in and down toward the line; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.5 : 1;
  const camera = dolly(f, dur, [900, 520 * back, 2700 * back], [450, 400 * back, 2200 * back], [0, 330, -250]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

