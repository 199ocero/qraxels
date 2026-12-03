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
