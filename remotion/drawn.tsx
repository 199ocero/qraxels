import * as React from "react";
import * as jsx from "react/jsx-runtime";
import * as remotion from "remotion";
import * as THREE from "three";
import { FPS, H, SAFE, W, font, stage } from "./theme.ts";
import { D, Figure, Ground, HIP, SIT, STAND, Stamp, StatCounter, VICTORY, clamp, go, hooded, lerp, mix, run, walk, walkRate } from "./components/Mono.tsx";
import { Three, label3d, stone, toon } from "./components/Figure3D.tsx";
import { bank, carInterior, chart3d, city, dolly, office, orbit, pov, room, sitAt, sitOn, store, street, vault } from "./components/Sets3D.tsx";
import { Banknote, CashStack, Coin, Diamond, Frame, GemPurse, Layer, Laptop, Shine, cyc, ease, footfalls, k01, pop, talking, tall } from "./components/kit.tsx";
import { box, place, row, split } from "./layout.ts";
import { saidAt, tickAt } from "./mono.ts";
import type { VisualProps } from "./components/common.tsx";
import { Backdrop } from "./Brand.tsx";

// Scenes drawn for one video (projects/{id}/draw/scene-NN.tsx, written by Bolt from the director's shot) import
// only these. "kit" is the same drawing kit the library components use (prompts/draw.md documents it; the 3D part,
// Three/hooded/toon/stone/label3d, the sets and cameras with "three", prompts/draw-3d.md); covers
// (projects/{id}/covers/*.tsx, prompts/cover.md) use it too, plus Backdrop.
export const KIT = { W, H, FPS, SAFE, font, stage, D, HIP, STAND, SIT, VICTORY, Figure, Ground, Stamp, StatCounter, Frame, Layer, Shine, Diamond, GemPurse, Coin, Banknote, CashStack, Laptop, clamp, ease, pop, k01, cyc, go, lerp, mix, walk, run, walkRate, tickAt, saidAt, tall, box, split, row, place, Backdrop, Three, hooded, toon, stone, label3d, talking, street, room, store, office, carInterior, city, vault, bank, chart3d, orbit, dolly, pov, sitOn, sitAt, footfalls };
const MODULES: Record<string, unknown> = { react: React, "react/jsx-runtime": jsx, remotion, three: THREE, kit: KIT };
export const IMPORTS = Object.keys(MODULES);

// esbuild's CommonJS output (server/bots/draw.ts toJs) → the file's exports.
function load(js: string) {
  const m = { exports: {} as { default?: unknown; sounds?: unknown } };
  const req = (name: string) => {
    if (!(name in MODULES)) throw new Error(`can't import "${name}"; only ${IMPORTS.join(", ")}`);
    return MODULES[name];
  };
  new Function("require", "module", "exports", js)(req, m, m.exports);
  return m.exports;
}
// → the file's default export.
export function compile(js: string): React.FC<VisualProps<any>> {
  const d = load(js).default;
  if (typeof d !== "function") throw new Error("the file must `export default` a component");
  return d as React.FC<VisualProps<any>>;
}

// The scene's sounds, from the drawing's `export function sounds({ dur, w })` (prompts/draw-3d.md): an ambience bed
// `{ id }` and spot sounds `{ id, f, vol? }` on its frames. A drawing without it, or whose sounds() throws, is silent.
export type DrawnSound = { id: string; f?: number; vol?: number; dur?: number };
export function soundsOf(js: string, args: { dur: number; w: { word: string; start: number }[] }): DrawnSound[] {
  try {
    const fn = load(js).sounds;
    const out = typeof fn === "function" ? fn(args) : [];
    return Array.isArray(out) ? out.filter((x): x is DrawnSound => !!x && typeof x.id === "string" && (x.f === undefined || Number.isFinite(x.f))) : [];
  } catch (e) {
    console.error(`DRAW_SOUND_FAIL ${(e as Error).message}`);
    return [];
  }
}

// A 3D library picture (remotion/components/3d), or its flat original when it throws. LIB3D_FAIL logs tell
// scripts/convert-3d.ts which ones to redraw.
export class Try extends React.Component<{ name: string; fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: Error) {
    console.error(`LIB3D_FAIL ${this.props.name} ${e.message}`);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// A drawn scene, or the library picture when it doesn't compile or throws. DRAW_FAIL logs tell the build step
// (renderStills) which scene broke and why, so it can be redrawn.
type Props = { i: number; js: string; fallback: React.ReactNode; props: VisualProps<any> };
export class Drawn extends React.Component<Props, { failed: boolean }> {
  state = { failed: false };
  C = (() => {
    try {
      return compile(this.props.js);
    } catch (e) {
      console.error(`DRAW_FAIL ${this.props.i} ${(e as Error).message}`);
      return null;
    }
  })();
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: Error) {
    console.error(`DRAW_FAIL ${this.props.i} ${e.message}`);
  }
  render() {
    const C = this.C;
    return this.state.failed || !C ? this.props.fallback : <C {...this.props.props} />;
  }
}
