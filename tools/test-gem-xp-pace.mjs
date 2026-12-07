// Gate: gem levelling pace meets the agreed targets, cleared runs actually grant the XP, and a
// gem is never levelled into a state the character cannot use.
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
// Those targets are about experience, so the fixture spends its passive points like a player
// does: an unallocated character is deliberately held at a low gem level by Part C's rule.
//
// Part C pins the user rule from 2026-12-07: "do not automatically level up a gem if it would
// make it unusable". A gem's own requirements climb with its level, so a gem left to run ahead of
// the character switches its own skill off. Experience is banked instead, and the held levels are
// handed back when the character grows or pays the attribute the listing asks for.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph',
  'passives', 'campaign', 'weapon-bases', 'engine', 'gems-reference', 'gems'];
const engine = files.map(name =>
  readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');

// Spending passive points the way the screen does: one at a time, outward from the class start.
// Attributes only come from this tree, so a fixture that needs a character able to use a Lvl 20
// gem has to walk the Strength and Dexterity the official listing asks for.
const treeFixture = `
function allocateNextPassive() {
  const t = state.passiveTree, root = passiveStartId(t);
  const seen = new Set(t.allocated.concat([root]));
  for (const id of t.allocated.concat([root])) {
    for (const next of PASSIVE_NODES[id].links) {
      if (seen.has(next) || PASSIVE_NODES[next].kind === 'start') continue;
      const node = PASSIVE_NODES[next];
      const choice = node.kind === 'mastery' ? (node.effects[0] || {}).id : '';
      if (!allocatePassive(next, choice)) return true;
    }
  }
  return false;
}
function spendPointsUntil(stopWhen) {
  while (passivePoints() > 0 && !stopWhen()) if (!allocateNextPassive()) break;
  return stopWhen();
}
`;

function run(scenario) {
  const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, console, crypto: { randomUUID }, localStorage: storage });
  vm.runInContext(`Math.random=()=>0.5;\n${engine}\n${treeFixture}\n${scenario}`, context);
  return vm.runInContext('undefined', context);
}

// --- Part A: the pace curve the game now uses ---
run(`
  state = starter('Pacer', 'marauder', true);
  // An adult character that has spent its points, so the requirement hold (Part C) is not what is
  // being measured here: this part is about how fast experience walks the level ladder.
  state.level = 100;
  const gem = state.gear.weapon.gems.find(g => g && g.kind === 'gem');
  assert.ok(gem, 'the starter character has a socketed gem');
  spendPointsUntil(() => gemUsableCeiling(gem.slug, gemCharacter()) >= 20);
  assert.equal(gemUsableCeiling(gem.slug, gemCharacter()), 20,
    'a character with its points spent can use a level 20 ' + GEM_DATA[gem.slug].n + ' gem');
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
  spendPointsUntil(() => gemUsableCeiling(entry.gem.slug, gemCharacter()) >= 15);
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

// --- Part C: a gem is never levelled into something the character cannot use ---
run(`
  state = starter('Held', 'marauder', true);
  const gem = state.gear.weapon.gems.find(g => g && g.kind === 'gem');
  assert.ok(gem, 'the starter character has a socketed gem');
  assert.equal(state.level, 1, 'the fixture is a level 1 character');
  assert.ok(gemUsableCeiling(gem.slug, gemCharacter()) < 20,
    'a level 1 character cannot use a level 20 gem, ceiling is ' + gemUsableCeiling(gem.slug, gemCharacter()));
  for (let i = 1; i <= 40; i++) {
    awardGemXpForTier(16);
    assert.equal(gemUnmet(gem, gemCharacter()).length, 0,
      'clear ' + i + ': the socketed gem is still usable - auto-levelling must never lock it out');
    assert.ok(gem.level <= gemUsableCeiling(gem.slug, gemCharacter()),
      'clear ' + i + ': never above the usable ceiling (' + gem.level + ' > ' + gemUsableCeiling(gem.slug, gemCharacter()) + ')');
  }
  const stuck = gem.level;
  assert.ok(stuck < 20, 'a level 1 character is never handed a level 20 gem, got ' + stuck);
  assert.equal(gem.xp, 40 * gemRunXp(16), 'every point of experience is banked, not wasted');
  const label = gemXpLabel(gemXpProgress(gem.slug, gem.level, gem.xp, gemCharacter()));
  assert.ok(label.startsWith('held at Lvl'), 'the row says why the level stopped: ' + label);
  // The character grows: the held levels come back, up to what the new character can use.
  state.level = 100;
  syncGemLevels();
  assert.ok(gem.level > stuck, 'a level-up hands back held levels: ' + stuck + ' -> ' + gem.level);
  assert.equal(gem.level, gemUsableCeiling(gem.slug, gemCharacter()),
    'and it stops exactly at the new ceiling');
  assert.equal(gemUnmet(gem, gemCharacter()).length, 0, 'still usable at that level');
  // Spending points on the attribute the listing asks for releases the rest, with no further XP.
  const partial = gem.level;
  spendPointsUntil(() => gemUsableCeiling(gem.slug, gemCharacter()) >= 20);
  assert.equal(gem.level, 20,
    'the tree paid the missing attributes, so the banked experience walks the gem to 20: ' + partial + ' -> ' + gem.level);
  assert.equal(gemUnmet(gem, gemCharacter()).length, 0, 'and it is usable at level 20');
  // Banked experience past the gem's own level is now a normal save shape, not a corrupt one: a
  // rejected save is a lost character, so the checker must never treat it as one.
  state.gemStash.push({ ...makeGem('fireball', 1, gemRunXp(16) * 50), id: 'kept-held' });
  assert.ok(validSave(state), 'a gem holding more experience than its level still saves');
  const kept = JSON.parse(JSON.stringify(state)).gemStash.slice(-1)[0];
  assert.equal(kept.level, 1, 'and it comes back at the held level, not the experience level');
  // A gem already ahead of the character (an older save, or a regret roll that took the attributes
  // back) is left exactly where it is: this rule only ever raises, it never demotes.
  state = starter('Stuck', 'marauder', true);
  const ahead = makeGem('fireball', 20, 0);
  assert.ok(ahead && ahead.level === 20, 'fireball reaches gem level 20 in its listing');
  assert.ok(gemUnmet(ahead, gemCharacter()).length, 'a level 20 fireball is unusable at character level 1');
  addGemXp(ahead, gemRunXp(16));
  assert.equal(ahead.level, 20, 'levelling it does not demote it - the row and its badge carry the reason');
`);
console.log('Gem requirement-hold tests passed (a gem is never levelled into unusable).');
