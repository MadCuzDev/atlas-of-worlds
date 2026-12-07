# Atlas modifiers this build cannot simulate

Measured by `tools/atlas-line-audit.mjs` (first on `master` at `e89ba03`, re-measured after the cheap
Atlas batch landed the same day), which walks the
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

**243 of those 1112 lines reach the map model**, through the 18 keys of `ATLAS_STATS`
(`src/atlas-graph.js:1-20`): `strongbox`, `shrine`, `essence`, `essenceMany`, `essenceTier`,
`harvest`, `rarity`, `packSize`, `magic`, `rare`, `mapEffect`, `shrineEffect`, `boxLoot`,
`boxAgain`, plus the four this batch added - `mapSupply`, `mapTierUp`, `monsterLife`,
`monsterDamage`. `atlasTotals()` sums them over the allocated nodes, `atlasEffects()`
(`src/atlas-graph.js:74-100`) turns the sums into the multipliers `encounterData()` and
`rewardItems()` use, `mapMechanics()` (`src/engine.js:201`) turns the chance keys into the number of
Strongboxes, Essences and Shrines standing in a map, and `foundMap()` (`src/engine.js:217`) turns
`mapSupply`/`mapTierUp` into the Map you actually run (see "What the cheap batch landed").
**233 nodes are fully live, 8 partly, 876 change nothing** (940 nodes read as "none" including the
149 Masteries, which the official export ships without effects and which cannot be allocated at all).

The two earlier counts in `docs/BACKLOG.md` were swapped and one key was miscounted: the line count
was 935 unconsumed, not 1084; the node count was 786, not 935; and `ATLAS_STATS` had 14 keys, not 15.
Corrected here and in the backlog; the batch that landed later the same day added four keys, so the
measurement above reads 18.

One shape to know before reading the data: `u` on a node is a **count of its own lines**, but on the
149 Mastery nodes it is a **flag** - the official export gives them no lines at all, so they carry
`u: 1` with an empty `l`. They are not part of the 1112 lines, cannot be allocated
(`validAtlasTree`, `src/atlas-graph.js:56`), and their tooltip says the export gives them no effects.
`tools/test-atlas-coverage.mjs` pins that shape, so a regeneration cannot turn it into a fake count.

## The honest split of the 869

The audit sorts every unconsumed line by what it would take to wire it. This is the part the old
backlog line ("1084 unwired, three levers away") got wrong: most of this tree is not waiting for
wiring, it is waiting for content the game does not run.

| Tier | Lines | Nodes | What it would take |
|---|---|---|---|
| A cheap now | 2 | 2 | a new exact rule in `tools/read-atlas-export.mjs` plus a small engine hook - and both remaining lines are wordings this build refuses to implement, see below |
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

## What the cheap batch landed

Tier A was **68 lines on 67 nodes**, and 58 of those lines were the same two ideas, both of which the
map model already computes:

| Key | Lines | Exact shape | Hook |
|---|---|---|---|
| `mapSupply` | 44 | `X% increased Maps found in your Maps` | `foundMap()` in `start('map')`, `src/engine.js:782` |
| `mapTierUp` | 14 | `Tier 1-15 Maps found have X% chance to become 1 tier higher` | the same roll, held to `tierUnlocked()` |
| `rarity` | 6 | `Unique Monsters in your Maps have X% increased Item Rarity` | already consumed by `atlasEffects()` |
| `monsterDamage` | 1 | `Monsters in your Maps deal X% more Damage` | the pressure multiplier in `encounterData()` |
| `monsterLife` | 1 | `Monsters in your Maps have X% more Life` | the hp multiplier in `encounterData()` |

That is 66 lines, the difference between the 68 the audit called cheap and what the batch wired: the
two remaining lines are wordings this build refuses, below.

`mapSupply` and `mapTierUp` are worth more than their line count suggests, because they act on the
loop that feeds itself: more maps found means more tier clears, and every tier clear is one Atlas
point and one level of character XP. That makes the pacing knob of the 2026-12-07 XP landing
(`MAP_XP_SHARE`, `src/engine.js`) something the player can spend points on, which is exactly
what the "clear a tier to earn a point" rule needs to feel like a choice instead of a tax.

**The hook the wording forced.** This game does not carry Map items: the device commissions a run for
currency (`mapPrice()`), so there is no stack of Maps for "more Maps found" to add to, and inventing
one would be a second map economy. The honest reading of the official sentence is therefore about
that commission: **a Map the Atlas found is a run that charges nothing**, and **a Map found a tier
higher is the same run at the next tier**, gated by `tierUnlocked()` so it can never skip ahead of the
tier you cleared. One roll per run, so a run can never hand out a stack, and a roll that finds
nothing pays the price as before. The Map Device says it in those words, and the Atlas panel names
both hooks, because "Maps found" without that sentence would read like a promise this build does not
keep.

**Two wordings left dead on purpose**, and the coverage gate now pins that rather than letting a
future pass "fix" them by reading them backwards. Both sit on a keystone that is worth taking for the
half it does grant, and both keystones therefore read `Partly implemented · 1 of 2 modifiers change
your Maps`:

- **Wellspring of Creation** (node 2493): `Monsters in your Maps have 50% more Life` is live,
  `Monsters in your Maps deal 25% less Damage` is not. **Dance of Destruction** (node 36386) is the
  mirror: `deal 25% more Damage` is live, `have 25% less Life` is not. `tools/test-atlas-maps.mjs`
  asserts those labels, so a future rule that matched `less` by reusing the `more` rule would fail
  the build instead of quietly giving the player a Map that hits softer than the tooltip claims.
- **Haruspicy** (node 7791): `Your Maps contains 4 additional Packs of Divination-Touched Magic
  Monsters`. The tail of that line does match the shipped `magic` pack-count rule, but the sentence is
  about Divination-Touched packs, content this game does not run, so the rule deliberately does not
  reach it.

The audit still calls two of these three cheap - its candidate table proposes a `monsterDamage` rule
for the less-Damage line and a `magic` rule for the Divination line, and the less-Life line sits in
tier B - because a script cannot know a refusal was a decision. That is what this section and the
label assertions in `tools/test-atlas-maps.mjs` are for.

Two rules for whoever lands the next batch, from the character-loss incident of the same day: nothing
in `validSave` may get stricter, and `state.atlas.allocated` stays a list of node ids - a new stat key
is derived at read time by `atlasTotals()` and must never be written into the save.

## What is deliberately not on this list

Mastery nodes (149) stay unallocatable and stay labelled: the official Atlas export
(`grindinggear/atlastree-export`, linked from the Atlas screen's sources line) carries no Mastery
effects, so there is no wording to wire. Gateway nodes connect orbits and carry no modifiers.
Both are recorded in `tools/gate-gaps.json` as `atlas-mod-wiring`, whose one-line count is the
measured 869. The coverage gate `tools/test-atlas-coverage.mjs` (in `node tools/gates.mjs`) does not
fail on that backlog: it fails on the honesty around it - `u` matching the generator's own rules on
every node, the node's stat bundle being exactly what those rules produce, every declared
`ATLAS_STATS` key being read by `atlasEffects()`, the "Not implemented" label being present wherever
nothing is simulated, and floors at 243 wired lines across 233 fully live nodes with at most 869
unwired, so a regeneration cannot quietly lose Atlas wiring. `tools/test-atlas-maps.mjs` is the other
half: it drives `start('map')` and `encounterData()` and asserts that the four new keys change the
run - a Map the Atlas found charges no currency, a found Map may arrive one tier higher but never past
`tierUnlocked()`, a Map that was not found is paid for as before, and the Monster Life/Damage lines
scale the Map's health and hit in one direction each.
