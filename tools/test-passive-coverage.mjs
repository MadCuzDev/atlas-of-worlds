// Passive coverage gate. Reads the generator's rules table, the generated tree and the
// display labels, and asserts the three-lever contract that keeps the "Not implemented"
// badge honest:
//   rules (tools/read-passive-export.mjs) -> stats in src/passive-tree.js
//   -> labels in PASSIVE_STATS (src/passives.js) -> consumption by build() (src/engine.js)
// A key without a label crashes the tooltip; a key nobody consumes means the tooltip
// promises an effect the character model ignores. Run: node tools/test-passive-coverage.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => readFileSync(path.join(root, name), 'utf8');

const generator = read('tools/read-passive-export.mjs');
const rulesBlock = generator.match(/\nconst rules = \[([\s\S]*?)\n\];/);
assert.ok(rulesBlock, 'expected a rules table in tools/read-passive-export.mjs');
// Values come from vm contexts, so lists are compared as joined strings: a cross-realm
// Array is never deepEqual to a local one.
const rules = vm.runInNewContext('[' + rulesBlock[1] + ']');
const tree = vm.runInNewContext(read('src/passive-tree.js') + '\nPASSIVE_TREE;');
const labelsBlock = read('src/passives.js').match(/\nconst PASSIVE_STATS=\{([\s\S]*?)\n\};/);
assert.ok(labelsBlock, 'expected a PASSIVE_STATS table in src/passives.js');
const labels = vm.runInNewContext('({' + labelsBlock[1] + '})');
const engine = read('src/engine.js');
const sorted = list => [...list].sort().join(', ');
const expect = (list, wanted, message) =>
  assert.equal(sorted(list), sorted(wanted), message + ' -> [' + sorted(list) + ']');

// build() reaches the per-element keys through the element loops; those are consumed too.
const elements = ['fire', 'cold', 'lightning', 'chaos', 'physical'];
const consumed = new Set([...engine.matchAll(/\bmod\('([a-zA-Z]+)'/g)].map(match => match[1]));
for (const element of elements) {
  for (const suffix of ['Damage', 'Attack']) consumed.add(element + suffix);
  for (const suffix of ['Cap', 'Res']) if (element !== 'physical') consumed.add(element + suffix);
}
// Rules whose key is only a dispatcher: simulatorStats rewrites these into real keys.
const dispatchers = ['attributes', 'allAttributes', 'armourEvasion', 'bothSpeed',
  'typedAttack', 'typedDamage', 'elementResistance', 'elementCap'];

const nodes = Object.values(tree.nodes);
const effects = nodes.flatMap(node => node.e || []);
const produced = new Map();
const addKey = key => produced.set(key, (produced.get(key) || 0) + 1);
for (const node of nodes) for (const key of Object.keys(node.s || {})) addKey(key);
for (const effect of effects) for (const key of Object.keys(effect.s || {})) addKey(key);

// Every stat line the tree carries, node stats and Mastery effect text alike, with how
// many times it appears. Both feed simulatorStats, so both decide coverage.
const lines = new Map();
const bump = line => lines.set(line, (lines.get(line) || 0) + 1);
for (const node of nodes) for (const line of node.l || []) bump(line);
for (const effect of effects) for (const line of effect.t || []) bump(line);
let totalLines = 0, mappedLines = 0;
const duplicates = [], hits = new Map(rules.map(rule => [rule, 0]));
for (const [line, count] of lines) {
  totalLines += count;
  const matched = rules.filter(rule => rule[0].test(line));
  if (matched.length) { mappedLines += count; hits.set(matched[0], hits.get(matched[0]) + count); }
  if (matched.length > 1) duplicates.push(line + ' -> ' + matched.map(rule => rule[1]).join(', '));
}
const nodesWithStats = nodes.filter(node => Object.keys(node.s || {}).length).length;
const effectsWithStats = effects.filter(effect => Object.keys(effect.s || {}).length).length;

// 1. a generated stat key without a label throws inside passiveDescriptions.
expect([...produced.keys()].filter(key => !Object.hasOwn(labels, key)), [],
  'generated stat keys without a PASSIVE_STATS label');
// 2. a rule that writes a label-less key would crash on any node carrying it.
expect(rules.map(rule => rule[1]).filter(key => !dispatchers.includes(key) && !Object.hasOwn(labels, key)),
  [], 'rule keys without a PASSIVE_STATS label');
// 3. a label nothing can produce is dead vocabulary.
expect(Object.keys(labels).filter(key => !produced.has(key) && !consumed.has(key)), [],
  'PASSIVE_STATS labels never produced by a rule');
// 4. one stat line must belong to exactly one rule, or coverage counts lie.
expect(duplicates, [], 'stat lines matched by more than one rule');
// 5. a produced key build() ignores means the sheet promises an effect that never happens.
expect([...produced.keys()].filter(key => !consumed.has(key)), [],
  'generated stat keys build() never reads');
// 6. coverage may not regress silently.
assert.equal(nodes.length, 2357, 'expected the 2357 playable nodes of the shipped export');
assert.equal(effects.length, 1837, 'expected the 1837 Mastery effects of the shipped export');
assert.ok(totalLines >= 5227, 'expected the full official stat line set, saw ' + totalLines);
assert.ok(mappedLines >= 1500, 'mapped stat lines regressed to ' + mappedLines);
assert.ok(nodesWithStats >= 981, 'nodes with live stats regressed to ' + nodesWithStats);
assert.ok(effectsWithStats >= 204, 'Mastery effects with live stats regressed to ' + effectsWithStats);
// 7. rules that match nothing in the shipped export need a reason to stay: they only cover
// official wordings the current export does not use.
expect(rules.filter(rule => !hits.get(rule)).map(rule => rule[1]),
  ['allAttributes', 'crit', 'globalDamage'],
  'rules matching no shipped stat line');

console.log(`Passive coverage: ${rules.length} rules, ${produced.size} stat keys, ${Object.keys(labels).length} labels.`);
console.log(`${mappedLines}/${totalLines} official stat lines mapped across ${nodes.length} nodes;` +
  ` ${nodesWithStats} nodes and ${effectsWithStats} of ${effects.length} Mastery effects change the character.`);
