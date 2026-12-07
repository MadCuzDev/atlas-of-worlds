# Atlas modifiers this build cannot simulate

Measured on `master` at `e89ba03` (2026-12-07) by `tools/atlas-line-audit.mjs`, which walks the
shipped graph (`src/atlas-tree.js` through `ATLAS_NODES` in `src/atlas-graph.js`) and treats a line
as unconsumed when no rule in `tools/read-atlas-export.mjs` matches it. That is the same test the
generator uses to write `s` and `u`, so the report and the in-game "Not simulated" legend cannot
drift apart: the tool prints `nodes whose u disagrees with the rules 0`, and
`tools/test-atlas-coverage.mjs` fails the build if they ever do. Reproduce every number:

```bash
node tools/atlas-line-audit.mjs            # the counts and the table below
node tools/atlas-line-audit.mjs --lines    # every unconsumed line with its tier and node id
node tools/test-atlas-coverage.mjs         # the same counts, as a gate
```

## What is live

The graph has 1118 nodes: 731 small, 215 notable, 149 Mastery, 18 Keystone, 4 Gateway, 1 start.
968 are allocatable and the point budget is 150 (`ATLAS_TREE.points`), one point per map tier clear
(`atlasPointBudget()`, `src/atlas-graph.js:43`). 957 nodes carry official modifier text, 1112 lines
in total.

**177 of those 1112 lines reach the map model**, through the 14 keys of `ATLAS_STATS`
(`src/atlas-graph.js:1-16`): `strongbox`, `shrine`, `essence`, `essenceMany`, `essenceTier`,
`harvest`, `rarity`, `packSize`, `magic`, `rare`, `mapEffect`, `shrineEffect`, `boxLoot`,
`boxAgain`. `atlasTotals()` sums them over the allocated nodes, `atlasEffects()` (`:74-94`) turns
the sums into the multipliers `encounterData()` and `rewardItems()` use, and `mapMechanics()`
(`src/engine.js:201`) turns the three chance keys into the number of Strongboxes, Essences and
Shrines standing in a map. **171 nodes are fully live, 6 partly, 786 carry at least one line that
does nothing** (940 nodes read as "none" including the 149 Masteries, which the official export
ships without effects and which cannot be allocated at all).

The two earlier counts in `docs/BACKLOG.md` were swapped and one key was miscounted: the line count
is 935 unconsumed, not 1084; the node count is 786, not 935; and `ATLAS_STATS` has 14 keys, not 15.
Corrected here and in the backlog.

One shape to know before reading the data: `u` on a node is a **count of its own lines**, but on the
149 Mastery nodes it is a **flag** - the official export gives them no lines at all, so they carry
`u: 1` with an empty `l`. They are not part of the 1112 lines, cannot be allocated
(`validAtlasTree`, `src/atlas-graph.js:56`), and their tooltip says the export gives them no effects.
`tools/test-atlas-coverage.mjs` pins that shape, so a regeneration cannot turn it into a fake count.

## The honest split of the 935

The audit sorts every unconsumed line by what it would take to wire it. This is the part the old
backlog line ("1084 unwired, three levers away") got wrong: most of this tree is not waiting for
wiring, it is waiting for content the game does not run.

| Tier | Lines | Nodes | What it would take |
|---|---|---|---|
| A cheap now | 68 | 67 | a new exact rule in `tools/read-atlas-export.mjs` plus a small engine hook |
| B unclassified | 140 | 122 | read the wording; several are multi-line fragments of one sentence |
| C needs content this game does not run | 692 | 605 | a whole league mechanic, or nothing |
| D needs a property the model does not have | 35 | 30 | the object exists, the modifier changes a property of it we do not track |

Tier C by the content it names: Expedition 59, **Threads 56**, Mercenary 49, Conquerors and hexes
47, Ritual 38, Blight 37, Abyss 36, Legion 35, Rogue Exile 34, Tormented Spirits 33, Betrayal 33,
Bestiary 32, Incursion 31, Breach 30, Delve and Sentinel 23, Wildwood and Trial of Ascendancy 22,
Sacred Fauna 13, Divination Cards 12, Apothecary 9, Mirage 8, Maven 8, Explosives 8, Delirium 8,
Synthesis 6, Gold 6, Vendor Refresh 4, gateways 4, Veiled 4, Towers 3, Shaper maps 3, Scrying 1.
"Threads" is its own case: the official Atlas tree spends 56 lines on the map-crafting currency, and
this game has no Atlas crafting at all, so those lines have nothing to multiply. The Orb of Fusing
in the item economy is a different object and must not be substituted.

## The cheapest honest win, measured first

Tier A is **68 lines on 67 nodes**, and 58 of those lines are the same two ideas, both of which the
map model already computes:

| Key to add | Lines | Exact shape | Hook |
|---|---|---|---|
| `mapSupply` | 44 | `X% increased Maps found in your Maps` | `rewardItems()` - the roll that awards a map on a clear |
| `mapTierUp` | 14 | `Tier 1-15 Maps found have X% chance to become 1 tier higher` | one roll when a map is awarded |
| `rarity` | 6 | `Unique Monsters in your Maps have X% increased Item Rarity` | already consumed by `atlasEffects()` |
| `monsterDamage` | 2 | `Monsters in your Maps deal X% more Damage` | already returns a pressure multiplier |
| `monsterLife` | 1 | `Monsters in your Maps have X% more Life` | already returns a life multiplier |
| `magic` | 1 | `Your Maps contain N additional Packs of Magic Monsters` | a count, not a percentage: add before scaling |

`mapSupply` and `mapTierUp` are worth more than their line count suggests, because they act on the
loop that feeds itself: more maps found means more tier clears, and every tier clear is one Atlas
point and one level of character XP. That makes the pacing knob of the 2026-12-07 XP landing
(`MAP_XP_SHARE`, `src/engine.js:856-858`) something the player can spend points on, which is exactly
what the "clear a tier to earn a point" rule needs to feel like a choice instead of a tax.

Two rules for whoever lands this, from the character-loss incident of the same day: nothing in
`validSave` may get stricter, and `state.atlas.allocated` stays a list of node ids - a new stat key
is derived at read time by `atlasTotals()` and must never be written into the save.

## What is deliberately not on this list

Mastery nodes (149) stay unallocatable and stay labelled: the official Atlas export
(`grindinggear/atlastree-export`, linked from the Atlas screen's sources line) carries no Mastery
effects, so there is no wording to wire. Gateway nodes connect orbits and carry no modifiers.
Both are recorded in `tools/gate-gaps.json` as `atlas-mod-wiring`, whose one-line count is the
measured 935. The coverage gate `tools/test-atlas-coverage.mjs` (in `node tools/gates.mjs`) does not
fail on that backlog: it fails on the honesty around it - `u` matching the generator's own rules on
every node, the node's stat bundle being exactly what those rules produce, every declared
`ATLAS_STATS` key being read by `atlasEffects()`, the "Not implemented" label being present wherever
nothing is simulated, and floors at 177 wired lines across 171 nodes with at most 935 unwired, so a
regeneration cannot quietly lose Atlas wiring.
