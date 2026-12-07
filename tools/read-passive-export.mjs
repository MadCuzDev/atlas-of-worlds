import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Usage: node tools/read-passive-export.mjs [path/to/skilltree-export/data.json]
// Reads an official GGG passive tree export (data.json from grindinggear/skilltree-export)
// and rewrites src/passive-reference.js (simulator values, share-code metadata) and
// src/passive-tree.js (the full playable graph: layout, connections, stats, masteries).
// Defaults to the data.json checked into this repository.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const input = process.argv[2] || path.join(root, 'data.json');
const raw = readFileSync(input, 'utf8').replace(/\r\n/g, '\n');
const source = JSON.parse(raw);
const hash = createHash('sha256').update(raw).digest('hex');
if (source.tree !== 'Default' || !Array.isArray(source.classes) || !source.nodes || !source.groups || !source.constants) {
  throw new Error('Expected the standard Path of Exile passive tree export.');
}
const { skillsPerOrbit, orbitRadii } = source.constants;
if (!Array.isArray(skillsPerOrbit) || !Array.isArray(orbitRadii) || skillsPerOrbit.length !== orbitRadii.length) {
  throw new Error('Export is missing orbit constants.');
}

// Node positions come from group centres plus per-orbit angle tables, the same
// reconstruction Path of Building uses in PassiveTree.lua (CalcOrbitAngles).
function orbitAngles(count) {
  if (count === 16) return [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
  if (count === 40) return [0, 10, 20, 30, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 135, 140, 150, 160, 170, 180, 190, 200, 210, 220, 225, 230, 240, 250, 260, 270, 280, 290, 300, 310, 315, 320, 330, 340, 350];
  return Array.from({ length: count }, (_, i) => 360 * i / count);
}
const angleTables = skillsPerOrbit.map(orbitAngles);

const nodesById = new Map();
for (const node of Object.values(source.nodes)) {
  if (Number.isInteger(node.skill)) nodesById.set(node.skill, node);
}
// Ascendancy nodes, blighted tree variants, multiple-choice ascendancy options and
// proxy nodes (which only exist to route connections between groups) stay out of
// the playable graph. Mastery effect IDs are not excluded: the export reuses the
// skill IDs of ordinary nodes, and every effect carries its own inline stats.
// This filter is also what keeps the ascendancy keystones (Thaumophage, Sanguimancy,
// Cannibalistic Rite, Champion of Devotion, ...) out of the shipped tree, so a stat
// wording that only appears on one of them can never be reached by a character here -
// the coverage gate proves it by failing any rule whose wordings all live on excluded
// nodes. Ascendancies are a separate feature; until the game has them, their wordings
// are deliberately unmapped rather than half-implemented.
const mainNodes = [...nodesById.values()].filter(node =>
  node.group !== undefined && source.groups[node.group] && !node.ascendancyName && !node.isBlighted &&
  !node.isProxy && !node.isMultipleChoiceOption
);

function position(node) {
  const group = source.groups[node.group];
  const angle = angleTables[node.orbit][node.orbitIndex];
  if (angle === undefined) throw new Error('Missing orbit angle for node ' + node.skill);
  const radians = angle * Math.PI / 180;
  const radius = orbitRadii[node.orbit];
  return [group.x + Math.sin(radians) * radius, group.y - Math.cos(radians) * radius];
}

// Simulator stat rules: every key here is consumed by build() in src/engine.js.
const rules = [
  [/^\+(\d+) to (Strength|Dexterity|Intelligence)(?: and (Strength|Dexterity|Intelligence))?$/, 'attributes'],
  [/^\+(\d+) to Strength, Dexterity and Intelligence$/, 'allAttributes'],
  [/^\+(\d+) to maximum Life$/, 'life'],
  [/^(\d+)% increased maximum Life$/, 'lifePct'],
  [/^Regenerate (\d+(?:\.\d+)?)% of Life per second$/, 'regen'],
  [/^Regenerate (\d+(?:\.\d+)?)% of Energy Shield per second$/, 'esRegen'],
  [/^(\d+)% increased Physical Damage$/, 'damage'],
  [/^(\d+)% increased Damage$/, 'globalDamage'],
  [/^(\d+)% increased Global Damage$/, 'globalDamage'],
  [/^(\d+)% increased Melee Physical Damage$/, 'meleeDamage'],
  [/^(\d+)% increased Attack Speed$/, 'speed'],
  [/^(\d+)% increased Critical Strike Chance$/, 'crit'],
  [/^(\d+)% increased Global Critical Strike Chance$/, 'crit'],
  [/^\+(\d+)% to (?:Global )?Critical Strike Multiplier$/, 'multi'],
  // Mana, cast speed, area, movement and the damage-type families. Each key here
  // is consumed by build() in src/engine.js and labelled in PASSIVE_STATS.
  [/^(\d+)% increased maximum Mana$/, 'manaPct'],
  [/^\+(\d+) to maximum Mana$/, 'manaFlat'],
  [/^(\d+)% increased Mana Regeneration Rate$/, 'manaRegen'],
  [/^Gain (\d+) Mana per Enemy Hit with Attacks$/, 'manaPerHit'],
  [/^(\d+)% increased Mana Cost Efficiency$/, 'manaCostEff'],
  [/^(\d+)% increased Mana Cost Efficiency of Spells$/, 'manaCostEffSpells'],
  [/^(\d+)% of Attack Damage Leeched as Mana$/, 'manaLeech'],
  [/^(\d+)% increased Attack and Cast Speed$/, 'bothSpeed'],
  [/^(\d+)% increased Cast Speed$/, 'castSpeed'],
  [/^(\d+)% increased Area of Effect$/, 'areaOfEffect'],
  [/^Spell Skills have (\d+)% increased Area of Effect$/, 'aoeSpell'],
  [/^Melee Skills have (\d+)% increased Area of Effect$/, 'aoeMelee'],
  [/^(\d+)% increased Movement Speed$/, 'movementSpeed'],
  [/^(\d+)% increased Spell Damage$/, 'spellDamage'],
  [/^(\d+)% increased Attack Damage$/, 'attackDamage'],
  [/^(\d+)% increased Melee Damage$/, 'meleeDamageAll'],
  [/^(\d+)% increased Elemental Damage$/, 'elementalDamage'],
  [/^(\d+)% increased Elemental Damage with Attack Skills$/, 'elementalAttack'],
  [/^(\d+)% increased (Fire|Cold|Lightning) Damage with Attack Skills$/, 'typedAttack'],
  [/^(\d+)% increased (Fire|Cold|Lightning|Chaos) Damage$/, 'typedDamage'],
  [/^(\d+)% increased Attack Physical Damage$/, 'damage'],
  [/^(\d+)% increased Projectile Damage$/, 'projectileDamage'],
  [/^(\d+)% increased Spell Critical Strike Chance$/, 'spellCrit'],
  [/^(\d+)% increased Critical Strike Chance for Attacks$/, 'attackCrit'],
  [/^\+(\d+)% to Critical Strike Multiplier for Spell Damage$/, 'spellMulti'],
  [/^\+(\d+)% to Melee Critical Strike Multiplier$/, 'meleeMulti'],
  [/^\+(\d+)% to Chaos Resistance$/, 'chaosRes'],
  [/^(\d+)% of Attack Damage Leeched as Life$/, 'leech'],
  [/^(\d+)% increased total Recovery per second from Life Leech$/, 'leechEffect'],
  [/^(\d+)% of Damage taken Recouped as Life$/, 'recoup'],
  // Mastery families whose condition build() already models: the per-enemy close-range
  // attack-speed assumption, and unconditional crit extra damage reduction.
  [/^(\d+)% increased Attack Speed per Enemy in Close Range$/, 'closeAttackSpeed'],
  [/^You take (\d+)% reduced Extra Damage from Critical Strikes$/, 'extraCritReduction'],
  [/^Regenerate (\d+) Mana per second$/, 'manaRegenFlat'],
  [/^(\d+)% of Damage taken Recouped as Mana$/, 'manaRecoup'],
  // The panel the wording names is part of the rule, not a wildcard: passiveTotals counts Masteries
  // by their node name, and a threshold for another panel would need its own bonus. The coverage
  // gate fails if the export ships one, so a new panel's threshold stays honestly unimplemented
  // until it is added there.
  [/^(\d+)% more Maximum Life if you have at least (\d+) Life Masteries allocated$/, 'lifePerAllocated'],
  [/^You count as on Full Life while at (\d+)% of maximum Life or above$/, 'fullLifeThreshold'],
  [/^Skills Cost Life instead of (\d+)% of Mana Cost$/, 'costLifePercent'],
  [/^Attack Skills Cost Life instead of (\d+)% of Mana Cost$/, 'costLifePercentAttack'],
  [/^(\d+)% of Leech is Instant$/, 'instantLeech'],
  [/^(\d+)% increased (?:Armour and Evasion Rating|Evasion Rating and Armour) while Leeching$/, 'armourWhileLeeching'],
  [/^(\d+)% increased Maximum total Life, Mana and Energy Shield Recovery per second from Leech$/, 'leechEffect'],
  [/^(\d+)% increased total Recovery per second from Life, Mana, or Energy Shield Leech$/, 'leechEffect'],
  [/^\+(\d+)% to all maximum Elemental Resistances if you have Reserved Life and Mana$/, 'maxRes'],
  [/^(\d+)% of (Physical|Fire|Cold|Lightning|Chaos) Damage Converted to (Physical|Fire|Cold|Lightning|Chaos) Damage$/, 'conversion'],
  [/^(\d+)% increased (?:Evasion Rating and Armour|Armour and Evasion Rating)$/, 'armourEvasion'],
  [/^(\d+)% increased Armour$/, 'armour'],
  [/^\+(\d+) to Armour$/, 'armourFlat'],
  [/^(\d+)% increased Evasion Rating$/, 'evasion'],
  [/^(\d+)% increased maximum Energy Shield$/, 'es'],
  [/^\+(\d+) to maximum Energy Shield$/, 'esFlat'],
  [/^(\d+)% increased Energy Shield Recharge Rate$/, 'esRecharge'],
  [/^(\d+)% faster start of Energy Shield Recharge$/, 'esRechargeDelay'],
  [/^\+(\d+)% to all Elemental Resistances$/, 'resist'],
  [/^\+(\d+)% to (Fire|Cold|Lightning) Resistance$/, 'elementResistance'],
  [/^\+(\d+)% to maximum (Fire|Cold|Lightning) Resistance$/, 'elementCap'],
  [/^\+(\d+)% to all maximum Elemental Resistances$/, 'maxRes'],
  [/^\+(\d+) to Accuracy Rating$/, 'accuracy'],
  [/^(\d+)% increased Accuracy Rating$/, 'accuracyPct'],
  [/^\+(\d+)% chance to Suppress Spell Damage$/, 'suppress'],
  [/^\+(\d+)% chance to Suppress Spell Damage while on Full Life$/, 'fullLifeSuppress'],
  [/^(\d+)% of Physical Attack Damage Leeched as Life$/, 'leech'],
  [/^(\d+)% chance to Avoid being Stunned$/, 'avoidStun'],
  [/^(\d+)% increased Stun Threshold$/, 'stunThreshold'],
  [/^Ignore all Movement Penalties from Armour$/, 'ignoreArmourMovement'],
  // Accuracy that follows another stat, and the gear-derived families. The export names the
  // source in the line, so the value is a per-unit bonus or a percentage of one piece of
  // equipment, and build() multiplies it by the thing the line names.
  [/^Gain Accuracy Rating equal to your Intelligence$/, 'intAccuracy'],
  [/^Dexterity's Accuracy Bonus instead grants \+(\d+) to Accuracy Rating per Dexterity$/, 'dexAccuracy'],
  [/^-?(\d+) to Accuracy Rating per Level$/, 'accuracyLevel'],
  [/^(\d+)% more Accuracy Rating against Unique Enemies$/, 'uniqueAccuracy'],
  [/^\+(\d+)% to Critical Strike Multiplier against Unique Enemies$/, 'uniqueMulti'],
  [/^(\d+)% increased Energy Shield from Equipped Helmet$/, 'helmetES'],
  [/^(\d+)% increased Armour from Equipped Boots and Gloves$/, 'bootsGlovesArmour'],
  // Conditionals whose condition the model pays at a documented uptime: Full Energy Shield,
  // Full Life and the Recently windows. Each uptime is a named constant in build().
  [/^(\d+)% less Physical Damage Taken while on Full Energy Shield$/, 'fullEsPhys'],
  [/^(\d+)% increased Damage while on Full Energy Shield$/, 'fullEsDamage'],
  [/^\+(\d+)% chance to Suppress Spell Damage while on Full Energy Shield$/, 'fullEsSuppress'],
  [/^(\d+)% increased Attack Speed when on Full Life$/, 'fullLifeSpeed'],
  [/^(\d+)% increased Movement Speed if you haven't taken Damage Recently$/, 'undamagedMovement'],
  [/^(\d+)% increased Evasion Rating if you have been Hit Recently$/, 'hitRecentlyEvasion'],
  // Skill-kind wordings. build() credits these only when the active gem actually carries the
  // PoEDB skill tag the wording names, the same rule the Projectile and AoE credits follow;
  // the model simulates the skill's own output rather than a separate minion, Totem or Trap
  // entity, so the multiplier lands on the tagged gem's damage stream.
  [/^Minions deal (\d+)% increased Damage$/, 'minionDamage'],
  [/^Minions have (\d+)% increased (?:Attack Speed|Cast Speed|Attack and Cast Speed)$/, 'minionSpeed'],
  [/^Minions have (\d+)% increased Critical Strike Chance$/, 'minionCrit'],
  [/^Minions have (\d+)% increased Area of Effect$/, 'minionArea'],
  [/^(\d+)% increased Totem Damage$/, 'totemDamage'],
  [/^Attacks used by Totems have (\d+)% increased Attack Speed$/, 'totemAttackSpeed'],
  [/^Spells Cast by Totems have (\d+)% increased Cast Speed$/, 'totemCastSpeed'],
  [/^(\d+)% increased Critical Strike Chance with Totem Skills$/, 'totemCrit'],
  [/^\+(\d+)% to Critical Strike Multiplier with Totem Skills$/, 'totemMulti'],
  [/^(\d+)% increased Trap Damage$/, 'trapDamage'],
  [/^(\d+)% increased Mine Damage$/, 'mineDamage'],
  [/^(\d+)% increased (?:Critical Strike Chance with Traps|Trap Critical Strike Chance)$/, 'trapCrit'],
  [/^(\d+)% increased Critical Strike Chance with Mines$/, 'mineCrit'],
  [/^\+(\d+)% to Critical Strike Multiplier with Traps$/, 'trapMulti'],
  [/^\+(\d+)% to Critical Strike Multiplier with Mines$/, 'mineMulti'],
  [/^(\d+)% increased Trap Throwing Speed$/, 'trapSpeed'],
  [/^(\d+)% increased Mine Throwing Speed$/, 'mineSpeed'],
  [/^(\d+)% increased Area of Effect of Aura Skills$/, 'auraArea'],
  [/^(\d+)% increased Area of Effect of (?:Hex|Curse) Skills$/, 'curseArea'],
  [/^Warcry Skills have (\d+)% increased Area of Effect$/, 'warcryArea'],
  [/^Curse Skills have (\d+)% increased Cast Speed$/, 'curseSpeed'],
  [/^Retaliation Skills deal (\d+)% increased Damage$/, 'retaliationDamage'],
  [/^Retaliation Skills have (\d+)% increased Speed$/, 'retaliationSpeed'],
  [/^(\d+)% increased Warcry Speed$/, 'warcrySpeed'],
  [/^(\d+)% increased Damage with Bows$/, 'bowDamage'],
  [/^(\d+)% increased Attack Speed with Bows$/, 'bowSpeed'],
  [/^(\d+)% increased Critical Strike Chance with Bows$/, 'bowCrit'],
  [/^\+(\d+)% to Critical Strike Multiplier with Bows$/, 'bowMulti'],
  [/^(\d+)% increased Accuracy Rating with Bows$/, 'bowAccuracy'],
  // Weapon-type wordings - "with Swords", "Mace or Sceptre Attacks deal...", "while wielding a
  // Staff". They are keyed by WHAT the character holds, so they join the one mechanism this build
  // already uses for a value that carries its own condition: the stat is stored as a list of
  // [word, number] pairs (like conversion stores its triples) and build() sums only the pairs whose
  // word the equipped weapon's base satisfies. A Bow base therefore never pays a "with Swords"
  // bonus and a one-handed base never pays a "with Two Handed Melee Weapons" one.
  // The words below are exactly the ones the shipped export uses, measured with
  // tools/test-weapon-bases.mjs, which also fails if a pair names a word no shipped base can hold.
  // The Bows wordings that already have their own keys above are deliberately not repeated here.
  [/^(\d+)% increased Physical Damage with (Bows|Axes|Claws|Daggers|Wands|Swords|Maces or Sceptres|Staves|One Handed Melee Weapons|Two Handed Melee Weapons)$/, 'weaponPhys'],
  [/^(\d+)% increased Attack Speed with (Axes|Claws|Daggers|Wands|Swords|Maces or Sceptres|Staves|One Handed Melee Weapons|Two Handed Melee Weapons)$/, 'weaponSpeed'],
  [/^(\d+)% increased Critical Strike Chance with (Axes|Claws|Daggers|Wands|Swords|Staves|Maces or Sceptres|Two Handed Melee Weapons)$/, 'weaponCrit'],
  [/^([-+]?\d+)% to Critical Strike Multiplier with (Axes|Claws|Daggers|Wands|Swords|Staves|Maces or Sceptres|Two Handed Melee Weapons)$/, 'weaponMulti'],
  [/^(\d+)% increased Accuracy Rating with (Axes|Claws|Daggers|Wands|Swords|Staves|Maces or Sceptres|One Handed Melee Weapons|Two Handed Melee Weapons)$/, 'weaponAccuracy'],
  [/^(\d+)% increased Elemental Damage with (Wands|Staves|Maces or Sceptres)$/, 'weaponElemental'],
  // "<Family> Attacks deal N% increased Damage with Hits and Ailments" lands on the attack-wide
  // increase, the way the two-handed wording always has here: the model has no Ailment stream, so
  // the Hits half is what it can pay. The same wording WITHOUT the Hits half ("...deal N%
  // increased Damage with Ailments") stays unmapped on purpose - crediting it to hits would
  // invent damage of a type the model never deals.
  [/^(Claw|Dagger|Wand|Sword|Axe|Staff|Mace or Sceptre) Attacks deal (\d+)% increased Damage with Hits and Ailments$/, 'weaponHits'],
  [/^Attacks with (One Handed Melee Weapons|Two Handed Melee Weapons) deal (\d+)% increased Damage with Hits and Ailments$/, 'weaponHits'],
  // "while wielding a <type>" is the wider form: it also covers spells and defences, so it gets its
  // own keys rather than hiding behind the attack-only ones.
  [/^(\d+)% increased Spell Damage while wielding a Staff$/, 'wieldSpell'],
  [/^(\d+)% increased Critical Strike Chance while wielding a Staff$/, 'wieldCrit'],
  [/^([-+]?\d+)% to Critical Strike Multiplier while wielding a Staff$/, 'wieldMulti'],
  [/^(\d+)% increased Damage while wielding a Wand$/, 'wieldDamage'],
  // Damage over Time wordings land on the perSecond half of the typed buckets, where each gem's
  // own sustained damage sits; the per-hit half never sees them. Multipliers scoped to an
  // ailment, a Charge or another untracked condition ("for Poison", "per Frenzy Power Charge")
  // stay unmapped, because the model tracks none of those.
  [/^\+(\d+)% to (?:Global )?Damage over Time Multiplier$/, 'dotGlobal'],
  [/^(\d+)% increased Damage [Oo]ver [Tt]ime$/, 'dotIncrease'],
  [/^\+(\d+)% to (Physical|Fire|Cold|Lightning|Chaos) Damage over Time Multiplier$/, 'typedDot'],
  // DoT and speed wordings that also name a skill kind ride the same two gates at once: the
  // element's perSecond stream and the PoEDB tag of the active gem. "with Bow Skills" is paid
  // only to a Bow-tagged gem, "with Attack Skills" only to a gem that attacks, so a Bow DoT
  // multiplier stays exactly inert on a Chaos spell and vice versa.
  [/^(\d+)% increased Damage [Oo]ver [Tt]ime with Bow Skills$/, 'bowDot'],
  [/^(\d+)% increased Damage [Oo]ver [Tt]ime with Spell Skills$/, 'spellDot'],
  [/^\+(\d+)% to Damage [Oo]ver [Tt]ime Multiplier with Spell Skills$/, 'spellDot'],
  [/^\+(\d+)% to (Physical|Fire|Cold|Lightning|Chaos) Damage [Oo]ver [Tt]ime Multiplier with Attack Skills$/, 'typedAttackDot'],
  [/^Retaliation Skills have (\d+)% increased Area of Effect$/, 'retaliationArea'],
  [/^Herald Skills have (\d+)% increased Area of Effect$/, 'heraldArea'],
  [/^Link Skills have (\d+)% increased Cast Speed$/, 'linkCastSpeed'],
  [/^Mark Skills have (\d+)% increased Cast Speed$/, 'markCastSpeed'],
  [/^(\d+)% increased Cast Speed with Brand Skills$/, 'brandCastSpeed']
];
// The keys whose value is a list of [weapon word, number] pairs rather than a plain number, and the
// one place that turns poedb/GGG phrasing ("Staves", "Maces or Sceptres") into the canonical word
// src/engine.js matches a held base against. An unmapped word throws: a wording in a future export
// that names a weapon class this build cannot hold has to be noticed, not silently ignored.
const weaponWordKeys = ['weaponPhys', 'weaponSpeed', 'weaponCrit', 'weaponMulti', 'weaponAccuracy',
  'weaponElemental', 'weaponHits', 'wieldSpell', 'wieldCrit', 'wieldMulti', 'wieldDamage'];
// The "while wielding a <type>" rules spell the type out in the pattern, so their word is known
// here instead of captured from the text.
const weaponWordFixed = { wieldSpell: 'Staff', wieldCrit: 'Staff', wieldMulti: 'Staff',
  wieldDamage: 'Wand' };
const WEAPON_WORD_NAMES = {
  Bows: 'Bow', Axes: 'Axe', Claws: 'Claw', Daggers: 'Dagger', Wands: 'Wand', Swords: 'Sword',
  Maces: 'Mace', Staves: 'Staff', Claw: 'Claw', Dagger: 'Dagger', Wand: 'Wand', Sword: 'Sword',
  Axe: 'Axe', Staff: 'Staff',
  'Maces or Sceptres': ['Mace', 'Sceptre'], 'Mace or Sceptre': ['Mace', 'Sceptre'],
  'One Handed Melee Weapons': 'One Handed Melee Weapon',
  'Two Handed Melee Weapons': 'Two Handed Melee Weapon'
};
function weaponWordsOf(word) {
  const name = WEAPON_WORD_NAMES[word];
  if (!name) throw new Error('weapon wording names an unmapped weapon class: ' + word);
  return Array.isArray(name) ? name : [name];
}
function simulatorStats(lines) {
  const stats = {};
  // One flag per stat line: 1 when a rule implements it, 0 when the line does nothing to the
  // character. The Passive UI draws a small marker on every 0 so the honest answer to "does
  // this stat do anything?" sits on the line itself, not just on the node badge.
  const flags = [];
  let mapped = 0;
  for (const line of lines) {
    let implemented = false;
    for (const [pattern, key] of rules) {
      const match = line.match(pattern);
      if (!match) continue;
      const [, value, first, second] = match;
      if (key === 'attributes') {
        for (const attr of [first, second].filter(Boolean)) stats[attr.slice(0, 3).toLowerCase()] = Number(value);
      } else if (key === 'allAttributes') {
        for (const attr of ['str', 'dex', 'int']) stats[attr] = Number(value);
      } else if (key === 'armourEvasion') {
        stats.armour = Number(value);
        stats.evasion = Number(value);
      } else if (key === 'bothSpeed') {
        stats.speed = Number(value);
        stats.castSpeed = Number(value);
      } else if (key === 'typedDamage' || key === 'typedAttack') {
        stats[first.toLowerCase() + (key === 'typedDamage' ? 'Damage' : 'Attack')] = Number(value);
      } else if (key === 'elementCap' || key === 'elementResistance') {
        stats[first.toLowerCase() + (key === 'elementCap' ? 'Cap' : 'Res')] = Number(value);
      } else if (key === 'conversion') {
        stats.conversion = (stats.conversion || []).concat([[first.toLowerCase(), second.toLowerCase(), Number(value)]]);
      } else if (key === 'lifePerAllocated') {
        stats.lifePerAllocated = Number(value);
        stats.lifePerAllocatedCount = Number(first);
      } else if (key === 'accuracyLevel') {
        // "-2 to Accuracy Rating per Level" is a penalty, so the sign in the text is kept.
        stats.accuracyLevel = line.trimStart().startsWith('-') ? -Number(value) : Number(value);
      } else if (key === 'typedDot' || key === 'typedAttackDot') {
        // "with Attack Skills" keeps its own suffix so the engine can gate it on the gem type
        // as well as the element.
        stats[first.toLowerCase() + (key === 'typedDot' ? 'Dot' : 'AttackDot')] = Number(value);
      } else if (weaponWordKeys.includes(key)) {
        // A weapon-type wording carries the word it names, so one key holds a list of
        // [word, number] pairs and build() only pays the pairs the held base satisfies.
        // The "<Family> Attacks deal" form names its word first, every other form names it last,
        // so the capture order is decided by which half is a number - "+25" counts, "Claws" does
        // not, and the sign of a penalty has to survive the trip.
        const [word, amount] = weaponWordFixed[key] ? [weaponWordFixed[key], value] :
         (/^[-+]?\d/.test(value) ? [first, value] : [value, first]);
        stats[key] = (stats[key] || []).concat(weaponWordsOf(word).map(name => [name, Number(amount)]));
      } else {
        stats[key] = value === undefined ? 1 : Number(value);
      }
      mapped++;
      implemented = true;
      break;
    }
    flags.push(implemented ? '1' : '0');
  }
  return { stats, mapped, flags: flags.join('') };
}
function statLines(node) {
  return (node.stats || []).flatMap(line => String(line).split('\n').map(text => text.trim()).filter(Boolean));
}

// Class metadata for the simulator and the PoB share-code matching.
const classes = Object.fromEntries(source.classes.map(({ name, base_str: str, base_dex: dex, base_int: int }) => {
  if (typeof name !== 'string' || ![str, dex, int].every(n => Number.isInteger(n) && n >= 0)) {
    throw new Error('Invalid base attributes for ' + name);
  }
  return [name.toLowerCase(), { str, dex, int }];
}));
const classNames = ['scion', 'marauder', 'ranger', 'witch', 'duelist', 'templar', 'shadow'];
if (Object.keys(classes).length !== classNames.length || !classNames.every(name => Object.hasOwn(classes, name))) {
  throw new Error('Expected the seven standard classes in the export.');
}
const classOrder = source.classes.map(characterClass => characterClass.name.toLowerCase());
const startNodes = classOrder.map((_, index) => {
  const matches = mainNodes.filter(node => node.classStartIndex === index);
  if (matches.length !== 1) throw new Error('Expected one official starting node for class index ' + index);
  return matches[0];
});

// Values the engine applies for the keystones it simulates.
function keystoneLines(name) {
  const matches = mainNodes.filter(node => node.name === name && node.isKeystone);
  if (matches.length !== 1) throw new Error('Expected exactly one standard keystone named ' + name);
  return statLines(matches[0]);
}
// Worded multipliers, so a keystone that says "is doubled" is still read from the export.
const multiplierWords = { doubled: 2, tripled: 3 };
const keystoneRules = {
  preciseDamage: ['Precise Technique', /^(\d+)% more Attack Damage if Accuracy Rating is higher than Maximum Life$/],
  bloodLife: ['Blood Magic', /^(\d+)% more maximum Life$/],
  acrobaticsConversion: ['Acrobatics', /at (\d+)% of their value$/],
  acrobaticsCap: ['Acrobatics', /^Maximum Chance to Dodge Spell Hits is (\d+)%$/],
  magebaneDexterity: ['Magebane', /per (\d+) Dexterity$/],
  eternalRegenLess: ['Eternal Youth', /^(\d+)% less Life Regeneration Rate$/],
  eternalLeechLess: ['Eternal Youth', /^(\d+)% less maximum Total Life Recovery per Second from Leech$/],
  reaverLeechCapMult: ['Ghost Reaver', /Maximum total Energy Shield Recovery per second from Leech is (doubled|tripled)$/, multiplierWords]
};
const keystoneValues = Object.fromEntries(Object.entries(keystoneRules).map(([key, [name, pattern, words]]) => {
  const match = keystoneLines(name).map(line => line.match(pattern)).find(Boolean);
  const value = match ? (words ? words[match[1]] : Number(match[1])) : 0;
  if (!(value > 0)) throw new Error('Missing supported keystone effect for ' + name);
  return [key, value];
}));

// Engine-simulated keystones, identified by the short ids src/engine.js checks.
const simulatedKeystones = {
  'Chaos Inoculation': 'ci',
  'Acrobatics': 'acrobatics',
  'Precise Technique': 'precise',
  'Iron Reflexes': 'iron',
  'Blood Magic': 'blood',
  'Resolute Technique': 'resolute',
  'Zealot\'s Oath': 'zealot',
  'Magebane': 'magebane',
  'Unwavering Stance': 'unwavering',
  'Eternal Youth': 'eternal',
  'Ghost Reaver': 'reaver'
};
const keystoneDescriptions = {
  ci: 'Maximum Life becomes 1. You are immune to Chaos Damage.',
  acrobatics: 'Spell Suppression becomes Spell Dodge at ' + keystoneValues.acrobaticsConversion + '% of its value, capped at ' + keystoneValues.acrobaticsCap + '%.',
  precise: keystoneValues.preciseDamage + '% more Attack Damage if Accuracy Rating exceeds maximum Life. You cannot critically strike.',
  iron: 'Convert Evasion Rating to Armour. Dexterity stops increasing Evasion Rating.',
  blood: keystoneValues.bloodLife + '% more maximum Life. Skills use Life in place of Mana.',
  resolute: 'Your attacks cannot be evaded. You cannot critically strike.',
  zealot: 'Life Regeneration applies to Energy Shield.',
  magebane: 'Dexterity grants no Evasion Rating bonus. Gain 1% chance to Suppress Spell Damage per ' + keystoneValues.magebaneDexterity + ' Dexterity.',
  unwavering: 'You cannot evade enemy attacks or be stunned.',
  eternal: 'Energy Shield Recharge instead recharges Life. Life regenerates ' + keystoneValues.eternalRegenLess +
   '% slower and the Life recovery limit from Leech is ' + keystoneValues.eternalLeechLess + '% lower.',
  reaver: 'Leech recovers Energy Shield instead of Life, at ' + keystoneValues.reaverLeechCapMult +
   '× the usual Energy Shield limit. Your Energy Shield cannot Recharge.'
};
for (const name of Object.keys(simulatedKeystones)) keystoneLines(name);

// Board scaling: orbit units to board pixels, centred on the class starts.
// 0.5 matches the official 0.5 zoom level, whose sprite sheets are checked
// into assets/tree, so node art renders at its native exported size.
const SCALE = 0.5;
const unitPositions = new Map();
for (const node of mainNodes) unitPositions.set(node.skill, position(node));
let minX = source.min_x, minY = source.min_y, maxX = source.max_x, maxY = source.max_y;
if (![minX, minY, maxX, maxY].every(Number.isFinite)) {
  minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
  for (const [x, y] of unitPositions.values()) {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
}
const px = ([x, y]) => [Math.round((x - minX) * SCALE), Math.round((y - minY) * SCALE)];
const board = { width: Math.ceil((maxX - minX) * SCALE), height: Math.ceil((maxY - minY) * SCALE) };

const classColors = {
  witch: 'int', shadow: 'dexint', ranger: 'dex', duelist: 'strdex',
  marauder: 'str', templar: 'strint', scion: 'scion'
};
const startPositions = startNodes.map(node => px(unitPositions.get(node.skill)));
function nearestClass([x, y]) {
  let best = null, bestDistance = Infinity;
  startNodes.forEach((node, index) => {
    const dx = startPositions[index][0] - x, dy = startPositions[index][1] - y;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) { bestDistance = distance; best = classOrder[index]; }
  });
  return best;
}

const kindOf = node =>
  node.classStartIndex !== undefined ? 'start' :
  node.isJewelSocket ? 'socket' :
  node.isMastery ? 'mastery' :
  node.isKeystone ? 'keystone' :
  node.isNotable ? 'notable' : 'small';

const outNodes = {};
for (const node of mainNodes) {
  const [x, y] = px(unitPositions.get(node.skill));
  const kind = kindOf(node);
  const cls = nearestClass([x, y]);
  const entry = { k: kind, n: node.name, x, y, c: classColors[cls] };
  if (kind === 'start') entry.cls = classOrder[node.classStartIndex];
  if (node.icon) entry.i = node.icon;
  if (node.isMastery && node.inactiveIcon) entry.q = node.inactiveIcon;
  const lines = statLines(node);
  const { stats, mapped, flags } = simulatorStats(lines);
  if (Object.keys(stats).length) entry.s = stats;
  if (lines.length) { entry.l = lines; entry.f = flags; }
  if (mapped) entry.m = mapped;
  if (node.isMastery) {
    entry.e = (node.masteryEffects || []).map(effect => {
      const effectSource = nodesById.get(effect.effect);
      const text = (effect.stats || (effectSource ? effectSource.stats : []) || [])
        .flatMap(line => String(line).split('\n').map(value => value.trim()).filter(Boolean));
      const { stats: mods, mapped: effectMapped, flags: effectFlags } = simulatorStats(text);
      const out = { i: String(effect.effect), t: text, f: effectFlags };
      if (Object.keys(mods).length) out.s = mods;
      if (effectMapped) out.m = effectMapped;
      return out;
    });
    if (!entry.e.length) throw new Error('Mastery node ' + node.skill + ' has no effects.');
  }
  if (node.isKeystone && simulatedKeystones[node.name]) {
    entry.ks = simulatedKeystones[node.name];
    entry.d = keystoneDescriptions[entry.ks];
  }
  outNodes[String(node.skill)] = entry;
}

// Edges: out/in lists plus one hop through proxy nodes, which GGG uses to
// connect nodes across group boundaries. Same-orbit links become arc paths.
const included = new Set(Object.keys(outNodes));
const normId = id => typeof id === 'string' ? Number(id) : id;
const edgePairs = new Map();
for (const node of mainNodes) {
  const seen = new Set();
  const linked = [];
  for (const rawId of [...(node.out || []), ...(node.in || [])]) {
    const id = normId(rawId);
    const other = nodesById.get(id);
    if (!other || other.isProxy) continue;
    linked.push(id);
  }
  for (const rawId of [...(node.out || []), ...(node.in || [])]) {
    const proxy = nodesById.get(normId(rawId));
    if (!proxy || !proxy.isProxy) continue;
    for (const rawOther of [...(proxy.out || []), ...(proxy.in || [])]) {
      const id = normId(rawOther);
      if (id !== node.skill && nodesById.has(id) && !nodesById.get(id).isProxy) linked.push(id);
    }
  }
  for (const otherId of linked) {
    if (otherId === node.skill) continue;
    if (!included.has(String(otherId))) continue;
    if (seen.has(otherId)) continue;
    seen.add(otherId);
    edgePairs.set([node.skill, otherId].sort((a, b) => a - b).join(':'), [node, nodesById.get(otherId)]);
  }
}
const edges = [];
for (const [a, b] of edgePairs.values()) {
  const pa = px(unitPositions.get(a.skill));
  const pb = px(unitPositions.get(b.skill));
  if (a.group === b.group && a.orbit === b.orbit && a.orbit > 0 && a.classStartIndex === undefined && b.classStartIndex === undefined) {
    const centre = px([source.groups[a.group].x, source.groups[a.group].y]);
    const radius = Math.round(Math.hypot(pa[0] - centre[0], pa[1] - centre[1]));
    const angleA = Math.atan2(pa[1] - centre[1], pa[0] - centre[0]);
    const angleB = Math.atan2(pb[1] - centre[1], pb[0] - centre[0]);
    let delta = angleB - angleA;
    while (delta <= -Math.PI) delta += Math.PI * 2;
    while (delta > Math.PI) delta -= Math.PI * 2;
    const sweep = delta > 0 ? 1 : 0;
    edges.push({ a: String(a.skill), b: String(b.skill), o: a.orbit, p: [pa[0], pa[1], pb[0], pb[1]], d: 'M' + pa[0] + ' ' + pa[1] + ' A' + radius + ' ' + radius + ' 0 0 ' + sweep + ' ' + pb[0] + ' ' + pb[1] });
  } else {
    edges.push({ a: String(a.skill), b: String(b.skill), p: [pa[0], pa[1], pb[0], pb[1]] });
  }
}
edges.sort((x, y) => x.a === y.a ? (x.b < y.b ? -1 : 1) : (x.a < y.a ? -1 : 1));

// Share-code metadata: local node ids are the official GGG skill ids.
const share = {
  version: '3_30',
  classOrder,
  starts: startNodes.map(node => node.skill),
  points: source.points || null
};

// Visual metadata for the official sprite sheets (assets/tree, the export's
// 0.5 zoom level). Sprites are keyed by the same icon paths stored on nodes.
const ZOOM = '0.5';
// The official fullscreen page swaps the repeating background tile per zoom
// level (background-0..4 sprites); each tile covers 2x its sprite size on
// screen, so the texture shrinks as the tree zooms out. These are the zoom
// levels the official controls use (they are not part of the export JSON).
const ZOOM_LEVELS = [0.1246, 0.2109, 0.2972, 0.3835, 0.5];
function spriteTable(key) {
  const sheet = source.sprites[key] && source.sprites[key][ZOOM];
  if (!sheet) throw new Error('Missing sprite sheet ' + key + ' at zoom ' + ZOOM);
  return sheet;
}
function rectOf(sheet, icon) {
  const rect = sheet.coords[icon];
  if (!rect) throw new Error('Sprite ' + icon + ' missing from sheet at zoom ' + ZOOM);
  return [rect.x, rect.y, rect.w, rect.h];
}
const sheets = {};
const sheetFor = key => {
  const sheet = spriteTable(key);
  sheets[key] = [sheet.w, sheet.h];
  return sheet;
};
const activeSkills = sheetFor('normalActive');
sheetFor('notableActive');
sheetFor('keystoneActive');
const disabledSkills = sheetFor('normalInactive');
sheetFor('notableInactive');
sheetFor('keystoneInactive');
const masterySheet = sheetFor('mastery');
const masteryOffSheet = sheetFor('masteryInactive');
const frameSheet = sheetFor('frame');
const jewelSheet = sheetFor('jewel');
const startSheet = sheetFor('startNode');
const groupSheet = sheetFor('groupBackground');
const lineSheet = sheetFor('line');
const backgroundSheet = sheetFor('background');

const coords = { small: {}, smallOff: {}, notable: {}, notableOff: {}, keystone: {}, keystoneOff: {}, mastery: {}, masteryOff: {} };
for (const node of mainNodes) {
  if (node.isMastery) {
    coords.mastery[node.icon] = rectOf(masterySheet, node.icon);
    coords.masteryOff[node.inactiveIcon] = rectOf(masteryOffSheet, node.inactiveIcon);
  } else if (node.isKeystone) {
    coords.keystone[node.icon] = rectOf(spriteTable('keystoneActive'), node.icon);
    coords.keystoneOff[node.icon] = rectOf(spriteTable('keystoneInactive'), node.icon);
  } else if (node.isNotable) {
    coords.notable[node.icon] = rectOf(spriteTable('notableActive'), node.icon);
    coords.notableOff[node.icon] = rectOf(spriteTable('notableInactive'), node.icon);
  } else if (node.classStartIndex === undefined && !node.isJewelSocket) {
    coords.small[node.icon] = rectOf(activeSkills, node.icon);
    coords.smallOff[node.icon] = rectOf(disabledSkills, node.icon);
  }
}
const namedCoords = (sheet, keys) => Object.fromEntries(keys.map(key => [key, rectOf(sheet, key)]));
const groupBackgrounds = [];
for (const group of Object.values(source.groups)) {
  if (!group.background || !group.background.image) continue;
  const rect = groupSheet.coords[group.background.image];
  if (!rect) throw new Error('Missing group background ' + group.background.image);
  const [x, y] = px([group.x, group.y]);
  // GGG flags half images: the official tree draws the sprite above the group
  // centre and a rotated copy below it. Record the full circle's bounds and the
  const half = Boolean(group.background.isHalfImage);
  const height = half ? rect.w : rect.h;
  groupBackgrounds.push({ i: group.background.image, x: Math.round(x - rect.w / 2), y: Math.round(y - height / 2), w: rect.w, h: height, ...(half ? { half: true } : {}) });
}
const bgLevels = ZOOM_LEVELS.map(zoom => {
  const sheet = source.sprites.background[String(zoom)];
  if (!sheet) throw new Error('Missing background sprite sheet at zoom ' + zoom);
  // The official page repeats each tile at 2x its sprite size in screen
  // pixels. Board units equal official 0.5-zoom screen pixels (SCALE .5),
  // and w*SCALE is the sprite's size in board units, so the pattern tile
  // is w*SCALE/zoom board units wide and 2w screen pixels on every level.
  return { zoom, size: Math.round(sheet.w * SCALE / zoom) };
});
const passiveArt = {
  sheetSize: {
    skills: [activeSkills.w, activeSkills.h], skillsOff: [disabledSkills.w, disabledSkills.h],
    mastery: [masterySheet.w, masterySheet.h], masteryOff: [masteryOffSheet.w, masteryOffSheet.h],
    frame: [frameSheet.w, frameSheet.h], jewel: [jewelSheet.w, jewelSheet.h],
    start: [startSheet.w, startSheet.h], groupBg: [groupSheet.w, groupSheet.h],
    line: [lineSheet.w, lineSheet.h], bg: [backgroundSheet.w, backgroundSheet.h]
  },
  coords,
  frame: namedCoords(frameSheet, ['PSSkillFrame', 'PSSkillFrameActive', 'PSSkillFrameHighlighted',
    'NotableFrameUnallocated', 'NotableFrameCanAllocate', 'NotableFrameAllocated',
    'KeystoneFrameUnallocated', 'KeystoneFrameCanAllocate', 'KeystoneFrameAllocated']),
  jewel: namedCoords(jewelSheet, ['JewelSocketActiveBlue']),
  start: Object.fromEntries(Object.entries(startSheet.coords).filter(([key]) => key.startsWith('center')).map(([key, rect]) => [key, [rect.x, rect.y, rect.w, rect.h]])),
  line: { Active: rectOf(lineSheet, 'LineConnectorActive'), Normal: rectOf(lineSheet, 'LineConnectorNormal'), Intermediate: rectOf(lineSheet, 'LineConnectorIntermediate') },
  groupBgKeys: Object.fromEntries(Object.entries(groupSheet.coords).map(([key, rect]) => [key, [rect.x, rect.y, rect.w, rect.h]])),
  groupBgs: groupBackgrounds,
  bgLevels
};

writeFileSync(path.join(root, 'src', 'passive-reference.js'),
  'const POE_PASSIVE_REFERENCE=' + JSON.stringify({ classes, keystoneValues, share }, null, 2) + ';\n', 'utf8');
writeFileSync(path.join(root, 'src', 'passive-tree.js'),
  '// Generated from the official GGG passive tree export data.json by tools/read-passive-export.mjs.\n' +
  '// Do not edit; regenerate instead. Export sha256 ' + hash + '.\n' +
  'const PASSIVE_TREE=' + JSON.stringify({ board, nodes: outNodes, edges }) + ';\n', 'utf8');
writeFileSync(path.join(root, 'src', 'passive-art.js'),
  '// Generated from the official GGG passive tree export data.json by tools/read-passive-export.mjs.\n' +
  '// Sprite rectangles for the official sheets in assets/tree (0.5 zoom level). Do not edit.\n' +
  'const PASSIVE_ART=' + JSON.stringify(passiveArt) + ';\n', 'utf8');

const counts = {};
for (const entry of Object.values(outNodes)) counts[entry.k] = (counts[entry.k] || 0) + 1;
console.log('Wrote src/passive-reference.js and src/passive-tree.js.');
console.log('sha256', hash);
console.log('nodes', Object.keys(outNodes).length, counts, 'edges', edges.length, 'board', board);
