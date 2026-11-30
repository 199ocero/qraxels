// @ts-nocheck: written by scripts/convert-3d.ts from the flat Gate.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, street, stone, toon, dolly, walk, walkRate, k01, tall, STAND, pop } from "./kit.ts";

// A barrier gate lifts and the way opens: on a quiet street a striped boom blocks the road, the hooded
// figure waits before it, the boom swings up (landing on the hit word) as the post light turns on,
// and the figure walks through under it. The camera glides slowly in from a three-quarter angle.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const land = hit ?? dur * 0.5;
  const open = k01(f, Math.min(dur * 0.2, land - 10), land, pop);
  const walkK = k01(f, land, dur * 0.9);

  const scene = new THREE.Scene();
  const road = street(6000);
  scene.add(road);
  const { near, far } = road.userData.at;
  const gx = road.userData.at.road.x;
  const postZ = near.z;
  const boomLen = Math.max(900, Math.abs(near.z - far.z) * 0.75);
  const dir = far.z < near.z ? -1 : 1; // the boom reaches across the road, toward the far side
  const guyZ = postZ + dir * boomLen * 0.45;

  // The post: a solid box on a plinth, with a signal light on top.
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(220, 40, 220), stone("#3a3a3a"));
  plinth.position.set(gx, 20, postZ);
  scene.add(plinth);
  const post = new THREE.Mesh(new THREE.BoxGeometry(130, 340, 130), stone("#555555", "metal"));
  post.position.set(gx, 210, postZ);
  scene.add(post);
  const blink = Math.floor(f / 15) % 2 === 0;
  const lit = open > 0.5;
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(42, 24, 16),
    lit ? new THREE.MeshBasicMaterial({ color: "#ffffff" }) : stone(blink ? "#777777" : "#3a3a3a", "metal")
  );
  lamp.position.set(gx, 430, postZ);
  scene.add(lamp);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 18, 24), stone("#262626", "metal"));
  cap.position.set(gx, 384, postZ);
  scene.add(cap);

  // The boom: pivots on the post's side and swings up about the x axis.
  const pivot = new THREE.Group();
  pivot.position.set(gx, 300, postZ);
  pivot.rotation.x = -dir * open * 80 * (Math.PI / 180);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(56, 56, boomLen), toon("#ffffff"));
  boom.position.set(0, 0, (dir * boomLen) / 2);
  pivot.add(boom);
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(62, 62, boomLen * 0.1), stone("#262626", "metal"));
    band.position.set(0, 0, dir * boomLen * (0.15 + i * 0.22));
    pivot.add(band);
  }
  const weight = new THREE.Mesh(new THREE.BoxGeometry(90, 110, 160), stone("#3a3a3a", "metal"));
  weight.position.set(0, 0, -dir * 110);
  pivot.add(weight);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(50, 50, 150, 20), stone("#1a1a1a", "metal"));
  hub.rotation.z = Math.PI / 2;
  pivot.add(hub);
  scene.add(pivot);

  // Stop line painted on the road just before the gate.
  const line = new THREE.Mesh(new THREE.BoxGeometry(40, 4, boomLen), stone("#999999", "asphalt"));
  line.position.set(gx + 220, 2, postZ + (dir * boomLen) / 2);
  scene.add(line);

  // The figure waits facing the gate (-x), looking up as it lifts, then walks through without sliding.
  const k = tall(t) ? 1.4 : 1.2;
  const ph = walkK * 40;
  const moving = walkK > 0 && walkK < 1;
  const guy = hooded({ pose: moving ? walk(ph) : STAND, headDown: walkK > 0 ? 0 : -12 * open });
  guy.scale.setScalar(k);
  guy.rotation.y = Math.PI;
  guy.position.set(gx + 650 - walkRate() * k * ph, 0, guyZ);
  scene.add(guy);

  // One slow glide in from a three-quarter angle; the tall canvas stands further back.
  const b = tall(t) ? 1.25 : 1;
  const camera = dolly(
    f,
    dur,
    [gx + 1600 * b, 950 * b, guyZ + 2700 * b],
    [gx + 1000 * b, 720 * b, guyZ + 2100 * b],
    [gx + 50, 260, guyZ]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

