# Downloads the Blender Shorts' free modelled vehicles from Sketchfab into blender/assets/models/<name>/ and records
# each one's credit line in blender/assets/models/credits.json (CC-BY: the video description must credit the author;
# server/bots/remotion.ts adds the lines of the models a video uses). Only CC0 / CC-BY models, never NC, ND or SA.
# Needs SKETCHFAB_API_TOKEN in .env (free account: sketchfab.com → Settings → Password & API). Safe to re-run.
#   python3 scripts/fetch-models.py [name …]
from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "blender" / "assets" / "models"
UA = "Mozilla/5.0"
ALLOWED = {"CC Attribution", "CC0 Public Domain"}
# Textures are capped at this many pixels a side: 4K maps cost ~64 MB of memory each and a prop never fills the frame.
MAX_TEX = 1024

# Real car designs with made-up brands (no trademarks), ~13–23k faces each so scenes stay fast; then real props. blender/kit/props.py
# VEHICLES says how each is placed (scale, driver seat, roof height).
MODELS = {
    "kiri10": "7fd6e15785fa4aa9bfd6e31eb7c97ba6",
    "illinois90_police": "dc81625478a744649b210c7f248b0b6a",
    "conquer89_pickup": "6c48c94be8974dc7a5932f697c0ba68f",
    "fairheaven80": "e2678da920cc4be68dbc193727919ffb",
    "shvan92": "09d718c9cf72401b8534d265a06a803f",
    "lct3000_07": "3be03b6a43aa41898c9ca806b8787052",
    # the café (latte test): a commercial espresso machine, cups, a pastry case, lamps, signs, furniture
    "espresso_machine": "bab05bc7805d4b0dbc2cdcbb48441956",  # Commercial Coffee Machine
    "latte_cup": "9d2b96b5e3aa4bc69611975b3eb0b1fb",  # Coffee Latte In Mug With Saucer
    "takeaway_cup": "9c6836087036459b98a1b978d02c2e00",  # Low-Poly Takeaway Coffee Cup
    "pastry_case": "99c1599a256a4c31b71b32acfc7947e0",  # Bakery Display Case 3D Model
    "pendant_lamp": "2ba27702aabe4d37822956a2b7bf43d8",  # Bar Ceiling Light - 2048px²
    "chalk_sign": "fd1567a48d5940ada40f71e8c3303fbb",  # Chalk Board
    "cafe_furniture": "441daec1a1f149698a88694780151b94",  # Furniture Pack For Summer Caffe FREE
    # the office (an executive's: mahogany desk, leather chair, blinds, a banker's lamp)
    "exec_desk": "ebcd039522354f5fa5a9678e6a9f9e3f",  # Executive Desk
    "office_chair": "aee7ef0361b848d6b66bd3588fc2190c",  # Leather Office Chair - Low Polygon / Game Ready
    "window_blinds": "642df0acc18f45d2af8eaa698bdccff7",  # Window Blinds Low poly 3D model
    "bankers_lamp": "9c97e41b7e4345ecb3796500e036eae7",  # Banker Lamp
    # the house and driveway: a farmhouse with an attached garage, the neighbour's house, a curbside mailbox
    "american_house": "798ffaeadacf4e08a2665785422fb45d",  # American House
    "suburban_house": "efcc220c62f641d29a1480e8b221c7b3",  # Suburban House
    "us_mailbox": "132c790ac74c42a0bb1a5fc7e3d43d7e",  # Home US Mailbox
    # the ballpark: light towers and grandstand seating
    "stadium_light": "425625d154084a29a194dd2b0bb52fd5",  # Stadium Light
    "grandstand": "9c6a408163e74b05bbe1350cab71fb7e",  # Elevated Bleacher
    # real hats for the cast (blender/kit/figure.py HATS fits them onto the traced head)
    "hat_police": "9697ef10105a4e02a6074bc9bca464bd",  # Officer police captain pilot hat cap whatever
    "hat_caps": "1fceba490cc14bbdb7231acb0272f07c",  # Baseball Cap Pack
    "hat_beanie": "ff6dc83c818c4e2aa722cb89e6ada577",  # Beanie
    "hat_cowboy": "13943f326b8041c0a26ee19f41cabdb6",  # Cowboy Hat
    "hat_hardhat": "a1328e74b0f44b4284af05eb2aa5cfb6",  # Hard hat
    "hat_chef": "cacfc7474a604ed4b0275b8a3293eff6",  # Chef Hat
    "hat_straw": "cd78d72dca1748048c7badfbb2f4e06c",  # straw boater hat w/ black silk ribbon
    "hat_tophat": "4fdf3ad3c88d4bb58ea7aabb9bfcffae",  # Top Hat | FREE Download
    "hat_crown": "5689a9525a2c425d93f7d483b93d8cfa",  # Golden crown
    "hat_headphones": "db92168ca39541939d0110e64a37f92e",  # Headphones Free Model by Oscar Creative
    "hat_fedora": "eb46b3407c67491f98a13df1b86950fa",  # Fedora
}


def token() -> str:
    t = os.environ.get("SKETCHFAB_API_TOKEN")
    if not t and (ROOT / ".env").exists():
        for line in (ROOT / ".env").read_text().splitlines():
            if line.startswith("SKETCHFAB_API_TOKEN="):
                t = line.split("=", 1)[1].strip()
    if not t:
        sys.exit("SKETCHFAB_API_TOKEN is missing from .env")
    return t


def api(path: str, tok: str | None = None) -> dict:
    h = {"User-Agent": UA}
    if tok:
        h["Authorization"] = f"Token {tok}"
    with urllib.request.urlopen(urllib.request.Request(f"https://api.sketchfab.com/v3{path}", headers=h), timeout=60) as r:
        return json.load(r)


def fetch(name: str, uid: str, tok: str, credits: dict) -> bool:
    d = OUT / name
    if (d / "scene.gltf").exists():
        return False
    info = api(f"/models/{uid}")
    lic = (info.get("license") or {}).get("label", "")
    if lic not in ALLOWED:
        raise SystemExit(f"{name}: licence is {lic!r}; only CC0 / CC-BY can be used on a monetized channel")
    dl = api(f"/models/{uid}/download", tok)
    url = dl["gltf"]["url"]
    # curl, not urllib: Sketchfab's archive host sometimes trickles at ~50 KB/s and urllib stalls on it for good
    data = subprocess.run(["curl", "-sSfL", "--retry", "3", "-m", "1200", "-A", UA, url], capture_output=True, check=True).stdout
    d.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for m in z.infolist():
            target = (d / m.filename).resolve()
            if not str(target).startswith(str(d.resolve())):  # never write outside the model's folder
                raise SystemExit(f"{name}: unsafe path in archive: {m.filename}")
        z.extractall(d)
    shrink(d)
    author = info["user"].get("displayName") or info["user"]["username"]
    credits[name] = f'"{info["name"]}" by {author} ({info["viewerUrl"]}), licensed under {lic}'
    return True


def shrink(d: Path) -> None:
    """Caps every texture in a model's folder at MAX_TEX pixels (macOS sips keeps the format and file name)."""
    for f in d.rglob("*"):
        if f.suffix.lower() not in {".png", ".jpg", ".jpeg"}:
            continue
        out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(f)], capture_output=True, text=True).stdout
        dims = [int(x.split(":")[1]) for x in out.splitlines() if "pixel" in x]
        if dims and max(dims) > MAX_TEX:
            subprocess.run(["sips", "-Z", str(MAX_TEX), str(f)], capture_output=True, check=True)


def main() -> int:
    if sys.argv[1:] == ["--shrink"]:
        for d in OUT.iterdir():
            if d.is_dir():
                shrink(d)
        print("textures capped at", MAX_TEX)
        return 0
    tok = token()
    names = sys.argv[1:] or [n for n, u in MODELS.items() if u]
    OUT.mkdir(parents=True, exist_ok=True)
    cf = OUT / "credits.json"
    credits = json.loads(cf.read_text()) if cf.exists() else {}
    added = 0
    for n in names:
        added += fetch(n, MODELS[n], tok, credits)
        cf.write_text(json.dumps(credits, indent=1) + "\n")
    print(f"models ready in {OUT.relative_to(ROOT)}/ ({added} new)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
