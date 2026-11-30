# Downloads the Blender Shorts' Poly Haven files (CC0: sky HDRIs and ground, road and wall textures) into
# blender/assets/. Safe to re-run: files already there are skipped. Run by `npm run setup`.
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "blender" / "assets"
# Poly Haven's API answers 403 to Python's default User-Agent.
UA = {"User-Agent": "Mozilla/5.0"}

# blender/kit/world.py PRESETS names these.
HDRIS = {
    "day": "kloofendal_48d_partly_cloudy_puresky",
    "golden": "qwantani_late_afternoon_puresky",
    "storm": "kloofendal_overcast_puresky",
    "night": "qwantani_night_puresky",
}
# blender/kit/mats.py pbr() names these.
TEXTURES = {
    "asphalt": "asphalt_02",
    "ground": "forrest_ground_01",
    "dirt": "dirt",
    "pavement": "concrete_pavement",
    "brick": "brick_4",
    "plaster": "painted_plaster_wall",
    "wood_floor": "wood_floor",
    "grass_rock": "aerial_grass_rock",  # the first look test's ground (blender/test_scene.py)
    "bark": "bark_brown_02",
    "gravel": "gravel",
    "lawn": "leafy_grass",
    # the office
    "parquet": "diagonal_parquet",
    "wood_panel": "dark_paneled_wood",
    # the house: driveway and sidewalk concrete
    "concrete": "concrete_floor_01",
}
# Models (glTF with their textures): blender/assets/models/<name>/<name>.gltf.
MODELS = {n: n for n in [
    "shrub_01", "shrub_02", "shrub_04", "tree_small_02", "jacaranda_tree", "grass_medium_01", "grass_medium_02",
    "dandelion_01", "modular_electricity_poles",
    # the café: real-size Poly Haven props
    "CashRegister_01", "potted_plant_04", "wall_clock", "modern_ceiling_lamp_01", "bar_chair_round_01", "croissant",
    "wooden_display_shelves_01", "painted_wooden_chair_01",
    # the office
    "modern_arm_chair_01", "vintage_cabinet_01", "book_encyclopedia_set_01",
    "hanging_picture_frame_02", "potted_plant_02", "mantel_clock_01", "standing_picture_frame_01",
    # the ballpark
    "modular_chainlink_fence", "baseball_bat", "baseball_01",
]}
MAPS = {"diff": "Diffuse", "nor": "nor_gl", "rough": "Rough"}


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def save(url: str, to: Path) -> bool:
    if to.exists() and to.stat().st_size > 0:
        return False
    to.parent.mkdir(parents=True, exist_ok=True)
    tmp = to.with_suffix(to.suffix + ".part")
    tmp.write_bytes(get(url))
    tmp.rename(to)
    return True


def main() -> int:
    added = 0
    for name, asset in HDRIS.items():
        files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
        added += save(files["hdri"]["2k"]["hdr"]["url"], OUT / "hdri" / f"{name}.hdr")
    for name, asset in TEXTURES.items():
        files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
        for short, key in MAPS.items():
            if key not in files:
                continue
            added += save(files[key]["2k"]["jpg"]["url"], OUT / "tex" / name / f"{short}.jpg")
    for name, asset in MODELS.items():
        g = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))["gltf"]["1k"]["gltf"]
        d = OUT / "models" / name
        added += save(g["url"], d / f"{name}.gltf")
        for rel, inc in g.get("include", {}).items():
            added += save(inc["url"], d / rel)
    print(f"blender assets ready in {OUT.relative_to(ROOT)}/ ({added} new)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
