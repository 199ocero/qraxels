import { z } from "zod";
import { CAMERAS, SCENE_SFX } from "../remotion/mono.ts";

export const SECTIONS = ["hook", "story", "dip", "turn", "rise", "peak", "landing"] as const;
// Explained videos (prompts/script-explained.md): a question, its context, the idea named, an example, what to do,
// the honest limit, the close.
export const EXPLAINED_SECTIONS = ["hook", "context", "idea", "example", "how", "caveat", "close"] as const;
// Explained Shorts are told as one story (prompts/script-explained.md); "built" videos keep EXPLAINED_SECTIONS.
// It ends on the payoff, cut off mid-sentence so the Short loops: the story shows the idea, nobody lectures it.
export const STORY_SECTIONS = ["hook", "stakes", "doubt", "clues", "payoff"] as const;
// Shorts (prompts/script-short.md), told with the method of the RicksClips samples the user gave (2026-12-03): a crazy-
// looking action, the stakes, the doubters, the clues, and the payoff that explains it, cut off so it loops.
export const SHORT_SECTIONS = ["hook", "stakes", "doubt", "clues", "payoff"] as const;
// "How to build" money Shorts (prompts/script-howto.md): the simple start, then problem and fix in turn, then the close.
export const HOWTO_SECTIONS = ["hook", "problem", "fix", "close"] as const;
// "In this town" dramas (prompts/script-drama.md, 2026-12-12): the funny hook, the setup that plants callbacks, the secret goal
// counted out loud, the doubt, the twist, the truth they left behind, and the payoff.
export const DRAMA_SECTIONS = ["hook", "setup", "goal", "doubt", "twist", "truth", "payoff"] as const;
// Barangay comedy episodes (prompts/script-barangay.md, 2026-12-12): the hook that names the event, the neighbors one quirk
// each, the setup where someone sees a chance, and the punchline that takes it away.
export const BARANGAY_SECTIONS = ["hook", "neighbors", "setup", "punchline"] as const;
// Steps videos (prompts/script-steps.md, 2026-12-16): the "Do not" hook, why, the "N steps" promise, the steps, the payoff, the close.
export const STEPS_SECTIONS = ["hook", "why", "promise", "step", "payoff", "close"] as const;

// Story Shorts' cast (prompts/script-explained.md): each named character's look, picked from fixed lists so every
// scene draws them the same (the toy figure, remotion/components/Figure3D.tsx toyRig; user-approved 2026-11-27).
export const CAST_COLORS = { red: "#e0453a", orange: "#f08a24", yellow: "#f2c230", green: "#2fbf4a", teal: "#2bb3a3", blue: "#3d7fe0", purple: "#7a3cf0", pink: "#e46aa6", white: "#ececec" } as const;
export const CAST_ACCENTS = { ...CAST_COLORS, lime: "#d8ff3a", gold: "#f2c230", black: "#1c1c1c" } as const;
export const CAST_PANTS = { denim: "#5b80aa", charcoal: "#2b2b33", khaki: "#c9b68a", black: "#1c1c1c", cream: "#e8dcc4" } as const;
export const CAST_SHOES = { white: "#f2f2f2", black: "#1c1c1c" } as const;
// Mirrors HATS in remotion/components/Figure3D.tsx (server/core.test.ts keeps them equal).
export const CAST_HATS = ["captain", "police", "hardhat", "chef", "straw", "crown", "tophat"] as const;
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
export const CastMember = z.object({
  // How drawings refer to them: cast.shopkeeper.
  name: z.string().regex(/^[a-z][a-z_]{1,20}$/, "one lower-case word like shopkeeper, rival, mom (underscores allowed)"),
  color: z.enum(keys(CAST_COLORS)),
  top: z.enum(["hoodie", "suit"]),
  hat: z.enum(CAST_HATS).optional(),
  item: z.enum(["apron", "glasses", "scarf"]).optional(),
  accent: z.enum(keys(CAST_ACCENTS)),
  pants: z.enum(keys(CAST_PANTS)),
  shoes: z.enum(keys(CAST_SHOES)),
});
export type CastMember = z.infer<typeof CastMember>;
// What a drawing spreads into hooded(): hooded({ ...cast.shopkeeper, pose, mood }).
export const lookOf = (m: CastMember) => ({
  color: CAST_COLORS[m.color],
  outfit: m.top === "suit" ? ("suit" as const) : m.item,
  ...(m.hat ? { hat: m.hat } : {}),
  accent: CAST_ACCENTS[m.accent],
  pants: CAST_PANTS[m.pants],
  shoes: CAST_SHOES[m.shoes],
});
export type Look = ReturnType<typeof lookOf>;
export const castLooks = (cast: CastMember[] = []) => Object.fromEntries(cast.map((m) => [m.name, lookOf(m)]));

// Shape only; hand edits are checked against this (the editor shows the length warning instead).
export const ScriptShape = z.object({
  title: z.string().min(1).max(70),
  // Long videos: two more titles for YouTube's Test & Compare, each drawn its own thumbnail (prompts/script-long.md).
  alt_titles: z.array(z.string().min(1).max(70)).max(2).optional(),
  // The calm styles: the question for the pinned comment, tied to the video's take (written to comment.txt).
  pinned_comment: z.string().min(1).max(200).optional(),
  // "How to build" Shorts: the build as 4–8 plain steps for the post's description (required there by the script job).
  steps: z.array(z.string().min(1).max(140)).min(4).max(8).optional(),
  // Steps videos: the Facebook caption, the first lines as spoken, and 4–6 topic hashtags under it (the reference reel's).
  caption: z.string().min(1).max(300).optional(),
  hashtags: z.array(z.string().regex(/^#[A-Za-z0-9]{2,30}$/)).min(4).max(6).optional(),
  // Dramas: the callback, the line or thing that comes back and means something else at the end (captioned in red).
  refrain: z.string().min(3).max(40).optional(),
  hook: z.string().min(1),
  analogy: z.string().min(1),
  analogy_breaks_down: z.string().min(1),
  // section: where the beat sits in the speech's wave (prompts/script-mono.md). Optional here so older and
  // hand-edited scripts still load; the script job requires it.
  // chapter: long videos only, the title of the chapter this beat belongs to (consecutive beats share it).
  beats: z.array(z.object({ section: z.enum(SECTIONS).or(z.enum(EXPLAINED_SECTIONS)).or(z.enum(STORY_SECTIONS)).or(z.enum(SHORT_SECTIONS)).or(z.enum(["hook", "context", "escalation", "question", "twist"])).or(z.enum(HOWTO_SECTIONS)).or(z.enum(DRAMA_SECTIONS)).or(z.enum(BARANGAY_SECTIONS)).or(z.enum(STEPS_SECTIONS)).or(z.enum(["bond", "hurt", "loss"])).optional(), chapter: z.string().min(1).max(40).optional(), narration: z.string().min(1), visual_idea: z.string().min(1), place: z.string().min(1).max(40).optional(), silence: z.number().min(0).max(6).optional(), card: z.string().min(1).max(34).optional() })).min(4).max(80), // place: how-tos only, where it happens; silence: dramas, seconds without a word after the beat; card: steps videos, the sign at the top ("STEP 1 · BUY ALONE")
  flagged_claims: z.array(z.string()),
  // Story Shorts only: every named character's look (required there, see StoryScript).
  cast: z.array(CastMember).max(4).optional(),
  estimated_seconds: z.number().min(25).max(720),
});
// The model's own estimate is unreliable; count words so the video lands at the style's length.
// Words of an integer said aloud: 1,400 = "one thousand four hundred" = 4.
const sayInt = (n: number): number =>
  n < 20 ? 1 : n < 100 ? (n % 10 ? 2 : 1) : n < 1000 ? 2 + (n % 100 ? sayInt(n % 100) : 0)
  : n < 1e6 ? sayInt(Math.floor(n / 1000)) + 1 + (n % 1000 ? sayInt(n % 1000) : 0)
  : sayInt(Math.floor(n / 1e6)) + 1 + (n % 1e6 ? sayInt(n % 1e6) : 0);
// A token as the voice says it: "$2,480" is 6 words, "124%" is 5, "3.5%" is 4 (2026-12-16: a 153-word script with many
// numbers ran 62.5 s because each number counted as one word). shortcut: years like 1792 count as 6, not 3; fine for money reels.
export const spokenWords = (text: string) =>
  text.replace(/\[[^\]]*\]/g, " ").split(/\s+/).filter(Boolean).reduce((sum, w) => {
    const m = w.match(/^[^\w$]*(\$)?(\d[\d,]*)(\.\d+)?(%)?/);
    return sum + (m ? sayInt(Number(m[2].replace(/,/g, ""))) + (m[3] ? m[3].length : 0) + (m[1] ? 1 : 0) + (m[4] ? 1 : 0) : 1);
  }, 0);
const scriptOf = (min: number, max: number, secs: string) =>
  ScriptShape.superRefine((s, ctx) => {
    // [tags] are voice direction (story Shorts), not spoken words; numbers count as the words said aloud.
    const words = spokenWords(s.beats.map((b) => b.narration).join(" "));
    if (words < min || words > max)
      ctx.addIssue({ code: "custom", path: ["beats"], message: `narration is ${words} words; it must be ${min}–${max} words total (${secs} seconds spoken)` });
  });
// Read fast with short pauses (~2.7 words/s), so it needs 240–320 words to fill 90–120 s.
export const Script = scriptOf(240, 320, "90–120");
// Explained and built: read calmly with pauses at ~2.25 words/s (measured), so 210–270 words fill 95–120 s.
export const ExplainedScript = scriptOf(210, 270, "95–120");
// Shorts: a story in full sentences, one Inworld take in the "ricks" voice at SHORT_TEMPO 1.15 (~2.5 words/s; 1.3 read ~2.8, measured
// 2026-12-04; measured ~3.15 words/s on 2026-12-09: 141 words read in 44.2 s), so 155–180 words is ~49–57 s. Facebook
// (2026-12-09): "You received 421% more views when posting 45–60 second reels", and five 120–150-word Shorts ended at 43.9–45.0 s. Facebook (2026-12-05): copper and wine both held flat through the suspense
// and bled after the reveal, so the tail after the reveal is cut (AFTER_TURN_MAX), which shortens the whole Short.
export const ShortScript = scriptOf(160, 180, "51–57"); // reels are 50–60 s only (user, 2026-12-16)
export const HowtoScript = scriptOf(155, 172, "53–58"); // 178 words ran 60.5 s; reels are 50–60 s only (2026-12-16)
// Steps are full of numbers; counted as spoken they read ~2.9 words/s (182 = 62.5 s, 173 = 60.2 s on 2026-12-16), so 148–168 is ~51–58 s.
export const StepsScript = scriptOf(148, 168, "51–58");
// "In this town" dramas (2026-12-12): the Inworld roblox_rant voice, plain at speed 1, read 3.2 words/s, so 460–570 words
// is ~2:25–3:00 (the viral reference: 590 words in 178 s).
export const DramaScript = scriptOf(460, 570, "145–180");
// Barangay episodes: the same plain voice (~3.3 words/s with the pauses), 150–190 words is ~47–58 s (Facebook's 45–60 s).
export const BarangayScript = scriptOf(165, 195, "50–59"); // reels are 50–60 s only (2026-12-16)
// Story Shorts: told fast (~3.3 words/s like the reference channel, short pauses), 200–240 words is 60–75 s.
export const StoryScript = scriptOf(200, 240, "60–75").superRefine((s, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: "custom", path: ["cast"], message });
  if (!s.cast?.length) return bad("give the cast: every named character's look");
  const twice = (k: (m: CastMember) => string) => s.cast!.map(k).filter((v, i, a) => a.indexOf(v) !== i);
  if (twice((m) => m.name).length) bad(`each cast name once: ${twice((m) => m.name).join(", ")}`);
  if (twice((m) => m.color).length) bad(`each character its own colour; ${twice((m) => m.color).join(", ")} is used twice`);
  // Told apart at a glance: a suit, a hat or an item, not only a colour.
  for (const m of s.cast!) if (m.top !== "suit" && !m.hat && !m.item) bad(`${m.name} needs something that marks their role: a hat, an item (apron, glasses, scarf) or the suit`);
});
export type Script = z.infer<typeof ScriptShape>;
// Blender Shorts (prompts/script-blender.md), the Ricks Clips method: a strange fact, "You see," context, an escalation
// ladder where every fix backfires bigger, the question, then the twist that names the idea once; cut mid-sentence to loop.
export const BLENDER_SECTIONS = ["hook", "context", "escalation", "question", "twist"] as const;
// The Blender cast's extra looks (blender/kit/figure.py: HAIRS, HAIR_COLORS, FACIAL, REAL_HATS + the older hats).
export const BLENDER_HATS = ["captain", "police", "hardhat", "chef", "straw", "crown", "tophat", "cap", "beanie", "cowboy", "headphones", "fedora"] as const;
export const HAIRS = ["short", "side_part", "buzz", "curly", "bun", "ponytail", "long", "spiky", "bald_sides"] as const;
export const HAIR_COLORS = ["black", "brown", "blonde", "red", "grey", "white"] as const;
export const FACIAL = ["mustache", "beard", "sideburns"] as const;
export const BlenderCastMember = CastMember.extend({
  // jersey: a ballplayer's button-front shirt with the number on the chest (a sports story's athletes, past or present)
  top: z.enum(["hoodie", "suit", "jersey"]),
  number: z.number().int().min(0).max(99).optional(),
  hat: z.enum(BLENDER_HATS).optional(),
  hair: z.enum(HAIRS).optional(),
  hair_color: z.enum(HAIR_COLORS).optional(),
  facial: z.enum(FACIAL).optional(),
});
export type BlenderCastMember = z.infer<typeof BlenderCastMember>;
// What blender/kit/figure.py Figure takes for a cast member: lookOf() plus the hair and facial hair.
export const blenderLookOf = (m: BlenderCastMember) => ({
  ...lookOf(m as CastMember),
  ...(m.top === "jersey" ? { outfit: "jersey", number: m.number ?? 0 } : {}),
  ...(m.hair ? { hair: m.hair, hair_color: m.hair_color ?? "brown" } : {}),
  ...(m.facial ? { facial: m.facial, facial_color: m.hair_color ?? "brown" } : {}),
});
// Told fast like the reference (~3.3 words/s): 180–210 words is about 55–65 s. Its own shape: the cast may use the
// Blender looks (hair, the real hats, facial hair).
export const BlenderScript = ScriptShape.extend({ cast: z.array(BlenderCastMember).min(1).max(4) }).superRefine((s, ctx) => {
  const words = s.beats.map((b) => b.narration.replace(/\[[^\]]*\]/g, " ")).join(" ").split(/\s+/).filter(Boolean).length;
  if (words < 180 || words > 210) ctx.addIssue({ code: "custom", path: ["beats"], message: `narration is ${words} words; it must be 180–210 words total (55–65 seconds spoken)` });
  const names = s.cast.map((m) => m.name);
  const twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length) ctx.addIssue({ code: "custom", path: ["cast"], message: `each cast name once: ${twice.join(", ")}` });
});
export type BlenderScript = z.infer<typeof BlenderScript>;

const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;
// A long script's chapter titles, in order.
export const chaptersOf = (s: Script) => [...new Set(s.beats.flatMap((b) => (b.chapter ? [b.chapter] : [])))];
// Long: 1100–1400 words at ~2.25 words/s is 8–10 minutes (8+ minutes allows mid-roll ads). Each chapter is 150–280
// words, i.e. 60–120 s: a chapter is cut into its own Short later, so it has to stand on its own.
export const LongScript = scriptOf(1100, 1400, "8–10 minutes").superRefine((s, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: "custom", path: ["beats"], message });
  if (s.beats.some((b) => !b.chapter)) return bad("give every beat its chapter title");
  const titles = chaptersOf(s);
  // A title that comes back after another chapter started means the chapters are interleaved.
  const runs = s.beats.filter((b, i) => i === 0 || b.chapter !== s.beats[i - 1].chapter).length;
  if (runs !== titles.length) bad("each chapter's beats must be together, in one run; never come back to an earlier chapter");
  if (titles.length < 5 || titles.length > 7) bad(`write 5–7 chapters, not ${titles.length}`);
  for (const t of titles) {
    const n = wordCount(s.beats.filter((b) => b.chapter === t).map((b) => b.narration).join(" "));
    if (n < 150 || n > 280) bad(`chapter "${t}" is ${n} words; each chapter must be 150–280 words`);
  }
});
const label = z.string().min(1).max(28);
// A money/number counter that ticks up ("NET WORTH" $0 → $63,930).
const stat = z.object({ label: z.string().min(1).max(20), to: z.number().int().min(0).max(1e9), from: z.number().int().min(0).max(1e9).optional(), prefix: z.string().max(2).optional() });

// History and engineering pictures for the "built" series (remotion/components/{Ancient,Built,Relics}.tsx); label-only too.
export const HISTORY = [
  "Giza", "Sledge", "Obelisk", "Aqueduct", "Arch", "Colosseum", "GreatWall", "Stonehenge", "Lever", "Pulley", "Treadwheel", "Screw", "Waterwheel", "Trebuchet", "Sundial", "Trireme", "Quarry", "Scroll", "Tablet", "Ruins", "Dig", "Tomb", "Hieroglyphs", "Moai", "Road", "Canal", "Printing", "Steam", "Telegraph", "Dome",
  "Masonry", "Concrete", "Buttress", "Castle", "Petra", "Terraces", "StepPyramid", "Pagoda", "IronTower", "Suspension", "Dam", "Borer", "Rails", "Skeleton", "Hypocaust", "Windcatcher", "Qanat", "Stepwell", "Sewer",
  "Antikythera", "WaterClock", "Loom", "Potter", "Casting", "Pendulum", "Locomotive", "Airship", "Biplane", "Obscura", "Cannon", "SiegeTower", "BatteringRam", "Longship", "Caravan", "Nazca", "Rosetta", "Terracotta", "Mummy", "Shipwreck", "CavePaint", "TreeRings", "HalfLife", "Lidar",
] as const;

// Economy and prices pictures (remotion/components/Economy.tsx); label-only too.
export const ECONOMY = [
  "GasPump", "Cart", "Feast", "PowerMeter", "Pylons", "Servers", "Truck", "Barrel", "Port", "Toll", "RateDial", "CentralBank", "ForSale", "Mortgage", "Gold", "SaleMonth", "Doorbuster", "Assistant", "Appetite", "Layoff", "Spillover", "Shrink", "Vise", "Supply", "Dollar", "PowerBill", "Strait", "Parcels", "Funnel", "Queue", "Robot", "Snacks", "Race", "Valve", "Squeeze", "Flood",
  "TwoPrices", "Profile", "Watching", "ShelfLabel", "MenuBoard", "DriveThru", "Limited", "Hog", "TopTen", "AgeCurve", "Distribution", "ThenNow", "Receipts", "Sticker", "Thermostat", "LockedIn", "HandOff", "ForYou", "Memo", "Tractor", "BathScale", "WasNow",
] as const;

// Picture scenes whose only prop is an optional label (remotion/components/{Money,Mind,Nature,Action,Life,Ancient}.tsx).
export const LABELED = [
  ...HISTORY,
  ...ECONOMY,
  "Piggy", "Vault", "Receipt", "Card", "Stacks", "Paycheck", "Cubicle", "Coffee", "Laptop", "Inbox", "Shop", "Deal", "Leak", "Candles", "Dice", "Slots", "BallChain", "Pyramid", "Printer", "Pie", "Magnet", "Faucet", "Meter", "Conveyor", "Gears", "PunchClock", "Tag", "Crown", "Trophy", "Podium", "Lottery",
  "Brain", "Cloud", "Maze", "Book", "Alarm", "Couch", "Pings", "Sleep", "Meditate", "Journal", "Mask", "Shadow", "Cage", "OutBox", "Glass", "Iceberg", "Compass", "Route", "Vision", "Footsteps", "Zone", "Slingshot", "Spring", "Seesaw", "Juggle", "Tightrope", "Fog", "Megaphone", "Pointing", "Puppet",
  "Sunrise", "Moon", "Autumn", "Surf", "Volcano", "Eclipse", "Ridge", "Drip", "Desert", "Snow", "Campfire", "Lighthouse", "Boat", "Anchor", "Island", "Cave", "Sprout", "Bloom", "Cocoon", "Bird", "Upstream", "Waterfall", "Stars", "Wish", "Orbit", "Globe", "Windmill", "Leap", "Sink", "Ice",
  "Sword", "Shield", "Anvil", "Fire", "Breakthrough", "Hurdles", "TugOfWar", "Rope", "Pushup", "JumpRope", "Swim", "Bike", "Finish", "Start", "Countdown", "Press", "Atlas", "Tunnel", "Escalator", "Elevator", "Umbrella", "Fist", "Heartbeat", "Parachute", "Pit", "Ceiling", "Fly", "Tornado", "Chess", "Cards",
  "Fuse", "Snowball", "Wrecking", "Giant", "Echoes", "Hand", "Gate", "Confetti", "Fireworks", "Gift", "Letter", "Suitcase", "Plane", "House", "Skyline", "Crane", "Blueprint", "Ripple", "Mic", "Vlog", "Loading", "Likes", "Candle", "Bench", "Grave", "Cake", "Ages", "Kite", "Balloon", "Lead",
] as const;

// One entry per Remotion component in remotion/components. Claude picks from these, never writes code.
export const SceneVisual = z.discriminatedUnion("component", [
  z.object({ component: z.literal(LABELED), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Heights"), props: z.object({ items: z.array(z.object({ name: z.string().min(1).max(12), meters: z.number().positive().max(10000) })).min(2).max(4) }) }),
  z.object({ component: z.literal("Timeline"), props: z.object({ events: z.array(z.object({ year: z.string().min(1).max(10), label: z.string().min(1).max(16) })).min(2).max(5) }) }),
  z.object({ component: z.literal("HookCard"), props: z.object({ title: z.string().min(1).max(60), subtitle: z.string().max(80).optional() }) }),
  z.object({ component: z.literal("Callout"), props: z.object({ text: z.string().min(1).max(90), emphasis: z.string().max(30).optional() }) }),
  z.object({ component: z.literal("Crowd"), props: z.object({ ending: z.enum(["alone", "stands"]).optional() }) }),
  z.object({ component: z.literal("PullUp"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Grind"), props: z.object({ stat: stat.optional() }) }),
  z.object({ component: z.literal("RainWalk"), props: z.object({ sign: z.string().min(1).max(14).optional(), stat: stat.optional() }) }),
  z.object({ component: z.literal("Climb"), props: z.object({ steps: z.array(z.string().min(1).max(12)).min(2).max(5) }) }),
  z.object({ component: z.literal("Run"), props: z.object({ goal: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("BigWord"), props: z.object({ word: z.string().min(1).max(12) }) }),
  z.object({ component: z.literal("Split"), props: z.object({ left: z.string().min(1).max(12), right: z.string().min(1).max(12) }) }),
  z.object({ component: z.literal("Lift"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Boxing"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Fall"), props: z.object({}) }),
  z.object({ component: z.literal("Summit"), props: z.object({ flag: z.string().min(1).max(12).optional() }) }),
  z.object({ component: z.literal("Clock"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Chart"), props: z.object({ label: z.string().min(1).max(16).optional(), trend: z.enum(["up", "down", "comeback"]).optional() }) }),
  z.object({ component: z.literal("Cash"), props: z.object({ stat: stat.optional() }) }),
  z.object({ component: z.literal("Plan"), props: z.object({ items: z.array(z.string().min(1).max(14)).min(2).max(4) }) }),
  z.object({ component: z.literal("Car"), props: z.object({ sign: z.string().min(1).max(14).optional() }) }),
  z.object({ component: z.literal("Phone"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Calendar"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Door"), props: z.object({ label: z.string().min(1).max(12).optional() }) }),
  z.object({ component: z.literal("Bricks"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Traffic"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Dominoes"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Hourglass"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Rocket"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Tree"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Window"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Wheel"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Chains"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Ladder"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Bridge"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Storm"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Mirror"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Target"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Bulb"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Boulder"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Wallet"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Lock"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Puzzle"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Train"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Bars"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Gauge"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Stage"), props: z.object({ label: z.string().min(1).max(16).optional() }) }),
  z.object({ component: z.literal("Jar"), props: z.object({ stat: stat.optional() }) }),
  z.object({ component: z.literal("Battery"), props: z.object({ label: z.string().min(1).max(16).optional(), drain: z.boolean().optional() }) }),
  z.object({ component: z.literal("Fork"), props: z.object({ left: z.string().min(1).max(12), right: z.string().min(1).max(12) }) }),
  z.object({ component: z.literal("Rush"), props: z.object({}) }),
  z.object({ component: z.literal("Scale"), props: z.object({ left: z.string().min(1).max(12), right: z.string().min(1).max(12) }) }),
]);

export const Scene = z
  .object({
    purpose: z.enum(["hook", "setup", "explain", "payoff", "outro"]),
    narration: z.string().min(1),
    // Calm styles: this scene's own picture, drawn fresh for it (server/bots/draw.ts). The component and props
    // below are the fallback when there's no shot or the drawing fails.
    shot: z.string().min(1).max(400).optional(),
    // The director's call: draw this shot as a three.js scene (prompts/draw-3d.md) rather than flat SVG.
    in3d: z.boolean().optional(),
    speed: z.number().min(0.8).max(1.25).default(1),
    pause_after: z.number().min(0).max(1.5).default(0.3),
    // Motivation style: the word that gets a hit (punch + flash + shake), a scene sound, a camera move.
    hit: z.string().max(30).optional(),
    // Shorts, first scene only: 2–4 words held on screen for the first HEADLINE_SECS in place of the word captions,
    // so the contradiction reads before anyone swipes (the oil Short opened on "HE", "GIANT"; user, 2026-12-03).
    headline: z.string().min(1).max(24).optional(),
    // Shorts, first scene only, optional: a small tease under the captions for the first SUBLINE_SECS ("WAIT FOR WHAT'S
    // INSIDE"), so viewers hold for a payoff that lands at ~30 s (Facebook creator assistant, 2026-12-07).
    subline: z.string().min(1).max(32).optional(),
    // Steps videos: the sign held at the top while the scene plays, "BIG · small" ("STEP 1 · BUY ALONE", "3.5% · DOWN FHA LOAN").
    card: z.string().min(1).max(34).optional(),
    sfx: z.enum(SCENE_SFX).optional(),
    camera: z.enum(CAMERAS).optional(),
    // How the line is delivered: the music and effects dip under calm and quiet lines (remotion/mono.ts ENERGY_DB).
    energy: z.enum(["low", "calm", "high"]).optional(),
    // Long videos: the chapter (1 = first) this scene belongs to, so each chapter can be cut into a Short.
    chapter: z.number().int().min(1).optional(),
    // Filled in by the Narrator from the word timestamps.
    start: z.number().optional(),
    end: z.number().optional(),
  })
  .and(SceneVisual);
export type Scene = z.infer<typeof Scene>;

export const Scenes = z.object({ scenes: z.array(Scene).min(5).max(130) });

// Blender Shorts' scene plan (prompts/scenes-blender.md): one line each, where it happens (scenes in the same location
// share one set and the camera travels inside it), the light, who is on screen with what feeling, and the camera's
// intent: how it moves and the word it lands still on.
export const BLENDER_SETS = ["country_road", "cafe", "office", "house", "ballpark"] as const;
export const LIGHTS = ["day", "golden", "rain", "storm", "night", "sunset", "blue_hour"] as const;
export const MOODS = ["neutral", "happy", "laugh", "smug", "determined", "suspicious", "shock", "scared", "nervous", "angry", "furious", "sad", "crying", "dollar", "dizzy", "love"] as const;
export const MOVES = ["push", "pull", "orbit", "crane", "track", "low", "over_shoulder", "pov", "reveal", "static"] as const;
export const BlenderScene = z.object({
  purpose: z.enum(["hook", "setup", "explain", "payoff", "outro"]),
  narration: z.string().min(1),
  // a location id ("road", "cafe_inside") and the kit set it is built from
  location: z.string().regex(/^[a-z][a-z0-9_]{1,24}$/),
  set: z.enum(BLENDER_SETS),
  light: z.enum(LIGHTS),
  shot: z.string().min(1).max(400),
  cast: z.array(z.object({ name: z.string(), mood: z.enum(MOODS) })).max(4),
  camera: z.object({ move: z.enum(MOVES), land: z.string().min(1).max(30) }),
  // the big meme face: only on the peak line
  peak: z.boolean().optional(),
  speed: z.number().min(0.8).max(1.25).default(1.15),
  pause_after: z.number().min(0).max(1.5).default(0.1),
  energy: z.enum(["low", "calm", "high"]).optional(),
  hit: z.string().max(30).optional(),
  start: z.number().optional(),
  end: z.number().optional(),
});
export type BlenderScene = z.infer<typeof BlenderScene>;
export const BlenderScenes = z.object({ scenes: z.array(BlenderScene).min(8).max(40) });
export type Scenes = z.infer<typeof Scenes>;

// The fact checker's verdict on each flagged claim (prompts/factcheck.md), found with web search.
export const FactCheck = z.object({
  claims: z.array(
    z.object({
      claim: z.string().min(1),
      verdict: z.enum(["confirmed", "wrong", "unsure"]),
      // What's actually true, phrased to replace the claim; only for "wrong".
      correction: z.string().optional(),
      source: z.string().optional(),
    }),
  ),
});
export type FactCheck = z.infer<typeof FactCheck>;

// Today's facts for a calm video, looked up before Sky writes (prompts/research.md): memory can't know this year's numbers.
export const Research = z.object({
  news: z.string(),
  facts: z.array(z.object({ fact: z.string().min(1), date: z.string().min(1), source: z.string().min(1) })).min(1).max(15),
});
export type Research = z.infer<typeof Research>;

// A cover looked at the size a phone shows it (prompts/cover-check.md); `note` says what to redraw when it fails.
export const CoverCheck = z.object({ ok: z.boolean(), note: z.string() });

// Topic ideas for the channel (prompts/pitch.md), each already packaged with its title and opening line.
// Shorts are true money stories with big stakes, told the RicksClips way (user, 2026-12-03).
export const SERIES = ["Cons & scams", "Heists & bluffs", "Big bets", "Clever business", "How to build"] as const;
export const Pitch = z.object({
  ideas: z.array(z.object({
    title: z.string().min(1).max(70),
    hook: z.string().min(1),
    series: z.enum(SERIES),
    why_now: z.string().min(1),
    layout: z.enum(["short", "long", "howto"]),
  })).min(5).max(10),
});
export type Pitch = z.infer<typeof Pitch>;

export const Review = z.object({
  ok: z.boolean(),
  issues: z.array(z.string()),
  // Full replacement scene list when ok=false; must keep narration unchanged so the audio still matches.
  scenes: z.array(Scene).optional(),
  // Drawn scenes to draw again (scene numbers as in the still names), each with what to change.
  redraw: z.array(z.object({ scene: z.number().int().min(1), note: z.string().min(1) })).optional(),
});
export type Review = z.infer<typeof Review>;

export const Word = z.object({ word: z.string(), start: z.number(), end: z.number(), scene: z.number().int() });
export type Word = z.infer<typeof Word>;
