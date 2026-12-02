# Atlas of Worlds

A standalone HTML and JavaScript incremental ARPG.

## Run or edit

Open `dist/index.html` in a browser to play. To rebuild after editing, run `python3 build.py` from this directory. The build embeds all runtime files, including the background image, into `dist/index.html`.

- `src/game.html` and `src/styles.css` contain the page template and styles.
- `src/engine.js` contains campaign, combat, item, crafting, map, and save logic.
- `src/passives.js` builds the playable graph from `src/passive-tree.js` and defines the allocation rules.
- `src/passive-ui.js` renders the tree and tooltips.
- `src/passive-tree.js` is the generated passive graph: every node with its position and sprite keys, and every connection as an arc path or a straight segment.
- `src/passive-art.js` is the generated sprite-sheet metadata: where each official icon, frame, connector and background sits inside the sheets in `assets/tree/`.
- `src/passive-reference.js` contains the class metadata, supported stat values, and share-code version data extracted from GGG's export.
- `src/pob-import.js` reads Path of Building exports and matches supported passives.
- `src/ui.js` renders the game screens and handles player actions.
- `assets/` contains the runtime background and its original PNG, and `assets/tree/` the official passive-tree sprite sheets (the export's 0.5 zoom level, re-encoded as WebP).

## Passive tree data

The passive tree is the official one. `data.json` in this directory is the GGG passive tree export the tree is built from: the 3.30 preview snapshot at commit [`550fb34`](https://github.com/grindinggear/skilltree-export/tree/550fb34ae7fca9ec4d760a2ac845bb2ba1032ec3), SHA-256 `9686b969bbd744a77f13eeadc57bb71be5032b0ed22be1ee4dbf2025649ccab0`. It is checked in so the game builds offline.

To move to a newer GGG export, replace `data.json` and regenerate:

```sh
node tools/read-passive-export.mjs            # writes src/passive-tree.js, src/passive-art.js and src/passive-reference.js
python3 build.py
```

The tree's visuals are the official sprite sheets from the same export generation (the 0.5 zoom sheets mirrored from `web.poecdn.com` into `assets/tree/` as WebP, e.g. `https://web.poecdn.com/gen/image/WzI1.../skills.png` and its siblings). The board background is the exception: the official page repeats a different tile at each of its five zoom levels, so `assets/tree/background-0..4.webp` mirror all of them and `PASSIVE_ART.bgLevels` records which tile and pattern size `#treeViewport` uses per zoom band. `build.py` embeds them into `dist/index.html` as data URLs so the game stays playable offline. If a newer export changes the sheets, re-download the sheets and re-encode them as WebP; `src/passive-art.js` records the coordinates the sheets must match.

The generator resolves node positions with the same orbit layout Path of Building uses (`sin`/`cos` of the orbit angle times the orbit radius, with the exact 16 and 40 node angle tables), drops ascendancy, blight and proxy nodes, and keeps the official skill IDs as node IDs so Path of Building share codes and tree links match directly.

Modifiers whose key the game models change your character; the rest are shown on the node with their real export text and do nothing yet.

## Saves

Browser saves are stored locally. To transfer progress to a different browser or to the offline copy, use **Settings → Download Save** in the existing game and **Settings → Import Save** in the new copy.
