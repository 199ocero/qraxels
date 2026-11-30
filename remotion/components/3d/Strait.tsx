// @ts-nocheck: written by scripts/convert-3d.ts from the flat Strait.
import { useCurrentFrame, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, label3d, dolly, k01, tall, STAND, mix } from "./kit.ts";

// A tanker steams through a narrow strait; a barrier drops across it and the oil price arrow shoots up.
const climb = { easing: Easing.in(Easing.quad) };
const settle = { easing: Easing.out(Easing.cubic) };

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const shut = k01(f, h - dur * 0.13, h, settle);
  const sail = k01(f, 0, h - dur * 0.15, settle);
  const rise = k01(f, h + 4, dur * 0.9, climb);
  const scene = new THREE.Scene();

  // The sea: a dark plane with slow swell strips drifting along the channel.
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(12000, 8000), stone("#262626", "asphalt", 10));
  sea.rotation.x = -Math.PI / 2;
  sea.receiveShadow = true;
  scene.add(sea);
  const foam = stone("#555555");
  for (let i = 0; i < 14; i++) {
    const x = ((i * 830 + f * (5 + (i % 3))) % 7000) - 3500;
    scene.add(box(360, 4, 18, foam, x, 3, -650 + ((i * 97) % 1200)));
  }

  // The two shores of the narrow strait: a cliff wall behind, a stone quay in front.
  const rock = stone("#3a3a3a", "concrete", 4);
  [[-3000, 900], [-2100, 650], [-1200, 780], [-300, 560], [600, 700], [1500, 980], [2500, 820], [3400, 1100]].forEach(([x, ht], i) =>
    scene.add(box(1000, ht, 900 + (i % 2) * 200, rock, x, ht / 2, -1300 - (i % 3) * 80)));
  scene.add(box(3400, 1500, 1600, rock, -4600, 750, -200));
  scene.add(box(3000, 1700, 1600, rock, 4400, 850, -300));
  const quay = box(9000, 80, 1500, stone("#1a1a1a", "concrete", 8), 0, 40, 1500);
  scene.add(quay);

  // The tanker: long low hull, bow wedge, stern bridge, four tank domes; it bobs and sails to the barrier.
  const ship = new THREE.Group();
  const hullM = stone("#555555", "metal", 3);
  ship.add(box(1800, 220, 420, hullM, 0, 90, 0));
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(210, 210, 220, 3), hullM);
  bow.rotation.y = Math.PI / 6;
  bow.scale.set(1.4, 1, 1);
  bow.position.set(900, 90, 0);
  bow.castShadow = true;
  ship.add(bow);
  ship.add(box(1800, 14, 400, stone("#777777", "metal"), 0, 206, 0));
  ship.add(box(260, 300, 360, stone("#999999", "metal"), -700, 360, 0));
  ship.add(box(80, 160, 80, stone("#777777", "metal"), -760, 590, 0));
  [-380, -60, 260, 580].forEach((x) => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(140, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), stone("#777777", "metal"));
    d.scale.set(1, 0.55, 1);
    d.position.set(x, 212, 0);
    d.castShadow = true;
    ship.add(d);
  });
  ship.position.set(-2500 + sail * 1950, Math.sin(f / 10) * 8, 0);
  ship.rotation.x = Math.sin(f / 14) * 0.012;
  scene.add(ship);

  // The barrier: a boom on two posts, lowered across the channel until it lies on the water.
  const bar = 620;
  const steel = stone("#bbbbbb", "metal");
  scene.add(box(70, 1300, 70, steel, bar, 650, -800));
  scene.add(box(70, 1300, 70, steel, bar, 650, 760));
  const boom = new THREE.Group();
  boom.add(box(60, 60, 1560, steel, 0, 0, 0));
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(55, 16, 12), stone("#dddddd", "metal"));
    b.position.set(0, -60, -660 + i * 220);
    b.castShadow = true;
    boom.add(b);
  }
  boom.position.set(bar, 110 + (1 - shut) * 1000, -20);
  scene.add(boom);

  // The oil price arrow: a short stub that shoots up and to the right once the strait is shut.
  const len = 160 + rise * 900;
  const arrow = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, len, 16), toon("#ffffff"));
  shaft.position.y = len / 2;
  arrow.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(95, 190, 20), toon("#ffffff"));
  head.position.y = len + 90;
  arrow.add(head);
  arrow.position.set(-350, 520, -300);
  arrow.rotation.z = -0.45;
  arrow.scale.setScalar(0.6 + 0.4 * k01(f, h, h + 12, settle));
  scene.add(arrow);
  const oil = label3d("OIL", 220, rise > 0 ? "#ffffff" : "#777777");
  oil.position.set(350, 760, -300);
  scene.add(oil);

  // The hooded watcher on the quay, looking out; an arm comes up toward the price as it climbs.
  const guy = hooded({ pose: mix(STAND, { ...STAND, rs: 140, re: 150 }, rise), headDown: -12 * rise });
  guy.scale.setScalar(1.35);
  guy.position.set(-1250, 80, 1050);
  guy.rotation.y = 0.35;
  scene.add(guy);

  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(f, dur, [-1100, 950 * back, 3900 * back], [-500, 800 * back, 3200 * back], [-300, 380, 200]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

