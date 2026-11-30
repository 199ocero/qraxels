// @ts-nocheck: written by scripts/convert-3d.ts from the flat Gold.
import { useCurrentFrame, interpolate, Easing } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, vault, label3d, dolly, k01, tickAt, tall, mix, STAND, VICTORY } from "./kit.ts";

// Inside an open vault, gold bars drop one by one into a pyramid beside the hooded figure, while the price per ounce
// above the stack counts up past $5,000 (on the hit); the camera glides slowly across the vault floor.
const usd = (n) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const climb = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) };
const settle = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) };

// One gold bar: a trapezoid ingot, 180 long at the base, 140 on top, 90 tall, 110 deep, base centred on the origin.
const barGeo = () => {
  const sh = new THREE.Shape();
  sh.moveTo(-90, 0);
  sh.lineTo(90, 0);
  sh.lineTo(70, 90);
  sh.lineTo(-70, 90);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 110, bevelEnabled: true, bevelSize: 4, bevelThickness: 4, bevelSegments: 2 });
  g.translate(0, 0, -55);
  return g;
};

export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const set = vault(1);
  scene.add(set);
  const c = set.userData.at.inside;

  // The price climbs, crossing $5,000 on the hit, and settles just past it by 85% of the scene.
  const big = Math.min(Math.max(hit ?? dur * 0.5, 10), dur * 0.8);
  const raw = f < big
    ? interpolate(f, [0, big], [3800, 5000], climb)
    : interpolate(f, [big, dur * 0.85], [5000, 5050], settle);
  const price = Math.round(raw / 10) * 10;

  // Ten bars, rows of 4-3-2-1; the first is already down, the rest drop on evenly spaced beats.
  const rows = [4, 3, 2, 1];
  const all = rows.flatMap((n, r) => Array.from({ length: n }, (_, i) => ({ r, x: (i - (n - 1) / 2) * 200 })));
  const geo = barGeo();
  const gold = new THREE.Group();
  gold.position.set(c.x, 0, c.z);
  all.forEach((b, i) => {
    const at = i === 0 ? -20 : Math.min(tickAt(i, all.length, dur), dur * 0.85);
    if (f < at - 12) return;
    const u = k01(f, at - 12, at, climb);
    const land = k01(f, at, at + 6);
    const bar = new THREE.Mesh(geo, new THREE.MeshToonMaterial());
    bar.material = toonGold();
    bar.position.set(b.x, b.r * 98 + (1 - u) * 700, ((i * 37) % 3 - 1) * 4);
    bar.rotation.y = (1 - u) * 0.25 * (i % 2 ? 1 : -1);
    bar.scale.set(1, 1 - 0.08 * Math.sin(land * Math.PI), 1); // a small thud on landing
    bar.castShadow = true;
    bar.receiveShadow = true;
    gold.add(bar);
  });
  scene.add(gold);

  // The price and its unit, standing over the pyramid.
  const tag = label3d(usd(price), 150);
  tag.position.set(c.x, 620, c.z);
  scene.add(tag);
  const unit = label3d("PER OUNCE", 56, "#999999");
  unit.position.set(c.x, 520, c.z);
  scene.add(unit);

  // The figure stands beside the stack facing it, and lifts its arms as the price passes $5,000.
  const cheer = k01(f, big - 6, big + 18, settle) * 0.6;
  const guy = hooded({ pose: mix(STAND, VICTORY, cheer), headDown: -12 * (1 - cheer) - 6 });
  guy.position.set(c.x + 680, 0, c.z + 120);
  guy.rotation.y = Math.PI * 0.92;
  scene.add(guy);

  // One slow glide across the vault; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.6 : 1;
  const camera = dolly(
    f, dur,
    [c.x - 600, 800 * back, c.z + 2500 * back],
    [c.x + 400, 650 * back, c.z + 2000 * back],
    [c.x + 300, 300, c.z],
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

// The bars are the one thing the picture is about, so they get the character's toon look and pop from the stone vault.
import { toon } from "./kit.ts";
function toonGold() {
  return toon("#dddddd");
}

