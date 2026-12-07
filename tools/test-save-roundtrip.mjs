#!/usr/bin/env node
/**
 * A save this version writes has to come back as the same character, under both readers.
 *
 * Why this shape: restore() turns a refused save into null, the page then opens character
 * creation, and creating a character writes over the slot key - so one validator that
 * disagrees with the writer deletes a player, silently. The validators also differ by when
 * they run: the boot read happens in ui.js, before gems.js is injected, so the page boots
 * on engine.js's own validators, while a later slot switch reads through the gem-wrapped
 * validSave. A save has to satisfy both, and both are checked here.
 *
 * Cases, each ending with the character back by name rather than a bare boolean:
 *   - a character played through the real campaign, with passives, currency and socketed
 *     gems, round-trips through save() -> a fresh page -> restore() and keeps its progress;
 *   - fixed-length arrays that are SHORT (the 2026-12-07 report: 16 mapWins where the
 *     validator demands exactly 17) are padded by migrate and boot normally;
 *   - arrays that are long, or not arrays, are still refused - padding never invents a
 *     save out of garbage - and the bytes stay readable so Settings can offer a copy;
 *   - a save from before the gem features existed, carrying none of the gem fields, still
 *     validates: new fields stay optional in the validator and get defaults in migrate.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// src/game.html injection order. Everything before engine.js is data the validators read;
// gems.js is deliberately last, exactly as the shipped page runs it, because the wrapping
// of validSave/migrate in gems.js is part of what is being tested.
const BOOT_ORDER = ['passive-reference.js', 'passive-tree.js', 'passive-art.js', 'atlas-tree.js',
  'atlas-art.js', 'gems-art.js', 'gem-descs.js', 'gem-quality.js', 'gem-supports.js',
  'atlas-graph.js', 'passives.js', 'campaign.js', 'gems-reference.js', 'weapon-bases.js', 'engine.js'];
const SHIPPED_ORDER = [...BOOT_ORDER, 'gems.js'];

// A page context: engine state plus a localStorage that behaves like the browser's, so
// save()/restore() run for real against it.
function page(files, storage = {}) {
  const store = new Map(Object.entries(storage));
  const context = vm.createContext({
    console, Math, JSON, Date, Number, Object, Array, Set, Map, String, Boolean,
    parseInt, parseFloat, isNaN, isFinite, RegExp, Error, Promise, setTimeout: () => 0,
    crypto: { randomUUID: () => 'u', getRandomValues: a => a.map(() => 7) },
    localStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)); },
      removeItem: key => { store.delete(key) },
    },
  });
  for (const file of files) {
    vm.runInContext(readFileSync(path.join(ROOT, 'src', file), 'utf8'), context, { filename: file });
  }
  context.store = store;
  return context;
}

const run = (context, code) => vm.runInContext(code, context);

// ---------------------------------------------------------------------------
// 1. A played character round-trips through the writer and both readers.
// ---------------------------------------------------------------------------
const played = page(SHIPPED_ORDER);
run(played, `(function(){
  state = starter('Roundtrip','marauder');
  // Real play, not a hand-written save object: the engine moves state.active to the next
  // area after a clear, so the walk follows that cursor. Acts 0-1 through the game's own
  // resolver write the clears, campaign state, rewards, gem XP and the log.
  for (let guard = 0; guard < 400; guard++) {
    if (!state.active) {
      const act = [0,1,2,3,4].find(i => actUnlocked(i) && !actComplete(i));
      if (act === undefined || start('campaign', act)) break;
    }
    const a = state.active;
    const stage = CAMPAIGN[a.index].stages[a.stage];
    if (stage.kind === 'claim') {
      // A quest turn-in is an action in town, not a run, so it clears the area cursor.
      if (claimCampaignQuest(a.index, a.stage)) break;
      state.active = null;
      continue;
    }
    const data = encounterData('campaign', a.index, state.map, undefined, a.stage);
    if (!data) break;
    completeRun(state.active, { ...data, survival: 2 });
  }
  give('prism', 12);
  give('spark', 40);
  // Two nodes out from the class start, through the real allocator, so the tree carries
  // a parent chain a validator can reject if it drifts.
  const root = PASSIVE_NODES[passiveStartId(state.passiveTree)];
  for (const id of root.links.slice(0, 2)) allocatePassive(id);
  const weapon = state.gear.weapon;
  weapon.sockets = 2; weapon.links = 2; weapon.colors = ['R','G'];
  weapon.gems = [null, null];
  // socketGem is the writer the game uses, and it is what assigns a gem its id.
  socketGem(weapon, 0, makeGem('cleave', 20, 500));
  socketGem(weapon, 1, makeGem('faster-attacks-support', 20, 500));
  weapon.gems[0].quality = 18;
  state.activeGemId = weapon.gems[0].id;
})()`);
const playedShape = run(played, `({
  level: state.level, clears: state.clears[0], total: state.total,
  allocated: state.passiveTree.allocated.length,
  slugs: state.gear.weapon.gems.map(g => g && g.slug),
})`);
assert.ok(playedShape.clears > 5, 'the campaign walk cleared real areas');
assert.ok(playedShape.level > 1, 'the walk leveled the character');
assert.ok(playedShape.allocated >= 2, 'the allocator placed nodes');
assert.ok(playedShape.total > 5, 'the runs went through the real reward path');
run(played, 'save()');
const savedBytes = played.store.get('ashen-atlas-v1');
assert.ok(savedBytes, 'save() wrote the active slot');

assert.ok(run(played, 'JSON.parse(localStorage.getItem(SAVE_KEY)).mapWins.length') === 17,
  'the writer emits the full 17 map tiers');

// The same bytes in a page that has never seen them: the boot reader (engine.js only, as
// the shipped page is when it first validates) and the switched reader (gems.js included).
for (const [label, files] of [['boot read', BOOT_ORDER], ['switch read', SHIPPED_ORDER]]) {
  const again = page(files, { 'ashen-atlas-v1': savedBytes });
  const back = run(again, `(function(){
    const s = restore();
    return s && {
      name: s.characterName, level: s.level, clears: s.clears[0], total: s.total,
      gems: s.gear.weapon.gems.map(g => g && g.slug), quality: s.gear.weapon.gems[0].quality,
      active: s.activeGemId === s.gear.weapon.gems[0].id, allocated: s.passiveTree.allocated.length,
      prisms: s.cash.prism, validBoot: validSave(s), log: s.log.length,
    };
  })()`);
  assert.ok(back, `${label}: the character came back instead of null`);
  assert.equal(back.name, 'Roundtrip', `${label}: same character`);
  assert.equal(back.level, playedShape.level, `${label}: level preserved`);
  assert.equal(back.clears, playedShape.clears, `${label}: campaign progress preserved`);
  // join, not deepEqual: arrays built inside the vm are not this realm's Array, and the
  // strict comparison fails on the prototype, not on the contents.
  assert.equal(back.gems.join(','), playedShape.slugs.join(','), `${label}: socketed gems preserved`);
  assert.equal(back.quality, 18, `${label}: gem quality preserved`);
  assert.ok(back.active, `${label}: the active gem still points at a socketed gem`);
  assert.equal(back.allocated, playedShape.allocated, `${label}: passive nodes stay allocated`);
  assert.equal(back.prisms, 12, `${label}: currency preserved`);
  assert.ok(back.validBoot, `${label}: the loaded state re-validates in ${label}`);
  assert.ok(back.log > 0, `${label}: the log survived`);
}

// ---------------------------------------------------------------------------
// 2. The measured defect: a save whose fixed-length arrays are short.
// ---------------------------------------------------------------------------
for (const [field, full] of [['mapWins', 17], ['clears', 10], ['bossWins', 5]]) {
  const short = full - 1;
  const broken = page(SHIPPED_ORDER);
  run(broken, `(function(){
    state = starter('ShortArrays','duelist');
    state.${field} = state.${field}.slice(0, ${short});
    save();
  })()`);
  const bytes = broken.store.get('ashen-atlas-v1');
  assert.equal(JSON.parse(bytes)[field].length, short, `${field} was shortened on disk to ${short}`);
  const back = page(SHIPPED_ORDER, { 'ashen-atlas-v1': bytes });
  const state = run(back, 'restore()');
  assert.ok(state, `${field} with ${short} entries still boots the character`);
  assert.equal(state.characterName, 'ShortArrays');
  assert.equal(state[field].length, full, `${field} padded to ${full}`);
  assert.ok(state[field].every(n => Number.isInteger(n) && n >= 0), `${field} padded with zeros only`);
  assert.ok(run(back, 'validSave(state)'), `${field} padded save re-validates`);
  // And the padding is idempotent: saving and reading again changes nothing.
  const twice = page(SHIPPED_ORDER, { 'ashen-atlas-v1': run(back, '(save(), localStorage.getItem(SAVE_KEY))') });
  assert.equal(run(twice, 'restore()')?.[field].length, full, `${field} padding is stable across saves`);
}

// ---------------------------------------------------------------------------
// 3. Garbage is still refused - and the bytes stay reachable for "Save a copy".
// ---------------------------------------------------------------------------
for (const [label, value] of [['long array', '(state.mapWins.push(1), state.mapWins)'],
  ['not an array', 'state.mapWins = "17 wins"']]) {
  const bad = page(SHIPPED_ORDER);
  run(bad, `(function(){ state = starter('Garbage','witch'); ${value}; save(); })()`);
  const bytes = bad.store.get('ashen-atlas-v1');
  const refused = page(SHIPPED_ORDER, { 'ashen-atlas-v1': bytes });
  assert.equal(run(refused, 'restore()'), null, `${label} mapWins is refused, not invented`);
  assert.notEqual(run(refused, 'localStorage.getItem(SAVE_KEY)'), null,
    `${label}: the refused bytes stay in storage, which is what Settings offers to copy`);
}

// ---------------------------------------------------------------------------
// 4. A save from before the gem features existed.
// ---------------------------------------------------------------------------
const legacy = page(SHIPPED_ORDER);
run(legacy, `(function(){
  state = starter('Legacy','scion');
  delete state.gemStash; delete state.gemVersion; delete state.activeGemId;
  for (const item of Object.values(state.gear)) delete item.gems;
  save();
})()`);
const legacyBack = page(SHIPPED_ORDER, { 'ashen-atlas-v1': legacy.store.get('ashen-atlas-v1') });
const legacyState = run(legacyBack, 'restore()');
assert.ok(legacyState, 'a save with no gem fields at all still boots');
assert.equal(legacyState.characterName, 'Legacy');
assert.ok(run(legacyBack, 'validSave(state)'), 'the defaults migrate adds keep it valid');

console.log('Save round-trip: a played character comes back under the boot reader and the switch reader;'
  + ' short clears/mapWins/bossWins are padded and boot; garbage is refused with its bytes kept;'
  + ' a gem-less save still validates.');
