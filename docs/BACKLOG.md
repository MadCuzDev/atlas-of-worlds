# Backlog — Atlas of Worlds

Measured against `master` at `d7f9d21` (2026-12-04); the passive-tree counts in §3 were re-measured by `tools/test-passive-coverage.mjs` after the passive-stat landing on top of it. Every claim below carries a `file:line` or a count produced by a script; nothing here is a guess. Counts come from walking the shipped data modules (`src/passive-tree.js`, `src/atlas-tree.js`, `src/gems-reference.js`) and the currency table in `src/engine.js`.

## 1. Shipped and verified

- **Skill gems** — 564 gems with faithful per-level PoEDB stats, icons, real descriptions, socketed into gear, XP and levelling. `src/gems-reference.js`, `src/gem-descs.js`, `src/gems.js`.
- **Socket colour is a hint, never a gate** — any gem fits any socket; off-colour is tagged in the UI. Design rule set 2026-12-04 (`d7f9d21`).
- **Damage model reads sockets and links** — `src/engine.js:423` `support+=Math.max(0,item.links-1)*.095`, colour bonuses at `:425`, folded into DPS at `:465`.
- **Currencies that work** — transmutation/alteration/alchemy/chaos/scouring/augmentation/chance/Jeweller's/Chromatic/Fusing/Regal/Whetstone, Vaal Orb (`:122`), Fracturing Orb (`:125`, read by `locked()` `:341` and `fractured()` `:771`), influence/awakener/eldritch, Veiled Exalted and the Unveil recipe (`:864-865`), scarabs (`:182-190`, `:514`, `:658`), Orb of Unmaking (`src/atlas-graph.js:164-170`), pantheon guardians (`:3-7`).
- **Campaign, bandits, Kitava, maps T1-T17 with repeats, Atlas and passive trees rendered with search, PoB import, save migration.**
- **The passive tree moves the character** — 80 rule families in `tools/read-passive-export.mjs` map official wordings onto 82 stat keys that `build()` consumes: cast-versus-attack action rate from the active gem's tags, per-element damage buckets so a typed multiplier only meets damage of its type, Damage Conversion applied after the weapon hit, spell/attack crit, mana pool / regen / cost, leech and recoup, chaos resistance in EHP, Area of Effect and Movement Speed in clear time. 981 of 2357 passives and 204 of 1837 Mastery effects change the model.
- **Gates** — `tools/test-gems.mjs`, `tools/test-essences.mjs`, `tools/test-campaign.mjs`, `tools/test-gems-data.mjs --offline`, `tools/test-passive-coverage.mjs` (rules → tree → labels → `build()` lockstep plus coverage floors), `tools/test-passive-effects.mjs` (allocating a node must change the character exactly as its wording says; an unimplemented node must change nothing), `py build.py` (twice, byte parity), `tools/check-dist-script.mjs` (`syntaxErrors:0`). No skipped or commented-out tests in `tools/`.

## 2. Do next — small, high-feel work

1. **Gem inventory: unsocketing destroys the gem.** `unsocketGem` (`src/gems.js:225`) returns the gem and nothing stores it; there is no gem field in the save outside items (`state.gem*` appears nowhere in `engine.js`). Needs a `gemVersion` bump plus `starter()`/`validSave`/`migrate` support and a place to keep and re-socket gems.
2. **Gem level-up is silent.** XP is awarded in `awardGemXpFromKill` (`src/gems.js`) with no Activity Log line and no visible next-level threshold beyond raw `x / y XP`.
3. **Gem panel belongs on the Inventory screen**, next to the gear it targets, and should compare against the currently active gem.
4. **Orb of Regret works, but is invisible where it is earned.** Correction after re-checking: `refundPassive` (`src/passives.js:263`) spends it (`spend('regret')` `:268`) behind the gate at `:260`, and the tree footer says so (`src/passive-ui.js:405`). What is missing is a way to *get* one beyond the currency table (`src/engine.js:131`) — no vendor, quest or recipe grants it.

## 3. The passive tree now moves the character — and what still does not

The game labels what it does not simulate ("Not implemented", `src/passives.js:183-193`, badge at `src/passive-ui.js:312`). Those labels are now backed by numbers, and `tools/test-passive-coverage.mjs` fails if a stat key is generated without a label or without a consumer in `build()`, so the badge cannot drift out of date. Measured on this branch by that gate:

| System | Total | Was | Now |
|---|---|---|---|
| Passive nodes that change the character | 2357 | 687 | 981 |
| Official stat lines mapped (node stats **and** Mastery effect text) | 5227 | 1295 node lines only | 1500 |
| Mastery effects that change the character | 1837 | 26 | 204 |
| Stat keys the model carries | — | 30 | 82 (80 generator rules) |

The remaining unmapped lines are grouped by why they cannot be mapped honestly, and are deliberately left to the "Not implemented" badge rather than faked by a broad regex:

- **No mechanic in the game yet** — minions and minion scaling, totems, traps, mines, belts, flasks, aurases/reservation, block/shield, chance to impale, bleed/poison support mechanics, guard skills, Rage, the "low life" condition.
- **Weapon-base wordings** — bow/staff/claw/wand/sword base damage and range, which the item model does not carry.
- **Conditional wordings** — most Mastery effects ("… while you have no Enemies nearby", "… per Equipped Claw"). Where the game already averages an uptime (full-life suppression, leech) the same partial-uptime treatment is used; anything else stays unmapped instead of pretending to be always on.
- **Keystones** — 48 shipped keystone nodes; the export's own 56 minus 8 that have no `group` in the 3.30 data and are therefore filtered out at generation time.

Keystone work is still the biggest single win for build identity: of the 48, 9 are simulated as named exceptions (`src/engine.js` `keystoneValues`) and 2 more are ready to fold in (`Eternal Youth` → life regeneration rate, `Ghost Reaver` → leech applies to Energy Shield). The rest need mechanics that do not exist yet (reserved mana, on-cast triggers, ward, Charm).

### Atlas is the next gap of the same kind

| System | Total | Before | Now |
|---|---|---|---|
| Atlas nodes | 1118 | 935 carry unimplemented modifiers | unchanged |
| Atlas modifier lines | 1112 | 1084 unimplemented | unchanged |
| Atlas keystones / gateways | 18 / 4 | none wired beyond the 15 keys in `ATLAS_STATS` (`src/atlas-graph.js:1-16`) | unchanged |

Work shape is the same three levers that closed the passive gap: enumerate the missing keys, wire the highest-traffic ones into the map-effect application, and keep the label for what genuinely has no effect in the official export.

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
node tools/test-passive-coverage.mjs
node tools/test-passive-effects.mjs
py build.py
py build.py
node tools/check-dist-script.mjs dist/index.html
```

Then a real-browser smoke: `py -m http.server 8765`, open `dist/index.html` on a saved character, check the screen you changed, confirm the console reports no problems, stop the server.
