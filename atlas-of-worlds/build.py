from base64 import b64encode
from pathlib import Path

root = Path(__file__).resolve().parent
source = root / "src"
art = b64encode((root / "assets" / "coast.webp").read_bytes()).decode("ascii")
styles = (source / "styles.css").read_text(encoding="utf-8")
styles += f'\n.hero{{background-image:url("data:image/webp;base64,{art}")}}\n'

html = (source / "game.html").read_text(encoding="utf-8")
parts = {
    "STYLES": styles,
    "PASSIVE_REFERENCE": (source / "passive-reference.js").read_text(encoding="utf-8"),
    "PASSIVE_TREE": (source / "passive-tree.js").read_text(encoding="utf-8"),
    "PASSIVES": (source / "passives.js").read_text(encoding="utf-8"),
    "ENGINE": (source / "engine.js").read_text(encoding="utf-8"),
    "PASSIVE_UI": (source / "passive-ui.js").read_text(encoding="utf-8"),
    "POB_IMPORT": (source / "pob-import.js").read_text(encoding="utf-8"),
    "UI": (source / "ui.js").read_text(encoding="utf-8"),
}

for name, content in parts.items():
    marker = f"/* {name} */"
    if html.count(marker) != 1:
        raise ValueError(f"Expected one {name} marker in src/game.html")
    html = html.replace(marker, content)

output = root / "dist" / "index.html"
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(html, encoding="utf-8")
