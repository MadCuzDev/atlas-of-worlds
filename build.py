from base64 import b64encode
from json import dumps
from pathlib import Path

root = Path(__file__).resolve().parent
source = root / "src"
art = b64encode((root / "assets" / "coast.webp").read_bytes()).decode("ascii")
styles = (source / "styles.css").read_text(encoding="utf-8")
styles += f'\n.hero{{background-image:url("data:image/webp;base64,{art}")}}\n'

# Official passive-tree sprite sheets (the 0.5 zoom level of the GGG export,
# mirrored into assets/tree) are embedded so dist/index.html stays playable
# offline, like everything else in the build.
tree_sheets = {
    "skills": "skills.webp",
    "skillsOff": "skills-disabled.webp",
    "mastery": "mastery.webp",
    "masteryOff": "mastery-disabled.webp",
    "frame": "frame.webp",
    "jewel": "jewel.webp",
    "line": "line.webp",
    "groupBg": "group-background.webp",
    "bg-0": "background-0.webp",
    "bg-1": "background-1.webp",
    "bg-2": "background-2.webp",
    "bg-3": "background-3.webp",
    "bg-4": "background-4.webp",
    "atlasSkills": "atlas-skills.webp",
    "atlasSkillsOff": "atlas-skills-disabled.webp",
    "atlasMastery": "atlas-mastery.webp",
    "atlasFrame": "atlas-frame.webp",
    "atlasLine": "atlas-line.webp",
    "atlasGroupBg": "atlas-group-background.webp",
    "atlasMap-0": "atlas-map-0.webp",
}
tree_images = {
    key: "data:image/webp;base64," + b64encode((root / "assets" / "tree" / name).read_bytes()).decode("ascii")
    for key, name in tree_sheets.items()
}

html = (source / "game.html").read_text(encoding="utf-8")
parts = {
    "STYLES": styles,
    "PASSIVE_REFERENCE": (source / "passive-reference.js").read_text(encoding="utf-8"),
    "PASSIVE_TREE": (source / "passive-tree.js").read_text(encoding="utf-8"),
    "PASSIVE_ART": (source / "passive-art.js").read_text(encoding="utf-8"),
    "TREE_IMAGES": "const TREE_IMAGES=" + dumps(tree_images, separators=(",", ":")) + ";\n",
    # The Atlas tree parts load before the engine: restoring a save at start-up
    # already validates the Atlas tree against the official export.
    "ATLAS_TREE": (source / "atlas-tree.js").read_text(encoding="utf-8"),
    "ATLAS_ART": (source / "atlas-art.js").read_text(encoding="utf-8"),
    # Gem icons load before the engine: screens that list gems render their art from
    # the data URIs in src/gems-art.js, kept out of the page like the other art.
    "GEMS_ART": (source / "gems-art.js").read_text(encoding="utf-8"),
    # Gem descriptions (tools/extract-gem-descs.mjs) sit next to the art: plain data
    # referenced only at call time by gems.js tooltips and the Build-screen picker.
    "GEM_DESC": (source / "gem-descs.js").read_text(encoding="utf-8"),
    # Gem quality lines (tools/extract-gem-quality.mjs) are pure data too: the
    # start-up build() reads them through gems.js gemQualityEffects when a save
    # with socketed gems is restored, so they must sit before the engine as well.
    "GEM_QUALITY": (source / "gem-quality.js").read_text(encoding="utf-8"),
    # Support-gem rules (tools/extract-gem-supports.mjs) are data as well, and sit before the
    # engine for the same reason: supportRules() reads GEM_SUPPORTS while gemDamage() runs, and
    # update() runs gemDamage() at start-up when a save with socketed gems is restored.
    "GEM_SUPPORTS": (source / "gem-supports.js").read_text(encoding="utf-8"),
    "ATLAS_GRAPH": (source / "atlas-graph.js").read_text(encoding="utf-8"),
    # The official weapon base table (tools/emit-weapon-table.mjs from tools/data/weapon-bases.json)
    # is pure data, and must inject BEFORE the engine: engine.js builds SLOT.weapon and BASES.weapon
    # from it at eval time, so a later marker would leave it in the TDZ and kill the whole script.
    "WEAPON_BASES": (source / "weapon-bases.js").read_text(encoding="utf-8"),
    "PASSIVES": (source / "passives.js").read_text(encoding="utf-8"),
    "CAMPAIGN": (source / "campaign.js").read_text(encoding="utf-8"),
    "CAMPAIGN_UI": (source / "campaign-ui.js").read_text(encoding="utf-8"),
    "ENGINE": (source / "engine.js").read_text(encoding="utf-8"),
    "PASSIVE_UI": (source / "passive-ui.js").read_text(encoding="utf-8"),
    "ATLAS_UI": (source / "atlas-ui.js").read_text(encoding="utf-8"),
    "POB_IMPORT": (source / "pob-import.js").read_text(encoding="utf-8"),
    "UI": (source / "ui.js").read_text(encoding="utf-8"),
    # Gem data must inject BEFORE the engine (game.html marker order): engine.js's
    # gemDamage/computeGemStats are hoisted and the start-up update() runs them at
    # ui.js eval time when a save with socketed gems is restored - GEM_DATA would
    # still be in the TDZ then and the whole script would die. Pure data + gemAt.
    "GEMS_REFERENCE": (source / "gems-reference.js").read_text(encoding="utf-8"),
    # gems.js wraps starter/migrate/validSave, so it must stay AFTER the engine.
    "GEMS": (source / "gems.js").read_text(encoding="utf-8"),
    # The Codex (src/codex.js) is a screen, not data: it reads the tables above when a player opens
    # it, so it is injected last and never runs at start-up. It cannot affect a save read.
    "CODEX": (source / "codex.js").read_text(encoding="utf-8"),
}

for name, content in parts.items():
    marker = f"/* {name} */"
    if html.count(marker) != 1:
        raise ValueError(f"Expected one {name} marker in src/game.html")
    html = html.replace(marker, content)

output = root / "dist" / "index.html"
output.parent.mkdir(parents=True, exist_ok=True)
# Pinned LF line endings so the built bytes are identical on Windows and Linux: the read_text calls
# above already normalize every source to \n in memory, and without this pin write_text would emit
# CRLF on Windows. CI rebuilds dist and diffs it against the committed copy, so the build has to be
# byte-reproducible across machines, not just twice on one machine.
with output.open("w", encoding="utf-8", newline="\n") as handle:
    handle.write(html)
