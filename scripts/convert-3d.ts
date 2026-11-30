// npx tsx scripts/convert-3d.ts [Name,Name,…]: rebuilds the flat library pictures (remotion/components/{Action,…}.tsx)
// once as 3D worlds in remotion/components/3d/ with Opus (prompts/convert-3d.md), then renders a test frame of each
// (projects/_stills/3d/) to catch crashes. Resumable: a picture already converted is kept (delete its file to redo it).
// One that crashes is redrawn with the error, twice at most, then dropped, so its flat original keeps playing.
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { ROOT } from "../server/project.ts";
import { OPUS, runClaude } from "../server/claude.ts";
import { fill } from "../server/bots/claude-bots.ts";
import { checkDrawing } from "../server/bots/draw.ts";
import { SceneVisual } from "../server/schemas.ts";
import { bundleFor, dropBundle, renderStills } from "../server/bots/remotion.ts";
import type { ExplainerProps } from "../remotion/Explainer.tsx";

const FILES = ["Action", "Ancient", "Built", "Economy", "Life", "Mind", "Money", "Nature", "Objects", "Relics", "Mono"];
const OUT = join(ROOT, "remotion", "components", "3d");
const EXAMPLES = join(OUT, "examples.json");
const fileOf = (name: string) => join(OUT, `${name}.tsx`);

// Each picture's props schema, by name.
const propsOf = new Map<string, z.ZodType>();
for (const o of SceneVisual.options) for (const n of o.shape.component.values) propsOf.set(String(n), o.shape.props);

// Every exported picture with its comment, and its file's other code (the helpers it may use), by name.
const pictures = new Map<string, { source: string; helpers: string }>();
for (const file of FILES) {
  const lines = readFileSync(join(ROOT, "remotion", "components", `${file}.tsx`), "utf8").split("\n");
  const starts = lines.flatMap((l, i) => (/^export function [A-Z]\w*\(/.test(l) ? [i] : []));
  const own = new Set<number>();
  const found: [string, number, number][] = [];
  starts.forEach((s, k) => {
    let a = s;
    while (a > 0 && lines[a - 1].startsWith("//")) a--;
    const end = k + 1 < starts.length ? starts[k + 1] : lines.length;
    let b = end;
    while (b > s && !lines[b - 1].startsWith("}")) b--; // up to its closing brace, not the next one's comment
    for (let i = a; i < b; i++) own.add(i);
    found.push([lines[s].match(/^export function (\w+)/)![1], a, b]);
  });
  const helpers = lines.filter((l, i) => !own.has(i) && !l.startsWith("import ")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  for (const [name, a, b] of found) if (propsOf.has(name)) pictures.set(name, { source: lines.slice(a, b).join("\n"), helpers });
}

console.log(`${pictures.size} library pictures`);
const only = process.argv[2]?.split(",");
const todo = only ?? [...pictures.keys()];
for (const n of todo) if (!pictures.has(n)) throw new Error(`no library picture named ${n}`);

const md = (f: string) => readFileSync(join(ROOT, "prompts", f), "utf8");
const draw = md("draw.md");
const kit = draw.slice(draw.indexOf("## The file"), draw.indexOf("## Two library drawings")).trim();
const d3 = md("draw-3d.md");
const threed = d3.slice(0, d3.indexOf("## Sound")).trim();
const examples: Record<string, unknown> = existsSync(EXAMPLES) ? JSON.parse(readFileSync(EXAMPLES, "utf8")) : {};

async function convert(name: string, note?: string): Promise<string | null> {
  const { source, helpers } = pictures.get(name)!;
  const schema = z
    .object({ code: z.string().min(80), example: z.record(z.string(), z.unknown()) })
    .superRefine((x, ctx) => {
      checkDrawing(x.code).forEach((message) => ctx.addIssue({ code: "custom", path: ["code"], message }));
      const ok = SceneVisual.safeParse({ component: name, props: x.example });
      if (!ok.success) ctx.addIssue({ code: "custom", path: ["example"], message: z.prettifyError(ok.error) });
    });
  const props = JSON.stringify(z.toJSONSchema(propsOf.get(name)!, { io: "input" }));
  const vars = { name, source: `${source}\n\n// Helpers from the same file (copy what you use; you can't import them):\n${helpers}`, props, kit, threed };
  try {
    const out = await runClaude({ model: OPUS, prompt: fill("convert-3d", vars, note), schema, timeoutMs: 10 * 60_000 });
    writeFileSync(fileOf(name), `// @ts-nocheck: written by scripts/convert-3d.ts from the flat ${name}.\n${out.code.replace(/from\s+["']kit["']/g, 'from "./kit.ts"')}\n`);
    examples[name] = out.example;
    writeFileSync(EXAMPLES, JSON.stringify(examples, null, 1));
    return null;
  } catch (e) {
    return (e as Error).message.slice(0, 200);
  }
}

// Several at a time; returns name → why it couldn't be drawn.
async function convertAll(jobs: { name: string; note?: string }[]) {
  const failed = new Map<string, string>();
  const queue = [...jobs];
  let done = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      const err = await convert(j.name, j.note);
      if (err) failed.set(j.name, err);
      console.log(`${++done}/${jobs.length} ${j.name}${err ? ` FAILED ${err}` : ""}`);
    }
  }));
  return failed;
}

function writeIndex() {
  const names = readdirSync(OUT).filter((f) => /^[A-Z]\w*\.tsx$/.test(f)).map((f) => f.slice(0, -4)).sort();
  writeFileSync(join(OUT, "index.ts"), `// Generated by scripts/convert-3d.ts: the library pictures redrawn as 3D worlds, by name.\n${names.map((n) => `export { default as ${n} } from "./${n}.tsx";`).join("\n") || "export {};"}\n`);
}

// One 4 s scene per picture; returns name → the error its 3D version threw.
async function check(names: string[]) {
  writeIndex();
  const scenes = names.map((n, k) => ({ narration: "", component: n, props: examples[n] ?? {}, start: k * 4, end: k * 4 + 4 }));
  const props = { scenes, words: [], audio: [], music: null, calm: true } as unknown as ExplainerProps;
  const lib3d = new Map<string, string>();
  const serveUrl = await bundleFor(join(ROOT, "remotion"));
  const out = join(ROOT, "projects", "_stills", "3d");
  const files = await renderStills(serveUrl, props, out, (l) => console.log(l), undefined, undefined, lib3d).finally(() => dropBundle(serveUrl));
  files.forEach((f, k) => console.log(`${names[k]} → ${f}`));
  return lib3d;
}

const undrawn = await convertAll(todo.filter((n) => !existsSync(fileOf(n))).map((name) => ({ name })));
let crashed = new Map<string, string>();
for (let round = 0; ; round++) {
  const have = todo.filter((n) => existsSync(fileOf(n)));
  if (!have.length) break;
  crashed = await check(have);
  if (!crashed.size || round === 2) break;
  console.log(`redrawing ${crashed.size} that crashed`);
  const again = await convertAll([...crashed].map(([name, e]) => ({ name, note: `Your last version crashed when rendered: ${e}. Fix that.` })));
  for (const [n, e] of again) undrawn.set(n, e);
}
// Still crashing after two redraws: drop them, so the flat originals play.
for (const n of crashed.keys()) rmSync(fileOf(n));
writeIndex();
console.log(`\ndone: ${todo.filter((n) => existsSync(fileOf(n))).length}/${todo.length} pictures in 3D`);
for (const [n, e] of undrawn) if (!existsSync(fileOf(n))) console.log(`not drawn: ${n}: ${e}`);
for (const [n, e] of crashed) console.log(`crashed, kept flat: ${n}: ${e}`);
