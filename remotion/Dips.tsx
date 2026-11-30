import { AbsoluteFill, useCurrentFrame } from "remotion";

// The transition where a Blender Short changes place: a quick fade through black (6 frames out, 6 in), black on the
// last frame of the old place and the first of the new. `at`: the first frame of each new place.
const HALF = 6.5;
export function Dips({ at }: { at: number[] }) {
  const f = useCurrentFrame();
  const t = Math.max(0, ...at.map((c) => 1 - Math.max(0, Math.abs(f - c + 0.5) - 0.5) / HALF));
  if (t <= 0) return null;
  return <AbsoluteFill style={{ background: "#000", opacity: t * t * (3 - 2 * t) }} />;
}
