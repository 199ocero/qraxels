import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, Easing, cancelRender, continueRender, delayRender, getRemotionEnvironment, interpolate, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Scene, Word } from "../server/schemas.ts";
import { makeDrama } from "./drama.ts";
import { compile } from "./drawn.tsx";
import { Headline } from "./MonoLayer.tsx";
import { phrasesOf } from "./phrases.ts";
import { FPS, H, W, dramaReady, font } from "./theme.ts";
import { SETTINGS, buildBackdrop, weatherOn } from "./settings.ts";
import { LOOK, rainOn, toonStage } from "./toon.ts";
import { FOV, makeWorld, type World as Built } from "./worldkit.ts";

// "How to build" Shorts (layout "howto"): one dark three.js world for the whole video, built piece by piece
// by the project's draw/world.tsx with remotion/worldkit.ts. Its objects: remotion/props3d.ts, its materials: remotion/surfaces.ts.
// Pinoy dramas (layout "drama") are played here too, in their own cartoon look: remotion/drama.ts and remotion/toon.ts.

// the Studio plays a light version so it keeps up; renders get full size and shading
const FAST = getRemotionEnvironment().isStudio;
const [RW, RH] = FAST ? [W / 2, H / 2] : [W, H];

// The finish: every real colour kept, a little more contrast and the corners darker, so the lit subject stands out of the dark.
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.08);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.4);
      float v = distance(vUv, vec2(0.5, 0.55));
      gl_FragColor = vec4(clamp(c * (1.0 - 0.5 * smoothstep(0.35, 0.85, v)), 0.0, 1.0), 1.0);
    }`,
};

type Args = { scenes: Scene[]; words: Word[]; drama?: boolean; clean?: boolean }; // clean: the barangay look (toon.ts LOOK)
// The world's script, run once: its scene, its sounds, its cameras.
type AnyWorld = Built & Partial<Pick<ReturnType<typeof makeDrama>, "aim" | "timeAt">>;
const built = new Map<string, AnyWorld>();
export function buildWorld(js: string, { scenes, words, drama, clean }: Args): AnyWorld {
  const key = `${!!drama}${!!clean}` + js + words.length + (scenes.at(-1)?.end ?? 0);
  let w = built.get(key);
  if (!w) {
    LOOK.clean = !!clean;
    w = (drama ? makeDrama : makeWorld)({ scenes, words }) as AnyWorld;
    (compile(js) as unknown as (w: Built["api"]) => void)(w.api);
    w.ready();
    built.clear(); // one world at a time in memory
    built.set(key, w);
  }
  return w;
}

// A studio backdrop: grey where the ground meets it, darker up high, so the top of the picture is never an empty black band.
function backdrop() {
  const c = Object.assign(document.createElement("canvas"), { width: 8, height: 512 });
  const g = c.getContext("2d")!;
  const r = g.createLinearGradient(0, 0, 0, 512);
  r.addColorStop(0, "#1b1b1b");
  r.addColorStop(0.45, "#4a4a4a");
  r.addColorStop(1, "#232323");
  g.fillStyle = r;
  g.fillRect(0, 0, 8, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let toonStaged: (ReturnType<typeof toonStage> & { world: AnyWorld; cam: THREE.PerspectiveCamera }) | undefined;
function drawDrama(world: AnyWorld, frame: number, probe: boolean, out: CanvasRenderingContext2D) {
  if (toonStaged?.world !== world) {
    if (toonStaged) (toonStaged.composer.renderer.dispose(), toonStaged.composer.renderer.forceContextLoss());
    const cam = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 400);
    toonStaged = { ...toonStage(world.root, cam, [RW, RH], FAST), world, cam };
    world.repaint();
  }
  const s = toonStaged;
  if (probe && frame === 0) world.check(s.cam).forEach((x) => console.error(`WORLD_CHECK ${x}`));
  world.pose(frame);
  const { view } = world.placeCam(s.cam, frame);
  world.aim!(s.cam, frame, RH);
  world.light(frame, view);
  const t = world.timeAt!(frame);
  s.frame(t, view.c, view.dist);
  out.drawImage(s.composer.renderer.domElement, 0, 0);
  if (t.rain) rainOn(out, frame, RW, RH);
}

type Stage = { world: Built; composer: EffectComposer; cam: THREE.PerspectiveCamera; sun: THREE.DirectionalLight; rim: THREE.DirectionalLight; fog: THREE.Fog; far?: (cam: THREE.Camera) => void };
let staged: Stage | undefined;
function stageFor(world: Built): Stage {
  if (staged?.world === world) return staged;
  if (staged) (staged.composer.renderer.dispose(), staged.composer.renderer.forceContextLoss());
  const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  gl.setPixelRatio(1);
  gl.setSize(RW, RH, false);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 0.95;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  const { root } = world;
  const where = world.where();
  const set = where && SETTINGS[where];
  const far = where ? buildBackdrop(root, where) : ((root.background = backdrop()), undefined);
  root.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  root.environmentIntensity = 0.24;
  root.traverse((o) => { // metal shows what is around it: without more to reflect it goes black in a dark place
    for (const m of o instanceof THREE.Mesh ? [o.material].flat() : []) if (m instanceof THREE.MeshStandardMaterial && m.metalness > 0.3) (m.envMap = root.environment, m.envMapIntensity = 0.7);
  });
  const fog = (root.fog = new THREE.Fog(set ? set.haze : "#1f1f1f", 20, 60));
  const sun = new THREE.DirectionalLight(set ? set.sun[0] : "#fff1dc", set ? set.sun[1] : 2.1); // one clear key light from the upper left: it gives every piece its shadow
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(set ? set.rim[0] : "#b9d2ff", set ? set.rim[1] : 0.9);
  root.add(sun, sun.target, rim, rim.target, new THREE.HemisphereLight(...(set ? set.hemi : (["#c9d8f0", "#3a322c", 0.28] as const))));
  const cam = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 400);
  const composer = new EffectComposer(gl, new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: FAST ? 0 : 4 }));
  composer.setSize(RW, RH);
  composer.addPass(new RenderPass(root, cam));
  if (!FAST) {
    const ao = new GTAOPass(root, cam, RW, RH);
    ao.updateGtaoMaterial({ radius: 0.7, distanceFallOff: 1, thickness: 1.2 });
    // the pass draws every object's normals: dust, eye glow and see-through pieces would shade as solid cards
    const pass = ao as unknown as { _visibilityCache: THREE.Object3D[]; _overrideVisibility: () => void };
    pass._overrideVisibility = () =>
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (o.visible && ((o as THREE.Sprite).isSprite || o.userData.hull || (m?.transparent && m.opacity < 0.99) || (m?.transparent && o.userData.noRay))) {
          o.visible = false;
          pass._visibilityCache.push(o);
        }
      });
    composer.addPass(ao);
  }
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.4, 0.6, 1.7));
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass(GRADE));
  world.repaint();
  return (staged = { world, composer, cam, sun, rim, fog, far });
}

export function World({ js, scenes, words, drama = false, clean = false, refrain, captions = true, probe = false, steps = false }: Args & { js: string; refrain?: string; captions?: boolean; probe?: boolean; steps?: boolean }) {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  const world = useMemo(() => {
    try {
      return buildWorld(js, { scenes, words, drama, clean });
    } catch (e) {
      console.error(`WORLD_FAIL ${(e as Error).message}`); // the build step reads this and has it fixed (server/bots/howto.ts)
      return null;
    }
  }, [js, scenes, words, drama, clean]);
  const [fonts, setFonts] = useState(false);
  const [handle] = useState(() => delayRender("loading the painted words' font"));
  useLayoutEffect(() => {
    dramaReady().catch(() => {}).finally(() => (setFonts(true), continueRender(handle)));
  }, [handle]);
  useLayoutEffect(() => {
    if (!world || !fonts) return;
    try {
      if (drama) return drawDrama(world, frame, probe, ref.current!.getContext("2d")!);
      const s = stageFor(world);
      if (probe && frame === 0) world.check(s.cam).forEach((x) => console.error(`WORLD_CHECK ${x}`));
      world.pose(frame);
      const { view } = world.placeCam(s.cam, frame);
      world.aim(s.cam, frame, RH);
      world.light(frame, view);
      // light and shadows follow what the camera looks at, sized to it; the dark closes in behind it
      const reach = Math.min(26, Math.max(5, view.dist * 0.75));
      const step = (reach * 2) / 4096; // whole shadow-map steps, so shadows don't crawl as it moves
      const c = view.c.clone().set(Math.round(view.c.x / step) * step, Math.round(view.c.y / step) * step, Math.round(view.c.z / step) * step);
      s.sun.target.position.copy(c);
      s.sun.position.copy(c).add(new THREE.Vector3(-0.5, 0.85, 0.75).multiplyScalar(40));
      Object.assign(s.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 90 });
      s.sun.shadow.camera.updateProjectionMatrix();
      s.rim.target.position.copy(c);
      s.rim.position.copy(c).add(new THREE.Vector3(12, 14, -18));
      // a setting's land stays in sight behind the sets; without one the dark closes in close behind the subject
      s.fog.near = view.dist * (s.far ? 1.6 : 1.15);
      s.fog.far = s.far ? view.dist * 3.5 + 30 : view.dist * 2.6 + 12;
      s.far?.(s.cam);
      s.composer.render();
      const out = ref.current!.getContext("2d")!;
      out.drawImage(s.composer.renderer.domElement, 0, 0);
      const where = world.where();
      if (where) weatherOn(out, SETTINGS[where].weather, frame, RW, RH);
    } catch (e) {
      console.error(`WORLD_FAIL ${(e as Error).message}`);
      cancelRender(e);
    }
  }, [world, frame, probe, fonts, drama]);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <canvas ref={ref} width={RW} height={RH} style={{ width: "100%", height: "100%" }} />
      {captions && (drama ? <Phrases words={words} refrain={refrain} /> : steps ? (<><StepCard scenes={scenes} /><StepCaptions words={words} /></>) : <Captions words={words} headline={scenes[0]?.headline} />)}
    </AbsoluteFill>
  );
}

// A drama's captions (2026-12-12, the "In this town" reel): one word at a time high in the picture, rounded white letters
// with an ink edge, the callback's words in red.
function Phrases({ words, refrain }: { words: Word[]; refrain?: string }) {
  const now = useCurrentFrame() / FPS;
  const red = useMemo(() => phrasesOf(words, refrain).filter((p) => p.refrain), [words, refrain]);
  const i = words.findLastIndex((w) => now >= w.start - 0.03);
  const w = words[i];
  const said = w && now < Math.min(words[i + 1]?.start ?? Infinity, w.end + 0.35) ? w.word.replace(/["“”.,!?;:…]/g, "") : "";
  if (!said) return null;
  const isRed = red.some((p) => w.start >= p.start - 0.01 && w.end <= p.end + 0.01);
  const k = interpolate(now - w.start, [-0.03, 0.08], [0.8, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) });
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: H * 0.17, height: 200, display: "flex", alignItems: "flex-end", justifyContent: "center", textAlign: "center", font: `400 ${Math.min(150, Math.floor(1850 / Math.max(1, said.length)))}px/1 ${font.round}`, color: isRed ? "#ff3b3b" : "#fff", WebkitTextStroke: "18px #1c1310", paintOrder: "stroke fill", transform: `scale(${k})` }}>
      <span>{said}</span>
    </div>
  );
}

// Steps videos (2026-12-16, the reference reel): two or three words at a time, white with a dark edge, the CAPS word and
// numbers in yellow, cut at the end of a sentence.
const chunksOf = (words: Word[]) => {
  const out: Word[][] = [];
  for (const w of words) {
    const cur = out.at(-1);
    if (!cur || cur.length >= 3 || /[.!?,]$/.test(cur.at(-1)!.word) || cur.at(-1)!.scene !== w.scene) out.push([w]);
    else cur.push(w);
  }
  return out;
};
const loud = (w: string) => /[A-Z]{2,}|\d|\$|%/.test(w);
function StepCaptions({ words }: { words: Word[] }) {
  const now = useCurrentFrame() / FPS;
  const chunks = useMemo(() => chunksOf(words), [words]);
  const i = chunks.findLastIndex((c) => now >= c[0].start - 0.03);
  const c = chunks[i];
  if (!c || now > Math.min(chunks[i + 1]?.[0].start ?? Infinity, c.at(-1)!.end + 0.5)) return null;
  const k = interpolate(now - c[0].start, [-0.03, 0.08], [0.85, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) });
  const text = c.map((w) => w.word.replace(/["“”;:]/g, ""));
  const size = Math.min(96, Math.floor(1900 / Math.max(8, text.join(" ").length)));
  return (
    <div style={{ position: "absolute", left: 50, right: 50, top: H * 0.645, textAlign: "center", font: `400 ${size}px/1.1 ${font.round}`, color: "#fff", transform: `scale(${k})`, WebkitTextStroke: "12px #1a1a1a", paintOrder: "stroke fill", textShadow: "0 7px 0 rgba(0,0,0,.6)" }}>
      {text.map((t, j) => <span key={j} style={{ color: loud(t) ? "#ffd23a" : "#fff" }}>{j ? " " : ""}{t}</span>)}
    </div>
  );
}
// The sign at the top while a scene with a card plays ("STEP 1 · BUY ALONE"): cream board, dark red edge, pops in when it changes.
function StepCard({ scenes }: { scenes: Scene[] }) {
  const now = useCurrentFrame() / FPS;
  const i = scenes.findIndex((s) => now >= (s.start ?? 0) && now < (s.end ?? 0) + 0.3);
  const card = scenes[i]?.card;
  if (!card) return null;
  let from = i; // a card the scenes before also had stays up without popping again
  while (from > 0 && scenes[from - 1].card === card) from--;
  const t = now - (scenes[from].start ?? 0);
  const k = interpolate(t, [0, 0.22], [0.5, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2.2)) });
  const [big, small] = card.split("·").map((x) => x.trim());
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: H * 0.085, display: "flex", justifyContent: "center", opacity: Math.min(1, t / 0.08) }}>
      <div style={{ transform: `scale(${k}) rotate(-1.5deg)`, background: "linear-gradient(#fbf4e2, #efe2c4)", border: "7px solid #7d1f1a", outline: "3px solid #fbf4e2", outlineOffset: -14, borderRadius: 10, padding: "22px 54px 18px", textAlign: "center", boxShadow: "0 14px 0 rgba(0,0,0,.35), 0 20px 40px rgba(0,0,0,.35)" }}>
        <div style={{ font: `400 ${big.length > 8 ? 92 : 112}px/1 ${font.round}`, color: "#1c1714", whiteSpace: "nowrap" }}>{big}</div>
        {small && <div style={{ font: `700 34px/1 ${font.display}`, color: "#b0281f", letterSpacing: 5, marginTop: 10, whiteSpace: "nowrap" }}>{small.toUpperCase()}</div>}
      </div>
    </div>
  );
}

// One word at a time below the middle, white with a black edge; the money words are green (the reference videos' captions).
const MONEY = /^\$|^(cash|money|dollars?|millions?|billions?|rich|profits?|rent|gold|fees?|interest)$/i;
const HEAD = 2.2; // seconds the title holds at the top, so a muted viewer knows what is being built
function Captions({ words, headline }: { words: Word[]; headline?: string }) {
  const now = useCurrentFrame() / FPS;
  const i = words.findLastIndex((w) => now >= w.start - 0.03);
  const w = words[i];
  const said = w && now < Math.min(words[i + 1]?.start ?? Infinity, w.end + 0.5) ? w.word.replace(/["“”.,!?;:]/g, "") : "";
  const k = w ? interpolate(now - w.start, [-0.03, 0.08], [0.75, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) }) : 1;
  return (
    <>
      {headline && now < HEAD && <Headline text={headline} hgt={H} />}
      {said && (
        <div style={{ position: "absolute", left: 60, right: 60, top: H * 0.635, textAlign: "center", font: `400 ${Math.min(150, Math.floor(1650 / Math.max(1, said.length)))}px/1 ${font.impact}`, color: MONEY.test(said) ? "#3dff7c" : "#fff", transform: `scale(${k})`, WebkitTextStroke: "14px #000", paintOrder: "stroke fill", textShadow: "0 8px 0 rgba(0,0,0,.85)" }}>
          {said.toUpperCase()}
        </div>
      )}
    </>
  );
}
