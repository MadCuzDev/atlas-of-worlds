# Passive stat lines this build cannot simulate

Measured on `master` at `2a8cf6f` + the Batch C landing (2026-12-07) by `tools/passive-line-audit.mjs`,
which walks the shipped tree (`src/passive-tree.js`) and reports only lines the generator left
unmapped. Reproduce every number in this file with:

```bash
node tools/passive-line-audit.mjs --themes    # the table below
node tools/passive-line-audit.mjs             # the biggest wording families
node tools/passive-line-audit.mjs --why "+15% to Maximum Effect of Shock"
node tools/test-passive-coverage.mjs          # the live side of the same count
```

Current state: **1859 of 5227** official stat lines change the character, across **1175 of 2357**
nodes and **282 of 1837** Mastery effects, from **135 generator rules** onto **139 stat keys**.
The other **3368 lines** are not hidden: each one prints a small ✕ mark in the node's tooltip, in
the detail panel and inside the Mastery option buttons, and the node's badge says how much of it is
real ("Partly implemented · 1 of 3 modifiers change your character"). A line is marked only when the
number genuinely never reaches `build()` — `tools/test-passive-coverage.mjs` fails if a key is
generated without a consumer, so the marks cannot drift out of date.

Nothing below was dropped for laziness. Each family needs a mechanic the game does not have, and
inventing a number for it would make the ✕ marks lie.

## Why each family is out of reach

| Unmapped lines | Nodes | Family | What the build would have to grow first |
|---|---|---|---|
| 661 | 440 | Ailments you cause or that sit on an enemy (chance, duration, effect, damage with them) | An ailment state per enemy and on you. DoT *multipliers* are live; what is missing is the ailment itself — what Shock/Iconic/Blind/Immolate actually do, and which enemy has it. |
| 606 | 345 | Weapon class or held item ("with Maces or Sceptres", "while holding a Shield", "Main Hand Weapon") | Items carry no weapon base class and the character has no held-item state (one weapon, off hand, shield). Half of the block lines hide in this family too. |
| 586 | 363 | Long tail with no mechanic at all (per-attribute scaling, `Plague Bearer` value, buff effect) | Mostly small: per-X-attribute scaling only needs the attribute totals the sheet already knows; the rest waits on the systems below. |
| 200 | 131 | Flasks, Charges, Tinctures and other stacked consumables | There are no consumables in the run loop: no flask inventory, no charges, no tincture slots. |
| 194 | 127 | Block, Stun and stagger as events | The fight model never rolls a block, a stun or a stagger, so block recovery and "cannot be Stunned" have nothing to modify. |
| 190 | 146 | Events and recent history ("Recently", "when you Kill", "per Block") | The engine tracks one fact of this kind (`damagedRecently`). Per-kill and per-block grants need a real event timeline. |
| 166 | 74 | Minions, Totems and Constructs beyond their damage (life, count, placement, exploding) | Minions and totems exist only as damage multipliers; there are no counted summoned entities, so their life and count are unrepresentable. |
| 154 | 119 | States on you (Fortified, Onslaught, Rage, Guard, Ward, Low Life) | The character sheet is a steady state; it holds no stance, no Rage pool, no Ward and no low-life threshold. |
| 143 | 108 | Enemy in a state the build does not track (conditions, exposures, "against Enemies that are …") | Enemies have no state at all: no conditions, no exposures, no "is Blinded". |
| 87 | 57 | Curses, Auras and their potency or limits | Nothing is aura'd or cursed — there is no reservation, no aura area, no curse duration. |
| 86 | 80 | Triggered skills, Grants, cooldowns and limited uses | No triggers and no timers. This is why "Cooldown Recovery Rate" and "Skills have X% increased Duration" (≈22 lines) were deliberately left out of the 2026-12-07 batch: `src/engine.js` has no duration or cooldown to scale. |
| 74 | 32 | Traps, Mines and Timers (arming, durability, detonation) | No placed objects; a mine's "each Mine applies …" cannot be counted. |
| 58 | 57 | Reservation and reserved Life/Mana/ES | Mana is one number: there is no reserved/unreserved split to make efficient. |
| 44 | 36 | Support and link structure ("Socketed Gems are Supported by …", links, support quality) | Links reach DPS as a flat term (`src/engine.js`); a named support gem modifying the active gem does not exist yet. |
| 38 | 33 | What is equipped and the mods/sockets/classes on it | The sheet never queries the equipped items' affix list, so "if there are no Life Modifiers on Equipped Body Armour" is unanswerable. |
| 38 | 36 | Targeting: extra Targets, Chains, Projectiles, number of hits, range in metres | Run time is a single clear-time number: no target count, no geometry, no chain length. |
| 29 | 28 | Enemy defence rolls (ignore Enemy Physical Damage Reduction, "Defend with 120% of Armour") | DPS has no enemy armour or evasion term to ignore or pierce. |
| 14 | 14 | Movement, position, facing and light radius | Movement speed already shortens clear time; facing and light radius have no part in the model. |

## The cheapest honest wins left, in order

1. **Weapon base classes.** Give items a base class and add one `classAny()` gate, and the biggest
   family opens up. Re-measured 2026-12-07 over the shipped tree and the shipped rules table
   (`Temp/weapon-class-recheck.mjs`, same enumeration as this file's generator): **462** stat lines
   on **230** nodes name a weapon class (the 606 above also counts "while holding a Shield" and
   "Main Hand Weapon", which need held-item state, not a base class); **404** of them are still
   unmapped, and **160 lines on 114 nodes** need nothing else - strip the class phrase and the rest
   of the wording is already a live rule, so a base-class tag alone switches them on. By class:
   Maces or Sceptres 35, Swords 31, Wands 30, Axes 25, Claws 24, Staves 12, Bows 3. The
   prerequisite is mechanical: `build()` only knows which of the four generic `BASES.weapon`
   prototypes is equipped, so no existing `mod()` key can be scoped to one class.
2. **Per-attribute scaling** ("X% increased Evasion Rating per 10 Intelligence"). `build()` already
   knows every attribute; this is arithmetic, not a new system.
3. **A duration and cooldown number.** Unblocks "Skill Effect Duration" 18, "Stance Skills have +#
   seconds to Cooldown" 10, and the two families dropped from the 2026-12-07 batch.
4. **Reservation bookkeeping** — "Mana Reservation Efficiency of Skills" 19 plus the curse-shaped
   13, once mana has a reserved half.
5. **Ailment state.** The single biggest family (661 lines), and the one that would also make the
   live DoT rules read as part of a system rather than as multipliers hanging in the air.

## What the 2026-12-07 batch did add

41 lines that were marked dead before this landing, from 8 keys: `bowDot` (20), `spellDot` (7),
`fireAttackDot` (5), `retaliationArea` (3), `linkCastSpeed` (2), `markCastSpeed` (2),
`heraldArea` (1), `brandCastSpeed` (1). Each is gated on the active gem's own PoEDB skill-kind tags,
and each is pinned in `tools/test-passive-effects.mjs` by a probe that compares the tagged gem
against an untagged one and requires the untagged one to stay bit-for-bit identical.
