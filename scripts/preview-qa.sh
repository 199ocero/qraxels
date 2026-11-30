#!/bin/bash
# Looks at the whole three.js preview (public/threetest/short, the last Short built) before anyone calls it done:
# renders ThreeShort at 10 fps, quarter size, one Chrome (about 2 GB: run nothing heavy beside it), then
# scripts/short_qa.py finds black, white, blown-out, frozen and popping frames (the fades where the place changes
# are planned) and writes contact sheets to look at, tile by tile.
#   scripts/preview-qa.sh <out dir> [project dir]   (the project's blender/bake.json marks the camera cuts)
set -euo pipefail
OUT=${1:?usage: scripts/preview-qa.sh <out dir>}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$OUT"
cd "$ROOT"
STEP=3  # every 3rd frame: 10 fps
# a fresh bundle: it copies public/, so an old one shows an old export
rm -rf "$OUT/bundle"
npx remotion bundle remotion/index.ts --out-dir "$OUT/bundle" > "$OUT/bundle.log" 2>&1
npx remotion render "$OUT/bundle" ThreeShort "$OUT/preview.mp4" --every-nth-frame=$STEP --scale=0.25 --muted --concurrency=1 > "$OUT/render.log" 2>&1
# the planned fades: 7 frames either side of each place's first frame, in the checked video's frames
# and the camera's cuts inside a place (blender/bake.json of the project, when given): a cut is a jump, not a pop
voice/.venv/bin/python - "$STEP" "$OUT/planned.json" "${2:-}" <<'EOF'
import json, os, sys
step, out, project = int(sys.argv[1]), sys.argv[2], sys.argv[3]
d = "public/threetest/short"
f0s = [json.load(open(f"{d}/scene{p}.json"))["f0"] for p in json.load(open(f"{d}/parts.json"))]
spans = [[(f - f0s[0] - 7) // step, (f - f0s[0] + 7) // step + 1] for f in f0s[1:]]
bake = os.path.join(project, "blender", "bake.json") if project else ""
if bake and os.path.exists(bake):
    spans += [[(c - f0s[0]) // step - 1, (c - f0s[0]) // step + 2] for c in json.load(open(bake)).get("cuts", []) if c > f0s[0]]
json.dump({"planned": spans, "sheet_every": 5}, open(out, "w"))
EOF
voice/.venv/bin/python scripts/short_qa.py "$OUT/preview.mp4" "$OUT" "$OUT/planned.json"
echo "sheets: $OUT/sheet_*.jpg (one tile = $((STEP * 5)) preview frames = 0.5 s)"
