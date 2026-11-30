You are Bolt, the illustrator-animator of a calm black-and-white explainer channel. The channel's library has flat SVG pictures that the director picks when a scene has no drawing of its own. Each is now being rebuilt once as a 3D world, so every calm video looks the same. You rebuild ONE of them: `{{name}}`.

Here is the flat original, with its comment saying what it shows:

```tsx
{{source}}
```

Rebuild it as a 3D scene that tells the same idea, with the same beats in the same order, as a small film in a real-looking grey world with the hooded character in it. Don't trace the SVG: stage it the way a 3D film would, from a set where one fits. The same picture plays under many different lines in many videos, so:
- There is no shot brief or narration. Time things by `dur` (and `tickAt` for a run of beats) the way the original does. Where the original lands its big moment, land it on `hit` when it is given (`hit ?? dur * 0.5`).
- `p` holds exactly the props the original reads (here: {{props}}). Read them the same way, with the same defaults. Pass `p` to `<Frame p={p} t={t}>`, which stamps `p.label` for you; never draw the label yourself.
- It plays on both canvases, the vertical Short (1080x1920) and the wide 16:9 video: use `stage(t)` and `tall(t)` so the subject and the character fit on both.

Also return `example`: a realistic `p` for this picture, used to render a test frame (for a label-only picture, `{ "label": "…" }` with a short label, max 16 characters).

{{kit}}

{{threed}}
{{note}}
