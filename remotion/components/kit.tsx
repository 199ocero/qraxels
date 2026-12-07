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

// A real-looking brilliant-cut diamond (side view, slight top tilt) centred on (x, y), r = half its width: facets in
// white-to-deep-blue that shift as it turns, rainbow fire, star glints, a soft halo. Everything else in the B&W
// world stays grey, so this is the scene's one real colour. `turn` (radians) spins it; `seed` desyncs neighbours.
const DIA = ["#0b2a40", "#155a82", "#2f8fc4", "#69c8f0", "#aee6fb", "#e4f8ff", "#ffffff"];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const shade = (v: number) => {
  const u = Math.min(0.999, Math.max(0, v)) * (DIA.length - 1);
  const i = Math.floor(u), k = u - i;
  const [a, b] = [hex(DIA[i]), hex(DIA[i + 1])];
  return `rgb(${a.map((c, n) => Math.round(c + (b[n] - c) * k)).join(",")})`;
};
export function Diamond({ x, y, r, a = 0, turn = 0, seed = 0, op = 1, glow = 1, f: fr }: { x: number; y: number; r: number; a?: number; turn?: number; seed?: number; op?: number; glow?: number; f?: number }) {
  const cur = useCurrentFrame();
  const f = (fr ?? cur) + seed * 37;
  const id = `dia${Math.round(seed * 1000)}_${Math.round(r)}`;
  const sx = 0.4 + 0.6 * Math.abs(Math.cos(turn));
  const T = -0.55, G = -0.17, G2 = -0.1, C = 0.95, tw = 0.52;
  const lit = (i: number, base: number) => shade(base + 0.2 * Math.sin(f * 0.11 + i * 2.399 + turn * 3) + 0.07 * Math.sin(f * 0.31 + i * 1.7));
  const P = (pts: number[][]) => pts.map((p, i) => `${i ? "L" : "M"} ${p[0] * r} ${p[1] * r}`).join(" ") + " Z";
  // 8 crown sectors and 16 pavilion facets, alternating dark and bright like a real stone's mosaic
  const gx = Array.from({ length: 9 }, (_, i) => -1 + i * 0.25);
  const txs = gx.map((v) => v * tw);
  const crown: number[][][] = [];
  for (let i = 0; i < 8; i++) {
    const [g0, g1, t0, t1] = [[gx[i], G], [gx[i + 1], G], [txs[i], T], [txs[i + 1], T]];
    crown.push(i % 2 ? [g0, t0, g1] : [g0, t0, t1], i % 2 ? [t0, t1, g1] : [g0, t1, g1]);
  }
  const px = Array.from({ length: 17 }, (_, i) => -1 + i * 0.125);
  const fans = px.slice(0, -1).map((v, i) => [[v, G2], [px[i + 1], G2], [0, C]]);
  const lows = px.slice(0, -1).map((v, i) => [[v, G2], [px[i + 1], G2], [((v + px[i + 1]) / 2) * 0.55, G2 + (C - G2) * 0.42]]);
  const fire = (i: number) => Math.max(0, Math.sin(f * 0.17 + i * 2.1)) ** 3;
  const star = (cx: number, cy: number, s: number) => s > 0.02 && (
    <g transform={`translate(${cx * r} ${cy * r}) rotate(${15 + f * 0.8})`} opacity={Math.min(1, s * 1.4)}>
      <path d={`M 0 ${-r * 0.9 * s} L ${r * 0.05 * s} 0 L 0 ${r * 0.9 * s} L ${-r * 0.05 * s} 0 Z M ${-r * 0.9 * s} 0 L 0 ${r * 0.05 * s} L ${r * 0.9 * s} 0 L 0 ${-r * 0.05 * s} Z`} fill="#fff" />
      <circle r={r * 0.09 * s} fill="#fff" />
    </g>
  );
  const edge = { stroke: "rgba(235,250,255,0.4)", strokeWidth: Math.max(0.8, r * 0.008), strokeLinejoin: "round" as const };
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`} opacity={op}>
      <defs>
        <radialGradient id={`${id}h`}>
          <stop offset="0" stopColor="#bdf0ff" stopOpacity={0.7} />
          <stop offset="0.45" stopColor="#5cc8f5" stopOpacity={0.25} />
          <stop offset="1" stopColor="#5cc8f5" stopOpacity={0} />
        </radialGradient>
      </defs>
      {glow > 0 && <circle r={r * 1.9} fill={`url(#${id}h)`} opacity={glow * (0.75 + 0.25 * Math.sin(f * 0.13))} />}
      <g transform={`scale(${sx} 1)`}>
        {fans.map((p, i) => <path key={`p${i}`} d={P(p)} fill={lit(i + 20, i % 2 ? 0.66 - 0.01 * i : 0.04 + 0.008 * i)} {...edge} />)}
        {lows.map((p, i) => <path key={`l${i}`} d={P(p)} fill={lit(i + 40, i % 2 ? 0.3 : 0.82 - 0.02 * i)} {...edge} />)}
        {fans.map((p, i) => <path key={`w${i}`} d={P(p)} fill="#fff" opacity={0.9 * Math.max(0, Math.sin(f * 0.09 + i * 0.7 + turn * 4)) ** 12} />)}
        {[2, 7, 11, 14].map((i) => <path key={`fp${i}`} d={P(fans[i])} fill={`hsl(${(f * 4 + i * 110) % 360},100%,62%)`} opacity={0.4 * fire(i + 3)} />)}
        <path d={P([[-1, G], [1, G], [1, G2], [-1, G2]])} fill={shade(0.8)} {...edge} />
        {crown.map((p, i) => <path key={`c${i}`} d={P(p)} fill={lit(i, i % 2 ? 0.92 - 0.02 * i : 0.45 + 0.02 * i)} {...edge} />)}
        {[3, 9, 12].map((i) => <path key={`fc${i}`} d={P(crown[i])} fill={`hsl(${(f * 5 + i * 140) % 360},100%,65%)`} opacity={0.35 * fire(i)} />)}
        <path d={P([[-tw, T], [-tw * 0.55, T - 0.11], [tw * 0.55, T - 0.11], [tw, T], [tw * 0.55, T + 0.06], [-tw * 0.55, T + 0.06]])} fill={lit(99, 0.88)} {...edge} />
        <path d={P([[-1, G], [-tw, T], [-tw * 0.55, T - 0.11], [tw * 0.55, T - 0.11], [tw, T], [1, G], [0, C]])} fill="none" stroke="#f4fdff" strokeWidth={Math.max(1.5, r * 0.035)} strokeLinejoin="round" />
        <path d={`M ${-0.85 * r} ${G2 * r + r * 0.05} L ${-0.12 * r} ${0.8 * r}`} stroke="#fff" strokeWidth={r * 0.04} opacity={0.5} strokeLinecap="round" />
      </g>
      <g filter="url(#glow)">
        {star(-0.28 * sx, T - 0.04, Math.max(0, Math.sin(f * 0.21)) ** 6)}
        {star(0.62 * sx, G, Math.max(0, Math.sin(f * 0.16 + 2)) ** 8 * 0.8)}
        {star(0.12 * sx, 0.25, Math.max(0, Math.sin(f * 0.19 + 4)) ** 10 * 0.6)}
      </g>
    </g>
  );
}

// A clear drawstring purse with real <Diamond>s piled inside: see-through glass-like cloth (white outline, faint fill,
// gloss streaks), no colour of its own, so the stones are the only colour. (x, y) = bottom centre, w × h its size;
// `count` shows only the first n stones (dropping them in one by one); `a` swings it about the neck (hanging from
// fingers); `tied` 0..1 pulls the drawstring shut.
const PILE = [[-0.25, -0.17, 10], [0.02, -0.15, -15], [0.26, -0.18, 20], [-0.18, -0.36, -25], [0.06, -0.37, 8], [0.27, -0.38, -12], [-0.04, -0.55, 18]];
export function GemPurse({ x, y, w, h, count = 7, a = 0, tied = 1, glow = 0.3, seed = 0 }: { x: number; y: number; w: number; h: number; count?: number; a?: number; tied?: number; glow?: number; seed?: number }) {
  const id = `gp${Math.round(x)}_${Math.round(y)}_${Math.round(seed * 100)}`;
  const neck = 0.18 - 0.05 * tied;
  const X = (v: number) => x + v * w, Y = (v: number) => y + v * h;
  const body = `M ${X(-neck)} ${Y(-0.78)} C ${X(-0.56)} ${Y(-0.6)} ${X(-0.6)} ${Y(-0.04)} ${X(-0.3)} ${Y(0)} Q ${X(0)} ${Y(0.04)} ${X(0.3)} ${Y(0)} C ${X(0.6)} ${Y(-0.04)} ${X(0.56)} ${Y(-0.6)} ${X(neck)} ${Y(-0.78)} Z`;
  const frill = `M ${X(-neck)} ${Y(-0.78)} Q ${X(-0.34)} ${Y(-0.96)} ${X(-0.15)} ${Y(-0.9)} Q ${X(-0.07)} ${Y(-1.0)} ${X(0)} ${Y(-0.9)} Q ${X(0.07)} ${Y(-1.0)} ${X(0.15)} ${Y(-0.9)} Q ${X(0.34)} ${Y(-0.96)} ${X(neck)} ${Y(-0.78)} Z`;
  const sw = Math.max(2, w * 0.018);
  return (
    <g transform={`rotate(${a} ${x} ${Y(-0.8)})`}>
      <defs>
        <clipPath id={id}><path d={body} /></clipPath>
      </defs>
      <ellipse cx={x} cy={y + h * 0.02} rx={w * 0.42} ry={h * 0.04} fill="#000" opacity={0.45} />
      <path d={body} fill="#dff3ff" fillOpacity={0.06} />
      <g clipPath={`url(#${id})`}>
        {PILE.slice(0, Math.max(0, Math.min(7, Math.round(count)))).map(([dx, dy, rot], i) => (
          <Diamond key={i} x={X(dx)} y={Y(dy)} r={w * 0.14} a={rot} seed={seed + i * 0.37} glow={glow} />
        ))}
      </g>
      <path d={body} fill="none" stroke="#eef8ff" strokeWidth={sw} strokeLinejoin="round" opacity={0.9} />
      <path d={`M ${X(-0.38)} ${Y(-0.55)} Q ${X(-0.48)} ${Y(-0.25)} ${X(-0.3)} ${Y(-0.08)}`} stroke="#fff" strokeWidth={sw * 2.2} fill="none" strokeLinecap="round" opacity={0.4} />
      <path d={`M ${X(0.3)} ${Y(-0.6)} Q ${X(0.4)} ${Y(-0.5)} ${X(0.42)} ${Y(-0.38)}`} stroke="#fff" strokeWidth={sw * 1.4} fill="none" strokeLinecap="round" opacity={0.3} />
      <path d={frill} fill="#fff" fillOpacity={0.1} stroke="#eef8ff" strokeWidth={sw} strokeLinejoin="round" />
      <path d={`M ${X(-neck - 0.03)} ${Y(-0.79)} Q ${x} ${Y(-0.74)} ${X(neck + 0.03)} ${Y(-0.79)}`} stroke="#bfbfbf" strokeWidth={sw * 1.6} fill="none" strokeLinecap="round" />
      <path d={`M ${X(neck)} ${Y(-0.78)} q ${w * 0.08} ${h * 0.08} ${w * 0.03} ${h * 0.2} M ${X(neck)} ${Y(-0.78)} q ${w * 0.14} ${h * 0.04} ${w * 0.12} ${h * 0.16}`} stroke="#bfbfbf" strokeWidth={sw} fill="none" strokeLinecap="round" />
    </g>
  );
}
