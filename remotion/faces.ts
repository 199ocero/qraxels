import { INK, frameOf, paintGlasses, paintMustache, paintWrinkles, type Look } from "./people2d.ts";

// The big cartoon feelings of the "how to build" people (user, 2026-12-11: "more expression to the face"): whole-face
// drawings that shake, blink, sweat and steam, painted by people2d.ts in place of the Pinoy drama's calm ones.
// y is up, in the head's own units: 1 is its radius, [0, 0] its middle.

type Ctx = CanvasRenderingContext2D;
export const FEELINGS = {
  neutral: "calm", smile: "friendly", happy: "big open smile", laugh: "head back, roaring with laughter, tears in the eyes", proud: "eyes closed, chin up", smug: "half-closed eyes, one brow up, a crooked smirk",
  evil: "a plan: slanted eyes, a wide grin full of teeth", greedy: "dollar signs in the eyes, tongue out", shock: "eyes popping, jaw dropped", scared: "wide eyes, chattering teeth, sweat flying", nervous: "eyes darting, one drop of sweat",
  sad: "drooping eyes, trembling lip", cry: "wailing with streams of tears", angry: "brows down, tight mouth", furious: "red face, gritted teeth, steam from the ears", confused: "one eye big, a question mark over the head", tired: "heavy eyelids with bags under them", asleep: "eyes shut, mouth a little open",
} as const;
export type Feeling = keyof typeof FEELINGS;
// How far the head tips back (+) or hangs (-), and whether the feeling never sits still.
export const CARRIES: Partial<Record<Feeling, { nod?: number; shake?: boolean }>> = {
  laugh: { nod: 0.13, shake: true }, proud: { nod: 0.12 }, smug: { nod: 0.06 }, evil: { nod: -0.07, shake: true }, greedy: { nod: -0.03, shake: true }, shock: { nod: 0.05, shake: true }, scared: { nod: 0.03, shake: true },
  nervous: { shake: true }, sad: { nod: -0.12, shake: true }, cry: { nod: 0.08, shake: true }, angry: { nod: -0.07 }, furious: { nod: -0.06, shake: true }, confused: { nod: 0.07, shake: true }, tired: { nod: -0.1 }, asleep: { nod: -0.16, shake: true }, happy: { nod: 0.04 },
};
// take: 0 to 1 through the squash and stretch as the feeling arrives; beat: frames, for what keeps moving.
export type Face = { feeling: Feeling; take: number; beat: number; blink: boolean; turn: number; mirrored: boolean; talk?: number; gaze?: [number, number]; variant?: number }; // talk: how open the speaking mouth is, 0 shut; variant: which of a feeling's drawings (user, 2026-12-16: the faces kept repeating)

// The head's squash as a new feeling lands: down, over the top, and still.
export const squashOf = (take: number) => 1 - 0.17 * Math.sin(Math.min(1, take / 0.45) * Math.PI) + (take > 0.45 ? 0.1 * Math.sin(((take - 0.45) / 0.55) * Math.PI) : 0);

export function paintFeeling(g: Ctx, look: Look, skin: string, { feeling: m, beat, blink, turn, mirrored, talk = 0, gaze: [gx, gy] = [0, 0], variant = 0 }: Face) {
  const v = (((variant % 3) + 3) % 3) as 0 | 1 | 2; // happy, laugh, proud, nervous and shock have three drawings each
  const { r, head } = frameOf(look);
  const L = r * 0.062;
  const s = Math.sin(beat * 0.9), quick = Math.sin(beat * 2.3);
  const cx = turn * 0.3; // the face slides round the head as it turns
  const gap = 0.35 * (1 - turn * 0.16);
  const jitter = m === "scared" ? quick * 0.018 : m === "furious" ? quick * 0.014 : 0;
  const old = look.age === "old";
  g.save();
  g.translate(0, head);
  g.scale(r, r);
  const ink = (w = L, c: string = INK) => { g.strokeStyle = c; g.lineWidth = w / r; g.lineJoin = g.lineCap = "round"; g.stroke(); };
  const fill = (c: string | CanvasGradient) => { g.fillStyle = c; g.fill(); };
  const line = (pts: [number, number][]) => { g.beginPath(); g.moveTo(...pts[0]); if (pts.length === 3) g.quadraticCurveTo(2 * pts[1][0] - (pts[0][0] + pts[2][0]) / 2, 2 * pts[1][1] - (pts[0][1] + pts[2][1]) / 2, ...pts[2]); else pts.slice(1).forEach((p) => g.lineTo(...p)); };
  const oval = (x: number, y: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); };

  // the skin goes red or pale with it
  const tint = { furious: "rgba(206,30,18,.5)", angry: "rgba(206,50,24,.2)", scared: "rgba(110,140,190,.3)", shock: "rgba(230,225,235,.2)" }[m as string];
  if (tint) { const q = g.createLinearGradient(0, m === "scared" ? 1 : -1, 0, m === "scared" ? -0.6 : 1); q.addColorStop(0, tint); q.addColorStop(1, m === "furious" ? tint : "rgba(0,0,0,0)"); oval(0, 0, 0.98, 0.94); fill(q); }
  g.save(); g.scale(1 / r, 1 / r); g.translate(0, -head); if (old) paintWrinkles(g, look, turn, skin); g.restore();

  g.translate(cx + jitter, 0.02);
  g.save();
  g.scale(1.1, 1.1); // read on a phone, where a head is a fingertip wide
  const eyes = [-1, 1].map((o) => ({ o, x: o * gap, k: 1 - turn * (o < 0 ? 0.1 : 0.18) }));
  const brow = (o: number, x: number, y: number, inner: number, outer = 0, w = 1.9) => { line([[x - o * 0.21, y + inner], [x, y + (inner + outer) / 2 + 0.05], [x + o * 0.21, y + outer]]); ink(L * w, old ? "#4a443f" : INK); };
  const dot = (x: number, k: number, y = 0, size = 1) => { oval(x, y, 0.105 * k * size, 0.165 * size); fill(INK); oval(x + 0.035, y + 0.06 * size, 0.034, 0.042); fill("rgba(255,255,255,.75)"); };
  const arc = (x: number, up: number, w = 0.17, h = 0.15) => { line([[x - w, -up * h * 0.45], [x, up * h * 0.6], [x + w, -up * h * 0.45]]); ink(L * 1.8); };
  // a round white eye; lid: how much of the top is covered, slant: its inner end lower (+) or higher (-)
  const white = (o: number, x: number, k: number, { w = 0.2, h = 0.25, pupil = 0.085, look: [px, py] = [0, 0], lid = 0, slant = 0, under = 0 }: { w?: number; h?: number; pupil?: number; look?: [number, number]; lid?: number; slant?: number; under?: number } = {}) => {
    g.save();
    oval(x, 0, w * k, h); fill("#fdf9ee"); g.save(); g.clip();
    lid = Math.max(0, lid - Math.max(0, gy) * 0.35); // looking up lifts a heavy lid, or the glance hides under it
    if (pupil) { px += gx * w * 0.45; py += gy * h * 0.4; oval(x + px, py, pupil * k, pupil * 1.2); fill(INK); oval(x + px + pupil * 0.3, py + pupil * 0.45, pupil * 0.34, pupil * 0.34); fill("#fff"); }
    const top = h - lid * 2 * h;
    if (lid) { g.beginPath(); g.moveTo(x - o * w * 1.3, top - slant * h); g.lineTo(x + o * w * 1.3, top + slant * h); g.lineTo(x + o * w * 1.3, 1); g.lineTo(x - o * w * 1.3, 1); g.closePath(); fill(skin); ink(L * 1.5); }
    if (under) { g.beginPath(); g.ellipse(x, -h * 1.9 + under * h * 1.2, w * 1.6, h, 0, 0, 7); fill(skin); ink(L); }
    g.restore(); oval(x, 0, w * k, h); ink(L * 1.15); g.restore();
  };
  const my = -0.46;
  // an open mouth: top edge bowed by `smile` (+ up at the ends), teeth along the top, a tongue in it
  const mouth = (w: number, h: number, smile: number, { teeth = true, tongue = true, x = 0, y = my }: { teeth?: boolean; tongue?: boolean; x?: number; y?: number } = {}) => {
    const shape = () => { g.beginPath(); g.moveTo(x - w, y + smile); g.quadraticCurveTo(x, y - smile * 0.5, x + w, y + smile); g.bezierCurveTo(x + w * 0.95, y - h * 1.1, x + w * 0.45, y - h, x, y - h); g.bezierCurveTo(x - w * 0.45, y - h, x - w * 0.95, y - h * 1.1, x - w, y + smile); g.closePath(); };
    shape(); fill("#3d1512"); g.save(); g.clip();
    if (tongue) { oval(x, y - h * 1.02, w * 0.6, h * 0.48); fill("#cf5a4c"); }
    if (teeth) { g.beginPath(); g.moveTo(x - w, y + 0.3); g.lineTo(x - w, y + smile - 0.075); g.quadraticCurveTo(x, y - smile * 0.5 - 0.11, x + w, y + smile - 0.075); g.lineTo(x + w, y + 0.3); g.closePath(); fill("#fdf9ee"); }
    g.restore(); shape(); ink(L * 1.25);
  };
  // a row of clenched teeth; wave bends it, up: a grin (+) or a snarl (-)
  const teeth = (w: number, h: number, up: number, wave = 0) => {
    const top = (u: number) => my + h / 2 + up * u * u + wave * Math.sin(u * 7 + beat);
    const shape = () => { g.beginPath(); for (let i = 0; i <= 16; i++) { const u = i / 8 - 1; g[i ? "lineTo" : "moveTo"](u * w, top(u) - (Math.abs(u) === 1 ? h * 0.3 : 0)); } for (let i = 16; i >= 0; i--) { const u = i / 8 - 1; g.lineTo(u * w, top(u) - h * (1 - 0.35 * u * u)); } g.closePath(); };
    shape(); fill("#fdf9ee"); g.save(); g.clip();
    for (const u of [-0.72, -0.43, -0.14, 0.14, 0.43, 0.72]) { line([[u * w, 1], [u * w, -1]]); ink(L * 0.6); }
    g.beginPath(); for (let i = 0; i <= 16; i++) { const u = i / 8 - 1; g[i ? "lineTo" : "moveTo"](u * w, top(u) - h * 0.5); } ink(L * 0.6);
    g.restore(); shape(); ink(L * 1.25);
  };
  const cheeks = () => { for (const { o, x } of eyes) { oval(x + o * 0.17, -0.29, 0.14, 0.085); fill("rgba(222,74,44,.3)"); } };
  const drop = (x: number, y: number, k = 1) => { g.beginPath(); g.moveTo(x, y + 0.14 * k); g.quadraticCurveTo(x + 0.09 * k, y, x, y - 0.06 * k); g.quadraticCurveTo(x - 0.09 * k, y, x, y + 0.14 * k); fill("#cfeefa"); ink(L * 0.55, "#3f86a8"); };

  const openEyed = (m === "happy" && v > 0) || ((m === "laugh" || m === "proud") && v === 2);
  const shut = blink && (openEyed || !["happy", "laugh", "proud", "cry", "asleep", "shock", "scared", "greedy"].includes(m));
  for (const { o, x, k } of eyes) {
    const front = o * (1) > 0;
    if (shut) { arc(x, -0.7); brow(o, x, 0.32, 0); continue; }
    switch (m) {
      case "smile": dot(x, k); brow(o, x, 0.34, 0, 0); break;
      case "happy":
        if (v === 0) { arc(x, 1, 0.18, 0.19); brow(o, x, 0.42, 0.02, 0); }
        else if (v === 1) { white(o, x, k, { w: 0.2, h: 0.25, pupil: 0.09, look: [0, 0.05] }); brow(o, x, 0.5, 0.04, -0.02); } // bright-eyed
        else { dot(x, k, 0.02, 1.1); brow(o, x, 0.46, 0.06, -0.03); }
        break;
      case "laugh":
        if (v === 1) { arc(x, 1, 0.19, 0.22); brow(o, x, 0.45, 0.06, -0.05); drop(x + o * 0.3, -0.08 - 0.03 * s, 0.7); break; }
        if (v === 2) { white(o, x, k, { w: 0.19, h: 0.22, pupil: 0.08, look: [0, 0.08] }); brow(o, x, 0.5 + s * 0.02, 0.06, -0.04); break; }
        line([[x + o * 0.17, 0.13], [x - o * 0.13, 0.01], [x + o * 0.17, -0.11]].map(([a, b]) => [a, b] as [number, number])); g.beginPath(); g.moveTo(x + o * 0.17, 0.14); g.lineTo(x - o * 0.13, 0.01); g.lineTo(x + o * 0.17, -0.11); ink(L * 1.9); brow(o, x, 0.42 + s * 0.02, 0.05, -0.04); drop(x + o * (0.28 + 0.03 * s), -0.03 - 0.03 * s, 0.8); break;
      case "proud":
        if (v === 2) { white(o, x, k, { w: 0.18, h: 0.2, pupil: 0.085, look: [0.07, 0.02], lid: 0.42, slant: -0.05 }); brow(o, x, 0.42, 0.02, 0.06); }
        else { arc(x, -1, 0.17, 0.12); brow(o, x, 0.36 + v * 0.06, 0.03, 0.02); }
        break;
      case "smug": white(o, x, k, { w: 0.18, h: 0.19, pupil: 0.085, look: [0.06, -0.03], lid: 0.5, slant: 0.05 }); brow(o, x, front ? 0.46 : 0.25, front ? 0.02 : -0.03, front ? 0.07 : 0); break;
      case "evil": white(o, x, k, { w: 0.19, h: 0.21, pupil: 0.065, look: [0.04, -0.02], lid: 0.34, slant: 0.5, under: 0.35 }); brow(o, x, 0.27 + (front ? s * 0.035 : 0), -0.15, 0.14, 2.6); break;
      case "greedy": {
        const z = 1 + 0.07 * s;
        oval(x, 0.02, 0.235 * k * z, 0.28 * z); fill("#fdf9ee"); ink(L * 1.25);
        g.save(); g.translate(x, 0.02); g.scale(mirrored ? -z : z, -z); g.font = "900 0.44px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#149a3e"; g.fillText("$", 0, 0.02); g.restore();
        brow(o, x, 0.43, 0.07, -0.02); break;
      }
      case "shock": white(o, x, k, { w: 0.25 + (v === 1 ? 0.03 : 0), h: 0.325 + (v === 1 ? 0.04 : 0), pupil: v === 1 ? 0.035 : 0.06, look: [quick * 0.008, v === 2 ? -0.06 : 0] }); brow(o, x, v === 2 ? 0.47 : 0.53, v === 2 ? 0.12 : 0.03, -0.03); break;
      case "scared": white(o, x, k, { w: 0.225, h: 0.28, pupil: 0.045, look: [quick * 0.02, s * 0.012] }); brow(o, x, 0.4, 0.15, -0.07); break;
      case "nervous":
        if (v === 1) { white(o, x, k, { w: 0.19, h: 0.23, pupil: 0.07, look: [0.07, 0.07] }); brow(o, x, 0.4, 0.16, -0.05); } // eyes up and aside
        else white(o, x, k, { w: 0.175, h: 0.205, pupil: 0.08, look: [Math.sign(Math.sin(beat * 0.17)) * 0.075, -0.01] }), brow(o, x, 0.3, 0.12, -0.04);
        break;
      case "sad": white(o, x, k, { w: 0.18, h: 0.21, pupil: 0.11, look: [0, -0.05], lid: 0.22, slant: -0.28 }); brow(o, x, 0.27, 0.17, -0.07, 2.1); break;
      case "cry": arc(x, 1, 0.17, 0.12); brow(o, x, 0.3, 0.18, -0.07, 2.1); break;
      case "angry": white(o, x, k, { w: 0.18, h: 0.2, pupil: 0.085, lid: 0.3, slant: 0.42 }); brow(o, x, 0.2, -0.14, 0.1, 2.6); break;
      case "furious": white(o, x, k, { w: 0.215, h: 0.23, pupil: 0.05, lid: 0.2, slant: 0.55 }); brow(o, x, 0.23 + quick * 0.012, -0.2, 0.15, 3.1); break;
      case "confused": white(o, x, k, front ? { w: 0.215, h: 0.265, pupil: 0.075, look: [0.02, 0.07] } : { w: 0.165, h: 0.17, pupil: 0.075, look: [0.02, 0.04], lid: 0.28 }); brow(o, x, front ? 0.47 : 0.2, front ? 0.03 : -0.06, front ? 0.04 : 0.02); break;
      case "tired": white(o, x, k, { w: 0.18, h: 0.18, pupil: 0.08, look: [0, -0.07], lid: 0.56, slant: -0.1 }); line([[x - 0.14, -0.24], [x, -0.29], [x + 0.14, -0.24]]); ink(L * 0.9, "rgba(70,35,50,.6)"); brow(o, x, 0.26, 0.05, -0.04); break;
      case "asleep": arc(x, -0.8); brow(o, x, 0.31, 0.02); break;
      default: dot(x, k, 0, 0.95); brow(o, x, 0.31, 0, 0);
    }
  }
  const own = (paint: () => void) => { g.save(); g.scale(1 / r, 1 / r); g.translate(-cx * r, -head); paint(); g.restore(); };
  if (look.glasses) own(() => paintGlasses(g, look, turn));

  // Speaking: a closed feeling mouth opens with the voice, bowed the feeling's way; the open ones (laugh, shock, cry…) keep theirs.
  const said = talk > 0.08 && !["happy", "laugh", "greedy", "evil", "shock", "scared", "cry", "furious", "asleep"].includes(m);
  if (said) { if (["smile", "proud"].includes(m)) cheeks(); mouth(0.17 + 0.09 * talk, 0.07 + 0.2 * talk, ({ smile: 0.06, proud: 0.06, smug: 0.04, sad: -0.07, angry: -0.05, tired: -0.03, nervous: -0.03, worried: -0.05 } as Record<string, number>)[m] ?? 0, { tongue: talk > 0.6 }); }
  else switch (m) {
    case "smile": cheeks(); line([[-0.28, my + 0.05], [0, my - 0.1], [0.28, my + 0.05]]); ink(L * 1.5); break;
    case "happy": cheeks(); if (v === 2) teeth(0.4, 0.19, 0.2); else mouth(v ? 0.32 : 0.37, v ? 0.3 : 0.27, v ? 0.1 : 0.08, { tongue: v === 0 }); break;
    case "laugh": cheeks(); mouth(v === 2 ? 0.4 : 0.45, (v === 2 ? 0.46 : 0.39) + 0.055 * s, v === 2 ? 0.08 : 0.13, { y: my + 0.04, x: v === 1 ? 0.06 * s : 0 }); break;
    case "proud": cheeks(); if (v === 1) teeth(0.36, 0.17, 0.18); else { line([[-0.3, my + 0.07], [0, my - 0.1], [0.3, my + 0.07]]); ink(L * 1.6); } break;
    case "smug": g.beginPath(); g.moveTo(-0.2, my - 0.02); g.quadraticCurveTo(0.12, my - 0.1, 0.33, my + 0.12); ink(L * 1.7); line([[0.31, my + 0.2], [0.39, my + 0.12], [0.36, my + 0.04]]); ink(L); break;
    case "evil": teeth(0.43, 0.21, 0.2); break;
    case "greedy": mouth(0.38, 0.27, 0.11, { tongue: false }); g.beginPath(); g.moveTo(0.02, my - 0.17); g.quadraticCurveTo(0.03, my - 0.42 - 0.02 * s, 0.14, my - 0.4 - 0.02 * s); g.quadraticCurveTo(0.26, my - 0.38, 0.23, my - 0.14); g.closePath(); fill("#dd6a5b"); ink(L); break;
    case "shock": if (v === 1) { teeth(0.38, 0.22, -0.06); break; } if (v === 2) { oval(0, my - 0.05, 0.11, 0.13 + 0.01 * s); fill("#3d1512"); ink(L * 1.3); break; } oval(0, my - 0.09, 0.2, 0.29 + 0.015 * s); fill("#3d1512"); g.save(); g.clip(); oval(0, my - 0.36, 0.17, 0.14); fill("#cf5a4c"); g.restore(); oval(0, my - 0.09, 0.2, 0.29 + 0.015 * s); ink(L * 1.3); break;
    case "scared": teeth(0.34, 0.21, -0.07, 0.022); break;
    case "nervous": if (v === 1) { teeth(0.33, 0.17, -0.04, 0.012); break; } if (v === 2) { g.beginPath(); g.moveTo(-0.05, my - 0.02); g.quadraticCurveTo(0.12, my - 0.1, 0.27, my + 0.02); ink(L * 1.6); break; } g.beginPath(); for (let i = 0; i <= 18; i++) { const u = i / 9 - 1; g[i ? "lineTo" : "moveTo"](u * 0.25, my + 0.032 * Math.sin(u * 8 + beat * 0.4)); } ink(L * 1.5); break;
    case "sad": line([[-0.25, my - 0.13], [0, my + 0.055 + 0.012 * s], [0.25, my - 0.13]]); ink(L * 1.7); line([[-0.1, my - 0.2], [0, my - 0.165 + 0.015 * s], [0.1, my - 0.2]]); ink(L * 0.9); break;
    case "cry": mouth(0.34, 0.4 + 0.04 * s, -0.12, { y: my + 0.03 }); break;
    case "angry": line([[-0.25, my - 0.1], [0, my + 0.05], [0.25, my - 0.1]]); ink(L * 1.9); break;
    case "furious": teeth(0.39, 0.28, -0.13); break;
    case "confused": g.beginPath(); g.moveTo(-0.22, my - 0.06); g.quadraticCurveTo(-0.08, my + 0.07, 0.04, my - 0.03); g.quadraticCurveTo(0.14, my - 0.1, 0.25, my + 0.03); ink(L * 1.6); break;
    case "tired": line([[-0.2, my - 0.05], [0, my + 0.02], [0.2, my - 0.05]]); ink(L * 1.4); break;
    case "asleep": oval(0.05, my, 0.09, 0.08 + 0.025 * Math.sin(beat * 0.08)); fill("#3d1512"); ink(L); break;
    default: line([[-0.18, my], [0, my - 0.025], [0.18, my]]); ink(L * 1.4);
  }
  if (look.mustache) own(() => paintMustache(g, look, turn));
  if (m === "cry") for (const { x } of eyes) { // two rivers
    g.beginPath(); g.moveTo(x - 0.08, -0.04); g.quadraticCurveTo(x - 0.12, -0.5, x - 0.1, -1.1); g.lineTo(x + 0.1, -1.1); g.quadraticCurveTo(x + 0.12, -0.5, x + 0.08, -0.04); g.closePath(); fill("rgba(190,230,246,.92)"); ink(L * 0.6, "#3f86a8");
    for (const d of [0, 0.5]) { const y = -0.15 - 0.85 * ((beat * 0.05 + d) % 1); line([[x - 0.03, y], [x - 0.02, y - 0.13]]); ink(L * 0.8, "#fff"); }
  }
  if (m === "sad") drop(gap + 0.04, -0.28 - 0.5 * ((beat * 0.018) % 1), 0.9);
  if (m === "nervous") drop(-gap - 0.33, 0.42 - 0.75 * ((beat * 0.022) % 1), 1.25);
  if (m === "furious") for (const [a, b] of [[0.5, 0.56]]) { for (const q of [0, 1, 2, 3]) { const t = (q * Math.PI) / 2 + 0.4; line([[a + Math.cos(t) * 0.04, b + Math.sin(t) * 0.04], [a + Math.cos(t + 0.35) * 0.09, b + Math.sin(t + 0.35) * 0.09], [a + Math.cos(t) * 0.15, b + Math.sin(t) * 0.15]]); ink(L * 1.1, "#7c0f0a"); } }
  g.restore();
  g.restore();
}

// What a feeling throws into the air round the head: drawn after the hair, outside the face.
export function paintAround(g: Ctx, look: Look, { feeling: m, beat, take, mirrored }: Face) {
  const { r, head } = frameOf(look);
  g.save();
  g.translate(0, head);
  g.scale(r, r);
  g.lineCap = g.lineJoin = "round";
  if (m === "shock" && take < 1) { // struck: short rays jump off the head as it lands
    g.strokeStyle = "#fff"; g.lineWidth = 0.075;
    for (const a of [0.35, 0.8, 1.25, 1.9, 2.35, 2.8]) { const k = 1.28 + take * 0.3; g.beginPath(); g.moveTo(Math.cos(a) * k, Math.sin(a) * k); g.lineTo(Math.cos(a) * (k + 0.24 * (1 - take)), Math.sin(a) * (k + 0.24 * (1 - take))); g.stroke(); }
  }
  if (m === "scared") for (const [i, a] of [0.45, 1.0, 2.15, 2.7].entries()) { // sweat flying off
    const t = (beat * 0.05 + i * 0.27) % 1, k = 1.12 + t * 0.5;
    g.save(); g.translate(Math.cos(a) * k, Math.sin(a) * k); g.rotate(a + Math.PI / 2); g.globalAlpha = 1 - t * t; g.beginPath(); g.moveTo(0, 0.15); g.quadraticCurveTo(0.1, 0, 0, -0.07); g.quadraticCurveTo(-0.1, 0, 0, 0.15); g.fillStyle = "#cfeefa"; g.fill(); g.strokeStyle = "#3f86a8"; g.lineWidth = 0.03; g.stroke(); g.restore();
  }
  if (m === "furious") for (const o of [-1, 1]) for (const d of [0, 0.5]) { // steam from both ears
    const t = (beat * 0.045 + d) % 1;
    g.globalAlpha = 0.9 * (1 - t); g.fillStyle = "#fff"; g.strokeStyle = "#8d8d95"; g.lineWidth = 0.03;
    for (const [x, y, z] of [[0, 0, 1], [0.16, 0.1, 0.75], [0.2, -0.08, 0.6]]) { g.beginPath(); g.arc(o * (1.2 + t * 0.7 + x), 0.15 + t * 0.45 + y, 0.16 * z * (0.6 + t), 0, 7); g.fill(); g.stroke(); }
    g.globalAlpha = 1;
  }
  if (m === "confused") { g.save(); g.translate(0.55, 1.4 + 0.05 * Math.sin(beat * 0.12)); g.rotate(-0.15 + 0.08 * Math.sin(beat * 0.1)); g.scale(mirrored ? -1 : 1, -1); g.font = "900 0.85px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.strokeStyle = INK; g.lineWidth = 0.16; g.strokeText("?", 0, 0); g.fillStyle = "#ffd23f"; g.fillText("?", 0, 0); g.restore(); }
  g.restore();
}
