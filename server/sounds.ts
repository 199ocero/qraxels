// The sound library of the 3D worlds: ambience beds (a street, a store, inside a car) and foley (footsteps, a till, a vault
// door). The base library (remotion/sounds.json, real recordings) is downloaded by `npm run setup`; sounds a drawing needs
// that the library lacks are generated with ElevenLabs during the build and kept in public/sound/lib/extra.json, so the
// library grows with every video. Files are never committed (Mixkit: don't redistribute the raw files).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "./project.ts";
import { run } from "./bots/voice.ts";

export type LibSound = {
  kind: "bed" | "spot";
  desc: string;
  src: string; // "mixkit:2930", "freesound:495795"
  url: string;
  page: string;
  licence: string;
  start: number; // trim in the source file, seconds
  end: number;
  peak: number; // seconds from the trim's start to its loudest moment (spots land their peak on the cue frame)
  lufs: number; // the trim's loudness as found (RMS dBFS for sounds under 0.4 s)
  tp?: number; // the trim's true peak, dBTP: the gain never lifts it past -1 dBTP
  p_real?: number;
  z?: number;
  note?: string; // why a sound earshot was unsure of was kept anyway
};
export type Need = { id: string; kind: "bed" | "spot"; desc: string; search: string };

export const LIB_DIR = join(ROOT, "public", "sound", "lib");
const BASE = join(ROOT, "remotion", "sounds.json");
const EXTRA = join(LIB_DIR, "extra.json");
// The level each file is written at; the mixer's volumes are relative to these (remotion/mono.ts drawnCues).
const TARGET = { bed: -30, spot: -20 };
const PY = process.env.EARSHOT_PYTHON || join(homedir(), "tools", "earshot", ".venv", "bin", "python");
process.env.EARSHOT_THREADS ??= "3"; // leaves the machine usable while earshot listens

const read = (f: string): Record<string, LibSound> => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {});
export const library = (): Record<string, LibSound> => ({ ...read(BASE), ...read(EXTRA) });
export const fileOf = (id: string) => join(LIB_DIR, `${id}.m4a`);
// What the composition needs per sound, for the ones on disk: staticFile path, bed or spot, peak offset.
export const playable = () =>
  Object.fromEntries(Object.entries(library()).flatMap(([id, s]) => (existsSync(fileOf(id)) ? [[id, { src: `sound/lib/${id}.m4a`, kind: s.kind, peak: s.peak }]] : [])));

// Remotion's own ffmpeg, so there's nothing more to install.
const ffmpeg = (args: string[]) => execFileSync("npx", ["remotion", "ffmpeg", "-y", "-loglevel", "error", ...args], { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"] });

// The trim, levelled to its kind's target, as AAC (beds are ~1.4 MB a minute). Beds fade in and out over 0.4 s (Remotion's
// ffmpeg has no afade: a volume expression per audio frame does it). Spots need none: earshot's trims start 5 ms before the
// attack and end after the decay, both clean.
function prep(id: string, s: LibSound, from: string) {
  mkdirSync(LIB_DIR, { recursive: true });
  // To the loudness target, unless that would push the peak past -1 dBTP (a sharp hit then sits a little under it).
  const gain = Math.min(30, TARGET[s.kind] - s.lufs, -1 - (s.tp ?? 0));
  const len = s.end - s.start;
  const fade = s.kind === "bed" ? `,volume='min(1,t/0.4)*min(1,(${len.toFixed(3)}-t)/0.4)':eval=frame` : "";
  // atrim decodes from the top and cuts exactly; a fast -ss seek lands off the mark in a long VBR mp3.
  ffmpeg(["-i", from, "-af", `atrim=start=${s.start}:end=${s.end},asetpts=PTS-STARTPTS,volume=${gain.toFixed(2)}dB${fade}`, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-f", "mp4", fileOf(id)]);
}

// Saves `url` as the WAV `to`. An mp3 is decoded by Remotion's ffmpeg first: earshot's own mp3 decoder reads some files
// 3 dB quieter, so levels measured on the mp3 would be off; earshot and prep() now see the same samples.
// `maxSec`: keep only the start of a long recording (a candidate: listening time grows with length).
async function download(url: string, to: string, maxSec?: number) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`download failed (${res.status}): ${url}`);
  const raw = url.endsWith(".mp3") || maxSec ? `${to}.src` : to;
  writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  if (raw !== to) {
    ffmpeg(["-i", raw, ...(maxSec ? ["-t", String(maxSec)] : []), "-c:a", "pcm_s16le", "-f", "wav", to]);
    rmSync(raw);
  }
}

// Downloads and prepares every base sound that isn't on disk yet (npm run setup).
export async function ensureLibrary(log: (l: string) => void = () => {}) {
  const tmp = mkdtempSync(join(tmpdir(), "qraxels-sound-"));
  try {
    for (const [id, s] of Object.entries(read(BASE))) {
      if (existsSync(fileOf(id))) continue;
      const raw = join(tmp, `${id}.wav`);
      await download(s.url, raw);
      prep(id, s, raw);
      log(id);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// Trim, peak and level of a sound decoded to 16-bit mono PCM: what earshot used to measure on found recordings. The trim
// starts 5 ms before the first sample over -50 dBFS and ends 50 ms after the last; level is RMS dBFS over the trim.
export function measure(pcm: Int16Array, rate: number) {
  const thr = 32768 * 10 ** (-50 / 20);
  let first = -1, last = -1, top = 0, at = 0;
  pcm.forEach((v, i) => {
    const a = Math.abs(v);
    if (a > thr) (first < 0 && (first = i), (last = i));
    if (a > top) ((top = a), (at = i));
  });
  if (first < 0) throw new Error("the generated sound is silent");
  let sum = 0;
  for (let i = first; i <= last; i++) sum += (pcm[i] / 32768) ** 2;
  const start = Math.max(0, first / rate - 0.005);
  return { start, end: Math.min(pcm.length / rate, last / rate + 0.05), peak: at / rate - start, lufs: 10 * Math.log10(sum / (last - first + 1)), tp: 20 * Math.log10(top / 32768) };
}

// Makes each sound the drawings asked for that the library lacks with ElevenLabs sound effects (a few seconds each,
// ~$0.002 per second); returns what it couldn't make. Beds are 20 s loops, spots 2 s. Kept in the library, so later videos reuse them.
export async function sourceSounds(needs: Need[], activity: (l: string) => void, signal?: AbortSignal): Promise<string[]> {
  const have = library();
  const todo = [...new Map(needs.filter((n) => !have[n.id]).map((n) => [n.id, n])).values()];
  const key = process.env.ELEVENLABS_API_KEY;
  if (!todo.length) return [];
  if (!key) return todo.map((n) => `${n.id}: no ELEVENLABS_API_KEY in .env`);
  const failed: string[] = [];
  for (const [k, n] of todo.entries()) {
    activity(`making sound ${k + 1}/${todo.length}: ${n.desc.slice(0, 60)}`);
    const tmp = mkdtempSync(join(tmpdir(), "qraxels-sound-"));
    try {
      const res = await fetch("https://api.elevenlabs.io/v1/sound-generation", {
        method: "POST",
        signal,
        headers: { "xi-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ text: n.desc, prompt_influence: 0.5, ...(n.kind === "bed" ? { loop: true, duration_seconds: 20 } : { duration_seconds: 2 }) }),
      });
      if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const mp3 = join(tmp, "sfx.mp3");
      writeFileSync(mp3, Buffer.from(await res.arrayBuffer()));
      // Remotion's ffmpeg has no raw s16le muxer: write a WAV and read the samples after its "data" chunk header.
      ffmpeg(["-i", mp3, "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", "-f", "wav", join(tmp, "sfx.wav")]);
      const wav = readFileSync(join(tmp, "sfx.wav"));
      const at = wav.indexOf("data") + 8;
      const pcm = new Int16Array(wav.buffer.slice(wav.byteOffset + at, wav.byteOffset + at + ((wav.byteLength - at) & ~1)));
      const m = measure(pcm, 48000);
      const s: LibSound = { kind: n.kind, desc: n.desc, src: "elevenlabs:sfx", url: "", page: "https://elevenlabs.io/terms-of-use", licence: "ElevenLabs sound effects (paid plan, commercial use)", ...m };
      prep(n.id, s, mp3);
      writeFileSync(EXTRA, JSON.stringify({ ...read(EXTRA), [n.id]: s }, null, 1) + "\n");
      activity(`added ${n.id}`);
    } catch (e) {
      if (signal?.aborted) throw e;
      failed.push(`${n.id}: ${(e as Error).message.slice(0, 160)}`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  return failed;
}

// The library for the drawing prompt: one line per sound.
export const soundList = () => {
  const lib = library();
  const line = (k: "bed" | "spot") => Object.entries(lib).filter(([, s]) => s.kind === k).map(([id, s]) => `  - \`${id}\`: ${s.desc}`).join("\n");
  return `Ambience beds (one per scene, the place's background):\n${line("bed")}\nSpot sounds (on a frame):\n${line("spot")}`;
};

// earshot listens to the finished video: whether each drawing's sound (`marks`, seconds) has an onset on its moment, and
// the levels. Writes sound-cues.json and sound-check.json into `outDir`; returns earshot's summary ("" without earshot).
export async function earshotCheck(video: string, marks: number[], outDir: string, signal?: AbortSignal): Promise<string> {
  if (!existsSync(PY)) return "";
  const cues = join(outDir, "sound-cues.json");
  writeFileSync(cues, JSON.stringify({ fps: 30, events: marks.map((t, k) => ({ f: Math.round(t * 3000) / 100, kind: "hit", id: `drawn:sound:${k}` })) }, null, 1));
  const out = join(outDir, "sound-check.json");
  await run(PY, ["-m", "earshot", "timeline", video, ...(marks.length ? ["--cues", cues] : []), "--detail", "low", "--out", out], () => {}, signal);
  return String(JSON.parse(readFileSync(out, "utf8")).summary ?? "").replace(/\s+/g, " ").trim();
}
