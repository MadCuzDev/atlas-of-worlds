// Gate: the Atlas lines about Maps found, and the lines about Monsters in your Maps, change the Map
// you actually run.
//
// tools/test-atlas-coverage.mjs counts which official lines the generator maps to engine stats; this
// gate pins what those stats DO, because a counted key that is read nowhere is exactly the failure the
// coverage counts cannot see. Two hooks are under test:
//
//   "% increased Maps found in your Maps" (44 lines) and "Tier N-N Maps found have X% chance to
//   become 1 tier higher" (14 lines): a game that commissions a Map from the device for currency
//   cannot hand out a stack of Map items, so a Map the Atlas found is a run that charges nothing, and
//   a Map found a tier higher is the same run at the next tier - held to the tier ladder the device
//   list uses, so it cannot skip ahead of the tier you have cleared.
//
//   "Monsters in your Maps have X% more Life" (1 line) and "... deal X% more Damage" (1 line): the
//   Map's own monster health and hit, so they multiply the same hp/pressure the run estimate reads.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph',
  'passives', 'campaign', 'weapon-bases', 'engine', 'gems-reference', 'gems'];
const engine = files.map(name =>
  readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');
// The rolls are random, so the scenarios set Math.random themselves: found, not found, and the
// tier-up roll all become fixed answers.
const code = `let __seed=20261207;
Math.random=()=>{__seed=(__seed*1103515245+12345)&0x7fffffff;return __seed/0x7fffffff;};
${engine}`;

function run(scenario) {
  const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, console, crypto: { randomUUID }, localStorage: storage });
  vm.runInContext(code, context);
  return vm.runInContext(scenario, context);
}

const result = run(`
  state = starter('AtlasMaps', 'witch', false);
  delete state.campaign;
  state.clears.fill(3);
  state = migrate(state);
  // The campaign is walked to its end by the counts the resolver itself uses, because validSave only
  // allows an active Map run on a character who finished Act X.
  for (let i = 0; i < 10; i++) state.clears[i] = chainLength(i);
  state.level = 100;
  state.gear.weapon = makeItem('weapon', 96, 'rare');
  assert.equal(validSave(state), true, 'the seeded endgame character is a legal save by itself');

  // A Map with a real device price, so "costs nothing" means something.
  const map = { tier: 3, rarity: 'magic', quality: 20, scarabs: ['scarabA'], mods: [], repeat: false };
  const price = mapPrice(map);
  assert.ok(price.length >= 2, 'the device charges for this Map: ' + JSON.stringify(price));
  for (const [key, n] of price) give(key, n + 40);
  const wallet = () => price.reduce((total, [key]) => total + amount(key), 0);
  const charged = price.reduce((total, [, n]) => total + n, 0);
  assert.ok(wallet() > charged, 'the character can afford several runs');

  // Which official nodes carry the four keys, measured from the shipped tree rather than from a
  // wording guess, so a regeneration that renames a rule changes this test instead of hiding it.
  const carries = key => Object.values(ATLAS_NODES)
    .filter(node => ((node.stats || {})[key] || 0) > 0);
  const supplyNodes = carries('mapSupply'), tierNodes = carries('mapTierUp');
  assert.ok(supplyNodes.length >= 44, 'expected 44 Map-supply lines, saw ' + supplyNodes.length);
  assert.ok(tierNodes.length >= 14, 'expected 14 Map tier-up lines, saw ' + tierNodes.length);
  assert.ok(carries('monsterLife').length >= 1 && carries('monsterDamage').length >= 1,
    'the monster scaling keys are wired to nodes');

  // Allocation goes through the real connectivity rule: a node is granted with the chain atlasRoute
  // gives - every node between it and the Atlas start, the node itself last - so every state below is
  // a save the shipped validator accepts.
  state.mapWins.fill(10);
  const chainOf = id => atlasRoute(id);
  const grant = id => { state.atlas.allocated = []; for (const step of chainOf(id)) if (!state.atlas.allocated.includes(step)) state.atlas.allocated.push(step); };
  assert.ok(chainOf(supplyNodes[0].id).length > 1, 'a Map-supply node is reachable from the Atlas start');

  // 1. With nothing allocated the device always charges, and a Map is never free.
  state.mapWins[0] = 1;
  Math.random = () => 0; // the most favourable roll there is
  const paid = wallet();
  assert.equal(start('map', 2, map), '', 'Tier 3 can be run: ' + JSON.stringify(encounterData('map', 2, map)));
  assert.equal(state.active.index, 2, 'the run is the tier that was asked for');
  assert.equal(wallet(), paid - charged,
    'an unallocated Atlas pays the full device price');
  state.active = null;

  // 2. A Map the Atlas found costs nothing and stays at the tier asked for when supply cannot
  // raise it: this chain grants supply but no tier-up roll.
  const supplyNode = supplyNodes.find(node =>
    !chainOf(node.id).some(id => (ATLAS_NODES[id].stats || {}).mapTierUp));
  grant(supplyNode.id);
  const supply = atlasEffects().mapSupply;
  assert.ok(supply >= 1, 'node ' + supplyNode.id + ' grants Map supply: ' + supply);
  assert.equal(atlasEffects().mapTierUp, 0, 'the granted chain grants no tier-up chance');
  const beforeSupply = wallet();
  Math.random = () => 0;
  assert.equal(start('map', 2, map), '', 'Tier 3 can be run with supply allocated');
  assert.equal(wallet(), beforeSupply, 'a Map the Atlas found charges no currency');
  assert.equal(state.active.index, 2, 'supply alone does not move the run up a tier');
  assert.equal(validSave(state), true, 'the free run is still a legal save');
  state.active = null;

  // 3. A Map found can arrive a tier higher, and its run keeps the tier/index pair a save requires.
  const tierNode = tierNodes.find(node => (node.stats || {}).mapTierUp >= 5);
  grant(tierNode.id);
  const tierUp = atlasEffects().mapTierUp;
  assert.ok(tierUp >= 5, 'node ' + tierNode.id + ' grants a tier-up chance: ' + tierUp);
  const beforeTier = wallet();
  Math.random = () => 0;
  assert.equal(start('map', 2, map), '', 'Tier 3 can be run with a tier-up node allocated');
  assert.equal(state.active.index, 3, 'the found Map arrived at Tier 4');
  assert.equal(state.active.map.tier, 4, 'and the run carries that tier');
  assert.equal(validSave(state), true, 'a tier-up run round-trips through validSave');
  assert.equal(wallet(), beforeTier, 'a found Map charges nothing whatever its tier');
  state.active = null;

  // 4. It cannot climb the ladder for free: Tier 5 is locked, so the found Map stays at Tier 4.
  state.mapWins[3] = 0;
  assert.equal(tierUnlocked(5), false, 'Tier 5 is behind the ladder');
  Math.random = () => 0;
  assert.equal(start('map', 3, { ...map, tier: 4 }), '', 'Tier 4 can be run');
  assert.equal(state.active.index, 3, 'the found Map is held to the unlocked ladder');
  assert.equal(state.active.map.tier, 4, 'and not silently promoted');
  state.active = null;

  // 5. A roll that finds nothing pays the price, so the stat is a rate and not a switch.
  state.mapWins[3] = 1;
  state.atlas.allocated = [supplyNode.id];
  const beforeMiss = wallet();
  Math.random = () => 0.999999;
  assert.equal(start('map', 2, map), '', 'Tier 3 can be run on an unfavourable roll');
  assert.equal(wallet(), beforeMiss - charged,
    'a Map that was not found is commissioned as usual');
  assert.equal(state.active.index, 2, 'and stays at the tier asked for');
  state.active = null;

  // 6. The monster scaling lines land on the Map's own health and hit, one direction each.
  state.atlas.allocated = [];
  const plain = encounterData('map', 2, map);
  const lifeNode = carries('monsterLife')[0];
  state.atlas.allocated = [lifeNode.id];
  const tougher = encounterData('map', 2, map);
  const life = lifeNode.stats.monsterLife;
  assert.ok(life > 0, 'node ' + lifeNode.id + ' grants Monster Life');
  assert.ok(Math.abs(tougher.hp - plain.hp * (1 + life / 100)) < 1e-6,
    'Monster Life scales the Map health: ' + plain.hp + ' -> ' + tougher.hp);
  assert.ok(Math.abs(tougher.pressure - plain.pressure) < 1e-6,
    'Monster Life does not also change the Map damage');
  const damageNode = carries('monsterDamage')[0];
  state.atlas.allocated = [damageNode.id];
  const harder = encounterData('map', 2, map);
  assert.ok(Math.abs(harder.pressure - plain.pressure * (1 + damageNode.stats.monsterDamage / 100)) < 1e-6,
    'Monster Damage scales the Map damage: ' + plain.pressure + ' -> ' + harder.pressure);
  // The downgrade half of the official wording is deliberately not simulated, and the node says so.
  const weaker = Object.values(ATLAS_NODES).find(node =>
    (node.text || []).some(line => /Monsters in your Maps deal \\d+% less Damage/.test(line)));
  assert.ok(weaker && !((weaker.stats || {}).monsterDamage),
    'the less-Damage wording stays unimplemented instead of being read backwards');
  assert.match(atlasNote(weaker), /Partly implemented/,
    'and its node is labelled as only partly simulated');
  state.atlas.allocated = [];

  JSON.stringify({
    supplyNodes: supplyNodes.length, tierNodes: tierNodes.length, supply, tierUp,
    life, damage: damageNode.stats.monsterDamage, weakerNode: weaker.name
  });
`);

console.log('Atlas Map-supply and monster-scaling tests passed.', result);
