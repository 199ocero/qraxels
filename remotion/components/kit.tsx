import { Easing, interpolate, useCurrentFrame } from "remotion";
import React, { createContext, useContext } from "react";
import { Canvas, font, stage, type Theme } from "../theme.ts";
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
type View = { cx: number; cy: number; z: number };
// The view a depth-d layer sees: d 1 is the main plane, d < 1 sits behind it (drifts and zooms less), d > 1 in front.
export function viewAt(f: number, keys: CamKey[], W: number, H: number, d = 1): View | undefined {
  if (!keys.length) return undefined;
  const i = keys.findIndex((k) => k[0] > f);
  const [a, b] = i < 0 ? [keys.at(-1)!, keys.at(-1)!] : i === 0 ? [keys[0], keys[0]] : [keys[i - 1], keys[i]];
  const k = k01(f, a[0], b[0]);
  const [x, y, z] = [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * k);
  const zz = Math.max(1, 1 + (z - 1) * d);
  const [px, py] = [W / 2 + (x - W / 2) * d, H / 2 + (y - H / 2) * d];
  // A foreground layer may slide past the canvas edge (it's only a framing shape); the others never show past it.
  if (d > 1) return { cx: px, cy: py, z: zz };
  return { cx: Math.min(W - W / (2 * zz), Math.max(W / (2 * zz), px)), cy: Math.min(H - H / (2 * zz), Math.max(H / (2 * zz), py)), z: zz };
}
const tf = (v: View, W: number, H: number) => `translate(${W / 2} ${H / 2}) scale(${v.z}) translate(${-v.cx} ${-v.cy})`;
const untf = (v: View, W: number, H: number) => `translate(${v.cx} ${v.cy}) scale(${1 / v.z}) translate(${-W / 2} ${-H / 2})`;
export function camAt(f: number, keys: CamKey[], W = 1080, H = 1920): string | undefined {
  const v = viewAt(f, keys, W, H);
  return v && tf(v, W, H);
}
const CamKeys = createContext<CamKey[] | undefined>(undefined);

export function Frame({ p, t, children, over, cam }: { p: { label?: string }; t: Theme; children: React.ReactNode; over?: React.ReactNode; cam?: CamKey[] }) {
  const f = useCurrentFrame();
  const { W, H } = useContext(Canvas);
  const view = cam && camAt(f, cam, W, H);
  return (
    <>
      <Scene>{view ? <g transform={view}><CamKeys.Provider value={cam}>{children}</CamKeys.Provider></g> : children}</Scene>
      {over}
      {p.label && <Stamp text={p.label} t={t} y={stage(t).top} />}
    </>
  );
}

// Parallax: SVG inside a Frame with a moving `cam`, placed at depth d. Behind the action (sky, skyline, far wall) d 0.2–0.6
// drifts slowly; in front (a door edge, a counter corner, blind slats) d 1.4–2 slides past fast, so the flat drawing reads
// as a camera moving through a place. Without a cam it draws as is.
export function Layer({ d, children }: { d: number; children: React.ReactNode }) {
  const f = useCurrentFrame();
  const { W, H } = useContext(Canvas);
  const keys = useContext(CamKeys);
  const main = keys && viewAt(f, keys, W, H);
  const mine = keys && viewAt(f, keys, W, H, d);
  return main && mine ? <g transform={`${untf(main, W, H)} ${tf(mine, W, H)}`}>{children}</g> : <>{children}</>;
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

// A real-looking coin centred on (x, y), r = its radius: metal gradient, raised rim, embossed face and value, a light
// sweep that crosses it and a glint. `turn` (radians) spins it on its vertical axis, showing its edge; `metal` "copper"
// (a penny, its real colour) or "gold"; `label` the value stamped on it ("1¢", "½¢"); `seed` desyncs neighbours.
const METAL = { copper: ["#3d1a0a", "#7a3818", "#b8642f", "#e39a62", "#ffd2a8"], gold: ["#3d2a05", "#7a5a10", "#c9971f", "#f2c94c", "#fff2b8"] };
export function Coin({ x, y, r, turn = 0, a = 0, metal = "copper", label = "1¢", seed = 0, op = 1, glow = 0.6, f: fr }: { x: number; y: number; r: number; turn?: number; a?: number; metal?: "copper" | "gold"; label?: string; seed?: number; op?: number; glow?: number; f?: number }) {
  const cur = useCurrentFrame();
  const f = (fr ?? cur) + seed * 41;
  const M = METAL[metal];
  const id = `coin${metal[0]}${Math.round(seed * 1000)}_${Math.round(r)}`;
  const c = Math.cos(turn), sx = Math.max(0.06, Math.abs(c));
  const edge = r * 0.14 * Math.abs(Math.sin(turn));
  const sweep = cyc(f, 90);
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`} opacity={op}>
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={M[3]} /><stop offset="0.35" stopColor={M[2]} /><stop offset="0.7" stopColor={M[1]} /><stop offset="1" stopColor={M[2]} />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="1" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={M[4]} /><stop offset="0.5" stopColor={M[2]} /><stop offset="1" stopColor={M[0]} />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0" gradientTransform={`rotate(25) translate(${-1.4 + sweep * 2.8} 0)`}>
          <stop offset="0.4" stopColor="#fff" stopOpacity={0} /><stop offset="0.5" stopColor="#fff" stopOpacity={0.55} /><stop offset="0.6" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <radialGradient id={`${id}h`}><stop offset="0" stopColor={M[3]} stopOpacity={0.55} /><stop offset="1" stopColor={M[3]} stopOpacity={0} /></radialGradient>
      </defs>
      {glow > 0 && <circle r={r * 2} fill={`url(#${id}h)`} opacity={glow * (0.8 + 0.2 * Math.sin(f * 0.12))} />}
      {edge > 0.5 && <g>
        <ellipse cx={c < 0 ? -edge : edge} rx={r * sx} ry={r} fill={M[0]} />
        <rect x={c < 0 ? -edge : 0} y={-r} width={edge} height={2 * r} fill={M[1]} />
        {Array.from({ length: 14 }, (_, i) => <rect key={i} x={c < 0 ? -edge : 0} y={-r + (i + 0.5) * (2 * r / 14)} width={edge} height={r * 0.03} fill={M[0]} opacity={0.6} />)}
      </g>}
      <g transform={`scale(${sx} 1)`}>
        <circle r={r} fill={`url(#${id}r)`} />
        <circle r={r * 0.86} fill={`url(#${id}m)`} />
        <circle r={r * 0.86} fill="none" stroke={M[0]} strokeWidth={r * 0.025} opacity={0.6} />
        <circle r={r * 0.78} fill="none" stroke={M[4]} strokeWidth={r * 0.012} strokeDasharray={`${r * 0.03} ${r * 0.05}`} opacity={0.45} />
        {c > 0 ? <text y={r * 0.2} textAnchor="middle" fontFamily={font.impact} fontSize={r * 0.7} fill={M[1]} stroke={M[4]} strokeWidth={r * 0.015} opacity={0.95}>{label}</text>
          : <g opacity={0.85}><path d={`M ${-r * 0.4} ${r * 0.3} Q 0 ${-r * 0.6} ${r * 0.4} ${r * 0.3}`} stroke={M[4]} strokeWidth={r * 0.06} fill="none" strokeLinecap="round" /><path d={`M ${-r * 0.4} ${r * 0.3} Q 0 ${-r * 0.5} ${r * 0.4} ${r * 0.3}`} stroke={M[1]} strokeWidth={r * 0.04} fill="none" strokeLinecap="round" /></g>}
        <circle r={r} fill={`url(#${id}s)`} />
        <path d={`M ${-r * 0.62} ${-r * 0.5} A ${r * 0.8} ${r * 0.8} 0 0 1 ${r * 0.2} ${-r * 0.8}`} stroke="#fff" strokeWidth={r * 0.06} fill="none" strokeLinecap="round" opacity={0.5} />
      </g>
      <g transform={`translate(${-r * 0.35 * sx} ${-r * 0.45}) rotate(${f * 0.9})`} opacity={Math.max(0, Math.sin(f * 0.15)) ** 8}>
        <path d={`M 0 ${-r * 0.5} L ${r * 0.04} 0 L 0 ${r * 0.5} L ${-r * 0.04} 0 Z M ${-r * 0.5} 0 L 0 ${r * 0.04} L ${r * 0.5} 0 L 0 ${-r * 0.04} Z`} fill="#fff" />
      </g>
    </g>
  );
}

// A real-looking banknote centred on (x, y), w wide (h = w * 0.43): green paper, fine engraved border, an oval portrait
// frame (no face), the value in the corners and a printed seal. Its green is the scene's real colour. `a` rotates it,
// `bend` (-1..1) curls it like paper in the air, `value` its number.
export function Banknote({ x, y, w, a = 0, bend = 0, value = "100", op = 1 }: { x: number; y: number; w: number; a?: number; bend?: number; value?: string; op?: number }) {
  const h = w * 0.43, X = -w / 2, Y = -h / 2, b = bend * h * 0.25;
  const id = `note${Math.round(w)}_${value}`;
  const outline = `M ${X} ${Y} Q 0 ${Y + b} ${-X} ${Y} L ${-X} ${-Y} Q 0 ${-Y + b} ${X} ${-Y} Z`;
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`} opacity={op}>
      <defs>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e3eedc" /><stop offset="0.5" stopColor="#bcd3b0" /><stop offset="1" stopColor="#9dbb92" /></linearGradient>
        <radialGradient id={`${id}o`}><stop offset="0" stopColor="#dfe9d6" /><stop offset="1" stopColor="#5f8456" /></radialGradient>
        <clipPath id={`${id}c`}><path d={outline} /></clipPath>
      </defs>
      <path d={outline} transform={`translate(${w * 0.02} ${h * 0.06})`} fill="#000" opacity={0.35} />
      <path d={outline} fill={`url(#${id}p)`} />
      <g clipPath={`url(#${id}c)`}>
        {Array.from({ length: 22 }, (_, i) => <ellipse key={i} cx={X + (i / 21) * w} cy={0} rx={w * 0.06} ry={h * 0.62} fill="none" stroke="#5f8456" strokeWidth={Math.max(0.6, w * 0.0025)} opacity={0.35} />)}
        <rect x={X + w * 0.035} y={Y + h * 0.08} width={w * 0.93} height={h * 0.84} rx={h * 0.06} fill="none" stroke="#2f5a2c" strokeWidth={w * 0.012} />
        <rect x={X + w * 0.05} y={Y + h * 0.12} width={w * 0.9} height={h * 0.76} rx={h * 0.05} fill="none" stroke="#2f5a2c" strokeWidth={w * 0.004} strokeDasharray={`${w * 0.006} ${w * 0.006}`} />
        <ellipse cx={0} cy={0} rx={w * 0.14} ry={h * 0.33} fill={`url(#${id}o)`} stroke="#2f5a2c" strokeWidth={w * 0.008} />
        <path d={`M ${-w * 0.08} ${h * 0.33} Q ${-w * 0.08} ${h * 0.08} 0 ${h * 0.06} Q ${w * 0.08} ${h * 0.08} ${w * 0.08} ${h * 0.33} Z`} fill="#3d6b38" opacity={0.7} />
        <circle cx={0} cy={-h * 0.06} r={h * 0.11} fill="#3d6b38" opacity={0.7} />
        <circle cx={w * 0.3} cy={h * 0.05} r={h * 0.15} fill="none" stroke="#2f5a2c" strokeWidth={w * 0.006} strokeDasharray={`${w * 0.008} ${w * 0.004}`} />
        <circle cx={w * 0.3} cy={h * 0.05} r={h * 0.08} fill="#2f5a2c" opacity={0.35} />
        {[[-1, -1], [1, 1]].map(([sx, sy], i) => <text key={i} x={sx * w * 0.36} y={sy * h * 0.22 + h * 0.08} textAnchor="middle" fontFamily={font.impact} fontSize={h * 0.28} fill="#2f5a2c">{value}</text>)}
        <rect x={-w * 0.42} y={-h * 0.05} width={w * 0.16} height={h * 0.06} fill="#2f5a2c" opacity={0.4} />
        <path d={`M ${X} ${Y} L ${-X} ${-Y}`} stroke="#fff" strokeWidth={h * 0.3} opacity={0.08 + 0.1 * Math.abs(bend)} />
      </g>
      <path d={outline} fill="none" stroke="#5f8456" strokeWidth={Math.max(1, w * 0.004)} />
    </g>
  );
}

// A real-looking banded stack of banknotes, (x, y) its bottom centre, w wide, `n` notes thick (1 note ≈ w * 0.004):
// paper edges in layers, the top note face up, a paper band with `band` printed on it. Grow `n` to make money pile up.
export function CashStack({ x, y, w, n = 100, band = "$10,000", value = "100", op = 1 }: { x: number; y: number; w: number; n?: number; band?: string; value?: string; op?: number }) {
  const d = w * 0.22, t = Math.max(2, n * w * 0.004);
  const top = y - t;
  return (
    <g opacity={op}>
      <ellipse cx={x} cy={y + d * 0.1} rx={w * 0.58} ry={d * 0.35} fill="#000" opacity={0.45} />
      <path d={`M ${x - w / 2} ${top} L ${x + w / 2} ${top} L ${x + w / 2} ${y} L ${x - w / 2} ${y} Z`} fill="#8fae86" />
      {Array.from({ length: Math.min(40, Math.ceil(t / 3)) }, (_, i) => <rect key={i} x={x - w / 2} y={top + (i + 0.5) * (t / Math.min(40, Math.ceil(t / 3)))} width={w} height={Math.max(0.8, t * 0.008)} fill={i % 3 ? "#d7e6cf" : "#5f8456"} opacity={0.55} />)}
      <g transform={`translate(${x} ${top - d / 2}) scale(1 ${d / (w * 0.43)})`}><Banknote x={0} y={0} w={w} value={value} /></g>
      {band && <g>
        <rect x={x - w * 0.12} y={top - d} width={w * 0.24} height={d + t} fill="#f2ead2" stroke="#b8ab84" strokeWidth={w * 0.004} />
        <text x={x} y={top - d * 0.38} textAnchor="middle" fontFamily={font.impact} fontSize={d * 0.3} fill="#5a4a22">{band}</text>
      </g>}
    </g>
  );
}

// A real-looking laptop, (x, y) the front edge's centre, w wide: brushed-aluminium shell, black bezel with a lit screen,
// keyboard in perspective, trackpad, a cool screen glow on the desk. `screen` is drawn inside the display in its own
// 1000 × 620 units (numbers, a spreadsheet); `open` 0..1 swings the lid up; `light` the screen brightness.
export function Laptop({ x, y, w, open = 1, light = 1, screen }: { x: number; y: number; w: number; open?: number; light?: number; screen?: React.ReactNode }) {
  const id = `lap${Math.round(x)}_${Math.round(w)}`;
  const dep = w * 0.2, back = w * 0.86, sh = w * 0.62 * Math.max(0.02, open);
  const by = y - dep;
  const kx = (u: number, v: number) => x + (u - 0.5) * (w + (back - w) * v);
  const ky = (v: number) => y - dep * v;
  const keys = [] as React.ReactNode[];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 13; c++) {
    const v0 = 0.32 + r * 0.12, v1 = v0 + 0.09, u0 = 0.1 + c * 0.062, u1 = u0 + 0.05;
    keys.push(<path key={`${r}_${c}`} d={`M ${kx(u0, v0)} ${ky(v0)} L ${kx(u1, v0)} ${ky(v0)} L ${kx(u1, v1)} ${ky(v1)} L ${kx(u0, v1)} ${ky(v1)} Z`} fill="#1c1c1c" stroke="#3a3a3a" strokeWidth={0.8} />);
  }
  return (
    <g>
      <defs>
        <linearGradient id={`${id}al`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bdbdbd" /><stop offset="1" stopColor="#7d7d7d" /></linearGradient>
        <linearGradient id={`${id}lid`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9a9a9a" /><stop offset="1" stopColor="#5a5a5a" /></linearGradient>
        <radialGradient id={`${id}sc`} cx="0.5" cy="0.35"><stop offset="0" stopColor="#2e3a44" /><stop offset="1" stopColor="#0e1418" /></radialGradient>
        <radialGradient id={`${id}gl`}><stop offset="0" stopColor="#cfe6ff" stopOpacity={0.35} /><stop offset="1" stopColor="#cfe6ff" stopOpacity={0} /></radialGradient>
        <clipPath id={`${id}c`}><rect x={x - back / 2 + w * 0.035} y={by - sh + w * 0.03} width={back - w * 0.07} height={Math.max(1, sh - w * 0.06)} /></clipPath>
      </defs>
      <ellipse cx={x} cy={y + w * 0.02} rx={w * 0.62} ry={w * 0.05} fill="#000" opacity={0.5} />
      <ellipse cx={x} cy={y - dep * 0.3} rx={w * 0.7} ry={dep * 0.9} fill={`url(#${id}gl)`} opacity={light * open} />
      <path d={`M ${x - w / 2} ${y} L ${x + w / 2} ${y} L ${x + back / 2} ${by} L ${x - back / 2} ${by} Z`} fill={`url(#${id}al)`} stroke="#d8d8d8" strokeWidth={2} strokeLinejoin="round" />
      <rect x={x - w / 2} y={y} width={w} height={w * 0.018} rx={w * 0.008} fill="#5a5a5a" />
      {keys}
      <path d={`M ${kx(0.36, 0.05)} ${ky(0.05)} L ${kx(0.64, 0.05)} ${ky(0.05)} L ${kx(0.64, 0.26)} ${ky(0.26)} L ${kx(0.36, 0.26)} ${ky(0.26)} Z`} fill="#9b9b9b" stroke="#c4c4c4" strokeWidth={1.5} />
      <rect x={x - back / 2} y={by - sh} width={back} height={sh} rx={w * 0.02} fill="#0b0b0b" stroke={`url(#${id}lid)`} strokeWidth={w * 0.01} />
      <rect x={x - back / 2 + w * 0.035} y={by - sh + w * 0.03} width={back - w * 0.07} height={Math.max(1, sh - w * 0.06)} fill={`url(#${id}sc)`} opacity={0.4 + 0.6 * light} />
      {screen && open > 0.5 && <g clipPath={`url(#${id}c)`}>
        <svg x={x - back / 2 + w * 0.035} y={by - sh + w * 0.03} width={back - w * 0.07} height={Math.max(1, sh - w * 0.06)} viewBox="0 0 1000 620" preserveAspectRatio="none" opacity={light}>{screen}</svg>
      </g>}
      <path d={`M ${x - back / 2 + w * 0.05} ${by - sh + w * 0.05} L ${x - back / 2 + w * 0.3} ${by - sh + w * 0.05} L ${x - back / 2 + w * 0.12} ${by - w * 0.05} L ${x - back / 2 + w * 0.05} ${by - w * 0.05} Z`} fill="#fff" opacity={0.05} />
      <circle cx={x} cy={by - sh + w * 0.016} r={w * 0.004} fill="#333" />
      <rect x={x - back / 2} y={by - w * 0.012} width={back} height={w * 0.016} rx={w * 0.006} fill="#4a4a4a" />
    </g>
  );
}
