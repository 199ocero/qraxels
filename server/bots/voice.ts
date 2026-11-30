import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { Job } from "../office.ts";
import { ROOT, dir, isStory, readJson, writeJson, type Layout } from "../project.ts";
import type { Scenes, Word } from "../schemas.ts";

// What the Explainer composition plays: one or more audio files placed on the timeline.
export type AudioClip = { src: string; start: number };
export type VoicedScenes = Scenes & { audio: AudioClip[]; words: Word[] };
type Timing = { start: number; end: number };

export function run(cmd: string, args: string[], onLine: (l: string) => void = () => {}, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: ROOT, signal });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => {
      err += d;
      onLine(String(d).trim().split("\n").pop()!.slice(0, 80));
    });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} exited ${code}: ${err.slice(-500)}`))));
  });
}

// Local engines write voice.wav + words.json + timings.json into the project's audio folder.
async function local(id: string, args: string[], activity: (l: string) => void, signal: AbortSignal): Promise<{ audio: AudioClip[]; words: Word[]; timings: Timing[] }> {
  activity("warming up my voice…");
  await run("uv", args, () => activity("speaking…"), signal);
  return {
    audio: [{ src: "audio/voice.wav", start: 0 }],
    words: readJson<Word[]>(dir(id, "audio", "words.json")),
    timings: readJson<Timing[]>(dir(id, "audio", "timings.json")),
  };
}

// v4 reads a story at ~3.2 words/s; RicksClips-like pace is ~3.5.
const STORY_TEMPO = 1.1;
export const untagged = (t: string) => t.replace(/\[[^\]]*\]/g, " ");

// One ElevenLabs request per scene; each clip is placed at its scene's start time. Story Shorts (explained) are one take
// instead: 27 cold lines stitched with gaps sounded robotic, a stop every few words; scenes are cut from its word times.
export async function elevenlabs(id: string, scenes: Scenes["scenes"], layout: string, activity: (l: string) => void, signal: AbortSignal) {
  const mono = layout === "mono";
  // Explained Shorts are told as stories: a storyteller's range, between Motivation's performance and Long's steady read.
  const feel = mono ? { stability: 0.3, similarity_boost: 0.8, style: 0.7 } : isStory(layout as Layout) ? { stability: 0.35, similarity_boost: 0.75, style: 0.5 } : { stability: 0.45, similarity_boost: 0.75, style: 0.25 };
  const key = process.env.ELEVENLABS_API_KEY;
  // Story Shorts (explained) can have their own storyteller voice; built and long keep the main one.
  const voice = (mono && process.env.ELEVENLABS_VOICE_ID_MONO) || (isStory(layout as Layout) && process.env.ELEVENLABS_VOICE_ID_STORY) || process.env.ELEVENLABS_VOICE_ID;
  if (!key || !voice) throw new Error("VID_VOICE=elevenlabs needs ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in .env");
  const audio: AudioClip[] = [];
  const words: Word[] = [];
  const timings: Timing[] = [];
  const story = isStory(layout as Layout);
  const takes = story ? [scenes] : scenes.map((s) => [s]);
  let t = 0;
  let first = 0; // index of the take's first scene
  for (const [k, take] of takes.entries()) {
    activity(takes.length > 1 ? `speaking scene ${k + 1}/${takes.length}` : "speaking the story in one take");
    const speed = Math.min(1.2, take.reduce((x, s) => x + s.speed, 0) / take.length); // ElevenLabs allows 0.7–1.2
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps`, {
      method: "POST",
      signal,
      headers: { "xi-api-key": key, "content-type": "application/json" },
      // Lower stability + higher style = more acted (see `feel`); every layout stays below the 0.5 default so none drones.
      // previous_text/next_text: each scene is read as part of the script, not as a cold one-liner (not billed).
      // Story Shorts use eleven_v4, which performs the script's [excited] / [shouting] / [laughs] tags; stability 0 is the
      // most acted. v2 read the same story flat. v4 has no speed setting: the take is sped up afterwards (STORY_TEMPO).
      body: JSON.stringify(story
        ? { text: take.map((s) => s.narration).join(" "), model_id: "eleven_v4", voice_settings: { stability: 0, similarity_boost: 0.75 } }
        : { text: take.map((s) => s.narration).join(" "), previous_text: scenes[first - 1]?.narration, next_text: scenes[first + take.length]?.narration, model_id: "eleven_multilingual_v2", voice_settings: { speed, ...feel, use_speaker_boost: true } }),
    });
    if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = (await res.json()) as { audio_base64: string; alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } };
    const src = `audio/scene-${String(first).padStart(2, "0")}.mp3`;
    writeFileSync(dir(id, src), Buffer.from(j.audio_base64, "base64"));
    // Pitch-kept speed-up (atempo); every timestamp shrinks by the same factor.
    const slow = story ? 1 / STORY_TEMPO : 1;
    if (story) {
      renameSync(dir(id, src), dir(id, `${src}.raw.mp3`));
      execFileSync("npx", ["remotion", "ffmpeg", "-y", "-loglevel", "error", "-i", dir(id, `${src}.raw.mp3`), "-filter:a", `atempo=${STORY_TEMPO}`, dir(id, src)], { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] });
    }
    // The scene each spoken word belongs to: the take's words in order, counted off scene by scene.
    // [tags] are performed, not said: they're no words, so captions and scene timing skip them.
    const owner = take.flatMap((s, g) => untagged(s.narration).split(/\s+/).filter(Boolean).map(() => first + g));
    const a = j.alignment;
    const from = words.length;
    let cur: Word | null = null;
    let tag = false;
    a.characters.forEach((ch, c) => {
      if (ch === "[" || tag) return void ((tag = ch !== "]"), (cur = null));
      if (/\s/.test(ch)) return void (cur = null);
      if (!cur) words.push((cur = { word: "", start: t + a.character_start_times_seconds[c] * slow, end: 0, scene: owner[words.length - from] ?? first + take.length - 1 }));
      cur.word += ch;
      cur.end = t + a.character_end_times_seconds[c] * slow;
    });
    audio.push({ src, start: t });
    const end = t + (a.character_end_times_seconds.at(-1) ?? 0) * slow + 0.15 + take.at(-1)!.pause_after;
    // Within a take a scene runs from its first word (a breath early) to the next scene's; the take's pauses are the voice's own.
    take.forEach((_, g) => {
      const at = (i: number) => words.find((w) => w.scene === i)?.start;
      timings.push({ start: g ? Math.max(timings.at(-1)!.start, (at(first + g) ?? t) - 0.04) : t, end: g < take.length - 1 ? Math.max(t, (at(first + g + 1) ?? end) - 0.04) : end });
    });
    t = end;
    first += take.length;
  }
  writeJson(dir(id, "audio", "words.json"), words);
  return { audio, words, timings };
}

// Inworld TTS-2, paid per character. One request per scene; the raw 16-bit audio is joined into one voice.wav with each
// scene's pause and levelled like Kokoro's, so the music still sits right under it. Reasoning writes a fresh delivery
// instruction for each line from the context below and the scenes before it (context is not billed); one fixed tag on
// every line made every line sound the same.
const CONTEXT = {
  calm: "Narrator of a calm YouTube explainer about money, talking to one curious viewer like a friend: warm, low, unhurried, with real surprise at the twists and weight on the payoff lines.",
  hype: "Coach giving a motivational speech about money, discipline and hard work: intense, with conviction that builds line by line, quiet and heavy on the hard truths, loud on the commands.",
};
const PCM_RATE = 24000;
type InworldAlignment = { words: string[]; wordStartTimeSeconds: number[]; wordEndTimeSeconds: number[] };

async function inworld(id: string, scenes: Scenes["scenes"], mono: boolean, activity: (l: string) => void, signal: AbortSignal) {
  const key = process.env.INWORLD_API_KEY;
  const voiceId = (mono && process.env.INWORLD_VOICE_ID_MONO) || process.env.INWORLD_VOICE_ID || "Dennis";
  if (!key) throw new Error("VID_VOICE=inworld needs INWORLD_API_KEY in .env (the Base64 API credential from the Inworld Portal)");
  const pcm: Buffer[] = [];
  const words: Word[] = [];
  const timings: Timing[] = [];
  let t = 0;
  for (const [i, s] of scenes.entries()) {
    activity(`speaking scene ${i + 1}/${scenes.length}`);
    const res = await fetch("https://api.inworld.ai/tts/v1/voice", {
      method: "POST",
      signal,
      headers: { authorization: `Basic ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        text: s.narration,
        voiceId,
        modelId: "inworld-tts-2",
        audioConfig: { audioEncoding: "PCM", sampleRateHertz: PCM_RATE, speakingRate: s.speed },
        deliveryMode: "CREATIVE",
        synthesisContext: {
          reasoning: "REASONING_ON",
          reasoningContext: mono ? CONTEXT.hype : CONTEXT.calm,
          // the last few lines, so each scene continues the read instead of starting cold (max 5 and 2,000 chars)
          previousRequests: scenes.slice(Math.max(0, i - 5), i).map((p) => ({ text: p.narration })).filter((_, k, a) => a.slice(k).reduce((n, p) => n + p.text.length, 0) <= 2000),
        },
        applyTextNormalization: "ON",
        timestampType: "WORD",
      }),
    });
    if (!res.ok) throw new Error(`Inworld ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = (await res.json()) as { audioContent: string; timestampInfo?: { wordAlignment?: InworldAlignment } };
    const clip = Buffer.from(j.audioContent, "base64");
    const pause = Buffer.alloc(2 * Math.round(s.pause_after * PCM_RATE));
    words.push(...inworldWords(j.timestampInfo?.wordAlignment, t, i));
    pcm.push(clip.subarray(0, clip.length & ~1), pause);
    const end = t + (Math.floor(clip.length / 2) + pause.length / 2) / PCM_RATE;
    timings.push({ start: t, end });
    t = end;
  }
  writeFileSync(dir(id, "audio", "voice.wav"), wav(Buffer.concat(pcm), PCM_RATE));
  activity("levelling my voice");
  await run("uv", ["run", "--project", "voice", "python", "voice/kokoro_tts.py", "--level", dir(id, "audio", "voice.wav")], () => {}, signal);
  writeJson(dir(id, "audio", "words.json"), words);
  return { audio: [{ src: "audio/voice.wav", start: 0 }], words, timings };
}

// Inworld's word list, as captions. Its docs show it both as bare words ("Hello,") and as every token including spaces
// and punctuation, so this takes either: blanks are dropped, "$" and "(" join the next word, other punctuation the
// previous one (as in voice/kokoro_tts.py), and a steering [instruction] that shows up is never captioned.
export function inworldWords(a: InworldAlignment | undefined, offset: number, scene: number): Word[] {
  const out: Word[] = [];
  let held = "";
  let inTag = false;
  a?.words.forEach((raw, k) => {
    let w = raw;
    if (inTag) {
      if (!w.includes("]")) return;
      inTag = false;
      w = w.slice(w.indexOf("]") + 1);
    }
    w = w.replace(/\[[^\]]*\]/g, "");
    if (w.includes("[")) {
      inTag = true;
      w = w.slice(0, w.indexOf("["));
    }
    w = w.trim();
    if (!w) return;
    if (!/[A-Za-z0-9]/.test(w)) {
      if (/^[$£€¥(“‘]+$/.test(w)) held += w;
      else if (out.length) out[out.length - 1].word += w;
      return;
    }
    const at = (x: number) => Math.round((offset + x) * 1000) / 1000;
    out.push({ word: held + w, start: at(a.wordStartTimeSeconds[k]), end: at(a.wordEndTimeSeconds[k]), scene });
    held = "";
  });
  return out;
}

// A 16-bit mono WAV around raw PCM samples.
export function wav(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export const voice: Job = async ({ state, activity, signal }) => {
  const scenesPath = dir(state.id, "scenes.json");
  const data = readJson<Scenes>(scenesPath);
  mkdirSync(dir(state.id, "audio"), { recursive: true });
  // Both styles share the box-head look and its voice settings (the *_MONO keys); only motivation is fired up.
  const hype = state.layout === "mono";
  const kVoice = process.env.KOKORO_VOICE_MONO || "af_heart";
  const engine = process.env.VID_VOICE_MONO || process.env.VID_VOICE || "kokoro";
  const io = [dir(state.id, "scenes.json"), dir(state.id, "audio")];
  const extra = hype ? ["rage"] : [];
  let r;
  if (engine === "elevenlabs") r = await elevenlabs(state.id, data.scenes, state.layout, activity, signal);
  else if (engine === "inworld") r = await inworld(state.id, data.scenes, hype, activity, signal);
  else r = await local(state.id, ["run", "--project", "voice", "python", "voice/kokoro_tts.py", ...io, kVoice, ...extra], activity, signal);
  if (r.timings.length !== data.scenes.length) throw new Error("voice timings don't match the scene count");
  const voiced: VoicedScenes = {
    scenes: data.scenes.map((s, i) => ({ ...s, start: r.timings[i].start, end: r.timings[i].end })),
    audio: r.audio,
    words: r.words,
  };
  writeJson(scenesPath, voiced);
  const secs = voiced.scenes.at(-1)!.end!;
  const warn =
    state.layout === "long"
      ? secs < 480 ? " Heads up: under 8 minutes, so YouTube won't allow mid-roll ads." : ""
      : secs < 60 ? " Heads up: under 60s, too short for TikTok Creator Rewards." : secs > 125 ? " Heads up: over 2 minutes." : "";
  return `Narration recorded: ${secs.toFixed(1)}s, ${r.words.length} words timed.${warn}`;
};

export const readVoiced = (id: string) => JSON.parse(readFileSync(dir(id, "scenes.json"), "utf8")) as VoicedScenes;
