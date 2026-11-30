// Redraws some scenes of a Blender Short with the current prompt (prompts/draw-blender.md), checks the whole Short,
// redraws the ones in that range that fail once, and re-exports the three.js preview. Scenes outside the range are
// never touched (the build step redraws every failing scene). Opus calls: one per scene, plus one per failing scene,
// ONE AT A TIME (parallel calls plus Blender ran the 16 GB Mac out of memory). --fix also redraws the failing scenes
// of another range without drawing them fresh.
//   npm run redraw -- <project id> 1-2 [--fix 4-12]      (scenes: a range "4-12", a list "5,6,11" or both "1-2,7")
//   npm run redraw -- <project id> --fix 5,6,11          (no fresh drawings: only redraw what fails, with its reasons)
import { existsSync, mkdirSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, dir, load, readJson } from "../server/project.ts";
import { assemble, drawScenes, exportThree, scenePath, writeCast } from "../server/bots/blender.ts";
import { readVoiced } from "../server/bots/voice.ts";

if (existsSync(join(ROOT, ".env"))) process.loadEnvFile(join(ROOT, ".env"));
const args = process.argv.slice(2);
const id = args[0];
const span = (r = "") => r.split(",").filter(Boolean).flatMap((part) => {
  const [a, b] = part.split("-").map(Number);
  return a ? Array.from({ length: (b || a) - a + 1 }, (_, k) => a - 1 + k) : [];
});
const fixAt = args.indexOf("--fix");
const todo = fixAt === 1 ? [] : span(args[1]);
const fix = fixAt > 0 ? span(args[fixAt + 1]) : [];
if (!id || !(todo.length || fix.length) || !existsSync(dir(id, "state.json"))) throw new Error("usage: npm run redraw -- <project id> [<scenes>] [--fix <scenes>]");
const state = load(id);
const scope = [...todo, ...fix];
const log = (l: string) => console.log(l);
const signal = new AbortController().signal;
// the old drawings, in case the new ones are worse
const keep = dir(id, "draw", `before-redraw-${Date.now()}`);
mkdirSync(keep, { recursive: true });
for (const i of scope) if (existsSync(scenePath(id, i))) copyFileSync(scenePath(id, i), join(keep, `scene-${String(i + 1).padStart(2, "0")}.py`));
writeCast(id);
const v = readVoiced(id) as unknown as Parameters<typeof drawScenes>[1];
const failed = todo.length ? await drawScenes(state, v, todo.map((i) => ({ i })), log, signal, 1) : [];
await assemble(id, "check", log, signal);
const problems = Object.entries(readJson<Record<string, string[]>>(dir(id, "blender", "checks.json"))).filter(([n]) => scope.includes(Number(n) - 1));
if (problems.length) {
  log(`redrawing ${problems.length} scene(s) that failed their checks`);
  failed.push(...(await drawScenes(state, v, problems.map(([n, why]) => ({ i: Number(n) - 1, note: `The last version of this scene failed its checks before render:\n${why.map((w) => `- ${w}`).join("\n")}\nFix every one.` })), log, signal, 1)));
  await assemble(id, "check", log, signal);
}
await exportThree(id, log, signal);
const left = Object.entries(readJson<Record<string, string[]>>(dir(id, "blender", "checks.json"))).filter(([n]) => scope.includes(Number(n) - 1));
console.log(`done. old drawings in ${keep}`);
if (failed.length) console.log(`couldn't write: ${failed.join("; ")}`);
if (left.length) console.log(`still failing: ${left.map(([n, w]) => `scene ${n}: ${w.join(" / ")}`).join("\n")}`);
