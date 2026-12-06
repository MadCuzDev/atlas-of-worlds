// Passive stat-line audit (lead tool, read-only). Reads the generator's rules table and the
// shipped tree exactly like tools/test-passive-coverage.mjs, then groups every OFFICIAL stat
// line that no rule maps yet into wording families, with how often each family appears and how
// many nodes or Mastery effects would start changing the character if the family were mapped.
// This is the ground truth behind docs/BACKLOG.md's passive coverage line: it says what is left,
// not what a subagent believed. Run: node tools/passive-line-audit.mjs [top]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => readFileSync(path.join(root, name), 'utf8');

const generator = read('tools/read-passive-export.mjs');
const rules = vm.runInNewContext('[' + generator.match(/\nconst rules = \[([\s\S]*?)\n\];/)[1] + ']');
const tree = vm.runInNewContext(read('src/passive-tree.js') + '\nPASSIVE_TREE;');

// Every line with where it occurs, so a family can be judged by the nodes it would wake up.
// The generated tree keys nodes by id in the map; the entry itself has no id field.
const occurrences = new Map();
const bump = (line, id, kind) => {
  if (!occurrences.has(line)) occurrences.set(line, { count: 0, nodes: new Set(), kinds: new Set() });
  const seen = occurrences.get(line);
  seen.count++;
  seen.nodes.add(id);
  seen.kinds.add(kind);
};
for (const [id, node] of Object.entries(tree.nodes)) {
  for (const line of node.l || []) bump(line, id, node.k);
  for (const effect of node.e || []) for (const line of effect.t || []) bump(line, id, node.k);
}

const unmapped = [];
for (const [line, info] of occurrences) {
  if (rules.some(rule => rule[0].test(line))) continue;
  unmapped.push({ line, ...info });
}

// Family key: the wording with every number replaced, so "+14% to Cold Resistance" and
// "+8% to Cold Resistance" are one family.
const familyKey = line => line.replace(/\d+(?:\.\d+)?/g, '#');
const families = new Map();
for (const entry of unmapped) {
  const key = familyKey(entry.line);
  if (!families.has(key)) families.set(key, { key, lines: 0, nodes: new Set(), kinds: new Set(), samples: [] });
  const family = families.get(key);
  family.lines += entry.count;
  for (const id of entry.nodes) family.nodes.add(id);
  for (const kind of entry.kinds) family.kinds.add(kind);
  if (family.samples.length < 2) family.samples.push(entry.line);
}

const top = Number(process.argv[2] || 60);
const sorted = [...families.values()].sort((a, b) => b.lines - a.lines || a.key.length - b.key.length);
const totalLines = [...occurrences.values()].reduce((sum, info) => sum + info.count, 0);
const mapped = [...occurrences.entries()].filter(([line]) => rules.some(rule => rule[0].test(line)))
  .reduce((sum, [, info]) => sum + info.count, 0);

console.log(`Stat lines: ${totalLines} total, ${mapped} mapped, ${totalLines - mapped} unmapped`);
console.log(`${unmapped.length} distinct unmapped lines in ${families.size} wording families.\n`);

// A node or effect is woken only when the family is the last one it needs, so report both the
// reach (how many carriers hold at least one unmapped line of this family) and the share of
// carriers whose every unmapped line belongs to families listed above it.
let wakeNodes = new Set(), wakeEffects = 0;
for (const family of sorted.slice(0, top)) {
  console.log(String(family.lines).padStart(5) + '  ' + String(family.nodes.size).padStart(4) + ' nodes  [' +
    [...family.kinds].join(',') + ']  ' + family.key + (family.samples.length > 1 ? '   e.g. ' + family.samples[0] : ''));
}

// How many carriers would go live if every family listed above were mapped.
const covered = new Set(sorted.slice(0, top).map(family => family.key));
const carriers = [];
for (const [id, node] of Object.entries(tree.nodes)) {
  const own = (node.l || []).filter(line => !rules.some(rule => rule[0].test(line)));
  if (own.length) carriers.push({ id, k: node.k, need: own });
  for (const effect of node.e || []) {
    const need = (effect.t || []).filter(line => !rules.some(rule => rule[0].test(line)));
    if (need.length) carriers.push({ id: id + '/' + effect.i, k: 'mastery', need });
  }
}
const ready = carriers.filter(carrier => carrier.need.every(line => covered.has(familyKey(line))));
const partial = carriers.filter(carrier => carrier.need.some(line => covered.has(familyKey(line))));
console.log(`\nTop ${top} families would make ${ready.length} carriers fully live and ${partial.length} partly live` +
  ` out of ${carriers.length} carriers with something unmapped.`);
const kinds = {};
for (const carrier of ready) kinds[carrier.k] = (kinds[carrier.k] || 0) + 1;
console.log('Carrier kinds among fully live carriers: ' +
  Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(', '));
