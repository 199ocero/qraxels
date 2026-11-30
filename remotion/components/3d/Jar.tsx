// @ts-nocheck: written by scripts/convert-3d.ts from the flat Jar.
import { useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Frame, Three, StatCounter, hooded, room, stone, toon, label3d, dolly, STAND, mix, k01, cyc, stage, tall } from "./kit.ts";

// Coins drop into a glass jar that keeps filling: in the living room, the hooded saver stands by a big glass jar
// on the coffee table and drops one bright coin after another; the stack inside climbs from a tenth to near the brim.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const s = stage(t);
  const scene = new THREE.Scene();
  const home = room();
  scene.add(home);
  const { table } = home.userData.at;

  // The jar: an open glass cylinder on the table, a thick rim at the mouth.
  const R = 190, H = 470;
  const base = new THREE.Vector3(table.x, table.y, table.z + 40);
  const glass = stone("#dddddd", "metal").clone();
  glass.transparent = true;
  glass.opacity = 0.22;
  glass.side = THREE.DoubleSide;
  glass.depthWrite = false;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 48, 1, true), glass);
  wall.position.set(base.x, base.y + H / 2, base.z);
  scene.add(wall);
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 10, 16, 48), stone("#999999", "metal"));
  bottom.position.set(base.x, base.y + 8, base.z);
  scene.add(bottom);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 4, 14, 12, 48), stone("#bbbbbb", "metal"));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(base.x, base.y + H, base.z);
  scene.add(rim);
  // A soft highlight streak down the glass.
  const streak = new THREE.Mesh(new THREE.BoxGeometry(14, H * 0.7, 4), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35 }));
  streak.position.set(base.x - R * 0.55, base.y + H * 0.5, base.z + R * 0.83);
  streak.rotation.y = -0.6;
  scene.add(streak);

  // The fill: coin layers stacked from the floor of the jar; the level climbs from 0.1 to 0.85, done by 90%.
  const level = interpolate(f, [0, dur * 0.9], [0.1, 0.85], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const coinH = 22;
  const fillH = (H - 30) * level;
  const rows = Math.max(1, Math.floor(fillH / coinH));
  const coinA = stone("#999999", "metal"), coinB = stone("#777777", "metal");
  for (let r = 0; r < rows; r++) {
    const layer = new THREE.Mesh(new THREE.CylinderGeometry(R - 14, R - 14, coinH - 2, 40), r % 2 ? coinA : coinB);
    layer.position.set(base.x + ((r * 37) % 9) - 4, base.y + 16 + coinH / 2 + r * coinH, base.z + ((r * 53) % 9) - 4);
    layer.rotation.y = r * 0.7;
    scene.add(layer);
  }
  const topY = base.y + 16 + rows * coinH;
  // A few loose coins lying tilted on top of the pile.
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(42, 42, 10, 24), stone("#bbbbbb", "metal"));
    c.position.set(base.x - 90 + ((i * 97) % 180), topY + 6, base.z - 70 + ((i * 61) % 140));
    c.rotation.set(0.25 * ((i % 3) - 1), i, 0.2 * ((i % 2) * 2 - 1));
    scene.add(c);
  }

  // The saver, beside the jar, arm out over the mouth, bobbing a little with each drop.
  const n = 22;
  const u = cyc(f, n, 0);
  const flick = Math.max(0, 1 - u * 3);
  const reach = { ...STAND, t: 12, rs: 125, re: 145, ls: 10, le: 25 };
  const guy = hooded({ pose: mix(reach, { ...reach, rs: 140, re: 165 }, flick), headDown: 30 });
  guy.scale.setScalar(1.15);
  guy.position.set(base.x - R - 300, 0, base.z + 60);
  scene.add(guy);

  // The one bright thing: the coin falling, spinning, from the hand into the jar, landing on the pile.
  const startY = base.y + H + 260;
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(44, 44, 12, 28), toon("#ffffff"));
  const fall = u * u;
  coin.position.set(base.x - 40 + Math.sin(f * 0.13) * 30, startY + (topY + 20 - startY) * fall, base.z + 10);
  coin.rotation.set(1.2 + f * 0.35, 0, f * 0.2);
  scene.add(coin);

  // The sticker names what's being counted (the counter's label), never a fixed word.
  if (p.stat) {
    const tag = new THREE.Mesh(new THREE.BoxGeometry(R * 1.3, 90, 6), stone("#dddddd", "fabric"));
    tag.position.set(base.x, base.y + H * 0.62, base.z + R + 4);
    scene.add(tag);
    const word = label3d(p.stat.label.toUpperCase().slice(0, 10), 56, "#1a1a1a");
    word.position.set(base.x, base.y + H * 0.62 - 26, base.z + R + 10);
    scene.add(word);
  }

  // A slow glide in from the front-right; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.55 : 1;
  const aim = [base.x - 180, base.y + 280, base.z];
  const camera = dolly(
    f, dur,
    [base.x + 700, 900 * back, base.z + 2600 * back],
    [base.x + 250, 750 * back, base.z + 1900 * back],
    aim,
  );

  return (
    <Frame p={p} t={t} over={p.stat ? <StatCounter stat={p.stat} t={t} dur={dur} y={s.top} /> : undefined}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

