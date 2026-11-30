// @ts-nocheck: written by scripts/convert-3d.ts from the flat Squeeze.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, room, hooded, stone, toon, label3d, dolly, k01, mix, STAND, tall } from "./kit.ts";
import { Easing } from "remotion";

// A heavy price weight lands on a household's budget: in the living room the stack of bills sinks under it,
// a crack runs down its front, and the hooded figure beside it flinches back. The camera drifts slowly in.
export default function Scene({ p, t, dur, hit }) {
  const f = useCurrentFrame();
  const scene = new THREE.Scene();
  const home = room();
  scene.add(home);
  const { table } = home.userData.at;
  const base = new THREE.Vector3(table.x, 0, table.z + 700);

  // Beats: hover, fall (accelerating), land on the hit, then the slow squeeze.
  const land = hit ?? dur * 0.5;
  const dropStart = Math.max(0, land - dur * 0.2);
  const drop = k01(f, dropStart, land, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) });
  const sinkEnd = Math.max(land + 10, Math.min(dur * 0.85, land + dur * 0.4));
  const sink = k01(f, land, sinkEnd);
  const thud = f >= land ? Math.exp(-(f - land) / 5) * Math.sin((f - land) * 0.9) : 0;

  // The stack of bills: eight paper slabs that compress and bulge as it sinks.
  const H0 = 360;
  const stackH = H0 - sink * 150;
  const slabH = stackH / 8;
  const paper = stone("#bbbbbb", "fabric", 2);
  for (let i = 0; i < 8; i++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(600, Math.max(4, slabH - 6), 400), paper);
    slab.position.set(base.x + (i % 2 ? 12 : -12), slabH * i + slabH / 2, base.z + ((i * 37) % 3) * 6);
    slab.scale.set(1 + sink * 0.07, 1, 1 + sink * 0.05);
    slab.castShadow = slab.receiveShadow = true;
    scene.add(slab);
  }

  // The crack: a dark zigzag down the stack's front, growing as it sinks.
  if (sink > 0) {
    const dark = stone("#000000");
    const zz = [[30, 1], [10, 0.7], [40, 0.45], [15, 0.15]];
    const reach = Math.min(1, sink * 1.4);
    for (let i = 0; i < zz.length - 1; i++) {
      const a = new THREE.Vector2(zz[i][0], zz[i][1] * stackH);
      const b = new THREE.Vector2(zz[i + 1][0], zz[i + 1][1] * stackH);
      const seg = Math.max(0, Math.min(1, reach * 3 - i));
      if (seg <= 0) continue;
      const len = a.distanceTo(b) * seg;
      const m = new THREE.Mesh(new THREE.BoxGeometry(12, len, 8), dark);
      const ang = Math.atan2(b.x - a.x, a.y - b.y);
      m.position.set(base.x + a.x + Math.sin(ang) * len / 2, a.y - Math.cos(ang) * len / 2, base.z + 206);
      m.rotation.z = ang;
      scene.add(m);
    }
  }

  // The weight: a squat frustum with a handle, the one bright toon thing, with PRICES on its face.
  const wt = new THREE.Group();
  const bright = toon("#dddddd");
  const body = new THREE.Mesh(new THREE.CylinderGeometry(255, 340, 280, 4), bright);
  body.rotation.y = Math.PI / 4;
  body.position.y = 140;
  body.castShadow = true;
  wt.add(body);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(75, 20, 10, 24, Math.PI), bright);
  handle.position.y = 280;
  handle.castShadow = true;
  wt.add(handle);
  const word = label3d("PRICES", 80, "#1a1a1a");
  word.position.set(0, 120, 250);
  wt.add(word);
  const sway = (1 - drop) * Math.sin(f * 0.12) * 0.03;
  const hover = H0 + 750 + Math.sin(f * 0.1) * 15 * (1 - drop);
  wt.position.set(base.x, hover + drop * (H0 - hover) - (H0 - stackH), base.z);
  wt.rotation.z = sway;
  wt.scale.set(1 + thud * 0.06, 1 - thud * 0.08, 1 + thud * 0.06);
  scene.add(wt);

  // The householder beside the stack looks up, then flinches back with arms raised as it lands.
  const flinch = k01(f, land - 4, land + 12);
  const guard = { ...STAND, t: -12, ls: 140, le: 175, rs: 130, re: 170 };
  const guy = hooded({ pose: mix(STAND, guard, flinch), headDown: -20 + flinch * 25 });
  guy.position.set(base.x - 620 - flinch * 60, 0, base.z + 120);
  guy.rotation.y = -0.25;
  scene.add(guy);

  // One slow drift in; the tall canvas stands further back and higher.
  const back = tall(t) ? 1.55 : 1;
  const camera = dolly(
    f,
    dur,
    [base.x - 900, 900 * back, base.z + 2700 * back],
    [base.x - 350, 750 * back, base.z + 2200 * back],
    [base.x - 200, 380, base.z]
  );

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

