# Release policy - v1.0.0

Decided by the lead on 2026-12-07 (the user delegated the call: "you decide").

## What v1.0.0 is

The **web build**: the single self-contained `dist/index.html`, published to GitHub Pages
(`atlas.madcuz.dev`). That is the product the game is played on, and it is the only thing
v1.0.0 releases.

The **packaged desktop shell is not part of v1.0.0**. Its build is blocked by the OS
application-licensing gate: the shell rejects its own self-signed build and there is no
signing key in this environment. Releasing it needs an app registration plus a signing key,
which is a separate decision and a separate version. The header inside the game already
reads `ATLAS OF WORLDS v1.0`, so the web build and the tag agree.

## When the tag goes on

`v1.0.0` is tagged on `master` only when all of these hold:

1. `node tools/gates.mjs` is green on that commit, including `committed dist` (the shipped
   `dist/index.html` equals what HEAD builds) and `dist syntax`.
2. The Pages deploy for that commit is green, so the live site really serves it.
3. A real-browser smoke has been driven over every screen the last landings touched.
4. **No known way to lose a character is open.** The tag waits for the save-read fix: a
   save the page cannot read must be kept and named, never silently replaced by character
   creation. A released version that can delete a player is worse than an unreleased one.

Then:

```bash
git tag -a v1.0.0 -m "v1.0.0 (web build): skill gems, character slots, Atlas, campaign, official XP pacing. Desktop packaging not included."
git push origin v1.0.0
```

## What is deliberately outside 1.0.0

Not a promise for later, just the honest list of what the game does not do:
no ascendancies, no selling or trading, no Atlas map crafting (so the official
"Atlas Threads" lines have nothing to apply to), 935 of 1112 Atlas modifier lines still
change nothing, and 1859 of 5227 official passive lines are live while the rest print
"Not implemented". `docs/BACKLOG.md`, `docs/PASSIVE-GAPS.md` and `docs/ATLAS-GAPS.md`
hold the measured state.

## Rollback

Pages keeps serving the last version that passed CI: a push whose gates fail never
replaces the live site. Reverting a release is therefore a revert commit to `master`,
not a tag move.
