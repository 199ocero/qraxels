// @ts-nocheck: written by scripts/convert-3d.ts from the flat Quarry.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, k01, tall } from "./kit.ts";

// Wedges hammered into a line of slots split a block off the bedrock: the worker swings at the wedges, they sink as
// a crack runs down the rock face, and on the hit the block parts from the bedrock and tips away.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const at = hit ?? dur * 0.6;
  const crack = k01(f, 0, at);
  const split = k01(f, at, Math.min(at + dur * 0.25, dur * 0.9));
  const scene = new THREE.Scene();
  const H = 420;
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // The quarry pit: floor, a dark cliff behind, loose blocks lying about.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 12));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(box(7000, 1700, 400, stone("#1a1a1a", "concrete", 8), 0, 850, -1700));
  [[2300, -600, 300], [2700, 500, 220], [-2600, 1300, 260], [1900, 1500, 180]].forEach(([x, z, s], i) => {
    const b = box(s * 1.6, s, s * 1.1, stone("#3a3a3a"), x, s / 2, z);
    b.rotation.y = i * 0.7;
    scene.add(b);
  });

  // The bedrock ledge the worker stands on; its right face is the line of slots.
  const rockMat = stone("#3a3a3a", "concrete", 5);
  scene.add(box(2400, H, 1600, rockMat, -1200, H / 2, 0));
  // The crack running down the front face, and the slot line along the top.
  const black = stone("#000000");
  if (crack > 0) scene.add(box(16, H * crack, 20, black, 0, H - (H * crack) / 2, 801));
  scene.add(box(18, 4, 1600, black, 0, H + 2, 0));

  // The block being split off: pivots on its far bottom edge, slides out and tips away on the hit.
  const pivot = new THREE.Group();
  pivot.position.set(1306 + split * 260, 0, 0);
  pivot.rotation.z = -split * 0.11;
  pivot.add(box(1300, H, 1600, stone("#555555", "concrete", 4), -650, H / 2, 0));
  scene.add(pivot);

  // The wedges (the one bright thing): sink into the slots as the crack spreads, then sit loose once it splits.
  const wedgeMat = toon("#dddddd");
  [-560, -280, 0, 280, 560].forEach((z) => {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(34, 6, 110, 4), wedgeMat);
    g.rotation.y = Math.PI / 4;
    g.position.set(split * 40, H + 60 - crack * 45, z);
    g.castShadow = true;
    scene.add(g);
  });

  // Chips thrown off the line as it parts.
  if (split > 0)
    Array.from({ length: 7 }, (_, i) => {
      const u = Math.min(1, split * 1.6);
      const y = Math.max(18, H + 20 + 260 * u - 700 * u * u);
      scene.add(box(36, 30, 36, stone("#777777"), 40 + u * (120 + ((i * 97) % 220)), y, ((i * 211) % 1300) - 650));
    });

  // The worker swings the hammer down onto the wedge in front of them until the block goes, then rests.
  const sc = 1.25;
  const lift = f < at ? 0.5 + 0.5 * Math.cos((2 * Math.PI * f) / 20) : 0;
  const hand = [80 - 80 * lift, -230 * lift]; // figure units, hip at 0,0, up is negative
  const a = (145 - 190 * lift) * (Math.PI / 180); // hammer direction: 0 = up, 90 = forward
  const handle = 170;
  const gx = -(80 * sc + Math.sin(145 * (Math.PI / 180)) * handle);
  const gz = 280;
  const guy = hooded({ pose: { ...STAND, t: 10 + 25 * (1 - lift) }, hands: [hand, hand], headDown: 15 });
  guy.scale.setScalar(sc);
  guy.position.set(gx, H, gz);
  scene.add(guy);
  const hammer = new THREE.Group();
  hammer.position.set(gx + hand[0] * sc, H + (185 - hand[1]) * sc, gz + 30);
  hammer.rotation.z = -a;
  const stick = box(16, handle, 16, stone("#999999", "wood"), 0, handle / 2, 0);
  hammer.add(stick);
  hammer.add(box(80, 46, 46, stone("#bbbbbb", "metal"), 0, handle, 0));
  scene.add(hammer);

  // One slow glide in from front-right; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f,
    dur,
    [1500 * back, H + 1000 * back, 3200 * back],
    [800 * back, H + 750 * back, 2500 * back],
    [150, H + 120, 200],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

