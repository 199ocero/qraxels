// @ts-nocheck: written by scripts/convert-3d.ts from the flat Swim.
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, stone, toon, dolly, STAND, cyc, tall } from "./kit.ts";

// Swimming freestyle through the waves: the hooded swimmer lies face-down in a dark sea, arms windmilling over and
// under, legs fluttering, wave crests and a lane rope streaming past, spray kicked up behind; the camera glides in alongside.
export default function Scene({ p, t, dur }) {
  const f = useCurrentFrame();
  const ph = f / 10;
  const scene = new THREE.Scene();

  // The sea: a wide dark surface; anything below it is hidden, so the swimmer sits half in the water.
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), stone("#262626", "concrete", 12));
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);

  // Wave crests: long, low rolls across the sea, streaming past (-x) so the swimmer moves forward through them.
  const crestGeo = new THREE.CylinderGeometry(34, 34, 5000, 16);
  const crestMat = stone("#555555", "concrete", 6);
  for (let i = 0; i < 12; i++) {
    const crest = new THREE.Mesh(crestGeo, crestMat);
    crest.rotation.x = Math.PI / 2;
    const x = ((((i * 420 - f * 9) % 5040) + 5040) % 5040) - 2600;
    crest.position.set(x, -8 + Math.sin(ph * 0.6 + i) * 10, -600);
    scene.add(crest);
  }

  // Two lane ropes of floats, near and far, also streaming past: they show the speed and the depth.
  const floatGeo = new THREE.SphereGeometry(26, 16, 12);
  const floatMat = stone("#777777", "metal");
  [-520, 620].forEach((z, r) => {
    for (let i = 0; i < 28; i++) {
      const b = new THREE.Mesh(floatGeo, floatMat);
      const x = ((((i * 180 - f * 9) % 5040) + 5040) % 5040) - 2600;
      b.position.set(x, 6 + Math.sin(ph * 0.8 + i * 0.7 + r) * 6, z);
      scene.add(b);
    }
  });

  // The swimmer: laid face-down along +x, arms windmilling (one over the water, one under), legs fluttering.
  const deg = ((ph * 180) / Math.PI) % 360;
  const kick = Math.sin(ph * 2) * 15;
  const pose = {
    ...STAND,
    t: 0,
    ls: deg,
    le: deg,
    rs: deg + 180,
    re: deg + 180,
    lh: kick,
    lk: kick - 10,
    rh: -kick,
    rk: -kick - 10,
  };
  const k = 1.25;
  const guy = hooded({ pose });
  guy.scale.setScalar(k);
  guy.rotation.z = -Math.PI / 2;
  guy.rotation.x = Math.sin(ph) * 0.22;
  guy.position.set(-60, 40 + Math.sin(ph * 2) * 8, 0);
  scene.add(guy);

  // The spray: white drops kicked up and back from the feet, arcing and shrinking. The one bright thing.
  const dropGeo = new THREE.SphereGeometry(22, 14, 10);
  const dropMat = toon("#ffffff");
  for (let i = 0; i < 8; i++) {
    const u = cyc(f, 20, i * 2.5);
    const d = new THREE.Mesh(dropGeo, dropMat);
    d.position.set(-120 - u * 420, 20 + Math.sin(u * Math.PI) * 150, ((i * 97) % 160) - 80);
    d.scale.setScalar(Math.max(0.05, 1.2 * (1 - u)));
    scene.add(d);
  }

  // A slow glide in alongside; the vertical canvas stands further back and higher so the whole body fits.
  const back = tall(t) ? 1.6 : 1;
  const target = [200, 60, 0];
  const camera = dolly(f, dur, [-1100, 800 * back, 2000 * back], [-500, 560 * back, 1450 * back], target);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}

