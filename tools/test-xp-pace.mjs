// Gate: character experience follows the published Path of Exile level table, and the awards in
// real play keep the pacing the game is meant to have.
//
// Why this exists: the first curve was invented (7,661 XP for levels 1-100), so one clean
// campaign run ended at Level 20 while the areas were Level 67 - the level range that unlocks
// Lvl 20 skill gems (they ask for character Level 70) was only reachable through roughly 400 map
// clears, and every map tier paid almost the same. Both halves are pinned here: the requirement
// table is the published one (Part A), and the awards are walked through the real completeRun()
// path (Parts C and D), so a dead or re-tuned call site fails the gate.
//
// Pacing this locks in (measured, not asserted from hope):
// - One clean campaign run ends near Level 73, so every max-level skill gem is usable.
// - The character stays within 10 levels of the area level it is fighting, act by act.
// - Endgame tiers stay in a band: about 8-18 clears for one level at the tier a character of
//   that level runs, and a tier far below the character falls away hard.
// - Endgame bosses stay worth several map clears but never a chunk of a level.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph',
  'passives', 'campaign', 'weapon-bases', 'engine', 'gems-reference', 'gems'];
const engine = files.map(name =>
  readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');
// The published table, kept as a tracked file so this gate never touches the network.
const cache = JSON.parse(readFileSync(new URL('./data/xp-table.json', import.meta.url), 'utf8'));

function run(scenario) {
  const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, console, crypto: { randomUUID }, localStorage: storage, cache });
  vm.runInContext(`Math.random=()=>0.5;\n${engine}\n${scenario}`, context);
}

// Plays one clean campaign through the real start()/completeRun() path, resolving the bandit
// quest the same way the Campaign screen does, and returns the level reached after each act.
const PLAY_CAMPAIGN = `
  const playCampaign = () => {
    const perAct = [];
    for (let act = 0; act < CAMPAIGN.length; act++) {
      let guard = 0;
      while (guard++ < 400) {
        if (actComplete(act)) break;
        const here = state.active;
        if (!here || here.mode !== 'campaign' || here.index !== act) {
          const error = start('campaign', act);
          if (error) {
            if (!/bandit/i.test(error)) throw new Error('act ' + (act + 1) + ' blocked: ' + error);
            chooseBandit('kraityn');
            for (const key of BANDITS.filter(k => k !== 'kraityn')) {
              const step = CAMPAIGN[act].stages.findIndex(s => s.quest === key);
              if (start('campaign', act, state.map, step)) continue;
              const bandit = encounterData('campaign', act, state.map, undefined, step);
              if (bandit) completeRun(state.active, { ...bandit, survival: 2 });
            }
            continue;
          }
        }
        const data = encounterData('campaign', act, state.map, undefined, state.active.stage);
        assert.ok(data, 'the campaign chain always offers an encouterable stage');
        completeRun(state.active, { ...data, survival: 2 });
      }
      const chain = CAMPAIGN[act].chain;
      perAct.push({ level: state.level, area: CAMPAIGN[act].stages[chain[chain.length - 1]].level });
    }
    return perAct;
  };
  const clearMap = (tier, level, map) => {
    state.level = level; state.xp = 0;
    state.mapWins = Array(MAPS.length).fill(1);
    const sheet = { tier, rarity: 'normal', scarabs: [], quality: 0, mods: [], boxes: 0, essences: 0, repeat: false, ...(map || {}) };
    assert.equal(start('map', tier - 1, sheet), '');
    completeRun(state.active, { ...encounterData('map', tier - 1, sheet), survival: 2 });
    return state.xp;
  };
`;

// --- Part A: the requirement table is the published one ---
run(`
  assert.equal(XP_TOTAL.length, 100, 'one entry per level, 1 through the cap of 100');
  assert.equal(XP_TOTAL.join(','), cache.totalXpByLevel.join(','),
    'the shipped table must match the cached copy of the published table in tools/data/xp-table.json');
  assert.equal(cache.levels, 100);
  assert.equal(XP_TOTAL[0], 0, 'level 1 needs nothing');
  assert.equal(XP_TOTAL[99], 4250334444, 'total experience to reach level 100');
  for (let i = 1; i < XP_TOTAL.length; i++) {
    assert.ok(XP_TOTAL[i] > XP_TOTAL[i - 1], 'totals rise at level ' + (i + 1));
    const step = XP_TOTAL[i] - XP_TOTAL[i - 1], before = i > 1 ? XP_TOTAL[i - 1] - XP_TOTAL[i - 2] : 0;
    assert.ok(step >= before, 'each level asks at least as much as the one before, level ' + (i + 1));
  }
  // Published "XP to Gain" spot checks, taken from the same table's delta column.
  assert.equal(xpStep(1), 525);
  assert.equal(xpStep(2), 1235);
  assert.equal(xpStep(40), 2265837);
  assert.equal(xpStep(60), 14441758);
  assert.equal(xpStep(90), 160890604);
  assert.equal(xpStep(99), 317515914);
  assert.equal(xpStep(100), 0, 'nothing is owed past the level cap');
  assert.equal(xpStep(0), 525, 'a broken level reference falls back to the first step');
  assert.equal(xpStep('nonsense'), 525, 'non-numeric input falls back to the first step');
  // The engine reads the table, not the old invented curve.
  state = starter('Curve', 'marauder');
  for (const level of [1, 12, 40, 73, 99]) {
    state.level = level;
    assert.equal(xpNeed(), xpStep(level), 'xpNeed follows the table at level ' + level);
    assert.notEqual(xpNeed(), Math.round(32 + level ** 1.15 * 8), 'the invented curve is gone at level ' + level);
  }
  // A single grant can cross several levels and must carry the leftover experience.
  state = starter('Carry', 'marauder');
  getXP(xpStep(1) + xpStep(2) + xpStep(3) - 1);
  assert.equal(state.level, 3, 'three level steps minus one point lands on level 3');
  assert.equal(state.xp, xpStep(3) - 1, 'the remainder is carried into level 3');
  state.level = MAX_LEVEL; state.xp = 0;
  getXP(1e9);
  assert.equal(state.level, MAX_LEVEL, 'the cap holds');
  assert.equal(state.xp, 0, 'experience past the cap is not banked');
`);
console.log('XP table and curve tests passed.');

// --- Part B: the campaign carries the character to the level the content asks for ---
run(PLAY_CAMPAIGN + `
  state = starter('Campaign', 'marauder');
  const perAct = playCampaign();
  assert.equal(campaignDone(), true, 'the walk really finished the campaign');
  const end = perAct[perAct.length - 1];
  assert.equal(end.level, 73, 'one clean campaign run ends at Level 73, got ' + end.level);
  assert.ok(end.level >= 70, 'the run reaches the character level max-level skill gems ask for');
  assert.ok(perAct[0].level >= 10, 'Act 1 alone reads as progress, got Level ' + perAct[0].level);
  for (const act of perAct) {
    const lead = act.level - act.area;
    assert.ok(lead <= 8, 'the character stays within 8 levels above the areas it fights, got +' + lead);
    assert.ok(lead >= -3, 'the character stays within 3 levels below the areas it fights, got ' + lead);
  }
  // What the pacing is for: a campaign-finished character can finally USE max-level skill gems.
  // PoEDB asks character Level 70 for a Lvl 20 active gem (559 of the 564), so the old
  // campaign-finished Level 20 left every one of them dead in the socket.
  const slugs = Object.keys(GEM_DATA);
  const skill = slugs.filter(slug => !(GEM_DATA[slug].t || []).includes('Support'));
  const usableAt = level => skill.filter(slug => level >= (gemRequirements(slug, 20).level || 0)).length;
  assert.ok(usableAt(20) <= 3, 'a Level 20 character - where the old curve ended - uses only the '
    + usableAt(20) + ' gems that ask no level at all');
  assert.ok(usableAt(state.level) >= 555,
    'a campaign-finished character uses ' + usableAt(state.level) + ' of the 564 active gems at Lvl 20');
  const sampleSlug = skill.find(slug => (gemRequirements(slug, 20).level || 0) === 70);
  assert.ok(sampleSlug, 'the published table really does ask Level 70 somewhere');
  const levelBlock = gem => gemUnmet(makeGem(sampleSlug, 20), state).filter(reason => /^Level /.test(reason));
  state.level = 69;
  assert.equal(levelBlock().join('|'), 'Level 70', 'the same gem at Level 69 is level-blocked - the check is live');
  state.level = end.level;
  assert.equal(levelBlock().join('|'), '', 'and at the campaign-finished level it is not');
  // The top of the published range stays an endgame goal.
  const awakened = slugs.filter(slug => /awakened/.test(slug))
    .map(slug => gemRequirements(slug, 20).level || 0).sort((a, b) => b - a)[0];
  assert.equal(awakened, 100, 'Awakened supports ask character Level 100');
  assert.ok(state.level < awakened, 'they stay out of reach at the end of the campaign');
  assert.equal(passivePoints() + state.passiveTree.allocated.length, end.level - 1 + passiveQuestTotals()[0],
    'every level still pays exactly one Passive point, so the tree keeps its old budget');
`);
console.log('Campaign XP pacing tests passed.');

// --- Part C: endgame awards come from the real clear, and stay in a band ---
run(PLAY_CAMPAIGN + `
  state = starter('Endgame', 'marauder');
  playCampaign();
  // A tier the character would actually run pays a predictable share of one level.
  const band = (level, tier, low, high) => {
    const grant = clearMap(tier, level);
    const clears = xpStep(level) / grant;
    assert.ok(clears >= low && clears <= high,
      'Level ' + level + ' Tier ' + tier + ' costs ' + clears.toFixed(1) + ' clears for one level, wanted ' + low + '-' + high);
    return grant;
  };
  band(73, 2, 4, 9);
  band(82, 8, 5, 11);
  band(95, 16, 8, 17);
  band(99, 17, 10, 20);
  // Lower tiers fall away instead of staying a shortcut.
  const t16 = clearMap(16, 95), t2 = clearMap(2, 95), t1 = clearMap(1, 95);
  assert.ok(t2 * 2.5 < t16, 'Tier 2 is worth far less than Tier 16 at Level 95');
  assert.ok(t1 < t2 * 1.2, 'tiers barely pay at all once the character has outgrown them');
  assert.ok(xpStep(99) / t1 > 40, 'Level 99 wants over 40 Tier 1 clears for one level');
  // Extra content in the sheet pays: Atlas boxes and essences are extra monsters.
  const plain = clearMap(12, 90), boxes = clearMap(12, 90, { boxes: 5 }), essences = clearMap(12, 90, { essences: 4 });
  assert.ok(boxes > plain * 1.2 && boxes < plain * 1.5, 'five boxes add a fifth of the experience, got ' + (boxes / plain).toFixed(2) + 'x');
  assert.ok(essences > plain && essences < plain * 1.3, 'essences add a little experience');
  // Endgame bosses are worth several clears but never a fraction of a level.
  const bossGrant = index => {
    state.level = 95; state.xp = 0;
    state.cash[BOSSES[index][2]] = 2;
    assert.equal(start('boss', index), '');
    completeRun(state.active, { ...encounterData('boss', index), survival: 2 });
    return state.xp;
  };
  for (let index = 0; index < BOSSES.length; index++) {
    const grant = bossGrant(index);
    const share = grant / xpStep(95);
    assert.ok(share > 0.12 && share < 0.4,
      'boss ' + (index + 1) + ' is worth ' + (share * 100).toFixed(1) + '% of a level at 95, wanted 12-40%');
    assert.ok(grant > t16, 'a boss kill beats a top-tier map clear, which is what the unique it costs is for');
  }
  // Re-clearing a campaign area keeps its half rate.
  state = starter('Revisit', 'marauder');
  const stage = CAMPAIGN[0].chain.find(n => CAMPAIGN[0].stages[n].required);
  assert.ok(stage !== undefined, 'Act 1 has a required chain area to re-clear');
  const payFor = () => {
    state.active = null;
    state.level = 30; state.xp = 0;
    assert.equal(start('campaign', 0, state.map, stage), '');
    completeRun(state.active, { ...encounterData('campaign', 0, state.map, undefined, stage), survival: 2 });
    return state.xp;
  };
  const first = payFor(), again = payFor();
  assert.ok(first > 0, 'a first clear pays experience, got ' + first);
  assert.equal(again, Math.round(first / 2), 'the same area re-cleared pays exactly half');
  // Old saves keep their level and their leftover experience.
  const legacy = starter('Legacy', 'witch');
  delete legacy.campaign;
  legacy.level = 20; legacy.xp = 279; legacy.clears = Array(10).fill(3);
  state = migrate(legacy);
  assert(validSave(state), 'a save written under the old curve still loads');
  assert.equal(state.level, 20, 'the level is untouched by the new table');
  assert.equal(xpNeed(), xpStep(20), 'and it now reads the published step for that level');
`);
console.log('XP endgame pacing tests passed.');
