// Gate: an Orb of Regret is reachable in play, and spending one refunds a passive.
//
// Nothing grants an Orb of Regret directly - it is only ever rolled from the random loot pool
// (CURRENCY.regret has a minimum loot stage of 3, and rewardItems() rolls the eligible pool on every
// completed run). It is also the only way to refund a passive once the quest refund points are spent:
// refundPassive() spends quest points first, then one Orb. So the refund path is only real if the
// roll can produce the Orb. A test that pre-loads currency and calls refundPassive() proves nothing
// about play, which is why this one goes through start()/completeRun().
//
// This proves reachability AND rate: the 2026-12-05 user decision made Orbs plannable, so
// every map clear now rolls one directly at ~6%, and the assertions below keep the chain
// earning one quickly instead of only "eventually".
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph',
  'passives', 'campaign', 'weapon-bases', 'engine', 'gems-reference', 'gems'];
const engine = files.map(name =>
  readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');
// The loot roll is random, so the run replaces it with a fixed sequence: the same clears, drawing the
// same currency, every time this gate runs.
const code = `let __seed=20261204;
Math.random=()=>{__seed=(__seed*1103515245+12345)&0x7fffffff;return __seed/0x7fffffff;};
${engine}`;

function run(scenario) {
  const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, console, crypto: { randomUUID }, localStorage: storage });
  vm.runInContext(code, context);
  return vm.runInContext(scenario, context);
}

const result = run(`
  // A character who has run the campaign to the end and spent every quest refund point, so the only
  // refund left costs an Orb. The tree holds exactly one leaf, allocated from the class start node.
  state = starter('Regret', 'duelist', false);
  delete state.campaign;
  state.clears.fill(3);
  state = migrate(state);
  state.level = 100;
  state.gear.weapon = makeItem('weapon', 96, 'rare');
  const tree = state.passiveTree;
  tree.allocated = [];
  tree.refundsSpent = passiveQuestTotals()[1];
  assert.equal(refundBalance(), 0, 'every quest refund point is spent');
  assert.equal(amount('regret'), 0, 'the character holds no Orb of Regret');

  const root = passiveStartId(tree);
  const leaf = PASSIVE_NODES[root].links.find(id => PASSIVE_NODES[id].kind !== 'start');
  assert.ok(leaf, 'the class start has a passive to refund');
  assert.equal(allocatePassive(leaf), '', 'the leaf is allocated next to the class start');
  const points = passivePoints();

  // 1. The refund is genuinely blocked: no free points, no Orb.
  assert.match(passiveRefundProblem(leaf), /Orb of Regret/,
    'a refund with no refund points and no Orb is refused: ' + passiveRefundProblem(leaf));

  // 2. Earn the Orb from the real loot roll - no give(), no direct grant, only the normal path.
  const map = { tier: 10, rarity: 'magic', quality: 5, scarabs: [], mods: [], repeat: false };
  let clears = 0;
  while (amount('regret') < 1 && clears < 400) {
    Object.assign(state.cash, { spark: 4, compass: 4, chisel: 4, scrap: 4 });
    state.mapWins[8] = 1;
    const preview = encounterData('map', 9, map);
    assert.equal(start('map', 9, map), '', preview.name + ' can be started');
    completeRun(state.active, { ...preview, survival: 2 });
    clears++;
  }
  assert.ok(amount('regret') >= 1,
    'the map loot pool rolls an Orb of Regret within 400 clears (took ' + clears + ')');
  assert.ok(clears <= 60,
    'the direct per-clear roll brings the first Orb within 60 clears (took ' + clears + ')');
  // Sustained rate: 150 more clears keep producing Orbs. At the 6% direct roll the
  // expectation is roughly one per 15; the band is wide to allow pool tuning.
  const beforeMore = amount('regret');
  for (let i = 0; i < 150; i++) {
    Object.assign(state.cash, { spark: 4, compass: 4, chisel: 4, scrap: 4 });
    const again = encounterData('map', 9, map);
    assert.equal(start('map', 9, map), '', 'clear ' + i + ' can be started');
    completeRun(state.active, { ...again, survival: 2 });
  }
  const perClear = (amount('regret') - beforeMore) / 150;
  assert.ok(perClear >= 0.02 && perClear <= 0.25,
    'the Orb rate stays plannable at ' + perClear.toFixed(4) + ' per clear over 150 more');
  const held = amount('regret');

  // 3. Spend it through the normal passive action, and check what a refund is supposed to do.
  assert.equal(refundPassive(leaf), '', 'the refund runs once an Orb is held');
  assert.equal(amount('regret'), held - 1, 'one Orb is consumed');
  assert.equal(tree.refundsSpent, passiveQuestTotals()[1],
    'no free quest refund point was used instead of the Orb');
  assert.ok(!tree.allocated.includes(leaf), 'the passive leaves the tree');
  assert.equal(passivePoints(), points + 1, 'the skill point comes back');
  assert.equal(validSave(state), true, 'the state after an Orb refund is a legal save');

  // 4. And it persists: the vm owns the save round trip, the browser smoke does not have to.
  state = migrate(JSON.parse(JSON.stringify(state)));
  assert.equal(amount('regret'), held - 1, 'the Orb count survives a save round trip');
  assert.ok(!state.passiveTree.allocated.includes(leaf), 'and so does the empty slot');
  JSON.stringify({ clears, orbsRolled: held, leaf });
`);

console.log('Orb of Regret reachability tests passed.', result);
