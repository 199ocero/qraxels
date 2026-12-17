import { existsSync } from "node:fs";
import type { Who } from "../remotion/cast.ts";
import type { Feeling } from "../remotion/faces.ts";
import { SETTINGS, type SettingName } from "../remotion/settings.ts";
import { dir, list, readJson, writeJson, type Layout } from "./project.ts";

// What changes from one "how to build" video to the next (user, 2026-12-11: "why does every intro uses the same money eyes?
// why does the same character are being used"): who "you" and the troublemaker are, and how the first picture is played.
type Person = { say: string; look: Omit<Who, "who" | "mood"> };
export const YOUS: Person[] = [
  { say: "a young woman with a hair bun, round glasses and a yellow shirt", look: { skin: "dark", hair: "bun", glasses: true, top: "shirt", color: "#f2b632", bottom: "#34506e" } },
  { say: "a man with curly hair and a coral polo shirt", look: { skin: "light", hair: "curly", top: "polo", color: "#e0604a", bottom: "#e0d3b8" } },
  { say: "a woman with long hair and a teal jacket", look: { skin: "morena", hair: "long", top: "jacket", color: "#2f9c8f", bottom: "#e0d3b8" } },
  { say: "a bald grandpa with a gray mustache and a sky blue shirt", look: { age: "old", skin: "light", hair: "bald", mustache: true, top: "shirt", color: "#7fb9e6", bottom: "#5b4a3a" } },
  { say: "a young woman with a ponytail and a pink shirt", look: { skin: "kayumanggi", hair: "pony", top: "shirt", color: "#e46aa6", bottom: "#34506e" } },
  { say: "a young man with short hair, glasses and a lime green polo shirt", look: { skin: "dark", hair: "short", glasses: true, top: "polo", color: "#9bcb3c", bottom: "#2f4a78" } },
  { say: "a woman with a short bob and an orange dress", look: { skin: "light", hair: "bob", top: "dress", color: "#f08a24" } },
];
export const VILLAINS: Person[] = [
  { say: "a bald man with a big mustache, a purple suit and a top hat", look: { skin: "light", hair: "bald", mustache: true, top: "shirt", color: "#6a3f93", bottom: "#2b2038", outfit: "suit", hat: "tophat" } },
  { say: "a man with a red jacket and a cap", look: { skin: "dark", hair: "short", top: "jacket", color: "#c0282f", bottom: "#23232b", hat: "cap" } },
  { say: "an old lady with a gray bun, glasses, a violet dress and a scarf", look: { age: "old", skin: "light", hair: "bun", glasses: true, top: "dress", color: "#7d4fa3", outfit: "scarf" } },
  { say: "a long-haired man with a mustache and a black jacket", look: { skin: "morena", hair: "long", mustache: true, top: "jacket", color: "#26262e", bottom: "#4a4a55" } },
  { say: "a woman with a short bob, glasses and a dark green jacket", look: { skin: "light", hair: "bob", glasses: true, top: "jacket", color: "#2f5d43", bottom: "#23232b" } },
  { say: "a curly-haired man with a straw hat and an orange shirt", look: { skin: "kayumanggi", hair: "curly", top: "shirt", color: "#d9702a", bottom: "#3c3026", hat: "straw" } },
];
export const OPENINGS: { mood: Feeling; say: string }[] = [
  { mood: "evil", say: "seen from the side: you lean over the everyday object and work it with both hands, and the money shoots out of it across the picture" },
  { mood: "laugh", say: "seen from above, looking down: money is spread all over the floor and you stand in the middle of it with the object" },
  { mood: "proud", say: "the everyday object alone, huge and close, bursting with money; you step in beside it halfway through the line" },
  { mood: "nervous", say: "you hurry across the picture with your arms full of money, bills falling behind you, towards the object" },
  { mood: "smug", say: "you stand on top of the pile of money, high over the others, with the object at your feet" },
  { mood: "shock", say: "the object overflows and the money climbs up round you to your chest" },
  { mood: "greedy", say: "face to face with another person, seen from the side, the money passing from one to the other" },
];

// Where it happens (user, 2026-12-15: "different for each video… desert or snow"): its own sky, land, ground and weather.
// The sunny town is the steps videos' own (the reference reel's), so the dark how-to rotation stays as it was.
// The steps videos' sunny places (user, 2026-12-16: "same house, same world… same scenes in other projects"); kept out of the how-tos.
export const STEPS_PLACES: SettingName[] = ["suburb", "downtown", "seaside", "mountain", "southwest", "countryside"];
const PLACES = (Object.keys(SETTINGS) as SettingName[]).filter((x) => !STEPS_PLACES.includes(x));
export type Looks = { you: Person; villain: Person; opening: (typeof OPENINGS)[number]; setting?: SettingName }; // no setting: made before 2026-12-15
export const looksAt = (n: number): Looks => ({ you: YOUS[n % YOUS.length], villain: VILLAINS[n % VILLAINS.length], opening: OPENINGS[n % OPENINGS.length], setting: PLACES[n % PLACES.length] });
// Steps videos (2026-12-16): no troublemaker; the second person is your partner, another everyday person, the whole video long.
// Every opening ends close on your two faces by the hook's last words.
export const STEPS_OPENINGS: Looks["opening"][] = [
  { mood: "happy", say: "high over the place looking down, then dropping to the two of you in front of the thing the hook names, close on your faces by its last words" },
  { mood: "laugh", say: "the thing the hook names fills the picture up close, then the camera pulls back to show the two of you beside it, close on your faces by its last words" },
  { mood: "proud", say: "the two of you walk side by side toward the camera carrying the thing the hook is about while the camera backs away in front of you, stopping close on your faces by its last words" },
  { mood: "smile", say: "seen from outside through a window or an open door, then the camera moves in through it to the two of you, close on your faces by its last words" },
  { mood: "nervous", say: "low at ground level looking up at the two of you over the thing the hook names, then rising to your faces by its last words" },
  { mood: "confused", say: "behind the two of you as you look at the thing the hook names, then swinging round in front of you, close on your faces by its last words" },
];
// The one used longest ago (never used first), so no steps video repeats the last ones' place or opening.
export const leastUsed = <T>(all: T[], used: T[], key: (x: T) => string = String): T =>
  all.reduce((best, x) => (used.map(key).lastIndexOf(key(x)) < used.map(key).lastIndexOf(key(best)) ? x : best));
export const stepsLooksAt = (n: number, past: Looks[] = []): Looks => ({
  you: YOUS[n % YOUS.length],
  villain: YOUS[(n + 3) % YOUS.length],
  opening: leastUsed(STEPS_OPENINGS, past.map((l) => l.opening), (o) => o.say),
  setting: leastUsed(STEPS_PLACES, past.flatMap((l) => (l.setting ? [l.setting] : []))),
});
export const settingSay = (l?: Looks) => (l?.setting ? SETTINGS[l.setting].say : "a dark place at night");
const file = (id: string) => dir(id, "looks.json");
export const looksOf = (id: string): Looks | undefined => (existsSync(file(id)) ? readJson<Looks>(file(id)) : undefined);
// Picked once, when the script is first written, and kept through every redo.
// shortcut: counts the how-tos still in the office, so archiving or deleting one can bring a look back sooner.
export function pickLooks(id: string, layout: Layout = "howto"): Looks {
  const had = looksOf(id);
  if (had) return had;
  const n = list().filter((p) => p.id !== id && existsSync(file(p.id))).length;
  const past = list().filter((p) => p.id !== id && p.layout === "steps" && existsSync(file(p.id))).map((p) => looksOf(p.id)!);
  const looks = layout === "steps" ? stepsLooksAt(n, past) : looksAt(n);
  writeJson(file(id), looks);
  return looks;
}
