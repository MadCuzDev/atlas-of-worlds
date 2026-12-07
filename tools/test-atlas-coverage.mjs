// Atlas coverage gate. The Atlas tree is the one system where most shipped data does nothing on
// purpose, so what this gate protects is the honesty of that claim: a node's badge, the legend and
// the tooltip note are all derived from how many of its official lines the generator's rules reach,
// and a regeneration that quietly lost wiring would look identical in the browser.
//
// The invariant, stated once: a node's `u` (node.missing in src/atlas-graph.js) equals the number of
// its official lines that NO rule in tools/read-atlas-export.mjs maps to an engine stat. `u` is a
// count, not an index, so this gate re-derives the number by running the generator's own
// engineStats() over the node's lines rather than trusting a slice of the text array. Reproduce the
// same counts, tiered by what wiring them would cost, with tools/atlas-line-audit.mjs; docs/ATLAS-GAPS.md
// is the written state.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => readFileSync(path.join(root, name), 'utf8');

// The rules table is taken out of the generator by position, not by a lazy regex: its regex literals
// contain brackets, so the first inner `]` is not the end of the array. engineStats() is lifted the
// same way, so the gate tests the shipped mapping rather than a copy of it.
const generator = read('tools/read-atlas-export.mjs');
const rulesAt = generator.indexOf('const rules = [');
const statsAt = generator.indexOf('function engineStats');
const rulesEnd = generator.lastIndexOf('];', statsAt);
const statsTail = generator.slice(statsAt);
const statsClose = statsTail.match(/\r?\n\}/);
const statsEnd = statsAt + statsTail.indexOf(statsClose[0]) + statsClose[0].length;
assert.ok(rulesAt >= 0 && rulesEnd > rulesAt && statsAt > rulesEnd && statsEnd > statsAt,
  'expected the rules table and engineStats() of tools/read-atlas-export.mjs');
const exportRules = vm.runInNewContext(
  generator.slice(rulesAt, rulesEnd + 1) + '\n' + generator.slice(statsAt, statsEnd) + '\n;({rules:rules,engineStats:engineStats})'
);
assert.ok(exportRules.rules.length >= 15, 'expected the shipped Atlas rule table, saw ' + exportRules.rules.length);

const graphSource = read('src/atlas-graph.js');
const ctx = { Math, Object, JSON, Number, String, Array, Set, Map, RegExp };
vm.createContext(ctx);
// One script, because a vm script's top-level const is not a property of the context object.
const shipped = vm.runInContext(read('src/atlas-tree.js') + '\n' + graphSource +
  '\n;({nodes:ATLAS_NODES,stats:ATLAS_STATS,sim:ATLAS_SIM,allocatable:ATLAS_ALLOCATABLE,' +
  'points:ATLAS_TREE.points,note:atlasNote,simulated:atlasSimulation,implemented:atlasImplemented});', ctx);
const nodes = shipped.nodes;
const wired = node => exportRules.engineStats(node.text || []);

// 1. the bookkeeping cannot drift: `u` is exactly the count of lines no rule maps, and the node's
// stat bundle is exactly what those rules produce.
const drift = [];
for (const [id, node] of Object.entries(nodes)) {
  if (!(node.text || []).length) continue;
  const made = wired(node);
  const unruly = node.text.length - made.mapped;
  if (unruly !== (node.missing || 0))
    drift.push(id + ' ' + node.name + ': u=' + (node.missing || 0) + ' unruly=' + unruly);
  // JSON on the left on purpose: the node objects come from a vm context, so their prototypes are
  // that context's and would never compare equal to objects built in this realm.
  assert.deepEqual(JSON.parse(JSON.stringify(node.stats || {})), JSON.parse(JSON.stringify(made.stats)),
    'Atlas node ' + id + ' carries a stat bundle the rules do not produce');
}
assert.deepEqual(drift, [], 'Atlas nodes whose `u` disagrees with the generator rules');
const silent = Object.values(nodes).filter(node => (node.text || []).length && (node.missing || 0) > node.text.length);
assert.deepEqual(silent.map(node => node.id), [],
  'nodes claiming more unwritten lines than they carry, which would hide the wording and its badge');
// Mastery nodes are the one case where `u` is not a line count: the official export ships them with
// no effects at all, so they carry a single flag and no text. Pinned, because the label a player
// reads depends on that shape.
const masteries = Object.values(nodes).filter(node => node.kind === 'mastery');
assert.equal(masteries.length, 149, 'expected the 149 Mastery nodes of the official Atlas export');
assert.deepEqual(masteries.filter(node => (node.text || []).length || Object.keys(node.stats || {}).length || node.missing !== 1)
  .map(node => node.id), [], 'Mastery nodes carrying effects the official Atlas export does not give them');
assert.deepEqual(masteries.filter(node =>
  !shipped.note(node).startsWith('Not implemented · the official Atlas export gives no effects')).map(node => node.id), [],
  'Mastery nodes that do not say the export gives them no effects');
assert.deepEqual(Object.values(nodes).filter(node => node.kind !== 'mastery' && !(node.text || []).length && (node.missing || 0))
  .map(node => node.id), [], 'non-Mastery nodes flagged as unwritten while carrying no official text');

// 2. every declared key is read by the map model, and no node is wired to an undeclared one. A key
// that atlasEffects() never reads would light up a node that still changes nothing.
const keys = Object.keys(shipped.stats);
assert.ok(keys.length >= 18, 'expected the 18 shipped Atlas stat keys, saw ' + keys.length);
const unread = keys.filter(key => !new RegExp("percent\\('" + key + "'\\)").test(graphSource));
assert.deepEqual(unread, [], 'ATLAS_STATS keys that atlasEffects() never reads');
const used = new Set();
for (const node of Object.values(nodes)) for (const key of Object.keys(node.stats || {})) used.add(key);
assert.deepEqual([...used].filter(key => !keys.includes(key)), [],
  'nodes wired to a key ATLAS_STATS does not declare');

// 3. the paint agrees with the rules: 'full' only when every line is mapped, 'none' only when none
// is, 'partial' only when both exist. Derived from the rules, not from `u`.
const badge = [];
for (const [id, node] of Object.entries(nodes)) {
  if (node.kind === 'start' || node.kind === 'mastery' || !(node.text || []).length) continue;
  const live = wired(node).mapped;
  const want = live === 0 ? 'none' : live === node.text.length ? 'full' : 'partial';
  if (shipped.sim[id] !== want) badge.push(id + ' ' + node.name + ': painted ' + shipped.sim[id] + ', rules say ' + want);
}
assert.deepEqual(badge, [], 'Atlas nodes whose simulation badge contradicts the rules');
// The label has to be visible, not only computed: an unimplemented node says so in its own note.
const unlabelled = Object.entries(nodes)
  .filter(([id, node]) => shipped.sim[id] === 'none' && shipped.implemented(node))
  .map(([id]) => id);
assert.deepEqual(unlabelled, [], 'Atlas nodes that change nothing but are not labelled as such');

// 4. floors, so a regeneration cannot quietly lose Atlas wiring. These are the shipped graph's
// counts; docs/ATLAS-GAPS.md says what the rest of the tree still waits on.
const liveLines = Object.values(nodes).reduce((sum, node) => sum + wired(node).mapped, 0);
const deadLines = Object.values(nodes).reduce((sum, node) => sum + (node.text || []).length - wired(node).mapped, 0);
const liveNodes = Object.values(nodes).filter(node => (node.text || []).length && !(node.missing || 0)).length;
assert.equal(Object.keys(nodes).length, 1118, 'the shipped Atlas graph has 1118 nodes');
assert.equal(shipped.allocatable, 968, 'expected 968 allocatable Atlas nodes');
assert.equal(shipped.points, 150, 'expected the official 150 Atlas point budget');
assert.ok(liveLines >= 243, 'expected at least 243 Atlas modifier lines to reach the map model, saw ' + liveLines);
assert.ok(liveNodes >= 233, 'expected at least 233 fully simulated Atlas nodes, saw ' + liveNodes);
assert.ok(deadLines <= 869, 'expected at most 869 unconsumed Atlas lines, saw ' + deadLines);
assert.equal(shipped.note(nodes[Object.keys(nodes).find(id => shipped.sim[id] === 'none' && nodes[id].text.length)]),
  'Not implemented · this node does not change your Maps yet.',
  'an unimplemented Atlas node must say so in its note');

console.log('Atlas coverage: ' + exportRules.rules.length + ' rules, ' + keys.length + ' stat keys, ' +
  used.size + ' used by nodes.');
console.log(liveLines + '/' + (liveLines + deadLines) + ' official modifier lines reach the map model across ' +
  liveNodes + ' fully simulated nodes; ' + deadLines + ' lines stay labelled, ' +
  Object.values(shipped.sim).filter(state => state === 'none').length + ' nodes change nothing.');
