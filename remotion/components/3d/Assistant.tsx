// @ts-nocheck: written by scripts/convert-3d.ts from the flat Assistant.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, room, label3d, dolly, STAND, mix, k01, cyc, pop, tall } from "./kit.ts";

// A phone chat: you ask, the assistant thinks, then answers with one product, and the cart fills.
// In a living room a giant phone stands on the floor; the hooded shopper beside it taps BUY and an empty cart fills.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const buyAt = hit ?? dur * 0.7;
  const replyAt = Math.max(dur * 0.12, Math.min(dur * 0.4, buyAt - dur * 0.25));
  const ask = k01(f, dur * 0.05, Math.min(dur * 0.15, replyAt - 4), pop);
  const think = f > Math.min(dur * 0.18, replyAt - 10) && f < replyAt;
  const reply = k01(f, replyAt, replyAt + dur * 0.1, pop);
  const buy = k01(f, buyAt, buyAt + dur * 0.08, pop);
  const tap = k01(f, buyAt - 14, buyAt) * (1 - k01(f, buyAt + 12, buyAt + 30));

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const vis = (g, k) => { g.scale.setScalar(Math.max(0.001, k)); g.visible = k > 0.01; return g; };

  const scene = new THREE.Scene();
  const home = room();
  scene.add(home);
  const { table } = home.userData.at;
  const P = new THREE.Vector3(table.x + 200, 0, table.z + 550);

  // The phone: a tall dark slab standing on the floor, its screen facing the camera.
  const phone = new THREE.Group();
  phone.position.set(P.x, 0, P.z);
  phone.rotation.x = -0.06;
  phone.add(box(720, 1320, 60, new THREE.MeshStandardMaterial({ color: "#1a1a1a", metalness: 0.4, roughness: 0.5 }), 0, 680, 0));
  phone.add(box(640, 1220, 4, new THREE.MeshBasicMaterial({ color: "#262626" }), 0, 680, 32));
  phone.add(box(160, 26, 6, new THREE.MeshBasicMaterial({ color: "#3a3a3a" }), 0, 1255, 36));
  scene.add(phone);

  // You ask: a bubble pops in at the top right with two lines of "text".
  const q = new THREE.Group();
  q.position.set(110, 1120, 44);
  q.add(box(360, 120, 16, new THREE.MeshBasicMaterial({ color: "#555555" }), 0, 0, 0));
  q.add(box(220, 18, 6, new THREE.MeshBasicMaterial({ color: "#bbbbbb" }), -30, 22, 10));
  q.add(box(140, 18, 6, new THREE.MeshBasicMaterial({ color: "#bbbbbb" }), -70, -18, 10));
  phone.add(vis(q, ask));

  // The assistant thinks: three dots pulse.
  if (think) [0, 1, 2].forEach((i) => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(22, 16, 12), new THREE.MeshBasicMaterial({ color: "#dddddd" }));
    d.position.set(-220 + i * 65, 960, 46);
    d.scale.setScalar(0.5 + 0.6 * cyc(f, 18, i * 6));
    phone.add(d);
  });

  // The answer: one product card with a picture, five stars and a BUY button.
  const card = new THREE.Group();
  card.position.set(-20, 560, 44);
  card.add(box(520, 640, 16, new THREE.MeshBasicMaterial({ color: "#3a3a3a" }), 0, 0, 0));
  card.add(box(420, 260, 10, new THREE.MeshBasicMaterial({ color: "#555555" }), 0, 140, 12));
  const peak = new THREE.Mesh(new THREE.ConeGeometry(90, 140, 3), new THREE.MeshBasicMaterial({ color: "#999999" }));
  peak.position.set(0, 120, 20);
  card.add(peak);
  [0, 1, 2, 3, 4].forEach((i) => {
    const st = box(34, 34, 8, new THREE.MeshBasicMaterial({ color: "#ffffff" }), -150 + i * 75, -60, 14);
    st.rotation.z = Math.PI / 4;
    card.add(st);
  });
  const lit = buy > 0.5;
  const btn = box(400, 90, 30, new THREE.MeshToonMaterial({ color: lit ? "#ffffff" : "#555555" }), 0, -220, 20 - tap * 12);
  card.add(btn);
  const word = label3d("BUY", 60, lit ? "#1a1a1a" : "#dddddd");
  word.position.set(0, -248, 40 - tap * 12);
  card.add(word);
  phone.add(vis(card, reply));

  // The cart beside the phone, empty until BUY, then two parcels drop in.
  const cart = new THREE.Group();
  cart.position.set(P.x + 720, 0, P.z + 80);
  const metal = new THREE.MeshStandardMaterial({ color: "#999999", metalness: 0.6, roughness: 0.4 });
  cart.add(box(460, 16, 320, metal, 0, 250, 0));
  cart.add(box(460, 260, 14, metal, 0, 380, 160), box(460, 260, 14, metal, 0, 380, -160));
  cart.add(box(14, 260, 320, metal, -230, 380, 0), box(14, 260, 320, metal, 230, 380, 0));
  cart.add(box(20, 240, 20, metal, -290, 520, 0), box(20, 20, 300, metal, -290, 640, 0));
  [[-180, 140], [180, 140], [-180, -140], [180, -140]].forEach(([x, z]) => {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 24, 20), new THREE.MeshStandardMaterial({ color: "#262626" }));
    wh.rotation.x = Math.PI / 2;
    wh.position.set(x, 40, z);
    cart.add(wh);
    cart.add(box(16, 200, 16, metal, x, 150, z));
  });
  [0, 1].forEach((i) => {
    const fall = k01(f, buyAt + 6 + i * 8, buyAt + 22 + i * 8);
    if (fall <= 0) return;
    const parcel = box(200, 150, 180, new THREE.MeshStandardMaterial({ color: "#bbbbbb", roughness: 0.9 }), -90 + i * 170, 335 + i * 40 + (1 - fall * fall) * 600, -20 + i * 30);
    parcel.rotation.y = i * 0.4;
    cart.add(parcel);
  });
  scene.add(cart);

  // The shopper stands at the phone's left, looking up at the chat, and reaches out to tap BUY.
  const guy = hooded({ pose: mix(STAND, { ...STAND, t: 8, rs: 110, re: 120 }, tap), headDown: -12 });
  guy.scale.setScalar(1.25);
  guy.position.set(P.x - 640, 0, P.z + 220);
  guy.rotation.y = -0.3;
  scene.add(guy);

  // One slow glide across; the tall canvas stands further back so the phone, shopper and cart all fit.
  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(f, dur,
    [P.x - 700, 950 * back, P.z + 3100 * back],
    [P.x + 350, 800 * back, P.z + 2650 * back],
    [P.x + 40, 560, P.z]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

