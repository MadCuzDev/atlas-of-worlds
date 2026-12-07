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
const treeLayer = read('src/passives.js');
const sorted = list => [...list].sort().join(', ');
const expect = (list, wanted, message) =>
  assert.equal(sorted(list), sorted(wanted), message + ' -> [' + sorted(list) + ']');

// build() reaches the per-element keys through the element loops; those are consumed too.
const elements = ['fire', 'cold', 'lightning', 'chaos', 'physical'];
// wmod() is the second reader: it sums the [word, number] pairs of a weapon-type wording and
// pays only the pairs the held base answers, so a key read through it is consumed like any
// mod() key - with the difference that its value is a list, and the word is the condition.
const readKeys = new Set([...engine.matchAll(/\b(?:w?mod)\('([a-zA-Z]+)'/g)].map(match => match[1]));
const consumed = new Set(readKeys);
// Mastery thresholds are resolved in passiveTotals, because only the tree knows which panel an
// allocated Mastery belongs to, so a key the tree layer reads by name is consumed as well.
for (const match of treeLayer.matchAll(/\bstats\.([a-zA-Z]+)/g)) consumed.add(match[1]);
for (const element of elements) {
  // 'AttackDot' is the element loop inside dotScale: build() spells it mod(type+'AttackDot'),
  // so the literal mod('...') scan above cannot see it.
  for (const suffix of ['Damage', 'Attack', 'Dot', 'AttackDot']) consumed.add(element + suffix);
  for (const suffix of ['Cap', 'Res']) if (element !== 'physical') consumed.add(element + suffix);
}
// Rules whose key is only a dispatcher: simulatorStats rewrites these into real keys.
const dispatchers = ['attributes', 'allAttributes', 'armourEvasion', 'bothSpeed',
  'typedAttack', 'typedDamage', 'elementResistance', 'elementCap', 'typedDot', 'typedAttackDot'];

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
// 5b. and the other way round: a key build() asks for that no shipped node or Mastery effect
// ever produces is dead arithmetic multiplying by zero, so the code claims a mechanic that the
// official export never offers. Either the export has the wording and a rule is missing, or the
// factor has to go.
expect([...readKeys].filter(key => !produced.has(key)), [],
  'stat keys build() reads that nothing in the tree produces');
// 6. coverage may not regress silently.
assert.equal(nodes.length, 2357, 'expected the 2357 playable nodes of the shipped export');
assert.equal(effects.length, 1837, 'expected the 1837 Mastery effects of the shipped export');
assert.ok(totalLines >= 5227, 'expected the full official stat line set, saw ' + totalLines);
assert.ok(mappedLines >= 2114, 'mapped stat lines regressed to ' + mappedLines);
assert.ok(nodesWithStats >= 1331, 'nodes with live stats regressed to ' + nodesWithStats);
assert.ok(effectsWithStats >= 286, 'Mastery effects with live stats regressed to ' + effectsWithStats);
// 7. rules that match nothing in the shipped export need a reason to stay: they only cover
// official wordings the current export does not use.
expect(rules.filter(rule => !hits.get(rule)).map(rule => rule[1]),
  ['allAttributes', 'crit', 'globalDamage'],
  'rules matching no shipped stat line');
// 8. the keystone contract. A keystone node is labelled as changing the character only when it
// carries an id, so that id must be one build() actually asks for; and build() must not ask for
// an id no shipped keystone offers. Each simulated keystone also needs the model's own wording,
// otherwise the panel shows the official lines the model only partly reproduces.
const keystoneNodes = nodes.filter(node => node.k === 'keystone');
const treeKeystones = new Set(keystoneNodes.filter(node => node.ks).map(node => node.ks));
const engineKeystones = new Set([...engine.matchAll(/\bkeystones\.has\('([a-z]+)'\)/g)].map(m => m[1]));
expect([...treeKeystones].filter(id => !engineKeystones.has(id)), [],
  'keystone ids no part of build() asks for');
expect([...engineKeystones].filter(id => !treeKeystones.has(id)), [],
  "keystone ids build() asks for that no shipped keystone carries");
expect(keystoneNodes.filter(node => node.ks && !node.d).map(node => node.n), [],
  'simulated keystones without a model description');
// A keystone with model wording but no id would advertise the wording while build() ignores it,
// which is worse than the honest "Not implemented" badge.
expect(keystoneNodes.filter(node => node.d && !node.ks).map(node => node.n), [],
  'keystones with a model description that build() never reads');
assert.ok(keystoneNodes.length >= 48, 'expected the 48 shipped keystone nodes, saw ' + keystoneNodes.length);
assert.ok(treeKeystones.size >= 11, 'expected 11 simulated keystones, saw ' + treeKeystones.size);
// 9. a "N Masteries allocated" wording names the panel it counts, so a rule that matches it must
// name that panel too: the tree layer counts Masteries by node name, and a wildcard rule would
// hand the same bonus to every panel in the game.
const thresholdWordings = [...lines.keys()].filter(line => /at least \d+ \w+ Masteries allocated$/.test(line));
assert.ok(thresholdWordings.length, 'expected the Mastery threshold wordings of the shipped export');
expect(thresholdWordings.filter(line => !/ Life Masteries allocated$/.test(line)), [],
  'a Mastery threshold outside the Life panel needs its own bonus in passiveTotals');
expect(rules.filter(rule => rule[1] === 'lifePerAllocated').map(rule => rule[0].source),
  [/^(\d+)% more Maximum Life if you have at least (\d+) Life Masteries allocated$/.source],
  'the Mastery threshold rule must name the panel it counts');

console.log(`Passive coverage: ${rules.length} rules, ${produced.size} stat keys, ${Object.keys(labels).length} labels.`);
console.log(`${mappedLines}/${totalLines} official stat lines mapped across ${nodes.length} nodes;` +
  ` ${nodesWithStats} nodes and ${effectsWithStats} of ${effects.length} Mastery effects change the character.`);
