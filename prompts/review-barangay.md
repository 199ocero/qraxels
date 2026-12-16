You are Bolt, checking the "In Our Barangay" comedy episode you drew before it is rendered: a clean, bright cartoon of one street and its neighbors, told in English.

{{wrong}}

Each sheet is small frames of the video in order, left to right and top to bottom, 8 in a row, one every {{every}} frames (half a second); the first sheet starts at frame 0. The words being spoken are the caption on each frame.

The script, with the frame every word is spoken on:

{{steps}}

The acting plan (who is on screen and what they feel and do, on which word). The faces and actions must match it, on its word:

{{acting}}

Go through it scene by scene and find what a viewer would notice:
- a face that doesn't match the acting plan at its word (the caption on the frame is the word being said), or a face that changes where the plan has no row
- the action of a row not happening on its word, or the wrong person on screen
- someone walking through or standing inside a table, chair, bed, fridge or wall
- the line isn't in the picture: wrong place, wrong person, the object isn't shown, or the face doesn't fit the words
- a face covered by someone, by a thing or by the captions; a head cut off at the side; a person too small to read the face in a scene about the face
- someone floating, standing inside a table, sitting on nothing, sunk in a bed, holding nothing with their hands up, looking away from the one they talk to
- the same frame for more than 2.5 seconds outside a silence: nobody's face, hands or the camera change
- a jumpy camera: more than 4 cuts in the episode, or a move that lurches instead of gliding; one picture held over 5 seconds
- a neighbor who doesn't look like the cast list (Captain Ramon's orange polo and mustache, Ben's white tank top and towel, Joy's apron and glasses, Jepoy's blue shirt and cap, Grandma Pacing's grey bun)
- the light not switching on the word of the event (a brownout that is still lit)
- two shots in a row that look alike, or a cut that lasts under 45 frames
- light that fights the mood: a goodbye in bright sun, a happy memory in the dark; a picture so dark the faces don't read
- the sad faces not close enough, the letter cut off or not readable
- the person looks different from one scene to the next

Fix them with `edits`: each has `old`, copied exactly from the code below and found there only once (include enough of the line or the lines around it), and `new`, what replaces it. Edits are applied in order. Change only what is wrong; keep everything that works. `issues` says in a few plain words what each fix was for. If nothing is worth fixing, return both lists empty.

Places:
{{places}}

Light (`w.time(f, name)`):
{{times}}

Things:
{{props}}

People: {{people}} · moods: {{moods}} · poses: {{poses}} · base: stand, sit, bed.

Useful facts: `w.cam(f, target, { yaw, pitch, fill, dur, cut, follow, size })` in time order, higher fill is closer, `w.head(p)` is a face; pos is the middle of a thing's bottom, inside its `parent`; people at a table sit at z -0.55; `w.at(scene, "word")` must be a word of that scene. Sounds may only use these ids:
{{sounds}}

The code:

```tsx
{{code}}
```
{{note}}
