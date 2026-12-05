---
name: Atlas Landing
description: Use when asked to land, verify for landing, commit, or push Atlas of Worlds changes. Covers the release gates, the byte-reproducible dist build, and touched-screen browser smoke. Do not use for read-only code explanations or isolated debugging.
---

## One command

```bash
node tools/gates.mjs
```

That runs every vm/node gate, the double-build byte parity and the dist syntax check. The gate
list lives in `tools/gates.mjs` - never re-list it here or in a commit message. All must pass.
`tools/gate-gaps.json` + `docs/BACKLOG.md` hold the documented unwired areas: printed, never
failures, because they are backlog scope rather than regressions.

## Run record

Every run writes an untracked `.atlas-runs/<utc>-<sha>.json` with the input fingerprint, per-gate
results and build hashes. Judge a landing from that record, not from memory; if the inputs changed,
the record changed too, so re-run.

## Browser smoke

Node/vm gates own content, behaviour, save round-trips and migrations. The browser owns real
clicks, layout and lifecycle (the slot-switch reload smoke only for slot or save-key changes).
Pattern: a tiny untracked seed page next to `dist/` that writes the save keys, then a link into
`dist/index.html`; serve the repo root with `py -m http.server <port>` and click every touched
screen. The seed fixture payload comes from `tools/fixtures.mjs` where one exists. Record smoke
honestly: `node tools/gates.mjs --smoke=Build,Stash` claims only the screens actually clicked, and
a new artifact invalidates a previous claim.

## Build reproducibility

`py build.py` injects `src/` files into `src/game.html` at `/* NAME */` markers. Output is pinned
to LF and `.gitattributes` keeps `dist/index.html` free of end-of-line normalization, so committed
bytes equal rebuilt bytes on every machine. Do not undo either pin; CI relies on `python build.py`
followed by `git diff --exit-code dist/index.html`.

## Git

The lead owns branch, commit and push; children hand back verified edits, never merges. Commit
message: the derived rule first (what the game now guarantees, in one or two sentences a player
could read), then verification compressed to one line, e.g. "14 gates, build parity, dist syntax,
smoke Build+Stash". Never commit `seed-*.html` scratch or `.atlas-runs/`.

## Before committing

`git status --porcelain` shows only the intended paths; `dist/index.html` matches HEAD when no
`src/` file changed (it did not change when only `tools/` changed).
