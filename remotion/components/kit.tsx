import { Easing, interpolate, useCurrentFrame } from "remotion";
import { useContext } from "react";
import { Canvas, stage, type Theme } from "../theme.ts";
import { type VisualProps } from "./common.tsx";
import { Scene, Stamp, clamp } from "./Mono.tsx";

// Shared bits for the label-only picture scenes (Money, Mind, Nature, Action, Life .tsx): the drawing in <Scene>,
// optional HTML on top, the label stamped at the stage top.
export type L = VisualProps<{ label?: string }>;
export const ease = { ...clamp, easing: Easing.inOut(Easing.cubic) };
export const pop = { ...clamp, easing: Easing.out(Easing.back(2)) };
// 0→1 between frames a and b (clamped, eased in-out by default).
// A drawing's timing math can land b <= a (short scene, late beat); step at a instead of throwing.
// Always clamped: drawings pass `{ easing }` alone, which extrapolated (a stamp "lifting" 300 px under the desk).
export const k01 = (f: number, a: number, b: number, e: object = ease) => (b > a ? interpolate(f, [a, b], [0, 1], { ...clamp, ...e }) : f >= a ? 1 : 0);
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

// `cam`: the drawing's own camera, keyframes [frame, x, y, zoom] eased in-out one to the next: (x, y) is the canvas point
// held at the screen's centre. [[0, 540, 960, 1], [hit - 6, 550, 1150, 2.2]] holds the wide shot, then eases in close on
// the action at (550, 1150) just before the hit word. The view never shows past the canvas edges.
export type CamKey = [number, number, number, number];
export function camAt(f: number, keys: CamKey[], W = 1080, H = 1920): string | undefined {
  if (!keys.length) return undefined;
  const i = keys.findIndex((k) => k[0] > f);
  const [a, b] = i < 0 ? [keys.at(-1)!, keys.at(-1)!] : i === 0 ? [keys[0], keys[0]] : [keys[i - 1], keys[i]];
  const k = k01(f, a[0], b[0]);
  const [x, y, z] = [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * k);
  const zz = Math.max(1, z);
  const cx = Math.min(W - W / (2 * zz), Math.max(W / (2 * zz), x));
  const cy = Math.min(H - H / (2 * zz), Math.max(H / (2 * zz), y));
  return `translate(${W / 2} ${H / 2}) scale(${zz}) translate(${-cx} ${-cy})`;
}

export function Frame({ p, t, children, over, cam }: { p: { label?: string }; t: Theme; children: React.ReactNode; over?: React.ReactNode; cam?: CamKey[] }) {
  const f = useCurrentFrame();
  const { W, H } = useContext(Canvas);
  const view = cam && camAt(f, cam, W, H);
  return (
    <>
      <Scene>{view ? <g transform={view}>{children}</g> : children}</Scene>
      {over}
      {p.label && <Stamp text={p.label} t={t} y={stage(t).top} />}
    </>
  );
}

// The payoff's "look at this" moment: a flash, a ring and rays bursting out of (x, y) at frame `at`, in `color`
// (the story's accent), fading by at + 24. Draw it right after the thing it lights.
export function Shine({ x, y, r = 160, at, color = "#ffe2a0" }: { x: number; y: number; r?: number; at: number; color?: string }) {
  const u = (useCurrentFrame() - at) / 24;
  if (u < 0 || u > 1) return null;
  const e = 1 - (1 - u) ** 3;
  return (
    <g opacity={1 - u} filter="url(#glow)">
      <circle cx={x} cy={y} r={r * (0.6 + 0.4 * e)} fill={color} opacity={0.25 * (1 - e) ** 2} />
      <circle cx={x} cy={y} r={r * (0.7 + 0.6 * e)} fill="none" stroke={color} strokeWidth={6 * (1 - u) + 1} opacity={0.7} />
      {/* rays start outside the thing, so it stays readable under the burst */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * 45 + 22.5) * (Math.PI / 180);
        const [r0, r1] = [r * (0.95 + 0.5 * e), r * (1.15 + 0.7 * e)];
        return <path key={i} d={`M ${x + Math.cos(a) * r0} ${y + Math.sin(a) * r0} L ${x + Math.cos(a) * r1} ${y + Math.sin(a) * r1}`} stroke={color} strokeWidth={7} strokeLinecap="round" />;
      })}
    </g>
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
