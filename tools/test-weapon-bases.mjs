// Gate: the official weapon-base table is complete, self-consistent, and agrees with the
// numbers the engine uses for the four bases old saves already carry.
//
// Why floors and not a diff: tools/extract-weapon-bases.mjs reads the numbers off poedb's
// own base cards and checks each class against the page's own "<Class> Item /N" counter, so
// the pinned JSON is only ever written by the parser. That is deliberate - hand-pasted rows
// in a generated table are how the support-quality landing was rejected (docs/BACKLOG.md).
// The floor per class is the count that counter printed when this data was last refreshed;
// a refresh that ADDS bases passes, a refresh that LOSES a base fails and has to be argued
// about instead of silently shrinking the game and the Codex.
//
// Why the seam block: an item in an existing save is one of the four bases in SLOT.weapon,
// and the engine's BASES.weapon row is what its damage reads from today. If the table the
// game drops from disagrees with those numbers, an old character's weapon silently changes
// power. The four rows are pinned against the engine's own tables, in slot order.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ROOT = new URL('..', import.meta.url);
const data = JSON.parse(readFileSync(new URL('tools/data/weapon-bases.json', ROOT), 'utf8'));

// Expected class set, with the family word the game displays and the hand that decides
// one-hand / two-hand scoping. A re-run that renames a class or re-hands a weapon fails here.
const EXPECTED = [
  ['Claws', 'Claw', 'one', 27],
  ['Daggers', 'Dagger', 'one', 13],
  ['Wands', 'Wand', 'one', 28],
  ['One Hand Swords', 'Sword', 'one', 31],
  ['One Hand Axes', 'Axe', 'one', 27],
  ['One Hand Maces', 'Mace', 'one', 27],
  ['Sceptres', 'Sceptre', 'one', 28],
  ['Rune Daggers', 'Dagger', 'one', 17],
  ['Thrusting One Hand Swords', 'Sword', 'one', 25],
  ['Bows', 'Bow', 'two', 29],
  ['Staves', 'Staff', 'two', 15],
  ['Two Hand Swords', 'Sword', 'two', 25],
  ['Two Hand Axes', 'Axe', 'two', 24],
  ['Two Hand Maces', 'Mace', 'two', 24],
  ['Warstaves', 'Staff', 'two', 11],
  ['Fishing Rods', 'Fishing Rod', 'two', 1],
];
const problems = [];
const fail = (text) => problems.push(text);

const byClass = new Map(data.classes.map(group => [group.poedbClass, group]));
assert.equal(data.classes.length, EXPECTED.length, `the table has ${data.classes.length} classes, expected ${EXPECTED.length}`);

let counted = 0;
for (const [poedbClass, family, hand, floor] of EXPECTED) {
  const group = byClass.get(poedbClass);
  if (!group) {
    fail(`${poedbClass} is missing from the table entirely`);
    continue;
  }
  if (group.count < floor) fail(`${poedbClass} has ${group.count} bases, floor is ${floor}`);
  if (group.count !== group.bases.length) fail(`${poedbClass} count ${group.count} != ${group.bases.length} rows`);
  if (group.tabCount !== null && group.tabCount !== group.count)
    fail(`${poedbClass} row count ${group.count} disagrees with the page counter ${group.tabCount}`);
  if (group.family !== family) fail(`${poedbClass} family is "${group.family}", expected "${family}"`);
  if (group.hand !== hand) fail(`${poedbClass} hand is "${group.hand}", expected "${hand}"`);
  if (!/^https:\/\/poedb\.tw\/us\//.test(group.url)) fail(`${poedbClass} has no poedb source url`);
  counted += group.count;
}
assert.equal(counted, data.total, `total ${data.total} does not match the summed class counts ${counted}`);
if (data.total < 352) fail(`total is ${data.total}, floor is 352`);

// A base that could not be read is worse than a base that is missing, because it looks like
// a weapon and plays like nothing. Every field the card prints must be present.
const noRange = new Set(['Wand', 'Bow']);
const flags = {};
for (const group of data.classes) {
  const seen = new Set();
  for (const base of group.bases) {
    const where = `${group.poedbClass} ${base.name}`;
    if (!base.name || !base.id) fail(`${where}: no name or page id`);
    if (seen.has(base.name) && !base.flags.includes('variant')) fail(`${where}: repeated name without a variant flag`);
    seen.add(base.name);
    for (const flag of base.flags) flags[flag] = (flags[flag] || 0) + 1;
    if (base.dmg === null) {
      if (!base.flags.includes('noDamage')) fail(`${where}: no damage and no noDamage flag`);
    } else {
      if (!Array.isArray(base.dmg) || base.dmg.length !== 2) fail(`${where}: damage is not a pair: ${JSON.stringify(base.dmg)}`);
      else if (base.dmg[0] > base.dmg[1]) fail(`${where}: damage pair counts down: ${base.dmg.join('-')}`);
      if (base.dmg[1] > 2000) fail(`${where}: physical damage ${base.dmg.join('-')} is outside any weapon base`);
    }
    if (!(base.crit > 0 && base.crit <= 20)) fail(`${where}: crit ${base.crit} is not a weapon-base crit chance`);
    if (!(base.aps > 0.9 && base.aps < 2.2)) fail(`${where}: attacks per second ${base.aps} is not a weapon-base speed`);
    if (base.range === null) {
      if (!noRange.has(group.family)) fail(`${where}: no weapon range on a ${group.family} base`);
    } else if (!(base.range >= 1 && base.range <= 2)) fail(`${where}: weapon range ${base.range} is out of scale`);
    if (!(base.level >= 1 && base.level <= 75)) fail(`${where}: required level ${base.level} is out of range`);
    if (base.levelPrinted === false && base.level !== 1) fail(`${where}: prints no level line but claims ${base.level}`);
    for (const attr of ['str', 'dex', 'int'])
      if (!Number.isInteger(base[attr]) || base[attr] < 0 || base[attr] > 250) fail(`${where}: ${attr} ${base[attr]}`);
    if (!Array.isArray(base.implicits)) fail(`${where}: implicits is not a list`);
    for (const line of base.implicits || []) {
      if (!line.trim()) fail(`${where}: empty implicit line`);
      if (/[<>]/.test(line)) fail(`${where}: implicit still holds markup: ${line}`);
      if (line.includes('#')) fail(`${where}: implicit still holds a template placeholder: ${line}`);
      for (const m of line.matchAll(/(\d{1,4})\s*(?:—|-|–)\s*(\d{1,4})/g))
        if (Number(m[1]) > Number(m[2])) fail(`${where}: implicit range counts down: ${line}`);
    }
    // A base with no requirements at all is legal, but only in the one shape poedb actually
    // prints it: the Energy Blade cards carry no Requirements block, show no Physical Damage and
    // ask for nothing. Anything else that lost its requirement line is a parse miss.
    if (!base.reqText) {
      if (!base.flags.includes('noDamage')) fail(`${where}: no requirement line was read`);
      if (base.level !== 1 || base.str || base.dex || base.int)
        fail(`${where}: a base with no requirement line must ask for nothing, got level ${base.level} str ${base.str} dex ${base.dex} int ${base.int}`);
    }
  }
}

// The quirks have to stay visible. These are the bases the card layout marks as not part of
// the ordinary ladder; they are kept on purpose, so a refresh that "cleans them up" fails.
// noDamage: Energy Blade, one hand and two hand - the card prints no Physical Damage.
// variant: the Royale Crude Bow / Royale Driftwood Wand cards, which print the SAME display
// name as the ordinary base and DIFFERENT numbers, so the row keeps its page id to tell them
// apart. dual: a name that lives under two classes.
if ((flags.noDamage || 0) < 2) fail(`only ${flags.noDamage || 0} bases print no physical damage, floor is 2 (both Energy Blades)`);
if ((flags.variant || 0) < 2) fail(`only ${flags.variant || 0} repeated-name variant rows are flagged, floor is 2 (the Royale bases)`);
if ((flags.dual || 0) < 2) fail(`only ${flags.dual || 0} rows are flagged as listed under two classes, floor is 2 (both Energy Blades)`);
if ((flags.heist || 0) < 20) fail(`only ${flags.heist || 0} Heist-only bases are flagged, floor is 20`);
for (const group of data.classes)
  for (const base of group.bases)
    if (base.flags.includes('variant') && base.id === base.name.replace(/ /g, '_'))
      fail(`${group.poedbClass} ${base.name}: flagged as a repeated name but its page id is the ordinary one`);

// --- the seam: what an existing save already holds -------------------------------
const read = file => readFileSync(new URL(`src/${file}.js`, ROOT), 'utf8');
const sources = ['passive-reference', 'passive-tree', 'passive-art', 'atlas-tree', 'atlas-art',
  'gems-art', 'gem-descs', 'gem-quality', 'gem-supports', 'atlas-graph', 'passives', 'campaign',
  'gems-reference', 'engine'];
const context = vm.createContext({
  console, Math, JSON, Date, Number, Object, Array, Set, Map, String, Boolean, parseInt, parseFloat,
  isNaN, isFinite, RegExp, Error, Promise, setTimeout: () => 0, crypto: { randomUUID },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
});
try {
  vm.runInContext(`Math.random=()=>0.5;\n${sources.map(read).join('\n')}`, context);
} catch (error) {
  console.error('engine does not load in a vm:', String(error).slice(0, 300));
  process.exit(1);
}
const engine = vm.runInContext('({ names: SLOT.weapon[2], bases: BASES.weapon, cls: BASE_CLASS })', context);
const twoHand = byClass.get('Two Hand Swords');
engine.names.forEach((name, index) => {
  const row = twoHand.bases.find(base => base.name === name);
  const shipped = engine.bases[index];
  if (!row) {
    fail(`"${name}" (weapon base index ${index}, what old saves point at) is not in the official table`);
    return;
  }
  if (row.family !== undefined && row.dmg && shipped.physical &&
    (row.dmg[0] !== shipped.physical[0] || row.dmg[1] !== shipped.physical[1]))
    fail(`${name}: engine physical ${shipped.physical.join('-')} != official ${row.dmg.join('-')}`);
  if (shipped.aps !== row.aps) fail(`${name}: engine aps ${shipped.aps} != official ${row.aps}`);
  if (shipped.level !== row.level) fail(`${name}: engine level ${shipped.level} != official required level ${row.level}`);
  const groupFamily = twoHand.family;
  if (engine.cls.weapon !== groupFamily)
    fail(`${name}: BASE_CLASS.weapon is "${engine.cls.weapon}" but the table calls it a ${groupFamily}`);
});

if (problems.length) {
  console.error(`weapon base table: ${problems.length} problems`);
  for (const problem of problems.slice(0, 40)) console.error('  - ' + problem);
  process.exit(1);
}

const families = {};
for (const group of data.classes) families[group.family] = (families[group.family] || 0) + group.count;
// The drop pool: the Royale variant rows would shadow an ordinary base of the same name, and the
// Energy Blade bases have no damage to model, so both stay out of what can drop. Everything else,
// including the Heist-only bases, is in.
const pool = data.classes.reduce((n, g) => n + g.bases.filter((b) => !b.flags.includes('variant') && !b.flags.includes('noDamage')).length, 0);
if (pool < 340) fail(`the drop pool is only ${pool} bases, floor is 340`);
console.log(`weapon bases: ${data.total} over ${data.classes.length} classes, ${Object.keys(families).length} families ${JSON.stringify(families)}`);
console.log(`  drop pool: ${pool} of ${data.total} rows (out: ${flags.variant || 0} repeated-name variants, ${flags.noDamage || 0} with no damage)`);
console.log(`  kept-and-flagged: ${JSON.stringify(flags)}`);
console.log(`  floors: ${EXPECTED.map(([name, , , floor]) => `${name} ${byClass.get(name).count}/${floor}`).join(', ')}`);
console.log(`  seam: the ${engine.names.length} bases old saves point at (${engine.names.join(', ')}) match the official table and still read as ${engine.cls.weapon}`);
