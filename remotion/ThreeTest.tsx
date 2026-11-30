import { useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Audio, Sequence, Series, cancelRender, continueRender, delayRender, getRemotionEnvironment, staticFile, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { Dips } from "./Dips.tsx";
import type { ExplainerProps } from "./Explainer.tsx";
import { MonoSound } from "./MonoLayer.tsx";

// The three.js test: Blender scenes exported by blender/export_three.py (scene1 = the house, scene4-12 = the Mets office)
// and lit in real time, each place with its own light. Assets in public/threetest/.
const W = 1080;
const H = 1920;
// the Studio plays a light version so it keeps up (half size, no motion blur, AO or depth of field); renders get it all
const FAST = getRemotionEnvironment().isStudio;
const RW = FAST ? W / 2 : W;
const RH = FAST ? H / 2 : H;
const dir = (p: string) => staticFile(`threetest/${p}`);
// a part's files: "4-12" → threetest/scene4-12.*, "short/4-12" → threetest/short/scene4-12.* (the app's preview export)
const sceneFile = (part: string, ext: string) => dir(part.replace(/[^/]*$/, (n) => `scene${n}${ext}`));
type Cam = { p: number[]; q: number[]; fov: number };
type Light = { name: string; type: string; p: number[]; dir: number[]; color: number[]; energy: number };
type Track = { m: number[][]; v: boolean[] };
type Data = { f0: number; set: string; light?: string; location?: string; camera: Cam[]; lights: Light[]; cast: Record<string, Track>; limbs: { radius: number; color: string; lines: Record<string, number[][][]> } };
const at = <T,>(track: T[], i: number) => track[Math.min(i, track.length - 1)]; // a track that never changes holds one value
type World = {
  composer: EffectComposer;
  cam: THREE.PerspectiveCamera;
  data: Data;
  out: HTMLCanvasElement; // the WebGL canvas, drawn into the visible one (motion blur averages several of them)
  parts: [THREE.Object3D, Track][];
  limbs: [THREE.Mesh, number[][][]][];
  heads: Track[];
  scene: THREE.Scene;
  bokeh: BokehPass;
  radius: number;
};

// Blender's finish (blender/kit/grade.py): a little more saturation and contrast, cool shadows and warm highlights.
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // vibrance: dull colours (lawn, leaves, brick, sky) gain far more than already-strong ones (skin, the shirt)
      float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      c = mix(vec3(l), c, 1.12 + 0.6 * (1.0 - sat));
      // contrast: a gentle S-curve, so the shade goes deeper while the lights stay clean
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
      // cool shade, warm sun: the time of day reads in the light, not as a tint over everything
      c *= mix(vec3(0.9, 0.97, 1.12), vec3(1.08, 1.0, 0.88), smoothstep(0.05, 0.8, l));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

// the sunset preset of blender/kit/world.py
// Late-afternoon golden hour (blender/kit/world.py's "golden"): a blue sky going peach at the horizon, a warm sun from
// the front-left about 25° up, so the cast and the house are lit and throw clear shadows back across the lawn, and
// the shade is cool (lit by the blue sky) against the warm sunlit side.
const SKY = { horizon: "#ffc890", mid: "#86b9ee", zenith: "#2f6cd6", haze: "#e9d6c0", sun: "#ffd3a0", fill: "#8fb6ff", bounce: "#6b6a3e" };
const TO_SUN = new THREE.Vector3(-0.55, 0.42, 0.72).normalize(); // from the scene towards the sun (three.js axes)

function sky(sunDir: THREE.Vector3, palette: { horizon: string; mid: string; zenith: string } = SKY) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      horizon: { value: new THREE.Color(palette.horizon) },
      mid: { value: new THREE.Color(palette.mid) },
      zenith: { value: new THREE.Color(palette.zenith) },
      sun: { value: sunDir.clone().negate().normalize() },
    },
    vertexShader: "varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 horizon, mid, zenith, sun; varying vec3 v;
      void main(){
        float h = max(v.y, 0.0);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.12, h));
        c = mix(c, zenith, smoothstep(0.1, 0.6, h));
        float s = max(dot(normalize(v), sun), 0.0);
        c += vec3(1.0, 0.55, 0.25) * (pow(s, 8.0) * 0.6 + pow(s, 600.0) * 6.0); // the glow round the sun, and its disc
        gl_FragColor = vec4(c * 1.25, 1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), m);
}

// Ground textures, projected from above in world metres (Blender box-projected them; the export has no UVs for it).
async function planar(mesh: THREE.Mesh, kind: string, repeat: number, loader: THREE.TextureLoader, tint = "#ffffff") {
  const g = mesh.geometry;
  mesh.updateWorldMatrix(true, false);
  const pos = g.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    uv[i * 2] = v.x * repeat;
    uv[i * 2 + 1] = v.z * repeat;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  const t = async (f: string, srgb: boolean) => {
    const x = await loader.loadAsync(dir(`tex/${kind}/${f}.jpg`));
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.anisotropy = 8;
    if (srgb) x.colorSpace = THREE.SRGBColorSpace;
    return x;
  };
  const [map, normalMap, roughnessMap] = await Promise.all([t("diff", true), t("nor", false), t("rough", false)]);
  mesh.material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, color: tint });
}

// Repeats per metre of each Blender texture set (blender/kit/interior.py's pbr() calls).
const BOX_SCALE: Record<string, number> = { parquet: 0.8, wood_panel: 0.7, plaster: 0.8, wood_floor: 1.4, concrete: 0.5, pavement: 1.2, brick: 2.2 };
// Box projection in world space: each vertex takes the two world axes across its face, like Blender's BOX projection.
function boxUV(mesh: THREE.Mesh, repeat: number) {
  const g = mesh.geometry;
  if (g.userData.boxed) return;
  g.userData.boxed = true;
  mesh.updateWorldMatrix(true, false);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const uv = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    n.fromBufferAttribute(nor, i).applyMatrix3(nm);
    const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    const [a, b] = ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y];
    uv[i * 2] = a * repeat;
    uv[i * 2 + 1] = b * repeat;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  for (const t of [(mesh.material as THREE.MeshStandardMaterial).map, (mesh.material as THREE.MeshStandardMaterial).normalMap, (mesh.material as THREE.MeshStandardMaterial).roughnessMap]) {
    if (t) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
}

// Mowed lawn: tufts of short bent blades, instanced, off the paving (the same mask as blender/kit/sets.py house()).
function lawn() {
  const blades = 7;
  const pos: number[] = [];
  const shade: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + b;
    const lean = 0.25 + (b % 3) * 0.12;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const [px, pz] = [-dz, dx];
    const w = 0.006;
    const seg = 3;
    for (let s = 0; s < seg; s++) {
      const t0 = s / seg;
      const t1 = (s + 1) / seg;
      const at = (t: number, side: number) => [dx * lean * t * t * 0.5 + px * w * (1 - t) * side, t, dz * lean * t * t * 0.5 + pz * w * (1 - t) * side];
      const q = [at(t0, -1), at(t0, 1), at(t1, 1), at(t1, -1)];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...q[i]);
        shade.push(0.35 + 0.65 * q[i][1]);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(shade.flatMap((s) => [s, s, s]), 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
  // Blender coordinates (x, y) of the house set; three's z is -y
  const [gx, gy, dw, doorX, porchY] = [6.1, 10.9, 5.8, -4.45, 10.8];
  const paved = (x: number, y: number) => (Math.abs(x - gx) < dw / 2 + 0.1 && y < gy) || (Math.abs(x - doorX) < 0.75 && y < porchY) || (y > 1.15 && y < 2.75) || y < 0.05 || y > porchY - 0.3;
  const n = 90000;
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let k = 0;
  for (let i = 0; i < n * 3 && k < n; i++) {
    // denser near the mailbox, where the camera is
    const x = (rnd() - 0.5) * 40;
    const y = rnd() * 12;
    if (paved(x, y) || (Math.abs(x - 2.3) < 0.15 && Math.abs(y - 0.6) < 0.15)) continue;
    const h = 0.05 + rnd() * 0.05;
    m.compose(new THREE.Vector3(x, 0, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6.28, 0)), new THREE.Vector3(h * 1.4, h, h * 1.4));
    mesh.setMatrixAt(k, m);
    const patch = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(y * 0.7) * 2) * Math.cos(y * 0.8 + Math.sin(x * 0.5));
    mesh.setColorAt(k, c.setHSL(0.25 + rnd() * 0.04, 0.72, 0.24 + patch * 0.12 + rnd() * 0.06));
    k++;
  }
  mesh.count = k;
  mesh.receiveShadow = true;
  return mesh;
}

// The cast as glossy toy figures: a clear coat catches the sun as a bright highlight, and only a little of Blender's
// self-glow is kept, so the lit side and the shade side really differ.
// gloss: "gloss" (body, limbs, hands), "satin" (the face: soft, not shiny spots), "matte" (hair and beards: never wet)
type Finish = "gloss" | "satin" | "matte";
const FINISH = { gloss: [0.42, 0.8, 0.18], satin: [0.55, 0.25, 0.35], matte: [0.85, 0, 0] } as const;
const toys = new Map<string, THREE.MeshPhysicalMaterial>();
function toy(m: THREE.MeshStandardMaterial, finish: Finish = "gloss") {
  const key = `${m.uuid}${finish}`;
  const [roughness, clearcoat, clearcoatRoughness] = FINISH[finish];
  let t = toys.get(key);
  if (!t) {
    t = new THREE.MeshPhysicalMaterial({
      color: m.color,
      map: m.map,
      emissive: m.emissive.clone().multiplyScalar(0.35),
      roughness,
      clearcoat,
      clearcoatRoughness,
      side: m.side,
      transparent: m.transparent,
      alphaTest: m.alphaTest,
      polygonOffset: m.polygonOffset,
      polygonOffsetFactor: m.polygonOffsetFactor,
      polygonOffsetUnits: m.polygonOffsetUnits,
    });
    t.name = m.name;
    toys.set(key, t);
  }
  return t;
}

function lightOutdoor(scene: THREE.Scene, data: Data) {
  // the low sunset sun, its shadow fitted round the cast; the rooms, porch and street lamps glowing warm
  const dusk = data.light === "blue_hour"; // blue hour: a deep dusk sky, a dim cool key from high up, the lamps glowing
  // the sun where Blender has it (its exported light direction), so the preview shows the glare the render will
  const blenderSun = data.lights.find((l) => l.type === "SUN");
  const toSun = blenderSun ? new THREE.Vector3(...(blenderSun.dir as [number, number, number])).negate().normalize() : TO_SUN.clone();
  const sunDir = (dusk ? new THREE.Vector3(-0.3, 0.8, 0.5).normalize() : toSun).negate();
  scene.add(sky(dusk ? new THREE.Vector3(-1, -0.15, 0) : sunDir, dusk ? DUSK : SKY));
  const sun = new THREE.DirectionalLight(dusk ? "#9fb8ff" : SKY.sun, dusk ? 1.8 : 5.2);
  // the shadow box follows the place (each place is built 2 km from the last): centred where the camera looks first
  const c0 = data.camera[0];
  const focus = c0 ? new THREE.Vector3(...(c0.p as [number, number, number])).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(...(c0.q as [number, number, number, number]))), 4) : new THREE.Vector3(2.3, 1, -0.15);
  sun.position.copy(focus).addScaledVector(sunDir, -60);
  sun.target.position.copy(focus);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 });
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target, new THREE.HemisphereLight(SKY.fill, SKY.bounce, 0.3));
  // a rim light from behind the cast (the sun's warmth, no shadow): a thin bright edge that lifts them off the set
  const rim = new THREE.DirectionalLight("#ffe2b8", 2.2);
  rim.position.copy(focus).add(new THREE.Vector3(1.5, 2.2, -6));
  rim.target.position.copy(focus);
  scene.add(rim, rim.target);
  for (const l of data.lights) {
    if (l.type === "SUN") continue;
    const p = new THREE.PointLight(new THREE.Color(...(l.color as [number, number, number])), l.energy * (dusk ? 0.03 : 0.006), dusk ? 60 : 30, 2); // a soft evening glow; brighter blasts the wall right behind the lamp
    p.position.set(...(l.p as [number, number, number]));
    scene.add(p);
  }

}

// Blue hour in the office: deep blue dusk outside, its cool light coming through the right-hand windows (the frames and
// blinds throw their shadows across the floor and the desk), warm ceiling lights and the banker's lamp inside, a warm
// wash on the panelled back wall. Cool against warm, so the room has depth and still reads as evening.
const DUSK = { horizon: "#3f6fd0", mid: "#1d48a8", zenith: "#061a52" };
function lightOffice(scene: THREE.Scene, data: Data) {
  const golden = data.light === "sunset" || data.light === "golden";
  scene.add(sky(new THREE.Vector3(-1, -0.15, 0), golden ? SKY : DUSK));
  const room = new THREE.Vector3(0, 1.4, -3.5);
  const dusk = new THREE.DirectionalLight(golden ? "#ffbe85" : "#8fb0ff", golden ? 3.2 : 2.4);
  dusk.position.copy(room).add(new THREE.Vector3(1, 0.32, 0.12).normalize().multiplyScalar(14));
  dusk.target.position.copy(room);
  dusk.castShadow = true;
  Object.assign(dusk.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  dusk.shadow.mapSize.set(2048, 2048);
  dusk.shadow.bias = -0.0003;
  dusk.shadow.normalBias = 0.02;
  dusk.shadow.radius = 4;
  scene.add(dusk, dusk.target, new THREE.HemisphereLight("#ffe0c0", "#2a1e18", 0.22));
  const warm = new THREE.Color("#ffcf9a");
  for (const l of data.lights) {
    const p = new THREE.Vector3(l.p[0], l.p[1], l.p[2]);
    if (/_ceil\d/.test(l.name)) {
      // the ceiling lights pour down in soft warm pools; the middle pair (over the desk) cast the cast's shadows
      const s = new THREE.SpotLight(warm, 22, 0, Math.PI / 2.6, 0.85, 2);
      s.position.copy(p);
      s.target.position.copy(p).add(new THREE.Vector3(0, -3, 0));
      if (Math.abs(l.p[0]) < 0.5) {
        s.castShadow = true;
        s.shadow.mapSize.set(1024, 1024);
        s.shadow.bias = -0.0005;
        s.shadow.radius = 5;
      }
      scene.add(s, s.target);
    } else if (/_lamplight/.test(l.name)) {
      const s = new THREE.PointLight("#ffb46a", 2.5, 4, 2);
      s.position.copy(p);
      scene.add(s);
    } else if (/_wallwash/.test(l.name)) {
      const s = new THREE.SpotLight(warm, 30, 0, Math.PI / 2.2, 1, 2);
      s.position.copy(p);
      s.target.position.copy(p).add(new THREE.Vector3(0, -2.2, -1.6));
      scene.add(s, s.target);
    } else if (l.type !== "SUN") {
      // shortcut: other sets' lamps get a plain warm glow; tune per set if one reads too dark or too hot
      const s = new THREE.PointLight(new THREE.Color(...(l.color as [number, number, number])), l.energy * 0.01, 10, 2);
      s.position.copy(p);
      scene.add(s);
    }
  }
}

async function build(part: string): Promise<World> {
  const canvas = Object.assign(document.createElement("canvas"), { width: RW, height: RH });
  const data: Data = await (await fetch(sceneFile(part, ".json"))).json();
  const house = data.set === "house"; // the lawn and its paving masks are the house set's
  const outdoor = house || data.set === "ballpark" || /street/.test(data.location ?? "");
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  gl.setSize(RW, RH, false);
  gl.setPixelRatio(1);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 0.9;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(gl);
  const hdr = await new HDRLoader().loadAsync(dir("golden.hdr"));
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = outdoor ? 0.16 : 0.12;
  if (outdoor) scene.fog = new THREE.FogExp2(data.light === "blue_hour" ? "#33508f" : SKY.haze, 0.006); // light aerial haze: far things paler, so the street has depth

  const draco = new DRACOLoader().setDecoderPath(dir("draco/"));
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(sceneFile(part, ".glb"));
  const tex = new THREE.TextureLoader();
  const waits: Promise<void>[] = [];
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    const mat = o.material as THREE.MeshStandardMaterial;
    if (/glass/i.test(o.name) || (mat as THREE.MeshPhysicalMaterial).transmission > 0) o.castShadow = false; // light passes through windows
    if (mat.name === "leaf_photo") {
      // leaf photos on black, tinted per leaf (vertex colour) and brightened, as blender/kit/nature.py _photo_mat does:
      // the black round each leaf is cut away. (Not in the sun's shadow map: it would see whole cards.)
      o.castShadow = false;
      if (!mat.userData.leaf) {
        mat.userData.leaf = true;
        mat.vertexColors = true;
        mat.color.setScalar(2.6);
        mat.alphaTest = 0.5;
        mat.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace(
            "#include <map_fragment>",
            "#include <map_fragment>\n diffuseColor.a = smoothstep(0.03, 0.1, max(sampledDiffuseColor.g, sampledDiffuseColor.r));",
          );
        };
        mat.needsUpdate = true;
      }
    }
    const n = o.name;
    // Blender's painted surfaces get their colour from the material's name (their noise-grain colour doesn't export)
    const paint = /^paint(#[0-9a-f]{6})/i.exec(mat.name);
    if (paint) mat.color.set(paint[1]);
    // its photo textures were box-projected in Blender: rebuild that projection, so wood and plaster aren't stretched
    const box = /^pbr_([a-z_]+)/.exec(mat.name)?.[1] ?? (mat.name.startsWith(`${o.name.split("_").slice(0, 2).join("_")}_`) && mat.map ? "set" : undefined);
    if (box && box !== "lawn" && box !== "bark" && mat.map) boxUV(o, BOX_SCALE[box] ?? 0.8);
    if (!outdoor) return;
    // match the part after the place's prefix: every object in "cafe_street" has "_street" in its name
    const rel = data.location && n.startsWith(`${data.location}_`) ? `_${n.slice(data.location.length + 1)}` : n;
    if (/_street/.test(rel)) waits.push(planar(o, "asphalt", 0.25, tex));
    else if (/_sidewalk|_driveway/.test(rel)) waits.push(planar(o, "concrete", 0.5, tex));
    else if (/_walk$/.test(rel)) waits.push(planar(o, "brick", 2.2, tex, "#cfae9c"));
    else if (/_step/.test(rel)) waits.push(planar(o, "pavement", 1.2, tex, "#c9c3b8"));
    else if (/_ground2?$/.test(rel)) waits.push(planar(o, "lawn", 0.6, tex, "#8fd24a"));
  });
  await Promise.all(waits);
  scene.add(gltf.scene);
  if (house) scene.add(lawn());

  // the cast moves: every part's matrix per frame from Blender; arms and legs are tubes through their points
  const parts: [THREE.Object3D, Track][] = [];
  for (const [name, t] of Object.entries(data.cast)) {
    const o = gltf.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
    if (!o) continue;
    o.matrixAutoUpdate = false;
    parts.push([o, t]);
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh) || !/^toon/.test((m.material as THREE.Material).name)) return;
      const finish: Finish = /hair|facial|beard|mustache/.test(name) ? "matte" : /_head$|_eyes|_mouth|_talk|_lids/.test(name) ? "satin" : "gloss";
      m.material = toy(m.material as THREE.MeshStandardMaterial, finish);
    });
  }
  const ink = toy(new THREE.MeshStandardMaterial({ color: data.limbs.color, roughness: 0.45 }));
  const limbs: [THREE.Mesh, number[][][]][] = Object.values(data.limbs.lines).map((pts) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), ink);
    m.castShadow = true;
    scene.add(m);
    return [m, pts];
  });

  if (outdoor) lightOutdoor(scene, data);
  else lightOffice(scene, data);

  const cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 3000);
  const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: FAST ? 0 : 4 });
  const composer = new EffectComposer(gl, rt);
  composer.setSize(RW, RH);
  composer.addPass(new RenderPass(scene, cam));
  const ao = new GTAOPass(scene, cam, RW, RH);
  ao.updateGtaoMaterial({ radius: 0.9, distanceFallOff: 1, thickness: 1.5 });
  ao.blendIntensity = 1.0;
  if (!FAST) composer.addPass(ao);
  // depth of field like Blender's f/4: sharp on the cast, the house behind softly out of focus
  const bokeh = new BokehPass(scene, cam, { focus: 3, aperture: 0.00035, maxblur: 0.005 });
  if (!FAST) composer.addPass(bokeh);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.18, 0.4, 3)); // only lamps and the sun glow, not sunlit walls
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass(GRADE));
  const heads = Object.entries(data.cast).filter(([n]) => n.endsWith("_head")).map(([, t]) => t);
  return { composer, cam, data, out: canvas, parts, limbs, heads, bokeh, radius: data.limbs.radius, scene };
}

const ix = (w: World, f: number) => Math.max(0, Math.min(w.data.camera.length - 1, f));

// The camera at a fractional frame (motion blur samples between frames).
function placeCamera(w: World, t: number) {
  const a = w.data.camera[ix(w, Math.floor(t))];
  const b = w.data.camera[ix(w, Math.ceil(t))];
  const k = t - Math.floor(t);
  w.cam.position.set(a.p[0], a.p[1], a.p[2]).lerp(new THREE.Vector3(b.p[0], b.p[1], b.p[2]), k);
  w.cam.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3]).slerp(new THREE.Quaternion(b.q[0], b.q[1], b.q[2], b.q[3]), k);
  w.cam.fov = a.fov + (b.fov - a.fov) * k;
  w.cam.updateProjectionMatrix();
}

function poseCast(w: World, f: number) {
  const i = ix(w, f);
  for (const [o, t] of w.parts) {
    o.matrix.fromArray(at(t.m, i));
    o.matrixWorldNeedsUpdate = true;
    o.visible = at(t.v, i);
  }
  for (const [m, lines] of w.limbs) {
    m.geometry.dispose();
    m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lines[i].map((p) => new THREE.Vector3(p[0], p[1], p[2]))), 32, w.radius, 8, false);
  }
}

const worlds = new Map<string, Promise<World>>();
// A whole Short has 8 or so places: keep only the last few in GPU memory (Series shows one at a time)
function world(part: string) {
  if (!worlds.has(part)) worlds.set(part, build(part));
  const w = worlds.get(part)!;
  worlds.delete(part);
  worlds.set(part, w); // newest last
  for (const [k, old] of worlds) {
    if (worlds.size <= 3) break;
    worlds.delete(k);
    old.then((x) => (x.composer.renderer.dispose(), x.composer.renderer.forceContextLoss())).catch(() => {});
  }
  return w;
}

// Focus on the visible head nearest the middle of the picture.
function focusOn(w: World, f: number) {
  let best = Infinity;
  let dist = 3;
  for (const t of w.heads) {
    if (!at(t.v, f)) continue;
    const m = at(t.m, f);
    const p = new THREE.Vector3(m[12], m[13], m[14]);
    const s = p.clone().project(w.cam);
    if (s.z > 1) continue;
    const d = Math.hypot(s.x, s.y);
    if (d < best) [best, dist] = [d, w.cam.position.distanceTo(p)];
  }
  (w.bokeh.uniforms as Record<string, THREE.IUniform>).focus.value = dist;
}

export type ThreeTestProps = { part: string; view?: number[]; probe?: boolean; audio?: boolean };
export const threeTestMetadata = async ({ props }: { props: ThreeTestProps }) => {
  const d: Data = await (await fetch(sceneFile(props.part, ".json"))).json();
  return { durationInFrames: d.camera.length };
};

export function ThreeTest({ part, view, probe, audio = true }: ThreeTestProps) {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState<World>();
  const [handle] = useState(() => delayRender("loading the three.js test scene", { timeoutInMilliseconds: 120000 }));

  useLayoutEffect(() => {
    world(part).then((x) => (setW(x), continueRender(handle))).catch((e) => cancelRender(e));
  }, [handle, part]);

  useLayoutEffect(() => {
    if (!w) return;
    const ctx = ref.current!.getContext("2d")!;
    poseCast(w, frame);
    // motion blur: while the camera moves, average 5 looks across Blender's shutter (0.35 of a frame)
    const a = w.data.camera[ix(w, frame)];
    const b = w.data.camera[ix(w, frame - 1)];
    const step = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
    const moving = !FAST && !view && step > 0.002 && step < 0.5; // a bigger jump is a cut: never blur across it
    const n = moving ? Math.min(16, Math.max(5, Math.ceil(step * 40))) : 1; // a fast move needs more looks, or it strobes
    for (let i = 0; i < n; i++) {
      placeCamera(w, n === 1 ? frame : frame - (0.35 * i) / (n - 1));
      if (view) {  // a debug view from a point at a point: --props='{"view":[x,y,z,tx,ty,tz]}'
        w.cam.position.set(view[0], view[1], view[2]);
        w.cam.lookAt(view[3], view[4], view[5]);
        w.cam.fov = 50;
        w.cam.updateProjectionMatrix();
      }
      focusOn(w, ix(w, frame));
      if (probe) {  // debug: name what's under a few points of the picture
        const rc = new THREE.Raycaster();
        for (const [x, y] of [[0, 0], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
          rc.setFromCamera(new THREE.Vector2(x, y), w.cam);
          const hit = rc.intersectObjects(w.scene.children, true).find((h) => h.object.visible);
          console.log("PROBE", x, y, hit ? `${hit.object.name} parent=${hit.object.parent?.name} d=${hit.distance.toFixed(2)}` : "none");
        }
      }
      w.composer.render();
      ctx.globalAlpha = 1 / (i + 1);
      ctx.drawImage(w.out, 0, 0);
    }
  }, [w, frame, view]);

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <canvas ref={ref} width={RW} height={RH} style={{ width: "100%", height: "100%" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.35) 100%)" }} />
      {w && audio && <Audio src={dir("voice.mp3")} trimBefore={w.data.f0 - 1} />}
    </AbsoluteFill>
  );
}

// The whole Short: every place the app exported (threetest/short/parts.json, written by the build step) back to back,
// with the voice once over all of them. It's the preview before the Blender render.
type Mix = Pick<ExplainerProps, "scenes" | "words" | "music" | "seed" | "sounds"> & { drawn?: ExplainerProps["blenderSounds"] };
type ShortProps = { parts?: { part: string; frames: number; f0: number }[]; mix?: Mix | null };
export const threeShortMetadata = async () => {
  const names: string[] = await (await fetch(dir("short/parts.json"))).json();
  const parts = await Promise.all(names.map(async (n) => {
    const d: Data = await (await fetch(sceneFile(`short/${n}`, ".json"))).json();
    return { part: `short/${n}`, frames: d.camera.length, f0: d.f0 };
  }));
  // the music and sound effects of the final mix (server/bots/blender.ts exportThree); an older export has none
  const mix: Mix | null = await fetch(dir("short/mix.json")).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return { durationInFrames: parts.reduce((t, p) => t + p.frames, 0), props: { parts, mix } };
};
export function ThreeShort({ parts = [], mix = null }: ShortProps) {
  const starts = parts.slice(1).map((p) => p.f0 - parts[0].f0);
  const end = mix?.scenes.at(-1)?.end ?? 0;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Series>
        {parts.map((p) => (
          <Series.Sequence key={p.part} durationInFrames={p.frames}>
            <ThreeTest part={p.part} audio={false} />
          </Series.Sequence>
        ))}
      </Series>
      <Dips at={starts} />
      {parts[0] && <Audio src={dir("short/voice.mp3")} trimBefore={parts[0].f0 - 1} />}
      {parts[0] && mix && (
        <Sequence from={-(parts[0].f0 - 1)} name="music + sound effects">
          <MonoSound track={mix.music ?? undefined} scenes={mix.scenes} words={mix.words} end={end} seed={mix.seed} calm drawn={mix.drawn ?? []} lib={mix.sounds} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}
