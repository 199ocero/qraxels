// A quick, rough preview of a Blender Short (40% size, 4 samples, 15 fps, still grass) with its voice-over, to judge
// the story, framing, light and sync in minutes before committing to the hours-long final render. Runs on its own
// (stop the server's render first: both would load the Mac). Writes projects/<id>/preview.mp4.
//   npm run preview -- <project id>
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, dir, load } from "../server/project.ts";
import { renderBlender } from "../server/bots/blender.ts";

if (existsSync(join(ROOT, ".env"))) process.loadEnvFile(join(ROOT, ".env"));
const id = process.argv[2];
if (!id || !existsSync(dir(id, "state.json"))) throw new Error("usage: npm run preview -- <project id>");
const state = load(id);
if (state.layout !== "blender") throw new Error(`${id} isn't a Blender Short`);
const t0 = Date.now();
let last = "";
const picture = await renderBlender(state, (l) => l !== last && console.log((last = l)), new AbortController().signal, true);
// shortcut: voice only (no music, sounds or captions); the final render's Remotion pass adds those
const voice = dir(id, "audio", "scene-00.mp3");
const out = dir(id, "preview.mp4");
execFileSync("npx", ["remotion", "ffmpeg", "-y", "-loglevel", "error", "-i", picture, ...(existsSync(voice) ? ["-i", voice, "-c:a", "aac", "-shortest"] : []), "-c:v", "copy", out], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
console.log(`preview ready in ${Math.round((Date.now() - t0) / 60000)} min: ${out}`);
