// @ts-nocheck: written by scripts/convert-3d.ts from the flat Queue.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, dolly, walk, walkRate, k01, tickAt, tall, STAND } from "./kit.ts";

// A line of people outside an office door keeps getting longer as more walk up and join it.
// Three already wait by the lit doorway; four more walk in from the right one by one, the last (the hooded hero) on `hit`;
// the camera glides slowly along the line toward the door.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const mesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The place: a pavement, the office's front wall, and its door lit from inside.
  const floor = mesh(new THREE.PlaneGeometry(9000, 6000), stone("#3a3a3a", "concrete", 10), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  mesh(new THREE.BoxGeometry(7000, 1500, 80), stone("#262626", "concrete", 8), 0, 750, -260);
  mesh(new THREE.BoxGeometry(7000, 40, 140), stone("#555555"), 0, 20, -200);
  const door = -1100;
  mesh(new THREE.BoxGeometry(360, 700, 90), stone("#555555", "metal"), door, 350, -200);
  mesh(new THREE.BoxGeometry(260, 620, 20), new THREE.MeshBasicMaterial({ color: "#dddddd" }), door, 310, -150);
  mesh(new THREE.BoxGeometry(420, 12, 200), stone("#1a1a1a", "fabric"), door, 6, -40);
  for (let i = 0; i < 4; i++) {
    const px = door + 700 + i * 700;
    mesh(new THREE.BoxGeometry(90, 1500, 60), stone("#1a1a1a"), px, 750, -200);
    mesh(new THREE.BoxGeometry(300, 260, 20), new THREE.MeshBasicMaterial({ color: "#555555" }), px + 350, 700, -210);
  }

  // The queue: three already waiting, four more walk up and join, one beat each; the last is the hero.
  const n = 7;
  const gap = 300;
  const far = 1300;
  const amp = 0.7;
  const lastBeat = tickAt(n - 4, n - 3, dur);
  for (let i = 0; i < n; i++) {
    const slot = door + 420 + i * gap;
    let joinAt = i < 3 ? -1 : tickAt(i - 3, n - 3, dur);
    if (i === n - 1 && hit != null) joinAt = Math.max(hit, tickAt(n - 5, n - 3, dur) + 30);
    if (i === n - 1 && hit == null) joinAt = lastBeat;
    const u = joinAt < 0 ? 1 : k01(f, joinAt - 60, joinAt);
    const walking = u > 0 && u < 1;
    const x = slot + (1 - u) * far;
    const ph = (far * u) / walkRate(amp);
    const guy = hooded({
      pose: walking ? walk(ph + i, amp) : { ...STAND, ls: -10 + Math.sin(f / 15 + i) * 4, rs: -6 + Math.sin(f / 18 + i * 2) * 3 },
      headDown: walking ? 0 : 15,
      color: i === n - 1 ? undefined : "#888888",
    });
    guy.position.set(x, 0, 220 + ((i * 97) % 60) - 30);
    guy.rotation.y = Math.PI;
    scene.add(guy);
  }

  // A slow glide along the line toward the door; the tall canvas looks down the line so it recedes in depth.
  const camera = tall(t)
    ? dolly(f, dur, [2500, 820, 2300], [1950, 720, 1800], [-450, 260, 0])
    : dolly(f, dur, [1500, 680, 2700], [850, 580, 2250], [-200, 260, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

