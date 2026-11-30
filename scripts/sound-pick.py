"""Picks the best real recording for one sound, by listening with earshot (https://github.com/Leonxlnx/earshot).

Run with earshot's Python (EARSHOT_PYTHON, e.g. ~/tools/earshot/.venv/bin/python):
    python -I scripts/sound-pick.py spec.json
spec.json: {"q": "a supermarket barcode scanner beep", "kind": "spot" | "bed",
            "files": [{"path": "/abs/cand.wav", ...anything to carry through (src, url, page, licence)}]}
Prints one JSON object: the winner (its fields + start, end, peak, lufs, z, p_real, verdict), or {"error": "..."}.

A winner must read as a real recording ("real or pro-produced") and match the description at least plausibly (z >= 2.5).
Spots: earshot's cleanest single event (no head or tail cut). Beds: the file without its first and last seconds (fades).
"""
import json
import sys

from earshot import api

MIN_Z = 2.5


def pick(spec):
    q, kind, files = spec["q"], spec["kind"], spec["files"]
    if not files:
        return {"error": "no candidates"}
    ranked = {r["path"]: r for r in api.rank([f["path"] for f in files], q)["results"]}
    best, heard = None, []
    for f in files:
        p = f["path"]
        r = ranked.get(p)
        if r is None:
            continue
        if kind == "spot":
            segs = [s for s in api.find(p, q, top=3, kind="event")["segments"] if not s["cut"]]
            # A longer sound (a car passing, a cheer) isn't one onset: take earshot's best window instead.
            segs = segs or [s for s in api.find(p, q, top=3)["segments"] if not s["cut"]]
            if not segs:
                heard.append(f"{f.get('src', p)}: no clean single event")
                continue
            s = max(segs, key=lambda x: x["z"])
            start, end, z = s["start"], s["end"], s["z"]
        else:
            dur = api.measure(p, light=True)["duration"]
            edge = min(1.0, dur * 0.05)
            start, end, z = edge, min(dur - edge, 60.0), r["z"]
        rl = api.realness(p, start=start, end=end)
        m = api.measure(p, start=start, end=end, light=True)
        # Sounds under ~0.4 s have no BS.1770 loudness; their RMS stands in.
        lufs = m.get("lufs", m["rms_dbfs"])
        peak = max(0.0, m.get("peak_at") or 0.0)  # measure() times a trim from its own start
        real = rl["verdict"].startswith("real")
        heard.append(f"{f.get('src', p)}: z {z:+.1f}, {rl['verdict']} (p_real {rl['p_real']:.2f}), sounds most like {r.get('sounds_most_like')}")
        if not real or z < MIN_Z:
            continue
        cand = {**f, "start": round(start, 3), "end": round(end, 3), "peak": round(peak, 3), "lufs": round(lufs, 1), "tp": round(m["true_peak_dbtp"], 1),
                "z": z, "p_real": rl["p_real"], "verdict": rl["verdict"]}
        if best is None or z > best["z"]:
            best = cand
    if best is None:
        return {"error": "no candidate is a real recording that matches: " + "; ".join(heard)}
    best.pop("path", None)
    return {**best, "heard": heard}


if __name__ == "__main__":
    print(json.dumps(pick(json.load(open(sys.argv[1])))))
