import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Job } from "../office.ts";
import { pickLooks, settingSay } from "../howto-looks.ts";
import { ROOT, dir, isHowto, isShort, isStory, isToon, isWorld, list, listArchived, load, readJson, writeJson, type State } from "../project.ts";
import { BARANGAY_SECTIONS, BarangayScript, STEPS_SECTIONS, BLENDER_SECTIONS, BlenderScenes, BlenderScript, EXPLAINED_SECTIONS, SHORT_SECTIONS, STORY_SECTIONS, ExplainedScript, ShortScript, StoryScript, HowtoScript, StepsScript, DramaScript, DRAMA_SECTIONS, FactCheck, HISTORY, Pitch, Research, LABELED, LongScript, SECTIONS, Script, Scenes, chaptersOf, type Scene } from "../schemas.ts";
import { OPUS, SONNET, runClaude } from "../claude.ts";
import { rand, seedOf } from "../../remotion/mono.ts";

// prompts/script-mono.md (layout) wins over script.md; review.md has no variant.
export function fill(name: string, vars: Record<string, string>, note?: string, ...variants: string[]): string {
  const vals = { ...vars, note: note ? `\nYou were sent this back with a note. Address it:\n${note}\n` : "" };
  const file = [...variants.map((v) => join(ROOT, "prompts", `${name}-${v}.md`)), join(ROOT, "prompts", `${name}.md`)].find((f) => existsSync(f))!;
  return readFileSync(file, "utf8").replace(/\{\{(\w+)\}\}/g, (_, k) => vals[k as keyof typeof vals] ?? "");
}

// Prompt variants to try, in order: "built" videos are calm explainers too, so they fall back to the explained prompts.
const variantsOf = (s: State) => (s.layout === "mono" ? [s.layout] : [s.layout, "explained"]);

// How a "built" video is told; consecutive videos never share one, so the series never runs on one template.
export const BUILT_ANGLES = [
  "THE PROBLEM FIRST: open on the impossible-sounding problem the builders faced, then solve it one obstacle at a time.",
  "FOLLOW ONE PIECE: follow a single stone, beam or part from where it started to where it ended up.",
  "BY THE NUMBERS: three or four striking numbers are the spine; each one is explained, never just listed.",
  "MYTH VS EVIDENCE: start with the popular myth, then show what the evidence actually says and how we know.",
  "THE FOREMAN: walk the viewer through the build as if they were in charge on site, step by step, day by day.",
  "THE CLUE: start from one surviving clue (a mark, a tool, a ruin, a text) and reason outward from it.",
  "WHAT WENT WRONG: the failures, collapses and fixes that taught the builders how to do it.",
  "THEN AND NOW: how it was done then, set against how we would do the same job today.",
] as const;

// The frame a shouted speech is built around; consecutive videos never share one.
export const ANGLES = [
  "COUNTDOWN: the speech counts down from ten to the second they move. Numbers are the spine.",
  "FUTURE SELF: the viewer, ten years older and furious, yelling back through time at today's version.",
  "ROUND 12: they're on the ropes, the fight is almost lost, and you're the corner screaming at them.",
  "THE RECEIPT: read back what today cost them, item by item, like a bill that's come due.",
  "INTERROGATION: rapid-fire questions, each one slammed shut with a two-word answer.",
  "THE RACE: someone their exact age, with their exact start, is already running. Call it like a race commentator.",
  "THE ALARM: the speech IS the alarm that won't stop ringing until they're on their feet.",
  "COUNTED OUT: everyone already bet against them. This is the comeback, told before it happens.",
  "LAST CALL: the door is closing tonight. Every line makes the clock louder.",
  "WAR ROOM: a general giving orders the night before the battle. Short. Tactical. No feelings.",
] as const;

// Projects of the same style before this one, oldest first, that already have a file.
const pastMono = (s: State, file: string) => list().filter((p) => p.id !== s.id && p.layout === s.layout && p.created_at <= s.created_at && existsSync(dir(p.id, file)));
const lines = (s: Script) => s.beats.flatMap((b) => b.narration.split(/(?<=[.!?])\s+/)).filter((l) => l.split(/\s+/).length >= 3);
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean);
// Every 5-word run in a text (the unit a copied line shows up as).
export const runs = (t: string) => {
  const w = norm(t.replace(/\[[^\]]*\]/g, " ")); // [tags] aren't spoken, so they never make a run
  return new Set(w.slice(0, -4).map((_, i) => w.slice(i, i + 5).join(" ")));
};

// The speech's wave is complete and in order, ending on its last section (never stopping at its loudest point).
export function fullWave(secs: (string | undefined)[], all: readonly string[] = SECTIONS): boolean {
  const order = secs.map((y) => all.indexOf(y as never));
  return order.every((o, k) => o >= 0 && (!k || o >= order[k - 1])) && all.every((y) => secs.includes(y)) && secs.at(-1) === all.at(-1);
}

// Words and phrases that make a Short sound machine-written (user: "make the words simple, no AI slop words").
export const SLOP = ["delve", "tapestry", "landscape", "navigate", "realm", "journey", "unlock", "unleash", "leverage", "harness", "elevate", "embark", "foster", "empower", "seamless", "robust", "crucial", "pivotal", "vital", "intricate", "myriad", "plethora", "testament", "beacon", "symphony", "vibrant", "bustling", "nestled", "ever-evolving", "game-changer", "transformative", "quietly", "silently", "in today's world", "it's important to note", "let's dive in", "here's the kicker", "buckle up", "the truth is", "little did you know"];
// The banned words a narration uses (whole words, any ending: "navigates", "unlocked"), and "not just …, but" lines.
export function sloppy(text: string): string[] {
  const t = text.replace(/\[[^\]]*\]/g, " ").toLowerCase().replace(/[’‘]/g, "'"); // [tags] are voice direction
  const hits = SLOP.filter((w) => new RegExp(`\\b${w.replace(/-/g, "[- ]")}(s|es|ed|d|ing|ly)?\\b`).test(t));
  // A Short is a story, not a report: no research talk and no "the X effect: …" definitions.
  const report = [/\bresearch(ers?)?\b/, /\bstud(y|ies)\b/, /\bsurveys?\b/, /\bexperts?\b/, /\baccording to\b/, /\bdata\b/, /\b\w+ effect\b/, /\d+(\.\d+)?\s?(%|percent)/].flatMap((r) => (r.test(t) ? [t.match(r)![0]] : []));
  // Colons and semicolons mid-story read like a report ("the payday effect: you…"); the loop may end on "remember:".
  const punct = /[;]|:(?!\s*$)/.test(t.trim()) ? ["a colon or semicolon mid-story"] : [];
  return [...hits, ...(/\bnot just\b[^.!?]*\bbut\b/.test(t) ? ["not just …, but"] : []), ...report, ...punct];
}

// Voice directions that make the Inworld voice drop to a mumble or a whisper, ~10 dB under the music (user, 2026-12-04:
// "dont make it low voice"). Suspense, curious and tense made it fade to a whisper at phrase ends (2026-12-08). Returns the offending [tags].
const QUIET = /\b(low|lower|deep|deeper|hushed|quiet|quietly|soft|softly|whisper\w*|murmur\w*|mumbl\w*|breath|serious|heavy|grave|dry|flat|deadpan|calm|bored|lazy|drawl|sly|somber|sombre|suspense\w*|curious|tense|mysterious)\b/;
export function quietTags(text: string): string[] {
  return (text.match(/\[[^\]]*\]/g) ?? []).filter((t) => QUIET.test(t.toLowerCase()));
}

// Three-word runs a narration says three or more times: a story that repeats itself instead of moving on.
export function repeats(text: string): string[] {
  const w = norm(text.replace(/\[[^\]]*\]/g, " "));
  const seen = new Map<string, number>();
  for (let i = 0; i + 3 <= w.length; i++) seen.set(w.slice(i, i + 3).join(" "), (seen.get(w.slice(i, i + 3).join(" ")) ?? 0) + 1);
  return [...seen].filter(([, n]) => n >= 3).map(([k]) => k);
}

// A Short's first beat, in spoken words: the oil Short's 15-word hook kept 72.9% from swiping (YouTube, 2026-12-04).
const HOOK_MAX_WORDS = 15;
// The turn (the payoff's first beat) by ~30 s at ~3.4 words/s: brand-new viewers left the oil Short at 32 s, before its
// turn at 35–40 s, and YouTube advised moving it to 25–30 s (2026-12-04).
export const TWIST_BY_WORDS = 125; // ~40 s at ~3.15 words/s: 155–180-word Shorts (45–60 s for Facebook) need ~125 words before the turn (was 85)
export const spoken = (t: string) => t.replace(/\[[^\]]*\]/g, " ").split(/\s+/).filter(Boolean).length;
// Spoken words before the first payoff beat.
export const twistAt = (beats: { section?: string; narration: string }[]) => spoken(beats.slice(0, Math.max(0, beats.findIndex((b) => b.section === "payoff"))).map((b) => b.narration).join(" "));

// A story Short's reveal stays about its characters: "you"/"your" in the payoff (besides "You see" and quoted speech)
// is the narrator turning to lecture the viewer.
export function lecturesViewer(beats: { section?: string; narration: string }[]): boolean {
  const payoff = beats.filter((b) => b.section === "payoff").map((b) => b.narration).join(" ");
  // The closing would-you question that loops into the hook ("So, would YOU have caught him, if") is allowed.
  const said = payoff.replace(/\[[^\]]*\]/g, " ").replace(/"[^"]*"|“[^”]*”/g, " ").replace(/\byou see\b/gi, " ").trim().replace(/\b(would|could) you\b[^.!?]*\??$/i, " ");
  return /\byou(r|'re|'ll|'ve)?\b/i.test(said);
}

// Line 2 plays at 4–8 s, when Facebook viewers decide to stay: copper's "eighty-three tons … THREE billion" held 85% at 5 s,
// wine's number-free "the rarest old French wine" fell to 76% (2026-12-05). True when a stakes line has no amount or quantity.
// Both Facebook curves (2026-12-05) lost the most viewers at 0:04, when line 2 opened on "You SEE,": two empty words right
// after the hook had finished its thought. "You see" is kept for the payoff's reveal.
export const seeFirst = (t: string) => /^\W*you see\b/i.test(t.replace(/\[[^\]]*\]/g, " ").trim());
// Spoken words after the payoff's first beat (the turn): both curves stayed flat until the bust, then bled for 10–18 s.
export const AFTER_TURN_MAX = 30; // ~11 s; copper had 63, wine 58; chocolate (39) lost ~15 points after its reveal
export const afterTurn = (beats: { section?: string; narration: string }[]) => {
  const i = beats.findIndex((b) => b.section === "payoff");
  return i < 0 ? 0 : spoken(beats.slice(i + 1).map((b) => b.narration).join(" "));
};
export const noScale = (t: string) => !/\d{2,}|\d\s?(k|m|bn?)\b|\b(dozens?|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|trillions?|tons?)\b/i.test(t.replace(/\[[^\]]*\]/g, " "));

const NUM: Record<string, number> = Object.fromEntries([
  ..."a one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").map((w, i) => [w, i || 1]),
  ..."twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((w, i) => [w, 20 + 10 * i]),
  ["an", 1],
]);
const SCALE: Record<string, number> = { thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, billion: 1e9, bn: 1e9, b: 1e9, trillion: 1e12 };
// The number spoken right before a money word ("thirty-six million", "half a MILLION", "4.2 m"), or 0.
const spokenNumber = (run: string[]) => {
  let total = 0, cur = 0;
  run.forEach((w, i) => {
    if (w === "half") cur += 0.5;
    else if ((w === "a" || w === "an") && run[i - 1] === "half") return;
    else if (/^\d/.test(w)) cur += parseFloat(w);
    else if (w === "hundred") cur = (cur || 1) * 100;
    else if (SCALE[w]) { total += (cur || 1) * SCALE[w]; cur = 0; }
    else cur += NUM[w];
  });
  return total + cur;
};
// The largest amount of money a line says (dollars, pounds, euros, cents), in whole units; 0 when it names none.
export const topMoney = (t: string) => {
  const words = t.replace(/\[[^\]]*\]/g, " ").toLowerCase().replace(/(\d),(\d)/g, "$1$2")
    .replace(/[$£€]\s?(\d[\d.]*)\s?(k|m|bn?|thousand|million|billion|trillion)?\b/g, (_, n, s) => ` ${n} ${s ?? ""} dollars `)
    .split(/[^a-z0-9.]+/).map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean);
  let top = 0;
  words.forEach((w, i) => {
    if (!/^(dollars?|pounds?|euros?|bucks|cents?)$/.test(w)) return;
    let j = i;
    while (j > 0 && (/^\d/.test(words[j - 1]) || words[j - 1] in NUM || words[j - 1] in SCALE || words[j - 1] === "half" || words[j - 1] === "hundred")) j--;
    top = Math.max(top, spokenNumber(words.slice(j, i)) / (w.startsWith("cent") ? 100 : 1));
  });
  return top;
};
// Line 2 split the hook's total into a smaller per-item amount: diamonds' hook said four million pounds, line 2 "Each stone is
// worth half a MILLION pounds", and it lost 39% of viewers at 0:03–0:06 against gold's 14% (Facebook, 2026-12-08).
export const shrinksMoney = (hook: string, line2: string) => {
  const [h, l] = [topMoney(hook), topMoney(line2)];
  return h > 0 && l > 0 && l < h;
};

// Openers viewers have learned to swipe past (swipe-ratio guide, 2026-12-03): the hook names who did it by what they are.
// The caption question reads as AI when it's a formatted debate prompt (user, 2026-12-09: "too AI"): a colon or dash
// setting up two sides, "Who's more to blame", "Be honest", or longer than a quick comment.
export const botCaption = (t: string) => /[:—–]|who'?s more to blame|be honest|\bor the\b.*\bwho\b/i.test(t) || t.trim().split(/\s+/).length > 14;
export const genericHook = (t: string) => /^\W*(he|she|they|this (guy|man|woman|dude)|bro|you won'?t believe|imagine|what if|isn'?t it crazy)\b/i.test(t.replace(/\[[^\]]*\]/g, " ").trim());

// Made-up stories must sound like a real news case (user, 2026-12-09): the over-the-top ones ("every account on Earth",
// a shotgun into a mountain) got 0 shares, and a gun in frame one kept 25.5% past 3 s against chocolate foil's 57%.
export const cartoonish = (t: string) => /\b(on earth|in the world|trillions?|whole (train|town|city|country|ship|planet|mountain)s?|every (account|bank|person|card|home|house)s?)\b/i.test(t.replace(/\[[^\]]*\]/g, " "));
export const weapon = (t: string) => /\b(shot ?guns?|shotgunned|guns?|rifles?|pistols?|revolvers?|bullets?|cannons?)\b/i.test(t);

// The "how to build" formula, measured on the user's three reference videos (2026-12-10): open on "You" doing one simple thing,
// break it within ~5 s, then a problem ("But …") and its fix ("So you …") every 6–10 s, and "Congratulations. You just …".
export const HOWTO_HOOK_WORDS = 14; // ~4 s: the 13- and 14-word hooks (bank, ATM) kept ~90% at 0:06, the 15-word ones 77–84% (Facebook, 2026-12-11)
// Seven of the payday loan's 14 steps stood at one counter and the user saw "the scenes are repeating" (2026-12-11).
export function placeIssues(beats: { place?: string }[]): string[] {
  const at = beats.slice(0, -1).map((b) => b.place?.trim().toLowerCase() ?? ""); // the last picture shows everything
  if (at.some((p) => !p)) return ["give every beat its place, a few words, the same words each time the video is back there"];
  const count = new Map<string, number>();
  for (const p of at) count.set(p, (count.get(p) ?? 0) + 1);
  const out = [...count].filter(([, n]) => n > 3).map(([p, n]) => `${n} beats happen at "${p}"; at most 3 may, so move the others somewhere new`);
  if (count.size < 5) out.push(`the video has only ${count.size} places; use at least 5 that look nothing alike`);
  if (at.some((p, i) => i > 1 && p === at[i - 1] && p === at[i - 2])) out.push("three beats in a row are in the same place; go somewhere else by the third");
  // Burger and loan shark cut to a new place for the first "But" at 3.8 s and lost ~30% there; diamond stayed and lost ~12% (Facebook, 2026-12-17).
  if (at.length > 1 && at[1] !== at[0]) out.push(`the second beat happens in the hook's place ("${at[0]}") with the hook's object; move somewhere new from the third beat`);
  return out;
}
export function howtoIssues(beats: { section?: string; narration: string }[]): string[] {
  const said = (t: string) => t.replace(/\[[^\]]*\]/g, " ").trim();
  const out: string[] = [];
  const [first, last] = [beats[0], beats.at(-1)];
  if (first?.section !== "hook" || !/^you\b/i.test(said(first.narration))) out.push('the first beat is the hook and starts with "You" doing one simple thing with an everyday object');
  if (first && spoken(first.narration) > HOWTO_HOOK_WORDS) out.push(`the hook is ${spoken(first.narration)} words; cut it to ${HOWTO_HOOK_WORDS} or fewer, so the first problem lands by second 4`);
  if (last?.section !== "close" || !/^congratulations\b/i.test(said(last.narration))) out.push('the last beat is the close and starts with "Congratulations."');
  const mid = beats.slice(1, -1);
  if (mid[0]?.section !== "problem") out.push("the second beat must be the first problem");
  mid.forEach((b, i) => {
    if (b.section === mid[i - 1]?.section) out.push(`beats ${i + 1} and ${i + 2} are both "${b.section}"; problems and fixes take turns`);
    if (b.section === "problem" && !/^but\b/i.test(said(b.narration))) out.push(`beat ${i + 2} is a problem, so it starts with "But"`);
    if (b.section === "fix" && !/^so you\b/i.test(said(b.narration))) out.push(`beat ${i + 2} is a fix, so it starts with "So you"`);
    if (b.section !== "problem" && b.section !== "fix") out.push(`beat ${i + 2} must be a problem or a fix`);
  });
  if (mid.at(-1)?.section === "problem") out.push("the last problem needs its fix before the close");
  const fixes = mid.filter((b) => b.section === "fix").length;
  if (fixes < 5 || fixes > 7) out.push(`write 5–7 problems, each with its fix, not ${fixes}`);
  return [...out, ...(sloppy(beats.map((b) => b.narration).join(" ")).length ? [`use plain everyday words instead of: ${sloppy(beats.map((b) => b.narration).join(" ")).join(", ")}`] : []), ...(quietTags(beats.map((b) => b.narration).join(" ")).length ? ["voice directions must be loud and lively, never low or quiet"] : [])];
}

// The steps formula (2026-12-16), from the reel the user gave (2.6M views): "Do not …", why, "these five steps", "Step one, …"
// in order, the payoff, "Follow for more". Percentages are allowed here: real program numbers are the point ("3.5% down").
export const STEPS_HOOK_WORDS = 16; // the reference: 15 words in 5 s
const COUNT = ["one", "two", "three", "four", "five"];
export function stepsIssues(beats: { section?: string; narration: string; card?: string }[]): string[] {
  const said = (t: string) => t.replace(/\[[^\]]*\]/g, " ").trim();
  const out: string[] = [];
  const [first, last] = [beats[0], beats.at(-1)];
  if (first?.section !== "hook" || !/^(do not|don't|never)\b/i.test(said(first.narration))) out.push('the first beat is the hook and starts with "Do not" (or "Never")');
  if (first && spoken(first.narration) > STEPS_HOOK_WORDS) out.push(`the hook is ${spoken(first.narration)} words; cut it to ${STEPS_HOOK_WORDS} or fewer`);
  const promise = beats.find((b) => b.section === "promise");
  // also "5 steps" / "five easy steps": the writer failed twice on the exact wording (2026-12-16)
  const m = said(promise?.narration ?? "").match(/\b(3|4|5|three|four|five)(?: \w+)? steps\b/i)?.[1].toLowerCase() ?? "";
  const n = /\d/.test(m) ? Number(m) : COUNT.indexOf(m) + 1;
  if (!n) out.push('the promise beat says "with these five steps" (or three or four, as a word)');
  const starts = beats.flatMap((b) => {
    const k = said(b.narration).match(/^step (one|two|three|four|five)\b/i)?.[1].toLowerCase();
    return k ? [{ k: COUNT.indexOf(k) + 1, b }] : [];
  });
  if (n && starts.map((x) => x.k).join() !== COUNT.slice(0, n).map((_, i) => i + 1).join()) out.push(`each step opens its own beat, "Step one, …" to "Step ${COUNT[n - 1]}, …", once each and in order`);
  for (const { k, b } of starts) if (!b.card?.toUpperCase().startsWith(`STEP ${k}`)) out.push(`the "Step ${COUNT[k - 1]}" beat needs the card "STEP ${k} · <its action>"`);
  if (last?.section !== "close" || !/\bfollow for more\b/i.test(said(last.narration))) out.push('the last beat is the close and ends "Follow for more money moves like this."');
  const bare = beats.filter((b) => b.card && ["hook", "why", "close"].includes(b.section ?? "")).length;
  if (bare) out.push("no card on the hook, the why or the close");
  const badCard = beats.flatMap((b) => (b.card && !/^[^·]{1,12}( · [^·]{1,20})?$/.test(b.card) ? [b.card] : []));
  if (badCard.length) out.push(`a card is "BIG · small", at most 12 and 20 characters: ${badCard.join(", ")}`);
  const all = beats.map((b) => b.narration).join(" ");
  const slop = sloppy(all).filter((x) => !/\d|%|percent/.test(x));
  if (slop.length) out.push(`use plain everyday words instead of: ${slop.join(", ")}`);
  if (quietTags(all).length) out.push("voice directions must be loud and lively, never low or quiet");
  return out;
}

// The "In this town" formula (2026-12-12), measured on a viral reel the user gave (178 s, 590 words): the hook opens
// "In this town," on one funny habit; funny setup that plants callbacks; a secret goal counted out loud; doubt; the twist;
// the truth they left behind; and a payoff where every early detail comes back.
export const DRAMA_HOOK_WORDS = 20; // ~6 s at the roblox_rant voice's 3.2 words/s
const plain = (t: string) => ` ${t.toLowerCase().replace(/[^a-z0-9ñ]+/g, " ").trim()} `;
// an English voice can't say these: "Nanay" came out as "na nay" (2026-12-11)
const tagalogIssues = (all: string) => {
  const tagalog = plain(all).match(/ (nanay|nay|inay|tatay|tay|itay|anak|kuya|lola|lolo|aling|mang|po|opo|ako|ko|ang|ng|mga|ulam|baon|tutong|yaya|kapitan|tsismis)(?= )/g) ?? [];
  return tagalog.length ? [`the voice is English and says Tagalog words wrong; say it in plain English (found: ${[...new Set(tagalog.map((x) => x.trim()))].join(", ")})`] : [];
};
// Barangay episodes (2026-12-12, after the user's reference "Dito sa Barangay Namin – Ang Brownout"): opens "In our barangay,",
// one everyday event, the neighbors' quirks, and a punchline.
export const BARANGAY_HOOK_WORDS = 22;
export function barangayIssues({ beats }: { beats: { narration: string }[] }): string[] {
  const all = beats.map((b) => b.narration).join(" ");
  const out = tagalogIssues(all);
  if (/\[/.test(all)) out.push("no [voice directions]: write only what is said");
  if (!plain(beats[0]?.narration ?? "").startsWith(" in our barangay ")) out.push('the hook starts with the exact words "In our barangay,"');
  if (spoken(beats[0]?.narration ?? "") > BARANGAY_HOOK_WORDS) out.push(`the hook is ${spoken(beats[0].narration)} words; cut it to ${BARANGAY_HOOK_WORDS} or fewer`);
  return out;
}
export function dramaIssues({ beats, refrain }: { beats: { section?: string; narration: string; silence?: number }[]; refrain?: string }): string[] {
  const out: string[] = [];
  const all = beats.map((b) => b.narration).join(" ");
  if (/\[/.test(all)) out.push("no [voice directions]: write only what is said; the voice finds the feeling itself");
  if (spoken(beats[0]?.narration ?? "") > DRAMA_HOOK_WORDS) out.push(`the hook is ${spoken(beats[0].narration)} words; cut it to ${DRAMA_HOOK_WORDS} or fewer`);
  if (!plain(beats[0]?.narration ?? "").startsWith(" in this town ")) out.push('the hook starts with the exact words "In this town,"');
  if (!/ (i|my|me|we|our) /.test(plain(beats[0]?.narration ?? ""))) out.push("the hook is the storyteller's own story, so it says \"I\" or \"my\"");
  out.push(...tagalogIssues(all));
  const line = refrain && plain(refrain);
  if (!line) out.push("give the refrain: the callback, the short line or thing that comes back");
  else {
    const said = beats.map((b) => plain(b.narration).split(line).length - 1);
    const n = said.reduce((a, b) => a + b, 0);
    if (n < 3 || n > 6) out.push(`the refrain "${refrain}" is said ${n} times word for word; say it 3 to 6 times`);
    else if (said.findLastIndex((x) => x > 0) < beats.length - 2) out.push("the refrain must come back in the last two beats, in the payoff");
  }
  const quiet = beats.map((b) => b.silence ?? 0);
  if (Math.max(...quiet) < 3) out.push('one beat needs "silence" of 3 to 5 seconds after its words, right after the truth lands, so it can sink in');
  if (quiet.reduce((a, b) => a + b, 0) > 12) out.push("the silences add up to more than 12 seconds; keep the one or two that matter");
  return out;
}

export const script: Job = async ({ state, note, activity, signal }) => {
  const past = pastMono(state, "script.json").slice(-8).map((p) => readJson<Script>(dir(p.id, "script.json")));
  const used = new Set(past.flatMap((p) => [...runs(p.beats.map((b) => b.narration).join(" "))]));
  const avoid = past.length ? `Lines from this channel's earlier videos. Do NOT reuse any of them, their structure, or any 5-word run from them; viewers have already heard these:\n${past.flatMap(lines).map((l) => `- ${l}`).join("\n")}\n` : "";
  const n = pastMono(state, "state.json").length;
  const angle = state.layout === "built" ? BUILT_ANGLES[n % BUILT_ANGLES.length] : ANGLES[n % ANGLES.length];
  // Long videos are paced by their chapters instead of one section wave.
  const [schema, order] = state.layout === "mono" ? [Script, SECTIONS] : state.layout === "long" ? [LongScript, null] : state.layout === "blender" ? [BlenderScript, BLENDER_SECTIONS] : state.layout === "explained" ? [StoryScript, STORY_SECTIONS] : state.layout === "short" ? [ShortScript, SHORT_SECTIONS] : state.layout === "howto" ? [HowtoScript, null] : state.layout === "steps" ? [StepsScript, STEPS_SECTIONS] : state.layout === "drama" ? [DramaScript, DRAMA_SECTIONS] : state.layout === "barangay" ? [BarangayScript, BARANGAY_SECTIONS] : [ExplainedScript, EXPLAINED_SECTIONS];
  // Shorts are made-up swap stories (2026-12-08): no research, no fact check.
  const research = isStory(state.layout) || state.layout === "long" ? await researched(state, activity, signal) : "";
  const looks = isHowto(state.layout) ? pickLooks(state.id, state.layout) : undefined;
  const opened = looks ? past.slice(-5).map((p) => `- ${p.beats[0].visual_idea}`).join("\n") : "";
  const fresh: Record<string, string> = looks ? { you: looks.you.say, villain: looks.villain.say, opening: `${looks.opening.say}. Your face: ${looks.opening.mood}`, opened: opened || "- none yet", setting: settingSay(looks) } : {};
  const write = (fix?: string) =>
    runClaude({
      model: OPUS,
      prompt: fill("script", { topic: state.topic, avoid, angle, research, ...fresh }, [note, fix].filter(Boolean).join("\n\n") || undefined, ...variantsOf(state)),
      schema: (schema as typeof Script).superRefine((x, ctx) => {
        // a "how to build" close always says "Congratulations. You just turned a …", so it's no copy
        const own = isHowto(state.layout) ? x.beats.slice(0, -1) : x.beats; // a steps close ends "Follow for more …" every time
        const copied = [...runs(own.map((b) => b.narration).join(" "))].filter((k) => used.has(k));
        if (copied.length) ctx.addIssue({ code: "custom", path: ["beats"], message: `these phrases repeat earlier videos; rewrite those lines with new words: ${copied.map((c) => `"${c}"`).join(", ")}` });
        const slop = state.layout === "short" ? sloppy(x.beats.map((b) => b.narration).join(" ")) : [];
        const hookWords = spoken(x.beats[0]?.narration ?? "");
        if (state.layout === "short" && hookWords > HOOK_MAX_WORDS) ctx.addIssue({ code: "custom", path: ["beats", 0], message: `the hook is ${hookWords} words; cut it to ${HOOK_MAX_WORDS} or fewer so the whole contradiction is spoken in about 3 seconds` });
        if (state.layout === "short" && genericHook(x.beats[0]?.narration ?? "")) ctx.addIssue({ code: "custom", path: ["beats", 0], message: `the hook opens on a generic "${x.beats[0].narration.replace(/\[[^\]]*\]/g, " ").trim().split(/\s+/).slice(0, 2).join(" ")}"; open on who did it in one to three words you can picture ("An oil dealer…", "A broke ice farmer…")` });
        const stakes = x.beats.find((b) => b.section === "stakes");
        const tall = state.layout === "short" ? x.beats.slice(0, 3).map((b) => b.narration).join(" ") : "";
        if (tall && cartoonish(tall)) ctx.addIssue({ code: "custom", path: ["beats"], message: `the story sounds impossible ("every account on Earth", "a whole train", "trillions"); make it a con that could run tomorrow as a local news story: one person with a real job, one place, a real-con size (a few hundred bars, one shipment) and amounts to match` });
        if (state.layout === "short" && x.beats[0] && weapon(x.beats[0].narration + " " + x.beats[0].visual_idea)) ctx.addIssue({ code: "custom", path: ["beats", 0], message: `the first line or picture has a gun; open on one hand faking an everyday object into the valuable thing (wrapping, painting, gluing). The shotgun opening kept 25.5% past 3 s, chocolate in gold foil 57%` });
        if (state.layout === "short" && stakes && seeFirst(stakes.narration)) ctx.addIssue({ code: "custom", path: ["beats"], message: `the line after the hook opens on "You see,"; both Facebook Shorts lost the most viewers on exactly those two words at 0:04. Open straight on the new danger ("One cut into ANY of his eighty-three tons of bars means PRISON…") and keep "You see," for the payoff` });
        if (isShort(state.layout) && x.pinned_comment && botCaption(x.pinned_comment)) ctx.addIssue({ code: "custom", path: ["pinned_comment"], message: `the caption question "${x.pinned_comment}" reads like a bot's debate prompt; write one short line the way a real person reacts under a video, no colon or dash, at most 14 words ("How do you count gold for years and never pick one up?")` });
        const tail = afterTurn(x.beats);
        if (state.layout === "short" && tail > AFTER_TURN_MAX) ctx.addIssue({ code: "custom", path: ["beats"], message: `${tail} spoken words come after the turn (the payoff's first beat); cut them to ${AFTER_TURN_MAX} or fewer (drop the fallout line when the turn already shows the loss; keep "You SEE," + the one fact worth sending + the would-you line), because viewers stay through the suspense and leave once the bust is shown` });
        if (state.layout === "short" && stakes && noScale(stakes.narration)) ctx.addIssue({ code: "custom", path: ["beats"], message: `the stakes line after the hook has no number; give it a bigger, concrete amount than the hook (how much of the fake, how much money rides on it: "eighty-three tons of bars back nearly THREE billion dollars in loans"), because Facebook viewers decide at 4–8 s` });
        if (state.layout === "short" && stakes && shrinksMoney(x.beats[0].narration, stakes.narration)) ctx.addIssue({ code: "custom", path: ["beats"], message: `the line after the hook names less money than the hook (${topMoney(stakes.narration).toLocaleString("en")} after ${topMoney(x.beats[0].narration).toLocaleString("en")}); never split the hook's total into a per-item amount. Give a BIGGER total: how much rides on the whole fake ("eighty-three tons of bars back nearly THREE billion dollars in loans"). The diamond Short's "Each stone is worth half a MILLION pounds" after a four-million hook lost 39% of viewers in three seconds` });
        const turn = twistAt(x.beats);
        if (state.layout === "short" && turn > TWIST_BY_WORDS) ctx.addIssue({ code: "custom", path: ["beats"], message: `the payoff starts after ${turn} spoken words; bring the turn (how he got caught, the moment of truth) in by word ${TWIST_BY_WORDS}, about 30 s, so brand-new viewers are still watching` });
        if (state.layout === "short" && lecturesViewer(x.beats)) ctx.addIssue({ code: "custom", path: ["beats"], message: `the payoff turns to the viewer ("you", "your"); keep the reveal about him and the people in the story, and let the viewer make the link themselves` });
        const again = state.layout === "short" ? repeats(x.beats.map((b) => b.narration).join(" ")) : [];
        if (again.length) ctx.addIssue({ code: "custom", path: ["beats"], message: `the story repeats itself; say each thing once and use those words for something new that happens: ${again.map((w) => `"${w}"`).join(", ")}` });
        const quiet = state.layout === "short" ? quietTags(x.beats.map((b) => b.narration).join(" ")) : [];
        if (quiet.length) ctx.addIssue({ code: "custom", path: ["beats"], message: `these directions make the voice go low or whisper; rewrite them in a full, normal voice with a loud, punchy feeling ("loud and urgent", "firm and emphatic", "shocked"): ${quiet.join(", ")}` });
        if (slop.length) ctx.addIssue({ code: "custom", path: ["beats"], message: `this is a story told by a friend, so rewrite these in plain everyday words, with no research, statistics, named effects or colons: ${slop.map((w) => `"${w}"`).join(", ")}` });
        if (state.layout === "steps" && !x.hashtags) ctx.addIssue({ code: "custom", path: ["hashtags"], message: "give the post's 4–6 hashtags" });
        if (state.layout === "steps") [...stepsIssues(x.beats), ...placeIssues(x.beats)].forEach((message) => ctx.addIssue({ code: "custom", path: ["beats"], message }));
        if (isHowto(state.layout) && !x.steps) ctx.addIssue({ code: "custom", path: ["steps"], message: "write the build as 4–8 plain steps for the post's description" });
        if (state.layout === "howto") [...howtoIssues(x.beats), ...placeIssues(x.beats)].forEach((message) => ctx.addIssue({ code: "custom", path: ["beats"], message }));
        if (state.layout === "barangay") barangayIssues(x).forEach((message) => ctx.addIssue({ code: "custom", path: ["beats"], message }));
        if (state.layout === "drama") dramaIssues(x).forEach((message) => ctx.addIssue({ code: "custom", path: ["beats"], message }));
        if (order && !fullWave(x.beats.map((b) => b.section), order)) ctx.addIssue({ code: "custom", path: ["beats"], message: `tag every beat with a section; use all of ${order.join(" → ")} in that order, ending on ${order.at(-1)}` });
      }),
      onActivity: activity,
      signal,
    });
  let s = await write();
  rmSync(dir(state.id, "factcheck.json"), { force: true });
  let checked = "";
  // The calm styles state facts from memory: check each flagged claim on the web; a wrong one goes back to Sky once.
  if (state.layout !== "mono" && !isToon(state.layout) && !isShort(state.layout) && s.flagged_claims.length) {
    try {
      let fc = await factCheck(state.topic, s, activity, signal);
      const wrong = fc.claims.filter((c) => c.verdict === "wrong");
      if (wrong.length) {
        activity(`fixing ${wrong.length} wrong claim(s)`);
        s = await write(`A fact check found these claims wrong. Fix every line that uses one: state the correction instead, or cut the claim if it no longer fits:\n${wrong.map((c) => `- "${c.claim}" → ${c.correction ?? "remove it"}`).join("\n")}`);
        fc = s.flagged_claims.length ? await factCheck(state.topic, s, activity, signal) : { claims: [] };
      }
      writeJson(dir(state.id, "factcheck.json"), fc);
      const n = (v: string) => fc.claims.filter((c) => c.verdict === v).length;
      checked = ` Fact check: ${n("confirmed")} confirmed${wrong.length ? `, ${wrong.length} fixed` : ""}${n("unsure") ? `, ${n("unsure")} unsure` : ""}${n("wrong") ? `, ${n("wrong")} STILL WRONG` : ""} (see script.md).`;
    } catch (e) {
      if (signal.aborted) throw e;
      checked = ` The fact check didn't run (${(e as Error).message.slice(0, 80)}), so check the flagged claims yourself.`;
    }
  }
  const secs = writeScript(state.id, s);
  const parts = chaptersOf(s).length ? `, ${chaptersOf(s).length} chapters` : "";
  return `Script "${s.title}" is ready: ~${secs}s, ${s.beats.length} beats${parts}, ${s.flagged_claims.length} claims flagged.${checked}`;
};

export const today = () => new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

// Today's facts for the script, looked up once per project (research.json; a redo reuses it). Money news dates fast and
// Sky writes from memory, so without this a "this year" video ships years-old numbers. Empty when it can't run.
async function researched(state: State, activity: (l: string) => void, signal: AbortSignal): Promise<string> {
  const f = dir(state.id, "research.json");
  if (!existsSync(f)) {
    activity("researching today's facts");
    try {
      writeJson(f, await runClaude({ model: SONNET, prompt: fill("research", { topic: state.topic, today: today() }), schema: Research, tools: ["WebSearch", "WebFetch"], onActivity: activity, signal }));
    } catch (e) {
      if (signal.aborted) throw e;
      return "The research step failed, so write from what you already know and say a number roughly when you're unsure of it.\n";
    }
  }
  return researchText(readJson<Research>(f));
}

export const researchText = (r: Research) =>
  `Research done today (${today()}). Build the video on these facts: they are newer than your memory, so where they differ, they win. When the title or a line says "this year", "now" or "today", use the newest figure here. Anything else you state from memory still goes in flagged_claims.\nWhat's new: ${r.news}\n${r.facts.map((x) => `- ${x.fact} (${x.date})`).join("\n")}\n`;

// Made-up swap-story ideas for the channel (prompts/pitch.md, no web search); never repeats a past topic.
// With layout "howto": how-to topics ranked by the page's real views (prompts/pitch-howto.md).
export async function pitch(layout = "", signal?: AbortSignal): Promise<Pitch> {
  // Old project folders get deleted, so TOPICS.md (the posted-topics log with views) is the real list of what's been made.
  const log = join(ROOT, "TOPICS.md");
  const past = [[...list(), ...listArchived()].map((p) => `- ${p.topic}`).join("\n"), existsSync(log) ? readFileSync(log, "utf8") : ""].filter(Boolean).join("\n\n") || "- none yet";
  return runClaude({ model: SONNET, prompt: fill("pitch", { today: today(), past }, undefined, layout), schema: Pitch, timeoutMs: 4 * 60_000, signal });
}

// Checks each flagged claim with web search (Sonnet: it's lookup work, not writing).
async function factCheck(topic: string, s: Script, activity: (l: string) => void, signal: AbortSignal): Promise<FactCheck> {
  activity(`checking ${s.flagged_claims.length} facts`);
  return runClaude({
    model: SONNET,
    prompt: fill("factcheck", { topic, title: s.title, today: today(), claims: s.flagged_claims.map((c, i) => `${i + 1}. ${c}`).join("\n"), script: s.beats.map((b) => b.narration).join(" ") }),
    schema: FactCheck,
    tools: ["WebSearch", "WebFetch"],
    onActivity: activity,
    signal,
  });
}

// The fact check's verdict on a claim, for script.md; a claim edited by hand since then shows as not checked.
function verdictOf(id: string, claim: string): string {
  const f = dir(id, "factcheck.json");
  if (!existsSync(f)) return "";
  const c = readJson<FactCheck>(f).claims.find((x) => x.claim.trim() === claim.trim());
  if (!c) return "[not checked] ";
  const src = c.source ? ` (source: ${c.source})` : "";
  return c.verdict === "confirmed" ? `[confirmed${src}] ` : c.verdict === "unsure" ? `[UNSURE, nothing reliable found${src}] ` : `[WRONG: ${c.correction ?? "no correction given"}${src}] `;
}

// Writes script.json plus the readable script.md; returns the spoken length in seconds.
export function writeScript(id: string, s: Script): number {
  writeJson(dir(id, "script.json"), s);
  const words = s.beats.map((b) => b.narration.replace(/\[[^\]]*\]/g, " ")).join(" ").split(/\s+/).filter(Boolean).length; // [tags] aren't spoken
  // Measured speaking rates: Shorts ~3.1 words/s (nickel, RBA videos at SHORT_TEMPO 1.15), the calm styles ~2.25 with their pauses.
  const layout = load(id).layout;
  const silent = s.beats.reduce((t, b) => t + (b.silence ?? 0), 0);
  const secs = Math.round(words / (layout === "mono" ? 2.5 : isShort(layout) ? 3.1 : layout === "drama" ? 3.2 : layout === "barangay" ? 3.3 : 2.25) + silent);
  writeFileSync(
    dir(id, "script.md"),
    [
      `# ${s.title}`,
      "",
      `~${secs}s spoken (${words} words) · analogy: ${s.analogy}`,
      "",
      ...(s.alt_titles?.length ? ["Also tested: " + s.alt_titles.map((t) => `"${t}"`).join(", "), ""] : []),
      ...(s.pinned_comment ? [`Pinned comment: ${s.pinned_comment}`, ""] : []),
      ...s.beats.flatMap((b, i) => [
        ...(b.chapter && b.chapter !== s.beats[i - 1]?.chapter ? [`## ${chaptersOf(s).indexOf(b.chapter) + 1}. ${b.chapter}`, ""] : []),
        `${i + 1}. ${b.section ? `[${b.section}] ` : ""}${b.narration}${b.silence ? ` (${b.silence}s without a word)` : ""}`,
        `   on screen: ${b.visual_idea}`,
        "",
      ]),
      "## Where the analogy breaks down",
      s.analogy_breaks_down,
      "",
      "## Flagged claims (check these)",
      ...(s.flagged_claims.length ? s.flagged_claims.map((c) => `- ${verdictOf(id, c)}${c}`) : ["- none"]),
    ].join("\n") + "\n",
  );
  return secs;
}

// Workout scenes all read as the same video; they're capped, and each video gets its own opener, closer and featured set.
export const GYM = ["PullUp", "Lift", "Boxing", "Run", "Pushup", "JumpRope"];
const PICTURES = ["Chart", "Cash", "Plan", "Car", "Phone", "Calendar", "Door", "Bricks", "Traffic", "Rush", "Stage", "Dominoes", "Hourglass", "Scale", "Rocket", "Tree", "Window", "Wheel", "Chains", "Ladder", "Bridge", "Storm", "Mirror", "Jar", "Target", "Bulb", "Battery", "Boulder", "Wallet", "Lock", "Puzzle", "Train", "Bars", "Fork", "Gauge", "Crowd", "Fall", "Split", "Grind", "RainWalk", "Climb", "Summit", "Clock", ...LABELED.filter((c) => !GYM.includes(c) && !(HISTORY as readonly string[]).includes(c))];
const OPENERS = ["Phone", "Wheel", "Wallet", "Calendar", "Traffic", "Chart", "Storm", "Window", "Rush", "Battery", "Cash", "Hourglass", "Train", "Crowd", "Scale", "Mirror", "Clock", "Car", "Fall", "Split", "Plan", "Boulder", "Gauge", "Alarm", "Couch", "Pings", "Cubicle", "Paycheck", "Receipt", "Card", "Iceberg", "Candle", "Fuse", "Grave", "Ages", "Cage", "Fog", "Pit", "Ice", "Lottery", "PunchClock", "Conveyor", "Mask", "Giant", "Bench"];
const CLOSERS = ["Door", "Rocket", "Summit", "Tree", "Car", "Stage", "Target", "Chart", "Chains", "Bulb", "Bricks", "Lock", "Dominoes", "Bars", "Puzzle", "Climb", "Bridge", "Sunrise", "Vault", "Crown", "Trophy", "Podium", "Finish", "Bloom", "Cocoon", "Bird", "Elevator", "Tunnel", "Skyline", "House", "Letter", "Confetti", "Fireworks", "Plane", "Lead", "Compass", "Route", "Stars"];
// n = how many videos came before (consecutive videos never share an opener or closer); seed shuffles the featured set.
export function paletteFor(n: number, seed: number) {
  const open = OPENERS[n % OPENERS.length];
  // On a clash with the opener, jump 3 ahead: still differs from both neighbours' closers.
  const close = CLOSERS[n % CLOSERS.length] !== open ? CLOSERS[n % CLOSERS.length] : CLOSERS[(n + 3) % CLOSERS.length];
  const featured = PICTURES.filter((c) => c !== open && c !== close)
    .map((c, i) => [c, rand(seed, i)] as const)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 6)
    .map(([c]) => c);
  return { open, close, featured };
}

// The component list the director sees, trimmed to what suits the style (a smaller prompt, and pictures that fit):
// "built" videos skip the motivation sets, the others skip the history set. Sections run from a header line
// ("Money and work:") to the next one.
const SKIP: Record<string, string[]> = { built: ["Money and work:", "Economy and prices:", "Mind and habits:", "Action and struggle:"], other: ["History and engineering"] };
export function componentsFor(md: string, layout: string): string {
  const skip = SKIP[layout === "built" ? "built" : "other"];
  let drop = false;
  return md
    .split("\n")
    .filter((line) => {
      if (!line.startsWith("- ") && line.trimEnd().endsWith(":")) drop = skip.some((h) => line.startsWith(h));
      return !drop;
    })
    .join("\n");
}

const normShot = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// The calm styles draw every scene as a 3D world from its shot (one Opus call each); the library picture is only the
// fallback when a drawing fails, used at most once per video. The last video's pictures are only a preference (in the
// prompt), never a hard check, so a narrow topic can't fail planning by running out of fresh pictures.
// `drawAll`: every scene must have a shot (the director's plan; the stitched long plan is checked without it).
export function calmIssues(scenes: { component: string; shot?: string }[], most = 2, drawAll = false): string[] {
  const out: string[] = [];
  const shots = scenes.flatMap((s) => (s.shot ? [normShot(s.shot)] : []));
  const missing = scenes.flatMap((s, i) => (s.shot ? [] : [i + 1]));
  if (drawAll && missing.length) out.push(`every scene is drawn fresh, so every scene needs a shot; these have none: ${missing.join(", ")}`);
  const dup = shots.filter((x, i) => shots.indexOf(x) !== i);
  if (dup.length) out.push(`these shots repeat; every scene needs its own picture: ${[...new Set(dup)].map((d) => `"${d.slice(0, 60)}"`).join(", ")}`);
  const lib = scenes.filter((s) => !s.shot).map((s) => s.component);
  const again = [...new Set(lib.filter((c, i) => lib.indexOf(c) !== i))];
  if (again.length) out.push(`each library picture at most once; pick another library picture for the other scenes that use: ${again.join(", ")}`);
  const counts = new Map<string, number>();
  for (const s of scenes) counts.set(s.component, (counts.get(s.component) ?? 0) + 1);
  const over = [...counts].filter(([, n]) => n > most).map(([c, n]) => `${c} (${n}x)`);
  if (over.length) out.push(`no component more than ${most} times, counting fallbacks: ${over.join(", ")}`);
  return out;
}

// Long videos: each chapter's scenes hold exactly that chapter's narration, in order, so a chapter cuts cleanly into a Short.
export function chapterIssues(s: Script, scenes: { chapter?: number; narration: string }[]): string[] {
  const titles = chaptersOf(s);
  if (scenes.some((x) => !x.chapter || x.chapter > titles.length)) return [`give every scene its chapter number, 1 to ${titles.length}`];
  if (scenes.some((x, i) => i > 0 && x.chapter! < scenes[i - 1].chapter!)) return ["chapter numbers must never go back down"];
  const text = (t: string) => norm(t).join(" ");
  return titles.flatMap((t, k) => {
    const want = text(s.beats.filter((b) => b.chapter === t).map((b) => b.narration).join(" "));
    const got = text(scenes.filter((x) => x.chapter === k + 1).map((x) => x.narration).join(" "));
    return want === got ? [] : [`chapter ${k + 1} ("${t}"): its scenes must hold exactly that chapter's narration, word for word`];
  });
}

// What a chapter repeats from the chapters before it (chapter index → issues); the earlier chapter keeps it.
export function chapterClashes(parts: { component: string; shot?: string }[][], most = 3): Map<number, string[]> {
  const out = new Map<number, string[]>();
  const shots = new Map<string, number>();
  const lib = new Map<string, number>();
  const counts = new Map<string, number>();
  let gym = 0;
  parts.forEach((scenes, k) => {
    const bad = new Set<string>();
    for (const x of scenes) {
      const [seen, key] = x.shot ? [shots, normShot(x.shot)] : [lib, x.component];
      const j = seen.get(key);
      if (j === undefined) seen.set(key, k);
      else if (j !== k) bad.add(x.shot ? `your shot "${x.shot.slice(0, 60)}" repeats one in chapter ${j + 1}; draw a new picture` : `chapter ${j + 1} already shows the library picture ${x.component}; pick another library picture (or a shot, within the drawing cap) for that scene`);
      const n = (counts.get(x.component) ?? 0) + 1;
      counts.set(x.component, n);
      if (n > most) bad.add(`${x.component} is already used ${most} times in the chapters before yours (counting fallbacks); pick other components`);
      if (GYM.includes(x.component) && ++gym > 2) bad.add(`the video already has 2 workout scenes; no ${x.component}`);
    }
    if (bad.size) out.set(k, [...bad]);
  });
  return out;
}

// Splits a whole-video budget across n chapters as evenly as it goes (6 over 7 → 0,1,1,1,1,1,1).
export const spread = (total: number, n: number) => Array.from({ length: n }, (_, k) => Math.floor(((k + 1) * total) / n) - Math.floor((k * total) / n));

// The chapters as one video: chapter numbers, the hook/payoff/outro, the hit and sfx caps, no camera twice in a row.
export function stitch(parts: Scene[][]): Scene[] {
  const all = parts.flatMap((p, k) => p.map((x) => ({ ...x, chapter: k + 1 })));
  let hits = 0;
  let sfx = 0;
  const out = all.map((x, i) => {
    const y = { ...x };
    const first2 = y.chapter === 2 && all[i - 1]?.chapter === 1;
    y.purpose = i === 0 ? "hook" : first2 ? "payoff" : y.purpose === "setup" ? "setup" : "explain";
    if (y.hit && ++hits > 6) delete y.hit;
    if (y.sfx && ++sfx > 4) delete y.sfx;
    if (i && y.camera && y.camera === all[i - 1].camera) delete y.camera;
    return y;
  });
  const last = out.at(-1)!;
  Object.assign(last, { purpose: "outro", camera: "pull" });
  delete last.hit;
  return out;
}

// Long videos: one director call per chapter, all at once, stitched in order. A chapter that clashes with an
// earlier one (a repeated shot or picture, a component over 3 times) is planned again on its own, seeing the others.
async function longScenes(s: Script, vars: Record<string, string>, pal: ReturnType<typeof paletteFor>, note: string | undefined, activity: (l: string) => void, signal: AbortSignal): Promise<Scenes> {
  const titles = chaptersOf(s);
  const n = titles.length;
  const [hits, sfx] = [spread(6, n), spread(4, n)];
  const said = (k: number) => s.beats.filter((b) => b.chapter === titles[k]).map((b) => b.narration).join(" ");
  const plan = (k: number, fix?: string) => {
    const words = said(k).split(/\s+/).length;
    const part = [
      `You plan ONLY chapter ${k + 1} of ${n}: "${titles[k]}". Other directors plan the other chapters at the same time, so keep to this chapter's budget:`,
      `- Its narration, which your scenes split word for word, in order: ${said(k)}`,
      `- About ${Math.round(words / 20)}–${Math.round(words / 13)} scenes.`,
      `- hit: at most ${hits[k]}. sfx: at most ${sfx[k]}. BigWord: ${k === 0 ? "at most 1" : "none"}. Callout: at most 1.`,
      k === 0 ? "- Its first scene opens the whole video." : "- Its first scene follows another chapter, so it must read without context.",
      k === n - 1 ? "- Its last scene ends the whole video (see the ending rule)." : "- Its last scene ends this chapter, not the video.",
    ].join("\n");
    const feat = pal.featured[k];
    const palette = `This video's look (so it doesn't cut like the last ones):\n${k === 0 ? `- FIRST scene: ${pal.open}\n` : ""}${k === n - 1 ? `- LAST scene: ${pal.close}\n` : ""}${feat ? `- Feature ${feat} in this chapter (as the picture, or the fallback of a drawn scene)\n` : ""}- Workout scenes (${GYM.join(", ")}): at most 1, and only if the line is literally about exercise.\n`;
    return runClaude({
      model: OPUS,
      prompt: fill("scenes", { ...vars, part, palette }, [note, fix].filter(Boolean).join("\n\n") || undefined, "long"),
      schema: Scenes.superRefine((x, ctx) => {
        const bad = (message: string) => ctx.addIssue({ code: "custom", path: ["scenes"], message });
        if (norm(x.scenes.map((y) => y.narration).join(" ")).join(" ") !== norm(said(k)).join(" ")) bad("your scenes must hold exactly this chapter's narration, word for word, in order");
        calmIssues(x.scenes, 3, true).forEach(bad);
        const c = x.scenes.map((y) => y.component);
        if (k === 0 && c[0] !== pal.open) bad(`the first scene must be ${pal.open}`);
        if (k === n - 1 && c.at(-1) !== pal.close) bad(`the last scene must be ${pal.close}`);
        if (feat && !c.includes(feat as never)) bad(`feature ${feat} in this chapter`);
      }),
      onActivity: (l) => activity(`chapter ${k + 1}: ${l}`),
      signal,
    }).then((r) => r.scenes);
  };
  let done = 0;
  const parts = await Promise.all(titles.map((_, k) => plan(k).finally(() => activity(`planned ${++done} of ${n} chapters`))));
  for (let round = 1; ; round++) {
    const clash = chapterClashes(parts);
    if (!clash.size) break;
    if (round > 2) throw new Error(`the chapters still repeat each other after 2 fixes: ${[...clash].map(([k, m]) => `chapter ${k + 1}: ${m[0]}`).join("; ").slice(0, 500)}`);
    // One at a time, so each fix sees the others' latest plans.
    for (const k of clash.keys()) {
      const now = chapterClashes(parts).get(k);
      if (!now) continue; // an earlier fix this round already cleared it
      activity(`re-planning chapter ${k + 1} (it repeats another chapter)`);
      const others = parts.flatMap((p, j) => (j === k ? [] : p));
      const fix = `Your last plan clashed with the other chapters:\n${now.map((m) => `- ${m}`).join("\n")}\nThe other chapters already use these components: ${[...new Set(others.map((x) => x.component))].join(", ")}.\nTheir shots (don't repeat them):\n${others.flatMap((x) => (x.shot ? [`- ${x.shot.slice(0, 90)}`] : [])).join("\n")}`;
      parts[k] = await plan(k, fix);
    }
  }
  const scenes = stitch(parts);
  // The stitched video must pass the same checks a one-call plan did.
  const issues = [...calmIssues(scenes, 3), ...chapterIssues(s, scenes)];
  if (issues.length) throw new Error(`the stitched plan has problems: ${issues.join("; ").slice(0, 500)}`);
  return { scenes };
}

export const scenes: Job = async (ctx) => (ctx.state.layout === "blender" ? blenderScenes(ctx) : isWorld(ctx.state.layout) ? worldScenes(ctx) : libraryScenes(ctx));

// "How to build" Shorts and Pinoy dramas: the script's beats already are the steps of the build (or the story's moments), each with its picture, so they're the
// scenes as they stand (no director call). The component is never shown: the whole video is one 3D world (World.tsx).
// A long title shows on two lines, broken at the space nearest its middle, so "HOW TO BUILD A …" is never cut or dropped.
export function titleLines(title: string): string {
  const t = title.toUpperCase();
  if (t.length <= 24) return t;
  const at = [...t.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - t.length / 2) - Math.abs(b - t.length / 2))[0];
  return at === undefined ? t : `${t.slice(0, at)}\n${t.slice(at + 1)}`;
}
export const worldScenes: Job = async ({ state, note }) => {
  const s = readJson<Script>(dir(state.id, "script.json"));
  const plan = Scenes.parse({
    scenes: s.beats.map((b, i) => ({
      purpose: i === 0 ? "hook" : i === s.beats.length - 1 ? "outro" : "explain",
      narration: b.narration,
      shot: `${b.place ? `[${b.place}] ` : ""}${b.visual_idea.slice(0, 400)}`,
      speed: 1,
      pause_after: 0,
      energy: "calm",
      component: "Bricks",
      props: {},
      ...(b.card ? { card: b.card } : {}),
    })),
  });
  // a drama breathes between its moments and goes silent where the script says; set after the parse, whose limit is 1.5 s
  if (isToon(state.layout)) plan.scenes.forEach((x, i) => (x.pause_after = s.beats[i].silence || 0.35));
  else if (state.layout !== "steps") plan.scenes[0].headline = titleLines(s.title); // steps open on the spoken "Do not", no title (the reference) // after the parse: the 24-letter limit is the swap Shorts' one-line headline
  writeJson(dir(state.id, "scenes.json"), plan);
  rmSync(dir(state.id, "draw"), { recursive: true, force: true });
  // "Fix the visuals" sends its note here; the world is what it is about, so it's kept for the build step.
  if (note) (mkdirSync(dir(state.id, "draw"), { recursive: true }), writeFileSync(dir(state.id, "draw", "note.txt"), note));
  return `Planned the build in ${plan.scenes.length} steps, all in one 3D world.`;
};

// Blender Shorts (prompts/scenes-blender.md): one scene per line with its location, light, cast moods and camera intent.
// Checked: the narration is the script's word for word, a face shows from the first line, the light switches at the
// twist, every landing word is in its line, and only the script's cast appears.
export const blenderScenes: Job = async ({ state, note, activity, signal }) => {
  const s = readJson<Script>(dir(state.id, "script.json"));
  const castNames = (s.cast ?? []).map((m) => m.name);
  const twistBeat = s.beats.find((b) => b.section === "twist")?.narration ?? "";
  const out = await runClaude({
    model: OPUS,
    prompt: fill("scenes", { topic: state.topic, script: JSON.stringify(s, null, 1), cast: castNames.join(", ") }, note, "blender"),
    schema: BlenderScenes.superRefine((x, ctx) => {
      const bad = (message: string) => ctx.addIssue({ code: "custom", path: ["scenes"], message });
      if (norm(x.scenes.map((y) => y.narration).join(" ")).join(" ") !== norm(s.beats.map((b) => b.narration).join(" ")).join(" ")) bad("the scenes' narration must be the script's narration, word for word, in order (split beats, never rewrite)");
      if (!x.scenes[0]?.cast.length) bad("the first scene must show a character's face (the hook needs a face within the first second)");
      for (const [i, y] of x.scenes.entries()) {
        const unknown = y.cast.filter((c) => !castNames.includes(c.name));
        if (unknown.length) bad(`scene ${i + 1} names ${unknown.map((c) => c.name).join(", ")}; the cast is only ${castNames.join(", ")}`);
        if (!norm(y.narration).includes(norm(y.camera.land)[0] ?? "")) bad(`scene ${i + 1}: the camera lands on "${y.camera.land}", which isn't a word of its line`);
      }
      const peaks = x.scenes.filter((y) => y.peak).length;
      if (peaks !== 1) bad(`mark exactly one scene as the peak (the big meme face), not ${peaks}`);
      const twistAt = x.scenes.findIndex((y) => twistBeat && norm(twistBeat).slice(0, 4).every((w) => norm(y.narration).includes(w)));
      if (twistAt > 0 && x.scenes[twistAt].light === x.scenes[twistAt - 1].light) bad("the light must change on the first twist scene (e.g. day → golden, or → storm)");
      if (x.scenes.at(-1)!.purpose !== "outro") bad("the last scene's purpose is outro");
    }),
    onActivity: activity,
    signal,
  });
  writeJson(dir(state.id, "scenes.json"), out);
  rmSync(dir(state.id, "draw"), { recursive: true, force: true });
  const places = new Set(out.scenes.map((y) => y.location)).size;
  return `Planned ${out.scenes.length} scenes in ${places} place${places === 1 ? "" : "s"}, lit ${[...new Set(out.scenes.map((y) => y.light))].join(" → ")}.`;
};

const libraryScenes: Job = async ({ state, note, activity, signal }) => {
  const s = readJson<Script>(dir(state.id, "script.json"));
  const lastPlans = pastMono(state, "scenes.json").slice(-3).map((p) => readJson<Scenes>(dir(p.id, "scenes.json")).scenes);
  const recent = lastPlans.map((x) => `- ${x.map((y) => y.component).join(" → ")}`);
  // Label-only pictures (the same drawing every time) the last videos put on screen; scenes with data props differ each time.
  // Only the last video: with most scenes from the library, banning the last 3 videos' pictures would empty it.
  const shown = new Set(lastPlans.slice(-1).flat().filter((y) => !y.shot && (LABELED as readonly string[]).includes(y.component)).map((y) => y.component));
  const calm = state.layout !== "mono";
  const recentText = [recent.length ? `Scene orders of the last videos (don't follow the same order):\n${recent.join("\n")}\n` : "", calm && shown.size ? `Shown in the last video (avoid these when another picture works): ${[...shown].join(", ")}\n` : ""].join("");
  // A "built" video's pictures come from its subject (the structure, its parts and tools), never a fixed rotation.
  const built = state.layout === "built";
  // A Short's pictures come from its topic too: the hook's object opens it, and the loop leads back to it.
  const short = state.layout === "short";
  const pal = paletteFor(pastMono(state, "state.json").length, seedOf(state.id));
  const palette = built
    ? `This video's look: open on the structure or object itself and end on it finished or still standing. Prefer the history and engineering pictures; use a Timeline when the script moves through dates. Workout scenes (${GYM.join(", ")}): none.\n`
    : short
    ? `This video's look: open on the hook's object, big and already moving, and end one step before that first picture so the loop is seamless. Workout scenes (${GYM.join(", ")}): none.\n`
    : `This video's look (so it doesn't cut like the last ones):\n- FIRST scene: ${pal.open}\n- LAST scene: ${pal.close}\n- Feature at least 4 of: ${pal.featured.join(", ")}\n- Workout scenes (${GYM.join(", ")}): at most 2 in the whole video.\n`;
  const vars = { topic: state.topic, script: JSON.stringify(s, null, 1), palette, components: componentsFor(readFileSync(join(ROOT, "prompts", "components.md"), "utf8"), state.layout), recent: recentText };
  const out = state.layout === "long" ? await longScenes(s, vars, pal, note, activity, signal) : await runClaude({
    model: OPUS,
    prompt: fill("scenes", vars, note, ...variantsOf(state)),
    schema: Scenes.superRefine((x, ctx) => {
      const c = x.scenes.map((y) => y.component);
      const bad = (message: string) => ctx.addIssue({ code: "custom", path: ["scenes"], message });
      // A Short changes picture every phrase (18–28 scenes), so its fallback pictures may come back a third time.
      if (calm) calmIssues(x.scenes, short ? 3 : 2, true).forEach(bad);
      if (built || short) {
        if (c.some((y) => GYM.includes(y))) bad(`no workout scenes (${GYM.join(", ")})`);
        if (short && x.scenes.at(-1)!.purpose !== "outro") bad("the last scene's purpose is outro");
        if (short && !x.scenes[0].headline) bad("the first scene needs a headline (2–4 words stating the contradiction)");
        if (x.scenes.slice(1).some((y) => y.headline)) bad("only the first scene has a headline");
        return;
      }
      if (c[0] !== pal.open) bad(`the first scene must be ${pal.open}`);
      if (c.at(-1) !== pal.close) bad(`the last scene must be ${pal.close}`);
      if (c.filter((y) => GYM.includes(y)).length > 2) bad(`at most 2 workout scenes (${GYM.join(", ")}) in total`);
      if (pal.featured.filter((y) => c.includes(y as never)).length < 4) bad(`use at least 4 of: ${pal.featured.join(", ")}`);
    }),
    onActivity: activity,
    signal,
  });
  writeJson(dir(state.id, "scenes.json"), out);
  // A new plan means new shots: drop the last plan's drawings so Bolt draws them again.
  rmSync(dir(state.id, "draw"), { recursive: true, force: true });
  const kinds = new Set(out.scenes.map((x) => x.component)).size;
  const [first, last] = [out.scenes[0].component, out.scenes.at(-1)!.component];
  return `Planned ${out.scenes.length} scenes using ${kinds} kinds of visuals, opening on ${first} and ending on ${last}.`;
};
