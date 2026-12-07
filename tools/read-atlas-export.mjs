import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Usage: node tools/read-atlas-export.mjs [path/to/atlastree-export/data.json]
// Reads an official GGG atlas tree export (data.json from grindinggear/atlastree-export)
// and rewrites src/atlas-tree.js (the playable graph: layout, connections, stats) and
// src/atlas-art.js (sprite rectangles for the official sheets in assets/tree).
// Defaults to the atlas.json export checked into this repository.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const input = process.argv[2] || path.join(root, 'atlas.json');
const raw = readFileSync(input, 'utf8').replace(/\r\n/g, '\n');
const source = JSON.parse(raw);
const hash = createHash('sha256').update(raw).digest('hex');
if (!source.nodes || !source.groups || !source.constants || !source.sprites) {
  throw new Error('Expected the standard Path of Exile atlas tree export.');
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
// The export hangs the whole tree off a nameless "root" entry that has no skill
// id, no icon and no stats. The first real node below it is the Atlas start node
// the official screen draws with its own sprite.
const rootNode = source.nodes.root;
if (!rootNode || !Array.isArray(rootNode.out) || rootNode.out.length !== 1) {
  throw new Error('Expected a single root node in the atlas export.');
}
const startSkill = Number(rootNode.out[0]);
if (!nodesById.has(startSkill)) throw new Error('Atlas start node ' + startSkill + ' missing from the export.');

// Mastery nodes are the only nodes without connections: the official screen
// floats them over the node they belong to, so they are kept for display and
// matched to their host by distance. Everything else has to sit in a group.
const mainNodes = [...nodesById.values()].filter(node => node.group !== undefined && source.groups[node.group]);
if (mainNodes.length + 1 !== Object.keys(source.nodes).length) {
  throw new Error('Atlas export contains nodes without a usable group.');
}

function position(node) {
  const group = source.groups[node.group];
  const angle = angleTables[node.orbit][node.orbitIndex];
  if (angle === undefined) throw new Error('Missing orbit angle for node ' + node.skill);
  const radians = angle * Math.PI / 180;
  const radius = orbitRadii[node.orbit];
  return [group.x + Math.sin(radians) * radius, group.y - Math.cos(radians) * radius];
}

// Engine stat rules: every key here is consumed by atlasTotals() in src/engine.js.
// Anything the incremental map model cannot express stays out of this table and
// is reported on the node as not implemented.
//
// Match shape. Most rules match the WHOLE line, because the export also carries near misses that
// mean something else ("Additional Strongboxes in your Maps" is extra content, "Strongboxes in your
// Maps have X% increased Chance to be Revealed" is not). The two tail-matched rules are therefore
// deliberately narrower than the exact rule beside them: on the official export each reaches fewer
// lines than the exact rule it generalises, so a tail match cannot silently widen a count. The
// map-supply and monster-scaling rules below match a whole line with the number as the wildcard.
const rules = [
  [/^Your Maps have \+(\d+)% (?:\[SurpassChance\|Surpassing Chance\] )?to contain a Strongbox$/, 'strongbox'],
  [/^Your Maps have \+(\d+)% (?:\[SurpassChance\|Surpassing Chance\] )?to contain a Shrine$/, 'shrine'],
  [/^Your Maps have \+(\d+)% (?:\[SurpassChance\|Surpassing Chance\] )?to contain an Imprisoned Monster$/, 'essence'],
  [/^Imprisoned Monsters in your Maps have (\d+)% chance to have an additional Essence$/, 'essence'],
  [/^Imprisoned Monsters in your Maps have (\d+)% chance to have (\d+) additional Essences$/, m => ['essenceMany', Number(m[1]) * Number(m[2])]],
  [/^Essences found in your Maps have (\d+)% chance to be a tier higher$/, 'essenceTier'],
  [/^(\d+)% increased Rarity of Items found in your Maps$/, 'rarity'],
  [/^(\d+)% increased Pack Size in your Maps$/, 'packSize'],
  [/^(\d+)% increased number of Magic Monsters in your Maps$/, 'magic'],
  [/^(\d+)% increased number of Rare Monsters in your Maps$/, 'rare'],
  [/^(\d+)% increased effect of Explicit Modifiers on your Maps$/, 'mapEffect'],
  [/^(\d+)% increased (?:effect|duration) of Shrine Buffs on players granted by Shrines in your Maps$/, 'shrineEffect'],
  [/^(\d+)% increased Quantity of Items contained in Strongboxes in your Maps$/, 'boxLoot'],
  [/^Strongboxes opened in your Maps have (\d+)% chance to be openable again$/, 'boxAgain'],
  [/^Your Maps have \+(\d+)% (?:\[SurpassChance\|Surpassing Chance\] )?to contain Sacred Flora$/, 'harvest'],
  // Content counts, whole line or trailing tail. The tail forms appear in the export as
  // "Additional Shrines in your Maps" and "Additional Strongboxes in your Maps", the same content
  // the exact forms above describe; they reach 3 and 1 lines, fewer than the 22 and 15 the exact
  // forms reach, so the pair cannot inflate a count.
  [/^(?:Additional|Extra) (Shrines|Strongboxes) in your Maps$/, (m, what) => [what === 'Shrines' ? 'shrine' : 'strongbox', 100]],
  [/^(?:Additional|Extra) Imprisoned Monsters in your Maps$/, () => ['essence', 100]],
  // How many Maps the Atlas gives you (src/engine.js mapSupply) and how often one arrives a tier
  // higher (mapTierUp). Both are per Map award, not per Map modifier, which is why they sit apart
  // from the content-count rules above.
  [/^(\d+)% increased Maps found in your Maps$/, 'mapSupply'],
  [/^Tier \d+-\d+ Maps found have (\d+)% chance to become 1 tier higher$/, 'mapTierUp'],
  [/^Unique Monsters in your Maps have (\d+)% increased Item Rarity$/, 'rarity'],
  // Monster scaling inside a Map, matched per direction on purpose: the export carries both "more
  // Life" and "less Life", and only the increases reach the engine.
  [/^Monsters in your Maps have (\d+)% more Life$/, 'monsterLife'],
  [/^Monsters in your Maps deal (\d+)% more Damage$/, 'monsterDamage']
];
function engineStats(lines) {
  const stats = {};
  let mapped = 0;
  for (const line of lines) {
    for (const [pattern, rule] of rules) {
      const match = line.match(pattern);
      if (!match) continue;
      // A rule normally names its engine key and takes the line's first number. A rule whose wording
      // carries a number of objects rather than a percentage returns both key and value itself.
      const [key, value] = typeof rule === 'function' ? rule(match) : [rule, Number(match[1])];
      if (!(value > 0)) continue;
      stats[key] = (stats[key] || 0) + value;
      mapped++;
      break;
    }
  }
  return { stats, mapped };
}
function statLines(node) {
  return (node.stats || []).flatMap(line => String(line).split('\n').map(text => text.trim()).filter(Boolean));
}

// Board scaling: orbit units to board pixels, matching the official 0.5 zoom
// level whose sprite sheets are checked into assets/tree.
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

const kindOf = node =>
  node.skill === startSkill ? 'start' :
  node.isWormhole ? 'gateway' :
  node.isMastery ? 'mastery' :
  node.isKeystone ? 'keystone' :
  node.isNotable ? 'notable' : 'small';

const linked = new Set();
for (const node of mainNodes) {
  for (const raw of [...(node.out || []), ...(node.in || [])]) {
    const other = nodesById.get(Number(raw));
    if (other && other.group !== undefined && source.groups[other.group]) linked.add(node.skill);
  }
}

const outNodes = {};
for (const node of mainNodes) {
  const [x, y] = px(unitPositions.get(node.skill));
  const kind = kindOf(node);
  const entry = { k: kind, x, y };
  if (node.name) entry.n = node.name;
  if (node.icon) entry.i = node.icon;
  const lines = statLines(node);
  const { stats, mapped } = engineStats(lines);
  if (Object.keys(stats).length) entry.s = stats;
  if (lines.length) entry.l = lines;
  const missing = lines.length - mapped;
  if (kind === 'mastery') entry.u = 1;
  else if (missing) entry.u = missing;
  if (node.isMultipleChoiceVariant) entry.v = 1;
  if (node.flavourText) entry.f = node.flavourText.join(' ');
  if (node.reminderText) entry.r = node.reminderText.join(' ');
  outNodes[String(node.skill)] = entry;
}

// Mastery hosts: the connected node each mastery floats over, matched by the
// short line the official screen draws between them.
const connectedNodes = mainNodes.filter(node => linked.has(node.skill));
for (const node of mainNodes) {
  if (!node.isMastery) continue;
  const [x, y] = unitPositions.get(node.skill);
  let best = null, bestDistance = Infinity;
  for (const other of connectedNodes) {
    const [ox, oy] = unitPositions.get(other.skill);
    const distance = Math.hypot(x - ox, y - oy);
    if (distance < bestDistance) { bestDistance = distance; best = other; }
  }
  if (!best || bestDistance > 600) throw new Error('Mastery node ' + node.skill + ' has no host within reach.');
  outNodes[String(node.skill)].h = String(best.skill);
}

// Edges: out/in lists plus the explicit long links the export lists in
// `connections`, which join nodes across group boundaries (including the two
// ends of each Atlas Gateway). Same-orbit links become arc paths.
const included = new Set(Object.keys(outNodes));
const edgePairs = new Map();
function addEdge(a, b) {
  if (a === b) return;
  if (!included.has(String(a)) || !included.has(String(b))) return;
  const key = [a, b].sort((x, y) => x - y).join(':');
  if (!edgePairs.has(key)) edgePairs.set(key, [nodesById.get(a), nodesById.get(b)]);
}
for (const node of mainNodes) {
  for (const raw of [...(node.out || []), ...(node.in || [])]) addEdge(node.skill, Number(raw));
  for (const link of node.connections || []) addEdge(node.skill, Number(link.to));
}
const edges = [];
for (const [a, b] of edgePairs.values()) {
  const pa = px(unitPositions.get(a.skill));
  const pb = px(unitPositions.get(b.skill));
  if (a.group === b.group && a.orbit === b.orbit && a.orbit > 0 && a.skill !== startSkill && b.skill !== startSkill) {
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

// Visual metadata for the official atlas sprite sheets (assets/tree, the
// export's 0.5 zoom level). Sprites are keyed by the icon paths on the nodes.
const ZOOM = '0.5';
const ZOOM_LEVELS = [0.1246, 0.2109, 0.2972, 0.3835, 0.5];
// The official screen paints one large map image behind the tree and swaps the
// sheet per zoom band. This build keeps only the 0.2972 sheet: at full zoom the
// 0.5 sheet alone is 5184 pixels square, which costs more to decode than it is
// worth, and 3081 pixels stays sharp enough; swapping bands mid zoom re-decodes
// a megabyte image and stutters, so there is exactly one band to pick.
const BG_BANDS = [0.2972];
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
sheetFor('wormholeActive');
const disabledSkills = sheetFor('normalInactive');
sheetFor('notableInactive');
sheetFor('keystoneInactive');
sheetFor('wormholeInactive');
const masterySheet = sheetFor('mastery');
const frameSheet = sheetFor('frame');
const startSheet = sheetFor('startNode');
const groupSheet = sheetFor('groupBackground');
const lineSheet = sheetFor('line');

const coords = {
  small: {}, smallOff: {}, notable: {}, notableOff: {}, keystone: {}, keystoneOff: {},
  gateway: {}, gatewayOff: {}, mastery: {}
};
const sheetBucket = { small: 'normal', notable: 'notable', keystone: 'keystone', gateway: 'wormhole' };
for (const node of mainNodes) {
  if (node.skill === startSkill) continue;
  const bucket = kindOf(node);
  if (bucket === 'mastery') {
    coords.mastery[node.icon] = rectOf(masterySheet, node.icon);
    continue;
  }
  const category = sheetBucket[bucket];
  // The export draws every Atlas Gateway from one shared sprite keyed by the
  // literal "Wormhole", while the node itself carries a blank icon path.
  const plate = bucket === 'gateway' ? 'Wormhole' : node.icon;
  coords[bucket][node.icon] = rectOf(spriteTable(category + 'Active'), plate);
  coords[bucket + 'Off'][node.icon] = rectOf(spriteTable(category + 'Inactive'), plate);
}
const namedCoords = (sheet, keys) => Object.fromEntries(keys.map(key => [key, rectOf(sheet, key)]));
const groupBackgrounds = [];
for (const group of Object.values(source.groups)) {
  if (!group.background || !group.background.image) continue;
  const rect = groupSheet.coords[group.background.image];
  if (!rect) throw new Error('Missing group background ' + group.background.image);
  const [x, y] = px([group.x, group.y]);
  groupBackgrounds.push({ i: group.background.image, x: Math.round(x - rect.w / 2), y: Math.round(y - rect.h / 2), w: rect.w, h: rect.h });
}
const startRect = rectOf(startSheet, 'AtlasPassiveSkillScreenStart');
const [startX, startY] = px(unitPositions.get(startSkill));
if (!startRect[2]) throw new Error('Atlas start sprite has no size: ' + JSON.stringify(startRect));
const mapArt = BG_BANDS.map(zoom => {
  const sheet = source.sprites.atlasBackground[String(zoom)];
  if (!sheet) throw new Error('Missing atlas background sheet at zoom ' + zoom);
  // A sheet drawn at zoom z covers w screen pixels, so w*SCALE/z board units.
  const size = Math.round(sheet.w * SCALE / zoom);
  // The official screen centres this one map image on the Atlas start node, so the
  // renderer places it from that centre rather than tiling it across the board.
  return { zoom, size, x: Math.round(startX - size / 2), y: Math.round(startY - size / 2) };
});
const atlasArt = {
  sheetSize: {
    atlasSkills: [activeSkills.w, activeSkills.h], atlasSkillsOff: [disabledSkills.w, disabledSkills.h],
    atlasMastery: [masterySheet.w, masterySheet.h], atlasFrame: [frameSheet.w, frameSheet.h],
    atlasLine: [lineSheet.w, lineSheet.h], atlasGroupBg: [groupSheet.w, groupSheet.h]
  },
  coords,
  frame: namedCoords(frameSheet, ['PSSkillFrame', 'PSSkillFrameActive', 'PSSkillFrameHighlighted',
    'NotableFrameUnallocated', 'NotableFrameCanAllocate', 'NotableFrameAllocated',
    'KeystoneFrameUnallocated', 'KeystoneFrameCanAllocate', 'KeystoneFrameAllocated',
    'WormholeFrameUnallocated', 'WormholeFrameCanAllocate', 'WormholeFrameAllocated', 'WormholeFrameHighlight']),
  line: { Active: rectOf(lineSheet, 'LineConnectorActive'), Normal: rectOf(lineSheet, 'LineConnectorNormal'), Intermediate: rectOf(lineSheet, 'LineConnectorIntermediate') },
  groupBgKeys: Object.fromEntries(Object.entries(groupSheet.coords).map(([key, rect]) => [key, [rect.x, rect.y, rect.w, rect.h]])),
  groupBgs: groupBackgrounds,
  start: { rect: startRect, x: startX - startRect[2] / 2, y: startY - startRect[3] / 2 },
  mapArt
};

const totals = {};
for (const entry of Object.values(outNodes)) {
  for (const [key, value] of Object.entries(entry.s || {})) totals[key] = (totals[key] || 0) + value;
}
const counts = {};
for (const entry of Object.values(outNodes)) counts[entry.k] = (counts[entry.k] || 0) + 1;
const implemented = Object.values(outNodes).filter(entry => entry.s && Object.keys(entry.s).length).length;

writeFileSync(path.join(root, 'src', 'atlas-tree.js'),
  '// Generated from the official GGG atlas tree export atlas.json by tools/read-atlas-export.mjs.\n' +
  '// Do not edit; regenerate instead. Export sha256 ' + hash + '.\n' +
  'const ATLAS_TREE=' + JSON.stringify({
    board, start: String(startSkill), points: (source.points && source.points.totalPoints) || 150,
    version: '3_30', nodes: outNodes, edges
  }) + ';\n', 'utf8');
writeFileSync(path.join(root, 'src', 'atlas-art.js'),
  '// Generated from the official GGG atlas tree export atlas.json by tools/read-atlas-export.mjs.\n' +
  '// Sprite rectangles for the official sheets in assets/tree (0.5 zoom level). Do not edit.\n' +
  'const ATLAS_ART=' + JSON.stringify(atlasArt) + ';\n', 'utf8');

console.log('Wrote src/atlas-tree.js and src/atlas-art.js.');
console.log('sha256', hash);
console.log('nodes', Object.keys(outNodes).length, counts, 'edges', edges.length, 'board', board);
console.log('implemented nodes', implemented, 'engine stat totals', totals);
