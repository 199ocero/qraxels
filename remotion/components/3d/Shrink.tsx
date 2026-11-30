// @ts-nocheck: written by scripts/convert-3d.ts from the flat Shrink.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, store, label3d, stone, toon, dolly, k01, tall, STAND } from "./kit.ts";

// In a store aisle: a product box shrinks inside the dashed outline of its old size while its hanging $4.99 tag
// swings and stays exactly the same; the shopper beside it watches; the camera glides slowly across.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const shop = store();
  scene.add(shop);
  const { aisle } = shop.userData.at;
  const bx = aisle.x;
  const bz = aisle.z + 200;

  // The shrink runs across the middle of the scene, centred on the hit, done by ~85%.
  const mid = hit ?? dur * 0.5;
  const a = Math.max(0, mid - dur * 0.3);
  const b = Math.min(dur * 0.85, Math.max(a + 10, mid + dur * 0.3));
  const k = k01(f, a, b);

  // Old size: 420 wide, 640 tall, 300 deep, standing on a low plinth.
  const W = 420, H = 640, Dp = 300, base = 40;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(700, base, 500), stone("#262626"));
  plinth.position.set(bx, base / 2, bz);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  scene.add(plinth);

  // The dashed outline of the old box.
  const ghostGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, Dp));
  const ghost = new THREE.LineSegments(ghostGeo, new THREE.LineDashedMaterial({ color: "#777777", dashSize: 30, gapSize: 22 }));
  ghost.computeLineDistances();
  ghost.position.set(bx, base + H / 2, bz);
  scene.add(ghost);

  // The product box, scaled from its bottom so it stays on the plinth.
  const sw = 1 - k * 0.25, sh = 1 - k * 0.3;
  const prod = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, Dp), stone("#999999", "concrete", 1));
  body.position.y = H / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  prod.add(body);
  const logo = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.25, W * 0.25, 8, 40), stone("#3a3a3a"));
  logo.rotation.x = Math.PI / 2;
  logo.position.set(0, H * 0.6, Dp / 2 + 4);
  prod.add(logo);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 36, 8), stone("#555555"));
  stripe.position.set(0, H * 0.25, Dp / 2 + 4);
  prod.add(stripe);
  prod.scale.set(sw, sh, sw);
  prod.position.set(bx, base, bz);
  scene.add(prod);

  // The price tag hangs to the right of the box, swinging gently, never changing: the one bright thing.
  const pivot = new THREE.Group();
  pivot.position.set(bx + 520, base + H + 160, bz);
  pivot.rotation.z = Math.sin(f / 15) * 0.09;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 150, 8), stone("#bbbbbb", "metal"));
  cord.position.y = -75;
  pivot.add(cord);
  const card = new THREE.Mesh(new THREE.BoxGeometry(300, 200, 12), toon("#dddddd"));
  card.position.y = -250;
  card.castShadow = true;
  pivot.add(card);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 14, 16), stone("#000000"));
  hole.rotation.x = Math.PI / 2;
  hole.position.set(0, -170, 2);
  pivot.add(hole);
  const price = label3d("$4.99", 95, "#1a1a1a");
  price.position.set(0, -265, 10);
  pivot.add(price);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12), stone("#555555"));
  bar.position.set(0, 4, 0);
  pivot.add(bar);
  scene.add(pivot);
  // The rail the tag hangs from.
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 400, 8), stone("#777777", "metal"));
  rail.rotation.z = Math.PI / 2;
  rail.position.set(bx + 520, base + H + 160, bz);
  scene.add(rail);

  // The shopper stands left of the box, looking at it, a hand half raised.
  const guy = hooded({ pose: { ...STAND, rs: 30 + Math.sin(f / 40) * 6, re: 55 }, headDown: 8 });
  guy.position.set(bx - 620, 0, bz + 120);
  scene.add(guy);

  // A slow glide across the front; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f,
    dur,
    [bx - 500, 650 * back, bz + 2600 * back],
    [bx + 250, 600 * back, bz + 2200 * back],
    [bx, 360, bz],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

