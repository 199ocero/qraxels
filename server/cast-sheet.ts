// npm run cast-sheet [--update]: renders the story Shorts' toy cast in fixed outfits and poses, the way a story drawing
// does (looks spread from `cast`), and compares it with the approved reference brand/cast-sheet.png. Fails when the
// character drifts (a rig change that moves the shoes, drops the apron…). --update saves the render as the new reference,
// only after the user approves the new look.
import { existsSync, copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { renderStill, selectComposition } from "@remotion/renderer";
import { ROOT } from "./project.ts";
import { bundleFor, dropBundle } from "./bots/remotion.ts";
import { toJs } from "./bots/draw.ts";
import { castLooks, type CastMember } from "./schemas.ts";
import fixture from "../remotion/fixture-mono.json" with { type: "json" };
import type { ExplainerProps } from "../remotion/Explainer.tsx";

const REF = join(ROOT, "brand", "cast-sheet.png");
// Below this structural similarity to the reference, the look has changed. Renders are deterministic (an unchanged rig
// scores 1.0000), and re-seating the face alone scored 0.9705, so any real change falls far below this.
const MIN_SSIM = 0.995;

const CAST: CastMember[] = [
  { name: "shopkeeper", color: "green", top: "hoodie", item: "apron", accent: "lime", pants: "denim", shoes: "white" },
  { name: "rival", color: "purple", top: "suit", hat: "tophat", accent: "gold", pants: "charcoal", shoes: "black" },
  { name: "mom", color: "pink", top: "hoodie", item: "scarf", accent: "gold", pants: "black", shoes: "white" },
  { name: "chef", color: "orange", top: "hoodie", hat: "chef", accent: "black", pants: "charcoal", shoes: "white" },
];

const SHEET = `import * as THREE from "three";
import { Frame, Three, hooded, stone, font, STAND, SIT, VICTORY, walk, run } from "kit";

export default function Scene({ p, t, cast }) {
  const cells = [
    ["SHOPKEEPER", { ...cast.shopkeeper, pose: STAND, mood: "happy" }, 0.55],
    ["RIVAL", { ...cast.rival, pose: STAND, mood: "smug" }, 0.55],
    ["MOM", { ...cast.mom, pose: STAND }, 0.55],
    ["CHEF", { ...cast.chef, pose: STAND, mood: "happy" }, 0.55],
    ["WALK", { ...cast.rival, pose: walk(1.2) }, Math.PI / 2],
    ["RUN", { ...cast.mom, pose: run(0.8) }, Math.PI / 2],
    ["CHEER", { ...cast.shopkeeper, pose: VICTORY, mood: "happy" }, 0.55],
    ["SHOCK", { ...cast.chef, pose: { ...STAND, ls: 140, le: 175, rs: -140, re: -175 }, mood: "shock" }, 0.4],
    ["SIDE", { ...cast.shopkeeper, pose: STAND }, Math.PI / 2],
  ];
  const bw = 360, bh = 640;
  return (
    <Frame p={p} t={t}>
      {cells.map(([, o, turn], i) => {
        const scene = new THREE.Scene();
        const floor = new THREE.Mesh(new THREE.BoxGeometry(3000, 20, 2400), stone("#2a2a2a", "concrete", 6));
        floor.position.y = -10;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(3000, 1600, 40), stone("#1f1f1f"));
        wall.position.set(0, 800, -700);
        const g = hooded(o);
        g.rotation.y = -Math.PI / 2 + turn;
        scene.add(floor, wall, g);
        const cam = new THREE.PerspectiveCamera(32, bw / bh, 1, 20000);
        cam.position.set(0, 330, 1500);
        cam.lookAt(0, 260, 0);
        return <Three key={i} box={{ left: (i % 3) * bw, top: Math.floor(i / 3) * bh, width: bw, height: bh }} scene={scene} camera={cam} />;
      })}
      {cells.map(([name], i) => (
        <text key={"t" + i} x={(i % 3) * bw + bw / 2} y={Math.floor(i / 3) * bh + 70} textAnchor="middle" fill="#fff" fontSize={36} fontFamily={font.impact}>{name}</text>
      ))}
    </Frame>
  );
}
`;

const out = join(mkdtempSync(join(tmpdir(), "cast-sheet-")), "cast-sheet.png");
const { music, ...base } = fixture as unknown as ExplainerProps;
const scenes = [{ ...base.scenes[0], props: { ...base.scenes[0].props, label: undefined } } as ExplainerProps["scenes"][number]]; // no label stamp
const props: ExplainerProps = { ...base, scenes, music: null, story: true, calm: true, captions: false, drawn: [toJs(SHEET)], cast: castLooks(CAST) };
const serveUrl = await bundleFor(join(ROOT, "remotion"));
try {
  const chromiumOptions = { gl: "angle" } as const;
  const composition = await selectComposition({ serveUrl, id: "Explainer", inputProps: props, chromiumOptions });
  await renderStill({ serveUrl, composition, inputProps: props, chromiumOptions, frame: 70, output: out });
} finally {
  dropBundle(serveUrl);
}

if (process.argv.includes("--update") || !existsSync(REF)) {
  copyFileSync(out, REF);
  console.log(`saved the reference: ${REF}`);
  process.exit(0);
}
// ffmpeg's SSIM (1 = identical), printed on stderr. Lighting and grain noise stay well above MIN_SSIM; a changed outfit or
// pose drops below it.
const ff = spawnSync("ffmpeg", ["-hide_banner", "-i", out, "-i", REF, "-lavfi", "ssim", "-f", "null", "-"], { encoding: "utf8" });
if (ff.error) throw new Error(`ffmpeg is needed to compare the sheets: ${ff.error.message}`);
const ssim = Number(/All:([\d.]+)/.exec(ff.stderr)?.[1]);
if (!(ssim >= MIN_SSIM)) {
  console.error(`the cast looks different from the approved reference (SSIM ${ssim}, needs ${MIN_SSIM}). New render: ${out}\nIf the change is wanted and approved: npm run cast-sheet -- --update`);
  process.exit(1);
}
console.log(`the cast matches the approved reference (SSIM ${ssim.toFixed(4)}). Render: ${out}`);
