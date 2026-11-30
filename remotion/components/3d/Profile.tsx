// @ts-nocheck: written by scripts/convert-3d.ts from the flat Profile.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, room, label3d, dolly, STAND, k01, cyc, pop, tall, stone, toon } from "./kit.ts";

// Dots of data stream off a phone into a profile card, filling it row by row; a price appears at the bottom.
// At home: the hooded guy stands looking at his phone while white dots arc off it into a tall profile card standing
// in the living room; its four rows fill one by one, then "$$$" pops up at the card's foot on the hit.
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const disc = (r, d, mat) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 40), mat);
  m.rotation.x = Math.PI / 2;
  return m;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const rows = 4;
  const H = Math.max(dur * 0.2, hit ?? dur * 0.72);
  const filled = k01(f, dur * 0.1, H - 4) * rows;
  const price = k01(f, H, H + dur * 0.08, pop);

  const scene = new THREE.Scene();
  const home = room();
  scene.add(home);
  const { table } = home.userData.at;
  const x0 = table.x, z0 = table.z + 650;

  // The guy, looking down at the phone held out in both hands.
  const S = 1.3;
  const gx = x0 - 650;
  const guy = hooded({ pose: { ...STAND, ls: 65, le: 105, rs: 70, re: 110 }, headDown: 22 });
  guy.scale.setScalar(S);
  guy.position.set(gx, 0, z0);
  scene.add(guy);
  const ph = new THREE.Vector3(gx + 115 * S, 250 * S, z0 + 10);
  const phone = new THREE.Group();
  phone.add(box(80, 140, 14, stone("#1a1a1a", "metal")));
  const scr = box(64, 116, 4, new THREE.MeshBasicMaterial({ color: "#bbbbbb" }));
  scr.position.z = 9;
  phone.add(scr);
  phone.position.copy(ph);
  phone.rotation.set(-0.5, -0.6, 0);
  scene.add(phone);

  // The profile card: a tall panel on two feet, turned a little toward the guy and the camera. It is the glowing thing.
  const cw = 900, ch = 1100;
  const card = new THREE.Group();
  card.position.set(x0 + 420, 0, z0 - 80);
  card.rotation.y = -0.28;
  scene.add(card);
  [-300, 300].forEach((dx) => {
    const leg = box(40, 160, 160, stone("#3a3a3a", "metal"));
    leg.position.set(dx, 80, 0);
    card.add(leg);
  });
  const rim = box(cw + 30, ch + 30, 30, toon("#ffffff"));
  rim.position.y = 160 + ch / 2;
  card.add(rim);
  const face = box(cw - 30, ch - 30, 10, stone("#1a1a1a", "metal"));
  face.position.set(0, 160 + ch / 2, 20);
  card.add(face);
  const top = 160 + ch;
  const L = -cw / 2;
  const put = (m, x, y) => { m.position.set(x, y, 30); card.add(m); };
  put(disc(80, 14, stone("#555555")), L + 140, top - 150);
  put(box(cw - 330, 34, 8, stone("#777777")), L + 260 + (cw - 330) / 2, top - 120);
  put(box((cw - 330) * 0.6, 26, 8, stone("#555555")), L + 260 + (cw - 330) * 0.3, top - 180);
  for (let i = 0; i < rows; i++) {
    const u = Math.min(1, Math.max(0, filled - i));
    const y = top - 330 - i * 140;
    put(disc(30, 12, stone(u > 0 ? "#dddddd" : "#3a3a3a")), L + 100, y);
    const bw = (cw - 220) * Math.max(0.001, u);
    put(box(bw, 52, 10, stone("#999999")), L + 160 + bw / 2, y);
  }
  // The price at the card's foot, popping on the hit.
  const tag = label3d("$$$", 170);
  tag.position.set(0, 250, 45);
  tag.scale.setScalar(price > 0.01 ? 0.6 + price * 0.4 : 0.0001);
  card.add(tag);

  // Data dots arcing from the phone into the card's left edge.
  const end = new THREE.Vector3(card.position.x - cw / 2 * Math.cos(0.28), 160 + ch * 0.55, card.position.z + cw / 2 * Math.sin(0.28) + 40);
  for (let i = 0; i < 8; i++) {
    const u = cyc(f, 30, i * 4);
    const a = (1 - u) * 0.95 * (filled < rows ? 1 : 0.3);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: a }));
    dot.position.set(
      ph.x + (end.x - ph.x) * u,
      ph.y + (end.y - ph.y) * u + Math.sin(u * Math.PI) * 260 + (i % 3) * 50,
      ph.z + (end.z - ph.z) * u + ((i * 97) % 120) - 60,
    );
    scene.add(dot);
  }

  // A slow glide in; the vertical canvas stands further back so the guy and the whole card fit.
  const back = tall(t) ? 1.4 : 1;
  const mid = [x0, 560, z0];
  const camera = dolly(f, dur, [x0 - 500, 950 * back, z0 + 3000 * back], [x0 - 200, 800 * back, z0 + 2500 * back], mid);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

