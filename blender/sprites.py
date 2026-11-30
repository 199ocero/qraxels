# Finds the individual leaf and grass-blade photos in Poly Haven's texture sheets (objects on black) and writes their
# boxes to blender/kit/sprites.json, so nature.py can map one real leaf or blade onto each card. Run once after
# fetching assets:  blender -b --factory-startup -P blender/sprites.py
import json
import os
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
M = os.path.join(HERE, "assets", "models")
SHEETS = {
    "leaf": ("tree_small_02/textures/tree_small_02_leaves_diff_1k.jpg", dict(min_area=250, max_w=0.45, aspect=(0.5, 2.2))),
    "blade": ("grass_medium_02/textures/grass_medium_02_diff_1k.jpg", dict(min_area=120, max_w=0.2, aspect=(4.0, 99))),
}
N = 256


def components(mask):
    lab = np.zeros(mask.shape, int)
    cur = 0
    h, w = mask.shape
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not lab[y, x]:
                cur += 1
                stack = [(y, x)]
                lab[y, x] = cur
                while stack:
                    cy, cx = stack.pop()
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = cur
                            stack.append((ny, nx))
    return lab, cur


out = {}
for kind, (rel, rule) in SHEETS.items():
    img = bpy.data.images.load(os.path.join(M, rel))
    img.scale(N, N)
    px = np.array(img.pixels[:]).reshape(N, N, 4)  # rows bottom-up, like UVs
    mask = px[:, :, :3].max(axis=2) > 0.08
    lab, n = components(mask)
    boxes = []
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        if len(ys) < rule["min_area"] * (N / 256) ** 2:
            continue
        x0, x1, y0, y1 = xs.min() / N, (xs.max() + 1) / N, ys.min() / N, (ys.max() + 1) / N
        w, h = x1 - x0, y1 - y0
        if w > rule["max_w"] or not (rule["aspect"][0] <= h / w <= rule["aspect"][1]):
            continue
        boxes.append([round(v, 4) for v in (x0, y0, x1, y1)])
    out[kind] = dict(image=rel, boxes=boxes)
    print(kind, len(boxes), "sprites")
json.dump(out, open(os.path.join(HERE, "kit", "sprites.json"), "w"), indent=1)
