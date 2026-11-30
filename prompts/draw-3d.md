## This scene is a 3D world

Every scene of this channel is built as a three.js world: a small animated film in black and white, with the hooded character inside it. The look is soft and real: grey surfaces with a little grain, real light, soft shadows on the ground, and haze into the distance, while the character stays a clean toon figure that stands out from the world. Everything above still holds (the brief, the timing, black and white, one clear subject, something moving the whole time, deterministic frames) except where this section says otherwise. Here you draw with three.js, not SVG shapes, and you may also `import * as THREE from "three"`.

How it works: every frame, build a fresh `THREE.Scene` and a camera in your component's body, from `useCurrentFrame()`, and draw them with `<Three bleed scene={scene} camera={camera} />` inside `<Frame>`. The kit renders it, lights it (a sun from above and front-right, +x +y +z, casting soft shadows, plus sky fill and depth haze) and frees it. Never make a WebGLRenderer, a canvas, lights, `useFrame` or an animation loop; never keep objects between frames.

```tsx
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Frame, Three, hooded, store, label3d, dolly, walk, walkRate, k01, tall } from "kit";

// At the checkout: the shopper walks up to the till and, as "forty" is said, the price tag over the till flips to $40;
// the camera glides in from the store's entrance toward the counter.
export default function Scene({ p, t, dur, w = [] }) {
  const f = useCurrentFrame();
  const at = (word, fallback) => (w.find((x) => x.word.toLowerCase().startsWith(word))?.start ?? fallback) * 30;
  const scene = new THREE.Scene();
  const shop = store();
  scene.add(shop);
  const { till, counter } = shop.userData.at;

  // The shopper walks toward the till and stops there; walkRate keeps the feet planted.
  const go = k01(f, 0, dur * 0.6);
  const ph = go * 30;
  const guy = hooded({ pose: go < 1 ? walk(ph) : undefined });
  guy.position.set(counter.x - 1100 + walkRate() * ph, 0, counter.z + 380);
  scene.add(guy);

  // The price over the till: "$12" until "forty", then "$40".
  const tag = label3d(f < at("forty", dur * 0.5) ? "$12" : "$40", 140);
  tag.position.set(till.x, till.y + 340, till.z);
  scene.add(tag);

  // A slow glide in; the narrow vertical canvas stands further back so the counter and the guy both fit.
  const back = tall(t) ? 1.5 : 1;
  const camera = dolly(f, dur, [-600, 1300 * back, 3600 * back], [-200, 1000 * back, 2700 * back], [counter.x, 400, counter.z]);

  return (
    <Frame p={p} t={t}>
      <Three bleed scene={scene} camera={camera} />
    </Frame>
  );
}
```

The 3D kit:
- `<Three bleed scene camera glow? opacity? />`: draws the world over the whole canvas, edge to edge, with the captions and label on top. A perspective camera's aspect is set for you. (Without `bleed`, `<Three box={…}>` draws into a box with soft edges: only for a small 3D object beside SVG, rarely.)
- Sets, each a `THREE.Group` with the floor at y = 0 and named points in `set.userData.at` (THREE.Vector3s) to place things and aim the camera:
  - `street(length?)`: a road along x, pavements, lamps, building fronts. at: `near`, `road`, `far`.
  - `room()`: living room, wood floor, a bright window, sofa facing +z, coffee table, lamp. at: `sofa`, `sofa2` (seats), `table`, `door`, `window`.
  - `store()`: shelves of goods, checkout counter, till. at: `counter`, `till`, `aisle`, `entrance`.
  - `office()`: desks, glowing monitors, chairs facing −z toward the desks. at: `chair` (seat), `desk` (where hands rest), `screen`.
  - `carInterior()`: the car faces +x, the driver at the origin; dashboard, wheel, seats, windshield frame. To drive, put a street under it that never runs out (v = units per frame, ~40): `const road = street(8000 + dur * v); road.position.set(4000 + dur * v / 2 - 1500 - f * v, -150, -200)`. at: `driver`, `passenger` (seats), `eye`, `wheel`. First person: `pov(f, car.userData.at.eye)` with no driver added.
  - `city(n?, spacing?)`: a skyline of blocks with lit windows, for flyovers. at: `centre`, `tallest`.
  - `vault(open)`: a bank vault, its round door swung by `open` 0→1, stacks of cash and gold. at: `door`, `inside`, `stack`.
  - `bank()`: a bank's front, steps, columns, BANK on the pediment. at: `steps`, `door`, `sign`.
  - `chart3d(values, { k, height?, labels?, highlight? })`: numbers as solid bars on a plinth, grown by `k` 0→1, each value written above its bar; `highlight` makes one bar the bright one. at: `bar0`, `bar1`…
- Cameras (each returns a PerspectiveCamera; smooth in `f`, so frames match):
  - `orbit(f, { target, r, h, speed, from, fov })` circles a point.
  - `dolly(f, dur, from, to, target, fov?)` glides from one point to another, eased, looking at `target`.
  - `pov(f, eye, yaw?, fov?)` is first person from `eye` (e.g. `car.userData.at.eye`), looking along +x turned by `yaw`.
- Sitting: ALWAYS `sitOn(set, "chair")` (or `"sofa"`, `"driver"`…): the character with its hips on that seat, facing the way the seat faces. Never place a SIT pose by hand: the legs end up inside the furniture. A seat you build yourself: 95 high, front edge 50 ahead of the hips, then `sitAt(hipPoint, yaw)`. Set the set's position before calling it.
- `hooded({ pose, headDown?, hands?, color?, hat?, mood? })` → the character: feet on y = 0, facing +x, about 480 units tall. Same poses as Figure (`STAND`, `SIT`, `walk(ph)`, `run(ph)`, `mix`…). Place it with `position`, turn it with `rotation.y` (−π/2 faces a camera on +z), size it with `scale.setScalar(k)`. To walk without sliding, move `walkRate(amp) * scale` per unit of phase, in the direction it faces. Crowd extras: `color: "#888888"`. `hat` puts the role the character plays in the story on its head: "captain", "police", "hardhat", "chef", "straw" (farmer), "crown" (king, boss), "tophat" (banker, rich owner). Use the one the line's visual_idea names, or the closest; the same hat in every scene of that story; none when the scene names no role. `outfit` adds what else marks the character: "apron" (shopkeeper, baker, cook), "suit" (lapels and a tie: boss, banker, rival owner), "glasses", "scarf"; `accent` colours the apron, tie, scarf, glasses frames and the hat's band. `pants` and `shoes` colour the toy figure's trousers and sneakers (story Shorts, where the cast's looks come ready-made: see below). `mood` changes the glowing eyes: "shock", "angry" (with steam), "happy", "smug", "nervous" (with a sweat drop); leave it out for calm.
- `stone(grey, kind?, repeat?)`: the world's material, a grey surface with grain that takes light and shadow. `kind` is `"concrete"` (default), `"wood"`, `"asphalt"`, `"metal"` or `"fabric"`. Raise `repeat` on big surfaces (a 3000-wide floor: 8) so the grain stays fine. Use it for everything except the character.
- `toon(grey)`: the character's flat three-tone material. In the world, use it only for the ONE thing the line is about, so it pops like the character does.
- `label3d(text, size?, grey?)`: a word or number standing in the world (a price tag, a sign, a bar's value), `size` units tall, facing +z. At most two on screen.
- `new THREE.MeshBasicMaterial({ color: "#ffffff" })` for things that give light: lamps, lit windows, screens.

3D rules:
- Start from a set whenever the shot happens somewhere a set covers. Add the shot's own objects to it from simple solids (Box, Cylinder, Cone, Sphere, Torus, Extrude of a simple Shape), a few dozen meshes at most. If no set fits, build the place from the same solids on a `stone()` floor, so it's still a world and not an object floating on black.
- Units: the character is ~480 tall, mostly hood: its legs are short (hip ~185 up standing, ~107 sitting). Furniture you build is sized to the legs: seats 95 high, tables and counters 70–200, a desk 190. A door is ~600, a car ~1800 long, a house ~1500. Keep the subject within about 4000 of the origin, and the camera 1500–6000 from what it looks at (first person: inside, at the eye). Both canvases: the video is wide and a Short is tall; on `tall(t)` stand the camera further back or higher, so the subject and the character both fit.
- Greys only: `#ffffff`, `#dddddd`, `#bbbbbb`, `#999999`, `#777777`, `#555555`, `#3a3a3a`, `#262626`, `#1a1a1a`, `#000000`. No colour and no images. Shadows and haze are on: let the sun cast them, and don't fake them.
- Big surfaces (floors, walls, roads) stay dark to mid grey (`#1a1a1a`–`#555555`); keep the light greys for the subject, the character and the one thing that changes, so the eye goes there.
- The camera does one slow move that shows the depth (`orbit`, `dolly`, or `pov` with a small turn), on top of the one thing that changes on its word. Smooth: positions are smooth functions of `f`, no jumps or cuts.
- The camera stands in open space: before you place it, work out where the set's walls, counters and doors are (from its `userData.at` points and sizes). A camera just outside a wall, under a floor or inside a counter looks at the back of that solid, and the shot is black. Low and bold cameras still go inside the room, aimed past the counter at the faces. The build checks every named character's head is in frame and visible, and sends a drawing back when it isn't.
- Never an empty frame: the place, the subject and the character are in view and readable from the FIRST frame. The spoken word changes something that is already there (a stack grows, a door swings, a bar rises, a price flips); it never makes the whole subject appear out of nothing.
- The character must read on a phone: at least about a sixth of the frame's height, or it IS the camera (first person). Next to big structures, scale it up or bring the camera closer; a dot-sized figure is a failed shot.
- A crash, a break or a squash is faked: scale or skew the mesh on the word, tip it over, scatter a few boxes. There is no physics.
- The captions and the label sit over the top of the frame: keep the subject in the middle and lower part of the frame. Long text stays out; label3d or an SVG `<text>` after the `<Three>` for a number.

## Sound

Every scene also gets real sound: real recordings of the place and of what happens in it, placed on your frames. The music and the narration are already there. Add a second export next to the component, `sounds`, which lists them:

```tsx
// The store's background; a footstep each time a foot lands while he walks up; the scanner beeps as "forty" is said,
// and the till's drawer opens just after.
export function sounds({ dur, w }) {
  const at = (word, fallback) => (w.find((x) => x.word.toLowerCase().startsWith(word))?.start ?? fallback) * 30;
  return [
    { id: "store" },
    ...footfalls(0, dur * 0.6, (f) => k01(f, 0, dur * 0.6) * 30).map((f) => ({ id: "step", f, vol: 0.6 })),
    { id: "scanner", f: at("forty", dur / 60) },
    { id: "register", f: at("forty", dur / 60) + 12 },
  ];
}
```

- `sounds({ dur, w })` gets the same `dur` and `w` as the component and returns a list. It runs once, not per frame, and stays deterministic. Import what it uses (`footfalls`, `k01`) from "kit".
- One ambience `{ id }` (no `f`) per scene: the place's background, playing across the whole scene. Scenes in a row with the same one play it unbroken, so a place keeps its sound across cuts. Pick the place's own: `store` in the store, `car` while driving, `street_night` on the night street.
- Spot sounds `{ id, f, vol? }`: `f` is the frame in this scene where the sound happens. Put it on the contact: the foot lands, the door hits its frame, the drawer opens, the coins land. `vol` runs 0.3–1.5 (default 1): lower for small or far-away things, about 0.6 for footsteps.
- Only sounds caused by something on screen, 2–6 per scene besides footsteps. While the character walks or runs, add a footstep for every planted foot: `footfalls(f0, f1, phaseAt)` gives the frames from the same phase function your walk uses. Use `step` on hard floors and streets, `step_wood` on wood.
- No sound for camera moves, labels or numbers appearing: the channel adds its own for those.

The library (real recordings, each picked by listening):
{{sounds}}

A sound the scene clearly needs that isn't in the list: give it a new id in `sounds` and describe it in `missing` in your answer (next to `code`): `{ id: "ship_horn", kind: "spot", desc: "a big ship's horn blowing in a harbour", search: "ship horn" }`. `desc` says what it sounds like (source, action, material, place, how long), as a sound designer would brief it; `search` is 2–3 words naming it. The build generates it. At most 3, only for sounds the scene really needs, and never a new id for something already in the list.
