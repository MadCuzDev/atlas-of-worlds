// Atlas tree coverage audit (lead tool, read-only). What the shipped map model consumes from the
// official Atlas tree, what is left over, and exactly how much of the remainder is a cheap wiring
// job rather than new content. This is the ground truth behind docs/ATLAS-GAPS.md and the Atlas
// line of docs/BACKLOG.md: it says what is left, not what a subagent believed.
//
//   node tools/atlas-line-audit.mjs             counts, tier split, candidate rule table
//   node tools/atlas-line-audit.mjs --lines     every unconsumed line with its tier and node id
//
// Ground truth, in the shipped data:
//   ATLAS_TREE (src/atlas-tree.js) carries each node's official modifier lines as `l`, the wired
//   subset as `s`, and `u` = how many of `l` this build does not consume. On Mastery nodes, which
//   the export ships without any lines, `u` is a flag rather than a count.
//   ATLAS_STATS (src/atlas-graph.js) lists the keys the model consumes; atlasTotals() sums them
//   over the allocated nodes, atlasEffects() turns the totals into the multipliers encounterData()
//   and rewardItems() use, and mapMechanics() turns the chance keys into the number of Strongboxes,
//   Essences and Shrines standing in a map.
//   tools/read-atlas-export.mjs holds the exact-shape rules that generate `s` and `u`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => readFileSync(path.join(root, name), 'utf8');

const ctx = { Math, Object, JSON, Number, String, Array, Set, Map, RegExp, clamp: (v, a, b) => Math.min(b, Math.max(a, v)) };
vm.createContext(ctx);
// One script: a vm script's top-level const is not a property of the context object.
const shipped = vm.runInContext(read('src/atlas-tree.js') + '\n' + read('src/atlas-graph.js') +
  '\n;({nodes:ATLAS_NODES,stats:ATLAS_STATS,points:ATLAS_TREE.points,allocatable:ATLAS_ALLOCATABLE,unsimulated:ATLAS_UNSIMULATED,partial:ATLAS_PARTSIMULATED});', ctx);
const nodes = shipped.nodes;
const generator = read('tools/read-atlas-export.mjs');
const rules = vm.runInNewContext('[' + generator.match(/\nconst rules = \[([\s\S]*?)\n\];/)[1] + ']');

// Content the official Atlas tree talks about that this game does not run. A line naming any of
// these cannot be wired by mapping, because there is nothing to apply the modifier to. Named, so
// the report says which content is missing rather than just how much.
const FAMILIES = [
  ['Ritual', /Rituals?|Tribute|Favours?/],
  ['Mercenary', /Mercenar|Safehouse/],
  ['Expedition', /Expedition|Remnants|Runic|Logbook|Ore Deposit/],
  ['Abyss', /Abyss/],
  ['Blight', /Blight/],
  ['Bestiary', /Bestiary|Beasts?|Einhar|Catch/],
  ['Legion', /Legion|Timeless Splinter/],
  ['Betrayal', /Syndicate|Bargain|Interrogat/],
  ['Delve / Sentinel', /Sentinel|Delve|Fossil|Incarnon|Memory (Traces|Tears|Strands|Influence)|Pit closed/],
  ['Incursion', /Incursion|Architects/],
  ['Delirium', /Delirium/],
  ['Divination Cards', /Divination Card/],
  ['Apothecary / Vaal', /Apothecary|Volatile|Anomaly|Demonic Evocator|Mirror of a Goddess/],
  ['Conquerors / Hexes', /Eater of Worlds|Exarch|Beremoth|Conqueror|Red Duke|Crystallised|Observer|Warden of|Influence of The|Elder/],
  ['Maven', /Maven|Chisel/],
  ['Breach', /Breach/],
  ['Synthesis', /Synthesis|Synthesists?/],
  ['Tormented Spirits', /Tormented/],
  ['Gold', /Gold/],
  ['Rogue Exile', /Rogue Exile/],
  ['Mirage', /Mirage/],
  ['Turbulent Core / Anomalies', /Turbulent Core|Crucible|Sanctuary/],
  ['Wildwood / Trial of Ascendancy', /Wildwood|Trial of Ascendancy|Viridian/],
  ['Trees of Fate', /Trees? of Fate/],
  ['Blighted / Towers', /Towers?/],
  ['Explosives / Delve tools', /Explosive/],
  ['Shaper / Guardian maps', /Shaper|Guardian Map|Elevated/],
  ['Veiled', /Veiled/],
  ['Scrying Orb', /Scrying/],
  ['Vendor Refresh currencies', /Vendor Refresh/],
  ['Fishing / Harvest fauna', /Sacred Fauna/],
  ['Cryptic / Mortal Gateway', /Cryptic Gateway|Mortal Gateway/]
];
const FOREIGN = new RegExp(FAMILIES.map(([, re]) => re.source).join('|'), 'i');
// Sub-mechanic depth: the object exists in this game, but the modifier changes a property of it
// the model does not represent (a Strongbox being Unique, a Shrine having guards).
const DEEP = /(guarded by|additional Pack|be Unique|rare varieties|additional Modifier|Possessed|Touched|Mirrored|Evolving|open again|Corrupted an additional|last up to|Radius|Round|Boss in the final|Cooldown Recovery|stack size|Effect of Explicit|more Life|less Damage|deal [\d.]+%|grant [\d.]+% increased Experience)/i;
// The Atlas crafting currency. This game has no Atlas crafting, and the Orb of Fusing in the item
// economy is a different object, so these lines are not a free mapping.
const THREADS = /Threads? (found|drop)/i;

const CANDIDATE = [
  // key, exact shapes in the generator's own style, the hook the engine would need.
  ['mapSupply', [/^(\d+(?:\.\d+)?)% increased Maps found in your Maps$/, /^Your Maps have (\d+(?:\.\d+)?)% increased chance to find Maps$/], 'rewardItems(): the map-drop roll'],
  ['mapTierUp', [/^Tier \d+-(?:\d+|15) Maps found have (\d+(?:\.\d+)?)% chance to become 1 tier higher$/], 'rewardItems(): one roll when a map is awarded'],
  ['rarity', [/^(?:Unique|Rare) Monsters in your Maps have (\d+(?:\.\d+)?)% increased Item Rarity$/], 'atlasEffects(): already consumes rarity'],
  ['monsterLife', [/^Monsters in your Maps have (\d+(?:\.\d+)?)% more Life$/], 'atlasEffects(): already returns a life multiplier'],
  ['monsterDamage', [/^Monsters in your Maps deal (\d+(?:\.\d+)?)% (more|less) Damage$/], 'atlasEffects(): already returns a pressure multiplier'],
  ['magic', [/^Your Maps contains? (\d+) additional Packs of \[[^\]]+\|[^\]]+\] Magic Monsters$/], 'atlasTotals(): magic count'],
  ['rare', [/^Your Maps contain (\d+) additional Packs with \[[^\]]+\|[^\]]+\] Rare Monsters$/], 'atlasTotals(): rare count']
];

// `u` is a COUNT, not an index, so the dead lines are found by matching every line against the
// generator's own rules: a line no rule matches is a line this build does not consume.
const ruled = line => rules.some(([pattern]) => pattern.test(line));
const rows = [];
let disagreement = 0;
for (const [id, node] of Object.entries(nodes)) {
  const text = node.text || [];
  if (!text.length) continue;
  const dead = text.filter(line => !ruled(line));
  if (dead.length !== (node.missing || 0)) {
    disagreement++;
    if (disagreement <= 6) console.log('u disagrees with the rules on node ' + id + ' ' + node.name + ': u=' + (node.missing || 0) + ' unruly=' + dead.length);
  }
  for (const raw of dead) {
    const line = raw.replace(/\[(?:[^\]|]+\|)?([^\]|]+)\]/g, '$1');
    let tier = 'D', key = '';
    if (THREADS.test(line)) { tier = 'C'; key = 'Threads · no Atlas crafting in this game'; }
    else {
      const family = FAMILIES.find(([, re]) => re.test(line));
      if (family) { tier = 'C'; key = 'needs ' + family[0]; }
      else if (DEEP.test(line)) tier = 'D';
      else { tier = 'B'; key = 'unclassified wording worth reading'; }
    }
    const candidate = CANDIDATE.find(([, patterns]) => patterns.some(re => re.test(raw)));
    if (candidate && tier !== 'X') { tier = 'A'; key = candidate[0]; }
    rows.push({ tier, key, id, name: node.name, line, wired: Object.keys(node.stats || {}).length });
  }
}

const totalLines = Object.values(nodes).reduce((sum, node) => sum + (node.text || []).length, 0);
const byKind = {};
for (const node of Object.values(nodes)) byKind[node.kind] = (byKind[node.kind] || 0) + 1;
console.log('nodes ' + Object.keys(nodes).length + ' (' + Object.entries(byKind).map(([k, v]) => k + ' ' + v).join(', ') +
  ') · ' + shipped.allocatable + ' allocatable · point budget ' + shipped.points);
const masteryFlag = Object.values(nodes).filter(node => node.kind === 'mastery' && !(node.text || []).length && node.missing).length;
console.log('official modifier lines ' + totalLines + ' · matched by a generator rule ' + (totalLines - rows.length) +
  ' · not consumed ' + rows.length + ' · nodes whose `u` disagrees with the rules ' + disagreement);
console.log('`u` is a line count only on nodes that carry official text; ' + masteryFlag +
  ' Mastery nodes carry it as a flag, with no text at all, and are not counted in the lines above');
console.log('nodes by simulation: fully live ' + Object.values(nodes).filter(node => (node.text || []).length && !node.missing).length +
  ' · partly ' + shipped.partial.size + ' · nothing ' + shipped.unsimulated.size);
console.log('keys the model consumes (' + Object.keys(shipped.stats).length + '): ' + Object.keys(shipped.stats).join(', '));

const names = {
  A: 'A cheap now · a new exact rule in tools/read-atlas-export.mjs plus the listed hook',
  B: 'B unclassified · read the wording before judging',
  C: 'C needs content this game does not run',
  D: 'D needs a property of an object the model does not represent'
};
for (const tier of ['A', 'B', 'C', 'D']) {
  const mine = rows.filter(row => row.tier === tier);
  if (!mine.length && tier !== 'X') continue;
  const perKey = {};
  for (const row of mine) perKey[row.key || 'unsorted'] = (perKey[row.key || 'unsorted'] || 0) + 1;
  console.log('\n' + names[tier] + '\n   ' + mine.length + ' lines on ' + new Set(mine.map(row => row.id)).size +
    ' nodes, ' + new Set(mine.map(row => row.line)).size + ' wordings');
  for (const [key, count] of Object.entries(perKey).sort((a, b) => b[1] - a[1])) console.log('   ' + String(count).padStart(4) + '  ' + key);
}
for (const [key, patterns, hook] of CANDIDATE) {
  const mine = rows.filter(row => row.key === key);
  if (!mine.length) continue;
  console.log('\ncandidate ' + key + ': ' + patterns.length + ' shape(s), hook ' + hook);
  for (const row of mine.slice(0, 3)) console.log('   node ' + row.id + ' ' + row.name + ' :: ' + row.line);
}
if (process.argv.includes('--lines')) for (const row of rows) console.log([row.tier, row.key || '-', row.id, row.line].join('\t'));
