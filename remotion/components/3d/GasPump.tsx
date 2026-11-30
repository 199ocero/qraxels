// @ts-nocheck: written by scripts/convert-3d.ts from the flat GasPump.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, k01, tall, STAND, pop } from "./kit.ts";

// A gas pump: the dollars and gallons spin up while the price per gallon on top jumps.
// A forecourt at a small station: the hooded driver stands by the pump filling a car, the dollar counter
// and the gallon bar climb, and on the hit the price sign over the pump jumps from $3.19 to $4.59.
const usd = (n, dp = 0) => `$${n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
const climb = { easing: Easing.in(Easing.quad) };

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
const wheel = (x, z, mat) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(150, 150, 120, 24), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, 150, z);
  m.castShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const H = hit ?? dur * 0.5;
  const k = k01(f, dur * 0.08, dur * 0.9, climb);
  const jump = k01(f, H - dur * 0.05, H, pop);
  const scene = new THREE.Scene();

  // The forecourt floor, a raised island under the pump, and the station kiosk far behind.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), stone("#3a3a3a", "concrete", 10));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const curb = stone("#555555");
  scene.add(box(900, 60, 520, curb, -500, 30, 0));
  scene.add(box(2600, 900, 800, stone("#262626"), -700, 450, -3200));
  scene.add(box(2800, 80, 900, stone("#1a1a1a"), -700, 940, -3200));
  scene.add(box(2000, 300, 10, new THREE.MeshBasicMaterial({ color: "#bbbbbb" }), -700, 520, -2795));
  scene.add(box(700, 60, 420, curb, -2600, 30, -1200));
  scene.add(box(380, 1100, 260, stone("#262626", "metal"), -2600, 610, -1200));

  // The pump: a tall metal cabinet with a dark screen, three buttons and a holster on its side.
  const metal = stone("#555555", "metal");
  scene.add(box(500, 1300, 320, metal, -500, 710, 0));
  scene.add(box(420, 360, 20, stone("#000000", "metal"), -500, 1060, 165));
  scene.add(box(80, 200, 120, stone("#262626", "metal"), -210, 760, 40));
  [0, 1, 2].forEach((i) => scene.add(box(80, 80, 20, stone("#262626", "metal"), -610 + i * 110, 780, 165)));

  // The dollars spinning up, and the gallons as a bar filling under them.
  const dollars = label3d(usd(k * 92, 2), 120, "#ffffff");
  dollars.position.set(-500, 1100, 180);
  scene.add(dollars);
  scene.add(box(360, 34, 10, stone("#262626"), -500, 930, 178));
  const fill = box(360, 34, 12, new THREE.MeshBasicMaterial({ color: "#dddddd" }), -500, 930, 180);
  fill.scale.x = Math.max(0.001, k);
  fill.position.x = -500 - 180 * (1 - k);
  scene.add(fill);

  // The price sign on top: the one bright thing; it pops as the price jumps on the hit.
  const sign = new THREE.Group();
  sign.add(box(680, 230, 40, toon("#ffffff"), 0, 0, 0));
  const price = label3d(jump > 0.5 ? "$4.59/GAL" : "$3.19/GAL", 130, jump > 0.5 ? "#000000" : "#777777");
  price.position.set(0, 0, 30);
  sign.add(price);
  sign.position.set(-500, 1530, 0);
  sign.scale.setScalar(1 + 0.15 * jump * (1 - jump) * 4);
  scene.add(sign);

  // The car being filled, side-on behind the driver.
  const paint = stone("#262626", "metal");
  scene.add(box(1800, 450, 800, paint, 1050, 375, -520));
  scene.add(box(1000, 340, 740, stone("#1a1a1a", "metal"), 1150, 770, -520));
  const tyre = stone("#000000", "fabric");
  [[450, -100], [1650, -100], [450, -940], [1650, -940]].forEach(([x, z]) => scene.add(wheel(x, z, tyre)));

  // The hose sags from the holster to the car's filler, nozzle in.
  const hose = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-210, 660, 60), new THREE.Vector3(-120, 110, 260),
    new THREE.Vector3(200, 130, 200), new THREE.Vector3(340, 470, -60), new THREE.Vector3(360, 520, -110),
  ]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(hose, 40, 18, 10), stone("#1a1a1a", "fabric"));
  tube.castShadow = true;
  scene.add(tube);
  scene.add(box(60, 60, 140, stone("#777777", "metal"), 360, 530, -100));

  // The driver, between pump and car, turned toward the pump, looking up at the price.
  const guy = hooded({ pose: STAND, headDown: -12 - 6 * jump });
  guy.scale.setScalar(1.3);
  guy.position.set(180, 0, 380);
  guy.rotation.y = -2.2;
  scene.add(guy);

  // One slow glide in; the tall canvas stands further back and a little higher.
  const b = tall(t) ? 1.3 : 1;
  const tx = tall(t) ? -200 : -100;
  const camera = dolly(f, dur, [tx - 1000, 1000 * b, 3300 * b], [tx - 350, 900 * b, 2700 * b], [tx, 850, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

