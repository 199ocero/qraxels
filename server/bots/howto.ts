import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderFrames, selectComposition } from "@remotion/renderer";
import { z } from "zod";
import { PLACES, THINGS } from "../../remotion/drama.ts";
import { FEELINGS } from "../../remotion/faces.ts";
import { AGES, HAIRS, HATS, POSES, SKINS, TOPS } from "../../remotion/people2d.ts";
import { PROPS } from "../../remotion/props3d.ts";
import { SURFACES } from "../../remotion/surfaces.ts";
import { TIMES, TOON } from "../../remotion/toon.ts";
import type { ExplainerProps } from "../../remotion/Explainer.tsx";
import { OPUS, runClaude } from "../claude.ts";
import type { Job } from "../office.ts";
import { looksOf, settingSay, type Looks } from "../howto-looks.ts";
import { ROOT, dir, type Layout } from "../project.ts";
import { playable, soundList } from "../sounds.ts";
import { fill } from "./claude-bots.ts";
import { toJs } from "./draw.ts";
import { bundleFor, dropBundle, propsOf } from "./remotion.ts";
import { readVoiced, type VoicedScenes } from "./voice.ts";

// "How to build" Shorts (layout "howto"): the whole video is one three.js world that grows, written as one file
// (draw/world.tsx, prompts/draw-howto.md) and played by remotion/World.tsx. Pinoy dramas (layout "drama") are made the same
// way with their own kit (remotion/drama.ts), prompts and example.
const FPS = 30;
const EVERY = 15; // the contact sheet: two frames a second
const EXAMPLE = { howto: join(ROOT, "prompts", "howto", "bank.tsx"), drama: join(ROOT, "prompts", "drama", "busog.tsx"), barangay: join(ROOT, "prompts", "drama", "busog.tsx") };
type Style = keyof typeof EXAMPLE;
const styleOf = (layout: Layout): Style => (layout === "drama" || layout === "barangay" ? layout : "howto"); // barangay: the drama kit, their own prompts
export const worldPath = (id: string) => dir(id, "draw", "world.tsx");
export const worldOf = (id: string): string | undefined => (existsSync(worldPath(id)) ? toJs(readFileSync(worldPath(id), "utf8")) : undefined);

// What's wrong with a world's code before anything is rendered.
export function checkWorld(code: string, style: Style = "howto"): string[] {
  const out: string[] = [];
  if (!/export default function/.test(code)) out.push("the file must `export default function world(w) { … }`");
  if (/\b(Math\.random|Date\.now|performance\.now)\b|\b(setTimeout|requestAnimationFrame|fetch)\(|\b(globalThis|window|document|process)\.\w/.test(code)) out.push("no Math.random, clocks, timers, network, window or document: every frame must come out the same every time");
  if (/^\s*import\s(?!type)/m.test(code) || /\brequire\(/.test(code)) out.push("no imports: everything is on `w` (three.js itself is w.THREE)");
  const none = [...code.matchAll(/w\.prop\(\s*"([^"]+)"/g)].map((m) => m[1]).filter((x) => !PROPS[x] && !(style !== "howto" && THINGS[x]));
  if (none.length) out.push(`there are no props called ${[...new Set(none)].join(", ")}; use names from the list, or build it`);
  if (style !== "howto") {
    const named = (re: RegExp, all: object, what: string) => {
      const bad = [...new Set([...code.matchAll(re)].map((m) => m[1]).filter((x) => !(x in all)))];
      if (bad.length) out.push(`there are no ${what} called ${bad.join(", ")}; there are ${Object.keys(all).join(", ")}`);
    };
    named(/w\.place\(\s*"([^"]+)"/g, PLACES, "places");
    named(/w\.time\([^"\n]*"([^"]+)"\s*\)/g, TIMES, "times of day");
    if (!/w\.time\(/.test(code)) out.push("say what time of day it is: w.time(0, …)");
  }
  const ids = new Set(Object.keys(playable()));
  const unknown = [...code.matchAll(/(?:w\.(?:sound|bed)\(\s*|sound:\s*)"([a-z_0-9]+)"/g)].map((m) => m[1]).filter((x) => ids.size && !ids.has(x));
  if (unknown.length) out.push(`there are no sounds called ${[...new Set(unknown)].join(", ")}; use ids from the list`);
  try {
    toJs(code);
  } catch (e) {
    out.push(`it doesn't compile: ${(e as Error).message.slice(0, 400)}`);
  }
  return out;
}

// Who this video's people are, written into its world so every picture of them is the same.
export const withLooks = (code: string, looks?: Looks) => (looks ? code.replace(/export default function world\(w\)\s*\{/, (m) => `${m}\n  w.cast(${JSON.stringify({ you: looks.you.look, villain: looks.villain.look })}); /* set by the app: keep */${looks.setting ? `\n  w.setting(${JSON.stringify(looks.setting)}); /* set by the app: keep */` : ""}`) : code);
// The dollar eyes opened three videos in a row and came back up to a dozen times in one (2026-12-11).
export const greedyIssue = (code: string) => {
  const n = code.match(/"greedy"/g)?.length ?? 0;
  return n > 1 ? `the greedy face (dollar eyes) is used ${n} times; once in the whole video at most, so give the others a different strong feeling` : "";
};

// Each old text is replaced once; anything that isn't there exactly once is reported, not guessed at.
export function applyEdits(code: string, edits: { old: string; new: string }[]): { code: string; missed: string[] } {
  const missed: string[] = [];
  for (const e of edits) {
    if (code.split(e.old).length !== 2) missed.push(e.old.slice(0, 80));
    else code = code.replace(e.old, () => e.new);
  }
  return { code, missed };
}

// Renders two small frames a second and tiles them into sheets (24 a sheet, read left to right), with what went wrong.
export async function lookAt(id: string, props: ExplainerProps, serveUrl: string, activity: (l: string) => void, signal: AbortSignal, every = EVERY, scale = 0.25) {
  const out = dir(id, "stills");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "f"), { recursive: true });
  const crashed: string[] = [];
  const problems: string[] = [];
  const chromiumOptions = { gl: "angle" } as const;
  const inputProps = { ...props, probe: true };
  const onBrowserLog = ({ text }: { text: string }) => {
    const bad = text.match(/WORLD_FAIL (.*)/)?.[1];
    if (bad && !crashed.includes(bad)) crashed.push(bad);
    const c = text.match(/WORLD_CHECK (.*)/)?.[1];
    if (c && !problems.includes(c)) problems.push(c);
  };
  const composition = await selectComposition({ serveUrl, id: "Explainer", inputProps, chromiumOptions });
  const total = Math.ceil(composition.durationInFrames / every);
  try {
    await renderFrames({
      serveUrl, composition, inputProps, chromiumOptions, onBrowserLog, scale, everyNthFrame: every, muted: true,
      concurrency: 1, // one world in memory
      outputDir: join(out, "f"), imageFormat: "jpeg", jpegQuality: 80,
      onStart: () => {}, onFrameUpdate: (n) => n % 10 === 0 && activity(`looking at the build ${n}/${total}`),
    });
  } catch (e) {
    if (signal.aborted) throw e;
    if (!crashed.length) crashed.push((e as Error).message.slice(0, 400));
  }
  if (crashed.length) return { sheets: [], problems: [], crashed };
  const frames = readdirSync(join(out, "f")).sort();
  // the system ffmpeg (as blackEdges uses): Remotion's own has no tile filter
  const list = join(out, "f", "list.txt");
  writeFileSync(list, frames.map((f) => `file '${f}'`).join("\n"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-vf", "tile=8x3:padding=4:color=white", join(out, "sheet-%02d.jpeg")], { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] });
  rmSync(join(out, "f"), { recursive: true, force: true });
  return { sheets: readdirSync(out).filter((f) => f.startsWith("sheet-")).sort().map((f) => `stills/${f}`), problems, crashed };
}

// The script as the world's writer needs it: each step, its picture and the frame every word is said on.
export const stepsOf = (v: VoicedScenes) =>
  v.scenes.map((s, i) => [
    `## Scene ${i + 1} (frames ${Math.round((s.start ?? 0) * FPS)}–${Math.round((s.end ?? 0) * FPS)})`,
    `Picture: ${s.shot ?? ""}`,
    `Words: ${v.words.filter((w) => w.scene === i).map((w) => `${w.word}@${Math.round(w.start * FPS)}`).join(" ")}`,
  ].join("\n")).join("\n\n");

// What the kit has ready, for both prompts.
const named = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `- "${k}": ${v}`).join("\n");
const kit = (style: Style): Record<string, string> =>
  style === "howto"
    ? { props: named(PROPS), surfaces: SURFACES.join(", "), moods: Object.entries(FEELINGS).map(([k, v]) => `${k} (${v})`).join(", "), people: `age (${Object.keys(AGES).join(", ")}), skin (${Object.keys(SKINS).join(", ")}), hair (${HAIRS.join(", ")}), top (${TOPS.join(", ")})` }
    : {
        props: named(THINGS), more: Object.keys(PROPS).join(", "), surfaces: Object.keys(TOON).join(", "), places: named(PLACES),
        times: named(Object.fromEntries(Object.entries(TIMES).map(([k, t]) => [k, t.about]))),
        people: `age: ${Object.keys(AGES).join(", ")} · skin: ${Object.keys(SKINS).join(", ")} · hair: ${HAIRS.join(", ")} · top: ${TOPS.join(", ")} · hat: ${HATS.join(", ")}`,
        moods: Object.entries(FEELINGS).map(([k, v]) => `${k} (${v})`).join(", "), poses: POSES.join(", "), // the how-to faces (2026-12-12)
      };

// The acting plan (prompts/acting-drama.md, acting-howto.md; user, 2026-12-12: "the expression and other action should be the
// same as the voice-over"; for the how-tos too since 2026-12-15, "lacking in facial expression"): who is on screen and what
// they feel and do, on the word it changes. The world must stage every row. perScene: the fewest rows a scene may have.
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, "");
const FEELING_NAMES = Object.keys(FEELINGS) as [string, ...string[]];
export const actingSchema = (v: VoicedScenes, perScene = 1) =>
  z.object({
    cast: z.array(z.object({ id: z.string().regex(/^[a-z]+$/), who: z.string().min(3) })).min(1).max(6),
    rows: z.array(z.object({ scene: z.number().int().min(1).max(v.scenes.length), word: z.string().min(1).transform((w) => w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "")), nth: z.number().int().min(1).max(9).optional(), who: z.string(), feeling: z.enum(FEELING_NAMES), action: z.string().min(2).max(140), camera: z.string().min(2).max(140) })).min(v.scenes.length),
  }).superRefine((a, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", path: ["rows"], message });
    const ids = new Set(a.cast.map((c) => c.id));
    for (const r of a.rows) {
      if (!ids.has(r.who)) bad(`the row on "${r.word}" (scene ${r.scene}) is for "${r.who}", who isn't in the cast`);
      const times = v.words.filter((w) => w.scene === r.scene - 1 && norm(w.word) === norm(r.word)).length;
      if (times < (r.nth ?? 1)) bad(`scene ${r.scene} has ${times ? `"${r.word}" only ${times} time(s)` : `no word "${r.word}"`}`);
    }
    for (let n = 1; n <= v.scenes.length; n++) { const k = a.rows.filter((r) => r.scene === n).length; if (k < perScene) bad(`scene ${n} has ${k ? `only ${k} row` : "no row"}; give it at least ${perScene}, a face change on each word that turns it`); }
    const used = (f: string) => a.rows.filter((r) => r.feeling === f).length;
    if (used("confused") > 2) bad(`"confused" is used ${used("confused")} times; twice at most`);
    if (used("greedy") > 1) bad(`"greedy" is used ${used("greedy")} times; once at most`);
    // Variety (user, 2026-12-16: "the character expression … always repeating"; the first steps video was 31 of 42 rows happy, proud or laugh).
    const kinds = new Set(a.rows.map((r) => r.feeling)).size, most = Math.max(3, Math.ceil(a.rows.length / 5)), least = Math.min(9, Math.ceil(a.rows.length / 5));
    for (const f of FEELING_NAMES) if (used(f) > most) bad(`"${f}" is used ${used(f)} times; at most ${most}: swap some for other feelings that fit the line`);
    if (kinds < least) bad(`only ${kinds} different feelings; use at least ${least}`);
    const last: Record<string, string> = {};
    for (const r of a.rows) { if (last[r.who] === r.feeling) bad(`${r.who} is ${r.feeling} twice in a row (scene ${r.scene}, "${r.word}"); change it`); last[r.who] = r.feeling; }
  });
export type Acting = z.infer<ReturnType<typeof actingSchema>>;
const frameOfWord = (v: VoicedScenes, scene: number, word: string, nth = 1) => Math.round((v.words.filter((w) => w.scene === scene - 1 && norm(w.word) === norm(word))[nth - 1]?.start ?? 0) * FPS);
const actingText = (a: Acting, v: VoicedScenes) =>
  [...a.cast.map((c) => `- ${c.id}: ${c.who}`), "", ...a.rows.map((r) => `- Scene ${r.scene}, on "${r.word}"${r.nth ? ` (its ${r.nth}. time)` : ""} (frame ${frameOfWord(v, r.scene, r.word, r.nth)}): ${r.who} is ${r.feeling}. Does: ${r.action}. Camera: ${r.camera}.`)].join("\n");
// The rows the world doesn't stage: each needs `w.mood(<id…>, w.at(scene, "word"…), "feeling")`.
export function actingIssues(code: string, a: Acting): string[] {
  const calls = [...code.matchAll(/w\.mood\(\s*([a-zA-Z_$][\w$]*)\s*,\s*w\.at\(\s*(\d+)\s*,\s*"([^"]+)"\s*(?:,\s*(\d+)\s*)?\)[^;\n]*?,\s*"([a-z]+)"\s*\)/g)].map((m) => ({ who: m[1].toLowerCase(), scene: Number(m[2]), word: norm(m[3]), nth: Number(m[4] ?? 1), feeling: m[5] }));
  const missed = a.rows.filter((r) => !calls.some((c) => c.who.startsWith(r.who) && c.scene === r.scene && c.word === norm(r.word) && c.nth === (r.nth ?? 1) && c.feeling === r.feeling));
  return missed.map((r) => `the acting plan says scene ${r.scene}, on "${r.word}"${r.nth ? ` (its ${r.nth}. time)` : ""}: ${r.who} is ${r.feeling} (${r.action}); write w.mood(${r.who}, w.at(${r.scene}, "${r.word}"${r.nth && r.nth > 1 ? `, ${r.nth}` : ""}), "${r.feeling}") on the ${r.who} of that scene and stage the action`);
}

const worldSchema = (style: Style) => z.object({ code: z.string().min(400) }).superRefine((x, ctx) => [...checkWorld(x.code, style), ...(style === "howto" ? [greedyIssue(x.code)].filter(Boolean) : [])].forEach((message) => ctx.addIssue({ code: "custom", path: ["code"], message })));
const Fix = z.object({ issues: z.array(z.string()), edits: z.array(z.object({ old: z.string().min(1), new: z.string() })) });
const SLOW = 20 * 60_000; // a whole world is one long answer: no output for minutes is normal

export const buildWorld: Job = async ({ state, note, activity, signal }) => {
  const style = styleOf(state.layout);
  const v = readVoiced(state.id);
  const looks = style === "howto" ? looksOf(state.id) : undefined;
  const who: Record<string, string> = { you: looks?.you.say ?? "a man with side-parted hair and a white shirt", villain: looks?.villain.say ?? "a man with a dark blue jacket and a yellow scarf", opening: looks ? `${looks.opening.say}. "You" start ${looks.opening.mood}` : "as the first scene's picture says", setting: settingSay(looks) };
  const steps = stepsOf(v);
  const format = state.layout === "steps" ? readFileSync(join(ROOT, "prompts", "world-steps.md"), "utf8") : ""; // the steps videos' own rules, over the how-to's
  const asked = [note, existsSync(dir(state.id, "draw", "note.txt")) ? readFileSync(dir(state.id, "draw", "note.txt"), "utf8") : ""].filter(Boolean).join("\n");
  mkdirSync(dir(state.id, "draw"), { recursive: true });
  const fresh = !existsSync(worldPath(state.id));
  const actingPath = dir(state.id, "draw", "acting.json");
  let acting: Acting | undefined;
  if (fresh || !existsSync(actingPath)) {
    activity("planning the acting, word by word");
    const prompt = style === "howto"
      ? fill("acting-howto", { steps, format, moods: FEELING_NAMES.join(", "), you: who.you, villain: who.villain }, asked || undefined)
      : fill("acting-drama", { steps, moods: FEELING_NAMES.join(", "), kind: style === "barangay" ? "a funny barangay episode: neighbors, one everyday event, a punchline" : "an \"In this town\" drama, funny first and heartbreaking at the end" }, asked || undefined);
    acting = await runClaude({ model: OPUS, prompt, schema: actingSchema(v, style === "howto" ? 2 : 1), timeoutMs: SLOW, signal });
    writeFileSync(actingPath, JSON.stringify(acting, null, 2));
  } else acting = JSON.parse(readFileSync(actingPath, "utf8")) as Acting;
  const acted = { acting: acting ? actingText(acting, v) : "" };
  if (fresh) {
    activity("building the world");
    const w = await runClaude({ model: OPUS, prompt: fill(`draw-${style}`, { steps, format, ...who, ...kit(style), ...acted, sounds: soundList(), example: readFileSync(EXAMPLE[style], "utf8") }, asked || undefined), schema: worldSchema(style), timeoutMs: SLOW, signal });
    writeFileSync(worldPath(state.id), withLooks(w.code, looks));
  }
  const serveUrl = await bundleFor(dir(state.id), activity);
  const fixed: string[] = [];
  let seen = { sheets: [] as string[], problems: [] as string[], crashed: [] as string[] };
  try {
    // Crashes are fixed until it plays; a world that plays is looked over twice, then it's the user's to judge.
    let reviews = 0;
    for (let round = 0; round < (acting ? 7 : 5); round++) { // a drama keeps going until every acting row is staged
      seen = await lookAt(state.id, propsOf(v, state.id, [], state.layout), serveUrl, activity, signal);
      const code = readFileSync(worldPath(state.id), "utf8");
      const unacted = acting ? actingIssues(code, acting) : [];
      if (!seen.crashed.length && reviews >= 2 && !unacted.length) break;
      if (!seen.crashed.length) reviews++;
      seen.problems = [...seen.problems, ...unacted];
      activity(seen.crashed.length ? "fixing what broke" : "looking over every step");
      const wrong = seen.crashed.length
        ? `It crashed, so there are no pictures yet: ${seen.crashed.join("; ").slice(0, 900)}`
        : `${seen.problems.length ? `Measured problems:\n${seen.problems.map((p) => `- ${p}`).join("\n")}\n\n` : ""}Look at every sheet with Read: ${seen.sheets.join(", ")}.`;
      const ask = asked && reviews < 2 ? `\n\nThe user asked for this, do it first:\n${asked}` : "";
      const fix = await runClaude({ model: OPUS, prompt: fill(`review-${style}`, { steps, format, ...who, ...kit(style), ...acted, wrong: wrong + ask, code, sounds: soundList(), every: String(EVERY) }), schema: Fix, tools: seen.sheets.length ? ["Read"] : [], cwd: dir(state.id), timeoutMs: SLOW, onActivity: activity, signal });
      if (!fix.edits.length) break;
      const next = applyEdits(code, fix.edits);
      const bad = checkWorld(next.code, style);
      if (bad.length) {
        fixed.push(`skipped a fix that wouldn't run (${bad[0].slice(0, 80)})`);
        break;
      }
      writeFileSync(worldPath(state.id), next.code);
      fixed.push(...fix.issues);
    }
  } finally {
    dropBundle(serveUrl);
  }
  if (seen.crashed.length) throw new Error(`the 3D world still crashes: ${seen.crashed[0].slice(0, 300)}. Hit Retry to have it fixed again`);
  rmSync(dir(state.id, "draw", "note.txt"), { force: true });
  const offPlan = acting ? actingIssues(readFileSync(worldPath(state.id), "utf8"), acting).length : 0;
  return `${offPlan ? `${offPlan} face change(s) of the acting plan still aren't staged. ` : ""}${fresh ? "Built" : "Reworked"} the 3D world in ${v.scenes.length} steps.${fixed.length ? ` Fixed ${fixed.length} thing(s): ${fixed.slice(0, 3).join("; ").slice(0, 400)}.` : " Looked at every half second, all good."}${seen.problems.length ? ` Still open: ${seen.problems.slice(0, 2).join("; ")}.` : ""}`;
};
