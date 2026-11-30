// Blender Shorts' build and render (layout "blender"): Opus writes each scene as Python for the scene kit
// (prompts/draw-blender.md), blender/safety.py vets it before it ever runs, blender/assemble.py builds the whole Short
// in one Blender session under the memory guard, checks it (every named thing in frame on its word, faces not hidden,
// the camera still on its landing word, no cuts inside a place, no body inside a counter);
// scenes that fail are redrawn once with the reasons. The render step renders blender.mp4, which Remotion mixes with
// the voice, music, sounds and captions.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { Job } from "../office.ts";
import { ROOT, dir, readJson, writeJson, type State } from "../project.ts";
import { blenderLookOf, type BlenderCastMember, type BlenderScene, type Script } from "../schemas.ts";
import { OPUS, runClaude } from "../claude.ts";
import { fill } from "./claude-bots.ts";
import { readVoiced } from "./voice.ts";
import { soundList } from "../sounds.ts";

const FPS = 30;
const BLENDER = process.env.BLENDER || "blender";
// Blender is killed past this many MB (scripts/blender-guard.sh): a 16 GB Mac mini must never run out of memory.
// read when Blender starts: this module loads before server/index.ts reads .env, so a top-level read saw no value
const memCap = () => Number(process.env.BLENDER_MEM_MB || 4500);

export const scenePath = (id: string, i: number) => dir(id, "draw", `scene-${String(i + 1).padStart(2, "0")}.py`);
type Voiced = { scenes: BlenderScene[]; words: { word: string; start: number; end: number; scene: number }[] };

// What blender/safety.py finds wrong with a scene file (empty when it may run).
export function checkScene(code: string, cast: string[]): string[] {
  const f = join(tmpdir(), `qraxels-scene-${process.pid}-${Date.now()}.py`);
  writeFileSync(f, code);
  try {
    const r = spawnSync("python3", [join(ROOT, "blender", "safety.py"), f, cast.join(",")], { encoding: "utf8" });
    if (r.error) return [`the safety check couldn't run: ${r.error.message}`];
    return r.stdout.split("\n").filter(Boolean);
  } finally {
    rmSync(f, { force: true });
  }
}

const castOf = (id: string) => (readJson<Script>(dir(id, "script.json")).cast ?? []) as BlenderCastMember[];

// The cast's looks for blender/assemble.py (blender/cast.json): lookOf + hair and facial hair.
export function writeCast(id: string) {
  mkdirSync(dir(id, "blender"), { recursive: true });
  writeJson(dir(id, "blender", "cast.json"), Object.fromEntries(castOf(id).map((m) => [m.name, blenderLookOf(m)])));
}

// Runs blender/assemble.py under the memory guard; progress lines go to `activity`.
export function assemble(id: string, mode: "check" | "render" | "preview", activity: (l: string) => void, signal: AbortSignal, part = ""): Promise<string> {
  return guarded("assemble.py", [mode, part], id, activity, signal);
}

// The share of memory macOS reports free (memory_pressure), or 100 if it can't be read.
const memFree = () => Number(spawnSync("memory_pressure", { encoding: "utf8" }).stdout.match(/free percentage: (\d+)/)?.[1] ?? 100);

// A blender/ script run headless under the memory guard, with the project folder as its first argument. Back-to-back
// runs (the preview export runs one per place) find the last one's memory not yet given back: it waits up to 3
// minutes for the guard's 40% headroom instead of failing at once.
async function guarded(script: string, rest: string[], id: string, activity: (l: string) => void, signal: AbortSignal): Promise<string> {
  const want = Number(process.env.BLENDER_MIN_FREE || 40) + 2;
  for (let t = 0; t < 36 && memFree() < want && !signal.aborted; t++) {
    if (t === 0) activity("waiting for memory to free up before starting Blender");
    await new Promise((r) => setTimeout(r, 5000));
  }
  const cap = memCap();
  return new Promise((resolve, reject) => {
    const args = [String(cap), "-b", "--factory-startup", "--python-exit-code", "1", "-P", join(ROOT, "blender", script), "--", dir(id), ...rest];
    const child = spawn(join(ROOT, "scripts", "blender-guard.sh"), args, { cwd: ROOT, signal, env: { ...process.env, BLENDER } });
    let out = "";
    let err = "";
    const total = Math.round((readVoiced(id).scenes.at(-1)?.end ?? 0) * FPS);
    child.stdout.on("data", (d) => {
      out += d;
      const frame = String(d).match(/Video append frame (\d+)/g)?.pop()?.match(/\d+/)?.[0];
      if (frame) activity(`rendering frame ${frame}/${total}`);
      else if (/BUILT|CHECKS/.test(String(d))) activity(String(d).trim().split("\n").pop()!.slice(0, 80));
    });
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) return resolve(out);
      const why = /GUARD: killed/.test(err) ? `Blender went over ${cap} MB and was stopped to protect the Mac` : `Blender exited ${code}: ${(err + out).slice(-600)}`;
      reject(new Error(why));
    });
  });
}

// Opus writes the listed scenes (4 at a time); a scene whose file still fails its checks keeps its last version.
export async function drawScenes(state: State, v: Voiced, todo: { i: number; note?: string }[], activity: (l: string) => void, signal: AbortSignal, parallel = 4): Promise<string[]> {
  mkdirSync(dir(state.id, "draw"), { recursive: true });
  const cast = castOf(state.id).map((m) => m.name);
  const sounds = soundList();
  const lines = v.scenes.map((s, k) => `${k + 1}. [${s.location}, ${s.light}] ${s.narration}`).join("\n");
  const failed: string[] = [];
  let done = 0;
  const one = async ({ i, note }: { i: number; note?: string }) => {
    const s = v.scenes[i];
    const f0 = Math.round((s.start ?? 0) * FPS) + 1;
    const secs = (s.end ?? 0) - (s.start ?? 0);
    const vars = {
      topic: state.topic,
      n: String(i + 1),
      total: String(v.scenes.length),
      secs: secs.toFixed(1),
      frames: String(Math.round(secs * FPS)),
      f0: String(f0),
      narration: s.narration,
      words: v.words.filter((w) => w.scene === i).map((w) => `${w.word}@${Math.round(w.start * FPS) + 1}`).join(" "),
      location: s.location,
      set: s.set,
      prev_location: i ? v.scenes[i - 1].location : "(none: this is the first scene)",
      light: s.light,
      cast_moods: s.cast.map((c) => `${c.name} (${c.mood})`).join(", ") || "nobody",
      shot: s.shot,
      move: s.camera.move,
      land: s.camera.land,
      peak: s.peak ? "\nThis is THE PEAK line: the biggest face of the video goes here." : "",
      lines,
      sounds,
    };
    try {
      const out = await runClaude({
        model: OPUS,
        prompt: fill("draw", vars, note, "blender"),
        schema: z.object({ code: z.string().min(40) }).superRefine((x, ctx) => checkScene(x.code, cast).forEach((message) => ctx.addIssue({ code: "custom", path: ["code"], message }))),
        signal,
      });
      writeFileSync(scenePath(state.id, i), out.code);
    } catch (e) {
      if (signal.aborted) throw e;
      failed.push(`scene ${i + 1}: ${(e as Error).message.slice(0, 120)}`);
    }
    activity(`wrote ${++done}/${todo.length} scenes`);
  };
  const queue = [...todo];
  await Promise.all(Array.from({ length: parallel }, async () => {
    for (let x = queue.shift(); x; x = queue.shift()) await one(x);
  }));
  return failed;
}

// The build step: write the scenes, assemble and check, redraw what failed once.
export const buildBlender: Job = async ({ state, note, activity, signal }) => {
  writeCast(state.id);
  const v = readVoiced(state.id) as unknown as Voiced;
  const missing = v.scenes.flatMap((_, i) => (existsSync(scenePath(state.id, i)) ? [] : [{ i, note }]));
  const undrawn = missing.length ? await drawScenes(state, v, missing, activity, signal) : [];
  activity("building the world in Blender");
  await assemble(state.id, "check", activity, signal);
  let problems = readJson<Record<string, string[]>>(dir(state.id, "blender", "checks.json"));
  const redo = Object.entries(problems).map(([n, why]) => ({ i: Number(n) - 1, note: `The last version of this scene failed its checks before render:\n${why.map((w) => `- ${w}`).join("\n")}\nFix every one.` }));
  if (redo.length) {
    activity(`redrawing ${redo.length} scene(s) that failed their checks`);
    undrawn.push(...(await drawScenes(state, v, redo, activity, signal)));
    await assemble(state.id, "check", activity, signal);
    problems = readJson<Record<string, string[]>>(dir(state.id, "blender", "checks.json"));
  }
  await exportThree(state.id, activity, signal);
  const left = Object.entries(problems);
  const head = `Built ${v.scenes.length} scenes in Blender.`;
  const fixedNote = redo.length ? ` Redrew ${redo.length} scene(s) that failed the checks.` : "";
  const leftNote = left.length ? ` Still failing: ${left.map(([n, w]) => `scene ${n}: ${w[0]}`).join("; ").slice(0, 400)}.` : " Every check passed.";
  return `${head}${fixedNote}${leftNote}${undrawn.length ? ` Couldn't write: ${undrawn.join("; ").slice(0, 200)}.` : ""} Preview it in the editor below before the full render.`;
};

// The preview before the slow render: every place exported to three.js (blender/export_three.py, ~20 s each), played
// by Remotion Studio's ThreeShort composition. shortcut: one folder, so only the last project built can be previewed.
export const PREVIEW_DIR = join(ROOT, "public", "threetest", "short");
export const STUDIO_PORT = 4322; // the app itself is on PORT (4321); web/Chat.tsx embeds this one
export async function exportThree(id: string, activity: (l: string) => void, signal: AbortSignal) {
  const parts = renderParts(readJson<{ scenes: { location: string }[] }>(dir(id, "scenes.json")).scenes).map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`));
  rmSync(PREVIEW_DIR, { recursive: true, force: true });
  mkdirSync(PREVIEW_DIR, { recursive: true });
  for (const [k, p] of parts.entries()) {
    activity(`exporting the preview: place ${k + 1}/${parts.length} (scenes ${p})`);
    await guarded("export_three.py", [p, PREVIEW_DIR], id, activity, signal);
  }
  // the story's one voice take (server/bots/voice.ts writes it as the first scene's file)
  copyFileSync(dir(id, "audio", "scene-00.mp3"), join(PREVIEW_DIR, "voice.mp3"));
  writeFileSync(join(PREVIEW_DIR, "parts.json"), JSON.stringify(parts));
  writeFileSync(join(PREVIEW_DIR, "project.txt"), id); // whose export this is (renderThree re-exports another's)
  // the final render's sound mix (music, the scenes' sound effects, ambience), so the preview is heard as it will be
  const { propsOf, tracksFor } = await import("./remotion.ts"); // dynamic: remotion.ts imports this module
  const state = readJson<State>(dir(id, "state.json"));
  const props = propsOf(readVoiced(id), id, await tracksFor(activity, state), "blender");
  writeFileSync(join(PREVIEW_DIR, "mix.json"), JSON.stringify({ scenes: props.scenes, words: props.words, music: props.music, seed: props.seed, sounds: props.sounds, drawn: props.blenderSounds }));
  await ensureStudio();
}

// Starts Remotion Studio (where the preview plays) unless it's already up; it keeps running after the server stops.
async function ensureStudio() {
  const up = await new Promise<boolean>((r) => {
    const c = createConnection(STUDIO_PORT, "127.0.0.1").on("connect", () => (c.end(), r(true))).on("error", () => r(false));
  });
  if (up) return;
  spawn("npx", ["remotion", "studio", "remotion/index.ts", "--no-open", "--port", String(STUDIO_PORT)], { cwd: ROOT, detached: true, stdio: "ignore" }).unref();
}

// The render step's first half, the default way: the three.js picture of the preview export (Remotion's ThreeShort at
// full 1080x1920 with motion blur, depth of field, shading and bloom) to threejs.mp4. ~0.5 s a frame (a 65 s Short in
// ~6 min) against Blender's ~4-5 s, and on 2026-11-30 it looked as good or better (Blender blew the office faces out
// to white). BLENDER_FINAL=blender renders in Blender instead (renderBlender). Returns the file's name.
export async function renderThree(id: string, activity: (l: string) => void, signal: AbortSignal): Promise<string> {
  const mine = join(PREVIEW_DIR, "project.txt");
  if (!existsSync(mine) || readFileSync(mine, "utf8") !== id) await exportThree(id, activity, signal);
  const { bundle } = await import("@remotion/bundler");
  const { makeCancelSignal, renderMedia, selectComposition } = await import("@remotion/renderer");
  activity("bundling the three.js picture");
  const serveUrl = await bundle({ entryPoint: join(ROOT, "remotion", "index.ts") });
  try {
    const chromiumOptions = { gl: "angle" } as const;
    const composition = await selectComposition({ serveUrl, id: "ThreeShort", chromiumOptions });
    const { cancelSignal, cancel } = makeCancelSignal();
    signal.addEventListener("abort", cancel);
    let last = -1;
    await renderMedia({
      serveUrl, composition, cancelSignal, chromiumOptions, codec: "h264", muted: true, concurrency: 2,
      outputLocation: dir(id, "threejs.mp4"),
      onProgress: ({ progress }) => {
        const pct = Math.floor(progress * 100);
        if (pct !== last) activity(`rendering the picture ${(last = pct)}%`);
      },
    });
  } finally {
    rmSync(serveUrl, { recursive: true, force: true });
  }
  return "threejs.mp4";
}

// The runs of scenes in one place, as [first, last] scene numbers. A Short only cuts where the place changes, so each
// run renders on its own and the parts join exactly at the cuts.
export function renderParts(scenes: { location: string }[]): [number, number][] {
  const parts: [number, number][] = [];
  scenes.forEach((s, i) => (i > 0 && s.location === scenes[i - 1].location ? (parts[parts.length - 1][1] = i + 1) : parts.push([i + 1, i + 1])));
  return parts;
}

const pad = (n: number) => String(n).padStart(2, "0");

// The render step's first half: the full 1080x1920 Blender render to blender.mp4 (the slow part, ~1-5 s a frame).
// One Blender per place (only that place's models, cast and simulations in memory: all of them at once reached a
// 15 GB footprint), then the parts are joined. A part already rendered from the same drawings is kept, so a render
// stopped part-way resumes. shortcut: kit (blender/kit) changes don't mark parts stale; redo the render after one.
export async function renderBlender(state: State, activity: (l: string) => void, signal: AbortSignal, preview = false) {
  writeCast(state.id);
  const sub = preview ? "preview" : "parts";
  const scenes = readJson<{ scenes: { location: string }[] }>(dir(state.id, "scenes.json")).scenes;
  const parts = renderParts(scenes);
  const inputs = ["scenes.json", join("audio", "words.json"), join("blender", "cast.json"), ...scenes.map((_, i) => join("draw", `scene-${pad(i + 1)}.py`))];
  const newest = Math.max(...inputs.filter((f) => existsSync(dir(state.id, f))).map((f) => statSync(dir(state.id, f)).mtimeMs));
  for (const [k, [a, b]] of parts.entries()) {
    // Blender writes part-NN.partial.mp4 and it is renamed only once Blender finishes: a render cut off part-way
    // (stopped, crashed, server killed) never leaves a file that looks finished
    const out = dir(state.id, "blender", sub, `part-${pad(a)}.mp4`);
    const partial = out.replace(/\.mp4$/, ".partial.mp4");
    if (existsSync(out) && statSync(out).mtimeMs > newest) continue;
    rmSync(out, { force: true });
    rmSync(partial, { force: true });
    activity(`rendering place ${k + 1}/${parts.length} (scenes ${a}-${b})`);
    await assemble(state.id, preview ? "preview" : "render", activity, signal, `${a}-${b}`);
    if (!existsSync(partial)) throw new Error(`Blender finished scenes ${a}-${b} without writing ${partial}`);
    renameSync(partial, out);
  }
  // every part has the same encoder settings, so the streams are joined as they are (no re-encode)
  const list = dir(state.id, "blender", sub, "list.txt");
  const joined = preview ? dir(state.id, "blender", "preview", "picture.mp4") : dir(state.id, "blender.mp4");
  writeFileSync(list, parts.map(([a]) => `file 'part-${pad(a)}.mp4'`).join("\n") + "\n");
  execFileSync("npx", ["remotion", "ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", joined], { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] });
  if (!existsSync(joined)) throw new Error(`joining the parts didn't write ${joined}`);
  return joined;
}

// The sounds each scene file returned, and the CC-BY credit lines of the downloaded models the video shows.
export function bakeOf(id: string): { sounds: { id: string; f?: number; vol?: number; dur?: number }[][]; credits: string[] } {
  const f = dir(id, "blender", "bake.json");
  if (!existsSync(f)) return { sounds: [], credits: [] };
  const bake = readJson<{ sounds: { id: string; f?: number }[][]; models: string[] }>(f);
  const cf = join(ROOT, "blender", "assets", "models", "credits.json");
  const all: Record<string, string> = existsSync(cf) ? JSON.parse(readFileSync(cf, "utf8")) : {};
  return { sounds: bake.sounds, credits: bake.models.flatMap((m) => (all[m] ? [all[m]] : [])) };
}
