// @ts-nocheck: written by scripts/convert-3d.ts from the flat Servers.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, walk, walkRate, k01, cyc, tall } from "./kit.ts";

// Rows of data-centre racks blink and hum; heat shimmers up off them, more and more.
// The character walks up to the front row and looks up as the heat climbs; it peaks on `hit` and keeps growing to ~85%.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const h = hit ?? dur * 0.5;
  const heat = 0.15 + 0.6 * k01(f, 0, h) + 0.25 * k01(f, h, dur * 0.85);
  const scene = new THREE.Scene();
  const add = (geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The data-hall floor.
  const floor = add(new THREE.PlaneGeometry(7000, 7000), stone("#262626", "concrete", 10), 0, 0, 0, false);
  floor.rotation.x = -Math.PI / 2;

  // Front row: three tall racks, each with server slots and a blinking light.
  const rackMat = stone("#1a1a1a", "metal");
  const slotMat = stone("#3a3a3a", "metal");
  const ledOn = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const ledOff = new THREE.MeshBasicMaterial({ color: "#555555" });
  const rackW = 500, rackH = 1100, rackD = 500;
  const xs = [-540, 0, 540];
  xs.forEach((x, r) => {
    add(new THREE.BoxGeometry(rackW, rackH, rackD), rackMat, x, rackH / 2, 0);
    for (let i = 0; i < 6; i++) {
      const y = rackH - 140 - i * 160;
      add(new THREE.BoxGeometry(430, 110, 24), slotMat, x, y, rackD / 2 + 8);
      const on = ((i * 7 + r * 13 + Math.floor(f / 4)) % 6) < 3;
      add(new THREE.SphereGeometry(20, 12, 8), on ? ledOn : ledOff, x + 160, y, rackD / 2 + 28, false);
    }
  });

  // A second row further back, fading into the haze, for depth.
  for (let i = 0; i < 5; i++) {
    add(new THREE.BoxGeometry(rackW, rackH, rackD), rackMat, -1100 + i * 550, rackH / 2, -1500);
  }

  // Heat shimmer: wavy ribbons rising off the racks, taller and livelier as the heat climbs (the one bright thing).
  const heatMat = toon("#ffffff");
  for (let i = 0; i < 5; i++) {
    const u = cyc(f, 30, i * 6);
    const sway = Math.sin(f * 0.08 + i * 1.7) * 30;
    const pts = Array.from({ length: 6 }, (_, k) => new THREE.Vector3(Math.sin(k * 1.4 + f * 0.12 + i) * 45, k * 70, 0));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 16, 8);
    const m = add(tube, heatMat, -600 + i * 300 + sway, rackH + 40 + u * 220 * heat, 40, false);
    const sc = heat * (0.55 + 0.45 * Math.sin(u * Math.PI));
    m.scale.set(0.6 + 0.4 * heat, Math.max(0.05, sc * 1.6), 1);
  }

  // The character walks up in front of the racks, then stops and looks up at the heat.
  const k = 1.25;
  const go = k01(f, 0, dur * 0.4);
  const ph = go * 24;
  const guy = hooded({ pose: go < 1 ? walk(ph) : undefined, headDown: go < 1 ? 0 : -25 });
  guy.scale.setScalar(k);
  guy.position.set(-260 - walkRate() * k * 24 + walkRate() * k * ph, 0, 750);
  guy.rotation.y = go < 1 ? 0 : (Math.PI / 4) * k01(f, dur * 0.4, dur * 0.5);
  scene.add(guy);

  // A slow glide in and across; the vertical canvas stands further back so the row and the character fit.
  const back = tall(t) ? 1.75 : 1;
  const camera = dolly(f, dur, [-1000, 800 * back, 2900 * back], [-250, 650 * back, 2300 * back], [0, 620, 0]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

