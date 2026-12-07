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
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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
  'gems-reference', 'weapon-bases', 'engine'];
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
const engine = vm.runInContext(`({
  names: SLOT.weapon[2], bases: BASES.weapon,
  // baseClass() is the only class reader now: armour has one class per slot, a weapon carries its
  // family word on its own row.
  cls: SLOT.weapon[2].map((_, i) => baseClass('weapon', i)),
  hands: SLOT.weapon[2].map((_, i) => baseHand('weapon', i)),
  words: WEAPON_BASES.map((_, i) => [...weaponWords(i)].sort()),
  drop: WEAPON_DROP, band: WEAPON_LEVEL_BAND,
  requires: index => weaponRequires(index)
})`, context);
const table = data.classes.flatMap(group => group.bases);
const byId = new Map(data.classes.flatMap(group => group.bases.map(card =>
  [group.poedbClass + '/' + card.id, [group, card]])));
// The weapon-type words a class answers, written out here from the official rules rather than read
// from the engine, so a typo in src/engine.js has nowhere to hide:
// - the class word is the word the game's own lines use: poedb's "Thrusting One Hand Swords" cards
//   are still "Swords" in a passive line, and a "Warstaves" card is a "Warstaff", never a "Staff";
// - the hand word is on every melee class, and a Bow is not a melee weapon at all.
const CLASS_WORD = {
  'Claws': 'Claw', 'Daggers': 'Dagger', 'Rune Daggers': 'Dagger', 'Wands': 'Wand',
  'One Hand Swords': 'Sword', 'Thrusting One Hand Swords': 'Sword', 'Two Hand Swords': 'Sword',
  'One Hand Axes': 'Axe', 'Two Hand Axes': 'Axe', 'One Hand Maces': 'Mace', 'Two Hand Maces': 'Mace',
  'Sceptres': 'Sceptre', 'Bows': 'Bow', 'Staves': 'Staff', 'Warstaves': 'Warstaff',
  'Fishing Rods': 'Fishing Rod',
};
const expectedWords = group => {
  const words = [CLASS_WORD[group.poedbClass]];
  if (group.family !== 'Bow')
    words.push(group.hand === 'two' ? 'Two Handed Melee Weapon' : 'One Handed Melee Weapon');
  return words.sort();
};
// The accuracy a card states, in the wording it actually uses. "+N to Accuracy Rating" is a flat
// rating and "N% increased Global Accuracy Rating" is a multiplier: they are different stats, and the
// engine reads each as the stat it names.
const cardFlat = card => {
  const line = (card.implicits || []).find(text => /^\+\d+ to Accuracy Rating$/.test(text));
  return line ? Number(/\d+/.exec(line)[0]) : 0;
};
const cardPct = card => {
  const line = (card.implicits || []).find(text => /^\d+% increased Global Accuracy Rating$/.test(text));
  return line ? Number(/\d+/.exec(line)[0]) : 0;
};
// The shipped table row by row, read out of the same engine the browser loads.
const shipped = vm.runInContext('WEAPON_BASES.map(base => ({ name: base.name, id: base.id, cls: base.cls, ' +
  'family: base.family, hand: base.hand, dmg: base.dmg, crit: base.crit, aps: base.aps, ' +
  'range: base.range, level: base.level, str: base.str, dex: base.dex, int: base.int, ' +
  'implicits: base.implicits, flags: base.flags }))', context);
// The four rows an old save points at, pinned by index and in order: a save holds the index, so the
// table's first four rows are part of the save format.
const LEGACY = ['Corroded Blade', 'Longsword', 'Bastard Sword', 'Vaal Greatsword'];
// Values come out of a vm context, so lists are compared as joined strings: a cross-realm Array is
// never deepEqual to a local one.
assert.equal(shipped.slice(0, 4).map(row => row.name).join(','), LEGACY.join(','),
  'weapon base indexes 0-3 are the bases existing saves hold, and they must stay first and in order');
assert.equal(shipped.length, table.length, `src/weapon-bases.js carries ${shipped.length} rows, the pinned table ${table.length}`);
// The pinned row for a shipped row, matched on page id AND class: the two Energy Blade cards share an
// id under two classes, so the id alone is not a key.
const officialRow = row => byId.get(row.cls + '/' + row.id);
shipped.forEach((row, index) => {
  const name = row.cls + ' / ' + row.name, base = engine.bases[index], pinned = officialRow(row);
  if (!pinned) { fail(`${name}: shipped row has no matching row in tools/data/weapon-bases.json`); return; }
  const [group, card] = pinned;
  for (const field of ['dmg', 'crit', 'aps', 'range', 'level', 'str', 'dex', 'int', 'flags', 'implicits'])
    if (JSON.stringify(row[field]) !== JSON.stringify(card[field]))
      fail(`${name}: shipped ${field} ${JSON.stringify(row[field])} != pinned ${JSON.stringify(card[field])}`);
  if (row.family !== group.family || row.hand !== group.hand)
    fail(`${name}: shipped family/hand ${row.family}/${row.hand} != the class group's ${group.family}/${group.hand}`);
  // And the engine's own view of the same row.
  if (JSON.stringify(base.physical) !== JSON.stringify(card.dmg))
    fail(`${name}: engine physical ${JSON.stringify(base.physical)} != official ${JSON.stringify(card.dmg)}`);
  if (base.aps !== card.aps) fail(`${name}: engine aps ${base.aps} != official ${card.aps}`);
  if (base.crit !== card.crit) fail(`${name}: engine crit ${base.crit} != official ${card.crit}`);
  if (base.range !== card.range) fail(`${name}: engine range ${base.range} != official ${card.range}`);
  if (base.level !== card.level) fail(`${name}: engine level ${base.level} != official required level ${card.level}`);
  if (engine.cls[index] !== group.family)
    fail(`${name}: baseClass says "${engine.cls[index]}" but the table calls it a ${group.family}`);
  if (engine.hands[index] !== group.hand)
    fail(`${name}: baseHand says "${engine.hands[index]}" but the class group prints ${group.hand} handed`);
  const wanted = expectedWords(group);
  if (engine.words[index].join('+') !== wanted.join('+'))
    fail(`${name}: answers ${engine.words[index].join('+')}, the official rule says ${wanted.join('+')}`);
  // The accuracy the engine adds has to be the accuracy the card states, in the same wording. The
  // four bases old saves hold are checked here like any other row: their old flat numbers 40 / 60 /
  // 90 / 470 came from before the official table existed, and the cards say 40% increased, +60,
  // 60% increased and +470, so the made-up 90 is gone and two of them moved to the multiplier.
  if (base.accuracy !== cardFlat(card))
    fail(`${name}: the engine adds ${base.accuracy} flat accuracy, the card states "${(card.implicits || []).find(t => /^\+\d+ to Accuracy Rating$/.test(t)) || 'no flat accuracy line'}"`);
  if (base.accuracyPct !== cardPct(card))
    fail(`${name}: the engine multiplies accuracy by ${base.accuracyPct}%, the card states "${(card.implicits || []).find(t => /^\d+% increased Global Accuracy Rating$/.test(t)) || 'no increased accuracy line'}"`);
  if (index < 4 && base.crit !== 5)
    fail(`${name}: the legacy bases carried a flat 5% base crit before the table existed, engine says ${base.crit}`);
  if (index < 4 && group.hand !== 'two')
    fail(`${name}: a legacy base is now read as ${group.hand} handed`);
  // The printed requirement line, against the requirement the card itself states. poedb writes the
  // level clause only above level 1 - fourteen tier-one cards print "Requires 9 Dex, 6 Int" with no
  // level at all - so the game says "Requires Level 1" for those, and that rule is asserted here.
  const printed = engine.requires(index).replace(/\s+/g, ' ');
  const cardReq = (card.reqText || '').replace(/\s+/g, ' ').trim();
  const expected = cardReq
    ? (/Requires Level /.test(cardReq) ? cardReq
      : `Requires Level ${card.level}, ${cardReq.replace(/^Requires /, '')}`)
    : `Requires Level ${card.level}`;
  if (printed !== expected)
    fail(`${name}: the game prints "${printed}" but the card states "${cardReq || 'no requirements'}"`);
  if (card.level !== 1 && !/Requires Level /.test(cardReq))
    fail(`${name}: a base needing level ${card.level} prints no level clause, so the drop gate has nothing to read`);
});
// Every word the tree stores on a weapon-type stat has to be a word some base answers, or the line
// is dead text the player can see on a node and the model will never pay.
const wordKeys = ['weaponPhys', 'weaponSpeed', 'weaponCrit', 'weaponMulti', 'weaponAccuracy',
  'weaponElemental', 'weaponHits', 'wieldSpell', 'wieldCrit', 'wieldMulti', 'wieldDamage'];
const treeWords = new Set(vm.runInContext(`Object.values(PASSIVE_NODES)
  .flatMap(node => Object.entries(node.stats || {})
   .filter(([key]) => ${JSON.stringify(wordKeys)}.includes(key))
   .flatMap(([key, value]) => Array.isArray(value) ? value.map(pair => pair[0]) : []))`, context));
const answerable = new Set(vm.runInContext('WEAPON_BASES.flatMap((_, i) => [...weaponWords(i)])', context));
for (const word of treeWords)
  if (!answerable.has(word)) fail(`the passive tree pays "${word}" and no shipped weapon base answers that word`);
if (treeWords.size < 11) fail(`the tree only carries ${treeWords.size} weapon words, expected the 11 official ones`);

// The drop pool is the table minus the rows that cannot be handed out: the Royale duplicates would
// shadow a base of the same name, and the Energy Blades have no damage to swing.
const pool = data.classes.reduce((n, g) => n + g.bases.filter((b) => !b.flags.includes('variant') && !b.flags.includes('noDamage')).length, 0);
if (pool < 340) fail(`the drop pool is only ${pool} bases, floor is 340`);
const expectedPool = shipped.map((base, index) => ({ base, index }))
  .filter(({ base }) => !base.flags.includes('variant') && base.dmg).map(({ index }) => index);
if (JSON.stringify(engine.drop) !== JSON.stringify(expectedPool))
  fail(`WEAPON_DROP holds ${engine.drop.length} indexes, expected the ${expectedPool.length} droppable rows`);
// Required Level is the drop gate, so no level may roll a base it has not reached. Above the
// highest printed requirement the band is empty by definition and the engine falls back to the whole
// reached pool, which is what the band-empty branch is for, so the band is only asserted where it
// holds bases. Math.random is pinned in this context, so each level has one roll to check.
for (let level = 1; level <= 96; level++) {
  const index = vm.runInContext('weaponBaseIndex(' + level + ')', context);
  const rolled = shipped[index];
  const reached = expectedPool.filter(i => shipped[i].level <= level);
  const inBand = reached.filter(i => shipped[i].level > level - engine.band);
  if (!engine.drop.includes(index)) fail(`a level ${level} drop rolled base ${index}, which is not in the pool`);
  if (rolled.level > level) fail(`a level ${level} drop rolled "${rolled.name}" needing level ${rolled.level}`);
  if (inBand.length && rolled.level < level - engine.band)
    fail(`a level ${level} drop reached below the ${engine.band}-level band at "${rolled.name}"`);
  if (!reached.length) fail(`a level ${level} drop has no base it could wear`);
}
// The shipped table is the emitter's output, byte for byte: a row hand-pasted into src/weapon-bases.js
// is the failure mode this project has already been burned by.
const checked = spawnSync(process.execPath, [fileURLToPath(new URL('tools/emit-weapon-table.mjs', ROOT)), '--check'],
  { encoding: 'utf8' });
if (checked.status !== 0) fail('src/weapon-bases.js is not what tools/emit-weapon-table.mjs emits: ' +
  (checked.stdout + checked.stderr).trim().split('\n').slice(-3).join(' | '));

if (problems.length) {
  console.error(`weapon base table: ${problems.length} problems`);
  for (const problem of problems.slice(0, 40)) console.error('  - ' + problem);
  process.exit(1);
}

const families = {};
for (const group of data.classes) families[group.family] = (families[group.family] || 0) + group.count;
console.log(`weapon bases: ${data.total} over ${data.classes.length} classes, ${Object.keys(families).length} families ${JSON.stringify(families)}`);
console.log(`  drop pool: ${pool} of ${data.total} rows (out: ${flags.variant || 0} repeated-name variants, ${flags.noDamage || 0} with no damage), band ${engine.band} levels`);
console.log(`  kept-and-flagged: ${JSON.stringify(flags)}`);
console.log(`  floors: ${EXPECTED.map(([name, , , floor]) => `${name} ${byClass.get(name).count}/${floor}`).join(', ')}`);
console.log(`  words: the tree pays ${treeWords.size} weapon words, ${answerable.size} are answerable by ${shipped.length} bases`);
console.log(`  seam: indexes 0-3 (${shipped.slice(0, 4).map(row => row.name).join(', ')}) keep their official numbers, and all ${shipped.length} shipped rows match the pinned table`);
