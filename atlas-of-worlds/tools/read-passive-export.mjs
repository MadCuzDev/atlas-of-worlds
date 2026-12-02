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
  [/^(\d+)% increased Physical Damage with Two Handed Melee Weapons$/, 'twoHandPhys'],
  [/^Attacks with Two Handed Melee Weapons deal (\d+)% increased Damage with Hits and Ailments$/, 'twoHandHit'],
  [/^(\d+)% increased Attack(?: and Cast)? Speed$/, 'speed'],
  [/^(\d+)% increased Attack Speed with Two Handed Melee Weapons$/, 'twoHandSpeed'],
  [/^(\d+)% increased Critical Strike Chance$/, 'crit'],
  [/^(\d+)% increased Global Critical Strike Chance$/, 'crit'],
  [/^\+(\d+)% to (?:Global )?Critical Strike Multiplier$/, 'multi'],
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
  [/^Ignore all Movement Penalties from Armour$/, 'ignoreArmourMovement']
];
function simulatorStats(lines) {
  const stats = {};
  for (const line of lines) {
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
      } else if (key === 'elementCap' || key === 'elementResistance') {
        stats[first.toLowerCase() + (key === 'elementCap' ? 'Cap' : 'Res')] = Number(value);
      } else {
        stats[key] = value === undefined ? 1 : Number(value);
      }
      break;
    }
  }
  return stats;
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
const keystoneRules = {
  preciseDamage: ['Precise Technique', /^(\d+)% more Attack Damage if Accuracy Rating is higher than Maximum Life$/],
  bloodLife: ['Blood Magic', /^(\d+)% more maximum Life$/],
  acrobaticsConversion: ['Acrobatics', /at (\d+)% of their value$/],
  acrobaticsCap: ['Acrobatics', /^Maximum Chance to Dodge Spell Hits is (\d+)%$/],
  magebaneDexterity: ['Magebane', /per (\d+) Dexterity$/]
};
const keystoneValues = Object.fromEntries(Object.entries(keystoneRules).map(([key, [name, pattern]]) => {
  const match = keystoneLines(name).map(line => line.match(pattern)).find(Boolean);
  if (!match || Number(match[1]) <= 0) throw new Error('Missing supported keystone effect for ' + name);
  return [key, Number(match[1])];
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
  'Unwavering Stance': 'unwavering'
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
  unwavering: 'You cannot evade enemy attacks or be stunned.'
};
for (const name of Object.keys(simulatedKeystones)) keystoneLines(name);

// Board scaling: orbit units to board pixels, centred on the class starts.
const SCALE = 0.45;
const unitPositions = new Map();
for (const node of mainNodes) unitPositions.set(node.skill, position(node));
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
for (const [x, y] of unitPositions.values()) {
  minX = Math.min(minX, x); minY = Math.min(minY, y);
  maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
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
  const lines = statLines(node);
  const stats = simulatorStats(lines);
  if (Object.keys(stats).length) entry.s = stats;
  if (lines.length) entry.l = lines;
  if (node.isMastery) {
    entry.e = (node.masteryEffects || []).map(effect => {
      const effectSource = nodesById.get(effect.effect);
      const text = (effect.stats || (effectSource ? effectSource.stats : []) || [])
        .flatMap(line => String(line).split('\n').map(value => value.trim()).filter(Boolean));
      const mods = simulatorStats(text);
      const out = { i: String(effect.effect), t: text };
      if (Object.keys(mods).length) out.s = mods;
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
    edges.push({ a: String(a.skill), b: String(b.skill), d: 'M' + pa[0] + ' ' + pa[1] + ' A' + radius + ' ' + radius + ' 0 0 ' + sweep + ' ' + pb[0] + ' ' + pb[1] });
  } else {
    edges.push({ a: String(a.skill), b: String(b.skill), d: 'M' + pa[0] + ' ' + pa[1] + ' L' + pb[0] + ' ' + pb[1] });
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

writeFileSync(path.join(root, 'src', 'passive-reference.js'),
  'const POE_PASSIVE_REFERENCE=' + JSON.stringify({ classes, keystoneValues, share }, null, 2) + ';\n', 'utf8');
writeFileSync(path.join(root, 'src', 'passive-tree.js'),
  '// Generated from the official GGG passive tree export data.json by tools/read-passive-export.mjs.\n' +
  '// Do not edit; regenerate instead. Export sha256 ' + hash + '.\n' +
  'const PASSIVE_TREE=' + JSON.stringify({ board, nodes: outNodes, edges }) + ';\n', 'utf8');

const counts = {};
for (const entry of Object.values(outNodes)) counts[entry.k] = (counts[entry.k] || 0) + 1;
console.log('Wrote src/passive-reference.js and src/passive-tree.js.');
console.log('sha256', hash);
console.log('nodes', Object.keys(outNodes).length, counts, 'edges', edges.length, 'board', board);
