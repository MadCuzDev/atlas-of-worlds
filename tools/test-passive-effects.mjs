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
  'passives', 'campaign', 'weapon-bases', 'engine', 'gems-reference', 'gems']
  .map(name => readFileSync(path.join(root, 'src', name + '.js'), 'utf8')).join('\n');
const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
vm.runInContext('Math.random=()=>0.5;\n' + code, context);

const results = vm.runInContext(`
  state = starter('Tester','marauder',false);
  const gear = state.gear;
  const empty = {classId:'marauder',allocated:[],masteries:{},socketed:{},jewels:[],refundsSpent:0};
  // Gems carry requirements now, and this probe deliberately allocates nothing, so it would be
  // measured with a gem the character cannot use and every gem-driven difference would vanish.
  // baseline is a fixed set of pure attribute nodes (filled just below, before any build runs)
  // that lets a level 20 gem be used. It is identical on both sides of every pair, so no
  // differential can be biased by it.
  const baseline = [];
  const tree = (ids=[], masteries={}) => ({...empty, classId:'marauder', allocated:[...new Set([...baseline, ...ids])], masteries});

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

  // Gems carry requirements now, and this probe deliberately allocates nothing, so it would
  // otherwise be measured with a gem the character cannot use and every gem-driven difference
  // would vanish. Two fixes, both constant across every pair so no differential can be biased:
  // the character is grown to the level cap, and it wears a fixed baseline of the largest
  // single-attribute nodes on the tree - enough for a level 20 gem. Level feeds life, accuracy
  // and damage on both sides of each pair; the baseline is the same in the "before" tree too.
  state.level = 100;
  const attrNodes = key => Object.entries(PASSIVE_NODES).filter(([, n]) => {
   const s = n.stats || {};
   return Object.keys(s).length === 1 && Object.hasOwn(s, key) && s[key] > 0;
  }).sort((a, b) => Object.values(b[1].stats)[0] - Object.values(a[1].stats)[0]);
  for (const [key, want] of [['str', 110], ['dex', 90], ['int', 170]]) {
   let have = 0;
   for (const [id, n] of attrNodes(key)) { if (have >= want) break; have += n.stats[key]; baseline.push(id); }
  }
  const probeWho = () => { const b = build(gear, tree()); return { level: state.level, strength: b.strength, dexterity: b.dexterity, intelligence: b.intelligence }; };
  const gemLevels = {};
  const equipGem = slug => {
   const who = probeWho();
   let level = 1;
   for (let l = 1; l <= Math.min(GEM_DATA[slug].mx, 20); l++)
    if (!gemUnmet({ kind: 'gem', slug, level: l }, who).length) level = l;
   assert.deepEqual(gemUnmet({ kind: 'gem', slug, level }, who), [], slug + ' at gem level ' + level + ' must be usable by the probe character');
   const gem = { ...makeGem(slug, level, 0), id: 'probe-' + slug };
   state.gear.weapon.gems[0] = gem;
   state.activeGemId = gem.id;
   gemLevels[slug] = level;
   return gem;
  };

  const report = {};
  const plain = build(gear, tree());
  report.start = { life: plain.life, dps: plain.dps, ehp: plain.ehp, mana: plain.mana,
   speed: plain.speed, clear: plain.clearTimeFactor, crit: plain.crit, gemBlocked: plain.gemBlocked };

  // 1. A flat life node adds exactly its life.
  const lifeNode = source('life');
  const withLife = build(gear, tree(lifeNode.ids, lifeNode.masteries));
  report.life = { node: lifeNode.label, value: lifeNode.value, before: plain.life, after: withLife.life };

  // 2. Action rate follows the active gem: Cast Speed drives a spell, Attack Speed an attack.
  equipGem('fireball');
  const spell = build(gear, tree());
  const spellCast = withStat('castSpeed'), spellAttack = withStat('speed');
  report.spell = { tags: computeGemStats().tags, isSpell: computeGemStats().isSpell, blocked: spell.gemBlocked,
   speed: spell.speed, casts: spell.casts, dps: spell.dps,
   castValue: spellCast.s.value, castSpeed: spellCast.built.speed, castDps: spellCast.built.dps,
   attackValue: spellAttack.s.value, attackSpeed: spellAttack.built.speed,
   attackDps: spellAttack.built.dps };

  equipGem('cleave');
  const attack = build(gear, tree());
  const attackCast = withStat('castSpeed'), attackSpeed = withStat('speed');
  report.attack = { isSpell: computeGemStats().isSpell, blocked: attack.gemBlocked, speed: attack.speed, dps: attack.dps,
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

  // 8b. The skill-kind families must land on the gem whose PoEDB tag the wording names, and be
  // exactly inert on a gem that lacks the tag. The same source node is allocated in both arms,
  // so "the untagged arm did not move one bit" is the proof of the gate. The "flat" arms are
  // the cross-checks where even the matching tag must not fire: an attack-speed wording on a
  // spell Totem, a Physical Damage over Time Multiplier on a gem whose stream is Chaos.
  report.kind = [];
  const kindProbe = (key, onSlug, offSlug, read, dir, ignore = []) => {
   const s = source(key, ignore);
   assert.ok(s, 'no single-stat source node for ' + key);
   equipGem(onSlug);
   const onBase = build(gear, tree());
   const on = apply(s);
   equipGem(offSlug);
   const offBase = build(gear, tree());
   const off = apply(s);
   report.kind.push({ key, gem: onSlug, tags: GEM_DATA[onSlug].t, off: offSlug,
    offTags: GEM_DATA[offSlug].t, node: s.label, keys: s.keys, value: s.value, dir,
    on: read(on), onBase: read(onBase), off: read(off), offBase: read(offBase) });
  };
  const dpsOf = b => b.dps, speedOf = b => b.speed, critOf = b => b.crit,
   clearOf = b => b.clearTimeFactor, accuracyOf = b => b.accuracy;
  kindProbe('minionDamage', 'holy-strike', 'cleave', dpsOf, 'up');
  kindProbe('minionSpeed', 'holy-strike', 'cleave', speedOf, 'up');
  kindProbe('minionCrit', 'holy-strike', 'cleave', critOf, 'up');
  kindProbe('minionArea', 'holy-strike', 'cleave', clearOf, 'down');
  kindProbe('totemDamage', 'holy-flame-totem', 'cleave', dpsOf, 'up');
  kindProbe('totemCastSpeed', 'holy-flame-totem', 'cleave', speedOf, 'up', ['totemAttackSpeed']);
  kindProbe('totemAttackSpeed', 'holy-flame-totem', 'cleave', speedOf, 'flat');
  kindProbe('totemCrit', 'holy-flame-totem', 'cleave', critOf, 'up');
  kindProbe('totemMulti', 'ancestral-protector', 'cleave', dpsOf, 'up');
  kindProbe('trapDamage', 'explosive-trap', 'fireball', dpsOf, 'up');
  kindProbe('trapCrit', 'explosive-trap', 'fireball', critOf, 'up', ['trapMulti']);
  kindProbe('trapMulti', 'explosive-trap', 'fireball', dpsOf, 'up', ['trapCrit']);
  kindProbe('trapSpeed', 'explosive-trap', 'fireball', speedOf, 'up');
  kindProbe('mineDamage', 'stormblast-mine', 'fireball', dpsOf, 'up');
  kindProbe('mineCrit', 'stormblast-mine', 'fireball', critOf, 'up');
  kindProbe('mineMulti', 'stormblast-mine', 'fireball', dpsOf, 'up');
  kindProbe('mineSpeed', 'stormblast-mine', 'fireball', speedOf, 'up');
  kindProbe('auraArea', 'discipline', 'cleave', clearOf, 'down');
  kindProbe('curseArea', 'punishment', 'cleave', clearOf, 'down');
  kindProbe('curseSpeed', 'punishment', 'fireball', speedOf, 'up');
  kindProbe('warcryArea', 'enduring-cry', 'cleave', clearOf, 'down');
  kindProbe('warcrySpeed', 'enduring-cry', 'fireball', speedOf, 'up');
  kindProbe('retaliationDamage', 'crushing-fist', 'cleave', dpsOf, 'up');
  kindProbe('retaliationSpeed', 'crushing-fist', 'cleave', speedOf, 'up');
  // Every shipped Bow Damage node also states a Bow Damage over Time line, so the chosen source
  // carries bowDot along. It is listed as ignored because a DoT Multiplier cannot reach a gem
  // whose damage arrives per hit: a lone Bow DoT node leaves burning-arrow's numbers bit-for bit
  // equal and only lifts caustic-arrow, which publishes a per-second stream (see bowDot below).
  kindProbe('bowDamage', 'burning-arrow', 'cleave', dpsOf, 'up', ['bowDot']);
  kindProbe('bowSpeed', 'burning-arrow', 'cleave', speedOf, 'up');
  kindProbe('bowCrit', 'burning-arrow', 'cleave', critOf, 'up');
  kindProbe('bowMulti', 'burning-arrow', 'cleave', dpsOf, 'up', ['bowCrit']);
  kindProbe('bowAccuracy', 'burning-arrow', 'cleave', accuracyOf, 'up');
  // Damage over Time Multipliers scale only the perSecond stream: they lift gems that publish
  // one (essence-drain, fire-trap), leave a pure per-hit gem (fireball) exactly equal, and
  // honour the element - the Fire Multiplier never touches a Chaos stream, and the Physical
  // Multiplier leaves both of them alone.
  kindProbe('dotGlobal', 'essence-drain', 'fireball', dpsOf, 'up');
  kindProbe('dotIncrease', 'essence-drain', 'fireball', dpsOf, 'up');
  kindProbe('chaosDot', 'essence-drain', 'fireball', dpsOf, 'up');
  kindProbe('fireDot', 'fire-trap', 'essence-drain', dpsOf, 'up');
  kindProbe('physicalDot', 'essence-drain', 'fireball', dpsOf, 'flat');
  // A DoT wording that also names a skill kind pays both gates at once, so the proof is the same
  // source node in a tagged arm and an untagged arm: the Bow Multiplier is exactly inert on a
  // Chaos spell carrying the very same stream, the Spell Multiplier is inert on the Bow, and the
  // Attack-scoped Fire Multiplier is inert on a Fire spell that casts.
  kindProbe('bowDot', 'caustic-arrow', 'essence-drain', dpsOf, 'up');
  kindProbe('spellDot', 'reap', 'caustic-arrow', dpsOf, 'up');
  kindProbe('fireAttackDot', 'conflagration', 'searing-bond', dpsOf, 'up');
  // Area of Effect and Cast Speed wordings that name a skill kind read the PoEDB tag of the
  // active gem: the off arm is an otherwise identical AoE or casting gem without that tag.
  kindProbe('retaliationArea', 'crushing-fist', 'cleave', clearOf, 'down');
  kindProbe('heraldArea', 'herald-of-ash', 'reap', clearOf, 'down');
  kindProbe('linkCastSpeed', 'flame-link', 'fireball', speedOf, 'up');
  kindProbe('markCastSpeed', 'assassins-mark', 'fireball', speedOf, 'up');
  kindProbe('brandCastSpeed', 'wintertide-brand', 'fireball', speedOf, 'up');

  // 9. Honesty of the "Not implemented" badge: a node with no mapped stat changes nothing.
  const deadNode = Object.values(PASSIVE_NODES).find(n => n.kind === 'small' &&
   !Object.keys(n.stats || {}).length && (n.text || []).length);
  equipGem('cleave');
  const dead = build(gear, tree([deadNode.id]));
  report.dead = { node: deadNode.name, text: deadNode.text,
   same: dead.dps === physical.dps && dead.life === physical.life && dead.ehp === physical.ehp &&
    dead.mana === physical.mana && dead.clearTimeFactor === physical.clearTimeFactor };

  // 9b. A keystone the model simulates must move the character the way its own wording says,
  // and must not carry the "Not implemented" badge. Eternal Youth sends Energy Shield Recharge
  // into the much larger Life pool, so recovery rises by exactly the redirect. Ghost Reaver
  // moves Leech out of Life and cancels Recharge, so recovery falls; a bigger Energy Shield
  // pool then pays that Leech back. The official export offers only four non-Mastery Leech
  // passives, at most 1% each, so the doubled Energy Shield ceiling never binds at starter gear
  // and is not pinned here - the direction is.
  const keystoneNode = name => Object.values(PASSIVE_NODES)
   .find(n => n.kind === 'keystone' && n.name === name);
  const eternalNode = keystoneNode('Eternal Youth'), reaverNode = keystoneNode('Ghost Reaver');
  // Foresight carries flat Energy Shield beside two other keys; both arms of each comparison
  // carry it, so it is ignored rather than treated as a single-stat source.
  const esSource = source('esFlat', ['es', 'esRecharge']);
  // Enough damage that Leech runs into a recovery limit, so the limit itself is what the test
  // measures: the official export offers only three plain Leech passives at 1% each, and a
  // level 20 spell deals the damage to saturate them.
  equipGem('fireball');
  const bare = Object.values(PASSIVE_NODES).filter(n => n.kind !== 'mastery' && n.kind !== 'keystone' &&
   Object.keys(n.stats || {}).length === 1 && n.stats.leech > 0).map(n => n.id);
  const leechTotal = Object.values(PASSIVE_NODES).filter(n => bare.includes(n.id))
   .reduce((sum, n) => sum + n.stats.leech, 0);
  const withEs = build(gear, tree(esSource.ids, esSource.masteries));
  const esWithEternal = build(gear, tree([...esSource.ids, eternalNode.id], esSource.masteries));
  const leechBare = build(gear, tree(bare));
  const leechBareReaver = build(gear, tree([...bare, reaverNode.id]));
  const reaverAlone = build(gear, tree([reaverNode.id]));
  const leechEs = build(gear, tree([...bare, ...esSource.ids], esSource.masteries));
  const leechEsReaver = build(gear, tree([...bare, ...esSource.ids, reaverNode.id], esSource.masteries));
  // Same pool, same keystone, no Leech: the difference between the two arms is then exactly the
  // cancelled Energy Shield Recharge, so subtracting it isolates the Leech that changed pools.
  const esOnlyReaver = build(gear, tree([...esSource.ids, reaverNode.id], esSource.masteries));
  report.keystones = {
   eternal: { node: eternalNode.name, note: passiveNote(eternalNode), description: eternalNode.description,
    es: withEs.energyShield, recovery: withEs.recovery, life: withEs.life, dps: withEs.dps,
    recoveryWithEternal: esWithEternal.recovery, lifeWithEternal: esWithEternal.life,
    dpsWithEternal: esWithEternal.dps },
   reaver: { node: reaverNode.name, note: passiveNote(reaverNode), description: reaverNode.description,
    nodes: bare.length, leechTotal,
    es: leechBare.energyShield, recovery: leechBare.recovery, lifeBare: leechBare.life,
    recoveryWithReaver: leechBareReaver.recovery, recoveryReaverAlone: reaverAlone.recovery,
    esPool: leechEs.energyShield, recoveryOnEs: leechEs.recovery,
    recoveryOnEsReaver: leechEsReaver.recovery, rechargeOnlyDrop: withEs.recovery - esOnlyReaver.recovery,
    life: leechEs.life, lifeWithReaver: leechEsReaver.life,
    dps: leechEs.dps, dpsWithReaver: leechEsReaver.dps }
  };

  // 9c. The conditional wordings that the model averages over an encounter, and the wordings
  // that scale off another number, must move the character when the Mastery carrying them is
  // allocated - and the Mastery has to be reachable, because a node the game will never let a
  // character pick is worth nothing even if build() would honour it. The starter Marauder and
  // its level 3 kit decide what a wording can scale, so each claim also names the extra nodes
  // both arms share (a Critical Strike Chance node to make a multiplier observable, a helmet
  // Ward affix to make the helmet the Energy Shield the wording talks about). Some wordings only
  // exist in another region of the tree, so shortestTo walks the connections from every class
  // start and the arm is built for the class that can actually reach it.
  const STARTS = Object.keys(PASSIVE_STARTS);
  const treeFor = (ids = [], masteries = {}, classId = 'marauder') =>
   ({ ...empty, classId, allocated: [...ids], masteries });
  const shortestTo = (targetId) => {
   const previous = new Map();
   const seed = new Map();
   const queue = [];
   for (const classId of STARTS) {
    const start = PASSIVE_STARTS[classId];
    previous.set(start, null);
    seed.set(start, classId);
    queue.push(start);
   }
   for (let i = 0; i < queue.length; i++) {
    for (const next of PASSIVE_NODES[queue[i]].links) {
     if (previous.has(next)) continue;
     previous.set(next, queue[i]);
     seed.set(next, seed.get(queue[i]));
     if (next === targetId) {
      const path = [];
      for (let at = targetId; previous.get(at) !== null; at = previous.get(at)) path.push(at);
      return { path, classId: seed.get(targetId) };
     }
     queue.push(next);
    }
   }
   return null;
  };
  const carriers = (key, ignore = []) => {
   const carries = stats => Object.hasOwn(stats, key) && stats[key] !== 0 &&
    Object.keys(stats).every(k => k === key || ignore.includes(k));
   const found = [];
   for (const [id, node] of Object.entries(PASSIVE_NODES)) {
    if (carries(node.stats || {})) found.push({ id, masteries: {}, label: node.name,
     keys: Object.keys(node.stats), value: node.stats[key] });
    for (const effect of node.effects || []) {
     if (!carries(effect.stats || {})) continue;
     found.push({ id, masteries: { [id]: effect.id }, label: node.name + ' / ' + effect.text.join(' '),
      keys: Object.keys(effect.stats), value: effect.stats[key] });
    }
   }
   return found.sort((a, b) => (shortestTo(a.id)?.path.length ?? 99) -
    (shortestTo(b.id)?.path.length ?? 99));
  };
  const conditionalCase = (key, claim) => {
   const fixed = (claim.always || []).map(id => ({ id, reach: shortestTo(id) }));
   if (fixed.some(entry => !entry.reach)) return { key, claim: claim.name, fixedUnreachable: true };
   const shared = fixed.map(entry => entry.id);
   for (const carrier of carriers(key, claim.ignore)) {
    const reach = shortestTo(carrier.id);
    if (!reach) continue;
    if (fixed.some(entry => entry.reach.classId !== reach.classId)) continue;
    const nodes = [...new Set([...reach.path, ...fixed.flatMap(e => e.reach.path)])];
    const without = build(gear, treeFor(nodes.filter(id => id !== carrier.id), {}, reach.classId));
    const withStat = build(gear, treeFor(nodes, carrier.masteries, reach.classId));
    return { key, claim: claim.name, reachable: true, class: reach.classId, mastery: carrier.label,
     value: carrier.value, nodes: nodes.length, ok: claim.check(without, withStat),
     unobservable: claim.unobservable || null,
     before: claim.read(without), after: claim.read(withStat) };
   }
   return { key, claim: claim.name, reachable: false };
  };
  equipGem('cleave');
  // The starter helmet carries no Energy Shield of its own, so the helmet the wording names only
  // exists once a Ward affix sits on it. The affix is gear, not the Passive tree, and every arm
  // below shares it.
  const critNode = Object.keys(PASSIVE_NODES).find(id => (PASSIVE_NODES[id].stats || {}).crit);
  report.gearProbe = (() => {
   const before = build(gear, tree());
   gear.helmet.mods.push({ key: 'ward', value: 40, tier: 1, tag: 'probe' });
   return { esWithoutWard: before.energyShield, esWithWard: build(gear, tree()).energyShield };
  })();
  report.conditional = [{
   key: 'armourWhileLeeching', name: '"increased Armour and Evasion Rating while Leeching" pays',
   read: b => b.armour, check: (a, b) => b.armour / a.armour > 1.1
  }, {
   key: 'hitRecentlyEvasion', name: '"increased Evasion Rating if you have been Hit Recently" pays',
   read: b => b.evasion, check: (a, b) => b.evasion / a.evasion > 1.08
  }, {
   key: 'fullEsDamage', name: '"increased Damage while on Full Energy Shield" pays', ignore: ['es', 'esFlat'],
   read: b => b.dps, check: (a, b) => b.dps > a.dps && a.power === b.power
  }, {
   key: 'fullEsPhys', name: '"less Physical Damage Taken while on Full Energy Shield" pays', ignore: ['es', 'esFlat'],
   read: b => b.ehp, check: (a, b) => b.ehp > a.ehp
  }, {
   key: 'bootsGlovesArmour', name: '"increased Armour from Equipped Boots and Gloves" scales the boots and gloves',
   read: b => b.armour, check: (a, b) => b.armour > a.armour
  }, {
   key: 'helmetES', name: '"increased Energy Shield from Equipped Helmet" scales the helmet', ignore: ['es', 'esFlat'],
   always: [], read: b => b.energyShield, check: (a, b) => b.energyShield > a.energyShield
  }, {
   key: 'intAccuracy', name: '"Gain Accuracy Rating equal to your Intelligence" adds Intelligence to Accuracy',
   read: b => b.accuracy, check: (a, b) => b.accuracy - a.accuracy >= b.intelligence
  }, {
   key: 'uniqueAccuracy', name: '"more Accuracy Rating against Unique Enemies" only lifts the Unique fight',
   // A level 1 character with a starter weapon already hits everything: hitChance clamps to 1, so
   // the extra Unique accuracy cannot show a difference yet. The arm still proves the wording is
   // fenced off - plain Accuracy, Chance to Hit and damage must not move - and the coverage gate
   // proves build() reads the key. The Unique-only half is pinned on uniqueMulti below, which
   // multiplies damage rather than an already-saturated chance.
   unobservable: 'starter Chance to Hit is already 100% in both arms',
   read: b => [b.uniqueHit, b.hit, b.accuracy, Math.round(b.dps * 1e4)],
   check: (a, b) => b.uniqueHit === a.uniqueHit && a.hit === b.hit && a.accuracy === b.accuracy &&
    Math.round(a.dps * 1e6) === Math.round(b.dps * 1e6) && a.power === b.power
  }, {
   key: 'uniqueMulti', name: '"Critical Strike Multiplier against Unique Enemies" only lifts the Unique fight',
   always: critNode ? [critNode] : [],
   read: b => [Math.round(b.dpsUnique * 100), Math.round(b.dps * 100), Math.round(b.critMulti * 1e4)],
   check: (a, b) => b.dpsUnique > a.dpsUnique &&
    Math.round(a.dps * 1e6) === Math.round(b.dps * 1e6) &&
    Math.round(a.critMulti * 1e6) === Math.round(b.critMulti * 1e6)
  }, {
   key: 'costLifePercentAttack', name: '"Attack Skills Cost Life instead of Mana" pays from the Life pool',
   read: b => [b.recovery, b.manaCost],
   check: (a, b) => b.recovery < a.recovery && a.manaCost === b.manaCost
  }].map(claim => conditionalCase(claim.key, claim));
  // "10% more Maximum Life if you have at least 6 Life Masteries allocated" names the Mastery panel
  // it counts, and it sits on a Mastery of that very panel. These arms allocate bare Masteries with
  // no path between them, because build() only reads the summed totals, so the only thing that can
  // move the character is the threshold itself. Each Life Mastery offers the bonus option, an option
  // granting no stat at all, and a flat +Life option; that last one makes the multiplier the Life
  // pool sits under readable from the engine itself instead of from a formula.
  const mtNamed = name => Object.keys(PASSIVE_NODES).filter(id =>
   PASSIVE_NODES[id].kind === 'mastery' && PASSIVE_NODES[id].name === name);
  const mtOption = (id, test) => (PASSIVE_NODES[id].effects.find(e => test(e.stats || {})) || {}).id;
  const mtBonus = id => mtOption(id, s => s.lifePerAllocated);
  const mtEmpty = id => mtOption(id, s => !Object.keys(s).length);
  const mtFlat = id => mtOption(id, s => s.life);
  const mtPanel = mtNamed('Life Mastery').filter(id => mtBonus(id) && mtEmpty(id) && mtFlat(id));
  const mtOther = Object.keys(PASSIVE_NODES).filter(id => PASSIVE_NODES[id].kind === 'mastery' &&
   PASSIVE_NODES[id].name !== 'Life Mastery' && mtEmpty(id))[0];
  const mtWords = PASSIVE_NODES[mtPanel[0]].effects.find(e => e.stats.lifePerAllocated).stats;
  const mtNeed = mtWords.lifePerAllocatedCount, mtAmount = mtWords.lifePerAllocated;
  const mtFlatValue = PASSIVE_NODES[mtPanel[4]].effects.find(e => e.stats.life).stats.life;
  const mtChoose = (ids, effect) => Object.fromEntries(ids.map(id => [id, effect(id)]));
  const mtTree = (ids, masteries) => treeFor(ids, masteries, 'marauder');
  const mtSix = mtPanel.slice(0, mtNeed), mtFive = mtPanel.slice(0, mtNeed - 1);
  const mtSixChoices = { ...mtChoose(mtFive, mtBonus), [mtSix[mtNeed - 1]]: mtEmpty(mtSix[mtNeed - 1]) };
  const mtOffChoices = { ...mtChoose(mtFive, mtBonus), [mtOther]: mtEmpty(mtOther) };
  // Below the threshold: five Life Masteries, every one of them choosing the bonus option.
  const mtBelow = build(gear, mtTree(mtFive, mtChoose(mtFive, mtBonus)));
  // The same five Masteries, the last one taking the flat option instead, still below the threshold.
  // The gap over the five-bonus arm is the flat value times the pool's own multiplier.
  const mtFlatArm = build(gear, mtTree(mtFive,
   { ...mtChoose(mtFive.slice(0, mtNeed - 2), mtBonus), [mtFive[mtNeed - 2]]: mtFlat(mtFive[mtNeed - 2]) }));
  // A sixth Life Mastery allocated, taking the option that grants nothing: the panel now counts six,
  // so each of the five bonus options pays its 10% more Maximum Life.
  const mtMet = build(gear, mtTree(mtSix, mtSixChoices));
  // Six Life Masteries where not one of them chose the bonus option.
  const mtUnchosen = build(gear, mtTree(mtSix, mtChoose(mtSix, mtEmpty)));
  // Six Masteries allocated, but only five of them from the panel the wording names: the sixth is
  // another panel and grants no stat, so counting Masteries in general would pay the bonus here
  // while the wording says it must not.
  const mtOff = build(gear, mtTree([...mtFive, mtOther], mtOffChoices));
  const mtFactor = (mtFlatArm.life - mtBelow.life) / mtFlatValue;
  const mtBelowTotals = passiveTotals(mtTree(mtFive, mtChoose(mtFive, mtBonus)));
  const mtSixTotals = passiveTotals(mtTree(mtSix, mtSixChoices));
  const mtOffTotals = passiveTotals(mtTree([...mtFive, mtOther], mtOffChoices));
  report.masteryThreshold = {
   class: 'marauder', need: mtNeed, bonusAmount: mtAmount, flatValue: mtFlatValue,
   instances: mtFive.length, panelNodes: mtPanel.length, otherPanel: PASSIVE_NODES[mtOther].name,
   life: { below: mtBelow.life, met: mtMet.life, unchosen: mtUnchosen.life, offPanel: mtOff.life,
    flat: mtFlatArm.life, poolFactor: mtFactor,
    expected: mtBelow.life + (mtBelow.life / mtFactor) * (mtFive.length * mtAmount / 100) },
   panels: { met: mtSixTotals.panels['Life Mastery'], offPanel: mtOffTotals.panels['Life Mastery'],
    other: mtOffTotals.panels[PASSIVE_NODES[mtOther].name] },
   bonus: { below: mtBelowTotals.values.lifePerAllocated || 0, met: mtSixTotals.values.lifePerAllocated,
    offPanel: mtOffTotals.values.lifePerAllocated || 0 }
  };

  // 10. Every generated stat key, Damage Conversion included, renders as tooltip text.
  report.labels = Object.values(PASSIVE_NODES).every(n => {
   try { passiveDescriptions(n.stats || {}); return true; } catch { return false; }
  }) && passiveDescriptions(conversionSource.effect.stats).join(' | ');

  // 11. A weapon class changes the character. Every weapon-type wording in the official tree names
  // the class it pays ("with Claws", "while wielding a Staff"), and the only thing that decides
  // whether the model pays it is the base the weapon wears. Each arm below is the same character,
  // the same gem and the same tree with one node added; only the base differs, so an inert arm
  // that does not move one bit is the proof that the word is a condition, not decoration.
  const wearBase = name => {
   const index = WEAPON_BASES.findIndex(base => base.name === name);
   assert.ok(index >= 0, 'the shipped base table must carry ' + name + ' for this proof');
   setBase(state.gear.weapon, index);
   return WEAPON_BASES[index];
  };
  const soloNode = key => {
   const node = Object.values(PASSIVE_NODES).find(n => Object.hasOwn(n.stats || {}, key) &&
    Object.keys(n.stats).length === 1);
   assert.ok(node, 'no single-wording source node for ' + key);
   return node;
  };
  const weaponArms = (key, gem, metric, paid, inert, named) => {
   const node = soloNode(key);
   const pairs = Array.isArray(node.stats[key]);
   const value = pairs ? node.stats[key][0][1] : node.stats[key];
   const words = named || (pairs ? node.stats[key].map(pair => pair[0]) : []);
   const arm = name => {
    const index = WEAPON_BASES.findIndex(base => base.name === name);
    const base = wearBase(name);
    equipGem(gem);
    const off = build(gear, tree()), on = build(gear, tree([node.id]));
    return { name, cls: base.cls, level: base.level, crit: base.crit,
     words: [...weaponWords(index)], metric, off: off[metric], on: on[metric] };
   };
   return { key, node: node.name, line: node.text.join(' / '), value, words, gem,
    paid: arm(paid), inert: arm(inert) };
  };
  report.weapon = [
   // Physical Damage with Maces or Sceptres: one line, two classes, and a Sword pays neither.
   weaponArms('weaponPhys', 'cleave', 'dps', 'Driftwood Club', 'Corroded Blade'),
   weaponArms('weaponPhys', 'cleave', 'dps', 'Driftwood Sceptre', 'Corroded Blade'),
   // Attack Speed, crit chance and crit multiplier, each with its own family word.
   weaponArms('weaponSpeed', 'cleave', 'speed', 'Nailed Fist', 'Corroded Blade'),
   weaponArms('weaponCrit', 'cleave', 'crit', 'Nailed Fist', 'Corroded Blade'),
   weaponArms('weaponMulti', 'cleave', 'critMulti', 'Glass Shank', 'Corroded Blade'),
   // "with Two Handed Melee Weapons" is a hand word: a two-handed base pays it, a one-handed one
   // does not, whatever family they both belong to.
   weaponArms('weaponAccuracy', 'cleave', 'accuracy', 'Corroded Blade', 'Glass Shank'),
   // "<Family> Attacks deal ... with Hits and Ailments" is an attack wording by its own subject.
   weaponArms('weaponHits', 'cleave', 'dps', 'Nailed Fist', 'Short Bow'),
   // The wider "while wielding" forms, which reach spells: a Warstaff is a Staff to nobody, the
   // game keeps those classes apart, so it is the inert arm for both Staff wordings.
   weaponArms('wieldSpell', 'fireball', 'dps', 'Gnarled Branch', 'Iron Staff'),
   weaponArms('wieldCrit', 'fireball', 'crit', 'Gnarled Branch', 'Iron Staff'),
   weaponArms('wieldDamage', 'fireball', 'dps', 'Carved Wand', 'Corroded Blade'),
   // Elemental Damage with Staves lands on the element the wording names and on the class it names.
   weaponArms('weaponElemental', 'fireball', 'dps', 'Gnarled Branch', 'Iron Staff'),
   // The older melee-only keys must stop paying a Bow, which is not a melee weapon at all.
   weaponArms('meleeDamageAll', 'cleave', 'dps', 'Corroded Blade', 'Short Bow'),
   weaponArms('meleeMulti', 'cleave', 'critMulti', 'Corroded Blade', 'Short Bow')
  ];
  // The base's own numbers are the other half of the class change: the shipped table's attacks per
  // second and Critical Strike Chance drive the sheet, and the four bases an old save already holds
  // keep the numbers the model used before any of this existed.
  report.weaponBase = ['Corroded Blade', 'Longsword', 'Bastard Sword', 'Vaal Greatsword',
   'Nailed Fist', 'Short Bow', 'Gnarled Branch'].map(name => {
   const base = wearBase(name);
   equipGem('cleave');
   const built = build(gear, tree());
   return { name, cls: base.cls, aps: base.aps, crit: base.crit, damage: base.dmg,
    speed: built.speed, critChance: built.crit, dps: built.dps };
  });
  // A drop may only draw from bases it can actually put in a character's hands: the Royale
  // duplicates and the Energy Blades (no physical damage to swing) stay out of the pool.
  report.weaponDrop = { total: WEAPON_BASES.length, pool: WEAPON_DROP.length,
   excluded: WEAPON_BASES.map((base, index) => ({ base, index }))
    .filter(entry => !WEAPON_DROP.includes(entry.index)).map(entry => entry.base.cls + ' / ' + entry.base.name),
   // Required Level is the drop gate, so a drop at a level can only wear a base that level reaches,
   // and the table is wide enough that a high-level drop really sees many classes. The band the
   // engine narrows the pick by is spelled out here rather than sampled, because this gate pins
   // Math.random and a sample of one proves nothing about a pool.
   at: [1, 10, 30, 70].map(level => {
    const reached = WEAPON_DROP.filter(index => WEAPON_BASES[index].level <= level);
    const near = reached.filter(index => WEAPON_BASES[index].level > level - WEAPON_LEVEL_BAND);
    const eligible = (near.length ? near : reached).map(index => WEAPON_BASES[index]);
    const rolled = weaponBaseIndex(level);
    return { level, classes: new Set(eligible.map(base => base.cls)).size, names: eligible.length,
     low: Math.min(...eligible.map(base => base.level)),
     high: Math.max(...eligible.map(base => base.level)),
     rolled: { name: WEAPON_BASES[rolled].name, level: WEAPON_BASES[rolled].level,
      inPool: WEAPON_DROP.includes(rolled), reached: WEAPON_BASES[rolled].level <= level } };
   }) };

  report.sources = used;
  report.gemLevels = gemLevels;
  JSON.stringify(report);
`, context);
const r = JSON.parse(results);
// PASSIVE_EFFECTS_DEBUG=1 prints every measured arm before the assertions run.
if (process.env.PASSIVE_EFFECTS_DEBUG) console.log(JSON.stringify(r, null, 1));

assert.ok(r.life.after - r.life.before >= r.life.value, 'a life node must add at least its life');
assert.ok(r.life.after - r.life.before < r.life.value * 1.001, 'a life node must not inflate its value');

assert.ok(r.spell.casts, 'a spell gem must be modelled as a cast');
// Guards the probe itself: a gem the requirements block reads as no gem at all, which would
// quietly turn every gem-driven difference below into 0 = 0. The requirement columns cap the
// probe gem low (the probe allocates no attributes), so only "the gem changes the sheet" is
// asserted here, never that a level 2 gem out-damages a bare character.
assert.deepEqual(r.start.gemBlocked, [], 'the bare character has no gem, so it must report nothing blocked');
assert.deepEqual(r.spell.blocked, [], 'the equipped spell gem must be one the probe character can use');
assert.deepEqual(r.attack.blocked, [], 'the equipped attack gem must be one the probe character can use');
assert.ok(r.spell.dps !== r.start.dps, 'the equipped spell gem must change DPS (' + JSON.stringify(r.gemLevels) + ')');
assert.ok(r.attack.dps !== r.start.dps, 'the equipped attack gem must change DPS (' + JSON.stringify(r.gemLevels) + ')');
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

assert.ok(r.keystones.eternal.es > 0, 'the Energy Shield source must give the character Energy Shield to redirect');
assert.equal(r.keystones.eternal.note, '', `${r.keystones.eternal.node} is simulated, so it must not say "Not implemented"`);
assert.ok(r.keystones.eternal.description.includes('Recharge'),
  'Eternal Youth needs the model wording, not the official lines it only partly reproduces');
assert.ok(r.keystones.eternal.recoveryWithEternal > r.keystones.eternal.recovery,
  'Eternal Youth must turn Energy Shield Recharge into recovery of the larger Life pool');
// Redirected, not added on top: the rise equals recharging the much larger Life pool minus the
// Energy Shield Recharge that stops, at the model's 12% Recharge uptime and the source's +10%.
const eternalRise = (r.keystones.eternal.life - r.keystones.eternal.es) / 3 * .12 * 1.10 /
 (r.keystones.eternal.life + r.keystones.eternal.es);
assert.ok(Math.abs((r.keystones.eternal.recoveryWithEternal - r.keystones.eternal.recovery) - eternalRise) < 1e-9,
  'Eternal Youth must redirect the Recharge, not run an Energy Shield Recharge and a Life Recharge at once');
assert.equal(r.keystones.eternal.lifeWithEternal, r.keystones.eternal.life,
  'Eternal Youth must not change maximum Life');
assert.equal(r.keystones.eternal.dpsWithEternal, r.keystones.eternal.dps,
  'Eternal Youth must not change damage');
assert.equal(r.keystones.reaver.note, '', `${r.keystones.reaver.node} is simulated, so it must not say "Not implemented"`);
assert.ok(r.keystones.reaver.recovery > r.keystones.reaver.recoveryWithReaver,
  `Ghost Reaver must move Leech (${r.keystones.reaver.leechTotal}%) out of Life`);
// The cost must be larger than simply cancelling the Energy Shield Recharge, otherwise the Leech
// never really left the Life pool. Both arms below share one Energy Shield pool, so the no-Leech
// drop is exactly the Recharge cancellation.
const leechDrop = r.keystones.reaver.recoveryOnEs - r.keystones.reaver.recoveryOnEsReaver;
assert.ok(leechDrop > 1.5 * r.keystones.reaver.rechargeOnlyDrop,
  'Ghost Reaver must cost the Life Leech on top of the cancelled Recharge');
assert.ok(r.keystones.reaver.es < r.keystones.reaver.esPool,
  'the Energy Shield arm must be the one with the larger Energy Shield pool');
assert.equal(r.keystones.reaver.lifeWithReaver, r.keystones.reaver.life,
  'Ghost Reaver must not change maximum Life');
assert.equal(r.keystones.reaver.dpsWithReaver, r.keystones.reaver.dps,
  'Ghost Reaver must not change damage');

assert.ok(r.dead.same, `unimplemented node ${r.dead.node} must change nothing: ${JSON.stringify(r.dead.text)}`);

// The conditional and derived-accuracy wordings: each one is allocated on a legal path from the
// Marauder start, so a Mastery that build() would honour but the game cannot reach also fails.
assert.equal(r.conditional.length, 10, 'every conditional wording needs a measured arm');
assert.deepEqual(r.conditional.filter(c => c.reachable !== true).map(c => c.key), [],
  'each wording must sit on a node or Mastery reachable from the Marauder start');
assert.deepEqual(r.conditional.filter(c => !c.ok)
  .map(c => `${c.key} (${c.mastery}: ${JSON.stringify(c.before)} -> ${JSON.stringify(c.after)})`), [],
  'each conditional wording must change the character the way its own text says');
// The Mastery threshold counts Masteries of the panel its wording names, and pays its "more Maximum
// Life" once per allocated Mastery of that panel that chose the option.
assert.equal(r.masteryThreshold.bonus.below, 0,
  `${r.masteryThreshold.instances} Masteries, short of the required ${r.masteryThreshold.need}, ` +
  'must leave the bonus out of the totals build() reads');
assert.equal(r.masteryThreshold.life.below, r.masteryThreshold.life.unchosen,
  `choosing the bonus option on ${r.masteryThreshold.instances} Masteries, short of the required ` +
  `${r.masteryThreshold.need}, must pay nothing`);
assert.equal(r.masteryThreshold.bonus.offPanel, 0,
  `a Mastery from ${r.masteryThreshold.otherPanel} must not fill a "Life Masteries" requirement`);
assert.equal(r.masteryThreshold.life.offPanel, r.masteryThreshold.life.below,
  `six Masteries with only ${r.masteryThreshold.instances} from the named panel must pay no bonus`);
assert.equal(r.masteryThreshold.panels.offPanel, r.masteryThreshold.instances,
  'the panel count must only see Masteries of the panel the wording names');
assert.equal(r.masteryThreshold.panels.met, r.masteryThreshold.need,
  'allocating six Life Masteries must count six in their own panel');
assert.equal(r.masteryThreshold.bonus.met,
  r.masteryThreshold.instances * r.masteryThreshold.bonusAmount,
  'each Mastery of that panel that chose the option pays it once');
// The multiplier the Life pool sits under is read off the engine with a flat +Life option, so
// `expected` is what "+10% more Maximum Life", five times over, has to produce - no formula of the
// test's own is involved.
assert.ok(Math.abs(r.masteryThreshold.life.met - r.masteryThreshold.life.expected) < 1e-9,
  'the threshold must raise maximum Life by exactly its more Maximum Life per offering Mastery: ' +
  `${r.masteryThreshold.life.met} vs ${r.masteryThreshold.life.expected}`);
assert.ok(r.masteryThreshold.life.met > r.masteryThreshold.life.below,
  'meeting the requirement must raise maximum Life');
assert.ok(r.labels.includes('Converted to'), 'Damage Conversion needs a readable tooltip line');
// The skill-kind and Damage over Time gates: each family key must move the gem whose PoEDB tag
// (or damage stream) its wording names, and must leave the untagged gem exactly equal, bit for
// bit - the only difference between the two arms is the tag on the equipped gem.
for (const p of r.kind) {
 const where = p.key + ' vs ' + p.gem + ' [' + p.tags.join('|') + ']';
 if (p.dir === 'up') assert.ok(p.on > p.onBase, where + ' must lift the measured number');
 if (p.dir === 'down') assert.ok(p.on < p.onBase, where + " must shorten the gem's clear");
 if (p.dir === 'flat') assert.equal(p.on, p.onBase, where + ' must not fire, even with the tag');
 assert.equal(p.off, p.offBase,
  p.key + ' must not touch ' + p.off + ' [' + p.offTags.join('|') + ']');
}

console.log('Passive behaviour tests passed.');
if (process.env.PASSIVE_EFFECTS_DEBUG) {
 console.log(JSON.stringify({ conditional: r.conditional, masteryThreshold: r.masteryThreshold }, null, 1));
}
console.log(JSON.stringify(r, null, 1));
