import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { Job } from "../office.ts";
import { ROOT, dir, isShort, isStory, readJson, writeJson, type Layout } from "../project.ts";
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
// B&W Shorts pack more context into ~40 s, so they're sped up more: 1.25x (user's pick, 2026-12-03,
// ~4 words/s); SHORT_TEMPO in .env overrides it (1.0–1.5, Inworld's max; the "ricks" voice: 1.5 reads ~3.2 words/s, 1.3 ~2.8, 1.15 ~2.5 — the user's pick, 2026-12-05: 1.3 sounded flat)
export const shortTempo = (v = process.env.SHORT_TEMPO) => Math.min(1.5, Math.max(1, Number(v) || 1.25));
// "How to build" Shorts are all short common words, read at ~4 words/s at SHORT_TEMPO 1.15 (170 words in 42.6 s, 2026-12-10):
// at the voice's own speed they match the other Shorts' ~3.5 and the build has time to land on its words.
const HOWTO_TEMPO = 1;
export const untagged = (t: string) => t.replace(/\[[^\]]*\]/g, " ");

// One ElevenLabs request per scene; each clip is placed at its scene's start time. Story Shorts (explained) are one take
// instead: 27 cold lines stitched with gaps sounded robotic, a stop every few words; scenes are cut from its word times.
export async function elevenlabs(id: string, scenes: Scenes["scenes"], layout: string, activity: (l: string) => void, signal: AbortSignal) {
  const mono = layout === "mono";
  // B&W Shorts (layout "short") use the Bonilla Short's male voice (ELEVENLABS_VOICE_ID_STORY) in one v4 take, sped up
  // (shortTempo). Per-scene v2 clips in the main voice were the stop-start, flat read the user rejected (2026-11-27).
  const story = isStory(layout as Layout) || isShort(layout);
  // Explained Shorts are told as stories: a storyteller's range, between Motivation's performance and Long's steady read.
  const feel = mono ? { stability: 0.3, similarity_boost: 0.8, style: 0.7 } : isStory(layout as Layout) ? { stability: 0.35, similarity_boost: 0.75, style: 0.5 } : { stability: 0.45, similarity_boost: 0.75, style: 0.25 };
  const key = process.env.ELEVENLABS_API_KEY;
  // Story Shorts (explained) can have their own storyteller voice; built and long keep the main one.
  const voice = (mono && process.env.ELEVENLABS_VOICE_ID_MONO) || (story && process.env.ELEVENLABS_VOICE_ID_STORY) || process.env.ELEVENLABS_VOICE_ID;
  if (!key || !voice) throw new Error("VID_VOICE=elevenlabs needs ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in .env");
  const audio: AudioClip[] = [];
  const words: Word[] = [];
  const timings: Timing[] = [];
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
    const tempo = isShort(layout) ? shortTempo() : STORY_TEMPO;
    const slow = story ? 1 / tempo : 1;
    if (story) {
      renameSync(dir(id, src), dir(id, `${src}.raw.mp3`));
      execFileSync("npx", ["remotion", "ffmpeg", "-y", "-loglevel", "error", "-i", dir(id, `${src}.raw.mp3`), "-filter:a", `atempo=${tempo}`, dir(id, src)], { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] });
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
  drama: "A grown Filipino man telling one friend, in simple English, the true story of someone in his family who loved him: warm, slow and close, with love in the happy moments and his voice almost breaking on the sad ones, holding back tears. Always a full, clear speaking voice, never a whisper.",
};
const PCM_RATE = 24000;
type InworldAlignment = { words: string[]; wordStartTimeSeconds: number[]; wordEndTimeSeconds: number[] };

// Inworld's sounds ([laugh], [sigh]…): one-off noises, not a delivery to carry into the next take.
const NONVERBAL = /^(laugh|chuckle|giggle|cackle|snort|scoff|breathe|sigh|gasp|pant|huff|grunt|groan|cough|yawn|clear.?throat|gulp|sniff)/i;
export const dropSounds = (t: string) => t.replace(/\s*\[([^\]]+)\]/g, (m, x) => (NONVERBAL.test(x.trim()) ? "" : m)).trim();
// The steering instruction in force at the end of a text (Inworld keeps a [tag] on until the next one).
export const lastSteer = (t: string) => [...t.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]).filter((x) => !NONVERBAL.test(x.trim())).at(-1);
// Scenes grouped into as few requests as fit Inworld's 2,000-character limit (with room for a carried tag), in order.
// Characters per Short part, tags included (~10 s spoken): Inworld's voice dulls over a longer take.
export const SHORT_PART = 450;
export function takesOf(texts: string[], max = 1800): number[][] {
  const out: number[][] = [];
  texts.forEach((x, i) => {
    const cur = out.at(-1);
    if (cur && cur.reduce((n, j) => n + texts[j].length + 1, 0) + x.length <= max) cur.push(i);
    else out.push([i]);
  });
  return out;
}

// Pauses in a Short's Inworld take are cut down to ElevenLabs' (measured on the oil Short: longest 0.36 s, Inworld's
// 0.52 s), so the pace matches. Found in the audio, not the word times (Inworld's word times run over the pauses).
// Only silence is cut: a [chuckle] or a breath keeps its gap whole. Leading and trailing silence stay.
const PAUSE_MAX = 0.35;
// A drama breathes, but the voice also stopped up to 1.7 s inside a sentence (2026-12-11); its real silences are the script's.
const DRAMA_PAUSE = 0.6;
export function tightenPauses(clip: Int16Array, words: Word[], t0: number, max = PAUSE_MAX, rate = PCM_RATE): Int16Array {
  const f = Math.max(1, Math.round(rate / 100)); // 10 ms frames
  const n = Math.floor(clip.length / f);
  const quiet = (i: number) => {
    let e = 0;
    for (let k = i * f; k < (i + 1) * f; k++) e += clip[k] * clip[k];
    return Math.sqrt(e / f) < 180; // under about -45 dBFS
  };
  const keep = Math.round(max * rate);
  const cuts: [number, number][] = [];
  for (let i = 0; i < n; ) {
    let j = i;
    while (j < n && quiet(j)) j++;
    if (j === i) i++;
    else {
      if (i > 0 && j < n && (j - i) * f > keep) cuts.push([i * f + (keep >> 1), j * f - (keep - (keep >> 1))]);
      i = j;
    }
  }
  // A time moves back by the silence cut before it (a time inside a cut lands on its start).
  const moved = (secs: number) => {
    const x = Math.round((secs - t0) * rate);
    return secs - cuts.reduce((d, [a, b]) => d + (x >= b ? b - a : x > a ? x - a : 0), 0) / rate;
  };
  words.forEach((w) => ((w.start = moved(w.start)), (w.end = moved(w.end))));
  const parts: Int16Array[] = [];
  let from = 0;
  for (const [a, b] of cuts) parts.push(clip.subarray(from, a)), (from = b);
  parts.push(clip.subarray(from));
  const out = new Int16Array(parts.reduce((m, p) => m + p.length, 0));
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0);
  return out;
}

async function inworld(id: string, scenes: Scenes["scenes"], layout: string, activity: (l: string) => void, signal: AbortSignal) {
  const mono = layout === "mono";
  // B&W Shorts are read in parts of ~10 s (SHORT_PART) with the script's own steering tags, sped up like the ElevenLabs
  // take; scene-by-scene clips sounded stop-start (2026-11-27), and one whole take went dull after the first seconds
  // (2026-12-05: the same line alone was 5 dB crisper in 2-8 kHz). Other layouts keep one request per scene.
  const short = isShort(layout);
  const key = process.env.INWORLD_API_KEY;
  const drama = layout === "drama";
  const voiceId = drama ? process.env.INWORLD_VOICE_ID_DRAMA : (mono && process.env.INWORLD_VOICE_ID_MONO) || process.env.INWORLD_VOICE_ID || "Dennis";
  if (!voiceId) throw new Error("Pinoy dramas have no voice yet: put an English Inworld voice id in INWORLD_VOICE_ID_DRAMA in .env");
  if (!key) throw new Error("VID_VOICE=inworld needs INWORLD_API_KEY in .env (the Base64 API credential from the Inworld Portal)");
  const pcm: Buffer[] = [];
  const words: Word[] = [];
  const timings: Timing[] = [];
  const sent: string[] = [];
  let t = 0;
  const takes = short ? takesOf(scenes.map((s) => s.narration), SHORT_PART) : scenes.map((_, i) => [i]);
  for (const [k, take] of takes.entries()) {
    const s = scenes[take.at(-1)!];
    activity(takes.length === 1 ? "speaking the story in one take" : `speaking ${short ? "part" : "scene"} ${k + 1}/${takes.length}`);
    // A later part starts in the delivery the last one ended in.
    const carried = short && k ? lastSteer(sent.join(" ")) : undefined;
    // Shorts drop Inworld's sound tags: [gasp], [scoff]… came out as heavy breathing (2026-12-08).
    const said = take.map((i) => scenes[i].narration).join(" ");
    const text = (carried ? `[${carried}] ` : "") + (short ? dropSounds(said) : said);
    // the last few requests, so each continues the read instead of starting cold (max 5 and 2,000 chars)
    const previousRequests = sent.slice(-5).map((p) => ({ text: p })).filter((_, n, a) => a.slice(n).reduce((m, p) => m + p.text.length, 0) <= 2000);
    const res = await fetch("https://api.inworld.ai/tts/v1/voice", {
      method: "POST",
      signal,
      headers: { authorization: `Basic ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        text,
        voiceId,
        modelId: "inworld-tts-2",
        audioConfig: { audioEncoding: "PCM", sampleRateHertz: PCM_RATE, speakingRate: layout === "howto" ? HOWTO_TEMPO : short ? shortTempo() : s.speed },
        deliveryMode: "CREATIVE",
        // Shorts carry their own steering tags, which end Reasoning anyway; the other layouts let it write the delivery.
        synthesisContext: short ? { previousRequests } : { reasoning: "REASONING_ON", reasoningContext: drama ? CONTEXT.drama : mono ? CONTEXT.hype : CONTEXT.calm, previousRequests },
        applyTextNormalization: "ON",
        timestampType: "WORD",
      }),
    });
    if (!res.ok) throw new Error(`Inworld ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = (await res.json()) as { audioContent: string; timestampInfo?: { wordAlignment?: InworldAlignment } };
    const raw = Buffer.from(j.audioContent, "base64");
    const pause = Buffer.alloc(2 * Math.round(s.pause_after * PCM_RATE));
    // Each spoken word's scene: the take's words in order, counted off scene by scene (as in the ElevenLabs take).
    const spokenWords = take.flatMap((i) => untagged(scenes[i].narration).split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).map((word) => ({ word, i })));
    const owner = spokenWords.map((w) => w.i);
    const got = joinNumbers(inworldWords(j.timestampInfo?.wordAlignment, t, take[0]), spokenWords.map((w) => w.word));
    got.forEach((w, n) => (w.scene = owner[n] ?? take.at(-1)!));
    const samples = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~1)));
    const tight = short ? tightenPauses(samples, got, t) : drama ? tightenPauses(samples, got, t, DRAMA_PAUSE) : samples;
    const clip = Buffer.from(tight.buffer, tight.byteOffset, tight.byteLength);
    words.push(...got);
    pcm.push(clip, pause);
    const end = t + (Math.floor(clip.length / 2) + pause.length / 2) / PCM_RATE;
    // Within a take a scene runs from its first word (a breath early) to the next scene's.
    const at = (i: number) => got.find((w) => w.scene === i)?.start;
    take.forEach((i, g) => timings.push({ start: g ? Math.max(timings.at(-1)!.start, (at(i) ?? t) - 0.04) : t, end: g < take.length - 1 ? Math.max(t, (at(take[g + 1]) ?? end) - 0.04) : end }));
    sent.push(text);
    t = end;
  }
  writeFileSync(dir(id, "audio", "voice.wav"), wav(Buffer.concat(pcm), PCM_RATE));
  // INWORLD_PITCH semitones up or down (0 for "ricks", 2026-12-04). Length and word times stay put.
  const r = 2 ** ((Number(process.env.INWORLD_PITCH) || 0) / 12);
  if (r !== 1) {
    const f = dir(id, "audio", "voice.wav");
    execFileSync("npx", ["remotion", "ffmpeg", "-y", "-loglevel", "error", "-i", f, "-filter:a", `asetrate=${PCM_RATE * r},aresample=${PCM_RATE},atempo=${1 / r}`, `${f}.pitch.wav`], { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] });
    renameSync(`${f}.pitch.wav`, f);
  }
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
  let after = true; // the last token ended in a space, so a straight quote here opens the next word
  a?.words.forEach((raw, k) => {
    const opens = after || /^\s/.test(raw); // Inworld sends an opening quote as ' "'
    after = /\s$/.test(raw) || !raw.trim();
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
      const q = raw.match(/^(\S*)\s+("+)\s*$/); // ', "': the comma closes the last word, the quote opens the next
      if (q && !inTag) {
        if (out.length) out[out.length - 1].word += q[1];
        held += q[2];
      } else if (/^[$£€¥(“‘]+$/.test(w) || (opens && /^["'’]+$/.test(w))) held += w;
      else if (out.length) out[out.length - 1].word += w;
      return;
    }
    const at = (x: number) => Math.round((offset + x) * 1000) / 1000;
    out.push({ word: held + w, start: at(a.wordStartTimeSeconds[k]), end: at(a.wordEndTimeSeconds[k]), scene });
    held = "";
  });
  return out;
}

// Inworld times a number in pieces ("500" came back as "5", "00", 2026-12-10): pieces that spell the script's number at
// that place are one word again, so the caption reads right and the words after it keep their scene.
export function joinNumbers(words: Word[], script: string[]): Word[] {
  const digits = (x?: string) => x?.replace(/\D/g, "") ?? "";
  const out: Word[] = [];
  for (let k = 0; k < words.length; k++) {
    const w = { ...words[k] };
    const whole = digits(script[out.length]);
    while (digits(w.word) && digits(words[k + 1]?.word) && whole.startsWith(digits(w.word) + digits(words[k + 1].word))) {
      const next = words[++k];
      w.word += next.word;
      w.end = next.end;
    }
    out.push(w);
  }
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
  // VID_VOICE_SHORT: every Short's engine (Inworld since 2026-12-03, ~3x cheaper than ElevenLabs); long videos as before.
  const engine = (state.layout === "drama" && "inworld") || (state.layout !== "long" && process.env.VID_VOICE_SHORT) || process.env.VID_VOICE_MONO || process.env.VID_VOICE || "kokoro";
  const io = [dir(state.id, "scenes.json"), dir(state.id, "audio")];
  const extra = hype ? ["rage"] : [];
  let r;
  if (engine === "elevenlabs") r = await elevenlabs(state.id, data.scenes, state.layout, activity, signal);
  else if (engine === "inworld") r = await inworld(state.id, data.scenes, state.layout, activity, signal);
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
      : isShort(state.layout) ? (secs > 59 ? " Heads up: over 60s; cut a few words from the script." : "")
      : secs < 60 ? " Heads up: under 60s, too short for TikTok Creator Rewards." : secs > 125 ? " Heads up: over 2 minutes." : "";
  return `Narration recorded: ${secs.toFixed(1)}s, ${r.words.length} words timed.${warn}`;
};

export const readVoiced = (id: string) => JSON.parse(readFileSync(dir(id, "scenes.json"), "utf8")) as VoicedScenes;
