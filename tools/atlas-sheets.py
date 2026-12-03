"""Copy the official GGG atlas tree sprite sheets into assets/tree.

The atlas tree export (github.com/grindinggear/atlastree-export) ships each
sheet at five zoom levels. This build lays out its tree at zoom 0.5, so the
tools/read-atlas-export.mjs generator reads the sheets' metadata from
atlas.json and this script copies the matching images into assets/tree, where
build.py embeds them into dist/index.html. The one map backdrop sheet kept
(0.2972, sharp enough at every zoom) also gets a radial transparency fade and
90% opacity baked into its alpha channel.

Usage: py -3 tools/atlas-sheets.py <path-to-atlastree-export>
"""

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "tree"

# export name -> checked in name; the -4 sheet is the 0.5 zoom level.
SHEETS = {
    "atlas-skills-4.webp": "atlas-skills.webp",
    "atlas-skills-disabled-4.webp": "atlas-skills-disabled.webp",
    "atlas-mastery-4.webp": "atlas-mastery.webp",
    "atlas-frame-4.webp": "atlas-frame.webp",
    "atlas-line-4.webp": "atlas-line.webp",
    "atlas-group-background-4.webp": "atlas-group-background.webp",
    "atlas-background-2.webp": "atlas-map-0.webp",
}


def fade(image: Image.Image) -> Image.Image:
    """Multiply a radial alpha and 90% opacity into the sheet's alpha channel.

    The renderer must not use an opacity property on the disc: that forces the
    browser to keep a full display-list surface for a 7700 pixel wide element,
    which re-rasters on every zoom step.
    """
    image = image.convert("RGBA")
    width, height = image.size
    alpha = image.getchannel("A")
    pixels = alpha.load()
    centre_x, centre_y = (width - 1) / 2, (height - 1) / 2
    radius = (min(width, height) - 1) / 2
    for y in range(height):
        for x in range(width):
            step = ((x - centre_x) ** 2 + (y - centre_y) ** 2) ** 0.5 / radius
            cut = 1.0 if step <= 0.59 else 0.0 if step >= 0.82 else (0.82 - step) / 0.23
            pixels[x, y] = round(pixels[x, y] * cut * 0.9)
    image.putalpha(alpha)
    return image


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    src = Path(sys.argv[1]) / "assets"
    if not src.is_dir():
        print(f"No assets directory at {src}")
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    for source, target in SHEETS.items():
        origin = src / source
        if not origin.is_file():
            print(f"Missing {origin}; clone https://github.com/grindinggear/atlastree-export first")
            return 1
        if target.startswith("atlas-map-"):
            image = fade(Image.open(origin))
            image.save(OUT / target, "WEBP", quality=90)
        else:
            image = Image.open(origin)
            image.save(OUT / target, "WEBP", quality=90)
        print(f"assets/tree/{target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
