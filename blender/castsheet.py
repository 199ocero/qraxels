# Cast sheet: rows of figures showing the looks (hair, hats, facial hair, outfits) with different moods, for the
# user's approval. blender -b --factory-startup -P blender/castsheet.py -- <out_dir> [scale%]
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from kit import figure, geo, grade, world  # noqa: E402
from kit.mats import flat, paint  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
OUT = argv[0]
SCALE = int(argv[1]) if len(argv) > 1 else 60
os.makedirs(OUT, exist_ok=True)

C = dict(red="#e0453a", orange="#f08a24", yellow="#f2c230", green="#2fbf4a", teal="#2bb3a3", blue="#3d7fe0", purple="#7a3cf0", pink="#e46aa6", white="#ececec")
ROWS = {
    "hair": [
        ("short", dict(color=C["teal"], hair="short", hair_color="brown"), "neutral"),
        ("side part", dict(color=C["blue"], outfit="suit", accent=C["red"], hair="side_part", hair_color="black"), "smug"),
        ("curly", dict(color=C["orange"], outfit="glasses", hair="curly", hair_color="black"), "happy"),
        ("bun", dict(color=C["purple"], outfit="apron", hair="bun", hair_color="brown"), "determined"),
        ("ponytail", dict(color=C["pink"], hair="ponytail", hair_color="blonde"), "laugh"),
        ("long", dict(color=C["green"], outfit="suit", accent=C["yellow"], hair="long", hair_color="red"), "love"),
        ("spiky", dict(color=C["yellow"], hair="spiky", hair_color="blonde"), "shock"),
        ("buzz", dict(color=C["red"], hair="buzz", hair_color="black"), "angry"),
        ("bald + mustache", dict(color=C["white"], outfit="suit", accent=C["blue"], hair="bald_sides", hair_color="grey", facial="mustache"), "suspicious"),
        ("beard", dict(color=C["blue"], hair="short", hair_color="brown", facial="beard"), "sad"),
    ],
    "hats": [
        ("beanie", dict(color=C["orange"], hair="long", hair_color="blonde", hat="beanie", hat_color=C["blue"]), "nervous"),
        ("fedora", dict(color=C["red"], outfit="suit", accent=C["yellow"], hat="fedora", hair="short", hair_color="black"), "smug"),
        ("cowboy", dict(color=C["yellow"], hat="cowboy", hat_color="#8a5a2b", facial="mustache", hair="bald_sides", hair_color="grey"), "furious"),
        ("headphones", dict(color=C["purple"], hair="curly", hair_color="brown", hat="headphones", hat_color=C["red"]), "happy"),
        ("police", dict(color=C["blue"], hat="police", hair="short", hair_color="black"), "determined"),
        ("hard hat", dict(color=C["orange"], hat="hardhat", hair="short", hair_color="brown", facial="beard"), "neutral"),
        ("chef", dict(color=C["white"], outfit="apron", hat="chef", hair="short", hair_color="brown"), "laugh"),
        ("straw", dict(color=C["teal"], outfit="apron", hat="straw", accent=C["red"]), "smug"),
        ("crown", dict(color=C["purple"], outfit="suit", accent="#f2c230", hat="crown"), "dollar"),
        ("top hat", dict(color=C["white"], outfit="suit", accent="#1c1c1c", hat="tophat", facial="mustache", hair_color="black"), "suspicious"),
    ],
}

for row, people in ROWS.items():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc = world.setup(res=(1920, 1080), samples=16, scale=SCALE)
    grade.finish(vignette=0.15)
    geo.plane("floor", (60, 60), paint("#d9d4ca", 0.8, grain=0.02), at=(0, 5, 0))
    geo.plane("wall", (40, 10), paint("#e9e4da", 0.9, grain=0.02), at=(0, 3, 5), rot=(90, 0, 0))
    gap = 0.95
    x0 = -gap * (len(people) - 1) / 2
    for i, (label, look, mood) in enumerate(people):
        lk = dict(accent="#f2c230", pants="#2b2b33", shoes="#1c1c1c")
        lk.update(look)
        f = figure.cast(f"p{i}", lk, at=(x0 + i * gap, 0, 0), facing=12 if i % 2 else -12)
        f.mood(mood, 1)
        geo.text(f"lbl{i}", label, size=0.12, mat=flat("#2a2a2a"), at=(x0 + i * gap, -0.6, 0.05), rot=(70, 0, 0))
    world.preset("day", 1)
    cam = geo.obj("cam", bpy.data.cameras.new("cam"), at=(0, -9.5, 1.3), rot=(86, 0, 0))
    cam.data.lens = 36
    sc.camera = cam
    sc.frame_set(2)
    sc.render.filepath = os.path.join(OUT, f"cast-{row}.png")
    bpy.ops.render.render(write_still=True)
    print("SHEET", row, flush=True)
