import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";

process.env.VID_PROJECTS_DIR = mkdtempSync(join(tmpdir(), "qraxels-test-"));
const P = await import("./project.ts");
const { runClaude, claudeEnv, activityOf } = await import("./claude.ts");
const { Office } = await import("./office.ts");
const { Script, Scenes, LABELED, ShortScript } = await import("./schemas.ts");
const { z } = await import("zod");

test("project create/save roundtrip, unique ids, always mono, atomic write", () => {
  const a = P.create("What happens when you type a URL?");
  const b = P.create("What happens when you type a URL?");
  assert.match(a.id, /^\d{8}-what-happens-when-you-type-a-url$/);
  assert.equal(b.id, `${a.id}-2`);
  assert.equal(a.layout, "mono");
  a.steps.script = "done";
  P.save(a);
  assert.equal(P.load(a.id).steps.script, "done");
  assert.deepEqual(readdirSync(P.dir(a.id)).filter((f) => f.endsWith(".tmp")), []);
});

test("schemas accept valid output and reject bad output", () => {
  const script = {
    title: "What happens when you type a URL",
    hook: "You press enter. 100 milliseconds later, a page appears.",
    analogy: "A letter travelling through a city",
    analogy_breaks_down: "Real packets take many routes at once.",
    beats: Array(11).fill({ narration: Array(25).fill("word").join(" "), visual_idea: "y" }),
    flagged_claims: [],
    estimated_seconds: 75,
  };
  assert.ok(Script.safeParse(script).success);
  assert.ok(!Script.safeParse({ ...script, estimated_seconds: 5 }).success);
  // Shorts: 155–180 words (~49–57 s at ~3.15 words/s); longer or shorter is refused.
  const short = { ...script, estimated_seconds: 50, beats: Array(7).fill({ narration: Array(24).fill("word").join(" "), visual_idea: "y" }) };
  assert.ok(ShortScript.safeParse(short).success); // 168 words
  assert.ok(!ShortScript.safeParse({ ...short, beats: Array(8).fill(short.beats[0]) }).success); // 192 words, over 60 s
  assert.ok(!ShortScript.safeParse({ ...short, beats: Array(6).fill(short.beats[0]) }).success); // 144 words, under 45 s
  assert.match(JSON.stringify(ShortScript.safeParse(script).error?.issues), /275 words/);
  const long = { ...script, beats: Array(14).fill(script.beats[0]) }; // 350 words, over 2 min
  assert.match(JSON.stringify(Script.safeParse(long).error?.issues), /350 words/);
  const scene = { purpose: "hook", narration: "Hi", component: "HookCard", props: { title: "Hi" } };
  const parsed = Scenes.parse({ scenes: Array(5).fill(scene) });
  assert.equal(parsed.scenes[0].speed, 1);
  assert.ok(!Scenes.safeParse({ scenes: Array(5).fill({ ...scene, component: "Teleporter" }) }).success);
  assert.ok(!Scenes.safeParse({ scenes: Array(5).fill({ ...scene, props: { lines: ["a"] } }) }).success);
});

test("every label-only picture is described to the director and parses with or without a label", async () => {
  const { readFileSync } = await import("node:fs");
  const md = readFileSync(join(P.ROOT, "prompts", "components.md"), "utf8");
  assert.equal(new Set(LABELED).size, LABELED.length);
  for (const c of LABELED) {
    assert.match(md, new RegExp(`^- ${c}:`, "m"), `${c} missing from prompts/components.md`);
    const scene = { purpose: "explain", narration: "Hi", component: c };
    assert.ok(Scenes.safeParse({ scenes: Array(5).fill({ ...scene, props: {} }) }).success, c);
    assert.ok(Scenes.safeParse({ scenes: Array(5).fill({ ...scene, props: { label: "DAY 1" } }) }).success, c);
  }
  assert.ok(!Scenes.safeParse({ scenes: Array(5).fill({ purpose: "explain", narration: "Hi", component: "Piggy", props: { label: "X".repeat(17) } }) }).success);
});

test("every label-only picture has its sounds, and every sound file exists", async () => {
  const { existsSync } = await import("node:fs");
  const { BEATS, SFX, sfxCues } = await import("../remotion/mono.ts");
  for (const c of LABELED) assert.ok(BEATS[c]?.length, `${c} has no BEATS`);
  for (const src of Object.values(SFX).filter((x) => x.startsWith("sfx/"))) assert.ok(existsSync(join(P.ROOT, "public", src)), src);
  // A boom lands on the hit word; quiet contact sounds stay inside the scene.
  const scenes = [{ purpose: "hook", component: "Crowd", start: 0, end: 3 }, { purpose: "payoff", component: "Door", start: 3, end: 6 }, { purpose: "explain", component: "Breakthrough", start: 6, end: 10, hit: "wall" }, { purpose: "outro", component: "Summit", start: 10, end: 13 }];
  const words = [{ word: "through", start: 8, end: 8.3, scene: 2 }, { word: "wall.", start: 8.6, end: 9, scene: 2 }];
  const cues = sfxCues(scenes as never, words);
  assert.ok(cues.some((c) => c.src === SFX.impact && Math.abs(c.at + 0.213 - 8.6) < 1e-6), "impact peaks on the hit word");
  assert.ok(cues.filter((c) => c.src === SFX.knock).every((c) => c.at >= 6 && c.at < 10), "footsteps stay in the scene");
});

test("built style: its own script prompt with a rotating structure, its own calm scenes prompt (explained ones are stories), a calm render", async () => {
  const { readFileSync } = await import("node:fs");
  const { fill, BUILT_ANGLES } = await import("./bots/claude-bots.ts");
  const { propsOf } = await import("./bots/remotion.ts");
  const b = P.create("How were the pyramids built?", new Date(), "built");
  assert.equal(b.layout, "built");
  const script = fill("script", { angle: BUILT_ANGLES[0] }, undefined, "built", "explained");
  assert.match(script, /How was it built/);
  assert.ok(script.includes(BUILT_ANGLES[0]));
  assert.match(fill("scenes", {}, undefined, "built", "explained"), /director of a calm explainer/);
  assert.equal(propsOf({ scenes: [], words: [], audio: [] }, b.id, [], "built").calm, true);
  const tl = { purpose: "explain", narration: "Hi", component: "Timeline", props: { events: [{ year: "2560 BC", label: "GREAT PYRAMID" }, { year: "AD 1311", label: "OVERTAKEN" }] } };
  assert.ok(Scenes.safeParse({ scenes: Array(5).fill(tl) }).success);
  assert.ok(!Scenes.safeParse({ scenes: Array(5).fill({ ...tl, props: { events: [tl.props.events[0]] } }) }).success, "a timeline needs 2+ dates");
  assert.match(readFileSync(join(P.ROOT, "prompts", "components.md"), "utf8"), /^- Timeline \{/m);
  const { componentsFor } = await import("./bots/claude-bots.ts");
  const md = readFileSync(join(P.ROOT, "prompts", "components.md"), "utf8");
  const [forBuilt, forMono] = [componentsFor(md, "built"), componentsFor(md, "mono")];
  const check = (text: string, has: string[], lacks: string[]) => {
    for (const h of has) assert.ok(text.includes(h), `has ${h}`);
    for (const l of lacks) assert.ok(!text.includes(l), `lacks ${l}`);
  };
  check(forBuilt, ["- Giza:", "- Timeline {", "- Sunrise:", "- Chart {", "- BigWord {"], ["- Piggy:", "- Brain:", "- Sword:"]);
  check(forMono, ["- Piggy:", "- Sword:", "- Sunrise:", "- BigWord {"], ["- Giza:", "- Timeline {", "- Lidar:"]);
  assert.ok(forBuilt.length < md.length * 0.8 && forMono.length < md.length * 0.8, "each style's list is well under the full one");
  const ht = { purpose: "explain", narration: "Hi", component: "Heights", props: { items: [{ name: "PYRAMID", meters: 146 }, { name: "LIBERTY", meters: 93 }] } };
  assert.ok(Scenes.safeParse({ scenes: Array(5).fill(ht) }).success);
  assert.ok(!Scenes.safeParse({ scenes: Array(5).fill({ ...ht, props: { items: [{ name: "X", meters: -1 }, { name: "Y", meters: 2 }] } }) }).success, "heights are positive");
});

test("claude env strips API credentials", () => {
  const env = claudeEnv({ ANTHROPIC_API_KEY: "sk", ANTHROPIC_AUTH_TOKEN: "t", PATH: "/bin" });
  assert.deepEqual(env, { PATH: "/bin" });
  assert.equal(claudeEnv({ ANTHROPIC_API_KEY: "sk", CLAUDE_BILLING: "api" }).ANTHROPIC_API_KEY, "sk", "api billing keeps the key");
});

test("activity lines come from tool use", () => {
  const ev = { type: "assistant", message: { content: [{ type: "tool_use", name: "WebSearch", input: { query: "TLS handshake" } }] } };
  assert.equal(activityOf(ev), "searching: TLS handshake");
});

const STALL = Symbol("stall");
function fakeSpawn(outputs: unknown[]) {
  const calls: { args: string[]; env: NodeJS.ProcessEnv; stdin: string }[] = [];
  const fn = ((_: string, args: string[], opts: any) => {
    const child: any = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    const call = { args, env: opts.env, stdin: "" };
    calls.push(call);
    child.stdin.on("data", (d: Buffer) => (call.stdin += d));
    const out = outputs[calls.length - 1];
    child.kill = () => child.emit("close", null);
    if (out === STALL) return child;
    setImmediate(() => {
      child.stdout.end(JSON.stringify({ type: "result", is_error: false, structured_output: out }) + "\n");
      child.stdout.on("close", () => child.emit("close", 0));
    });
    return child;
  }) as any;
  return { fn, calls };
}

const Name = z.object({ name: z.string() });

test("runClaude retries once with the validation error, then succeeds", async () => {
  process.env.ANTHROPIC_API_KEY = "sk-should-not-leak";
  const { fn, calls } = fakeSpawn([{ nope: 1 }, { name: "bot" }]);
  const out = await runClaude({ prompt: "give name", schema: Name, spawn: fn });
  assert.deepEqual(out, { name: "bot" });
  assert.equal(calls.length, 2);
  assert.match(calls[1].stdin, /previous answer was invalid/i);
  assert.equal(calls[0].env.ANTHROPIC_API_KEY, undefined);
  const schemaArg = calls[0].args[calls[0].args.indexOf("--json-schema") + 1];
  assert.equal(JSON.parse(schemaArg).$schema, undefined, "claude's validator rejects the 2020-12 $schema URI");
  delete process.env.ANTHROPIC_API_KEY;
});

test("runClaude retries a stalled claude once, then gives up", async () => {
  const ok = fakeSpawn([STALL, { name: "bot" }]);
  assert.deepEqual(await runClaude({ prompt: "x", schema: Name, spawn: ok.fn, timeoutMs: 20 }), { name: "bot" });
  const dead = fakeSpawn([STALL, STALL]);
  await assert.rejects(runClaude({ prompt: "x", schema: Name, spawn: dead.fn, timeoutMs: 20 }), /timed out/);
  assert.equal(dead.calls.length, 2);
});

test("runClaude fails after the second invalid answer", async () => {
  const { fn, calls } = fakeSpawn([{ nope: 1 }, { nope: 2 }]);
  await assert.rejects(runClaude({ prompt: "x", schema: Name, spawn: fn }), /validation twice/);
  assert.equal(calls.length, 2);
});

test("office hands work along the pipeline and stops at both gates", async () => {
  const order: string[] = [];
  const job = (step: string) => async ({ state }: any) => (order.push(`${step}:${state.id}`), `${step} done.`);
  const office = new Office(Object.fromEntries(P.STEPS.map((s) => [s, job(s)])) as any, 0);
  const waitGate = (g: string) =>
    new Promise<void>((r) => office.on("event", (e: any) => e.type === "project" && e.state.gate === g && r()));

  const s = office.newTopic("How a QR code works");
  await waitGate("script");
  assert.deepEqual(order, [`script:${s.id}`]);

  office.reject(s.id, "shorter hook");
  assert.equal(P.load(s.id).notes.script, "shorter hook");
  await waitGate("script");
  assert.equal(order.at(-1), `script:${s.id}`);

  office.approve(s.id);
  await waitGate("video");
  assert.deepEqual(order.slice(2).map((o) => o.split(":")[0]), ["scenes", "voice", "build", "render"]);

  office.approve(s.id);
  const done = P.load(s.id);
  assert.equal(done.approved, true);
  assert.ok(Object.values(done.steps).every((v) => v === "done"));
  assert.ok(P.chatHistory().some((m) => m.text.includes("out.mp4")));
});

test("thumbnails and Shorts killed by a restart run again on resume, then the flag clears", async () => {
  const jobs = Object.fromEntries(P.STEPS.map((s) => [s, async () => "ok."])) as any;
  const s = P.save({ ...P.create("Restart mid-Shorts"), gate: "video", steps: Object.fromEntries(P.STEPS.map((st) => [st, "done"])) as any });
  new Office(jobs, 0, () => new Promise(() => {})).approve(s.id); // the server dies before it finishes
  assert.equal(P.load(s.id).afterPending, true);
  let ran = 0;
  const office = new Office(jobs, 0, async () => (ran++, "Shorts done."));
  const said = new Promise<void>((r) => office.on("event", (e: any) => e.type === "chat" && e.msg.text === "Shorts done." && r()));
  office.resume();
  await said;
  assert.equal(ran, 1);
  assert.equal(P.load(s.id).afterPending, undefined);
});

test("a failed job marks the step failed and retry re-runs it", async () => {
  let fail = true;
  const jobs = Object.fromEntries(P.STEPS.map((s) => [s, async () => "ok."])) as any;
  jobs.script = async () => {
    if (fail) throw new Error("boom");
    return "ok.";
  };
  const office = new Office(jobs, 0);
  const failed = new Promise<void>((r) => office.on("event", (e: any) => e.type === "bot" && e.status === "failed" && r()));
  const s = office.newTopic("Cache");
  await failed;
  assert.equal(P.load(s.id).steps.script, "failed");
  fail = false;
  const gated = new Promise<void>((r) => office.on("event", (e: any) => e.type === "project" && e.state.gate === "script" && r()));
  office.retry(s.id);
  await gated;
});

test("redo from any step, keeps the old video, refuses while busy; archive moves the folder", async () => {
  const { existsSync, writeFileSync, readdirSync } = await import("node:fs");
  const order: string[] = [];
  let release: () => void = () => {};
  const jobs = Object.fromEntries(P.STEPS.map((s) => [s, async () => (order.push(s), "ok.")])) as any;
  const office = new Office(jobs, 0);
  const gate = (g: string) => new Promise<void>((r) => office.on("event", (e: any) => e.type === "project" && e.state.gate === g && r()));

  const s = office.newTopic("Race condition");
  await gate("script");
  office.approve(s.id);
  await gate("video");
  office.approve(s.id);
  writeFileSync(P.dir(s.id, "out.mp4"), "v1");

  // Redo an approved video from the Narrator: earlier steps stay, old video is kept.
  order.length = 0;
  office.redo(s.id, "voice", "slower please");
  assert.equal(P.load(s.id).notes.voice, "slower please");
  await gate("video");
  assert.deepEqual(order, ["voice", "build", "render"]);
  assert.ok(readdirSync(P.dir(s.id)).some((f) => /^out-.*\.mp4$/.test(f)));

  // Change music: only the render step runs again, with the pick saved on the project; unknown files are refused.
  order.length = 0;
  assert.throws(() => office.music(s.id, "../../etc/passwd"), /no \.\.\/\.\.\/etc\/passwd in the music folder/);
  office.music(s.id, "off");
  assert.equal(P.load(s.id).music, "off");
  await gate("video");
  assert.deepEqual(order, ["render"]);
  office.music(s.id);
  assert.equal(P.load(s.id).music, undefined);
  await gate("video");

  // Can't redo from a step whose inputs aren't done.
  const t = office.newTopic("Queue");
  await gate("script");
  assert.throws(() => office.redo(t.id, "scenes"), /approve the script first/);
  assert.throws(() => office.redo(t.id, "voice"), /approve the script first/);

  // Refuses while a bot is mid-job on that project.
  jobs.script = () => new Promise<string>((r) => (release = () => r("ok.")));
  const u = office.newTopic("Mutex");
  await new Promise((r) => setTimeout(r, 10));
  assert.throws(() => office.redo(u.id, "script"), /working on it/);
  assert.throws(() => office.archive(u.id), /working on it/);
  release();
  await gate("script");

  office.archive(u.id);
  assert.ok(!existsSync(P.dir(u.id)));
  assert.ok(existsSync(join(P.PROJECTS, "_archive", u.id, "state.json")));
  assert.ok(!P.list().some((p) => p.id === u.id));
  assert.ok(P.listArchived().some((p) => p.id === u.id));

  // Restore brings it back with its chat history and it's still waiting at the script gate.
  const restored = new Promise<any>((r) => office.on("event", (e: any) => e.type === "restored" && r(e)));
  office.restore(u.id);
  const ev = await restored;
  assert.equal(ev.state.gate, "script");
  assert.ok(ev.chat.some((m: any) => m.text.includes("Brought this back")));
  assert.ok(P.list().some((p) => p.id === u.id));
  assert.ok(!P.listArchived().some((p) => p.id === u.id));
  assert.throws(() => office.restore(u.id), /no such archived project/);
  assert.throws(() => office.restore("../etc"), /no such archived project/);
});

test("a stale handoff can't run a step twice after a redo", async () => {
  const order: string[] = [];
  const jobs = Object.fromEntries(P.STEPS.map((s) => [s, async () => (order.push(s), "ok.")])) as any;
  const office = new Office(jobs, 30); // the script→scenes handoff timer is still pending when we redo
  const s = office.newTopic("Cache stampede");
  await new Promise<void>((r) => office.on("event", (e: any) => e.type === "project" && e.state.gate === "script" && r()));
  office.approve(s.id);
  office.redo(s.id, "script");
  await new Promise<void>((r) => office.on("event", (e: any) => e.type === "project" && e.state.gate === "script" && r()));
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(order, ["script", "script"]);
});

test("hand-edited scripts are only accepted at the script gate", async () => {
  const office = new Office(Object.fromEntries(P.STEPS.map((s) => [s, async () => "ok."])) as any, 0);
  const s = office.newTopic("DNS");
  await new Promise<void>((r) => office.on("event", (e: any) => e.type === "project" && e.state.gate === "script" && r()));
  let wrote = false;
  office.saveScript(s.id, () => (wrote = true));
  assert.ok(wrote);
  office.approve(s.id);
  assert.throws(() => office.saveScript(s.id, () => {}), /on your desk/);
});

test("motivation style: mono projects, sound cues on earshot peaks, drop-aligned music, beat pulses, music library, schemas", async () => {
  const { sfxCues, censor, musicFor, musicPieces, dropAt, pulseAt, hitTimes, cameraFor, SFX } = await import("../remotion/mono.ts");
  type Track = import("../remotion/mono.ts").Track;
  const { musicLibrary } = await import("./music.ts");
  const m = P.create("Nobody is coming to save you");
  assert.equal(m.layout, "mono");
  const { fill } = await import("./bots/claude-bots.ts");
  assert.match(fill("script", {}, undefined, m.layout), /motivational channel/);

  const scenes = [
    { purpose: "hook", component: "Crowd", start: 0, end: 3 },
    { purpose: "explain", component: "Grind", start: 3, end: 8, props: { stat: { label: "NET WORTH", to: 5 } }, hit: "work" },
    { purpose: "payoff", component: "BigWord", start: 8, end: 11 },
    { purpose: "explain", component: "Boxing", start: 11, end: 12.5, sfx: "crowd" },
  ];
  const words = [
    { word: "Do", start: 3.2, end: 3.4, scene: 1 },
    { word: "the", start: 3.4, end: 3.5, scene: 1 },
    { word: "work.", start: 3.6, end: 3.9, scene: 1 },
  ];
  assert.equal(dropAt(scenes), 8);
  const cues = sfxCues(scenes, words);
  // Each take is placed so its measured peak lands on the moment: cue.at + peak = moment.
  const at = (src: string) => cues.filter((c) => c.src === src).map((c) => +c.at.toFixed(3));
  assert.deepEqual(at(SFX.riser), [+(8 - 1.202).toFixed(3)]); // peaks on the drop
  assert.ok(at(SFX.sub).includes(+(8 - 0.274).toFixed(3))); // the drop's sub, stacked with the riser (same moment)
  assert.deepEqual(at(SFX.punch), [11.142, 11.742, 12.342]); // Boxing's synced punches; the hit word itself stays silent
  assert.deepEqual(at(SFX.typing), [3]); // Grind's ambience
  assert.equal(cues.find((c) => c.src === SFX.crowd)?.dur, 1.5);
  // Accents keep the reference edits' restraint: different moments at least 2.5 s apart.
  const accentSrcs = [SFX.pop, SFX.ding, SFX.sub, SFX.riser, SFX.whoosh, SFX.coins];
  const peaks = cues.filter((c) => accentSrcs.includes(c.src)).map((c) => c.at + ({ [SFX.sub]: 0.274, [SFX.riser]: 1.202, [SFX.whoosh]: 0.116 }[c.src] ?? 0.004));
  const moments = [...new Set(peaks.map((p) => p.toFixed(2)))].map(Number).sort((a, b) => a - b);
  moments.forEach((t, i) => i && assert.ok(t - moments[i - 1] >= 2.5 - 1e-9, `accents at ${moments[i - 1]} and ${t}`));
  // The counter's start pop (3.15) loses to nothing near it; its landing ding (3 + 5*0.8 = 7) is within 1.2 s of the drop and loses.
  assert.ok(peaks.some((p) => Math.abs(p - 3.15) < 0.01) && !peaks.some((p) => Math.abs(p - 7) < 0.01));
  // Bass-heavy music sits 3 dB under the voice while it speaks, more for a track busy in the voice's range.
  const { musicGains, VOICE_LEVEL, SHORT_BED_DB } = await import("../remotion/mono.ts");
  const t0 = { src: "", drop: null, bpm: 90, downbeat: 0, pulseEvery: 1, duration: 60, level: -14 };
  assert.ok(Math.abs(20 * Math.log10(musicGains(t0).under / musicGains(t0, SHORT_BED_DB).under) - SHORT_BED_DB) < 0.01);
  const under = (t: Partial<Track>) => 20 * Math.log10(musicGains({ src: "", drop: null, bpm: 90, downbeat: 0, pulseEvery: 1, duration: 60, ...t }).under) + (t.level ?? -14);
  assert.ok(Math.abs(under({ level: -10, mid: -7.5 }) - (VOICE_LEVEL - 3)) < 1e-9);
  assert.ok(under({ level: -10, mid: -4.5 }) < VOICE_LEVEL - 6.5);
  assert.deepEqual(hitTimes(scenes, words), [3.6, 8]);
  // A quiet line's own effects drop with it (Boxing's punches at -3 dB when the line is "low").
  const quietCues = sfxCues(scenes.map((x) => (x.component === "Boxing" ? { ...x, energy: "low" } : x)), words);
  assert.ok(Math.abs(quietCues.filter((c) => c.src === SFX.punch)[0].volume - 0.18 * 10 ** (-3 / 20)) < 1e-9);
  // Music wave: soft before the drop (8 s), full after; with a later payoff, eased down for the scenes after it.
  const { musicWave } = await import("../remotion/mono.ts");
  assert.deepEqual(musicWave(scenes), [[7.7, 8], [0.55, 1]]); // one payoff: full from the drop to the end
  const waved = [...scenes, { purpose: "payoff", component: "Chart", start: 12.5, end: 14 }, { purpose: "outro", component: "Door", start: 14, end: 17 }];
  assert.deepEqual(musicWave(waved), [[7.7, 8, 14, 14.8], [0.55, 1, 1, 0.6]]); // turn at 8, peak, landing from 14
  assert.notEqual(cameraFor(1, scenes[1]), cameraFor(2, scenes[2]));

  // Music plays its loud part (from the drop) from frame 0 and repeats it; pieces cover 0..end back to back.
  const tr = { src: "a.mp3", drop: 2.58 + 18 * (240 / 93), bpm: 93, downbeat: 2.58, pulseEvery: 1, duration: 101 };
  for (const t of [tr, { ...tr, drop: null }, { ...tr, duration: 40, drop: 39.5 }]) {
    const pieces = musicPieces(t, 80);
    assert.deepEqual([pieces[0].at, pieces[0].from], [0, t.drop !== null && t.duration - t.drop > 1 ? t.drop : 0], String(t.drop));
    pieces.forEach((p, i) => i && assert.ok(Math.abs(p.at - (pieces[i - 1].at + pieces[i - 1].dur)) < 1e-9));
    assert.ok(Math.abs(pieces.at(-1)!.at + pieces.at(-1)!.dur - 80) < 1e-9);
    assert.ok(pieces.every((p) => p.from + p.dur <= t.duration + 1e-9));
  }
  assert.equal(musicFor(m.id, []), undefined);
  assert.equal(musicFor(m.id, [tr])?.src, "a.mp3");
  // The drop sits on a bar line, so video t = k beats is on the grid: bar pulses before the video's drop (30 s), every beat after.
  const beat = 60 / tr.bpm;
  assert.ok(Math.abs(pulseAt(tr, 30, 20 * beat).k - 0.4) < 1e-6 && pulseAt(tr, 30, 21 * beat + 0.001).k < 0.05);
  assert.ok(pulseAt(tr, 30, 60 * beat).k > 0.99 && pulseAt(tr, 30, 60 * beat).down && pulseAt(tr, 30, 61 * beat).k > 0.99);
  assert.ok(pulseAt(tr, 30, 60.5 * beat).k < 0.1);

  // The music folder: new files are analyzed once, cached by size + mtime; MONO_MUSIC picks or turns it off.
  const dir = mkdtempSync(join(tmpdir(), "qraxels-music-"));
  writeFileSync(join(dir, "one.mp3"), "x");
  writeFileSync(join(dir, "notes.txt"), "not music");
  writeFileSync(join(dir, "credits.json"), JSON.stringify({ "one.mp3": "Song by Someone, CC BY 4.0" }));
  let runs = 0;
  const run = async (args: string[]) => {
    runs++;
    assert.ok(args.at(-1)!.endsWith("one.mp3"));
    return JSON.stringify([{ file: args.at(-1), bpm: 140, downbeat: 0.5, drop: 20.1, duration: 95, level: -9, mid: -7, start: 30.5 }]);
  };
  const lib = await musicLibrary(run, dir, undefined);
  assert.deepEqual(lib, [{ src: "sound/music/one.mp3", drop: 20.1, bpm: 140, downbeat: 0.5, duration: 95, start: 30.5, level: -9, mid: -7, pulseEvery: 2, credit: "Song by Someone, CC BY 4.0" }]);
  await musicLibrary(run, dir, "auto");
  assert.equal(runs, 1);
  // A crushed master (loud part above -8 dBFS RMS) is left out of the rotation, but can still be picked by name.
  writeFileSync(join(dir, "loud.mp3"), "xx");
  const loud = async (args: string[]) => JSON.stringify([{ file: args.at(-1), bpm: 96, downbeat: 0.9, drop: 10.9, duration: 51, level: -6.7, mid: -6.4, start: 23.4 }]);
  assert.deepEqual((await musicLibrary(loud, dir, undefined)).map((t) => t.src), ["sound/music/one.mp3"]);
  assert.equal((await musicLibrary(loud, dir, "loud.mp3"))[0].src, "sound/music/loud.mp3");
  assert.deepEqual(await musicLibrary(run, dir, "off"), []);
  await assert.rejects(musicLibrary(run, dir, "missing.mp3"), /no such file/);
  assert.equal((await musicLibrary(run, dir, undefined, "sound/music/calm"))[0].src, "sound/music/calm/one.mp3");

  // Checklist items tick when their first word is spoken, in order; an unsaid item falls back to even spacing.
  const { saidAt } = await import("../remotion/mono.ts");
  const said = [{ word: "One", start: 10.2 }, { word: "hour.", start: 10.5 }, { word: "No", start: 11 }, { word: "phone.", start: 11.2 }, { word: "Ship", start: 11.9 }];
  assert.deepEqual(saidAt(["ONE HOUR", "NO PHONE", "SHIP IT"], said, 10, 3).map((x) => +x.toFixed(2)), [0.2, 1, 1.9]);
  assert.equal(saidAt(["GYM"], said, 10, 3)[0], (10 + 0.5 * (90 * 0.8 - 10)) / 30);
  assert.equal(censor("shit"), "sh*t");
  assert.equal(censor("Fucking,"), "F*cking,");
  assert.equal(censor("shift"), "shift");

  const narr = { purpose: "explain", narration: "Get up." } as const;
  assert.ok(
    Scenes.safeParse({
      scenes: [
        { ...narr, component: "Crowd", props: { ending: "stands" }, hit: "up", camera: "push" },
        { ...narr, component: "BigWord", props: { word: "GET UP" }, sfx: "braam" },
        { ...narr, component: "Split", props: { left: "YOU", right: "THEM" } },
        { ...narr, component: "Fall", props: {} },
        { ...narr, component: "Summit", props: { flag: "YOU" } },
      ],
    }).success,
  );
  assert.ok(!Scenes.safeParse({ scenes: Array(5).fill({ ...narr, component: "Fall", props: {}, sfx: "airhorn" }) }).success);
});

test("motivation variety: per-project camera/transition/backdrop, copied-phrase detection", async () => {
  const { cameraFor, transitionFor, pick, seedOf, backdropFor, BACKDROPS } = await import("../remotion/mono.ts");
  const { runs } = await import("./bots/claude-bots.ts");
  const sc = { purpose: "explain", component: "Run" };
  const seq = (id: string) => Array.from({ length: 20 }, (_, i) => cameraFor(i, sc, seedOf(id)) + transitionFor(i, sc, seedOf(id))).join();
  assert.notEqual(seq("20261123-a"), seq("20261123-b"));
  for (const seed of [0, 1, 99, seedOf("x")]) for (let i = 1; i < 30; i++) assert.notEqual(pick(6, seed, i), pick(6, seed, i - 1));
  assert.equal(new Set(Array.from({ length: 40 }, (_, i) => backdropFor(seedOf(`p${i}`)))).size, BACKDROPS.length);
  // Consecutive videos never open or close on the same scene; the featured set never includes them.
  const { paletteFor } = await import("./bots/claude-bots.ts");
  for (let n = 1; n < 30; n++) {
    const [a, b] = [paletteFor(n - 1, n * 7), paletteFor(n, n * 7)];
    assert.ok(a.open !== b.open && a.close !== b.close && b.open !== b.close, `video ${n}`);
    assert.ok(b.featured.length === 6 && !b.featured.includes(b.open) && !b.featured.includes(b.close));
  }
  // Camera focus moves: end on the detail, never show past the frame's edges, punch lands on the hit word.
  const { shotAt, focusFor } = await import("../remotion/mono.ts");
  const fc = focusFor("Chart"); // near the top-right corner
  const end = shotAt("focus", 90, 90, fc)!;
  assert.ok(Math.abs(end.z - 1.38) < 1e-9 && end.spot === 1);
  for (const cam of ["focus", "reveal", "track", "swing", "punch", "dutch"])
    for (let fr = 0; fr <= 90; fr += 5) {
      const sh = shotAt(cam, fr, 90, fc, 40, -1)!;
      assert.ok(sh.cx >= 540 / sh.z - 1e-6 && sh.cx <= 1080 - 540 / sh.z + 1e-6 && sh.cy >= 960 / sh.z - 1e-6 && sh.cy <= 1920 - 960 / sh.z + 1e-6, `${cam} at ${fr} shows past the edge`);
    }
  assert.equal(shotAt("punch", 39, 90, fc, 40)!.z, 1);
  assert.ok(shotAt("punch", 46, 90, fc, 40)!.z > 1.44);
  assert.deepEqual(focusFor("Chart", true), [120, 700]); // mirrored scenes mirror their focus
  assert.equal(shotAt("push", 10, 90, fc), undefined); // the simple moves stay CSS-only
  const { fullWave } = await import("./bots/claude-bots.ts");
  assert.ok(fullWave(["hook", "story", "story", "dip", "turn", "rise", "rise", "peak", "landing", "landing"]));
  assert.ok(!fullWave(["hook", "story", "dip", "turn", "rise", "peak"])); // stops at the peak
  assert.ok(!fullWave(["hook", "dip", "story", "turn", "rise", "peak", "landing"])); // out of order
  assert.ok(!fullWave(["hook", "story", "dip", "turn", undefined, "peak", "landing"])); // untagged beat
  const { EXPLAINED_SECTIONS, STORY_SECTIONS, ExplainedScript, StoryScript } = await import("./schemas.ts");
  assert.ok(fullWave(["hook", "stakes", "doubt", "doubt", "clues", "payoff"], STORY_SECTIONS));
  assert.ok(!fullWave(["hook", "stakes", "clues", "doubt", "payoff"], STORY_SECTIONS)); // clues before doubt
  assert.ok(fullWave(["hook", "context", "idea", "idea", "example", "how", "caveat", "close"], EXPLAINED_SECTIONS));
  assert.ok(!fullWave(["hook", "context", "idea", "example", "how", "caveat"], EXPLAINED_SECTIONS)); // no close
  // A story Short also needs its cast (tested in "story cast"); the other styles ignore it.
  const cast = [{ name: "baker", color: "orange", top: "hoodie", hat: "chef", accent: "gold", pants: "denim", shoes: "white" }];
  const said = (n: number) => ({ title: "t", hook: "h", analogy: "a", analogy_breaks_down: "b", flagged_claims: [], estimated_seconds: 100, cast, beats: Array.from({ length: 10 }, () => ({ narration: Array(n).fill("word").join(" "), visual_idea: "v" })) });
  assert.ok(ExplainedScript.safeParse(said(25)).success && !ExplainedScript.safeParse(said(18)).success && !ExplainedScript.safeParse(said(30)).success); // 250 ok, 180 too short, 300 runs past 2 min
  assert.ok(StoryScript.safeParse(said(22)).success && !StoryScript.safeParse(said(18)).success && !StoryScript.safeParse(said(25)).success); // story Shorts: 220 ok, 180 too short, 250 too long
  const tagged = said(22);
  tagged.beats = tagged.beats.map((b) => ({ ...b, narration: `[excited] [shouting] ${b.narration}` }));
  assert.ok(StoryScript.safeParse(tagged).success); // [tags] aren't counted as words
  const { transitionFor: tr } = await import("../remotion/mono.ts");
  assert.equal(tr(0, { purpose: "payoff", component: "Chart" }, 1, true), "fade"); // explainers fade, never flash
  assert.equal(tr(3, { purpose: "explain", component: "Chart" }, 1, true, true), "whip"); // story Shorts whip shot to shot
  const { videoEnd } = await import("../remotion/mono.ts");
  const { measure } = await import("./sounds.ts");
  const pcm = new Int16Array(48000); // 1 s: silence, a 0.1 s tone at half scale from 0.4 s, silence
  for (let i = 19200; i < 24000; i++) pcm[i] = Math.round(16384 * Math.sin(i / 5));
  const m = measure(pcm, 48000);
  assert.ok(Math.abs(m.start - 0.395) < 0.002 && Math.abs(m.end - 0.55) < 0.002, `trim ${m.start}-${m.end}`);
  assert.ok(Math.abs(m.tp + 6) < 0.1 && Math.abs(m.lufs + 9) < 0.3, `levels ${m.tp} ${m.lufs}`); // -6 dBFS peak, sine RMS 3 dB under it
  assert.throws(() => measure(new Int16Array(100), 48000)); // silence is an error, not a sound
  const { talking } = await import("../remotion/components/kit.tsx");
  const spoken = [{ word: "He", start: 0 }, { word: "shouts,", start: 0.3 }, { word: "\u201cYou're", start: 1 }, { word: "fired.\u201d", start: 1.4 }, { word: "Then", start: 2.5 }];
  assert.equal(talking(0.15 * 30, spoken), 0); // narration: nobody talks
  assert.ok(talking(1.2 * 30, spoken) > 0.9 && talking(1.7 * 30, spoken) > 0.9); // mid-word inside the quote
  assert.equal(talking(2.2 * 30, spoken), 0); // the pause after the quote
  assert.equal(talking(2.7 * 30, spoken), 0); // narration again
  assert.equal(videoEnd([{ end: 60 }], true), 60.15); // and cut on the last word, no held outro
  const calmCams = Array.from({ length: 40 }, (_, i) => cameraFor(i, { purpose: "explain", component: "Chart" }, 5, true));
  assert.ok(calmCams.every((c) => !["punch", "swing", "dutch", "handheld", "orbit"].includes(c)));
  const old = runs("Get up when it's cold! Get up when it hurts!");
  assert.ok([...runs("Then GET UP when it's cold, now.")].some((r) => old.has(r)));
  assert.ok(![...runs("Move before the coffee is cold.")].some((r) => old.has(r)));
});

test("cancel kills the running job and marks it stopped; retry resumes; delete removes it for good", async () => {
  const { existsSync } = await import("node:fs");
  let aborted = false;
  const jobs = Object.fromEntries(P.STEPS.map((s) => [s, async () => "ok."])) as any;
  jobs.script = ({ signal }: any) => new Promise<string>((_, rej) => signal.addEventListener("abort", () => ((aborted = true), rej(new Error("killed")))));
  const office = new Office(jobs, 0);
  const s = office.newTopic("Cancel me");
  await new Promise((r) => setTimeout(r, 10));
  assert.throws(() => office.delete(s.id), /working on it/);
  const stopped = new Promise<void>((r) => office.on("event", (e: any) => e.type === "chat" && /^Stopped/.test(e.msg.text) && r()));
  office.cancel(s.id);
  await stopped;
  assert.ok(aborted);
  assert.equal(P.load(s.id).steps.script, "failed");
  assert.throws(() => office.cancel(s.id), /nothing is running/);

  jobs.script = async () => "ok.";
  const gated = new Promise<void>((r) => office.on("event", (e: any) => e.type === "project" && e.state.id === s.id && e.state.gate === "script" && r()));
  office.retry(s.id);
  await gated;

  office.delete(s.id);
  assert.ok(!existsSync(P.dir(s.id)));
  const t = office.newTopic("Archived then deleted");
  await new Promise((r) => setTimeout(r, 10));
  office.archive(t.id);
  office.delete(t.id);
  assert.ok(!existsSync(join(P.ARCHIVE, t.id)));
  assert.throws(() => office.delete("_archive"), /no such project/);
  assert.throws(() => office.delete("../etc"), /no such project/);
});

test("calm styles: library pictures once and only where they fit, the rest drawn; drawings drawings are checked before they reach the render", async () => {
  const { calmIssues } = await import("./bots/claude-bots.ts");
  const { checkDrawing, toJs } = await import("./bots/draw.ts");
  const sc = (component: string, shot?: string) => ({ component, shot });
  assert.deepEqual(calmIssues([sc("Giza"), sc("Sledge", "b"), sc("Lever", "c"), sc("Timeline")]), []); // library where it fits, drawn elsewhere
  assert.match(calmIssues([sc("Giza"), sc("Lever"), sc("Giza")]).join(), /at most once.*Giza/);
  assert.deepEqual(calmIssues([sc("Giza"), sc("Giza", "the pyramid, now finished")]), []); // a return to the picture is drawn
  assert.match(calmIssues([sc("Giza", "The ramp."), sc("Sledge", "the ramp")]).join(), /shots repeat/);
  assert.match(calmIssues(["Giza", "Giza", "Giza"].map((c, i) => sc(c, `s${i}`))).join(), /Giza \(3x\)/);
  assert.match(calmIssues([sc("Giza", "a"), sc("Lever", "b"), sc("Sledge"), sc("Timeline")], 2, true).join(), /every scene needs a shot; these have none: 3, 4/);
  assert.deepEqual(calmIssues([sc("Giza", "a"), sc("Lever", "b"), sc("Sledge", "c")], 2, true), []); // every scene drawn
  const ok = `import { useCurrentFrame } from "remotion";\nimport { Frame } from "kit";\nexport default function S({ p, t }) { const f = useCurrentFrame(); return <Frame p={p} t={t}><circle r={f} /></Frame>; }`;
  assert.deepEqual(checkDrawing(ok), []);
  assert.match(toJs(ok), /require\("kit"\)/); // CommonJS, so remotion/drawn.tsx can hand it the kit
  assert.match(checkDrawing(ok.replace(`"kit"`, `"../Mono.tsx"`)).join(), /imports "..\/Mono.tsx"/);
  assert.match(checkDrawing(ok.replace("f}", "Math.random()}")).join(), /Math.random/);
  assert.match(checkDrawing(ok.replace("<circle", "<circle <")).join(), /doesn't compile/);
  assert.match(checkDrawing(ok.replace("f}", "pop(f)}")).join(), /calls pop/);
  assert.deepEqual(checkDrawing(ok.replace("f}", "Easing.ease(f)}")), []);
  // 3D scenes (prompts/draw-3d.md): three is importable, but the kit's <Three> does the rendering.
  const three = `import * as THREE from "three";\n${ok}`;
  assert.deepEqual(checkDrawing(three), []);
  assert.match(checkDrawing(three.replace("f}", "new THREE.WebGLRenderer() && f}")).join(), /renders three.js itself/);
});

test("long videos: chapters planned apart, clashes blamed on the later chapter, stitched into one plan", async () => {
  const { chapterClashes, spread, stitch, fill } = await import("./bots/claude-bots.ts");
  const sc = (component: string, shot?: string) => ({ component, shot });
  assert.deepEqual(chapterClashes([[sc("Giza"), sc("Lever", "a ramp")], [sc("Sledge", "a sledge")]]), new Map());
  const c = chapterClashes([[sc("Giza"), sc("Lever", "A ramp.")], [sc("Giza")], [sc("Sledge", "a ramp")]]);
  assert.deepEqual([...c.keys()], [1, 2]); // chapter 1 keeps what it used first
  assert.match(c.get(1)!.join(), /chapter 1 already shows the library picture Giza/);
  assert.match(c.get(2)!.join(), /repeats one in chapter 1/);
  assert.match(chapterClashes([[sc("Chart", "a"), sc("Chart", "b")], [sc("Chart", "c"), sc("Chart", "d")]]).get(1)!.join(), /Chart is already used 3 times/);
  assert.match(chapterClashes([[sc("Run", "a"), sc("Lift", "b")], [sc("Boxing", "c")]]).get(1)!.join(), /2 workout scenes/);
  assert.deepEqual(spread(6, 7), [0, 1, 1, 1, 1, 1, 1]);
  assert.equal(spread(4, 5).reduce((a, b) => a + b), 4);
  const s = (purpose: string, extra = {}) => ({ purpose, narration: "x", component: "Chart", props: {}, speed: 1, pause_after: 0.3, ...extra }) as never;
  const out = stitch([[s("explain", { hit: "a", camera: "push" }), s("payoff")], [s("hook", { camera: "focus" }), s("outro", { camera: "focus", hit: "b" })]]);
  assert.deepEqual(out.map((x) => x.chapter), [1, 1, 2, 2]);
  assert.deepEqual(out.map((x) => x.purpose), ["hook", "explain", "payoff", "outro"]); // the models' own hook/payoff/outro are replaced
  assert.equal(out[3].camera, "pull");
  assert.equal(out[3].hit, undefined); // the ending has no hit
  assert.equal(out[0].hit, "a");
  const many = stitch([Array.from({ length: 8 }, (_, i) => s("explain", { hit: `h${i}`, sfx: "clock" }))]);
  assert.equal(many.filter((x) => x.hit).length, 6);
  assert.equal(many.filter((x) => x.sfx).length, 4);
  assert.equal(stitch([[s("explain", { camera: "pan" }), s("explain", { camera: "pan" })]])[1].camera, "pull"); // last scene
  assert.equal(stitch([[s("explain", { camera: "pan" })], [s("explain", { camera: "pan" }), s("explain")]])[1].camera, undefined); // no repeat across the seam
  const p = fill("scenes", { part: "You plan ONLY chapter 2 of 5" }, undefined, "long");
  assert.match(p, /You plan ONLY chapter 2 of 5/);
  assert.doesNotMatch(p, /55–90 scenes|in the whole video/);
});

test("approving the video runs the thumbnail job once; script approval doesn't", async () => {
  const ran: string[] = [];
  const office = new Office(Object.fromEntries(P.STEPS.map((s) => [s, async () => "ok."])) as any, 0, async ({ state }: any) => (ran.push(state.id), "3 thumbs."));
  const waitGate = (g: string) => new Promise<void>((r) => office.on("event", (e: any) => e.type === "project" && e.state.gate === g && r()));
  const s = office.newTopic("Thumbnail test");
  await waitGate("script");
  office.approve(s.id);
  assert.deepEqual(ran, []);
  await waitGate("video");
  office.approve(s.id);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(ran, [s.id]);
  assert.ok(P.chatOf(s.id).some((m) => m.text === "3 thumbs."));
});

test("thumbnail frames: three spread picks, skipping text-only scenes", async () => {
  const { thumbFrames } = await import("./bots/remotion.ts");
  const scenes = Array.from({ length: 10 }, (_, i) => ({ component: i === 0 ? "HookCard" : "Chart", start: i * 4, end: i * 4 + 4 }));
  const f = thumbFrames(scenes);
  assert.equal(f.length, 3);
  assert.ok(f.every((x, i) => x > 4 * 30 && (i === 0 || x > f[i - 1])));
  assert.equal(thumbFrames([{ component: "Chart", start: 0, end: 2 }]).length, 1);
});

test("long style: chaptered script, scenes carry their chapter's narration word for word, 16:9 props", async () => {
  const { LongScript, chaptersOf } = await import("./schemas.ts");
  const { chapterIssues } = await import("./bots/claude-bots.ts");
  // 6 chapters x 4 beats x 50 words = 1200 words, 200 per chapter.
  const script = (chapters: number, words = 50, beats = 4) => ({
    title: "t", hook: "h", analogy: "a", analogy_breaks_down: "b", flagged_claims: [], estimated_seconds: 530,
    beats: Array.from({ length: chapters * beats }, (_, i) => ({ chapter: `Part ${Math.floor(i / beats) + 1}`, narration: `${i} ${Array(words - 1).fill("word").join(" ")}.`, visual_idea: "v" })),
  });
  assert.ok(LongScript.safeParse(script(6)).success);
  assert.ok(!LongScript.safeParse(script(4, 70)).success); // 4 chapters (280 words each) is too few
  assert.ok(!LongScript.safeParse(script(6, 40)).success); // 960 words, under 8 minutes
  const untitled = script(6);
  delete (untitled.beats[3] as { chapter?: string }).chapter;
  assert.ok(!LongScript.safeParse(untitled).success);
  const interleaved = script(6);
  interleaved.beats[23].chapter = "Part 1"; // comes back to chapter 1 at the end
  assert.ok(!LongScript.safeParse(interleaved).success);

  const s = script(6);
  assert.deepEqual(chaptersOf(s), ["Part 1", "Part 2", "Part 3", "Part 4", "Part 5", "Part 6"]);
  // One scene per beat, split across two scenes for the first beat: same words, so it's fine.
  const [a, b] = [s.beats[0].narration.split(" ").slice(0, 10).join(" "), s.beats[0].narration.split(" ").slice(10).join(" ")];
  const scenes = [{ chapter: 1, narration: a }, { chapter: 1, narration: b }, ...s.beats.slice(1).map((x, i) => ({ chapter: Math.floor((i + 1) / 4) + 1, narration: x.narration }))];
  assert.deepEqual(chapterIssues(s, scenes), []);
  assert.match(chapterIssues(s, scenes.map((x, i) => (i === 4 ? { ...x, chapter: 2 } : x))).join(), /chapter 1 .*word for word/); // a chapter-1 line filed under 2
  assert.match(chapterIssues(s, scenes.map((x, i) => (i === 9 ? { ...x, chapter: 1 } : x))).join(), /never go back down/);
  assert.match(chapterIssues(s, scenes.map(({ narration }) => ({ narration }))).join(), /every scene its chapter/);

  // The render props: 16:9 with the script's chapter titles.
  const { propsOf } = await import("./bots/remotion.ts");
  const L = P.create("How Costco makes money", new Date(), "long");
  writeFileSync(P.dir(L.id, "script.json"), JSON.stringify(s));
  const props = propsOf({ scenes: [], words: [], audio: [] }, L.id, [], "long");
  assert.equal(props.wide, true);
  assert.equal(props.calm, true);
  assert.equal(props.chapters?.length, 6);
});

test("long style: review per chapter, a track per chapter, chapters cut into Shorts, fact-check verdicts in script.md", async () => {
  const { reviewParts, chapterShort } = await import("./bots/remotion.ts");
  assert.deepEqual(reviewParts([{ chapter: 1 }, { chapter: 1 }, { chapter: 2 }, { chapter: 3 }, { chapter: 3 }]), [[0, 2], [2, 3], [3, 5]]);
  assert.deepEqual(reviewParts([{}, {}, {}]), [[0, 3]]); // a Short: one review

  const { musicSegments, XFADE } = await import("../remotion/mono.ts");
  const tr = (src: string) => ({ src, drop: null, bpm: 80, downbeat: 0, pulseEvery: 1, duration: 150, start: 0 });
  const [a, b] = [tr("a.mp3"), tr("b.mp3")];
  const sc = [{ chapter: 1, start: 0 }, { chapter: 1, start: 50 }, { chapter: 2, start: 100 }, { chapter: 3, start: 180 }];
  const segs = musicSegments(a, [a, b], sc, 300);
  assert.deepEqual(segs.map((x) => [x.track.src, x.at, x.dur]), [["a.mp3", 0, 100 + XFADE], ["b.mp3", 100, 80 + XFADE], ["a.mp3", 180, 120]]);
  assert.deepEqual(musicSegments(a, [], sc, 300).map((x) => [x.at, x.dur]), [[0, 300]]); // no chapter tracks: one track throughout
  assert.deepEqual(musicSegments(undefined, [], sc, 300), []); // music off

  // Chapter 2 of a 3-chapter video: its 2 scenes and words, shifted to 0; the voice is cut just after its last word.
  const w = (word: string, start: number, scene: number) => ({ word, start, end: start + 0.4, scene });
  const video = {
    scenes: [0, 10, 20, 30, 40].map((t, i) => ({ purpose: "explain", narration: "x", component: "Chart", props: {}, chapter: [1, 2, 2, 3, 3][i], start: t, end: t + 10 })),
    words: [w("one", 1, 0), w("two", 11, 1), w("three", 25, 2), w("four", 31, 3)],
    audio: [{ src: "audio/voice.wav", start: 0 }],
    music: a,
    chapterMusic: [a, b, a],
    drawn: ["d0", null, "d2", null, null],
    seed: 7,
    calm: true,
    wide: true,
    chapters: ["A", "B", "C"],
  } as unknown as import("../remotion/Explainer.tsx").ExplainerProps;
  const short = chapterShort(video, 2);
  assert.deepEqual(short.scenes.map((s) => [s.start, s.end]), [[0, 10], [10, 20]]);
  assert.deepEqual(short.words.map((x) => [x.word, x.start, x.scene]), [["two", 1, 0], ["three", 15, 1]]);
  assert.equal(short.audio[0].start, -10);
  assert.ok(Math.abs(short.audio[0].end! - 15.7) < 1e-9); // "three" ends at 15.4, plus 0.3
  assert.equal(short.music?.src, "b.mp3");
  assert.deepEqual(short.drawn, [null, "d2"]);
  assert.equal(short.wide, undefined); // vertical
  assert.deepEqual(short.tallAs, [null, "box"]); // an older wide-only drawing: shown whole, not cut off

  // How a long video's drawings play in its Shorts, from the markers their files export.
  const { toJs, tallAsOf, checkDrawing } = await import("./bots/draw.ts");
  const file = (extra: string) => toJs(`export default function S() { return null; }\n${extra}`);
  assert.equal(tallAsOf(file("export const responsive = true;")), "native");
  assert.equal(tallAsOf(file("export const responsive = true;\nexport const wideOnly = true;")), "pan");
  assert.equal(tallAsOf(file("")), "box");
  assert.equal(tallAsOf(null), null);
  assert.deepEqual(chapterShort({ ...video, drawn: [file("export const responsive = true;"), null, null, null, null] }, 1).tallAs, ["native"]);
  assert.match(checkDrawing('import { Frame } from "kit";\nexport default function S() { return null; }\nfunction stage(t) { return {}; }').join(), /own stage/);

  // Drawn scenes never get a focus move: it zooms 1.15–1.55x on the centre and crops the drawing's sides.
  const { cameraFor } = await import("../remotion/mono.ts");
  const drawnScene = { purpose: "explain", component: "Drawn", camera: "focus" };
  for (let i = 0; i < 40; i++) for (const calm of [true, false]) assert.match(cameraFor(i, drawnScene, 3, calm), /^(push|pull|pan|tilt|orbit|handheld)$/);
  assert.equal(cameraFor(0, { ...drawnScene, component: "Chart" }, 3, true), "focus"); // library scenes keep theirs

  // Drawing layout: the same call goes side by side on the wide stage and stacks on the tall one.
  const { box, split, row, place } = await import("../remotion/layout.ts");
  const wideS = box(100, 90, 1820, 890), tallS = box(70, 480, 1010, 1520);
  const [l, r] = split(wideS);
  assert.ok(l.right < r.left && l.top === r.top);
  const [up, down] = split(tallS);
  assert.ok(up.bottom < down.top && up.left === down.left);
  assert.deepEqual(row(wideS, 3).map((c) => Math.round(c.top)), [90, 90, 90]);
  const grid = row(tallS, 3);
  assert.ok(grid[0].top === grid[1].top && grid[2].top > grid[0].top && Math.abs(grid[2].cx - tallS.cx) < 1e-9); // 2 + a centred 1
  for (const c of [...grid, ...row(wideS, 4)]) assert.ok(c.left >= 70 - 1e-9 && c.right <= 1820 + 1e-9);
  assert.equal(place(box(0, 0, 300, 1000), 600, 500), "translate(0 750) scale(0.5)"); // fit by width, standing on the bottom
  assert.match(short.endCard!, /full video/i);
  assert.equal(chapterShort(video, 3).scenes.length, 2); // the last chapter runs to the end
  const { shortDescription } = await import("./bots/remotion.ts");
  const d = shortDescription({ ...short, scenes: [{ ...short.scenes[0], narration: "A card costs $65." }, ...short.scenes.slice(1)], music: { ...b, credit: "Music: Song by Someone" } }, "B", "How X works");
  assert.equal(d, 'B\n\nA card costs $65.\n\nFull video on my channel: "How X works"\n\nMusic: Song by Someone\n\n#Shorts\n');
  assert.doesNotMatch(shortDescription({ ...short, music: null }, "B", "T"), /Music/); // no track, no credit
  assert.throws(() => chapterShort(video, 4), /no chapter 4/);

  // script.md shows each claim's verdict; a claim edited by hand since the check shows as not checked.
  const { writeScript } = await import("./bots/claude-bots.ts");
  const p = P.create("Fact check", new Date(), "long");
  writeFileSync(P.dir(p.id, "factcheck.json"), JSON.stringify({ claims: [{ claim: "Costco charges $65", verdict: "confirmed", source: "https://example.com/a" }, { claim: "Hot dog since 1990", verdict: "wrong", correction: "since 1985" }] }));
  const s = { title: "t", hook: "h", analogy: "a", analogy_breaks_down: "b", estimated_seconds: 500, flagged_claims: ["Costco charges $65", "Hot dog since 1990", "A new claim"], beats: Array.from({ length: 4 }, () => ({ narration: "word", visual_idea: "v" })) };
  writeScript(p.id, s);
  const md = (await import("node:fs")).readFileSync(P.dir(p.id, "script.md"), "utf8");
  assert.match(md, /\[confirmed \(source: https:\/\/example.com\/a\)\] Costco charges \$65/);
  assert.match(md, /\[WRONG: since 1985\] Hot dog since 1990/);
  assert.match(md, /\[not checked\] A new claim/);
});

test("long style: YouTube chapter timestamps start at 0:00", async () => {
  const { chapterTimestamps } = await import("./bots/remotion.ts");
  const scenes = [{ chapter: 1, start: 0.4 }, { chapter: 1, start: 30 }, { chapter: 2, start: 95.6 }, { chapter: 3, start: 612 }];
  assert.deepEqual(chapterTimestamps(scenes, ["The $65 ticket", "The hot dog", "Kirkland"]), ["0:00 The $65 ticket", "1:35 The hot dog", "10:12 Kirkland"]);
});

test("the cover prompt's example is a valid drawing, and the prompt fills it in", async () => {
  const { readFileSync } = await import("node:fs");
  const { checkDrawing } = await import("./bots/draw.ts");
  const { fill } = await import("./bots/claude-bots.ts");
  const example = readFileSync(join(P.ROOT, "prompts", "cover-example.tsx"), "utf8");
  assert.deepEqual(checkDrawing(example), []);
  const prompt = fill("cover", { title: "T", example });
  assert.ok(prompt.includes("export default function Cover") && !/\{\{\w+\}\}/.test(prompt));
});

test("a facing figure's elbow bends outward: mirrored across shoulder–hand when IK put it inside", async () => {
  const { elbowOut } = await import("../remotion/components/Figure3D.tsx");
  assert.deepEqual(elbowOut([74, -140], [60, -90], [100, -40], 1).map(Math.round), [111, -103]); // was inside → mirrored out, same lengths
  assert.deepEqual(elbowOut([74, -140], [111, -102], [100, -40], 1), [111, -102]); // already outside: unchanged
  assert.deepEqual(elbowOut([-74, -140], [-60, -90], [-100, -40], -1).map(Math.round), [-111, -103]); // the left arm too
});

test("video description lists confirmed sources once, chapters, credit and the disclaimer", async () => {
  const { videoDescription } = await import("./bots/remotion.ts");
  const fc = { claims: [
    { claim: "a", verdict: "confirmed" as const, source: "https://sec.gov/x" },
    { claim: "b", verdict: "confirmed" as const, source: "https://sec.gov/x" },
    { claim: "c", verdict: "wrong" as const, source: "https://bad.example" },
    { claim: "d", verdict: "unsure" as const },
  ] };
  const d = videoDescription("How X makes money", ["0:00 One"], fc, "Music: Song", true);
  assert.equal(d, "How X makes money\n\nChapters\n0:00 One\n\nSources\nhttps://sec.gov/x\n\nCredits\nMusic: Song\n\nFor educational purposes only. Not financial advice.\n");
  assert.equal(videoDescription("T", [], { claims: [] }, "", false), "T\n"); // nothing to add, no empty headers
});

test("research text dates every fact and tells Sky the research wins", async () => {
  const { researchText } = await import("./bots/claude-bots.ts");
  const t = researchText({ news: "The fee rose.", facts: [{ fact: "A card costs $65", date: "Sep 2024", source: "https://x" }] });
  assert.match(t, /- A card costs \$65 \(Sep 2024\)/);
  assert.match(t, /What's new: The fee rose\./);
  assert.match(t, /they win/);
});

test("pinned comment asks for Hype only on long videos", async () => {
  const { pinnedComment } = await import("./bots/remotion.ts");
  assert.equal(pinnedComment("Would you pay $100?", false), "Would you pay $100?\n");
  assert.match(pinnedComment("Would you pay $100?", true), /^Would you pay \$100\?\n\n.*Hype/);
});

test("only long videos get the end screen's extra seconds", async () => {
  const { tailOf } = await import("../remotion/Explainer.tsx");
  const { END_SCREEN } = await import("../remotion/mono.ts");
  assert.equal(tailOf({ wide: true }), END_SCREEN);
  assert.equal(tailOf({ wide: true, endCard: "Full video on my channel" }), 0); // a chapter Short keeps its end card
  assert.equal(tailOf({}), 0);
});

test("Inworld word timings become captions, whichever shape the docs' word list takes", async () => {
  const { inworldWords } = await import("./bots/voice.ts");
  const times = (n: number) => ({ wordStartTimeSeconds: Array.from({ length: n }, (_, k) => k / 10), wordEndTimeSeconds: Array.from({ length: n }, (_, k) => k / 10 + 0.05) });
  // Every token, spaces and punctuation included, with the steering tag split over tokens and a "$" on its own.
  const all = ["[warm,", " ", "calm]", " ", "It", " ", "costs", " ", "$", "65", ".", ""];
  assert.deepEqual(inworldWords({ words: all, ...times(all.length) }, 10, 2).map((w) => [w.word, w.start, w.scene]), [["It", 10.4, 2], ["costs", 10.6, 2], ["$65", 10.9, 2]].map(([w, s, c]) => [w === "$65" ? "$65." : w, s, c]));
  // Bare words with punctuation attached.
  assert.deepEqual(inworldWords({ words: ["Hello,", "world!"], ...times(2) }, 0, 0).map((w) => w.word), ["Hello,", "world!"]);
  // a straight quote after a space opens the next word; one right after a word closes it (the real token shape)
  const q = ["every", " ", "time", ". ", "\"", "Boss", ",", " ", "really", "?", "\"", ""];
  assert.deepEqual(inworldWords({ words: q, ...times(q.length) }, 0, 0).map((w) => w.word), ["every", "time.", "\"Boss,", "really?\""]);
  // the shape Inworld really returned (2026-12-03): the quote comes as ' "' right after a [tag]
  const real = ["", "every", " ", "time", ". ", "", "[mocking]", " \"", "Boss", ", ", "we", " ", "are", " ", "filling", " ", "it", "?\"", ""];
  const comma = ["frowns", ", \"", "Boss", ", ", "we're", "?\""]; // and as ', "' after a word (2026-12-03)
  assert.deepEqual(inworldWords({ words: comma, ...times(comma.length) }, 0, 0).map((w) => w.word), ["frowns,", "\"Boss,", "we're?\""]);
  assert.deepEqual(inworldWords({ words: real, ...times(real.length) }, 0, 0).map((w) => w.word), ["every", "time.", "\"Boss,", "we", "are", "filling", "it?\""]);
  assert.deepEqual(inworldWords(undefined, 0, 0), []); // no alignment returned: no captions, no crash
});

test("a number Inworld times in pieces is one caption again, and two real numbers stay two", async () => {
  const { joinNumbers } = await import("./bots/voice.ts");
  const said = (...w: string[]) => w.map((word, k) => ({ word, start: k, end: k + 1, scene: 0 }));
  const joined = joinNumbers(said("first", "5", "00", "DOLLARS"), ["first", "500", "DOLLARS"]);
  assert.deepEqual(joined.map((w) => [w.word, w.start, w.end]), [["first", 0, 1], ["500", 1, 3], ["DOLLARS", 3, 4]]);
  assert.deepEqual(joinNumbers(said("$2", ",8", "00.", "Then"), ["$2,800.", "Then"]).map((w) => w.word), ["$2,800.", "Then"]);
  assert.deepEqual(joinNumbers(said("In", "2019", "500", "people"), ["In", "2019", "500", "people"]).map((w) => w.word), ["In", "2019", "500", "people"]);
});

test("wav wraps raw 16-bit mono PCM in a 44-byte header", async () => {
  const { wav } = await import("./bots/voice.ts");
  const w = wav(Buffer.alloc(48000), 24000);
  assert.equal(w.length, 44 + 48000);
  assert.equal(w.toString("ascii", 0, 4) + w.toString("ascii", 8, 16) + w.toString("ascii", 36, 40), "RIFFWAVEfmt data");
  assert.equal(w.readUInt32LE(24), 24000);
  assert.equal(w.readUInt32LE(40), 48000);
});

test("a drawn scene plays its own real sounds: one unbroken bed per place, spot peaks on their frame, no library-picture sounds", async () => {
  const { sfxCues } = await import("../remotion/mono.ts");
  const scenes = [
    { component: "Chart", start: 0, end: 3, purpose: "explain", props: {} },
    { component: "Plan", start: 3, end: 6, purpose: "explain", props: { items: ["a"] } },
    { component: "Cash", start: 6, end: 9, purpose: "explain", props: {} },
  ];
  const lib = { store: { src: "sound/lib/store.m4a", kind: "bed" as const, peak: 0 }, scanner: { src: "sound/lib/scanner.m4a", kind: "spot" as const, peak: 0.1 } };
  const cues = sfxCues(scenes, [], 0, true, [[{ id: "store" }, { id: "scanner", f: 30 }], [{ id: "store" }, { id: "unknown", f: 3 }], null], lib);
  const beds = cues.filter((c) => c.src === lib.store.src);
  assert.equal(beds.length, 1); // the store keeps its sound across the cut
  assert.ok(Math.abs(beds[0].at) < 1e-9 && Math.abs(beds[0].dur! - 6.3) < 1e-9);
  const scan = cues.find((c) => c.src === lib.scanner.src)!;
  assert.ok(Math.abs(scan.at - 0.9) < 1e-9 && scan.mark === 1); // its peak (0.1 s in) on frame 30
  assert.equal(scan.dur, 2.5); // cut there, so a long take (a 14 s gush) never runs on into the next scenes
  assert.ok(!cues.some((c) => c.at > 2 && c.at < 2.3)); // the Chart picture's ding (at 75%) doesn't play under the drawing
  assert.equal(sfxCues(scenes, [], 0, true).length, sfxCues(scenes, [], 0, true, [], {}).length); // undrawn videos unchanged
});

test("footfalls: the frames a walk plants a foot", async () => {
  const { footfalls } = await import("../remotion/components/kit.tsx");
  assert.deepEqual(footfalls(0, 100), [16, 48, 79]); // ph = f * 0.1 crosses π/2 + kπ
  assert.deepEqual(footfalls(0, 30, (f) => f * 0.2), [8, 24]);
});

test("story cast: fixed looks, checked in the script and in every drawing", async () => {
  const { StoryScript, CAST_HATS, lookOf, castLooks } = await import("./schemas.ts");
  const { HATS } = await import("../remotion/components/Figure3D.tsx");
  const { checkDrawing } = await import("./bots/draw.ts");
  assert.deepEqual([...CAST_HATS], [...HATS]); // the script's hat list is the renderer's
  const shop = { name: "shopkeeper", color: "green", top: "hoodie", item: "apron", accent: "lime", pants: "denim", shoes: "white" } as const;
  const rival = { name: "rival", color: "purple", top: "suit", hat: "tophat", accent: "gold", pants: "charcoal", shoes: "black" } as const;
  assert.deepEqual(lookOf(rival), { color: "#7a3cf0", outfit: "suit", hat: "tophat", accent: "#f2c230", pants: "#2b2b33", shoes: "#1c1c1c" });
  assert.equal(castLooks([shop]).shopkeeper.outfit, "apron");
  const beats = Array.from({ length: 5 }, () => ({ narration: Array(44).fill("word").join(" "), visual_idea: "x" })); // 220 words
  const script = { title: "t", hook: "h", analogy: "a", analogy_breaks_down: "b", beats, flagged_claims: [], estimated_seconds: 60 };
  const issues = (cast?: unknown[]) => { const r = StoryScript.safeParse({ ...script, cast }); return r.success ? "" : r.error.issues.map((i) => i.message).join(" | "); };
  assert.equal(issues([shop, rival]), "");
  assert.match(issues(undefined), /give the cast/);
  assert.match(issues([shop, { ...rival, color: "green" }]), /own colour/);
  assert.match(issues([{ ...shop, item: undefined }]), /marks their role/);
  assert.match(issues([{ ...shop, color: "beige" }]), /Invalid/); // only the fixed palette
  // Drawings: every character spreads a cast look or is a grey extra.
  const d = (body: string) => `import * as THREE from "three";\nimport { Frame, Three, hooded } from "kit";\nexport default function S({ p, t, cast }) { const s = new THREE.Scene(); ${body} return <Frame p={p} t={t} />; }`;
  const names = ["shopkeeper", "rival"];
  assert.deepEqual(checkDrawing(d(`s.add(hooded({ ...cast.shopkeeper, pose: STAND, mood: "happy" }), hooded({ color: "#888888" }));`), names), []);
  assert.match(checkDrawing(d(`s.add(hooded({ color: "#2fbf4a", outfit: "apron" }));`), names).join(), /isn't from the cast/);
  assert.match(checkDrawing(d(`s.add(hooded({ ...cast.mom }));`), names).join(), /cast is only cast.shopkeeper, cast.rival/);
  assert.match(checkDrawing(d(`return <Figure x={0} pose={STAND} color="#ff0000" />;`), names).join(), /isn't from the cast/);
  assert.deepEqual(checkDrawing(d(`s.add(hooded({ color: "#2fbf4a" }));`)), []); // other layouts: no cast rule
});

test("Blender Shorts: a story layout with its own sections, word limit, cast looks and a preview gate before the render", async () => {
  const { BlenderScript, BLENDER_SECTIONS } = await import("./schemas.ts");
  const { fullWave } = await import("./bots/claude-bots.ts");
  assert.ok(P.LAYOUTS.includes("blender"));
  assert.ok(P.isStory("blender") && P.isStory("explained") && !P.isStory("long") && !P.isStory("mono"));
  assert.equal(P.gateAfter("build", "blender"), "preview");
  assert.equal(P.gateAfter("build", "explained"), undefined);
  assert.equal(P.gateAfter("render", "blender"), "video");
  // the Ricks Clips order, complete and ending on the twist
  assert.ok(fullWave(["hook", "context", "escalation", "escalation", "question", "twist"], BLENDER_SECTIONS));
  assert.ok(!fullWave(["hook", "escalation", "question", "twist"], BLENDER_SECTIONS), "context is missing");
  assert.ok(!fullWave(["hook", "context", "escalation", "twist", "question"], BLENDER_SECTIONS), "must end on the twist");
  const line = (n: number) => Array.from({ length: n }, () => "money").join(" ");
  const script = (words: number, cast: unknown[]) => ({
    title: "Why cafés lose money on cheap coffee", hook: "h", analogy: "a", analogy_breaks_down: "b", flagged_claims: [], estimated_seconds: 60,
    beats: [0, 1, 2, 3].map((k) => ({ section: BLENDER_SECTIONS[k], narration: line(k ? Math.floor(words / 4) : words - 3 * Math.floor(words / 4)), visual_idea: "v" })),
    cast,
  });
  const owner = { name: "owner", color: "teal", top: "hoodie", item: "apron", accent: "red", pants: "denim", shoes: "white", hat: "cowboy", hair: "curly", hair_color: "black", facial: "beard" };
  assert.ok(BlenderScript.safeParse(script(195, [owner])).success, "a cowboy hat, curly hair and a beard are Blender looks");
  assert.ok(!BlenderScript.safeParse(script(230, [owner])).success, "over 210 words");
  assert.ok(!BlenderScript.safeParse(script(195, [])).success, "no cast");
  assert.ok(!BlenderScript.safeParse(script(195, [owner, owner])).success, "a name twice");
  assert.ok(!BlenderScript.safeParse(script(195, [{ ...owner, hat: "sombrero" }])).success, "not a kit hat");
});

test("Blender scene files: only the kit and the script's cast, never files, the system or Blender's operators", async () => {
  const { checkScene } = await import("./bots/blender.ts");
  const ok = `from kit import props\n\ndef scene(k):\n    owner = k.cast("owner")\n    k.put(owner, spot="barista")\n    k.shot(owner)\n    return []\n`;
  assert.deepEqual(checkScene(ok, ["owner"]), []);
  const bad = (code: string) => checkScene(code, ["owner"]);
  assert.match(bad(ok.replace('k.cast("owner")', 'k.cast("stranger")')).join(), /the cast is only owner/);
  assert.match(bad(`import os\n${ok}`).join(), /imports os/);
  assert.match(bad(ok.replace("return []", "kit.geo.os.system('rm -rf ~')\n    return []")).join(), /\.os|\.system/);
  assert.match(bad(ok.replace("return []", "props.bpy.ops.wm.quit_blender()\n    return []")).join(), /\.bpy|\.ops/);
  assert.match(bad(ok.replace("return []", "open('/etc/passwd')\n    return []")).join(), /uses open/);
  assert.match(bad(ok.replace("return []", "k._b.dir\n    return []")).join(), /\._b/);
  assert.match(bad(ok.replace("return []", "while True:\n        pass\n    return []")).join(), /while/);
  assert.match(bad("x = 1\n").join(), /def scene/);
});

test("Blender Shorts render one place at a time: parts split exactly where the place changes", async () => {
  const { renderParts } = await import("./bots/blender.ts");
  const at = (...l: string[]) => l.map((location) => ({ location }));
  assert.deepEqual(renderParts(at("house", "house", "office", "office", "office", "ballpark", "office", "house")), [[1, 2], [3, 5], [6, 6], [7, 7], [8, 8]]);
  assert.deepEqual(renderParts(at("cafe")), [[1, 1]]);
  assert.deepEqual(renderParts([]), []);
});

test("Shorts: drawings push in or pull out, and the video cuts on its last word so it loops", async () => {
  const { cameraFor, videoEnd } = await import("../remotion/mono.ts");
  const drawn = { purpose: "setup", component: "Drawn" };
  const cams = Array.from({ length: 12 }, (_, i) => cameraFor(i, drawn, 7, true, true));
  assert.ok(cams.every((c) => c === "push" || c === "pull") && cams.filter((c) => c === "push").length > 6);
  assert.equal(videoEnd([{ end: 40 }], true), 40.15);
});

test("Shorts' speed-up stays where speech is still easy to follow", async () => {
  const { shortTempo } = await import("./bots/voice.ts");
  assert.equal(shortTempo(undefined), 1.25);
  assert.equal(shortTempo("1.1"), 1.1);
  assert.equal(shortTempo("1.5"), 1.5);
  assert.equal(shortTempo("2"), 1.5);
  assert.equal(shortTempo("abc"), 1.25);
});

test("Shorts refuse voice directions that make the voice go low or whisper, only inside [tags]", async () => {
  const { quietTags } = await import("./bots/claude-bots.ts");
  assert.deepEqual(quietTags("[steady brisk pace tense and low pitched full of danger] so one cut means PRISON. [steady brisk pace serious and heavy] He gets LIFE."), ["[steady brisk pace tense and low pitched full of danger]", "[steady brisk pace serious and heavy]"]);
  assert.deepEqual(quietTags("[steady brisk pace loud and urgent] The bars sit low in a deep, dry vault. [gasp] [steady brisk pace loud and high pitched with shock] COPPER!"), []);
  assert.deepEqual(quietTags("[steady brisk pace curious and building suspense] He cut it. [steady brisk pace tense and urgent] Then"), ["[steady brisk pace curious and building suspense]", "[steady brisk pace tense and urgent]"]);
});

test("Shorts refuse AI-sounding words in any form, but not plain words that contain them", async () => {
  const { sloppy } = await import("./bots/claude-bots.ts");
  assert.deepEqual(sloppy("[curious] You navigate your budget, and it's crucial."), ["navigate", "crucial"]);
  assert.deepEqual(sloppy("Your rent QUIETLY eats it, a real game changer."), ["game-changer", "quietly"]);
  assert.deepEqual(sloppy("It's not just your rent, but your coffee too."), ["not just …, but"]);
  assert.deepEqual(sloppy("Your paycheck lands on Friday, and by Monday half of it is gone."), []);
  assert.deepEqual(sloppy("The harvest festival is vitally good, with vitamins and journeymen"), ["vital"]); // "vitally" counts, "vitamins" and "journeymen" don't
  // a story, not a report
  assert.deepEqual(sloppy("Researchers say the payday effect: you spend the most."), ["researchers", "payday effect", "a colon or semicolon mid-story"]);
  assert.deepEqual(sloppy("LendingTree found 47% of people paid late."), ["47%"]);
  assert.deepEqual(sloppy("So next time your phone buzzes on a Friday morning, remember:"), []);
  assert.deepEqual(sloppy("Your mom called, and you see, it's called a float."), []); // naming the trick casually, story-style, is fine
  const { repeats, lecturesViewer, runs, spoken, TWIST_BY_WORDS, twistAt, genericHook, noScale, seeFirst, afterTurn, botCaption } = await import("./bots/claude-bots.ts");
  const { cartoonish, weapon } = await import("./bots/claude-bots.ts");
  assert.equal(cartoonish("A shy programmer took HALF a cent from every account on Earth, and banked BILLIONS."), true);
  assert.equal(cartoonish("A coin dealer sold CHOCOLATE coins as gold, and buyers paid millions."), false);
  assert.equal(weapon("A grinning miner shotgunned GOLD DUST into a DEAD mountain"), true);
  assert.equal(weapon("one hand wraps gold foil around a chocolate disc"), false);
  assert.equal(noScale("[steady brisk pace eager] You SEE, he sells it as the rarest old French wine, [tense] so one fake bottle means PRISON."), true); // wine: no amount
  assert.equal(noScale("You SEE, his eighty-three tons of \"pure gold\" bars back nearly THREE billion dollars in loans."), false);
  assert.equal(noScale("You see, those tanks back loans worth $180M."), false);
  assert.equal(noScale("[steady brisk pace loud and punchy full of disbelief] one bar"), true); // tags aren't spoken
  assert.equal(seeFirst("[steady brisk pace eager] You SEE, his eighty-three tons of bars back THREE billion."), true); // both Shorts lost the most at 0:04, on this
  assert.equal(seeFirst("[steady brisk pace tense] One cut into ANY of his eighty-three tons of bars means PRISON."), false);
  const { topMoney, shrinksMoney } = await import("./bots/claude-bots.ts");
  assert.equal(topMoney("Thieves swapped thirty-six million dollars of copper"), 36e6);
  assert.equal(topMoney("[loud] Each stone is worth half a MILLION pounds, so one look"), 5e5);
  assert.equal(topMoney("worth $4.2M, or £1,500 a bar"), 4.2e6);
  assert.equal(topMoney("A shy programmer took HALF a cent from every account"), 0.005);
  assert.equal(topMoney("six THOUSAND tons in three hundred containers"), 0); // not money
  assert.equal(shrinksMoney("A fake diamond checker swapped seven garden PEBBLES for four million pounds of diamonds.", "Each stone is worth half a MILLION pounds, so one look in the wrong purse means five and a half YEARS in prison."), true);
  assert.equal(shrinksMoney("A national bank printed a spelling MISTAKE on millions of new fifty-dollar notes.", "Four HUNDRED million of them are printed, worth twenty billion dollars."), false);
  assert.equal(shrinksMoney("A Chinese jeweller coated COPPER bars in gold, and lenders handed him billions for them.", "His eighty-three tons back THREE billion dollars in loans."), false); // hook names no sum
  assert.equal(shrinksMoney("Thieves swapped $36M of copper for painted STONES.", "The deal is six THOUSAND tons in over three hundred containers."), false);
  const w = (section: string, n: number) => ({ section, narration: "[tense] " + Array(n).fill("w").join(" ") });
  assert.equal(afterTurn([w("hook", 15), w("clues", 70), w("payoff", 20), w("payoff", 30), w("payoff", 33)]), 63); // copper's tail
  assert.equal(afterTurn([w("hook", 15), w("clues", 70)]), 0);
  assert.equal(botCaption("Who's more to blame: the dealer, or the inspector who never weighed a tube?"), true);
  assert.equal(botCaption("Dealer or inspector, who's worse here?"), false);
  assert.equal(botCaption("How do you count gold for years and never pick one up?"), false);
  assert.equal(genericHook("[steady brisk pace hushed] He pumped WATER into his oil tanks, and banks lent him millions."), true);
  assert.equal(genericHook("You won't believe what this guy did"), true);
  assert.equal(genericHook("An oil dealer pumped WATER into his tanks, and banks lent him millions."), false);
  assert.equal(genericHook("Heiress sold the same castle twice."), false); // "He" only as a whole word
  assert.equal(spoken("[amazed] He got twenty years, was out in seven, and ran ANOTHER scheme"), 12); // tags aren't words
  assert.equal(TWIST_BY_WORDS, 125);
  const beat = (section: string, n: number) => ({ section, narration: "[tense] " + Array(n).fill("w").join(" ") });
  assert.equal(twistAt([beat("hook", 15), beat("clues", 80), beat("payoff", 40), beat("payoff", 30)]), 95); // tags and payoff not counted
  assert.equal(twistAt([beat("hook", 15), beat("clues", 80)]), 0); // no payoff: the section check reports that
  assert.ok(!runs("[serious] You see, he's a banker. [tense]").has("serious you see he's a"));
  const pay = (narration: string) => [{ section: "doubt", narration: "\"Did you just get scammed?\"" }, { section: "payoff", narration }];
  assert.equal(lecturesViewer(pay("[serious] You see, the number in your app on payday isn't really yours.")), true);
  assert.equal(lecturesViewer(pay("[serious] You see, the fifteen hundred in his roommate's app was never really his. \"You'll see,\" he says.")), false);
  assert.equal(lecturesViewer(pay("[eager] You see, the tanks were seawater under an inch of oil. [steady brisk pace teasing] So, would YOU have caught him, if")), false);
  assert.equal(lecturesViewer(pay("Would you have caught him? Your bank does the same thing.")), true); // only as the last line
  assert.deepEqual(repeats("[playful] Pizza on the card, payday's Friday. Dinner on the card, payday's Friday. Lunch on the card."), ["on the card"]);
  assert.deepEqual(repeats("Your $2,000 lands at six, and by noon rent, the car and your phone have taken $1,690."), []);
});

test("Shorts: a drawing with only greys has no colour", async () => {
  const { hasColour } = await import("./bots/draw.ts");
  assert.equal(hasColour('fill="#2a2a2a" stroke="#ddd" color="#d8d8d8"'), false);
  assert.equal(hasColour('fill="#ffb52e"'), true); // gold
  assert.equal(hasColour('fill="#4ade80"'), true); // cash
  assert.equal(hasColour('fill="#c74"'), true); // short hex copper
});

test("Inworld Shorts: one take unless past the length limit, and a later part starts in the delivery the last one ended in", async () => {
  const { takesOf, lastSteer, dropSounds } = await import("./bots/voice.ts");
  assert.equal(dropSounds("[tense] Then the prize… [gasp] [loud and shocked] ZZZZZ! [scoff]"), "[tense] Then the prize… [loud and shocked] ZZZZZ!"); // sounds read as heavy breathing
  assert.deepEqual(takesOf(["a".repeat(500), "b".repeat(500), "c".repeat(500)]), [[0, 1, 2]]);
  assert.deepEqual(takesOf(["a".repeat(900), "b".repeat(900), "c".repeat(100)]), [[0], [1, 2]]);
  assert.equal(lastSteer("[steady brisk pace hushed] He waits. [loud and shocked] WATER! [gasp] [chuckle]"), "loud and shocked"); // sounds aren't a delivery
  assert.equal(lastSteer("no tags here"), undefined);
});

test("Inworld Shorts: long silent pauses are cut to ElevenLabs' length, a laugh in a pause is kept, and word times follow", async () => {
  const { tightenPauses } = await import("./bots/voice.ts");
  const rate = 100; // 100 samples a second keeps the numbers readable
  const clip = (gap: number) => Int16Array.from({ length: 300 }, (_, i) => (i < 100 || i >= 200 ? 5000 : gap));
  const words = () => [{ word: "a", start: 10, end: 11, scene: 0 }, { word: "b", start: 12, end: 13, scene: 0 }]; // take starts at t = 10
  const w = words();
  const out = tightenPauses(clip(0), w, 10, 0.35, rate);
  assert.equal(out.length, 300 - 65); // the 1 s pause becomes 0.35 s
  assert.ok(Math.abs(w[1].start - 11.35) < 1e-9 && w[0].start === 10);
  const kept = words();
  assert.equal(tightenPauses(clip(3000), kept, 10, 0.35, rate).length, 300); // a chuckle in the gap: nothing cut
  assert.equal(kept[1].start, 12);
});

test("drawing kit: k01 stays clamped with a bare easing, the drawing's camera eases in and stays on the canvas", async () => {
  const { k01, camAt } = await import("../remotion/components/kit.tsx");
  const { Easing } = await import("remotion");
  assert.equal(k01(100, 0, 10, { easing: Easing.out(Easing.quad) }), 1); // extrapolated to ~-80 before
  assert.equal(k01(-5, 0, 10, { easing: Easing.in(Easing.quad) }), 0);
  const keys: [number, number, number, number][] = [[0, 540, 960, 1], [20, 550, 1150, 2]];
  assert.equal(camAt(0, keys), "translate(540 960) scale(1) translate(-540 -960)");
  assert.equal(camAt(40, keys), "translate(540 960) scale(2) translate(-550 -1150)");
  assert.equal(camAt(40, [[0, 0, 0, 2]]), "translate(540 960) scale(2) translate(-270 -480)"); // corner focus kept inside
});

test("drawing kit: a parallax layer drifts and zooms by its depth", async () => {
  const { viewAt } = await import("../remotion/components/kit.tsx");
  const keys: [number, number, number, number][] = [[0, 640, 960, 1.5]]; // trucked 100 px right, zoomed 1.5
  assert.deepEqual(viewAt(0, keys, 1080, 1920, 1), { cx: 640, cy: 960, z: 1.5 });
  assert.deepEqual(viewAt(0, keys, 1080, 1920, 0.5), { cx: 590, cy: 960, z: 1.25 }); // behind: half the move
  assert.deepEqual(viewAt(0, keys, 1080, 1920, 2), { cx: 740, cy: 960, z: 2 }); // in front: twice, may pass the edge
  assert.deepEqual(viewAt(0, keys, 1080, 1920, 0), { cx: 540, cy: 960, z: 1 }); // infinitely far: still
});

test("blackEdges flags a Short still whose set stops short of the top and bottom", async () => {
  const { blackEdges } = await import("./bots/remotion.ts");
  const { spawnSync } = await import("node:child_process");
  const d = mkdtempSync(join(tmpdir(), "edges-"));
  const make = (name: string, vf: string) => {
    spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=0x2a2a2a:s=540x960", "-vf", vf, "-frames:v", "1", "-y", join(d, name)]);
    return join(d, name);
  };
  assert.deepEqual(blackEdges(make("full.jpeg", "null")), []);
  assert.deepEqual(blackEdges(make("boxed.jpeg", "drawbox=0:0:iw:150:black:fill,drawbox=0:ih-100:iw:100:black:fill")), ["top", "bottom"]);
  assert.deepEqual(blackEdges(make("top.jpeg", "drawbox=0:0:iw:150:black:fill")), ["top"]);
});

test("steps videos: the reference reel's formula", async () => {
  const { stepsIssues } = await import("./bots/claude-bots.ts");
  const b = (section: string, narration: string, card?: string) => ({ section, narration, card });
  const good = [
    b("hook", "[steady brisk pace loud and punchy warning] Do NOT buy your first house with your partner. It could be a costly mistake."),
    b("why", "When you buy together, you both use the first-time buyer benefit at once."),
    b("promise", "Instead, turn one first purchase into TWO properties with these three steps.", "1 → 2 · PROPERTIES"),
    b("step", "Step one, buy your first house ALONE.", "STEP 1 · BUY ALONE"),
    b("step", "Use an FHA loan, only 3.5% DOWN.", "3.5% · DOWN FHA LOAN"),
    b("step", "Step two, move out and RENT it.", "STEP 2 · RENT IT"),
    b("step", "Step three, your partner buys the NEXT one.", "STEP 3 · PARTNER BUYS"),
    b("payoff", "At this point, you own TWO properties.", "2 PROPERTIES · 1 PLAN"),
    b("close", "The difference is a PLAN. Follow for more money moves like this."),
  ];
  assert.deepEqual(stepsIssues(good), []); // "3.5%" is allowed here, unlike in the stories
  assert.deepEqual(stepsIssues(good.map((x) => (x.section === "promise" ? { ...x, narration: "Instead, get TWO properties in 3 easy steps." } : x))), []);
  assert.ok(stepsIssues([b("hook", "You buy a house with your partner."), ...good.slice(1)]).some((x) => /Do not/.test(x)));
  assert.ok(stepsIssues([...good.slice(0, 5), good[6], good[5], ...good.slice(7)]).some((x) => /in order/.test(x)));
  assert.ok(stepsIssues(good.map((x, i) => (i === 3 ? { ...x, card: undefined } : x))).some((x) => /STEP 1/.test(x)));
  assert.ok(stepsIssues(good.map((x, i) => (i === 0 ? { ...x, card: "NO · CARD" } : x))).some((x) => /no card/.test(x)));
  assert.ok(stepsIssues(good.slice(0, -1)).some((x) => /Follow for more/.test(x)));
});

test("how to build Shorts: the formula, the world file's checks and its edits", async () => {
  const { howtoIssues, titleLines } = await import("./bots/claude-bots.ts");
  const { applyEdits, checkWorld } = await import("./bots/howto.ts");
  const beat = (section: string, narration: string) => ({ section, narration });
  const rounds = (n: number) => Array.from({ length: n }, () => [beat("problem", "But a thief finds it."), beat("fix", "So you lock it up.")]).flat();
  const good = [beat("hook", "[steady brisk pace loud and punchy] You hide a MILLION dollars in a shoebox."), ...rounds(6), beat("close", "Congratulations. You just built a bank.")];
  assert.deepEqual(howtoIssues(good), []);
  assert.equal(titleLines("How to Build a Bank"), "HOW TO BUILD A BANK");
  assert.equal(titleLines("How to Build a Credit Card Company"), "HOW TO BUILD A\nCREDIT CARD COMPANY");
  assert.equal(howtoIssues([beat("hook", "Have you ever wondered?"), ...good.slice(1)]).length, 1);
  // the credit card hook: 15 words, its "But" came at 4.6 s and lost 21 points by 0:06
  assert.ok(howtoIssues([beat("hook", "You hand a stranger your wallet full of CASH and call it a credit card."), ...good.slice(1)]).some((x) => /second 4/.test(x)));
  assert.deepEqual(howtoIssues([beat("hook", "You stuff a MILLION dollars under your mattress and call it a bank."), ...good.slice(1)]), []);
  assert.ok(howtoIssues([good[0], ...rounds(6).slice(1), good.at(-1)!]).some((x) => /first problem/.test(x)));
  assert.ok(howtoIssues([good[0], ...rounds(4), good.at(-1)!]).some((x) => /5–7/.test(x)));
  // the example the world's writer learns from must itself pass
  assert.deepEqual(checkWorld(readFileSync(join(P.ROOT, "prompts", "howto", "bank.tsx"), "utf8")), []);
  assert.ok(checkWorld("import x from 'y';\nexport default function world(w) { Math.random(); }").length === 2);
  assert.ok(checkWorld('export default function world(w) { w.prop("spaceship", [0, 0, 0]); }')[0].includes("spaceship"));
  const { buildFrames } = await import("./bots/remotion.ts");
  assert.deepEqual(buildFrames([{ start: 0, end: 5 }, { start: 5, end: 10 }, { start: 10, end: 15 }]), [18, 291, 444]); // opening, what earns, the whole build
  const { stepsFrames } = await import("./bots/remotion.ts");
  const steps = [{ start: 0, end: 5 }, { start: 5, end: 10 }, { start: 10, end: 15, card: "+77% · EVERY MONTH" }, { start: 15, end: 20, card: "STEP 1 · CHECK" }, { start: 20, end: 25, card: "124% · OF FULL" }];
  assert.deepEqual(stepsFrames(steps), [9.25, 14.25, 24.25].map((s) => Math.round(s * 30))); // the why, +77%, 124%
  assert.deepEqual(applyEdits("a b b $& c", [{ old: "a", new: "$&x" }, { old: "b", new: "z" }]), { code: "$&x b b $& c", missed: ["b"] });
});

test("how to build worlds play the same at any frame, in any order", async () => {
  const { makeWorld } = await import("../remotion/worldkit.ts");
  const w = makeWorld({ scenes: [{ start: 0, end: 2 }, { start: 2, end: 6 }], words: [{ word: "safe.", start: 1, scene: 0 }, { word: "Out", start: 3, scene: 1 }] });
  const { api } = w;
  assert.equal(api.at(1, "SAFE"), 30);
  assert.throws(() => api.at(2, "safe"), /scene 2 has no word "safe".*Out/);
  const safe = api.box([1, 1, 1], [0, 0, 0], new api.THREE.MeshBasicMaterial());
  api.drop(safe, api.at(1, "safe"), { dust: false, sound: "safe_slam" });
  api.move(safe, 90, 100, [5, 0, 0]);
  api.hide(safe, 150);
  api.cam(0, safe, {});
  w.ready();
  const at = (f: number) => (w.pose(f), [safe.visible, Math.round(safe.position.x * 100) / 100, Math.round(safe.position.y * 100) / 100]);
  assert.deepEqual(at(160)[0], false);
  assert.deepEqual(at(5)[0], false); // not there before it drops
  assert.deepEqual(at(30), [true, 0, 0]); // lands on its word
  assert.deepEqual(at(120), [true, 5, 0]);
  assert.deepEqual(at(30), [true, 0, 0]); // and back again
  assert.deepEqual(w.soundsByScene()[0], [{ id: "safe_slam", f: 30, vol: 0.5 }]);
});

test("how to build videos: the ground opens only under an underground camera, and looks, openings and places change", async () => {
  const { makeWorld } = await import("../remotion/worldkit.ts");
  const w = makeWorld({ scenes: [{ start: 0, end: 10 }], words: [] });
  const { api } = w;
  const plain = new api.THREE.MeshBasicMaterial();
  const shelf = api.box([1, 1, 1], [0, 0, 0], plain);
  const vault = api.box([1, 1, 1], [0, -3, 0], plain);
  const front = w.kit.runOn(-5, 5, 0, plain);
  api.cam(0, [0, 1, 0], { size: 4 }); // a big box round a point above the ground doesn't count as underground
  api.cam(60, [shelf, vault], { dur: 20 });
  api.cam(150, shelf, { dur: 20 });
  w.ready();
  const seen = (f: number) => (w.pose(f), [front.visible, front.position.z > 0]);
  assert.deepEqual(seen(30), [true, false]);
  assert.deepEqual(seen(70), [true, true]); // sliding away
  assert.deepEqual(seen(100), [false, true]);
  assert.deepEqual(seen(200), [true, false]); // closed again
  const { looksAt } = await import("./howto-looks.ts");
  for (let n = 0; n < 20; n++) for (const k of ["you", "villain", "opening", "setting"] as const) assert.notDeepEqual(looksAt(n)[k], looksAt(n + 1)[k]);
  // Steps videos: no place or opening comes back until every other one has had its turn.
  const { stepsLooksAt, STEPS_PLACES, STEPS_OPENINGS } = await import("./howto-looks.ts");
  const made: ReturnType<typeof stepsLooksAt>[] = [];
  for (let n = 0; n < 12; n++) made.push(stepsLooksAt(n, made));
  const lastFew = (k: "setting" | "opening", size: number) => made.slice(-size).map((l) => JSON.stringify(l[k]));
  assert.equal(new Set(lastFew("setting", STEPS_PLACES.length)).size, STEPS_PLACES.length);
  assert.equal(new Set(lastFew("opening", STEPS_OPENINGS.length)).size, STEPS_OPENINGS.length);
  assert.notEqual(stepsLooksAt(0, [{ ...made[0], setting: "suburb" }]).setting, "suburb");
  const { placeIssues } = await import("./bots/claude-bots.ts");
  const at = (...p: string[]) => placeIssues([...p, "all"].map((place) => ({ place })));
  assert.deepEqual(at("kitchen", "Kitchen", "street", "bank", "shop", "home", "shop"), []);
  assert.match(at("kitchen", "ski lift", "street", "bank", "shop", "home").join(), /hook's place \("kitchen"\)/);
  assert.ok(at("shop", "shop", "shop", "shop", "home", "bank").length >= 3);
  const { greedyIssue, withLooks } = await import("./bots/howto.ts");
  assert.equal(greedyIssue('mood: "greedy"'), "");
  assert.match(greedyIssue('"greedy" "greedy"'), /2 times/);
  assert.match(withLooks("export default function world(w) {\n  w.ground({});\n}", looksAt(0)), /^export default function world\(w\) \{\n  w\.cast\(/);
  assert.match(withLooks("export default function world(w) {\n  w.ground({});\n}", looksAt(0)), /\n  w\.setting\("desert"\);[^\n]*\n  w\.ground/);
});

test("how to build worlds: a glowing thing lights the place, and only while it is there", async () => {
  const { makeWorld } = await import("../remotion/worldkit.ts");
  const w = makeWorld({ scenes: [{ start: 0, end: 4 }], words: [] });
  const pile = w.api.box([1, 1, 1], [3, 0, 0], w.api.glowMat("gold"));
  w.api.hide(pile, 60);
  w.api.cam(0, [3, 0.5, 0]);
  w.ready();
  const cam = new w.api.THREE.PerspectiveCamera();
  const lit = (f: number) => {
    w.pose(f);
    w.light(f, w.placeCam(cam, f).view);
    const on: number[] = [];
    w.root.traverse((o) => void (o instanceof w.api.THREE.PointLight && o.intensity > 0 && on.push(Math.round(o.position.x))));
    return on;
  };
  assert.deepEqual(lit(0), [3]);
  assert.deepEqual(lit(70), []);
  assert.throws(() => w.api.glowMat("orange" as never), /no light colour "orange"/);
});

test("how to build people: what they hold stays in their hands, and every frame is the same in any order", async () => {
  const { makeWorld } = await import("../remotion/worldkit.ts");
  const w = makeWorld({ scenes: [{ start: 0, end: 4 }], words: [] });
  const { api } = w;
  const man = api.person({ at: [0, 0, 0], face: "right", who: "villain", mood: "laugh" });
  const cash = api.box([0.3, 0.1, 0.2], [9, 9, 9], new api.THREE.MeshBasicMaterial());
  api.hold(man, cash, 10, 100);
  api.walk(man, 20, 60, [4, 0, 0]);
  api.hide(man, 80);
  api.cam(0, [0, 1, 0]);
  w.ready();
  const cam = new api.THREE.PerspectiveCamera();
  const at = (f: number) => (w.pose(f), w.placeCam(cam, f), w.aim(cam, f, 1920), [cash.visible, ...cash.position.toArray().map((v) => Math.round(v * 100) / 100)]);
  const [x, y] = [at(70)[1] as number, at(70)[2] as number];
  assert.ok(x > 4.2 && x < 4.8 && y > 0.5 && y < 1, `held at ${x}, ${y}`); // in front of him, at his chest
  const mid = at(40);
  assert.deepEqual(at(5).slice(1), [9, 9, 9]);
  assert.deepEqual(at(40), mid);
  assert.equal(at(90)[0], false); // gone with him
  assert.throws(() => api.person({ at: [0, 0, 0], who: "cousin" }), /no who "cousin"; there are you, villain/);
  assert.throws(() => api.act(man, 0, 10, "dance"), /no pose "dance"/);
  assert.throws(() => api.mood(man, 0, "bored"), /no mood "bored"/);
});

test("Dramas: the script's rules, the example world, the captions", async () => {
  const { dramaIssues } = await import("./bots/claude-bots.ts");
  const { checkWorld } = await import("./bots/howto.ts");
  const { phrasesOf } = await import("../remotion/phrases.ts");
  const refrain = "I'm already full, son";
  const beat = (narration: string, silence?: number) => ({ narration, silence });
  const good = [beat("In this town, I laughed at my mother."), beat("I'm already full, son."), beat("I'm already full, son."), beat("I'm already full, son.", 4)];
  assert.deepEqual(dramaIssues({ beats: good, refrain }), []);
  assert.ok(dramaIssues({ beats: good }).some((x) => /give the refrain/.test(x)));
  assert.ok(dramaIssues({ beats: good.slice(0, 3), refrain }).some((x) => /said 2 times/.test(x)));
  assert.ok(dramaIssues({ beats: good.map((b) => beat(b.narration)), refrain }).some((x) => /silence/.test(x)));
  assert.ok(dramaIssues({ beats: [beat("In this town, I laughed at Nanay."), ...good.slice(1)], refrain }).some((x) => /found: nanay/.test(x)));
  assert.ok(dramaIssues({ beats: [beat("For fifteen years, I laughed at my mother."), ...good.slice(1)], refrain }).some((x) => /In this town/.test(x)));
  assert.ok(dramaIssues({ beats: [...good, beat("Then I went home."), beat("The end.")], refrain }).some((x) => /last two beats/.test(x)));
  // the example the world's writer learns from must itself pass; a made-up thing must not
  assert.deepEqual(checkWorld(readFileSync(join(P.ROOT, "prompts", "drama", "busog.tsx"), "utf8"), "drama"), []);
  assert.ok(checkWorld('export default function world(w) { w.prop("spaceship", [0, 0, 0]); }', "drama").some((x) => x.includes("spaceship")));
  const said = (line: string, scene: number) => line.split(" ").map((word, i) => ({ word, scene, start: scene * 10 + i, end: scene * 10 + i + 0.9 }));
  const got = phrasesOf([...said("She always put the chicken leg on my plate.", 0), ...said("She just smiled. “I'm already full, son.” Yes", 1)], refrain);
  assert.deepEqual(got.map((p) => p.text), ["She always put the", "chicken leg on my plate.", "She just smiled.", "I'm already full, son.", "Yes"]); // no word left alone
  assert.deepEqual(got.map((p) => p.refrain), [false, false, false, true, false]);
});

test("Pinoy drama worlds play the same at any frame, and the roof is gone only under a camera above it", async () => {
  const { makeDrama } = await import("../remotion/drama.ts");
  const w = makeDrama({ scenes: [{ start: 0, end: 4 }], words: [{ word: "Kain", start: 1, scene: 0 }] });
  const { api } = w;
  const home = api.place("kusina");
  const leg = api.prop("manok", [0, 0.6, 0], { parent: home });
  api.move(leg, 30, 60, [0.3, 0.6, 0]);
  api.cam(0, api.spot(home, 0, 0.9, 0), { cut: true, size: 1.5, yaw: 0, pitch: 10 });
  api.cam(90, leg, { cut: true, yaw: 0, pitch: 60, fill: 0.2 });
  w.ready();
  const hidden = (f: number) => { w.pose(f); let n = 0; home.traverse((o) => void (o.visible || n++)); return n; };
  const x = (f: number) => (w.pose(f), Math.round(leg.position.x * 100) / 100);
  assert.deepEqual([x(0), x(100), x(0)], [0, 0.3, 0]);
  assert.deepEqual([hidden(10), hidden(100), hidden(10)], [0, 1, 0]);
  assert.throws(() => api.place("buwan" as never));
});

test("dramas: someone walking through the kitchen table is caught, someone beside it is not", async () => {
  const THREE = await import("three");
  const { makeDrama } = await import("../remotion/drama.ts");
  const w = makeDrama({ scenes: [{ start: 0, end: 4 }], words: [{ word: "Kain", start: 1, scene: 0 }] });
  const { api } = w;
  const home = api.place("kusina");
  const dad = api.actor({ at: [-1.6, 0, 0], parent: home });
  api.actor({ at: [0, 0, 1.3], parent: home, age: "kid" });
  api.walk(dad, 10, 80, [1.6, 0, 0]);
  api.cam(0, api.spot(home, 0, 0.9, 0), { cut: true, size: 3, yaw: 0, pitch: 10 });
  w.ready();
  const hits = w.check(new THREE.PerspectiveCamera(40, 9 / 16, 0.05, 400)).filter((x) => /walks through|stands inside/.test(x));
  assert.ok(hits.some((x) => /adult .* walks through/.test(x)), hits.join("\n"));
  assert.ok(!hits.some((x) => /the kid/.test(x)), hits.join("\n"));
});

test("dramas: every acting row must be staged as a w.mood on its word", async () => {
  const { actingIssues } = await import("./bots/howto.ts");
  const plan = { cast: [{ id: "dad", who: "the dad" }, { id: "boy", who: "the boy" }], rows: [{ scene: 1, word: "laughed", who: "dad", feeling: "laugh", action: "laughs", camera: "dad" }, { scene: 2, word: "Nobody", who: "boy", feeling: "smug", action: "folds arms", camera: "boy" }] };
  const code = 'w.mood(dadKitchen, w.at(1, "Laughed,") - 2, "laugh"); w.mood(boy, w.at(2, "nobody"), "angry");';
  const missed = actingIssues(code, plan);
  assert.equal(missed.length, 1);
  assert.match(missed[0], /scene 2, on "Nobody": boy is smug/);
});

test("acting plans: one feeling can't fill the video, and nobody wears the same face twice in a row", async () => {
  const { actingSchema } = await import("./bots/howto.ts");
  const v = { scenes: [{}, {}], words: ["Do", "not", "pay", "the", "bill", "now", "it", "costs", "you", "more"].map((word, i) => ({ scene: i < 5 ? 0 : 1, word, start: i })) } as never;
  const row = (word: string, who: string, feeling: string, scene = 1) => ({ scene, word, who, feeling, action: "looks", camera: "close" });
  const cast = [{ id: "you", who: "you" }, { id: "villain", who: "your partner" }];
  const same = actingSchema(v).safeParse({ cast, rows: ["Do", "not", "pay", "the", "bill", "now", "it", "costs", "you", "more"].map((w, i) => row(w, i % 2 ? "villain" : "you", "happy", i < 5 ? 1 : 2)) });
  const said = same.success ? "" : same.error.issues.map((i) => i.message).join("\n");
  assert.match(said, /"happy" is used 10 times; at most 3/);
  assert.match(said, /only 1 different feelings; use at least 2/);
  assert.match(said, /you is happy twice in a row/);
  const mixed = actingSchema(v).safeParse({ cast, rows: [row("Do", "you", "shock"), row("not", "villain", "nervous"), row("pay", "you", "sad"), row("now", "villain", "smile", 2), row("costs", "you", "happy", 2)] });
  assert.ok(mixed.success, mixed.success ? "" : mixed.error.issues.map((i) => i.message).join("\n"));
});

test("barangay episodes: the hook opens \"In our barangay,\", is short, and no Tagalog the English voice says wrong", async () => {
  const { barangayIssues } = await import("./bots/claude-bots.ts");
  const ok = barangayIssues({ beats: [{ narration: "In our barangay, one thing gets every neighbor out of the house. A brownout!" }, { narration: "Ben woke up. Grandma Pacing watched from her window. Captain Ramon grabbed his megaphone." }] });
  assert.deepEqual(ok, []);
  const bad = barangayIssues({ beats: [{ narration: "Every night in the barangay, something happens that no one expects and everyone talks about until the next morning comes, and then the whole street is awake again." }, { narration: "Aling Nena told Kapitan, \"Opo.\" [laughs]" }] });
  assert.ok(bad.some((x) => x.includes('"In our barangay,"')));
  assert.ok(bad.some((x) => x.includes("cut it to")));
  assert.ok(bad.some((x) => x.includes("aling") && x.includes("kapitan") && x.includes("opo")));
  assert.ok(bad.some((x) => x.includes("[voice directions]")));
});

test("lip sync: the mouth is shut between words and opens once per syllable while a word is said", async () => {
  const { mouthAt } = await import("../remotion/drama.ts");
  const span = { f0: 0, v: [{ word: "Sir,", start: 0, end: 0.42 }, { word: "hundred", start: 0.84, end: 1.44 }] };
  assert.equal(mouthAt(span, 18), 0); // 0.6 s: the pause after "Sir,"
  assert.equal(mouthAt(span, 6), 1); // the middle of "Sir,"
  assert.equal(mouthAt(span, 34), 0.25); // between the two syllables of "hundred"
  assert.ok(mouthAt(span, 30) >= 0.75 && mouthAt(span, 39) >= 0.75); // each syllable opens it
});

test("script length counts numbers as spoken", async () => {
  const { spokenWords } = await import("./schemas.ts");
  assert.equal(spokenWords("[loud] A $2,480 check, 124% of full, 3.5% down at 62."), 1 + 6 + 1 + 5 + 1 + 1 + 4 + 1 + 1 + 2); // a, $2,480, check, 124%, of, full, 3.5%, down, at, 62
  assert.equal(spokenWords("Do NOT wait."), 3);
});
