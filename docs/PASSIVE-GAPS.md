# Passive stat lines this build cannot simulate

Measured on `master` at the weapon-base landing (2026-12-07) by `tools/passive-line-audit.mjs`,
which walks the shipped tree (`src/passive-tree.js`) and reports only lines the generator left
unmapped. Reproduce every number in this file with:

```bash
node tools/passive-line-audit.mjs --themes    # the table below
node tools/passive-line-audit.mjs             # the biggest wording families
node tools/passive-line-audit.mjs --why "+15% to Maximum Effect of Shock"
node tools/test-passive-coverage.mjs          # the live side of the same count
```

Current state: **2114 of 5227** official stat lines change the character, across **1331 of 2357**
nodes and **286 of 1837** Mastery effects, from **144 generator rules** onto **147 stat keys**.
The other **3113 lines** are not hidden: each one prints a small ✕ mark in the node's tooltip, in
the detail panel and inside the Mastery option buttons, and the node's badge says how much of it is
real ("Partly implemented · 1 of 3 modifiers change your character"). A line is marked only when the
number genuinely never reaches `build()` — `tools/test-passive-coverage.mjs` fails if a key is
generated without a consumer, so the marks cannot drift out of date.

Nothing below was dropped for laziness. Each family needs a mechanic the game does not have, and
inventing a number for it would make the ✕ marks lie.

## Why each family is out of reach

| Unmapped lines | Nodes | Family | What the build would have to grow first |
|---|---|---|---|
| 615 | 394 | Ailments you cause or that sit on an enemy (chance, duration, effect, damage with them) | An ailment state per enemy and on you. DoT *multipliers* are live; what is missing is the ailment itself — what Shock/Iconic/Blind/Immolate actually do, and which enemy has it. |
| 586 | 363 | Long tail with no mechanic at all (per-attribute scaling, `Plague Bearer` value, buff effect) | Mostly small: per-X-attribute scaling only needs the attribute totals the sheet already knows; the rest waits on the systems below. |
| 397 | 217 | Weapon class or held item ("with Maces or Sceptres", "while holding a Shield", "Main Hand Weapon") | The class half is wired since the weapon-base landing: every base carries its official class and hand, and 11 stat keys are stored as `[word, amount]` pairs that `build()` pays only while the held base answers the word. What is left names held-item state the sheet does not have — a Shield or Torch in the off hand, main hand against off hand, dual wielding, and Melee Strike Range. |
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

1. **Held-item state.** The weapon-class half of that family is wired (see the last section); what is
   left of it names a state the character sheet does not have: a Shield or Torch in the off hand,
   main hand against off hand, dual wielding, `+0.1 metres to Melee Strike Range`. The equipment
   model already knows one weapon and one off hand item per build, so this is a question of asking
   `build()` what it is holding rather of adding a table — but a real off hand slot would come first.
2. **Per-attribute scaling** ("X% increased Evasion Rating per 10 Intelligence"). `build()` already
   knows every attribute; this is arithmetic, not a new system.
3. **A duration and cooldown number.** Unblocks "Skill Effect Duration" 18, "Stance Skills have +#
   seconds to Cooldown" 10, and the two families dropped from the 2026-12-07 batch.
4. **Reservation bookkeeping** — "Mana Reservation Efficiency of Skills" 19 plus the curse-shaped
   13, once mana has a reserved half.
5. **Ailment state.** The single biggest family (615 lines), and the one that would also make the
   live DoT rules read as part of a system rather than as multipliers hanging in the air.

## What the 2026-12-07 weapon-base landing wired

Every official weapon base is in the build (`src/weapon-bases.js`, 352 rows in 16 classes), and the
base a character holds is now a fact the model reads. 9 generator rules were added and 3 replaced:
the two-handed-only keys `twoHandPhys`, `twoHandHit` and `twoHandSpeed` became `weaponPhys`,
`weaponHits` and `weaponSpeed`, so a bonus that says "with Two Handed Melee Weapons" still pays a
two-handed base and now refuses a one-handed one. The keys that name a weapon type store a list of
`[word, amount]` pairs and `build()` sums only the pairs the held base answers:
`weaponPhys`, `weaponSpeed`, `weaponCrit`, `weaponMulti`, `weaponAccuracy`, `weaponElemental`,
`weaponHits` (the "…Attacks deal N% increased Damage with Hits and Ailments" form), `wieldSpell`,
`wieldCrit`, `wieldMulti`, `wieldDamage`. The words are the official ones, and they are the reason
two spellings stay apart: a Warstaff is never a Staff, a Rune Dagger is a Dagger, a Thrusting One
Hand Sword is a Sword, and a Bow is not a melee weapon at all.

That moved **255 stat lines**, **156 nodes** and **4 Mastery effects** from dead to live
(1859 → 2114 lines, 1175 → 1331 nodes, 282 → 286 Mastery). Proof shape: `tools/test-passive-effects.mjs`
section 11 arms the same character, the same gem and the same one extra passive under a base that
answers the word and a base that does not, and the arm that does not answer must stay bit-identical.
"16% increased Physical Damage with Maces or Sceptres" takes a Driftwood Club from 3741.195 to
4178.123 DPS and leaves a Corroded Blade at exactly 3781.1650998528003; "20% increased Spell Damage
while wielding a Staff" pays a Gnarled Branch and not an Iron Staff; "12% increased Accuracy Rating
with Two Handed Melee Weapons" pays a Corroded Blade and not a Glass Shank. The two old melee keys
were armed the same way against a Short Bow, and a Bow now refuses them because it is not a melee
weapon — which is the one part of this landing that moves an existing character's numbers in the
honest direction.

One wording form was refused on purpose and still prints its ✕ mark: "Claw Attacks deal N% increased
Damage with Ailments" without the "Hits and" half. This build has no ailment damage stream, so
crediting it to hits would invent damage of a type the model never deals. `tools/test-weapon-bases.mjs`
fails if the tree pays a word that no shipped base can answer, or if a base answers a word no
official line in the tree uses, so the pairing cannot rot.

## What the 2026-12-07 batch did add

41 lines that were marked dead before this landing, from 8 keys: `bowDot` (20), `spellDot` (7),
`fireAttackDot` (5), `retaliationArea` (3), `linkCastSpeed` (2), `markCastSpeed` (2),
`heraldArea` (1), `brandCastSpeed` (1). Each is gated on the active gem's own PoEDB skill-kind tags,
and each is pinned in `tools/test-passive-effects.mjs` by a probe that compares the tagged gem
against an untagged one and requires the untagged one to stay bit-for-bit identical.
