import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph', 'passives', 'campaign', 'weapon-bases', 'engine'];
const engine = files.map(name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');
const gemsRef = readFileSync(new URL('../src/gems-reference.js', import.meta.url), 'utf8');
const gemsJs = readFileSync(new URL('../src/gems.js', import.meta.url), 'utf8');

// Build-order contract (mirrors game.html markers; see Test 15):
// The treeHelper is fixture code, not shipped code: this game's attributes come only from the
// passive tree, and a gem is never levelled past what the character can use, so a fixture that
// wants an adult character has to spend its points the way the Passive screen does.
const treeHelper = `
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

function run(code, stored = null) {
  const storage = { value: stored, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
  vm.runInContext(`Math.random=()=>0.5;\n${gemsRef}\n${engine}\n${gemsJs}\n${treeHelper}`, context);
  return vm.runInContext(code, context);
}

// --- Test 1: GEM_DATA structure and schema ---
const gemData = JSON.parse(run(`JSON.stringify(GEM_DATA)`));
assert.ok(gemData.cleave, 'cleave gem exists');
assert.ok(gemData.fireball, 'fireball gem exists');
assert.ok(gemData['glacial-hammer'], 'glacial-hammer gem exists');
assert.ok(gemData['caustic-arrow'], 'caustic-arrow gem exists');
assert.ok(gemData['vaal-cleave'], 'vaal-cleave gem exists');
assert.ok(gemData['heavy-strike'], 'heavy-strike gem exists');
assert.ok(gemData.portal, 'portal gem exists');

const LEVELS_ONLY = new Set(['quickstep', 'detonate-mines', 'portal']);
for (const [slug, data] of Object.entries(gemData)) {
  assert.ok(data.n, `${slug}: has name`);
  assert.ok(['R','G','B','X'].includes(data.c), `${slug}: valid color ${data.c}`);
  assert.ok(Number.isInteger(data.l) && data.l >= 1, `${slug}: valid base level`);
  assert.ok(Array.isArray(data.t) && data.t.length > 0, `${slug}: has tags`);
  assert.ok(Number.isInteger(data.mx) && data.mx >= 1, `${slug}: has max level`);
  assert.ok(Array.isArray(data.cols) && data.cols.length > 0, `${slug}: has cols`);
  assert.ok(Array.isArray(data.rows) && data.rows.length === data.mx, `${slug}: rows length matches mx (${data.rows.length} vs ${data.mx})`);
  for (const row of data.rows) {
    assert.ok(Array.isArray(row) && row.length === data.cols.length, `${slug}: row length matches cols`);
  }
  assert.ok(data.cols.includes('lvl'), `${slug}: has lvl col`);
  if (!LEVELS_ONLY.has(slug)) {
    assert.ok(data.cols.includes('req'), `${slug}: has req col`);
    assert.ok(data.cols.includes('xp'), `${slug}: has xp col`);
  }
  if (slug === 'portal') {
    assert.equal(data.mx, 10, 'portal mx must be 10');
  }
}
console.log('GEM_DATA schema validation passed.');

// --- Test 2: gemAt function ---
const cleave1 = run(`gemAt('cleave', 1)`);
assert.equal(cleave1.lvl, 1);
assert.equal(cleave1.req, 1);
assert.equal(cleave1.str, 0);
assert.equal(cleave1.dex, 0);
assert.equal(cleave1.mana, 7);
assert.equal(cleave1.damagepct, 179.4);
assert.equal(cleave1.effectiveness, 179.4);
assert.equal(cleave1.radius, 0);
assert.equal(cleave1.xp, 70);

const cleave20 = run(`gemAt('cleave', 20)`);
assert.equal(cleave20.lvl, 20);
assert.equal(cleave20.req, 70);
assert.equal(cleave20.str, 98);
assert.equal(cleave20.dex, 68);
assert.equal(cleave20.mana, 13);
assert.equal(cleave20.damagepct, 511.2);
assert.equal(cleave20.effectiveness, 511.2);
assert.equal(cleave20.radius, 1); // "+ metres to radius" column
assert.equal(cleave20.baseradius, 20); // "Base radius" column
assert.equal(cleave20.xp, null);

const fireball10 = run(`gemAt('fireball', 10)`);
assert.equal(fireball10.lvl, 10);
assert.equal(fireball10.req, 32);
assert.equal(fireball10.int, 75);
assert.equal(fireball10.mana, 11);
assert.equal(fireball10.dmglo, 157);
assert.equal(fireball10.dmghi, 236);
assert.equal(fireball10.base_radius, 1.4); // "Base radius is X metre" column
assert.equal(fireball10.xp, 453996);

const vaalCleave20 = run(`gemAt('vaal-cleave', 20)`);
assert.equal(vaalCleave20.lvl, 20);
assert.equal(vaalCleave20.req, 70);
assert.equal(vaalCleave20.str, 98);
assert.equal(vaalCleave20.dex, 68);
assert.equal(vaalCleave20.damagepct, 726.5);
assert.equal(vaalCleave20.effectiveness, 726.5);
assert.equal(vaalCleave20.radius, 2.4); // "+ metres to radius" column
assert.equal(vaalCleave20.xp, null);
assert.equal(vaalCleave20.souls_per_use, 25);
assert.equal(vaalCleave20.soul_gain_prevention, 4);

const heavyStrike20 = run(`gemAt('heavy-strike', 20)`);
assert.equal(heavyStrike20.lvl, 20);
assert.equal(heavyStrike20.req, 70);
assert.equal(heavyStrike20.str, 155);
assert.equal(heavyStrike20.mana, 12);
assert.equal(heavyStrike20.damagepct, 552.5);
assert.equal(heavyStrike20.effectiveness, 552.5);
assert.equal(heavyStrike20.chancetodealdoubledamage, 39);
assert.equal(heavyStrike20.xp, null);

const portal1 = run(`gemAt('portal', 1)`);
assert.equal(portal1.lvl, 1);
assert.ok(!('req' in portal1));
assert.ok(!('xp' in portal1));
assert.ok(!('str' in portal1));
assert.ok(!('dex' in portal1));
assert.ok(!('int' in portal1));

console.log('gemAt function tests passed.');

// --- Test 3: Gem color matching ---
run(`
  assert.equal(gemColor('cleave'), 'R');
  assert.equal(gemColor('fireball'), 'B');
  assert.equal(gemColor('glacial-hammer'), 'R');
  assert.equal(gemColor('caustic-arrow'), 'G');
  assert.equal(gemColor('vaal-cleave'), 'R');
  assert.equal(gemColor('heavy-strike'), 'R');
  assert.equal(gemColor('portal'), 'W');
`);
console.log('Gem color tests passed.');

run(`
  assert.equal(gemMatchesSocket('cleave', 'R'), true);
  assert.equal(gemMatchesSocket('cleave', 'G'), false);
  assert.equal(gemMatchesSocket('cleave', 'B'), false);
  assert.equal(gemMatchesSocket('cleave', 'W'), true);
  assert.equal(gemMatchesSocket('fireball', 'B'), true);
  assert.equal(gemMatchesSocket('fireball', 'W'), true);
  assert.equal(gemMatchesSocket('portal', 'R'), true);
  assert.equal(gemMatchesSocket('portal', 'W'), true);
`);
console.log('Gem socket matching tests passed.');

// --- Test 4: makeGem and level clamping ---
run(`
  const g1 = makeGem('cleave', 1, 0);
  assert.equal(g1.slug, 'cleave');
  assert.equal(g1.level, 1);
  assert.equal(g1.xp, 0);
  assert.equal(g1.kind, 'gem');
  
  const g2 = makeGem('cleave', 25, 0);
  assert.equal(g2.level, 25); // cleave mx is 40, not clamped
  
  const g3 = makeGem('cleave', 0, 0);
  assert.equal(g3.level, 1); // clamped to min
  
  const g4 = makeGem('nonexistent', 1, 0);
  assert.equal(g4, null);
`);
console.log('makeGem tests passed.');

// --- Test 5: XP and leveling ---
run(`
  state = starter('Tester','marauder',true);
  // A level 1 character deliberately holds its gems at a low level (see the requirement-hold part
  // of tools/test-gem-xp-pace.mjs), so this fixture - about the experience ladder - is an adult.
  state.level = 100;
  const gem = makeGem('cleave', 1, 0);
  // PoEDB's Experience cell is the cost of the step FROM that level, so a level 1 gem is 70 away
  // from level 2 and level 2 is 308 further on.
  assert.equal(gemXpStep('cleave', 1), 70);
  assert.equal(gemXpStep('cleave', 2), 308);
  assert.equal(gemLevelFromXp('cleave', 0), 1);
  assert.equal(gemLevelFromXp('cleave', 69), 1);
  assert.equal(gemLevelFromXp('cleave', 70), 2);
  assert.equal(gemLevelFromXp('cleave', 308), 2);
  assert.equal(gemLevelFromXp('cleave', 1554), 3);
  // The listing's experience cells stop at level 19 because level 20 is the official gem cap, so
  // experience cannot walk a gem past it (see gemXpCeiling) - and it never runs on for free.
  assert.equal(gemXpCeiling('cleave'), 20);
  assert.equal(gemLevelFromXp('cleave', 1e9), 20);
  
  addGemXp(gem, 308);
  assert.equal(gem.level, 2);
  assert.equal(gem.xp, 308);
  
  addGemXp(gem, 1554 - 308);
  assert.equal(gem.level, 3);
`);
console.log('XP and leveling tests passed.');

// --- Test 6: Socketing ---
const socketTest = run(`
  state = starter('Tester','marauder',true);
  const weapon = state.gear.weapon;
  weapon.gems = Array(weapon.sockets).fill(null);
  state.activeGemId = null;
  const gem = makeGem('cleave', 5, 1000);
  const err = socketGem(weapon, 0, gem);
  assert.equal(err, '');
  assert.ok(weapon.gems[0]);
  assert.equal(weapon.gems[0].slug, 'cleave');
  assert.equal(weapon.gems[0].level, 5);
  assert.equal(weapon.gems[0].xp, 1000);
  
  // An occupied socket is still refused (that was err2/err3's real reason).
  const errOccupied = socketGem(weapon, 0, makeGem('heavy-strike', 1, 0));
  assert.equal(errOccupied, 'Socket already occupied.');

  // Any gem fits any socket colour (user rule 2026-12-04): the green Tornado
  // Shot goes into the marauder's red weapon socket and still powers the build.
  weapon.sockets = 2;
  weapon.colors = ['R', 'R'];
  weapon.gems = [weapon.gems[0], null];
  const ts = makeGem('tornado-shot', 1, 0);
  assert.ok(ts, 'tornado-shot is in the shipped data');
  assert.equal(gemMatchesSocket('tornado-shot', 'R'), false, 'colour mismatch is still reported, as advice only');
  assert.equal(socketGem(weapon, 1, ts), '', 'off-colour socketing must be allowed');
  assert.equal(socketGem(weapon, 1, makeGem('frostbolt', 1, 0)), 'Socket already occupied.', 'blue gem in a red socket is only blocked by an occupied slot');
  state.activeGemId = ts.id;
  const offColour = gemDamage({ gem: ts, item: weapon, socket: 1 });
  assert.ok(offColour.dmgEff > 0, 'an off-colour gem still deals damage');
  assert.ok(validSave(state), 'a save with off-colour gems stays valid');
  
  const unsocked = unsocketGem(weapon, 0);
  assert.ok(unsocked);
  assert.equal(unsocked.slug, 'cleave');
  assert.equal(weapon.gems[0], null);
  
  ({ weaponSockets: weapon.sockets, weaponColors: weapon.colors });
`);
console.log('Socketing tests passed:', socketTest);

// --- Test 7: Active gem selection ---
run(`
  state = starter('Tester','marauder',true);
  const active = getActiveSkillGem();
  assert.ok(active);
  assert.equal(active.gem.slug, 'cleave');
  assert.equal(active.slot, 'weapon');
  assert.equal(active.socket, 0);
  assert.ok(state.activeGemId);
`);
console.log('Active gem selection tests passed.');

// --- Test 8: Gem Damage contribution + the requirement gate ---
run(`
  state = starter('Tester','marauder',true);
  const weapon = state.gear.weapon;
  weapon.gems[0] = { ...makeGem('cleave', 20, 0), id: weapon.gems[0].id };
  
  const contrib = gemDamage({gem: weapon.gems[0], item: weapon, socket: 0});
  assert.ok(contrib.dmgEff > 1); // cleave at level 20 has 511% effectiveness
  assert.ok(contrib.speedMod > 0);
  assert.equal(contrib.isSpell, false);
  
  // Gems are gated by the character now (Required Level + Str/Dex/Int from the gem's own
  // level table), so the DPS comparison below needs a character grown into the gem: a
  // level 20 fireball wants character level 40+ and 155 Intelligence. Attributes come
  // from the passive tree in this game, exactly like PoE, so the fixture puts the
  // biggest pure-Intelligence nodes into the allocation.
  state.level = 95;
  const intNodes = Object.entries(PASSIVE_NODES)
    .filter(([, n]) => { const s = n.stats || {}; return Object.keys(s).length === 1 && Object.hasOwn(s, 'int') && s.int > 0; })
    .sort((a, b) => b[1].stats.int - a[1].stats.int);
  let intPool = 0;
  for (const [nid, n] of intNodes) { if (intPool >= 145) break; intPool += n.stats.int; state.passiveTree.allocated.push(nid); }
  assert.ok(build().intelligence >= 155, 'fixture must reach the fireball level 20 Intelligence requirement');

  // Spell gems (dmglo/dmghi pairs) must contribute flat damage through build().
  weapon.colors[0] = 'B';
  const fb = { ...makeGem('fireball', 10, 0), id: weapon.gems[0].id };
  weapon.gems[0] = fb;
  state.activeGemId = fb.id;
  const spell = gemDamage({gem: fb, item: weapon, socket: 0});
  assert.ok(spell.flatDmg > 0, 'fireball must carry flat spell damage');
  assert.equal(spell.isSpell, true);
  assert.deepEqual(gemUnmet(fb, gemCharacter()), [], 'the grown fixture must be able to use fireball level 10');
  const dpsLo = build().dps;
  fb.level = 20;
  const dpsHi = build().dps;
  assert.ok(dpsHi > dpsLo, 'higher-level spell gem must raise DPS (flatDmg wired into build)');

  // And the gate the other way: on a fresh level 1 Marauder that same level 20 fireball
  // sockets fine (socketing is never gated) but cannot be activated, and while it sits
  // socketed it grants nothing.
  state = starter('Tester','marauder',true);
  const w2 = state.gear.weapon;
  assert.ok(unsocketGem(w2, 0), 'the starter gem must come back out of its socket');
  const big = makeGem('fireball', 20, 0);
  const place = socketGem(w2, 0, big);
  assert.equal(w2.gems[0] ? w2.gems[0].slug : null, 'fireball', 'socketing a gem you do not meet must stay legal: ' + place);
  const unmet = gemUnmet(w2.gems[0], gemCharacter());
  assert.ok(unmet.includes('Level 70'), 'the gate must name the missing character level: ' + unmet.join(', '));
  assert.ok(unmet.includes('155 Intelligence'), 'the gate must name the missing Intelligence: ' + unmet.join(', '));
  const refuse = setActiveGem(w2.gems[0].id);
  assert.ok(/needs .* before you can use it/.test(refuse), 'activating an unmet gem must be refused: ' + refuse);
  assert.equal(state.activeGemId, null, 'the refusal must leave no gem active');
  // A gem can still be active-while-blocked the way it happens in play: it was usable when
  // picked and levelled past the character. That state is modelled here by levelling the gem
  // past the character, exactly like a real level-up crossing.
  const small = makeGem('fireball', 1, 0);
  unsocketGem(w2, 0);
  socketGem(w2, 0, small);
  assert.equal(setActiveGem(w2.gems[0].id), '', 'a level 1 fireball must be usable at character level 1');
  w2.gems[0].level = 20; // level-up crossing
  const b2 = build();
  assert.deepEqual(b2.gemBlocked, unmet, 'build() must report what blocks the active gem');
  assert.ok(b2.gemName && b2.gemLevel === 20, 'build() still names the socketed active gem even when blocked');
  const unmetStats = computeGemStats({ level: state.level, strength: b2.strength, dexterity: b2.dexterity, intelligence: b2.intelligence });
  assert.equal(unmetStats.dmgEff, 1, 'a blocked gem must not scale damage');
  assert.equal(unmetStats.flatDmg, 0, 'a blocked gem must not add flat damage');
  assert.equal(unmetStats.speedMod, 1, 'a blocked gem must not change action speed');
`);
console.log('Gem Damage contribution tests passed (including the requirement gate).');

// --- Test 9: Gem XP from cleared runs ---
run(`
  state = starter('Tester','marauder',true);
  const weapon = state.gear.weapon;
  const socketedGem = weapon.gems[0];

  const xpBefore = socketedGem.xp;
  awardGemXpForTier(16);
  assert.ok(socketedGem.xp > xpBefore);
`);
console.log('Gem XP from cleared runs tests passed.');

// --- Test 10: Legacy migration ---
const migratedLegacy = run(`
  legacy = starter('Veteran','marauder',true);
  legacy.gear.weapon.gems = null;
  legacy.skills = 'volley';
  legacy.gemVersion = 0;
  const migrated = migrate(legacy);
  assert.equal(migrated.gemVersion, 3);
  assert.ok(migrated.gear.weapon.gems);
  const weaponGem = migrated.gear.weapon.gems.find(g => g && g.slug === 'heavy-strike');
  assert.ok(weaponGem, 'heavy-strike gem should be socketed');
  assert.equal(weaponGem.level, 1);
  assert.ok(validSave(migrated));
  ({ gemVersion: migrated.gemVersion, weaponGems: migrated.gear.weapon.gems.map(g => g?.slug) });
`);
console.log('Legacy migration test passed:', migratedLegacy);

// --- Test 11: ValidSave with gems ---
run(`
  state = starter('Tester','marauder',true);
  const weapon = state.gear.weapon;
  const gem = makeGem('cleave', 10, 5000);
  socketGem(weapon, 0, gem);
  
  assert.ok(validSave(state));
  
  const badState = JSON.parse(JSON.stringify(state));
  badState.gear.weapon.gems[0].level = 999;
  assert.ok(!validSave(badState));
  
  const badState2 = JSON.parse(JSON.stringify(state));
  badState2.gear.weapon.gems[0].slug = 'not-a-real-gem';
  assert.ok(!validSave(badState2), 'unknown gem slug is invalid (colour mismatch no longer is)');
  
  const badState3 = JSON.parse(JSON.stringify(state));
  delete badState3.gear.weapon.gems[0].id;
  assert.ok(!validSave(badState3));
`);
console.log('ValidSave gem validation tests passed.');

// --- Test 12: Starter gets cleave gem ---
run(`
  state = starter('Newbie','duelist',false);
  assert.equal(state.gemVersion, 3);
  assert.ok(state.activeGemId);
  const weapon = state.gear.weapon;
  assert.ok(weapon.gems);
  const cleaveGem = weapon.gems.find(g => g && g.slug === 'cleave');
  assert.ok(cleaveGem, 'starter should have cleave gem socketed');
  assert.equal(cleaveGem.level, 1);
  assert.equal(state.activeGemId, cleaveGem.id);
`);
console.log('Starter gem test passed.');

// --- Test 12b: no matching socket colour still leaves an active gem ---
// Colour stopped being a rule on 2026-12-04, so the migrate/start-up placement
// must fall back to any empty socket instead of silently leaving no gem.
run(`
  state = starter('Blue','marauder',true);
  const legacy = JSON.parse(JSON.stringify(state));
  legacy.gear.weapon.colors = ['B','B'];
  legacy.gear.weapon.gems = null;
  legacy.gemVersion = 0;
  delete legacy.activeGemId;
  const m = migrate(legacy);
  assert.ok(m.gear.weapon.gems[0], 'a gem is socketed even when every socket is the wrong colour');
  assert.ok(m.activeGemId, 'the character keeps an active gem');
  assert.ok(validSave(m), 'off-colour save is valid');
  assert.equal(gemColor(m.gear.weapon.gems[0].slug), 'R');
`);
console.log('Off-colour fallback placement test passed.');

// --- Test 13: True-legacy save (master-era, no gem fields at all) restores and gem-migrates ---
// Regression: engine.js evaluates `let state=restore()` BEFORE gems.js loads, so gem
// logic must never run at engine-eval time and the load-time fix must gem the state after.
const trueLegacy = run(`
  const s = starter('OldTimer','marauder',true);
  delete s.gemVersion;
  delete s.activeGemId;
  for (const item of Object.values(s.gear)) delete item.gems;
  for (const item of s.bag) delete item.gems;
  s.level = 40;
  JSON.stringify(s);
`);
run(`
  assert.ok(state, 'restored save must not be lost');
  assert.equal(state.characterName, 'OldTimer');
  assert.equal(state.gemVersion, 3);
  const weapon = state.gear.weapon;
  assert.ok(Array.isArray(weapon.gems), 'weapon.gems must be migrated');
  const cleaveGem = weapon.gems.find(g => g && g.slug === 'cleave');
  assert.ok(cleaveGem, 'legacy skills:cleave must map to a socketed cleave gem');
  assert.equal(state.activeGemId, cleaveGem.id);
  assert.ok(validSave(state));
`, trueLegacy);
console.log('True-legacy restore test passed.');

// --- Test 14: gemIcon art wiring + PoEDB descriptions via full build chain (gems-art + gem-descs) ---
{
  const withArt = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'gems-art', 'gem-descs', 'atlas-graph', 'passives', 'campaign', 'weapon-bases', 'engine'];
  const artEngine = withArt.map(name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');
  const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
  vm.runInContext(`Math.random=()=>0.5;\n${gemsRef}\n${artEngine}\n${gemsJs}`, context);
  vm.runInContext(`
    const icon = gemIcon('cleave');
    assert.ok(typeof icon === 'string' && icon.startsWith('data:image'), 'gemIcon(cleave) returns art');
    assert.equal(gemIcon('no-such-gem'), null, 'unknown gem has no icon');
    const desc = gemDescription('cleave');
    assert.ok(desc && desc.includes('arc'), 'cleave description present');
    assert.equal(gemDescription('no-such-gem'), null);
    assert.equal(Object.keys(GEM_DESC).length, Object.keys(GEM_DATA).length, 'every gem has a description');
    for (const slug of Object.keys(GEM_DATA)) assert.ok(GEM_DESC[slug] && GEM_DESC[slug].length >= 20, slug + ': description present');
    assert.ok(gemDescription('fireball').includes('explodes'), 'fireball description');
    const tip = gemTooltip({ kind: 'gem', slug: 'cleave', level: 1, xp: 0, id: 'x' });
    assert.ok(tip.includes('arc') && tip.includes('data:image'), 'tooltip carries icon and description');
  `, context);
}
console.log('Gem icon and description tests passed.');

// --- Test 15: build-order contract (game.html markers) ---
// Regression (found 2026-12-03 in a real browser): a save WITH socketed gems is
// restored at engine eval time, and ui.js's start-up update() calls the hoisted
// engine gemDamage() BEFORE ui.js finishes evaluating. If gems-reference.js sat
// after ui.js, GEM_DATA was still in the TDZ and the entire script died -> blank
// page for every returning player. Pure gem data must precede the engine.
{
  const gameHtml = readFileSync(new URL('../src/game.html', import.meta.url), 'utf8');
  const ord = marker => gameHtml.indexOf(`/* ${marker} */`);
  for (const marker of ['GEMS_ART', 'GEM_DESC', 'GEM_QUALITY', 'GEMS_REFERENCE', 'ENGINE', 'UI', 'GEMS']) assert.ok(ord(marker) >= 0, `game.html missing marker ${marker}`);
  assert.ok(ord('GEMS_ART') < ord('GEM_DESC'), 'gem art and descriptions load together before the engine');
  assert.ok(ord('GEM_DESC') < ord('GEM_QUALITY'), 'gem quality sits with the other gem data modules');
  assert.ok(ord('GEM_QUALITY') < ord('GEMS_REFERENCE'), 'quality data loads before gem stats data');
  assert.ok(ord('GEMS_REFERENCE') < ord('ENGINE'), 'gem data MUST load before the engine: hoisted gemDamage runs at ui eval time when a gem save is restored');
  assert.ok(ord('ENGINE') < ord('GEMS'), 'gems.js wraps starter/migrate/validSave and must load after the engine');
  // With the correct order, calling gemDamage at eval time (the ui.js start-up path) works.
  const early = run(`gemDamage({ item: null, slot: 'weapon', socket: 0, gem: { kind: 'gem', slug: 'cleave', level: 1, xp: 0, id: 'x1' } })`);
  assert.equal(early.dmgEff, 1.794, 'gemDamage usable immediately after load (179.4% -> 1.794 multiplier)');
}
console.log('Build-order contract test passed.');

// --- Test 16: Gem quality (GEM_QUALITY data + Gemcutter's Prism) ---
// Behavioural differentials for the quality hooks. run() above deliberately omits
// gem-quality.js (the typeof guards in gems.js/engine keep that harness working);
// this block injects it the way the real build order does.
{
  const gemQualitySrc = readFileSync(new URL('../src/gem-quality.js', import.meta.url), 'utf8');
  const runQ = code => {
    const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
    const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
    vm.runInContext(`Math.random=()=>0.5;\n${gemsRef}\n${gemQualitySrc}\n${engine}\n${gemsJs}`, context);
    return vm.runInContext(code, context);
  };
  runQ(`
    state = starter('Quality','marauder',true);
    const weapon = state.gear.weapon;
    assert.equal(makeGem('cleave',1,0).quality, 0, 'fresh gems start at zero quality');

    // 'more' hook: molten-strike's quality line is Deals (0-10)% more Damage with Hits to closer targets.
    const g0 = makeGem('molten-strike',1,0);
    const g1 = makeGem('molten-strike',1,0); g1.quality = 20;
    const a = gemDamage({ gem: g0 }), b = gemDamage({ gem: g1 });
    assert.ok(Math.abs(b.dmgEff/a.dmgEff - 1.10) < 1e-9, 'more line multiplies dmgEff at quality 20');
    assert.ok(Math.abs(gemDamage({ gem: { ...g1, quality: 10 } }).dmgEff / a.dmgEff - 1.05) < 1e-9, 'quality interpolates half-way');

    // 'speed' hook: lacerate gains (0-20)% increased Attack Speed.
    const s0 = gemDamage({ gem: makeGem('lacerate',1,0) });
    const s1 = gemDamage({ gem: { ...makeGem('lacerate',1,0), quality: 20 } });
    assert.ok(Math.abs(s1.speedMod/s0.speedMod - 1.20) < 1e-9, 'speed line multiplies speedMod at quality 20');
    assert.equal(s1.mana, s0.mana, 'quality leaves the gem otherwise alone');

    // Display-only lines - gated on a state the model does not track (an ailment, a
    // freeze "as though", a sub-effect, distance) - change no number but still render.
    for (const slug of ['burning-arrow', 'glacial-hammer', 'earthquake', 'consecrated-path']) {
      const bare = gemDamage({ gem: makeGem(slug, 1, 0) });
      const full = gemDamage({ gem: { ...makeGem(slug, 1, 0), quality: 20 } });
      assert.ok(Math.abs(full.dmgEff / bare.dmgEff - 1) < 1e-12, slug + ' damage unchanged');
      assert.ok(Math.abs(full.speedMod / bare.speedMod - 1) < 1e-12, slug + ' speed unchanged');
      assert.ok(full.qualityLines.length >= 1, slug + ' still shows its quality line');
    }

    // Tag gate: the attack/spell/projectile/area variants only fire for tagged gems.
    const projectile = gemQualityEffects({ ...makeGem('siege-ballista-of-trarthus', 1, 0), quality: 20 });
    assert.ok(Math.abs(projectile.more - 1.20) < 1e-9, 'more:projectile applies to a Projectile gem');
    const attack = gemQualityEffects({ ...makeGem('vigilant-strike', 1, 0), quality: 20 });
    assert.ok(Math.abs(attack.more - 1.04) < 1e-9, 'more:attack applies to an Attack gem');
    const spell = gemQualityEffects({ ...makeGem('flameblast-of-celerity', 1, 0), quality: 20 });
    assert.ok(spell.more > 1, 'more:spell applies to a Spell gem');

    // Quality 0 is neutral on every gem and lines render at their 0% value.
    const qe = gemQualityEffects(makeGem('molten-strike',1,0));
    assert.equal(qe.more, 1); assert.equal(qe.dmg, 1); assert.equal(qe.speed, 1);
    assert.ok(qe.lines.length >= 1, 'display lines exist even at zero quality');
    const qeNull = gemQualityEffects(makeGem('quickstep',1,0));
    assert.equal(qeNull, null, 'Quickstep: Quality has no effect');
    assert.deepEqual(gemDamage({ gem: makeGem('quickstep',1,0) }).qualityLines, [], 'no quality data -> no lines');

    // Gemcutter's Prism economy: needs the currency, caps at 20, refuses line-free gems.
    const cleave = weapon.gems[0];
    assert.equal(cleave.quality, 0);
    assert.equal(useGemcutter(cleave), "You need a Gemcutter's Prism.");
    give('prism', 30);
    const before = amount('prism');
    assert.equal(useGemcutter(cleave), '');
    assert.equal(amount('prism'), before - 1, 'one prism spent');
    assert.equal(cleave.quality, 2, 'prism adds a step (Math.random pinned to 0.5 -> +2)');
    for (let i = 0; i < 30; i++) useGemcutter(cleave);
    assert.equal(cleave.quality, 20, 'quality caps at the official 20%');
    assert.equal(useGemcutter(makeGem('quickstep',1,0)), 'Quickstep cannot gain quality.');

    // Save rules: quality optional but bounded; v1 saves gain quality 0.
    const bad = JSON.parse(JSON.stringify(state));
    bad.gear.weapon.gems[0].quality = 25;
    assert.ok(!validSave(bad), 'quality beyond 20 invalidates the save');
    const bare = JSON.parse(JSON.stringify(state));
    delete bare.gear.weapon.gems[0].quality;
    assert.ok(validSave(bare), 'pre-quality save still validates');
    const v1 = JSON.parse(JSON.stringify(state));
    v1.gemVersion = 1;
    delete v1.gear.weapon.gems[0].quality;
    const m = migrate(v1);
    assert.equal(m.gemVersion, 3);
    assert.equal(m.gear.weapon.gems[0].quality, 0, 'v1 gems gain quality 0 on migrate');
    assert.ok(validSave(m));

    // build() surfaces the quality a character actually rides on.
    weapon.gems[0].quality = 12;
    const panel = build();
    assert.equal(panel.gemQualityValue, 12, 'build reports the active gem quality');
    assert.ok(Array.isArray(panel.gemQuality) && panel.gemQuality.length >= 1, 'build carries rendered quality lines');
    assert.ok(panel.gemQuality[0].includes('metres to radius'), 'cleave quality line rendered from its PoEDB text');
  `);
}
console.log('Gem quality tests passed.');

// --- Test 17: the gem stash (unsocketing keeps the gem instead of destroying it) ---
{
  const gemQualitySrc = readFileSync(new URL('../src/gem-quality.js', import.meta.url), 'utf8');
  const runS = (code, stored = null) => {
    const storage = { value: stored, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
    const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
    vm.runInContext(`Math.random=()=>0.5;\n${gemsRef}\n${gemQualitySrc}\n${engine}\n${gemsJs}`, context);
    return vm.runInContext(code, context);
  };

  runS(`
    state = starter('Keeper','marauder',true);
    const weapon = state.gear.weapon;
    assert.deepEqual(state.gemStash, [], 'a fresh character keeps no gems');
    const starterGem = weapon.gems[0];
    assert.ok(starterGem, 'the starter gem starts socketed');

    // Unsocketing keeps the gem, frees the socket and clears the active pick.
    const kept = unsocketGem(weapon, 0);
    assert.equal(weapon.gems[0], null, 'the socket is empty again');
    assert.equal(state.activeGemId, null, 'an unsocketed gem cannot stay active');
    assert.equal(state.gemStash.length, 1, 'the gem went to the gem stash, not the bin');
    assert.equal(state.gemStash[0].slug, 'cleave');
    assert.equal(state.gemStash[0].id, starterGem.id, 'the stash keeps the same gem identity');
    assert.ok(validSave(state), 'a save with a kept gem is valid');

    // Free sockets are visible so the panel can offer the kept gem as a placement.
    const free = freeGemSockets();
    assert.ok(free.some(f => f.item.id === weapon.id && f.socket === 0), 'the empty weapon socket is offered');

    // Only the gear you are wearing is offered. A starter character keeps two items in the
    // equipment stash, both with an empty socket, so this is a real fixture and not a
    // vacuous pass: those sockets must never appear as a placement target.
    const stashed = state.bag.filter(i => i && i.sockets > 0 && !(i.gems || []).some(Boolean));
    assert.ok(stashed.length >= 1, 'the fixture keeps a stashed item with an empty socket');
    assert.ok(stashed.every(i => !free.some(f => f.item.id === i.id)),
      'a socket on an item in the equipment stash is not offered to the gem panel');
    assert.ok(free.every(f => Object.values(state.gear).includes(f.item)),
      'every offered socket belongs to equipped gear');

    // Placing a kept gem puts the SAME gem back and empties the stash entry.
    assert.equal(socketStashGem(starterGem.id, weapon.id, 0), '');
    assert.deepEqual(state.gemStash, [], 'a socketed gem is not also in the stash');
    assert.equal(weapon.gems[0].id, starterGem.id, 'identity survives the round trip');
    assert.equal(setActiveGem(starterGem.id), '', 'the round-tripped gem is usable again');

    // A kept gem still on the shelf can take a Gemcutter's Prism.
    unsocketGem(weapon, 0);
    assert.equal(socketStashGem('no-such-gem', weapon.id, 0), 'That gem is not in your gem stash.',
      'an unknown stash id is refused');
    socketGem(weapon, 0, makeGem('fireball', 1, 0)); // occupy the socket the kept gem wants back
    assert.equal(socketStashGem(state.gemStash[0].id, weapon.id, 0), 'Socket already occupied.',
      'a place that is taken must refuse and keep the gem');
    assert.equal(state.gemStash.length, 1, 'a refused placement leaves the gem on the shelf');
    // The Marauder's starter weapon has a single socket and the blocker gem holds it,
    // so empty it first - the blocker is kept too, which is the point of this feature.
    assert.equal(unsocketGem(weapon, 0).slug, 'fireball', 'the blocker gem is kept as well');
    assert.equal(state.gemStash.length, 2, 'both gems wait in the stash');
    give('prism', 4);
    const prisms = amount('prism');
    assert.equal(useGemcutter(findStashGem(state.gemStash[0].id)), '');
    assert.equal(amount('prism'), prisms - 1, 'one prism spent on a kept gem');
    assert.equal(state.gemStash[0].quality, 2, 'quality is stored on the kept gem');

    // The Stash comparison must predict the real swap exactly: Math.random is pinned,
    // and only the socketed active gem feeds build(), so the simulated number is the
    // same number the character gets. And the simulation must leave the character alone.
    const keptId = state.gemStash.find(g => g.slug === 'cleave').id;
    const predicted = gemSwapDps(state.gemStash.find(g => g.slug === 'cleave'));
    assert.ok(Number.isFinite(predicted), 'a usable kept gem gets a DPS comparison');
    assert.equal(weapon.gems[0], null, 'the simulation leaves the real sockets untouched');
    assert.equal(state.activeGemId, null, 'the simulation restores the active pick');
    assert.equal(socketStashGem(keptId, weapon.id, 0), '', 'the kept gem fits the emptied socket');
    assert.equal(setActiveGem(keptId), '');
    assert.equal(build().dps, predicted, 'socketing for real lands exactly the predicted DPS');

    // Deliberate removal is the only way a gem dies, and the cap protects the stash.
    unsocketGem(weapon, 0);
    assert.equal(state.gemStash.length, 2, 'unsocketing the placed gem keeps it again');
    assert.equal(discardStashGem(keptId), '');
    assert.equal(state.gemStash.length, 1, 'only the fireball is left waiting');
    assert.equal(discardStashGem(state.gemStash[0].id), '');
    assert.deepEqual(state.gemStash, [], 'discarding empties the stash');
    assert.equal(discardStashGem('nope'), 'That gem is not in your gem stash.');
    for (let i = 0; i < GEM_STASH_CAP; i++) state.gemStash.push({ ...makeGem('cleave', 1, 0), id: 'k' + i });
    assert.equal(state.gemStash.length, GEM_STASH_CAP);
    assert.equal(storeGem({ ...makeGem('fireball', 1, 0), id: 'overflow' }), 'The gem stash is full.');
    assert.equal(storeGem({ kind: 'gem', slug: 'not-a-gem', id: 'junk' }), 'Unknown gem.',
      'a gem with no PoEDB data is never stored');
    assert.equal(state.gemStash.length, GEM_STASH_CAP, 'the cap holds');
  `);

  // Save rules for the stash itself.
  runS(`
    state = starter('Keeper','marauder',true);
    state.gemStash = [{ kind: 'gem', slug: 'cleave', level: 1, xp: 0, quality: 5, id: 'k0' }];
    assert.ok(validSave(state), 'a well formed stash validates');
    const junk = JSON.parse(JSON.stringify(state));
    junk.gemStash[0].slug = 'not-a-gem';
    assert.ok(!validSave(junk), 'an unknown gem in the stash invalidates the save');
    const over = JSON.parse(JSON.stringify(state));
    over.gemStash[0].quality = 40;
    assert.ok(!validSave(over), 'stash quality outside 0..20 invalidates the save');
    const tooMany = JSON.parse(JSON.stringify(state));
    tooMany.gemStash = Array.from({ length: GEM_STASH_CAP + 1 }, (_, i) => ({ kind: 'gem', slug: 'cleave', level: 1, xp: 0, quality: 0, id: 'k' + i }));
    assert.ok(!validSave(tooMany), 'a stash past the cap invalidates the save');
    assert.ok(validSave(state), 'the untouched save stays valid');
  `);

  // Migration: a save from before the stash gains one; junk already there is cleaned.
  {
    const migrated = runS(`
      state = starter('Old','marauder',true);
      state.gemVersion = 2;
      delete state.gemStash;
      const a = migrate(JSON.parse(JSON.stringify(state)));
      const b = migrate(JSON.parse(JSON.stringify({
        ...state,
        gemVersion: 2,
        gemStash: [
          { kind: 'gem', slug: 'cleave', level: 999, xp: -5, quality: 77 },
          { kind: 'gem', slug: 'not-a-gem', level: 1, xp: 0, id: 'junk' },
          null
        ]
      })));
      JSON.stringify({
        aVersion: a.gemVersion, aStash: a.gemStash,
        bVersion: b.gemVersion, bStash: b.gemStash,
        cleaveMax: GEM_DATA['cleave'].mx,
        aValid: validSave(a), bValid: validSave(b)
      });
    `);
    const out = JSON.parse(migrated);
    assert.equal(out.aVersion, 3, 'a pre-stash save migrates to gemVersion 3');
    assert.deepEqual(out.aStash, [], 'and starts with an empty gem stash');
    assert.ok(out.aValid, 'the migrated save validates');
    assert.equal(out.bStash.length, 1, 'unknown or missing stash entries are dropped on migrate');
    assert.equal(out.bStash[0].level, out.cleaveMax, 'a level beyond the gem maximum is clamped');
    assert.equal(out.bStash[0].xp, 0, 'negative XP is clamped');
    assert.equal(out.bStash[0].quality, 20, 'stash quality is clamped to the official cap');
    assert.ok(typeof out.bStash[0].id === 'string' && out.bStash[0].id.length > 0, 'a migrated stash gem gets an id');
    assert.ok(out.bValid, 'the cleaned save validates');
  }
}
console.log('Gem stash tests passed.');

// --- Test 18: quality lines never render a real effect as zero ---
// 70 of the shipped GEM_QUALITY lines carry a range narrower than 1 (Cleave:
// 0 to 0.1 metres of radius per Nearby Enemy). The panel interpolates them into
// the official wording, so a formatter that rounds to whole numbers writes
// "+0 metres" for an effect that exists. This walks every shipped row at every
// quality and compares each number that reaches the screen with the true value.
{
  const gemQualitySrc = readFileSync(new URL('../src/gem-quality.js', import.meta.url), 'utf8');
  const runFmt = code => {
    const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
    const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
    vm.runInContext(`Math.random=()=>0.5;\n${gemsRef}\n${gemQualitySrc}\n${engine}\n${gemsJs}`, context);
    return vm.runInContext(code, context);
  };
  const anchors = runFmt(`
    const out = [];
    let narrow = 0;
    for (const [slug, rows] of Object.entries(GEM_QUALITY)) {
      for (const [kind, ranges, text] of rows) {
        const anyNarrow = ranges.some(r => Math.abs(r[1] - r[0]) < 1);
        if (anyNarrow) narrow++;
        for (let q = 1; q <= 20; q++) {
          for (const [min, max] of ranges) {
            const truth = min + (max - min) * q / 20;
            out.push({ slug, kind, q, text, truth, shown: gemQualityNumber(truth), narrow: anyNarrow });
          }
        }
      }
    }
    JSON.stringify({ narrow, checked: out.length, out });
  `);
  const { narrow, checked, out } = JSON.parse(anchors);
  assert.equal(narrow, 71, 'the audit count of sub-1 quality ranges still holds (measured 2026-12-04)');
  assert.ok(checked >= 10000, `every shipped range checked at all 20 qualities: ${checked} values`);
  let zeroLies = 0, drift = 0, tooManyDigits = 0, decimalsOnWhole = 0;
  for (const row of out) {
    const shownValue = Number(row.shown);
    // gemQualityNumber returns the magnitude; the caller writes the sign, because
    // PoEDB renders a lowering quality line as "-3% less Damage".
    const truth = Math.abs(row.truth);
    assert.ok(/^\d+(?:\.\d{1,6})?$/.test(row.shown), `${row.slug} q${row.q}: renders as "${row.shown}"`);
    if ((shownValue === 0) !== (truth === 0)) zeroLies++;
    const digits = (row.shown.split('.')[1] || '').length;
    if (Math.abs(shownValue - truth) > 0.5 * Math.pow(10, -digits) + 1e-6) drift++;
    if (digits > 6) tooManyDigits++;
    if (digits > 0 && Number.isInteger(truth) && truth !== 0) decimalsOnWhole++;
  }
  assert.equal(zeroLies, 0, 'no shipped quality value renders as 0 when the effect is real');
  assert.equal(drift, 0, 'no shown number drifts from the true value by more than its last written digit');
  assert.equal(tooManyDigits, 0, 'a value never grows past six decimals');
  assert.equal(decimalsOnWhole, 0, 'a whole value is never shown with decimals');
  const cleaveAt5 = JSON.parse(runFmt(`JSON.stringify(gemQualityEffects({ kind: 'gem', id: 'x', slug: 'cleave', level: 1, xp: 0, quality: 5 }).lines)`))
    .find(line => /radius per Nearby Enemy/.test(line));
  assert.ok(cleaveAt5 && /0\.025/.test(cleaveAt5), `the panel line keeps the real value: ${cleaveAt5}`);
  const cleaveAt20 = JSON.parse(runFmt(`JSON.stringify(gemQualityEffects({ kind: 'gem', id: 'y', slug: 'cleave', level: 1, xp: 0, quality: 20 }).lines)`));
  assert.ok(!/\d\.\d*0\b/.test(cleaveAt20.join(' ')), `whole numbers stay whole: ${cleaveAt20.join(' | ').slice(0, 160)}`);
  console.log('Gem quality formatting tests passed.');
}

// --- Test: a socketed support changes the active skill ---
// Same build order as run(), with src/gem-supports.js injected before the engine exactly where
// build.py and game.html put the GEM_SUPPORTS marker (before ENGINE), because supportRules()
// reads the table while gemDamage() runs.
function runSup(code, stored = null) {
  const storage = { value: stored, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
  const supports = readFileSync(new URL('../src/gem-supports.js', import.meta.url), 'utf8');
  vm.runInContext(`Math.random=()=>0.5;\n${gemsRef}\n${supports}\n${engine}\n${gemsJs}\n${treeHelper}`, context);
  return vm.runInContext(code, context);
}

{
  const markers = readFileSync(new URL('../src/game.html', import.meta.url), 'utf8');
  assert.ok(markers.indexOf('/* GEM_SUPPORTS */') < markers.indexOf('/* ENGINE */'),
    'the GEM_SUPPORTS marker must sit before ENGINE, the way build.py injects it');
  assert.ok(/^\s*const GEM_SUPPORTS\s*=/m.test(readFileSync(new URL('../src/gem-supports.js', import.meta.url), 'utf8')),
    'src/gem-supports.js defines GEM_SUPPORTS');

  const measured = JSON.parse(runSup(`(() => {
    state = starter('Supporter','scion',true);
    // The requirement gate has its own tests below; here the question is only whether a socketed
    // support moves the numbers of the skill it shares an item with.
    gemUnmet = () => [];
    const weapon = state.gear.weapon;
    weapon.sockets = 2; weapon.colors = ['R','G'];
    // Direct assignment (not socketGem) keeps this block about the rules, but a gem only
    // carries an id once it is in a socket, so put() gives each one one.
    const put = (slot, slug, lvl) => { const g = makeGem(slug, lvl, 0); g.id = 'g-' + slug; weapon.gems[slot] = g; };
    put(0, 'cleave', 20); weapon.gems[1] = null;
    state.activeGemId = weapon.gems[0].id;
    const entry = () => ({ gem: weapon.gems[0], item: weapon, socket: 0 });
    const read = () => { const d = gemDamage(entry()); const sup = supportRules(entry(), weapon.gems[0], state);
      return { dmgEff: d.dmgEff, speed: d.speedMod, mana: d.mana, level: d.level, quality: d.quality,
        supQuality: sup.quality, links: sup.links }; };
    const alone = read();
    socketGem(weapon, 1, makeGem('ancestral-call-support', 1, 0));
    const withLess = read();
    const official = Number(gemAt('ancestral-call-support', 1).supported_skills_deal_percent_less_damage);
    put(1, 'enhance-support', 10);
    const withQuality = read();
    put(1, 'arcane-surge-support', 1);
    const displayOnly = read();
    // The same support that bites on Cleave is refused on a spell, and the refusal has to say
    // which gate stopped it.
    put(0, 'fireball', GEM_DATA.fireball.mx);
    state.activeGemId = weapon.gems[0].id;
    put(1, 'awakened-multistrike-support', 1);
    const gated = read();
    return JSON.stringify({ alone, withLess, withQuality, displayOnly, gated, official,
      qualityAt10: gemAt('enhance-support', 10).percent_to_quality_of_supported_skill_gems,
      refuse: setActiveGem(weapon.gems[1].id) });
  })()`));

  assert.ok(measured.alone.links.length === 0, 'a skill with no support beside it has no links');
  // Ancestral Call Support is a flat "less Damage" line: the ratio must be the official number,
  // read out of the gem's own level-1 row rather than hard-coded here.
  const ratio = measured.withLess.dmgEff / measured.alone.dmgEff;
  const expected = 1 - Number(measured.official) / 100;
  assert.ok(Math.abs(ratio - expected) < 1e-9,
    `ancestral call moves damage by the official ${measured.official}% (got ${(ratio * 100).toFixed(2)}% of base)`);
  assert.equal(measured.withLess.links.length, 1, 'the support shows up as one link on the skill');
  assert.equal(measured.withLess.links[0].applies, true, 'a support that bites reports applied');
  assert.equal(measured.withLess.links[0].why, '', 'an applied support carries no refusal');
  assert.ok(measured.withLess.links[0].lines.length > 0, 'the link carries the official wording');
  // Enhance Support raises the quality of the gem it supports. The engine reads the official
  // figure off the support's own level-10 row, then the shipped +20 quality cap bounds what the
  // skill actually uses - both halves are asserted so a change in either is caught.
  assert.equal(measured.withQuality.supQuality, measured.qualityAt10,
    `enhance support adds the official +${measured.qualityAt10} quality (got ${measured.withQuality.supQuality})`);
  assert.equal(measured.withQuality.quality, Math.min(20, measured.qualityAt10),
    `the quality the skill uses is the official figure under the +20 cap (got ${measured.withQuality.quality})`);
  assert.equal(measured.alone.quality, 0, 'a plain gem starts at zero quality');
  // A support whose sentence talks about a state this game does not model says so, and a support
  // gated on a tag the skill does not carry names that gate. Both must be distinguishable from
  // "no numbers at this level", which is what the default refusal means.
  assert.equal(measured.displayOnly.links[0].applies, false, 'a display-only support does not apply');
  assert.match(measured.displayOnly.links[0].why, /state this game does not model/,
    `display-only wording is honest: ${measured.displayOnly.links[0].why}`);
  assert.match(measured.gated.links[0].why, /only supports/,
    `a gate refusal names the gate: ${measured.gated.links[0].why}`);
  assert.ok(measured.gated.links[0].lines.length > 0, 'even a refused support shows what it promises');
  assert.match(String(measured.refuse), /support gem/i, 'a support cannot be made the active skill');
  console.log('Support effect tests passed.');
}

// The gem experience readout. The official Experience cells are the cost of each step, so the panel
// shows the step the gem is actually on rather than a lifetime total, and a level-up is announced in
// the Activity Log with the same threshold the engine used. The exceptional supports price their
// first step past two hundred million; those figures are printed short rather than as a wall of
// digits, and the cached numbers themselves must stay as the scrape found them.
{
  const measured = JSON.parse(runSup(`(() => {
    state = starter('Leveller','marauder',true);
    // The readout and the level-up log are about the experience ladder, so this fixture is a
    // character that can carry the levels it buys (see the requirement-hold part of
    // tools/test-gem-xp-pace.mjs for the rule that holds a weak character's gems down).
    state.level = 100;
    spendPointsUntil(() => gemUsableCeiling('cleave', gemCharacter()) >= 20);
    const step2 = gemXpProgress('cleave', 1, 69);
    const step3 = gemXpProgress('cleave', 2, 377);
    const top = gemXpCeiling('cleave');
    const maxed = gemXpProgress('cleave', top, 1e9);
    const huge = gemXpProgress('enhance-support', 1, 0);
    addGemXp(makeGem('cleave', 1, 0), 70);
    const entry = state.log.find(e => /gem is now level 2/.test(e.text));
    // A huge grant must stop at the official cap instead of running the gem to the last row of its
    // listing: the step table simply has no step past that point.
    const rich = makeGem('cleave', 1, 0); addGemXp(rich, 1e9);
    const supportRich = makeGem('enhance-support', 1, 0); addGemXp(supportRich, 1e12);
    return JSON.stringify({
      step2, label2: gemXpLabel(step2),
      step3, label3: gemXpLabel(step3),
      maxed, maxLabel: gemXpLabel(maxed),
      huge, hugeLabel: gemXpLabel(huge),
      officialEnhanceStep: gemXpStep('enhance-support', 1),
      entry: entry && { text: entry.text, icon: entry.icon, tone: entry.tone },
      ceilings: ['cleave', 'fireball', 'enhance-support'].map(s => s + '=' + gemXpCeiling(s)),
      rich: { level: rich.level, xp: rich.xp, label: gemXpLabel(gemXpProgress('cleave', rich.level, rich.xp)) },
      supportRich: supportRich.level,
      canLevel: [19, 20].map(l => gemCanLevel('cleave', l)),
      lastStep: gemXpProgress('cleave', top, 1e9),
    });
  })()`));
  assert.equal(measured.step2.need, 70, 'the printed step is that step\u2019s official cost');
  assert.equal(measured.step2.have, 69, `one short of the step reads as one short: ${measured.step2.have}`);
  assert.match(measured.label2, /69 \/ 70 XP to Lvl 2/, `the readout names the next level: ${measured.label2}`);
  assert.equal(measured.step3.have, 307, 'the step is measured from the gem\u2019s current level, not from zero');
  assert.equal(measured.step3.need, 308, `the step is the next official cost: ${measured.step3.need}`);
  assert.equal(measured.maxed.maxed, true, 'a gem at its last level has no next step');
  assert.match(measured.maxLabel, /gem level maxed/, `a maxed gem says so: ${measured.maxLabel}`);
  assert.ok(measured.huge.need > 1e6, `the cached exceptional-support step is kept as scraped: ${measured.officialEnhanceStep}`);
  assert.ok(!/\d{7,}/.test(measured.hugeLabel), `no wall of digits in a row: ${measured.hugeLabel}`);
  assert.match(measured.hugeLabel, /XP to Lvl 2/, `the huge step is still named as a step: ${measured.hugeLabel}`);
  assert.ok(measured.entry, 'a gem level-up reaches the Activity Log');
  assert.equal(measured.entry.text, 'Your Cleave gem is now level 2.', `the log names the gem and its new level: ${measured.entry && measured.entry.text}`);
  assert.equal(measured.entry.icon, '✚', 'the level-up line carries its own icon');
  // The readout and the levelling loop agree on where the official listing runs out: level 20 for a
  // skill gem and level 3 for an exceptional support, which is the cap in the data, not the number
  // of rows the page happened to print.
  assert.deepEqual(measured.ceilings, ['cleave=20', 'fireball=20', 'enhance-support=3'],
    `the ceiling is the official cap rather than the row count: ${measured.ceilings.join(' ')}`);
  assert.equal(measured.rich.level, 20, `a billion xp cannot skip past the cap: ${measured.rich.level}`);
  assert.equal(measured.supportRich, 3, `nor can a trillion on an exceptional support: ${measured.supportRich}`);
  assert.deepEqual(measured.canLevel, [true, false], 'level 19 can still take a step, level 20 cannot');
  assert.equal(measured.lastStep.maxed, true, 'the readout calls the last official step the end of the road');
  assert.match(measured.rich.label, /gem level maxed/, `and says so on the row: ${measured.rich.label}`);
  console.log('Gem experience readout tests passed.');
}

// The same readout has to reach the player everywhere a gem row is drawn. A kept gem in the stash
// once printed its lifetime total ("342051651 XP"), which is a number no decision depends on, while
// the socketed row printed the step it is on. Both rows are checked here against the source, because
// the panel is built inside src/ui.js and the vm suites above never parse that file.
{
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  const rowLines = ui.split('\n').filter(line => /<small>Lvl \$\{gem\.level\}/.test(line));
  assert.ok(rowLines.length >= 3, `gem rows are drawn on Build, in the stash list and in the comparison panel: ${rowLines.length} row templates`);
  for (const line of rowLines)
    assert.ok(/gemXpLabel\(gemXpProgress\(/.test(line) || /xpText/.test(line),
      `every gem row uses the step readout: ${line.slice(0, 120)}`);
  assert.ok((ui.match(/gemXpLabel\(gemXpProgress\(/g) || []).length >= 3,
    'the readout is called once per row template, not borrowed from one screen');
  assert.ok(!/\$\{gem\.xp\} XP/.test(ui), 'no gem row prints a raw lifetime xp total');
  console.log('Gem row readout tests passed.');
}

// An elemental or physical sentence must meet the damage the skill actually deals. PoEDB tags a
// spell with its element but never marks the physical of an ordinary hit, and gemDamage() puts an
// untagged skill's damage in the physical bucket - so Cleave answers "Supported Physical Skill
// Gems" and "more Physical Damage", and a chaos or elemental sentence has nothing to bite on.
// A support whose lines split this way applies on the lines it can keep, and names the ones it
// had to drop.
{
  const measured = JSON.parse(runSup(`(() => {
    state = starter('Element','scion',true);
    // The requirement gate has its own tests; here only the damage type is in question.
    gemUnmet = () => [];
    const weapon = state.gear.weapon;
    weapon.sockets = 2; weapon.colors = ['R','G'];
    const put = (slot, slug, lvl) => { const g = makeGem(slug, lvl, 0); g.id = 'g-' + slug; weapon.gems[slot] = g; };
    const read = () => {
      const sup = supportRules({ gem: weapon.gems[0], item: weapon, socket: 0 }, weapon.gems[0], state);
      const link = sup.links[0] || {};
      return { applies: link.applies === true, why: link.why || '', gate: link.gate || '',
        levels: sup.level, speed: sup.speed, more: sup.more,
        buckets: Object.keys(sup.moreType).sort().join(',') };
    };
    const NAME = { 'brutality-support': 'Brutality', 'awakened-added-fire-damage-support': 'AddedFire',
      'awakened-void-manipulation-support': 'Void', 'awakened-elemental-focus-support': 'ElementalFocus',
      'focused-ballista-support': 'Ballista' };
    const out = { cleaveTypes: (GEM_DATA.cleave.t || []).join(','), fireballTypes: (GEM_DATA.fireball.t || []).join(',') };
    for (const skill of ['cleave', 'fireball']) {
      const key = skill[0].toUpperCase() + skill.slice(1);
      for (const support in NAME) {
        put(0, skill, 1); state.activeGemId = weapon.gems[0].id;
        put(1, support, GEM_DATA[support].mx);
        out[key + NAME[support]] = read();
      }
      weapon.gems[1] = null;
    }
    return JSON.stringify(out);
  })()`));

  assert.ok(!/Physical/.test(measured.cleaveTypes), `Cleave carries no element tag: ${measured.cleaveTypes}`);
  assert.ok(/Fire/.test(measured.fireballTypes), `Fireball is tagged by its element: ${measured.fireballTypes}`);

  // An untagged melee hit IS the physical skill these sentences ask for.
  const physical = measured.CleaveBrutality, spellPhysical = measured.FireballBrutality;
  assert.equal(physical.applies, true, `a physical skill answers a physical sentence: ${physical.why}`);
  assert.equal(physical.buckets, 'physical', 'the multiplier lands in the physical bucket');
  assert.equal(physical.gate, '', 'nothing of a matching support is skipped');
  assert.equal(spellPhysical.applies, false, `a fire spell gains nothing from more physical: ${spellPhysical.why}`);
  assert.equal(spellPhysical.buckets, '', 'a refused line leaves no multiplier behind');
  assert.match(spellPhysical.why, /does not deal Physical Damage/, `the refusal names the missing damage: ${spellPhysical.why}`);
  // The same reading applies to a grant written as "Supported Physical Skill Gems": that types=
  // is a gate on a level line, not a scope, and the chaos pair behaves alike.
  const levels = measured.CleaveAddedFire, spellLevels = measured.FireballAddedFire;
  assert.equal(levels.applies, true, `the physical level grant reaches an untagged skill: ${levels.why}`);
  assert.ok(levels.levels >= 1, `and moves the supported gem level: ${levels.levels}`);
  assert.equal(spellLevels.applies, false, `a fire spell is outside that grant: ${spellLevels.why}`);
  assert.equal(spellLevels.levels, 0, `and gains no levels from it: ${spellLevels.levels}`);
  assert.match(spellLevels.why, /does not deal Physical Damage/, `for the same reason: ${spellLevels.why}`);
  const voided = measured.CleaveVoid, spellVoid = measured.FireballVoid;
  assert.equal(voided.applies, false, `chaos finds nothing on a physical hit: ${voided.why}`);
  assert.match(voided.why, /does not deal Chaos Damage/, `the chaos refusal is named: ${voided.why}`);
  // The whole support fails when every one of its lines asks for another element, and the same
  // support bites as soon as the skill deals it. "Elemental" is read as the three elements, so a
  // fire spell answers it and the multiplier is kept inside those buckets.
  const elemental = measured.CleaveElementalFocus, spellElemental = measured.FireballElementalFocus;
  assert.equal(elemental.applies, false, `every line of an elemental support fails on a physical hit: ${elemental.why}`);
  assert.match(elemental.why, /does not deal Fire, Cold or Lightning Damage/, `the refusal lists the elements: ${elemental.why}`);
  assert.equal(spellElemental.applies, true, `the same support bites on a fire spell: ${spellElemental.why}`);
  assert.ok(spellElemental.levels >= 1, `including its level grant: ${spellElemental.levels}`);
  assert.equal(spellElemental.buckets, 'cold,fire,lightning', 'the multiplier stays in the elemental buckets');
  assert.ok(!/physical/.test(spellElemental.buckets), `and never touches the physical of a fire skill: ${spellElemental.buckets}`);
  // A support is a set of lines, not one verdict: on a spell the attack-speed line is refused
  // while the flat damage line still lands, and the row has to say both.
  const ballistaSpell = measured.FireballBallista, ballistaAttack = measured.CleaveBallista;
  assert.equal(ballistaSpell.applies, true, 'its ungated line still applies to a spell');
  assert.ok(ballistaSpell.more > 1, `the flat damage multiplier is there: ${ballistaSpell.more}`);
  assert.equal(ballistaSpell.speed, 0, `the attack-speed line is not: ${ballistaSpell.speed}`);
  assert.match(ballistaSpell.gate, /only supports Attack skills/, `and the dropped line is named: ${ballistaSpell.gate}`);
  assert.ok(ballistaAttack.speed > 0, 'that same line lands on an Attack skill');
  assert.equal(ballistaAttack.gate, '', 'where nothing had to be dropped');
  console.log('Support damage-type tests passed.');
}

console.log('All gem tests passed!');