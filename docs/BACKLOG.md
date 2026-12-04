# Backlog — Atlas of Worlds

Measured against `master` at `d7f9d21` (2026-12-04). Every claim below carries a `file:line` or a count produced by a script; nothing here is a guess. Counts come from walking the shipped data modules (`src/passive-tree.js`, `src/atlas-tree.js`, `src/gems-reference.js`) and the currency table in `src/engine.js`.

## 1. Shipped and verified

- **Skill gems** — 564 gems with faithful per-level PoEDB stats, icons, real descriptions, socketed into gear, XP and levelling. `src/gems-reference.js`, `src/gem-descs.js`, `src/gems.js`.
- **Socket colour is a hint, never a gate** — any gem fits any socket; off-colour is tagged in the UI. Design rule set 2026-12-04 (`d7f9d21`).
- **Damage model reads sockets and links** — `src/engine.js:423` `support+=Math.max(0,item.links-1)*.095`, colour bonuses at `:425`, folded into DPS at `:465`.
- **Currencies that work** — transmutation/alteration/alchemy/chaos/scouring/augmentation/chance/Jeweller's/Chromatic/Fusing/Regal/Whetstone, Vaal Orb (`:122`), Fracturing Orb (`:125`, read by `locked()` `:341` and `fractured()` `:771`), influence/awakener/eldritch, Veiled Exalted and the Unveil recipe (`:864-865`), scarabs (`:182-190`, `:514`, `:658`), Orb of Unmaking (`src/atlas-graph.js:164-170`), pantheon guardians (`:3-7`).
- **Campaign, bandits, Kitava, maps T1-T17 with repeats, Atlas and passive trees rendered with search, PoB import, save migration.**
- **Gates** — `tools/test-gems.mjs`, `tools/test-essences.mjs`, `tools/test-campaign.mjs`, `tools/test-gems-data.mjs --offline`, `py build.py` (twice, byte parity), `tools/check-dist-script.mjs` (`syntaxErrors:0`). No skipped or commented-out tests in `tools/`.

## 2. Do next — small, high-feel work

1. **Gem inventory: unsocketing destroys the gem.** `unsocketGem` (`src/gems.js:225`) returns the gem and nothing stores it; there is no gem field in the save outside items (`state.gem*` appears nowhere in `engine.js`). Needs a `gemVersion` bump plus `starter()`/`validSave`/`migrate` support and a place to keep and re-socket gems.
2. **Gem level-up is silent.** XP is awarded in `awardGemXpFromKill` (`src/gems.js`) with no Activity Log line and no visible next-level threshold beyond raw `x / y XP`.
3. **Gem panel belongs on the Inventory screen**, next to the gear it targets, and should compare against the currently active gem.
4. **Orb of Regret is dead currency** — `src/engine.js:131` is its only occurrence in the whole of `src/`. It should refund passive points, which the passive screen already supports undoing.

## 3. Do next — the largest real gap: allocated points that do nothing

The game already admits this in its own copy ("Not implemented", `src/passives.js:148-157`, `src/atlas-graph.js:107-111`, badge at `src/passive-ui.js:201`). The numbers:

| System | Total | Doing nothing today |
|---|---|---|
| Passive nodes | 2357 | 1670 report `implemented = 0` (932 small, 311 notable, 315 mastery, 48 keystone) |
| Passive stat lines | 3181 | 869 implemented (27%) |
| Mastery effects | 1837 | 26 implemented (1%) |
| Atlas nodes | 1118 | 935 nodes carry unimplemented modifiers; 1084 of 1112 modifier lines unimplemented |
| Atlas keystones / gateways | 18 / 4 | none wired beyond the 15 keys in `ATLAS_STATS` (`src/atlas-graph.js:1-16`) |

Work shape: (a) enumerate the missing stat keys, (b) wire the highest-traffic ones into the engine's stat application, (c) keep the "Not implemented" label for the genuinely impossible ones (Atlas Masteries have no effects in the official export). Keystone work is the biggest single win for build identity: 48 keystones, 0 wired except the few already special-cased (`magebane`, `acrobatics` in `src/engine.js:485-487`).

## 4. Defined but never usable

- **Essence crafting** — 105 essence currencies (`essHatred1`…`essDesolation`, `src/engine.js:16-121`) appear only in their own definition. Maps already roll essence encounters (`src/engine.js:190`, `:538`) and old saves carry `cash.essGreed7` (`:262`), but nothing spends an essence on an item. This is the natural pair with item crafting.
- **Ascendancies are absent** — zero `ascen*` references anywhere in `src/`. Classes exist with start nodes; there is no ascendancy choice or ascendancy node pool.
- **Trading / player economy is absent** — no `sell`, `trade` code; only `vendorReturn` (`src/engine.js:761`).

## 5. Gem systems that are cosmetic only

- **Support gems do nothing to the active gem.** No support handling in `src/gems.js`; the `support` term in DPS comes from links and colours, not from the support gem itself. Supports should modify the linked active gem (damage, speed, area, cost) with exclusivity rules.
- **No gem requirements** — no Str/Dex/Int requirement or level requirement check on gems anywhere in `src/gems.js` or `engine.js`.
- **No gem quality** — `quality` in `engine.js` is item quality only.
- **Vaal skill mechanic missing** — `Vaal Orb` is a currency (`src/engine.js:122`); there is no Vaal soul / once-per-zone burst for the ~52 Vaal gems, they behave as their normal version.
- **Transfigured variants** ship as separate gems with their own stats — fine — but nothing distinguishes them in the picker beyond the name.

## 6. Housekeeping

- `origin/ess-label-fix` and `origin/other` are merged/superseded; deleting them touches the shared repo, so it waits on the owner. Command: `git push origin --delete ess-label-fix other`.
- `dist/index.html` is one self-contained 12.07 MB file; art (`gems-art.js` 1.3 MB, `passive-art.js`, `atlas-art.js`) dominates. Worth a decision on art splitting before it grows again.

## How to verify any change here

```bash
node tools/test-gems.mjs
node tools/test-essences.mjs
node tools/test-campaign.mjs
node tools/test-gems-data.mjs --offline
py build.py
py build.py
node tools/check-dist-script.mjs dist/index.html
```

Then a real-browser smoke: `py -m http.server 8765`, open `dist/index.html` on a saved character, check the screen you changed, confirm the console reports no problems, stop the server.
