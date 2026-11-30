import { Easing, interpolate } from "remotion";
import { stage, type Theme } from "../theme.ts";
import { type VisualProps } from "./common.tsx";
import { Scene, Stamp, clamp } from "./Mono.tsx";

// Shared bits for the label-only picture scenes (Money, Mind, Nature, Action, Life .tsx): the drawing in <Scene>,
// optional HTML on top, the label stamped at the stage top.
export type L = VisualProps<{ label?: string }>;
export const ease = { ...clamp, easing: Easing.inOut(Easing.cubic) };
export const pop = { ...clamp, easing: Easing.out(Easing.back(2)) };
// 0→1 between frames a and b (clamped, eased in-out by default).
// A drawing's timing math can land b <= a (short scene, late beat); step at a instead of throwing.
export const k01 = (f: number, a: number, b: number, e: object = ease) => (b > a ? interpolate(f, [a, b], [0, 1], e) : f >= a ? 1 : 0);
// Cycles 0→1 every n frames, offset by o.
export const cyc = (f: number, n: number, o = 0) => (((f + o) % n) + n) % n / n;
// The vertical canvas: a long video's drawing playing in one of its Shorts (or a Short's own drawing).
export const tall = (t: Theme) => !t.wide;

// 0..1 while a quoted line ("You're paying people to shop here.") is spoken in this scene, pulsing once per word. Pass it to
// hooded({ talk }) or <Figure talk> on whoever says it, so the narrator's voice reads as theirs.
export function talking(f: number, w: { word: string; start: number }[], fps = 30) {
  const t = f / fps;
  let open = false;
  for (const [i, x] of w.entries()) {
    if (/^["“]/.test(x.word)) open = true;
    const end = Math.min(w[i + 1]?.start ?? Infinity, x.start + 0.6); // a pause after the word isn't speech
    if (open && t >= x.start && t < end) return Math.sin((Math.PI * (t - x.start)) / Math.max(0.12, end - x.start)) ** 2;
    if (/["”][.,!?;:]*$/.test(x.word)) open = false;
  }
  return 0;
}

export function Frame({ p, t, children, over }: { p: { label?: string }; t: Theme; children: React.ReactNode; over?: React.ReactNode }) {
  return (
    <>
      <Scene>{children}</Scene>
      {over}
      {p.label && <Stamp text={p.label} t={t} y={stage(t).top} />}
    </>
  );
}

// Frames in [f0, f1) where walk(ph) / run(ph) plants a foot (a leg at its most forward: ph = π/2 + kπ), for footstep
// sounds. phaseAt is the drawing's own phase as a function of the frame (any monotonic one, e.g. (f) => f * 0.1).
export function footfalls(f0: number, f1: number, phaseAt: (f: number) => number = (f) => f * 0.1): number[] {
  const step = (f: number) => Math.floor((phaseAt(f) - Math.PI / 2) / Math.PI);
  const out: number[] = [];
  for (let f = Math.ceil(f0) + 1; f < f1; f++) if (step(f) > step(f - 1)) out.push(f);
  return out;
}
