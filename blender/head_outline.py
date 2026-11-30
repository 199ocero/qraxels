# Traces the head outline the user drew (blender/reference/head-outline.png) into blender/kit/head_profile.json: the
# head's front silhouette as a radius per angle, copied as drawn. Never mirror it or round it off: the uneven,
# hand-drawn shape is the point (a perfect shape looks AI-generated). Only the pen's jitter is eased (EDGE_SMOOTH
# degrees), so the edge is clean but every bump and dent of the drawing stays. figure.py builds the head from it.
#   blender -b --factory-startup -P blender/head_outline.py
import json
import math
import os
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
img = bpy.data.images.load(os.path.join(HERE, "reference", "head-outline.png"))
w, h = img.size
px = np.array(img.pixels[:]).reshape(h, w, 4)
ys, xs = np.nonzero(px[:, :, :3].mean(axis=2) < 0.5)  # the dark line (rows go bottom-up, so +y is up)
cx, cy = xs.mean(), ys.mean()
ang = np.arctan2(ys - cy, xs - cx)
rad = np.hypot(xs - cx, ys - cy)
N = 360
bins = ((ang + np.pi) / (2 * np.pi) * N).astype(int) % N
r = np.array([np.median(rad[bins == b]) if np.any(bins == b) else np.nan for b in range(N)])
# fill any angle the line skipped; nothing else is changed
idx = np.arange(N)
good = ~np.isnan(r)
r = np.interp(idx, idx[good], r[good], period=N)
a = -np.pi + (idx + 0.5) * 2 * np.pi / N
# ease the pen jitter only: a narrow circular Gaussian (the user asked for smooth edges, same abstract shape)
EDGE_SMOOTH = 9.0  # degrees (4 was still too rough for the user)
sig = EDGE_SMOOTH * N / 360
half = int(3 * sig)
k = np.exp(-0.5 * (np.arange(-half, half + 1) / sig) ** 2)
k /= k.sum()
r = np.array([np.dot(k, np.take(r, np.arange(i - half, i + half + 1), mode="wrap")) for i in range(N)])
half_w = max(r[np.abs(np.cos(a)) > 0.98])  # half-width at the sides
prof = (r / half_w).round(4).tolist()
json.dump({"angles_from": -math.pi, "n": N, "radius": prof, "cx": float(cx), "cy": float(h - cy), "half_w_px": float(half_w), "note": "front silhouette radius / half-width, by angle from +x (counter-clockwise, +y up)"}, open(os.path.join(HERE, "kit", "head_profile.json"), "w"))
print("PROFILE", N, "top", round(r[np.argmin(np.abs(a - np.pi / 2))] / half_w, 3), "bottom", round(r[np.argmin(np.abs(a + np.pi / 2))] / half_w, 3), "w/h", round(w, 1))
