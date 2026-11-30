// @ts-nocheck: written by scripts/convert-3d.ts from the flat Tunnel.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, walk, walkRate, STAND, k01, pop, tall } from "./kit.ts";

// A long tunnel; the hooded walker heads away from us toward the light at its far end, which grows as they go
// and swells on the hit. The camera follows behind and drops back a little, so the walker gets smaller against the light.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const H = hit ?? dur * 0.5;
  const scene = new THREE.Scene();

  // The tunnel: a dark floor, straight walls and a half-round vault, running away from the camera along -z.
  const R = 800, WALL = 650, Z0 = 2500, Z1 = -7000, LEN = Z0 - Z1, MID = (Z0 + Z1) / 2;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * R, 20, LEN), stone("#262626", "concrete", 12));
  floor.position.set(0, -10, MID);
  floor.receiveShadow = true;
  scene.add(floor);
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(40, WALL, LEN), stone("#3a3a3a", "concrete", 12));
    wall.position.set(sx * (R + 20), WALL / 2, MID);
    wall.receiveShadow = true;
    scene.add(wall);
    // A rail along each side of the floor.
    const rail = new THREE.Mesh(new THREE.BoxGeometry(30, 24, LEN), stone("#555555", "metal", 8));
    rail.position.set(sx * 360, 12, MID);
    scene.add(rail);
  }
  const vaultGeo = new THREE.CylinderGeometry(R + 20, R + 20, LEN, 40, 1, true, Math.PI / 2, Math.PI);
  const vault = new THREE.Mesh(vaultGeo, stone("#2a2a2a", "concrete", 12));
  vault.material.side = THREE.DoubleSide;
  vault.rotation.x = Math.PI / 2;
  vault.position.set(0, WALL, MID);
  vault.receiveShadow = true;
  scene.add(vault);

  // Arched ribs every 700, each with two pillars down to the floor: they stream past as the walker goes.
  const ribMat = stone("#555555", "concrete", 2);
  for (let i = 0; i < 13; i++) {
    const z = Z0 - 300 - i * 700;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R - 30, 45, 8, 28, Math.PI), ribMat);
    rib.position.set(0, WALL, z);
    scene.add(rib);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(90, WALL, 90), ribMat);
      post.position.set(sx * (R - 30), WALL / 2, z);
      post.castShadow = true;
      scene.add(post);
    }
  }

  // The light at the end: the one bright thing. It grows the whole walk and swells on the hit.
  const grow = k01(f, 0, dur * 0.9);
  const flare = k01(f, H - 12, H + 18, pop);
  const sc = 0.35 + 0.35 * grow + 0.3 * flare;
  const light = new THREE.Mesh(new THREE.CircleGeometry(1, 56), new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false }));
  light.scale.set(R * 0.85 * sc, (R + WALL * 0.6) * sc, 1);
  light.position.set(0, WALL * 0.85, Z1 + 40);
  scene.add(light);
  // The tunnel mouth: a dark frame around the light, so it reads as the way out.
  const mouth = new THREE.Mesh(new THREE.RingGeometry(R * 1.02, R * 2.2, 48), stone("#1a1a1a", "concrete", 2));
  mouth.position.set(0, WALL, Z1 + 20);
  scene.add(mouth);

  // The walker, seen from behind, walking toward the light; walkRate keeps the feet planted. Stops at 90%.
  const ph = Math.min(f, dur * 0.9) * 0.1;
  const walking = f < dur * 0.9;
  const d = walkRate() * ph;
  const guy = hooded({ pose: walking ? walk(ph) : STAND, headDown: -8 });
  guy.rotation.y = Math.PI / 2; // faces -z, away from the camera
  guy.position.set(0, 0, -d);
  scene.add(guy);

  // The camera follows behind, falling back a little; a slight sideways drift shows the depth of the ribs.
  const back = tall(t) ? 1.45 : 1;
  const camera = new THREE.PerspectiveCamera(50, 1, 10, 20000);
  const u = f / Math.max(1, dur);
  camera.position.set(180 - 260 * u, 520 + (back - 1) * 200, -d * 0.8 + 1300 * back);
  camera.lookAt(0, 380, -d - 2600);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

