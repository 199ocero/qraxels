import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { transformSync } from "esbuild";
import { z } from "zod";
import { ROOT, dir, readJson, type State } from "../project.ts";
import { lookOf, type Script } from "../schemas.ts";
import { OPUS, runClaude } from "../claude.ts";
import { fill } from "./claude-bots.ts";
import type { VoicedScenes } from "./voice.ts";
import { soundList, type Need } from "../sounds.ts";
import type { TallAs } from "../../remotion/Explainer.tsx";

// Each scene with a shot gets its own picture, written as a small component in the library's drawing kit, so no two
// videos (or scenes) show the same stock drawing with a new label. The library component stays as the fallback.
export const drawPath = (id: string, i: number) => dir(id, "draw", `scene-${String(i + 1).padStart(2, "0")}.tsx`);

// TSX → CommonJS for remotion/drawn.tsx to run; throws on a syntax error.
export const toJs = (tsx: string) => transformSync(tsx, { loader: "tsx", format: "cjs", jsx: "automatic", target: "es2022" }).code;

// Mirrors remotion/drawn.tsx IMPORTS (that file pulls in the Remotion runtime, so it isn't imported here).
const IMPORTS = ["react", "react/jsx-runtime", "remotion", "three", "kit"];

// Problems that would make the drawing crash or vary between frames; empty when it's fine.
// `cast`: a story Short's cast names. Then every character must be a cast member (hooded({ ...cast.name, … })) or a grey
// extra ("#888888"), so each one looks the same in every scene and nobody is invented or dressed from raw shapes.
export function checkDrawing(code: string, cast?: string[]): string[] {
  const out: string[] = [];
  if (cast?.length) {
    for (const call of calls(code, /\bhooded\s*\(|<Figure\b/g)) {
      const who = [...call.matchAll(/\.\.\.\s*cast\.(\w+)/g)].map((m) => m[1]);
      const unknown = who.filter((n) => !cast.includes(n));
      if (unknown.length) out.push(`it uses cast.${unknown[0]}, but the cast is only ${cast.map((n) => `cast.${n}`).join(", ")}`);
      else if (!who.length && !/["']#888888["']/.test(call)) out.push(`a character isn't from the cast: \`${call.slice(0, 80)}…\`. Spread a cast member, hooded({ ...cast.${cast[0]}, pose, mood }), or make it a grey extra with color: "#888888"`);
    }
  }
  try {
    toJs(code);
  } catch (e) {
    out.push(`it doesn't compile: ${(e as Error).message.slice(0, 400)}`);
  }
  for (const [, m] of code.matchAll(/from\s+["']([^"']+)["']/g)) if (!IMPORTS.includes(m)) out.push(`it imports "${m}"; only ${IMPORTS.join(", ")} are available`);
  if (/Math\.random|Date\.now|new Date/.test(code)) out.push("it uses Math.random or the clock; every frame must be a pure function of useCurrentFrame()");
  if (/(?<![.\w])(pop|ease|clamp)\s*\(/.test(code)) out.push("it calls pop, ease or clamp as a function; they're interpolate options objects, passed as k01's 4th argument: k01(f, a, b, pop)");
  if (/WebGLRenderer|useFrame|requestAnimationFrame|<Canvas\b/.test(code)) out.push("it renders three.js itself; build a THREE.Scene and camera each frame and draw them with <Three box scene camera /> from the kit");
  if (!/export\s+default/.test(code)) out.push("it has no `export default` component");
  if (/\boutfit\s*[:=]\s*\{?\s*\[/.test(code)) out.push('it gives `outfit` a list; it takes one value ("apron", "suit", "glasses" or "scarf")');
  // A home-made stage() is fixed to one canvas; the kit's follows the one the drawing plays on.
  if (/function\s+stage\s*\(|(const|let|var)\s+stage\s*=/.test(code)) out.push('it defines its own stage(); import stage from "kit" instead (it changes with the canvas)');
  return out;
}

// True when a drawing has a non-grey colour (a hex whose channels differ): a Short never has an all black-and-white scene
// (user, 2026-12-05). shortcut: only hex colours count, upgrade if drawings start using rgb()/hsl() or named colours.
export function hasColour(code: string): boolean {
  return [...code.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].some(([, h]) => {
    const c = h.length === 3 ? [...h].map((x) => parseInt(x + x, 16)) : [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return Math.max(...c) - Math.min(...c) > 40;
  });
}

// Each hooded(...) call's arguments / <Figure …> tag, found by matching brackets from where `re` matches.
function calls(code: string, re: RegExp): string[] {
  const out: string[] = [];
  for (const m of code.matchAll(re)) {
    const tag = m[0].startsWith("<");
    let depth = 0, i = m.index! + m[0].length - (tag ? 0 : 1);
    for (; i < code.length; i++) {
      const c = code[i];
      if (c === "(" || c === "{" || (tag && c === "<")) depth++;
      else if (c === ")" || c === "}" || (tag && c === ">")) depth--;
      if (depth === 0 && (tag ? c === ">" : c === ")")) break;
    }
    out.push(code.slice(m.index!, i + 1));
  }
  return out;
}

// A story Short's cast (script.json), for the drawing prompt and checkDrawing; [] for the other layouts.
export function castOf(state: State) {
  if (state.layout !== "explained" || !existsSync(dir(state.id, "script.json"))) return [];
  return readJson<Script>(dir(state.id, "script.json")).cast ?? [];
}
const castBlockOf = (cast: ReturnType<typeof castOf>) =>
  cast.map((m) => `- cast.${m.name}: ${m.color} ${m.top}${m.hat ? `, ${m.hat}` : ""}${m.item ? `, ${m.item}` : ""}, ${m.pants} trousers, ${m.shoes} sneakers → ${JSON.stringify(lookOf(m))}`).join("\n") || "(no cast)";

// Each scene's drawing as JS, or null where there's none (or it no longer compiles: the library picture plays).
export function drawnOf(id: string, n: number): (string | null)[] {
  return Array.from({ length: n }, (_, i) => {
    const f = drawPath(id, i);
    if (!existsSync(f)) return null;
    try {
      return toJs(readFileSync(f, "utf8"));
    } catch {
      return null;
    }
  });
}

// How a long video's drawing (compiled JS) shows in its vertical Shorts, from the markers its file exports (esbuild's
// CommonJS lists each export as `name: () => name`): see remotion/Explainer.tsx TallAs.
export const tallAsOf = (js: string | null): TallAs => (js === null ? null : /\bwideOnly: \(\) =>/.test(js) ? "pan" : /\bresponsive: \(\) =>/.test(js) ? "native" : "box");

// Gives up on a drawing's vertical layout: its Shorts pan across the wide one instead.
export function markWideOnly(id: string, i: number) {
  const f = drawPath(id, i);
  if (existsSync(f) && !/export const wideOnly\b/.test(readFileSync(f, "utf8"))) appendFileSync(f, "\nexport const wideOnly = true;\n");
}

// A library component's source, as an example of the drawing style.
function sourceOf(file: string, name: string): string {
  const src = readFileSync(join(ROOT, "remotion", "components", file), "utf8");
  const a = src.lastIndexOf("\n//", src.indexOf(`export function ${name}(`));
  return src.slice(a, src.indexOf("\nexport ", a + 3)).trim();
}

// `missing`: sounds the scene needs that the library lacks (prompts/draw-3d.md); the build finds real recordings of them.
const Drawing = z.object({
  code: z.string().min(80),
  missing: z.array(z.object({ id: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/), kind: z.enum(["bed", "spot"]), desc: z.string().min(8).max(160), search: z.string().min(2).max(60) })).max(3).optional(),
});
// Sounds the drawings asked for, per project (projects/{id}/draw/needs.json), for sourceSounds.
export const needsPath = (id: string) => dir(id, "draw", "needs.json");
export const readNeeds = (id: string): Need[] => (existsSync(needsPath(id)) ? JSON.parse(readFileSync(needsPath(id), "utf8")) : []);

// Draws the listed scenes, several at a time. A scene that fails twice keeps its library picture; returns those failures.
export async function drawScenes(state: State, v: VoicedScenes, todo: { i: number; note?: string }[], activity: (l: string) => void, signal: AbortSignal): Promise<string[]> {
  mkdirSync(dir(state.id, "draw"), { recursive: true });
  const shots = v.scenes.map((s, i) => `${i + 1}. ${s.shot ?? `(${s.component}, from the library)`}`).join("\n");
  const examples = [sourceOf("Built.tsx", "Masonry"), sourceOf("Ancient.tsx", "Obelisk")].join("\n\n");
  const sounds = soundList();
  const cast = castOf(state);
  const castBlock = castBlockOf(cast);
  const failed: string[] = [];
  let done = 0;
  const one = async ({ i, note }: { i: number; note?: string }) => {
    const s = v.scenes[i];
    const secs = (s.end ?? 0) - (s.start ?? 0);
    const words = v.words.filter((w) => w.scene === i).map((w) => `${w.word}@${(w.start - (s.start ?? 0)).toFixed(2)}`).join(" ");
    const vars = { sounds, topic: state.topic, n: String(i + 1), shot: s.shot ?? "", narration: s.narration, secs: secs.toFixed(1), frames: String(Math.round(secs * 30)), words, cast: castBlock, hit: s.hit ?? "none", label: state.layout === "short" ? "none (Shorts show no stamp: if the word matters, paint it big on the thing it names)" : "label" in s.props && s.props.label ? s.props.label : "none", shots, examples };
    try {
      const out = await runClaude({
        // Opus: drew cleaner, more believable scenes than Sonnet in a side-by-side test (~80 drawings per long video, so it costs more).
        model: OPUS,
        // Long videos are drawn for the wide 1920x1080 canvas (prompts/draw-long.md).
        // Every calm-style scene is a 3D world (prompts/draw-3d.md); the motivation style keeps its flat look, and so do
        // B&W Shorts: flat white line art on black, like the Shorts the audience already watched (user, 2026-12-03).
        prompt: fill("draw", vars, note, ...(state.layout === "long" ? ["long"] : [])) + (state.layout !== "short" && (s.in3d || state.layout !== "mono") ? `\n${fill("draw-3d", vars)}\n${fill("draw-sounds", vars)}` : "") + (state.layout === "short" ? `\n${fill("draw-short", vars)}\n${fill("draw-sounds", vars)}` : "") + (state.layout === "explained" ? fill("draw-story", vars) : ""), // explained = story Shorts; Shorts are flat 2D but still get real sound
        schema: Drawing.superRefine((x, ctx) => [...checkDrawing(x.code, cast.map((m) => m.name)), ...(state.layout === "short" && !hasColour(x.code) ? ["every colour in it is grey; a Short has at least one real colour in every scene (the story's material, the cash, a glowing stamp), with its glow"] : [])].forEach((message) => ctx.addIssue({ code: "custom", path: ["code"], message }))),
        signal,
      });
      // Long videos' drawings are made for both canvases; the marker tells their Shorts to play them as they are.
      const responsive = state.layout === "long" && !/export const responsive\b/.test(out.code);
      writeFileSync(drawPath(state.id, i), responsive ? `${out.code}\nexport const responsive = true;\n` : out.code);
      if (out.missing?.length) writeFileSync(needsPath(state.id), JSON.stringify([...readNeeds(state.id), ...out.missing], null, 1));
    } catch (e) {
      if (signal.aborted) throw e;
      failed.push(`scene ${i + 1}: ${(e as Error).message.slice(0, 120)}`);
    }
    activity(`drew ${++done}/${todo.length} scenes`);
  };
  const queue = [...todo];
  // A long video's ~70 drawings go 6 at a time; the short styles' few drawings 4 at a time.
  await Promise.all(Array.from({ length: state.layout === "long" ? 6 : 4 }, async () => {
    for (let x = queue.shift(); x; x = queue.shift()) await one(x);
  }));
  return failed;
}

// The opening scene plus the first payoff scene (the reveal): the pieces a Short's cover is rebuilt from.
const firstScene = (id: string) => {
  const scenes = existsSync(dir(id, "scenes.json")) ? readJson<{ scenes: { purpose?: string }[] }>(dir(id, "scenes.json")).scenes : [];
  const reveal = scenes.findIndex((x) => x.purpose === "payoff");
  return [...new Set([0, reveal].filter((i) => i >= 0))].flatMap((i) => (existsSync(drawPath(id, i)) ? [`// scene ${i + 1}\n${readFileSync(drawPath(id, i), "utf8").trim()}`] : [])).join("\n\n") || "(not drawn yet)";
};

// A drawn thumbnail (prompts/cover.md): projects/{id}/covers/{name}.tsx, compiled. An existing file is kept (redraw by
// deleting it, or edit it by hand); null when it can't be drawn, so the frame-and-title cover is used instead.
// `others`: the titles of the covers drawn beside this one (a long video's Shorts), so each gets its own idea.
// A Short's cover matches its video: the opening scene's drawing is its style reference (prompts/cover-short.md).
export async function drawCover(state: State, name: string, title: string, lines: string[], wide: boolean, signal: AbortSignal, others = "", note?: string): Promise<string | null> {
  const f = dir(state.id, "covers", `${name}.tsx`);
  // A note (from the phone-size check) redraws a cached cover; if that fails, the old one stays.
  if (!existsSync(f) || note) {
    const vars = {
      topic: state.topic,
      title,
      lines: lines.map((l) => `- ${l}`).join("\n"),
      others: others && `\n${others}\n`,
      size: wide ? "1920x1080, the YouTube video's thumbnail" : "1080x1920, the cover of a YouTube Short and a Facebook/Instagram Reel",
      format: wide
        ? "Safe area: keep everything that matters 60 px from the edges, and the bottom-right corner (x > 1650, y > 950) free: YouTube puts the duration there."
        : "Safe area: everything that matters stays inside x 90–990, y 300–1600 (the profile grid crops to the centre 3:4, the Shorts player covers the bottom). Stack it: the words in the top third, the hero in the middle, the mascot low. A Short's cover is seen SMALL, about 200 px wide on the Shorts shelf, in search and on the channel grid, so go bolder than a video thumbnail: at most 2 words (200–240 px tall), the hero filling about half the frame, and the mascot smaller beside it. The words are the punch of the opening claim (\"IT'S BAIT\", \"ON PURPOSE\"), so the cover, the title and the first second all promise the same thing.",
      example: readFileSync(join(ROOT, "prompts", "cover-example.tsx"), "utf8").trim(),
    };
    // Story Shorts: the cover stars the video's own cast in colour (prompts/cover-story.md), checked like the scenes.
    const cast = castOf(state);
    try {
      // Opus: one or a few covers per video, and they decide the click.
      const out = await runClaude({ model: OPUS, prompt: fill("cover", vars, note) + (cast.length ? fill("cover-story", { cast: castBlockOf(cast) }) : "") + (state.layout === "short" ? fill("cover-short", { scene: firstScene(state.id) }) : ""), schema: Drawing.superRefine((x, ctx) => checkDrawing(x.code, cast.map((m) => m.name)).forEach((message) => ctx.addIssue({ code: "custom", path: ["code"], message }))), signal });
      mkdirSync(dir(state.id, "covers"), { recursive: true });
      writeFileSync(f, out.code);
    } catch (e) {
      if (signal.aborted) throw e;
      return null;
    }
  }
  try {
    return toJs(readFileSync(f, "utf8"));
  } catch {
    return null;
  }
}
