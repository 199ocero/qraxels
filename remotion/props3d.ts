import * as THREE from "three";
import { nightGlass, print } from "./surfaces.ts";
import type { Tools, V3 } from "./worldkit.ts";

// Ready-made objects for the "how to build" worlds, modelled in code the way the real thing is put together: w.prop("safe", pos, opts).
// Each stands on y = 0 with its front to +z. Moving pieces are in `part`, each a group on its own hinge or axle.
// PROPS says what there is; prompts/draw-howto.md gets that list.

export type Prop = THREE.Group & { part: Record<string, THREE.Object3D> };
type Opts = { parent?: THREE.Object3D; turn?: number; scale?: number; w?: number; h?: number; d?: number; r?: number; n?: number; color?: string; words?: string; from?: number; on?: number; off?: number; power?: number; open?: number };

export const PROPS: Record<string, string> = {
  safe: "old iron safe 0.95 wide, 1.25 high, 0.85 deep, hollow with a shelf (w, h, d, color, words on its plate). part.door (hinged right, +110 about y opens), part.dial, part.handle",
  vault_door: "round steel bank vault door in its frame, 2r + 0.7 wide and high (r = 1.05). part.leaf (hinged right, +100 about y opens, its locking bolts show), part.wheel",
  deposit_boxes: "wall of numbered steel deposit boxes with keyholes, 0.42 x 0.3 each (n columns = 8, r rows = 6, from = 101 the first number). part.open is one box door that opens (-100 about y)",
  bed: "wooden bed 1.6 wide, 2.15 long, headboard on the left, with pillow and blanket. part.mattress lifts at the headboard (+30 about z); cash fits under it at y 0.42",
  window: "night window with frame, bars, sill and curtains, 1.5 x 1.3 (w, h); put it on a wall's front face, pos is the bottom middle",
  door: "panelled wooden door in its frame, 0.95 x 2.1 (color, words for a sign). part.leaf (hinged left, -95 about y opens)",
  counter: "bank or shop counter with panelled front and marble top, 4 wide, 1.1 high, 0.75 deep (w)",
  cash_register: "brass till with keys and a drawer, 0.5 wide. part.drawer slides out (move by z 0.3)",
  desk: "wooden desk with drawers, 1.5 x 0.76 x 0.75 (w)",
  table: "wooden table with turned legs, 1.8 x 0.78 x 1 (w, d)",
  chair: "wooden chair, seat 0.46 high, faces +z",
  shelf: "wooden wall shelf with jars and books, 1.6 wide (w)",
  stove: "white kitchen stove with knobs, rings and an oven window, 0.6 wide, 0.9 high",
  fridge: "fridge 0.7 wide, 1.8 high with handles and feet. part.door (hinged right, +100 about y opens)",
  wall_lamp: "brass wall lamp with a glass shade, lit; pos is on the wall's front face (power, on, off)",
  hanging_lamp: "enamel shade on a cord, lit; pos is the bulb, the cord goes up h = 1.2 (color, power, on, off)",
  street_lamp: "iron street lamp, 3.4 high, lit (power, on, off)",
  table_lamp: "green banker's lamp with a brass foot, 0.42 high, lit (power, on, off)",
  lantern: "miner's oil lantern, 0.32 high, lit (power, on, off)",
  alarm: "red alarm beacon for a wall, blinking; pos is on the wall (on, off)",
  camera: "security camera on a bracket; pos is on the wall. part.head turns about y",
  column: "fluted stone column with base and capital, 3.3 high (h, r = 0.3)",
  pediment: "stone beam and triangle gable for over columns, 9.6 wide (w, words carved in it)",
  key: "old brass key standing up, 1 high (scale)",
  padlock: "brass padlock, 0.34 wide, 0.5 high. part.shackle lifts open",
  drill: "power drill, 0.45 long, the bit points to +x; pos is its middle. part.bit spins about x",
  roulette: "roulette wheel in its wooden bowl, 37 numbered red, black and green pockets, on a stand, 1 high (r = 0.6). part.wheel spins about y, part.ball",
  slot_machine: "slot machine with chrome trim, lit sign and three reels, 0.65 wide, 1.75 high. part.lever (+60 about x pulls it), part.reel1, part.reel2, part.reel3 turn about x",
  chips: "stack of casino chips with striped edges (n = 8 chips, color)",
  die: "casino die with pips, 0.2 (scale); its middle is the origin, so it tumbles well",
  rope_post: "brass post with a red velvet rope to the next one 1.4 to the right",
  excavator: "yellow excavator 6 long, 3 high, its arm to +x. part.house turns about y, part.boom, part.stick, part.bucket about z",
  truck: "truck 5.4 long driving to +x: color, words on its side, h = 0 for an open tipper. part.box tips (-40 about z... its back end), part.wheel0 to part.wheel5 turn about z",
  mine_cart: "iron mine cart full of ore with gold in it, 1.1 long, for the rails along x. part.wheel0 to part.wheel3 turn about z",
  rails: "rails on wooden sleepers along x (w = 4 long)",
  timber: "mine timber frame: two posts, a beam and wedges, 2 wide, 2 high (w, h)",
  pickaxe: "pickaxe standing on its handle, 0.9 high", shovel: "shovel standing on its blade, 1.2 high", ladder: "wooden ladder (h = 2.4)",
  crate: "nailed wooden crate, 0.7 (w, words)", barrel: "oak barrel with iron hoops, 0.9 high", sack: "tied canvas money sack, 0.6 high (words = \"$\")",
  wheelbarrow: "wheelbarrow, 1.4 long, its wheel to +x. part.wheel",
  ore: "lump of rock with veins of gold, r = 0.4 across", nugget: "gold nugget (r = 0.15)",
};

export function makeProps(w: Tools) {
  const { box, cyl, ball, ring, group, text, lathe, extrude, tube, lamp, mat } = w;
  const P = Math.PI;
  type At = THREE.Object3D;
  // a cylinder lying towards the camera / along x
  const face = (r: number, h: number, pos: V3, m: Parameters<typeof cyl>[3], p: At, r2 = r) => { const o = cyl(r, h, pos, m, p, r2); o.rotation.x = P / 2; return o; };
  const along = (r: number, h: number, pos: V3, m: Parameters<typeof cyl>[3], p: At, r2 = r) => { const o = cyl(r, h, pos, m, p, r2); o.rotation.z = -P / 2; return o; };
  const around = (n: number, r: number, fn: (x: number, y: number, a: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * P * 2; fn(Math.cos(a) * r, Math.sin(a) * r, a, i); } };
  const bolt = (r: number, pos: V3, p: At, m = "steel") => { face(r * 1.5, r * 0.4, pos, m, p); const o = w.poly(6, r, r * 1.1, pos, m, p); o.rotation.x = P / 2; return o; };
  const parts = (g: THREE.Object3D, part: Record<string, THREE.Object3D>) => Object.assign(g, { part });
  const rim = (x0: number, y0: number, x1: number, y1: number, z: number, t: number, m: string, p: At) => { // a thin painted or metal frame line
    box([x1 - x0, t, t], [(x0 + x1) / 2, y0 - t / 2, z], m, p); box([x1 - x0, t, t], [(x0 + x1) / 2, y1 - t / 2, z], m, p);
    box([t, y1 - y0, t], [x0, y0, z], m, p); box([t, y1 - y0, t], [x1, y0, z], m, p);
  };
  // a sunk panel with its moulding, as on doors, desks and counters
  const panel = (pw: number, ph: number, pos: V3, m: string, p: At, shade = 0.78) => {
    const g = group(pos, p);
    box([pw, ph, 0.012], [0, 0, 0], mat(m, shade), g);
    const t = 0.022;
    for (const y of [0, ph - t]) box([pw, t, 0.03], [0, y, 0.005], m, g);
    for (const x of [-1, 1]) box([t, ph, 0.03], [x * (pw / 2 - t / 2), 0, 0.005], m, g);
    box([pw - 0.12, ph - 0.12, 0.016], [0, 0.06, 0.006], m, g);
    return g;
  };
  const turned = (h: number, r: number, pos: V3, m: string, p: At) => // a leg off a lathe
    lathe([[0, 0], [r * 0.6, 0], [r * 0.75, h * 0.04], [r * 0.5, h * 0.1], [r * 0.72, h * 0.3], [r * 0.95, h * 0.55], [r * 0.6, h * 0.68], [r, h * 0.72], [r, h * 0.75], [r * 0.7, h * 0.78], [r, h * 0.82], [r, h], [0, h]], pos, m, p);
  const tyre = (r: number, t: number, pos: V3, p: At, hub = "steel") => { // axle along z
    const g = group(pos, p);
    const o = lathe([[r * 0.56, -t / 2], [r * 0.9, -t / 2], [r, -t * 0.3], [r, t * 0.3], [r * 0.9, t / 2], [r * 0.56, t / 2], [r * 0.56, -t / 2]], [0, 0, 0], "rubber", g);
    o.rotation.x = P / 2;
    around(22, r, (x, y, a) => { const k = box([r * 0.05, r * 0.14, t * 0.96], [x, y, 0], "rubber", g); k.rotation.z = a; k.geometry.translate(0, -r * 0.07, 0); });
    for (const s of [-1, 1]) {
      const h = lathe([[0, 0], [r * 0.2, 0], [r * 0.24, -t * 0.12], [r * 0.46, -t * 0.2], [r * 0.5, 0], [r * 0.57, 0.004]], [0, 0, s * t * 0.46], hub, g);
      h.rotation.x = s * P / 2;
      around(6, r * 0.32, (x, y) => void ball(r * 0.045, [x, y - r * 0.045, s * t * 0.36], "chrome", g));
    }
    return g;
  };
  const glass = () => mat("glass");

  const make: Record<string, (g: THREE.Group, o: Opts) => Prop> = {
    safe(g, { w: W = 0.95, h: H = 1.25, d: D = 0.85, color = "enamel", words = "STRONG & SONS" }) {
      const t = 0.08, y0 = 0.1;
      for (const x of [-1, 1]) for (const z of [-1, 1]) { lathe([[0, 0], [0.05, 0], [0.065, 0.03], [0.04, 0.07], [0.06, 0.1], [0, 0.1]], [x * (W / 2 - 0.08), 0, z * (D / 2 - 0.08)], "iron", g); }
      const B = H - y0;
      box([W, B, t], [0, y0, -D / 2 + t / 2], color, g);
      for (const s of [-1, 1]) box([t, B, D], [s * (W / 2 - t / 2), y0, 0], color, g);
      box([W, t, D], [0, y0, 0], color, g);
      box([W, t, D], [0, H - t, 0], color, g);
      box([W + 0.05, 0.045, D + 0.05], [0, H - 0.005, 0], color, g); // the cornice and plinth
      box([W + 0.05, 0.06, D + 0.05], [0, y0 - 0.02, 0], color, g);
      box([W - t * 2, 0.02, D - 0.2], [0, y0 + B * 0.5, -0.04], "steel", g);
      box([W - t * 2, B - t * 2, 0.01], [0, y0 + t, -D / 2 + t + 0.006], "iron", g);
      for (const s of [-1, 1]) for (const z of [-D / 2 + 0.06, D / 2 - 0.06]) box([0.006, B - 0.12, 0.008], [s * (W / 2 + 0.001), y0 + 0.06, z], "brass", g);
      const door = group([W / 2 - 0.02, y0, D / 2], g); // hinged on the right
      const dw = W - 0.04, dh = B - 0.03, X = -dw / 2;
      box([dw, dh, 0.07], [X, 0.015, 0.035], color, door);
      box([dw - 0.2, dh - 0.2, 0.09], [X, 0.1, -0.045], "steel", door); // the plug that fills the opening
      box([dw - 0.3, dh - 0.3, 0.02], [X, 0.15, -0.095], "iron", door);
      for (const y of [0.25, 0.5, 0.75]) along(0.026, 0.09, [-dw + 0.04, dh * y, -0.05], "chrome", door).rotation.z = P / 2; // locking bolts
      rim(-dw + 0.06, 0.08, -0.06, dh - 0.05, 0.072, 0.007, "brass", door);
      rim(-dw + 0.08, 0.1, -0.08, dh - 0.07, 0.072, 0.003, "brass", door);
      for (const y of [0.16, 0.84]) { cyl(0.03, 0.15, [0.012, dh * y - 0.075, 0.05], "brass", door); for (const k of [-0.085, 0.085]) ball(0.02, [0.012, dh * y + k - 0.02, 0.05], "brass", door); box([0.13, 0.05, 0.012], [-0.07, dh * y - 0.025, 0.075], "brass", door); }
      const dial = group([X + dw * 0.16, dh * 0.56, 0.072], door);
      face(0.095, 0.012, [0, 0, 0], "chrome", dial);
      const ticks = print(256, 256, (c) => { c.fillStyle = "#101012"; c.fillRect(0, 0, 256, 256); c.translate(128, 128); c.fillStyle = c.strokeStyle = "#f2f0e8"; c.font = "700 19px Arial"; c.textAlign = "center"; for (let i = 0; i < 50; i++) { c.save(); c.rotate((i / 50) * P * 2); c.fillRect(-1, -122, i % 5 ? 1.6 : 3.2, i % 5 ? 12 : 22); if (i % 5 === 0) c.fillText(String(i * 2), 0, -78); c.restore(); } }, 0.35);
      const plate = new THREE.Mesh(new THREE.CircleGeometry(0.083, 48), ticks);
      plate.position.z = 0.0135;
      dial.add(plate);
      face(0.036, 0.04, [0, 0, 0.012], "chrome", dial, 0.03);
      around(18, 0.034, (x, y) => void face(0.0035, 0.036, [x, y, 0.013], "steel", dial));
      const handle = group([X - dw * 0.2, dh * 0.56, 0.072], door);
      face(0.06, 0.015, [0, 0, 0], "brass", handle);
      face(0.028, 0.07, [0, 0, 0.01], "brass", handle);
      around(5, 0.075, (x, y, a) => { const s = cyl(0.011, 0.14, [0, 0, 0.06], "brass", handle); s.rotation.z = a - P / 2; ball(0.02, [x * 1.95, y * 1.95 - 0.02, 0.06], "brass", handle); }, P / 2);
      const name = print(512, 128, (c) => { c.fillStyle = "#c69a45"; c.fillRect(0, 0, 512, 128); c.strokeStyle = "#3a2608"; c.lineWidth = 5; c.strokeRect(10, 10, 492, 108); c.fillStyle = "#2a1a05"; c.font = `700 ${Math.min(58, 800 / words.length)}px Georgia, serif`; c.textAlign = "center"; c.fillText(words, 256, 82); }, 0.35, 0.5);
      box([dw * 0.5, dw * 0.125, 0.008], [X, dh * 0.8, 0.076], name, door);
      return parts(g, { door, dial, handle }) as Prop;
    },
    vault_door(g, { r = 1.05 }) {
      const S = r + 0.35, cy = S;
      const hole = new THREE.Path().absarc(0, 0, r, 0, P * 2, true);
      extrude([[-S, -S], [S, -S], [S, S], [-S, S]], 0.28, [0, cy, 0], mat("iron", 1.25), g, { holes: [hole], bevel: 0.02 });
      const f = group([0, cy, 0.14], g);
      ring(r + 0.05, 0.035, [0, 0, 0.01], "steel", f);
      for (let i = 0; i < 24; i++) { const s = Math.floor(i / 6), k = -S + 0.11 + ((i % 6) / 6) * (S * 2 - 0.22); const [x, y] = [[k, S - 0.11], [S - 0.11, -k], [-k, -S + 0.11], [-S + 0.11, k]][s]; bolt(0.032, [x, y, 0.005], f); }
      const leaf = group([r + 0.14, cy, 0.2], g);
      const L = group([-r - 0.14, 0, 0], leaf); // the door's own middle
      const plug = lathe([[0, -0.34], [r * 0.8, -0.34], [r * 0.8, -0.24], [r * 0.9, -0.24], [r * 0.9, -0.12], [r * 0.985, -0.12], [r * 0.985, 0], [r + 0.11, 0], [r + 0.11, 0.07], [r + 0.07, 0.1], [r * 0.9, 0.1], [r * 0.88, 0.07], [r * 0.64, 0.07], [r * 0.62, 0.12], [r * 0.5, 0.12], [r * 0.48, 0.08], [0, 0.08]], [0, 0, 0], mat("steel", 0.8), L, 96);
      plug.rotation.x = P / 2;
      around(20, r * 0.86, (x, y, a) => { const b = cyl(0.045, 0.17, [x, y, -0.18], "chrome", L); b.rotation.z = a - P / 2; }); // locking bolts round the edge
      around(24, r + 0.02, (x, y) => void bolt(0.026, [x, y, 0.1], L, "brass"));
      around(8, 0, (_x, _y, a) => { const s = group([0, 0, 0.07], L); s.rotation.z = a; box([r * 0.3, 0.07, 0.05], [r * 0.75, -0.035, 0.02], "brass", s); along(0.02, r * 0.34, [r * 0.58, 0, 0.06], "chrome", s); bolt(0.022, [r * 0.86, 0, 0.045], s); });
      around(16, r * 0.56, (x, y) => void bolt(0.02, [x, y, 0.12], L));
      face(r * 0.47, 0.012, [0, 0, 0.08], mat("iron", 0.55), L); // dark behind the wheel, so the wheel reads
      const wheel = group([0, 0, 0.08], L);
      face(0.07, 0.22, [0, 0, 0], "brass", wheel, 0.055);
      ring(r * 0.36, 0.03, [0, 0, 0.18], "brass", wheel);
      around(5, r * 0.36, (x, y, a) => { const s = cyl(0.018, r * 0.36, [0, 0, 0.18], "chrome", wheel); s.rotation.z = a - P / 2; const k = cyl(0.022, 0.13, [x, y, 0.18], "brass", wheel); k.rotation.z = a - P / 2; ball(0.034, [x * 1.4, y * 1.4 - 0.034, 0.18], "brass", wheel); }, P / 2);
      for (const y of [-0.5, 0.5]) { // the hinge that carries it
        cyl(0.09, 0.3, [0.06, y * r - 0.15, 0.02], "steel", leaf); cyl(0.1, 0.03, [0.06, y * r + 0.15, 0.02], "brass", leaf); cyl(0.1, 0.03, [0.06, y * r - 0.18, 0.02], "brass", leaf);
        const arm = extrude([[0, -0.1], [-r * 0.5, -0.05], [-r * 0.5, 0.05], [0, 0.1]], 0.07, [0.05, y * r, 0.12], mat("steel", 0.8), leaf); arm.castShadow = true;
        bolt(0.03, [-r * 0.36, y * r, 0.16], leaf); bolt(0.03, [-r * 0.14, y * r, 0.16], leaf);
      }
      return parts(g, { leaf, wheel }) as Prop;
    },
    deposit_boxes(g, { n = 8, r = 6, from = 101 }) {
      const [bw, bh] = [0.42, 0.3];
      box([n * bw + 0.1, r * bh + 0.1, 0.3], [0, 0, -0.15], "iron", g);
      let open: THREE.Object3D = g;
      for (let y = 0; y < r; y++) for (let x = 0; x < n; x++) {
        const d = group([(x - n / 2) * bw + 0.012, 0.05 + y * bh + 0.012, 0.004], g);
        const [dw, dh] = [bw - 0.024, bh - 0.024];
        box([dw, dh, 0.022], [dw / 2, 0, 0], mat("steel", 0.82 + ((x * 7 + y * 5) % 4) * 0.06), d);
        const m = 0.02; rim(m, m, dw - m, dh - m, 0.013, 0.004, "iron", d);
        box([0.13, 0.05, 0.006], [dw / 2, dh * 0.66, 0.014], "brass", d);
        text(String(from + (r - 1 - y) * n + x), 0.04, [dw / 2, dh * 0.66 + 0.025, 0.019], "#1d1406", d);
        for (const k of [0.36, 0.64]) { face(0.021, 0.008, [dw * k, dh * 0.34, 0.011], "brass", d); box([0.005, 0.018, 0.003], [dw * k, dh * 0.34 - 0.009, 0.0195], "black", d); }
        for (const k of [0.2, 0.8]) cyl(0.007, 0.045, [0.002, dh * k - 0.022, 0.012], "chrome", d);
        if (x === Math.floor(n / 2) && y === Math.min(r - 1, 3)) open = d;
      }
      return parts(g, { open }) as Prop;
    },
    bed(g) {
      const wood = "darkwood";
      const [L, W] = [2.15, 1.6];
      for (const z of [-1, 1]) { lathe([[0, 0], [0.045, 0], [0.06, 0.06], [0.04, 0.12], [0.055, 0.3], [0.055, 1.02], [0.035, 1.06], [0.065, 1.12], [0.05, 1.19], [0, 1.21]], [-L / 2, 0, z * (W / 2)], wood, g); lathe([[0, 0], [0.045, 0], [0.06, 0.06], [0.04, 0.12], [0.055, 0.3], [0.055, 0.5], [0.06, 0.56], [0, 0.6]], [L / 2, 0, z * (W / 2)], wood, g); }
      box([0.05, 0.72, W - 0.1], [-L / 2, 0.3, 0], wood, g);
      for (let i = -1; i <= 1; i++) { const p = panel(0.46, 0.52, [-L / 2 + 0.03, 0.42, i * 0.49], wood, g); p.rotation.y = P / 2; }
      box([0.09, 0.07, W + 0.05], [-L / 2, 1.0, 0], wood, g);
      box([0.05, 0.3, W - 0.1], [L / 2, 0.16, 0], wood, g);
      for (const z of [-1, 1]) box([L - 0.06, 0.2, 0.045], [0, 0.2, z * (W / 2)], wood, g);
      for (let i = 0; i < 9; i++) box([0.11, 0.022, W - 0.08], [-L / 2 + 0.2 + i * 0.22, 0.38, 0], "planks", g); // the slats
      const mattress = group([-L / 2 + 0.05, 0.42, 0], g);
      const tick = print(512, 256, (c) => { c.fillStyle = "#e6dfcd"; c.fillRect(0, 0, 512, 256); for (let x = 0; x < 512; x += 32) { c.fillStyle = "#4b6a93"; c.fillRect(x, 0, 7, 256); c.fillStyle = "#9db2cc"; c.fillRect(x + 11, 0, 2, 256); } }, 0.95);
      box([L - 0.12, 0.22, W - 0.1], [(L - 0.12) / 2, 0, 0], tick, mattress, 0.07);
      for (const y of [0.02, 0.2]) { for (const s of [-1, 1]) along(0.009, L - 0.26, [0.07, y, s * (W / 2 - 0.058)], "fabric", mattress); const e = cyl(0.009, W - 0.24, [L - 0.128, y, -W / 2 + 0.12], "fabric", mattress); e.rotation.x = P / 2; }
      for (let x = 0; x < 6; x++) for (let z = 0; z < 4; z++) ball(0.014, [0.3 + x * 0.3, 0.21, -0.54 + z * 0.36], "fabric", mattress);
      const blanket = w.cloth([1.15, W + 0.0], [L - 0.66, 0.232, 0], mat("#7d2b31"), mattress, { drop: 0.26, folds: 11 });
      blanket.castShadow = true;
      for (const z of [-0.37, 0.37]) { const p = ball(0.3, [0.32, 0.2, z], "fabric", mattress); p.scale.set(0.72, 0.28, 1.08); }
      return parts(g, { mattress }) as Prop;
    },
    window(g, { w: W = 1.5, h: H = 1.3 }) {
      box([W, H, 0.02], [0, 0, 0.012], nightGlass(), g);
      for (const s of [-1, 1]) box([0.08, H + 0.12, 0.08], [s * (W / 2 + 0.02), -0.04, 0.04], "white", g);
      for (const y of [-0.06, H - 0.02]) box([W + 0.12, 0.08, 0.08], [0, y, 0.04], "white", g);
      box([0.035, H, 0.05], [0, 0, 0.04], "white", g);
      for (const y of [0.34, 0.67]) box([W, 0.03, 0.05], [0, H * y, 0.04], "white", g);
      box([W + 0.26, 0.045, 0.2], [0, -0.1, 0.1], "white", g);
      along(0.016, W + 0.5, [-W / 2 - 0.25, H + 0.14, 0.13], "brass", g);
      for (const s of [-1, 1]) {
        ball(0.03, [s * (W / 2 + 0.26), H + 0.11, 0.13], "brass", g);
        w.drape([0.36, H + 0.3], [s * (W / 2 + 0.04), -0.2, 0.13], mat("velvet"), g);
      }
      return parts(g, {}) as Prop;
    },
    door(g, { color = "darkwood", words }) {
      const [W, H] = [0.95, 2.1];
      for (const s of [-1, 1]) box([0.1, H + 0.1, 0.16], [s * (W / 2 + 0.05), 0, 0], color, g);
      box([W + 0.2, 0.1, 0.16], [0, H, 0], color, g);
      box([W + 0.28, 0.05, 0.2], [0, H + 0.1, 0], color, g);
      const leaf = group([-W / 2, 0, 0.02], g);
      box([W - 0.01, H - 0.02, 0.045], [W / 2, 0.01, 0], color, leaf);
      for (const s of [1, -1]) for (const [x, y, h] of [[0.27, 0.16, 0.78], [0.68, 0.16, 0.78], [0.27, 1.1, 0.84], [0.68, 1.1, 0.84]]) { const p = panel(0.34, h, [x, y, s * 0.024], color, leaf); if (s < 0) p.rotation.y = P; }
      for (const y of [0.3, 1.05, 1.8]) cyl(0.014, 0.1, [0.004, y, 0.028], "brass", leaf);
      for (const s of [1, -1]) { face(0.032, 0.008, [W - 0.09, 1.0, s * 0.024], "brass", leaf); const k = lathe([[0, 0], [0.012, 0], [0.012, 0.03], [0.034, 0.045], [0.034, 0.06], [0.018, 0.075], [0, 0.076]], [W - 0.09, 1.0, s * 0.026], "brass", leaf); k.rotation.x = s * P / 2; }
      if (words) { box([0.5, 0.16, 0.01], [W / 2, 1.62, 0.05], "brass", leaf); text(words, 0.1, [W / 2, 1.7, 0.058], "#1d1406", leaf); }
      return parts(g, { leaf }) as Prop;
    },
    counter(g, { w: W = 4, color = "darkwood" }) {
      box([W, 1.0, 0.6], [0, 0.06, 0], color, g);
      box([W + 0.06, 0.1, 0.66], [0, 0, 0], mat(color, 0.6), g);
      const n = Math.max(2, Math.round(W / 0.75));
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (W / n); panel(W / n - 0.12, 0.72, [x, 0.2, 0.302], color, g); }
      for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (W - 0.07); box([0.07, 0.96, 0.03], [x, 0.1, 0.31], color, g); box([0.1, 0.04, 0.05], [x, 1.0, 0.31], "brass", g); }
      box([W + 0.1, 0.035, 0.72], [0, 1.04, 0.02], color, g);
      box([W + 0.16, 0.045, 0.8], [0, 1.072, 0.02], "marble", g, 0.014);
      along(0.02, W - 0.1, [-W / 2 + 0.05, 0.16, 0.43], "brass", g); // the foot rail
      for (let i = 0; i <= n; i++) { const b = cyl(0.012, 0.14, [(i / n - 0.5) * (W - 0.2), 0.16, 0.3], "brass", g); b.rotation.x = P / 2; }
      return parts(g, {}) as Prop;
    },
    cash_register(g) {
      box([0.52, 0.07, 0.46], [0, 0, 0], "darkwood", g);
      extrude([[-0.2, 0.2], [0.2, 0.2], [0.2, 0.3], [0.04, 0.46], [-0.2, 0.5]], 0.44, [0, 0, 0], "brass", g).rotation.y = -P / 2;
      const drawer = group([0, 0.075, 0.02], g);
      box([0.44, 0.1, 0.38], [0, 0, 0], "darkwood", drawer);
      box([0.48, 0.12, 0.02], [0, -0.004, 0.2], "brass", drawer);
      face(0.02, 0.03, [0, 0.055, 0.21], "chrome", drawer);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { const k = group([-0.165 + x * 0.066, 0.33 + y * 0.036, 0.185 - y * 0.037], g); k.rotation.x = P / 4; cyl(0.006, 0.03, [0, 0, 0], "chrome", k); cyl(0.022, 0.012, [0, 0.03, 0], x === 5 ? "#a3121f" : "white", k); }
      box([0.34, 0.12, 0.1], [0, 0.5, -0.1], "brass", g);
      box([0.28, 0.08, 0.01], [0, 0.52, -0.046], "black", g);
      text("$100", 0.07, [0, 0.56, -0.038], "#ffe6a0", g);
      for (const s of [-1, 1]) ball(0.02, [s * 0.15, 0.62, -0.1], "brass", g);
      return parts(g, { drawer }) as Prop;
    },
    desk(g, { w: W = 1.5 }) {
      box([W, 0.04, 0.75], [0, 0.72, 0], "darkwood", g, 0.012);
      box([W - 0.1, 0.01, 0.6], [0, 0.76, 0], mat("leather", 0.7), g);
      for (const s of [-1, 1]) {
        box([0.4, 0.66, 0.66], [s * (W / 2 - 0.23), 0.06, 0], "darkwood", g);
        box([0.43, 0.06, 0.69], [s * (W / 2 - 0.23), 0, 0], mat("darkwood", 0.7), g);
        for (let i = 0; i < 3; i++) { panel(0.36, 0.19, [s * (W / 2 - 0.23), 0.09 + i * 0.205, 0.332], "darkwood", g); tube([[-0.05, 0, 0], [-0.045, -0.012, 0.03], [0.045, -0.012, 0.03], [0.05, 0, 0]].map(([x, y, z]) => [x + s * (W / 2 - 0.23), y + 0.19 + i * 0.205, z + 0.345] as V3), 0.006, "brass", g); }
      }
      return parts(g, {}) as Prop;
    },
    table(g, { w: W = 1.8, d: D = 1 }) {
      box([W, 0.045, D], [0, 0.735, 0], "wood", g, 0.014);
      for (const z of [-1, 1]) box([W - 0.22, 0.1, 0.025], [0, 0.635, z * (D / 2 - 0.09)], "wood", g);
      for (const x of [-1, 1]) box([0.025, 0.1, D - 0.22], [x * (W / 2 - 0.09), 0.635, 0], "wood", g);
      for (const x of [-1, 1]) for (const z of [-1, 1]) turned(0.735, 0.05, [x * (W / 2 - 0.1), 0, z * (D / 2 - 0.1)], "wood", g);
      return parts(g, {}) as Prop;
    },
    chair(g) {
      box([0.44, 0.035, 0.42], [0, 0.44, 0], "wood", g, 0.014);
      for (const x of [-1, 1]) { turned(0.44, 0.028, [x * 0.18, 0, 0.17], "wood", g); const b = cyl(0.02, 0.95, [x * 0.18, 0, -0.17], "wood", g, 0.016); b.rotation.x = -0.07; }
      for (const y of [0.58, 0.72, 0.86]) { const s = box([0.36, 0.055, 0.018], [0, y, -0.17 - y * 0.07], "wood", g); s.rotation.x = -0.07; }
      for (const z of [-0.17, 0.17]) along(0.011, 0.36, [-0.18, 0.2, z], "wood", g);
      return parts(g, {}) as Prop;
    },
    shelf(g, { w: W = 1.6 }) {
      box([W, 0.035, 0.26], [0, 0, 0.13], "wood", g);
      for (const s of [-1, 1]) extrude([[0, 0], [0.2, 0], [0.03, -0.2], [0, -0.2]], 0.03, [s * (W / 2 - 0.15), 0, 0.01], "wood", g).rotation.y = -P / 2;
      let x = -W / 2 + 0.12;
      for (let i = 0; x < W / 2 - 0.12; i++) {
        if (i % 4 === 3) { lathe([[0, 0], [0.05, 0], [0.058, 0.02], [0.058, 0.13], [0.035, 0.15], [0.035, 0.165], [0, 0.165]], [x + 0.03, 0.035, 0.13], "white", g); cyl(0.04, 0.025, [x + 0.03, 0.2, 0.13], "brass", g); x += 0.16; }
        else { const h = 0.19 + ((i * 37) % 7) * 0.01; box([0.035, h, 0.15], [x, 0.035, 0.13], ["#7a1f22", "#24466b", "#2f5a3a", "#8a6a2c", "#3b2a4d"][i % 5], g); for (const y of [0.2, 0.8]) box([0.036, 0.005, 0.151], [x, 0.035 + h * y, 0.13], "brass", g); x += 0.042; }
      }
      return parts(g, {}) as Prop;
    },
    stove(g) {
      box([0.6, 0.84, 0.6], [0, 0.05, 0], "white", g);
      for (const x of [-1, 1]) cyl(0.02, 0.05, [x * 0.25, 0, 0.25], "black", g);
      box([0.62, 0.03, 0.62], [0, 0.89, 0], "chrome", g);
      for (const x of [-1, 1]) for (const z of [-1, 1]) { cyl(0.1, 0.012, [x * 0.14, 0.92, z * 0.14], "black", g); for (const r of [0.04, 0.065, 0.09]) ring(r, 0.006, [x * 0.14, 0.934, z * 0.14], "iron", g).rotation.x = P / 2; }
      box([0.6, 0.16, 0.05], [0, 0.92, -0.28], "white", g);
      for (let i = 0; i < 5; i++) { face(0.026, 0.02, [-0.22 + i * 0.11, 0.8, 0.3], "chrome", g); box([0.006, 0.03, 0.01], [-0.22 + i * 0.11, 0.8, 0.322], "#a3121f", g); }
      box([0.54, 0.5, 0.025], [0, 0.2, 0.31], "white", g); box([0.38, 0.26, 0.01], [0, 0.3, 0.324], "black", g); rim(-0.2, 0.29, 0.2, 0.57, 0.328, 0.01, "chrome", g);
      along(0.012, 0.44, [-0.22, 0.65, 0.36], "chrome", g); for (const s of [-1, 1]) face(0.01, 0.04, [s * 0.19, 0.65, 0.32], "chrome", g);
      return parts(g, {}) as Prop;
    },
    fridge(g, { color = "white" }) {
      const t = 0.05;
      box([0.7, 1.75, t], [0, 0.05, -0.3], color, g); for (const s of [-1, 1]) box([t, 1.75, 0.6], [s * 0.325, 0.05, 0], color, g);
      box([0.7, t, 0.6], [0, 0.05, 0], color, g); box([0.7, t, 0.6], [0, 1.75, 0], color, g);
      for (const x of [-1, 1]) cyl(0.025, 0.05, [x * 0.28, 0, 0.22], "black", g);
      for (const y of [0.5, 0.85, 1.2]) box([0.6, 0.012, 0.5], [0, y, 0], "glass", g);
      const door = group([0.35, 0.05, 0.31], g);
      box([0.7, 1.2, 0.06], [-0.35, 0, 0.03], color, door, 0.02); box([0.7, 0.52, 0.06], [-0.35, 1.22, 0.03], color, door, 0.02);
      for (const [y, h] of [[0.7, 0.4], [1.28, 0.3]]) { tube([[-0.62, y, 0.06], [-0.62, y + 0.02, 0.11], [-0.62, y + h - 0.02, 0.11], [-0.62, y + h, 0.06]], 0.012, "chrome", door); }
      box([0.1, 0.03, 0.006], [-0.35, 1.6, 0.062], "chrome", door);
      return parts(g, { door }) as Prop;
    },
    wall_lamp(g, { power = 1.2, on, off }) {
      const p = lathe([[0, 0], [0.06, 0], [0.065, 0.012], [0.04, 0.03], [0, 0.034]], [0, -0.12, 0], "brass", g); p.rotation.x = P / 2; p.scale.y = 1;
      tube([[0, -0.12, 0.02], [0, -0.14, 0.1], [0, -0.1, 0.16], [0, -0.03, 0.16]], 0.011, "brass", g);
      lathe([[0, 0], [0.03, 0], [0.04, 0.02], [0.028, 0.035], [0, 0.035]], [0, -0.04, 0.16], "brass", g);
      lathe([[0.035, 0], [0.055, 0.03], [0.1, 0.12], [0.115, 0.17], [0.11, 0.17], [0.05, 0.035], [0.035, 0.005]], [0, 0, 0.16], w.shade(), g);
      const l = lamp([0, 0.08, 0.16], { power, r: 0.04, parent: g, on, off });
      return parts(g, { bulb: l }) as Prop;
    },
    hanging_lamp(g, { h: H = 1.2, color = "greenpaint", power = 1.7, on, off }) {
      cyl(0.008, H, [0, 0.16, 0], "black", g);
      lathe([[0, 0.2], [0.03, 0.2], [0.035, 0.15], [0.07, 0.13], [0.16, 0.07], [0.27, 0], [0.275, -0.012], [0.265, -0.012], [0.15, 0.055], [0.03, 0.12], [0, 0.12]], [0, 0, 0], color, g);
      cyl(0.03, 0.06, [0, 0.05, 0], "brass", g);
      return parts(g, { bulb: lamp([0, 0, 0], { power, r: 0.06, parent: g, on, off }) }) as Prop;
    },
    street_lamp(g, { power = 2.6, on, off }) {
      lathe([[0, 0], [0.2, 0], [0.2, 0.08], [0.15, 0.1], [0.13, 0.32], [0.16, 0.36], [0.09, 0.44], [0.065, 0.6], [0.055, 2.5], [0.08, 2.54], [0.05, 2.6], [0.045, 2.85], [0.12, 2.92], [0, 2.92]], [0, 0, 0], mat("iron", 0.5), g);
      along(0.016, 0.6, [-0.3, 2.62, 0], mat("iron", 0.5), g); for (const s of [-1, 1]) ball(0.03, [s * 0.3, 2.59, 0], mat("iron", 0.5), g);
      w.poly(6, 0.13, 0.4, [0, 2.93, 0], "glass", g, 0.19);
      around(6, 0.13, (x, z, a) => { const b = cyl(0.009, 0.41, [x, 2.93, z], mat("iron", 0.5), g); b.rotation.set(Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15); });
      lathe([[0, 0.26], [0.02, 0.22], [0.035, 0.18], [0.09, 0.1], [0.22, 0], [0, 0]], [0, 3.33, 0], mat("iron", 0.5), g);
      return parts(g, { bulb: lamp([0, 3.1, 0], { power, r: 0.07, parent: g, on, off }) }) as Prop;
    },
    table_lamp(g, { power = 0.3, on, off }) {
      lathe([[0, 0], [0.1, 0], [0.105, 0.015], [0.06, 0.035], [0.018, 0.05], [0.014, 0.16], [0.024, 0.18], [0.012, 0.2], [0.012, 0.34], [0, 0.34]], [0, 0, 0], "brass", g);
      const s = extrude([...Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * P) * 0.075, Math.sin((i / 12) * P) * 0.07] as [number, number]), ...Array.from({ length: 13 }, (_, i) => [-Math.cos((i / 12) * P) * 0.067, Math.sin((i / 12) * P) * 0.062] as [number, number])], 0.28, [0, 0.33, 0.03], w.shade("#0c7a45"), g, { bevel: 0 });
      s.rotation.y = P / 2;
      cyl(0.004, 0.09, [0.08, 0.24, 0.05], "brass", g);
      return parts(g, { bulb: lamp([0, 0.335, 0.03], { power, r: 0.03, parent: g, on, off }) }) as Prop;
    },
    lantern(g, { power = 1.1, on, off }) {
      lathe([[0, 0], [0.085, 0], [0.085, 0.05], [0.05, 0.065], [0, 0.065]], [0, 0, 0], "iron", g);
      lathe([[0.045, 0.065], [0.07, 0.11], [0.06, 0.18], [0.04, 0.2]], [0, 0, 0], "glass", g);
      lathe([[0, 0.28], [0.03, 0.28], [0.035, 0.25], [0.06, 0.22], [0.065, 0.2], [0, 0.2]], [0, 0, 0], "iron", g);
      for (const s of [-1, 1]) tube([[s * 0.07, 0.05, 0], [s * 0.088, 0.12, 0], [s * 0.06, 0.22, 0]], 0.006, "iron", g);
      tube([[-0.065, 0.22, 0], [-0.07, 0.31, 0], [0, 0.36, 0], [0.07, 0.31, 0], [0.065, 0.22, 0]], 0.004, "steel", g);
      return parts(g, { bulb: lamp([0, 0.13, 0], { power, r: 0.028, parent: g, on, off }) }) as Prop;
    },
    alarm(g, { on, off }) {
      face(0.11, 0.04, [0, 0, 0], "iron", g); face(0.09, 0.02, [0, 0, 0.04], "chrome", g);
      const dome = ball(0.08, [0, -0.08, 0.06], w.shade("#e0201a"), g); dome.scale.z = 1.3;
      for (const a of [0, 1, 2]) { const t = ring(0.085, 0.004, [0, 0, 0.07], "iron", g); t.rotation.y = P / 2; t.rotation.z = (a * P) / 3; }
      return parts(g, { bulb: lamp([0, 0, 0.09], { color: "red", power: 1.7, r: 0.05, parent: g, on, off, blink: true }) }) as Prop;
    },
    camera(g) {
      face(0.05, 0.02, [0, 0, 0], "white", g); tube([[0, 0, 0.02], [0, -0.02, 0.12], [0, -0.08, 0.16]], 0.014, "white", g);
      const head = group([0, -0.1, 0.16], g);
      box([0.1, 0.1, 0.26], [0, -0.06, 0.04], "white", head, 0.02); box([0.12, 0.012, 0.32], [0, 0.045, 0.07], "white", head);
      face(0.038, 0.03, [0, -0.01, 0.165], "black", head); face(0.028, 0.006, [0, -0.01, 0.195], "glass", head); ball(0.006, [0.035, 0.02, 0.17], w.glow("red"), head);
      return parts(g, { head }) as Prop;
    },
    column(g, { h: H = 3.3, r = 0.3, color = "marble" }) {
      box([r * 2.7, 0.14, r * 2.7], [0, 0, 0], color, g);
      lathe([[0, 0], [r * 1.28, 0], [r * 1.34, 0.05], [r * 1.28, 0.1], [r * 1.12, 0.12], [r * 1.12, 0.15], [r * 1.2, 0.2], [r * 1.02, 0.25], [0, 0.25]], [0, 0.14, 0], color, g);
      const pts: [number, number][] = []; // twenty flutes cut into the shaft
      for (let i = 0; i < 160; i++) { const a = (i / 160) * P * 2; const k = r * (1 - 0.085 * Math.max(0, Math.sin(a * 20))); pts.push([Math.cos(a) * k, Math.sin(a) * k]); }
      const s = extrude(pts, H - 0.85, [0, 0.38 + (H - 0.85) / 2, 0], color, g, { bevel: 0, taper: 0.86 }); s.rotation.x = -P / 2;
      lathe([[0, 0], [r * 0.88, 0], [r * 0.94, 0.04], [r * 0.86, 0.07], [r * 0.9, 0.12], [r * 1.18, 0.26], [0, 0.26]], [0, H - 0.5, 0], color, g);
      for (const x of [-1, 1]) for (const z of [-1, 1]) { const v = ring(r * 0.2, r * 0.07, [x * r * 0.95, H - 0.27, z * r * 1.02], color, g); ball(r * 0.1, [x * r * 0.95, H - 0.27 - r * 0.1, z * r * 1.02], color, g); v.castShadow = true; }
      box([r * 2.7, 0.14, r * 2.5], [0, H - 0.14, 0], color, g);
      return parts(g, {}) as Prop;
    },
    pediment(g, { w: W = 9.6, words = "BANK", color = "marble" }) {
      box([W, 0.34, 1.3], [0, 0, 0], color, g); box([W + 0.1, 0.06, 1.4], [0, 0.34, 0], color, g); box([W, 0.5, 1.26], [0, 0.4, 0], color, g);
      for (let x = -W / 2 + 0.1; x < W / 2; x += 0.2) box([0.11, 0.11, 0.09], [x, 0.9, 0.66], color, g); // dentils
      box([W + 0.36, 0.1, 1.7], [0, 1.02, 0], color, g);
      text(words.split("").join("  "), 0.46, [0, 0.65, 0.645], "#17130d", g);
      const H = W * 0.16;
      extrude([[-W / 2, 0], [W / 2, 0], [0, H]], 1.1, [0, 1.12, 0], color, g, { bevel: 0 });
      for (const s of [-1, 1]) { const len = Math.hypot(W / 2 + 0.18, H); const b = box([len, 0.15, 1.7], [0, 0, 0], color, g); b.geometry.translate(-len / 2, 0, 0); b.position.set(0, 1.14 + H, 0); b.rotation.z = s * Math.atan2(H, W / 2 + 0.18); if (s < 0) b.geometry.translate(len, 0, 0); }
      const seal = group([0, 1.12 + H * 0.4, 0.56], g); face(H * 0.26, 0.05, [0, 0, 0], "gold", seal); ring(H * 0.26, 0.025, [0, 0, 0.05], "gold", seal); text("$", H * 0.4, [0, 0, 0.06], "#4a2c04", seal);
      return parts(g, {}) as Prop;
    },
    key(g) {
      const m = "brass";
      ring(0.15, 0.034, [0, 0.82, 0], m, g); ring(0.06, 0.02, [-0.1, 0.71, 0], m, g); ring(0.06, 0.02, [0.1, 0.71, 0], m, g);
      lathe([[0, 0], [0.035, 0], [0.042, 0.01], [0.042, 0.5], [0.07, 0.52], [0.07, 0.55], [0.045, 0.57], [0.065, 0.6], [0.045, 0.64], [0.06, 0.67], [0, 0.69]], [0, 0, 0], m, g);
      extrude([[0, 0], [0.2, 0], [0.2, 0.07], [0.13, 0.07], [0.13, 0.11], [0.2, 0.11], [0.2, 0.2], [0.1, 0.2], [0.1, 0.15], [0.06, 0.15], [0.06, 0.2], [0, 0.2]], 0.045, [0.02, 0.05, 0], m, g);
      return parts(g, {}) as Prop;
    },
    padlock(g) {
      box([0.34, 0.28, 0.12], [0, 0, 0], "brass", g, 0.03); rim(-0.14, 0.04, 0.14, 0.24, 0.062, 0.005, "brass", g);
      face(0.04, 0.012, [0, 0.13, 0.06], "chrome", g); box([0.008, 0.035, 0.004], [0, 0.112, 0.074], "black", g); for (const x of [-1, 1]) for (const y of [0.04, 0.24]) ball(0.01, [x * 0.14, y - 0.01, 0.06], "steel", g);
      const shackle = group([-0.1, 0.28, 0], g);
      tube([[0, -0.06, 0], [0, 0.1, 0], [0.03, 0.18, 0], [0.1, 0.215, 0], [0.17, 0.18, 0], [0.2, 0.1, 0], [0.2, -0.03, 0]], 0.026, "chrome", shackle);
      return parts(g, { shackle }) as Prop;
    },
    drill(g, { color = "yellowpaint" }) {
      const body = lathe([[0, 0], [0.04, 0], [0.056, 0.02], [0.058, 0.17], [0.05, 0.2], [0, 0.2]], [-0.18, 0, 0], color, g); body.rotation.z = -P / 2;
      for (let i = 0; i < 5; i++) box([0.006, 0.05, 0.12], [-0.15 + i * 0.013, -0.025, 0], "black", g);
      along(0.046, 0.05, [0.02, 0, 0], "black", g, 0.04); along(0.034, 0.06, [0.07, 0, 0], "steel", g, 0.02);
      const bit = group([0.13, 0, 0], g); along(0.009, 0.16, [0, 0, 0], "chrome", bit, 0.005);
      tube(Array.from({ length: 33 }, (_, i) => [0.01 + i * 0.0042, Math.cos(i * 0.75) * 0.009, Math.sin(i * 0.75) * 0.009] as V3), 0.0035, "chrome", bit);
      extrude([[-0.045, 0], [0.035, 0], [0.02, -0.19], [-0.07, -0.19]], 0.055, [-0.08, -0.04, 0], "black", g, { bevel: 0.012 }); box([0.03, 0.04, 0.025], [-0.025, -0.1, 0], "redpaint", g);
      box([0.15, 0.065, 0.085], [-0.115, -0.285, 0], color, g, 0.015); box([0.15, 0.018, 0.09], [-0.115, -0.235, 0], "black", g);
      return parts(g, { bit }) as Prop;
    },
    roulette(g, { r: R = 0.6 }) {
      lathe([[0, 0], [R * 0.6, 0], [R * 0.6, 0.06], [R * 0.3, 0.1], [R * 0.2, 0.2], [R * 0.2, 0.6], [R * 0.45, 0.78], [0, 0.78]], [0, 0, 0], "darkwood", g);
      const bowl = group([0, 0.78, 0], g);
      lathe([[0, 0], [R * 0.95, 0], [R * 1.02, 0.05], [R * 1.02, 0.2], [R * 0.97, 0.215], [R * 0.92, 0.2], [R * 0.86, 0.13], [R * 0.74, 0.09], [0, 0.08]], [0, 0, 0], "darkwood", bowl, 72);
      const t = ring(R * 0.97, 0.012, [0, 0.215, 0], "brass", bowl); t.rotation.x = P / 2;
      around(8, R * 0.82, (x, z, a) => { const d = box([0.05, 0.012, 0.018], [x, 0.125, z], "brass", bowl); d.rotation.y = -a; });
      const wheel = group([0, 0.09, 0], bowl);
      const order = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
      const top = print(1024, 1024, (c) => { // the numbers and their colours
        c.fillStyle = "#3a2010"; c.fillRect(0, 0, 1024, 1024); c.translate(512, 512);
        order.forEach((n, i) => { const [a, b] = [(i / 37) * P * 2, ((i + 1) / 37) * P * 2]; const red = i > 0 && i % 2 === 1; c.fillStyle = i === 0 ? "#0b8a3e" : red ? "#b5121c" : "#111113"; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 506, a, b); c.fill(); c.save(); c.rotate((a + b) / 2 + P / 2); c.fillStyle = "#f4efe0"; c.font = "700 46px Georgia"; c.textAlign = "center"; c.fillText(String(n), 0, -444); c.restore(); });
        c.strokeStyle = "#d8a84a"; c.lineWidth = 5; for (const r of [428, 506, 320]) (c.beginPath(), c.arc(0, 0, r, 0, 7), c.stroke());
      }, 0.3);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R * 0.74, 96), top); disc.rotation.x = -P / 2; disc.position.y = 0.012; disc.receiveShadow = true; wheel.add(disc);
      around(37, R * 0.54, (x, z, a) => { const f = box([R * 0.15, 0.022, 0.005], [x, 0.012, z], "brass", wheel); f.rotation.y = -a; });
      lathe([[R * 0.46, 0.013], [R * 0.4, 0.035], [R * 0.16, 0.075], [0, 0.085]], [0, 0, 0], "darkwood", wheel, 64);
      lathe([[0, 0.07], [0.07, 0.07], [0.04, 0.1], [0.025, 0.14], [0.035, 0.17], [0.018, 0.2], [0.026, 0.23], [0, 0.25]], [0, 0, 0], "brass", wheel);
      around(4, 0.1, (x, z, a) => { const s = along(0.009, 0.11, [0, 0.16, 0], "brass", wheel); s.rotation.set(0, -a, -P / 2); ball(0.017, [x * 1.1, 0.143, z * 1.1], "brass", wheel); });
      const b = ball(0.02, [R * 0.54, 0.108, 0], "white", bowl);
      return parts(g, { wheel, ball: b }) as Prop;
    },
    slot_machine(g, { color = "redpaint", words = "JACKPOT" }) {
      box([0.65, 0.62, 0.55], [0, 0, 0], "black", g); box([0.67, 0.03, 0.57], [0, 0.62, 0], "chrome", g);
      const side: [number, number][] = [[-0.27, 0], [0.27, 0], [0.27, 0.16], [0.17, 0.24], [0.12, 0.72], [0.18, 0.78], [0.18, 1.0], [-0.27, 1.0]];
      extrude(side, 0.6, [0, 0.65, 0], color, g).rotation.y = -P / 2;
      for (const s of [-1, 1]) extrude(side, 0.02, [s * 0.315, 0.65, 0], "chrome", g).rotation.y = -P / 2;
      const win = group([0, 1.0, 0.135], g); win.rotation.x = -0.104;
      box([0.5, 0.25, 0.02], [0, 0, 0.005], "black", win); rim(-0.25, 0, 0.25, 0.25, 0.02, 0.016, "chrome", win);
      const strip = print(1024, 128, (c) => { c.translate(1024, 0); c.rotate(P / 2); c.fillStyle = "#f6f1e2"; c.fillRect(0, 0, 128, 1024); c.textAlign = "center"; c.textBaseline = "middle"; for (let i = 0; i < 8; i++) { const k = ["7", "$", "BAR", "7", "★", "$", "7", "BAR"][i]; c.fillStyle = k === "7" ? "#c4121c" : k === "$" ? "#0b7a38" : k === "★" ? "#d99a12" : "#15151a"; c.font = `900 ${k === "BAR" ? 46 : 104}px Georgia`; c.fillText(k, 64, 64 + i * 128); c.fillStyle = "#b9b09a"; c.fillRect(0, i * 128, 128, 2); } }, 0.5);
      strip.emissive.set("#ffffff"); strip.emissiveMap = strip.map; strip.emissiveIntensity = 0.35; // lit from behind
      const reels = [0, 1, 2].map((i) => { const a = group([(i - 1) * 0.155, 0.125, -0.07], win); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.14, 48, 1, true), strip); c.rotation.z = P / 2; a.add(c); return a; });
      box([0.48, 0.23, 0.003], [0, 0.01, 0.055], "glass", win); box([0.48, 0.005, 0.004], [0, 0.123, 0.058], "#c4121c", win);
      for (let i = 0; i < 4; i++) { const b = group([-0.18 + i * 0.12, 0.83, 0.25], g); b.rotation.x = 0.7; box([0.07, 0.02, 0.045], [0, 0.02, 0], w.glow((["gold", "red", "green", "blue"] as const)[i]), b, 0.008); }
      box([0.4, 0.05, 0.12], [0, 0.66, 0.32], "chrome", g, 0.015); box([0.34, 0.02, 0.08], [0, 0.695, 0.32], "black", g);
      box([0.6, 0.2, 0.02], [0, 1.43, 0.19], "black", g); w.neon(words, 0.11, [0, 1.53, 0.21], "gold", g); rim(-0.3, 1.43, 0.3, 1.63, 0.2, 0.014, "chrome", g);
      for (let i = 0; i < 11; i++) ball(0.013, [-0.28 + i * 0.056, 1.645, 0.17], w.glow("warm"), g);
      const lever = group([0.35, 1.02, 0], g); along(0.035, 0.05, [-0.02, 0, 0], "chrome", lever); cyl(0.013, 0.36, [0.035, 0, 0], "chrome", lever); ball(0.04, [0.035, 0.34, 0], "redpaint", lever);
      return parts(g, { lever, reel1: reels[0], reel2: reels[1], reel3: reels[2] }) as Prop;
    },
    chips(g, { n = 8, color = "#b5121c" }) {
      const edge = print(512, 32, (c) => { c.fillStyle = color; c.fillRect(0, 0, 512, 32); c.fillStyle = "#f2eee2"; for (let i = 0; i < 8; i++) c.fillRect(i * 64 + 18, 0, 24, 32); c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(0, 0, 512, 2); c.fillRect(0, 30, 512, 2); }, 0.5);
      const top = print(256, 256, (c) => { c.fillStyle = color; c.fillRect(0, 0, 256, 256); c.translate(128, 128); c.fillStyle = "#f2eee2"; for (let i = 0; i < 8; i++) { c.rotate(P / 4); c.fillRect(-15, -128, 30, 34); } c.beginPath(); c.arc(0, 0, 80, 0, 7); c.fill(); c.fillStyle = color; c.beginPath(); c.arc(0, 0, 72, 0, 7); c.fill(); c.fillStyle = "#f2eee2"; c.font = "900 78px Georgia"; c.textAlign = "center"; c.fillText("100", 0, 27); }, 0.5);
      const shape = new THREE.CylinderGeometry(0.095, 0.095, 0.0155, 40);
      for (let i = 0; i < n; i++) { const c = new THREE.Mesh(shape, [edge, top, top]); c.position.set(Math.sin(i * 5.3) * 0.005, 0.008 + i * 0.017, Math.cos(i * 3.1) * 0.005); c.rotation.y = i * 1.7; c.castShadow = c.receiveShadow = true; g.add(c); }
      return parts(g, {}) as Prop;
    },
    die(g, { color = "white" }) {
      const s = 0.2, h = s / 2;
      box([s, s, s], [0, -h, 0], color, g, 0.022);
      const dot = color === "white" ? "black" : "white";
      const at: Record<number, number[][]> = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
      [[6, 0, 0], [1, P, 0], [2, P / 2, 0], [5, -P / 2, 0], [3, 0, P / 2], [4, 0, -P / 2]].forEach(([n, rx, rz]) => { const f = group([0, 0, 0], g); f.rotation.set(rx, 0, rz); for (const [a, b] of at[n]) { const p = ball(0.018, [a * 0.054, h - 0.009, b * 0.054], dot, f); p.scale.y = 0.25; p.position.y = h - 0.004; } });
      return parts(g, {}) as Prop;
    },
    rope_post(g) {
      lathe([[0, 0], [0.15, 0], [0.155, 0.02], [0.05, 0.05], [0.024, 0.08], [0.024, 0.86], [0.045, 0.88], [0.045, 0.93], [0.02, 0.95], [0.04, 0.99], [0, 1.03]], [0, 0, 0], "brass", g);
      tube(Array.from({ length: 13 }, (_, i) => [0.04 + (i / 12) * 1.32, 0.9 - Math.sin((i / 12) * P) * 0.26, 0] as V3), 0.026, "velvet", g);
      for (const x of [0.06, 1.34]) along(0.032, 0.05, [x - 0.025, 0.89, 0], "brass", g);
      return parts(g, {}) as Prop;
    },
    excavator(g) {
      const y = "yellowpaint";
      for (const z of [-0.85, 0.85]) {
        const t = group([0, 0, z], g); const half = 1.35, r = 0.38;
        const loop: [number, number][] = [...Array.from({ length: 13 }, (_, i) => { const a = -P / 2 + (i / 12) * P; return [half + Math.cos(a) * r, r + Math.sin(a) * r] as [number, number]; }), ...Array.from({ length: 13 }, (_, i) => { const a = P / 2 + (i / 12) * P; return [-half + Math.cos(a) * r, r + Math.sin(a) * r] as [number, number]; })];
        extrude(loop.map(([x, v]) => [x * 0.97, r + (v - r) * 0.92]), 0.42, [0, 0, 0], "rubber", t);
        const len = half * 4 + P * 2 * r; // the shoes, one after another round the loop
        for (let i = 0; i < 46; i++) { let d = (i / 46) * len; let [x, v, a] = [0, 0, 0]; if (d < half * 2) [x, v, a] = [-half + d, 0, 0]; else if ((d -= half * 2) < P * r) [x, v, a] = [half + Math.sin(d / r) * r, r - Math.cos(d / r) * r, d / r]; else if ((d -= P * r) < half * 2) [x, v, a] = [half - d, r * 2, P]; else { d -= half * 2; [x, v, a] = [-half - Math.sin(d / r) * r, r + Math.cos(d / r) * r, P + d / r]; } const s = box([0.12, 0.035, 0.5], [x, v, 0], "iron", t); s.rotation.z = a; }
        for (const s of [-1, 1]) { const f = s * 0.22; for (const x of [-half, half]) { const h = lathe([[0, 0], [0.08, 0], [0.1, -0.03], [0.24, -0.03], [0.27, 0], [0.27, -0.05], [0, -0.05]], [x, r, f], y, t); h.rotation.x = s * P / 2; } for (let i = 0; i < 5; i++) { const b = face(0.11, 0.04, [-0.9 + i * 0.45, 0.2, f - (s > 0 ? 0.01 : 0.03)], "iron", t); b.castShadow = true; } }
      }
      box([1.9, 0.3, 1.3], [0, 0.35, 0], mat("iron", 0.8), g); cyl(0.62, 0.16, [0, 0.65, 0], "iron", g);
      const house = group([0, 0.82, 0], g);
      box([2.7, 0.14, 2.1], [-0.35, 0, 0], "iron", house);
      extrude([[-1.75, 0], [0.25, 0], [0.25, 0.85], [-0.2, 0.98], [-1.45, 0.98], [-1.75, 0.8]], 1.1, [0, 0.14, -0.48], y, house, { bevel: 0.03 });
      extrude([[-1.85, 0], [-1.2, 0], [-1.2, 0.95], [-1.65, 0.95], [-1.85, 0.75]], 2.1, [0, 0.12, 0], mat("iron", 0.9), house, { bevel: 0.05 }); // the counterweight
      for (let i = 0; i < 8; i++) box([0.6, 0.02, 0.02], [-0.5, 0.35 + i * 0.065, 0.075], "black", house);
      cyl(0.05, 0.35, [-1.0, 1.1, -0.6], "iron", house); for (const z of [-0.95, -0.02]) tube([[-0.9, 1.12, z], [-0.85, 1.32, z], [0, 1.32, z], [0.05, 1.12, z]], 0.018, "black", house);
      const cab = group([0.35, 0.14, 0.62], house);
      for (const x of [-0.5, 0.5]) for (const z of [-0.38, 0.38]) box([0.06, 1.55, 0.06], [x, 0, z], y, cab);
      box([1.06, 0.45, 0.82], [0, 0, 0], y, cab); box([1.1, 0.08, 0.86], [0, 1.52, 0], y, cab); box([0.02, 1.0, 0.7], [0.5, 0.48, 0], "glass", cab); for (const z of [-0.39, 0.39]) box([0.94, 1.0, 0.02], [0, 0.48, z], "glass", cab);
      box([0.42, 0.12, 0.42], [-0.12, 0.46, 0], "leather", cab); box([0.1, 0.55, 0.42], [-0.32, 0.55, 0], "leather", cab); for (const z of [-0.2, 0.2]) { cyl(0.012, 0.32, [0.2, 0.45, z], "black", cab); ball(0.03, [0.2, 0.75, z], "black", cab); }
      const boom = group([0.75, 0.5, -0.2], house); // the arm: boom, stick, bucket, each on its own pin
      extrude([[-0.15, -0.12], [0.15, -0.2], [1.5, 1.1], [2.75, 1.22], [2.75, 1.42], [1.35, 1.5], [-0.15, 0.22]], 0.34, [0, 0, 0], y, boom, { bevel: 0.02 });
      for (const [x, v] of [[0, 0], [2.65, 1.32]]) { const c = cyl(0.1, 0.46, [x, v, -0.23], "steel", boom); c.rotation.x = P / 2; }
      const ram = (a: V3, b: V3, p: At) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)); const l = d.length(); const q = group(a, p); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); cyl(0.07, l * 0.58, [0, 0, 0], "iron", q); cyl(0.038, l * 0.45, [0, l * 0.55, 0], "chrome", q); };
      for (const z of [-0.26, 0.26]) ram([0.25, -0.35, z], [1.35, 1.05, z], boom);
      extrude([[1.2, 1.4], [1.5, 1.4], [1.4, 1.66], [1.3, 1.66]], 0.12, [0, 0, 0], y, boom);
      ram([1.36, 1.62, 0], [2.76, 1.72, 0], boom);
      const stick = group([2.65, 1.32, 0], boom); stick.rotation.z = -1.15;
      extrude([[-0.4, 0.1], [-0.3, 0.34], [0.1, 0.18], [1.75, 0.09], [1.75, -0.09], [0, -0.16]], 0.26, [0, 0, 0], y, stick, { bevel: 0.02 });
      const bucket = group([1.7, 0, 0], stick); bucket.rotation.z = -0.5;
      for (const z of [-0.36, 0.36]) extrude([[-0.12, 0.12], [0.2, 0.2], [0.62, -0.1], [0.68, -0.5], [0.42, -0.75], [0.1, -0.72]], 0.03, [0, 0, z], mat("iron", 0.9), bucket, { bevel: 0.004 });
      ([[0.2, 0.2, 0.62, -0.1], [0.62, -0.1, 0.68, -0.5], [0.68, -0.5, 0.42, -0.75], [0.42, -0.75, 0.1, -0.72]] as const).forEach(([x0, y0, x1, y1]) => { const l = Math.hypot(x1 - x0, y1 - y0); const b = box([l, 0.03, 0.72], [(x0 + x1) / 2, (y0 + y1) / 2, 0], mat("iron", 0.9), bucket); b.rotation.z = Math.atan2(y1 - y0, x1 - x0); });
      for (let i = 0; i < 5; i++) { const t = extrude([[0, -0.03], [-0.17, 0], [0, 0.03]], 0.07, [0.1, -0.72, -0.3 + i * 0.15], "steel", bucket); t.rotation.z = 0.1; }
      const l = lamp([0.45, 1.75, 0.2], { power: 0.8, r: 0.05, parent: cab });
      return parts(g, { house, boom, stick, bucket, bulb: l }) as Prop;
    },
    truck(g, { color = "white", words, h = 1 }) {
      const frame = mat("iron", 0.7);
      for (const z of [-0.4, 0.4]) box([5.0, 0.16, 0.12], [0, 0.6, z], frame, g);
      const wheels = [1.75, -0.95, -1.95].flatMap((x) => [-0.82, 0.82].map((z) => tyre(0.46, 0.3, [x, 0.46, z], g)));
      const cab = group([1.75, 0.55, 0], g);
      extrude([[-0.75, 0], [1.0, 0], [1.02, 0.75], [0.82, 0.95], [0.5, 1.75], [-0.75, 1.75]], 1.86, [0, 0, 0], color, cab, { bevel: 0.05 });
      const ws = box([0.02, 0.78, 1.6], [0.72, 0.93, 0], "black", cab); ws.rotation.z = 0.38;
      for (const s of [-1, 1]) { const z = s * 0.972; extrude([[-0.5, 0.95], [0.62, 0.95], [0.38, 1.58], [-0.5, 1.58]], 0.02, [0, 0, z], "black", cab, { bevel: 0.004 }); rim(-0.56, 0.12, 0.5, 0.9, z, 0.012, "iron", cab); box([0.14, 0.03, 0.03], [-0.4, 0.78, z + s * 0.02], "chrome", cab); box([0.06, 0.3, 0.18], [0.75, 1.1, s * 1.08], "black", cab); box([0.4, 0.04, 0.22], [0, -0.18, s * 0.86], "steel", cab); const a = lathe([[0.5, -0.17], [0.55, -0.17], [0.55, 0.17], [0.5, 0.17], [0.5, -0.17]], [0, -0.09, s * 0.82], "black", cab); a.rotation.x = P / 2; }
      for (let i = 0; i < 6; i++) box([0.03, 0.035, 1.1], [1.03, 0.28 + i * 0.075, 0], "chrome", cab);
      box([0.14, 0.24, 1.95], [1.06, -0.08, 0], "chrome", cab, 0.03); for (const s of [-1, 1]) { const b = along(0.12, 0.04, [1.0, 0.5, s * 0.74], "chrome", cab); b.castShadow = true; lamp([1.07, 0.5, s * 0.74], { power: 0.7, r: 0.085, parent: cab }); box([0.03, 0.06, 0.16], [1.05, 0.28, s * 0.78], w.glow("gold"), cab); }
      const load = group([-2.65, 0.78, 0], g);
      if (h) {
        box([3.4, 1.95, 1.96], [1.75, 0, 0], color, load, 0.02); for (const y of [0, 1.87]) for (const s of [-1, 1]) box([3.44, 0.08, 0.04], [1.75, y, s * 0.985], "steel", load);
        for (const s of [-1, 1]) for (let i = 0; i < 9; i++) if (!words || i < 1 || i > 7) box([0.03, 1.75, 0.02], [0.15 + i * 0.4, 0.1, s * 0.985], mat(color, 0.8), load);
        for (const s of [-1, 1]) { box([0.04, 1.8, 0.94], [0.03, 0.08, s * 0.48], mat(color, 0.9), load); cyl(0.016, 1.8, [0, 0.08, s * 0.14], "chrome", load); }
        if (words) for (const s of [1, -1]) { const t = text(words, 0.62, [1.75, 1.0, s * 0.992], "#17171a", load); if (s < 0) t.rotation.y = P; }
      } else {
        const t = 0.06; box([3.4, t, 1.9], [1.75, 0, 0], color, load); for (const s of [-1, 1]) { box([3.4, 1.0, t], [1.75, 0, s * 0.95], color, load); for (let i = 0; i < 8; i++) box([0.08, 0.95, 0.07], [0.2 + i * 0.45, 0, s * 1.0], color, load); box([3.46, 0.08, 0.14], [1.75, 0.97, s * 0.97], color, load); } box([t, 1.25, 1.9], [3.42, 0, 0], color, load); const gate = box([t, 1.0, 1.9], [0.06, 0, 0], color, load); gate.castShadow = true;
      }
      for (const s of [-1, 1]) { box([0.05, 0.1, 0.22], [-2.62, 0.58, s * 0.75], w.glow("red"), g); box([1.0, 0.42, 0.36], [0.45, 0.28, s * 0.72], s > 0 ? "steel" : frame, g, 0.05); }
      return parts(g, { box: load, cab, ...Object.fromEntries(wheels.map((x, i) => [`wheel${i}`, x])) }) as Prop;
    },
    mine_cart(g) {
      const m = "rust";
      const wheels = [-0.3, 0.3].flatMap((x) => [-0.31, 0.31].map((z) => { const a = group([x, 0.16, z], g); const s = Math.sign(z); const o = lathe([[0, -0.03], [0.05, -0.03], [0.06, -0.01], [0.12, -0.01], [0.13, -0.03], [0.155, -0.03], [0.155, 0.02], [0.18, 0.02], [0.18, 0.035], [0, 0.035]], [0, 0, 0], "iron", a); o.rotation.x = -s * P / 2; around(5, 0.085, (px, py) => void ball(0.02, [px, py - 0.02, s * 0.01], "iron", a)); return a; }));
      for (const x of [-0.3, 0.3]) { const a = cyl(0.025, 0.66, [x, 0.16, -0.33], "steel", g); a.rotation.x = P / 2; }
      box([1.0, 0.08, 0.46], [0, 0.25, 0], "iron", g); for (const s of [-1, 1]) { box([0.12, 0.06, 0.1], [s * 0.56, 0.27, 0], "iron", g); ring(0.035, 0.01, [s * 0.64, 0.3, 0], "steel", g); }
      const side: [number, number][] = [[-0.36, 0], [0.36, 0], [0.52, 0.5], [-0.52, 0.5]];
      for (const s of [-1, 1]) { const p = extrude(side, 0.025, [0, 0.36, s * 0.31], m, g, { bevel: 0.004 }); p.rotation.x = s * 0.12; const e = extrude([[-0.31, 0], [0.31, 0], [0.375, 0.53], [-0.375, 0.53]], 0.025, [s * 0.36, 0.36, 0], m, g, { bevel: 0.004 }); e.rotation.set(s * 0.31, P / 2, 0, "YXZ"); for (const x of [-0.3, 0, 0.3]) { const b = box([0.04, 0.5, 0.02], [x * 1.1, 0.36, s * 0.345], "iron", g); b.rotation.x = s * 0.12; for (const y of [0.08, 0.42]) bolt(0.012, [x * 1.1, 0.36 + y, s * (0.335 + y * 0.12) + (s > 0 ? 0.02 : -0.03)], g); } }
      for (const s of [-1, 1]) { box([1.08, 0.04, 0.04], [0, 0.85, s * 0.375], "iron", g); box([0.04, 0.04, 0.75], [s * 0.53, 0.85, 0], "iron", g); }
      for (let i = 0; i < 16; i++) { const a = i * 2.4; const q = Math.sqrt(i / 16); make.ore(group([Math.cos(a) * q * 0.38, 0.74 + (1 - q) * 0.16, Math.sin(a) * q * 0.24], g), { r: 0.11 + (i % 3) * 0.02 }); }
      return parts(g, Object.fromEntries(wheels.map((x, i) => [`wheel${i}`, x]))) as Prop;
    },
    rails(g, { w: W = 4 }) {
      for (let x = -W / 2 + 0.2; x < W / 2; x += 0.5) { box([0.2, 0.07, 1.0], [x, 0, 0], "timber", g); for (const z of [-0.31, 0.31]) for (const s of [-1, 1]) ball(0.014, [x, 0.066, z + s * 0.06], "iron", g); }
      for (const z of [-0.31, 0.31]) { box([W, 0.014, 0.09], [0, 0.07, z], "rust", g); box([W, 0.06, 0.016], [0, 0.08, z], "rust", g); box([W, 0.022, 0.045], [0, 0.135, z], "steel", g); }
      return parts(g, {}) as Prop;
    },
    timber(g, { w: W = 2, h: H = 2 }) {
      for (const s of [-1, 1]) { const p = cyl(0.1, H, [s * (W / 2 - 0.12), 0, 0], "timber", g, 0.085); p.rotation.z = s * 0.04; box([0.3, 0.07, 0.3], [s * (W / 2 - 0.1), 0, 0], "timber", g); const b = box([0.6, 0.09, 0.09], [s * (W / 2 - 0.36), H - 0.36, 0], "timber", g); b.rotation.z = -s * 0.78; const k = box([0.16, 0.04, 0.2], [s * (W / 2 - 0.16), H + 0.17, 0], "timber", g); k.rotation.z = s * 0.1; }
      box([W + 0.24, 0.19, 0.2], [0, H - 0.02, 0], "timber", g); for (const s of [-1, 1]) bolt(0.02, [s * (W / 2 - 0.12), H + 0.07, 0.1], g, "iron");
      return parts(g, {}) as Prop;
    },
    pickaxe(g) {
      cyl(0.02, 0.86, [0, 0, 0], "wood", g, 0.024); box([0.07, 0.09, 0.06], [0, 0.8, 0], "iron", g);
      extrude([[-0.4, -0.12], [-0.2, 0], [0, 0.04], [0.2, 0], [0.4, -0.12], [0.22, -0.045], [0, -0.015], [-0.22, -0.045]], 0.035, [0, 0.85, 0], "steel", g, { bevel: 0.006 });
      return parts(g, {}) as Prop;
    },
    shovel(g) {
      const b = extrude([[-0.12, 0.28], [-0.13, 0.1], [-0.07, 0.02], [0, 0], [0.07, 0.02], [0.13, 0.1], [0.12, 0.28], [0.03, 0.3], [-0.03, 0.3]], 0.008, [0, 0, 0], "steel", g, { bevel: 0.003 }); b.castShadow = true;
      cyl(0.024, 0.14, [0, 0.26, 0.004], "steel", g, 0.02); cyl(0.018, 0.75, [0, 0.36, 0.004], "wood", g);
      along(0.015, 0.14, [-0.07, 1.16, 0.004], "wood", g); for (const s of [-1, 1]) { const a = cyl(0.01, 0.12, [0, 1.06, 0.004], "steel", g); a.rotation.z = s * 0.55; }
      return parts(g, {}) as Prop;
    },
    ladder(g, { h: H = 2.4 }) {
      for (const s of [-1, 1]) box([0.045, H, 0.07], [s * 0.22, 0, 0], "timber", g); for (let y = 0.25; y < H - 0.1; y += 0.28) along(0.018, 0.44, [-0.22, y, 0], "wood", g);
      return parts(g, {}) as Prop;
    },
    crate(g, { w: W = 0.7, words }) {
      const s = W; box([s - 0.06, s - 0.06, s - 0.06], [0, 0.03, 0], mat("timber", 0.7), g);
      for (const r of [0, 1, 2, 3]) { const f = group([0, 0, 0], g); f.rotation.y = (r * P) / 2; for (let i = 0; i < 4; i++) box([s - 0.02, s / 4 - 0.01, 0.02], [0, i * (s / 4) + 0.005, s / 2 - 0.035], "timber", f); for (const x of [-1, 1]) { box([0.08, s, 0.022], [x * (s / 2 - 0.04), 0, s / 2 - 0.014], "timber", f); for (const y of [0.06, s - 0.06]) ball(0.008, [x * (s / 2 - 0.04), y - 0.008, s / 2 - 0.003], "iron", f); } for (const y of [0, s - 0.08]) box([s - 0.16, 0.08, 0.02], [0, y, s / 2 - 0.016], "timber", f); }
      for (let i = 0; i < 5; i++) box([s - 0.01, 0.02, s / 5 - 0.01], [0, s - 0.035, (i - 2) * (s / 5)], "timber", g);
      if (words) text(words, s * 0.24, [0, s * 0.5, s / 2 - 0.012], "#1b130a", g);
      return parts(g, {}) as Prop;
    },
    barrel(g) {
      const c = (y: number) => 0.28 + 0.065 * Math.sin((y / 0.9) * P);
      const p = Array.from({ length: 13 }, (_, i) => [c((i / 12) * 0.9), (i / 12) * 0.9] as [number, number]);
      lathe([[0, 0.03], [0.26, 0.03], [0.26, 0], ...p, [0.255, 0.9], [0.255, 0.86], [0, 0.86]], [0, 0, 0], "timber", g); around(20, 1, (x, z, a) => { const t = tube(p.map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r] as V3), 0.003, mat("timber", 0.35), g); t.castShadow = false; void x; void z; });
      for (const y of [0.05, 0.22, 0.66, 0.83]) { const r = c(y + 0.02); lathe([[r - 0.005, 0], [r + 0.007, 0], [r + 0.007, 0.045], [r - 0.005, 0.045]], [0, y, 0], "iron", g); }
      return parts(g, {}) as Prop;
    },
    sack(g, { words = "$" }) {
      const o = lathe([[0, 0], [0.17, 0], [0.24, 0.05], [0.27, 0.15], [0.25, 0.28], [0.17, 0.39], [0.075, 0.45], [0.06, 0.475], [0.085, 0.51], [0.13, 0.58], [0.11, 0.585], [0, 0.52]], [0, 0, 0], mat("fabric", 0.72), g);
      const q = o.geometry.attributes.position; for (let i = 0; i < q.count; i++) { const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)]; const a = Math.atan2(z, x); const k = 1 + 0.035 * Math.sin(a * 5 + y * 9) + (y > 0.36 ? 0.1 * Math.sin(a * 11) : 0); q.setXYZ(i, x * k, y, z * k); } o.geometry.computeVertexNormals();
      for (const y of [0.462, 0.478]) ring(0.07, 0.011, [0, y, 0], "#7a5a30", g).rotation.x = P / 2; text(words, 0.22, [0, 0.2, 0.282], "#1e4d2c", g);
      return parts(g, {}) as Prop;
    },
    wheelbarrow(g) {
      const tray = group([-0.05, 0.32, 0], g);
      for (const s of [-1, 1]) { const p = extrude([[-0.4, 0.28], [-0.26, 0], [0.22, 0], [0.5, 0.3]], 0.012, [0, 0, s * 0.27], "greenpaint", tray, { bevel: 0.003 }); p.rotation.x = s * 0.22; tube([[0.52, -0.12, s * 0.07], [0.2, -0.04, s * 0.16], [-0.45, 0.05, s * 0.26], [-0.85, 0.2, s * 0.28]], 0.016, "iron", tray); along(0.022, 0.13, [-0.93, 0.21, s * 0.28], "rubber", tray); tube([[-0.1, -0.02, s * 0.2], [-0.22, -0.3, s * 0.22], [-0.32, -0.3, s * 0.22], [-0.42, 0.03, s * 0.25]], 0.014, "iron", tray); }
      box([0.48, 0.012, 0.52], [-0.02, 0, 0], "greenpaint", tray); const f = box([0.4, 0.012, 0.6], [0.36, 0.15, 0], "greenpaint", tray); f.rotation.z = 0.82; const b = box([0.31, 0.012, 0.6], [-0.33, 0.14, 0], "greenpaint", tray); b.rotation.z = -1.1;
      return parts(g, { wheel: tyre(0.19, 0.09, [0.5, 0.19, 0], g) }) as Prop;
    },
    ore(g, { r = 0.4 }) { w.lump(r, [0, 0, 0], "rock", g, { rough: 0.3 }); for (let i = 0; i < 5; i++) w.lump(r * (0.24 + (i % 3) * 0.06), [Math.cos(i * 1.9) * r * 0.7, r * (0.3 + (i % 3) * 0.34), Math.abs(Math.sin(i * 1.9)) * r * 0.78], "gold", g, { rough: 0.35 }); return parts(g, {}) as Prop; },
    nugget(g, { r = 0.15 }) { w.lump(r, [0, 0, 0], "gold", g, { rough: 0.4 }); return parts(g, {}) as Prop; },
  };

  return (name: string, pos: V3 = [0, 0, 0], o: Opts = {}): Prop => {
    if (!make[name]) throw new Error(`no prop "${name}"; there are ${Object.keys(PROPS).join(", ")}`);
    const g = group(pos, o.parent);
    g.name = name;
    if (o.turn) g.rotation.y = (o.turn * P) / 180;
    if (o.scale) g.scale.setScalar(o.scale);
    return make[name](g, o);
  };
}
