// Gate: gem levelling pace meets the agreed targets, and cleared runs actually grant the XP.
//
// The earlier implementation carried an award function that nothing in the game called, so
// in real play a socketed gem gained ZERO experience while a unit test that called the
// function directly stayed green. Part B therefore walks the real completeRun() path and
// pins the exact grant from a real map clear - a dead call site fails this gate.
//
// Targets (user decision 2026-12-05, "get new gems ready quickly"):
// - 40 top-tier (T16) clears walk a fresh gem 1 -> 20; 39 of them do not.
// - A fresh gem is at Lvl 15 after one T16 clear, and passes Lvl 15 within a handful of T10s.
// - Low tiers stay slow: 40 T5 clears do not reach Lvl 14.
// - A full campaign (10 acts x 5 stages) brings fresh gems to roughly Lvl 9.
// - Gems kept in the stash gain nothing until they are socketed again.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph',
  'passives', 'campaign', 'engine', 'gems-reference', 'gems'];
const engine = files.map(name =>
  readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');

function run(scenario) {
  const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, console, crypto: { randomUUID }, localStorage: storage });
  vm.runInContext(`Math.random=()=>0.5;\n${engine}\n${scenario}`, context);
  return vm.runInContext('undefined', context);
}

// --- Part A: the pace curve the game now uses ---
run(`
  state = starter('Pacer', 'marauder', true);
  const gem = state.gear.weapon.gems.find(g => g && g.kind === 'gem');
  assert.ok(gem, 'the starter character has a socketed gem');
  const walk = (tier, clears) => {
    gem.xp = 0; gem.level = 1;
    for (let i = 0; i < clears; i++) awardGemXpForTier(tier);
    return gem.level;
  };
  assert.equal(walk(16, 40), 20, '40 T16 clears walk a fresh gem 1 -> 20');
  assert.ok(walk(16, 39) < 20, '39 T16 clears do not reach 20');
  assert.equal(walk(16, 1), 15, 'one T16 clear puts a fresh gem at Lvl 15');
  assert.ok(walk(10, 8) >= 15, 'eight T10 clears pass Lvl 15');
  assert.ok(walk(10, 4) <= 14, 'four T10 clears stay below Lvl 15');
  assert.ok(walk(5, 40) <= 13, '40 T5 clears stay at Lvl 13 or below - low tiers stay slow');
  gem.xp = 0; gem.level = 1;
  for (let act = 0; act < 10; act++) for (let s = 0; s < 5; s++) awardGemXpForTier((act + 1) / 2.6);
  assert.ok(gem.level >= 8 && gem.level <= 10,
    'a full campaign lands near Lvl 9, got ' + gem.level);
  state.gemStash.push({ id: 'kept-1', slug: 'fireball', level: 1, xp: 0, quality: 0, kind: 'gem' });
  awardGemXpForTier(16);
  assert.equal(state.gemStash[0].xp, 0, 'a kept gem gains nothing while it is unsocketed');
`);
console.log('Gem XP pace curve tests passed.');

// --- Part B: the award is wired into real play, not only callable from tests ---
run(`
  state = starter('Wired', 'duelist', false);
  delete state.campaign;
  state.clears.fill(3);
  state = migrate(state);
  state.level = 100;
  const entry = getSocketedGems()[0];
  assert.ok(entry, 'the migrated character has a socketed gem');
  const map = { tier: 16, rarity: 'magic', quality: 0, scarabs: [], mods: [], repeat: false };
  state.mapWins[8] = 1;
  const preview = encounterData('map', 9, map);
  assert.equal(start('map', 9, map), '', 'the map can be started: ' + (preview && preview.name));
  const before = entry.gem.xp;
  completeRun(state.active, { ...preview, survival: 2 });
  assert.equal(entry.gem.xp - before, gemRunXp(16),
    'one cleared map at tier 16 grants exactly gemRunXp(16) - the grant lives in completeRun, not just in tests');
  assert.ok(entry.gem.level >= 15, 'and the fresh gem jumps to Lvl 15 from that single clear');
`);
console.log('Gem XP wiring tests passed (grant proven through completeRun).');
