// Behavioural proof for the passive tree: a stat line that the model implements must change
// the character in exactly the way its wording says, and a node the model does not
// implement must change nothing at all. Runs the real engine in a vm, the way the browser
// loads it, and only allocates single-stat sources so each difference is attributable.
// Run: node tools/test-passive-effects.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const code = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph',
  'passives', 'campaign', 'engine', 'gems-reference', 'gems']
  .map(name => readFileSync(path.join(root, 'src', name + '.js'), 'utf8')).join('\n');
const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
vm.runInContext('Math.random=()=>0.5;\n' + code, context);

const results = vm.runInContext(`
  state = starter('Tester','marauder',false);
  const gear = state.gear;
  const empty = {classId:'marauder',allocated:[],masteries:{},socketed:{},jewels:[],refundsSpent:0};
  const tree = (ids=[], masteries={}) => ({...empty, classId:'marauder', allocated:[...ids], masteries});

  // A single source for one stat key: a node, or a Mastery effect, that carries that key
  // plus nothing that touches the number being measured (ignore lists the keys proven not
  // to feed it). Multi-mod sources are recorded so a reviewer can see what came along.
  const used = {};
  const source = (key, ignore = []) => {
   const carries = stats => Object.hasOwn(stats, key) && stats[key] > 0 &&
    Object.keys(stats).every(k => k === key || ignore.includes(k));
   const record = found => { used[key] = { label: found.label, keys: found.keys }; return found; };
   const node = Object.values(PASSIVE_NODES).find(n => carries(n.stats || {}));
   if (node) return record({ label: node.name, keys: Object.keys(node.stats),
    ids: [node.id], masteries: {}, value: node.stats[key] });
   for (const n of Object.values(PASSIVE_NODES)) {
    if (n.kind !== 'mastery') continue;
    const effect = (n.effects || []).find(e => carries(e.stats || {}));
    if (effect) return record({ label: n.name + ' / ' + effect.text.join(' '),
     keys: Object.keys(effect.stats), ids: [n.id], masteries: { [n.id]: effect.id },
     value: effect.stats[key] });
   }
   return null;
  };
  const withStat = (key, ignore = []) => { const s = source(key, ignore);
   return s ? { s, built: build(gear, tree(s.ids, s.masteries)) } : null; };
  // Same source, measured again against whatever gem is equipped right now.
  const apply = s => build(gear, tree(s.ids, s.masteries));

  const equipGem = slug => {
   const gem = { ...makeGem(slug, 20, 0), id: 'probe-' + slug };
   state.gear.weapon.gems[0] = gem;
   state.activeGemId = gem.id;
   return gem;
  };

  const report = {};
  const plain = build(gear, tree());
  report.start = { life: plain.life, dps: plain.dps, ehp: plain.ehp, mana: plain.mana,
   speed: plain.speed, clear: plain.clearTimeFactor, crit: plain.crit };

  // 1. A flat life node adds exactly its life.
  const lifeNode = source('life');
  const withLife = build(gear, tree(lifeNode.ids, lifeNode.masteries));
  report.life = { node: lifeNode.label, value: lifeNode.value, before: plain.life, after: withLife.life };

  // 2. Action rate follows the active gem: Cast Speed drives a spell, Attack Speed an attack.
  equipGem('fireball');
  const spell = build(gear, tree());
  const spellCast = withStat('castSpeed'), spellAttack = withStat('speed');
  report.spell = { tags: computeGemStats().tags, isSpell: computeGemStats().isSpell,
   speed: spell.speed, casts: spell.casts, dps: spell.dps,
   castValue: spellCast.s.value, castSpeed: spellCast.built.speed, castDps: spellCast.built.dps,
   attackValue: spellAttack.s.value, attackSpeed: spellAttack.built.speed,
   attackDps: spellAttack.built.dps };

  equipGem('cleave');
  const attack = build(gear, tree());
  const attackCast = withStat('castSpeed'), attackSpeed = withStat('speed');
  report.attack = { isSpell: computeGemStats().isSpell, speed: attack.speed, dps: attack.dps,
   castValue: attackCast.s.value, speedAfterCast: attackCast.built.speed,
   attackValue: attackSpeed.s.value, speedAfterAttack: attackSpeed.built.speed,
   dpsAfterAttack: attackSpeed.built.dps };

  // 3. A typed damage multiplier only meets damage of that type.
  equipGem('fireball');
  const spellBaseline = build(gear, tree()).dps;
  const spellFire = withStat('fireDamage'), spellCold = withStat('coldDamage');
  report.typedDamage = { gem: 'fireball', typed: computeGemStats().typed, dps: spellBaseline,
   fireValue: spellFire.s.value, dpsWithFire: spellFire.built.dps,
   coldValue: spellCold.s.value, dpsWithCold: spellCold.built.dps };

  // 4. Spell and Attack Critical Strike Chance feed different gems.
  const spellCrit = withStat('spellCrit'), attackCrit = withStat('attackCrit');
  report.crit = { gem: 'fireball', spell: spellBaseline && spell.crit,
   spellValue: spellCrit.s.value, critWithSpell: spellCrit.built.crit,
   attackValue: attackCrit.s.value, critWithAttack: attackCrit.built.crit };

  // 5. Chaos Resistance reaches the sheet and raises Effective HP. Measured with the same
  // gem equipped on both sides, since recovery (and so EHP) scales with the active gem.
  const chaosBase = build(gear, tree());
  const chaos = withStat('chaosRes');
  report.chaos = { value: chaos.s.value, before: chaosBase.chaosResist, after: chaos.built.chaosResist,
   ehp: chaosBase.ehp, ehpAfter: chaos.built.ehp };

  // 6. Movement Speed shortens a clear; Area of Effect only shortens an AoE gem's clear.
  equipGem('cleave');
  const move = withStat('movementSpeed'), area = withStat('areaOfEffect');
  report.clear = { gem: 'cleave', tags: computeGemStats().tags,
   clear: build(gear, tree()).clearTimeFactor,
   moveValue: move.s.value, clearAfterMove: move.built.clearTimeFactor,
   areaValue: area.s.value, clearAfterArea: area.built.clearTimeFactor };
  // A gem that deals damage but carries no AoE tag.
  const nonAoe = Object.keys(GEM_DATA).find(slug => {
   const data = GEM_DATA[slug];
   if ((data.t || []).includes('AoE') || !data.cols.includes('dmghi')) return false;
   const high = data.cols.indexOf('dmghi');
   return data.rows.some(row => row[0] === 20 && row[high] > 0);
  });
  equipGem(nonAoe);
  report.nonAoe = { gem: nonAoe, tags: computeGemStats().tags,
   clear: build(gear, tree()).clearTimeFactor, clearAfterArea: apply(area).clearTimeFactor };

  // 7. The resource column: pool, the gem's own cost, and cost efficiency. Extra keys on
  // the chosen source are listed and must not feed the number being measured.
  equipGem('fireball');
  // globalDamage does not feed the mana pool, so the flat Mana delta stays exact.
  const manaNode = withStat('manaFlat', ['globalDamage']);
  // Mana Percentage / Regeneration / ES do not feed a gem's own mana cost.
  const efficiency = withStat('manaCostEff', ['manaPct','manaRegen','es']);
  report.mana = { before: plain.mana, poolFactor: plain.mana / (60 + state.level * 8),
   value: manaNode.s.value, sourceKeys: manaNode.s.keys, after: manaNode.built.mana,
   gemCost: build(gear, tree()).manaCost,
   efficiencyValue: efficiency.s.value, efficiencyKeys: efficiency.s.keys,
   costWithEfficiency: efficiency.built.manaCost };

  // 8. Damage Conversion moves a physical hit into an element a passive can then boost.
  // The Fire conversion is chosen because the multiplier used next is Fire Damage.
  const conversionSource = (() => {
   for (const n of Object.values(PASSIVE_NODES)) {
    if (n.kind !== 'mastery') continue;
    const effect = (n.effects || []).find(e => Array.isArray(e.stats && e.stats.conversion) &&
     e.stats.conversion.some(([from, to]) => from === 'physical' && to === 'fire'));
    if (effect) return { node: n, effect };
   }
   return null;
  })();
  const fire = source('fireDamage');
  equipGem('cleave');
  const physical = build(gear, tree());
  const physicalPlusFire = build(gear, tree(fire.ids, fire.masteries));
  const convertedIds = [conversionSource.node.id];
  const convertedMasteries = { [conversionSource.node.id]: conversionSource.effect.id };
  const converted = build(gear, tree(convertedIds, convertedMasteries));
  const convertedPlusFire = build(gear, tree([...convertedIds, ...fire.ids],
   { ...convertedMasteries, ...fire.masteries }));
  report.conversion = { mastery: conversionSource.node.name,
   lines: conversionSource.effect.text, conversion: conversionSource.effect.stats.conversion,
   dps: physical.dps, dpsPlusFire: physicalPlusFire.dps, dpsConverted: converted.dps,
   dpsConvertedPlusFire: convertedPlusFire.dps };

  // 9. Honesty of the "Not implemented" badge: a node with no mapped stat changes nothing.
  const deadNode = Object.values(PASSIVE_NODES).find(n => n.kind === 'small' &&
   !Object.keys(n.stats || {}).length && (n.text || []).length);
  equipGem('cleave');
  const dead = build(gear, tree([deadNode.id]));
  report.dead = { node: deadNode.name, text: deadNode.text,
   same: dead.dps === physical.dps && dead.life === physical.life && dead.ehp === physical.ehp &&
    dead.mana === physical.mana && dead.clearTimeFactor === physical.clearTimeFactor };

  // 10. Every generated stat key, Damage Conversion included, renders as tooltip text.
  report.labels = Object.values(PASSIVE_NODES).every(n => {
   try { passiveDescriptions(n.stats || {}); return true; } catch { return false; }
  }) && passiveDescriptions(conversionSource.effect.stats).join(' | ');

  report.sources = used;
  JSON.stringify(report);
`, context);
const r = JSON.parse(results);

assert.ok(r.life.after - r.life.before >= r.life.value, 'a life node must add at least its life');
assert.ok(r.life.after - r.life.before < r.life.value * 1.001, 'a life node must not inflate its value');

assert.ok(r.spell.casts, 'a spell gem must be modelled as a cast');
assert.ok(Math.abs(r.spell.castSpeed / r.spell.speed - (1 + r.spell.castValue / 100)) < 1e-9,
  'Cast Speed must scale a spell gem action rate');
assert.equal(r.spell.attackDps, r.spell.dps,
  `Attack Speed must not speed up a spell gem (${r.spell.attackValue}%)`);
assert.ok(r.spell.castDps > r.spell.dps, 'Cast Speed must raise spell DPS');
assert.ok(Math.abs(r.attack.speedAfterAttack / r.attack.speed - (1 + r.attack.attackValue / 100)) < 1e-9,
  'Attack Speed must scale an attack gem action rate');
assert.equal(r.attack.speedAfterCast, r.attack.speed, 'Cast Speed must not speed up an attack gem');

assert.ok(r.typedDamage.dpsWithFire > r.typedDamage.dps,
  'Fire Damage must raise a gem that deals fire damage');
assert.equal(r.typedDamage.dpsWithCold, r.typedDamage.dps,
  'Cold Damage must not raise a gem that deals no cold damage');

assert.ok(r.crit.critWithSpell > r.crit.spell, 'Spell Critical Strike Chance must raise spell crit');
assert.equal(r.crit.critWithAttack, r.crit.spell, 'Attack crit chance must not raise a spell gem');

assert.ok(Math.abs((r.chaos.after - r.chaos.before) - r.chaos.value / 100) < 1e-9,
  'Chaos Resistance must reach the character sheet exactly');
assert.ok(r.chaos.ehpAfter > r.chaos.ehp, 'Chaos Resistance must raise Effective HP');

assert.ok(r.clear.clearAfterMove < r.clear.clear, 'Movement Speed must shorten a clear');
assert.ok(r.clear.clearAfterArea < r.clear.clear, 'Area of Effect must shorten an AoE gem clear');
assert.equal(r.nonAoe.clearAfterArea, r.nonAoe.clear,
  `Area of Effect must not change the clear of ${r.nonAoe.gem} (${r.nonAoe.tags})`);

assert.ok(Math.abs((r.mana.after - r.mana.before) - r.mana.value * r.mana.poolFactor) < 1e-9,
  'a flat Mana node must add exactly its Mana times the pool multiplier');
assert.ok(r.mana.gemCost > 0, 'the active gem mana cost must reach the character sheet');
assert.ok(r.mana.costWithEfficiency < r.mana.gemCost, 'Mana Cost Efficiency must lower the gem cost');

assert.ok(r.conversion.conversion.length, 'the conversion mastery carries its conversion');
assert.equal(r.conversion.dpsPlusFire, r.conversion.dps,
  'a Fire Damage node must do nothing to a purely physical attack');
assert.ok(r.conversion.dpsConvertedPlusFire > r.conversion.dpsConverted,
  'physical damage converted to fire must meet the Fire Damage multiplier');

assert.ok(r.dead.same, `unimplemented node ${r.dead.node} must change nothing: ${JSON.stringify(r.dead.text)}`);
assert.ok(r.labels.includes('Converted to'), 'Damage Conversion needs a readable tooltip line');

console.log('Passive behaviour tests passed.');
console.log(JSON.stringify(r, null, 1));
