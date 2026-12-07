#!/usr/bin/env node
/**
 * Item base identity: an item's base survives table edits via an optional baseName string.
 *
 * Cases, each ending with the character back by name rather than a bare boolean:
 *   - an old-style item with only an index still loads and resolves to the same base name as today, for all 8 slots;
 *   - an item with baseName + index resolves by name;
 *   - an item with an unknown baseName loads, is repaired to that slot's index-0 base, and the save is NOT refused;
 *   - a full save roundtrip (serialize -> parse -> validate) for each of those three shapes under BOTH the engine reader and the gems-wrapped reader;
 *   - an out-of-table base index keeps the character: validSave still refuses it, but migrate resolves it to the slot's first base before the validator runs;
 *   - a baseName that disagrees with the index wins, and the BASES row the engine powers the item with follows the name;
 *   - every item the engine creates keeps (index, name) in step, including a campaign quest reward that forces a base.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BOOT_ORDER = ['passive-reference.js', 'passive-tree.js', 'passive-art.js', 'atlas-tree.js',
  'atlas-art.js', 'gems-art.js', 'gem-descs.js', 'gem-quality.js', 'gem-supports.js',
  'atlas-graph.js', 'passives.js', 'campaign.js', 'gems-reference.js', 'weapon-bases.js', 'engine.js'];
const SHIPPED_ORDER = [...BOOT_ORDER, 'gems.js'];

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
// Helpers to read the current base names from SLOT for each slot
// ---------------------------------------------------------------------------
function getSlotBaseNames(context) {
  return run(context, `Object.fromEntries(Object.entries(SLOT).map(([k,v])=>[k,v[2]]))`);
}

// ---------------------------------------------------------------------------
// 1. Old-style item (index only) resolves to same base name as today, all 8 slots
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slotBases = getSlotBaseNames(ctx);
  for (const slot of Object.keys(slotBases)) {
    for (let baseIdx = 0; baseIdx < 4; baseIdx++) {
      const ctx2 = page(BOOT_ORDER);
      run(ctx2, `(function(){
        state = starter('Test','marauder');
        state.gear.${slot}.base = ${baseIdx};
        delete state.gear.${slot}.baseName;
        state.gear.${slot}.id = 'test-item';
        save();
      })()`);
      const saved = ctx2.store.get('ashen-atlas-v1');
      const parsed = JSON.parse(saved);
      // The saved item should have baseName backfilled by migrate on load
      const back = page(BOOT_ORDER, { 'ashen-atlas-v1': saved });
      const state = run(back, 'restore()');
      assert.ok(state, `boot read: ${slot}[${baseIdx}] boots`);
      const item = state.gear[slot];
      const expectedName = slotBases[slot][baseIdx];
      const actualName = run(back, `revealName(${JSON.stringify(item)})`);
      assert.equal(actualName, expectedName, `boot read: ${slot}[${baseIdx}] resolves to "${expectedName}"`);
      assert.ok(run(back, 'validSave(state)'), `boot read: ${slot}[${baseIdx}] re-validates`);

      // Also test under gems-wrapped reader (SHIPPED_ORDER)
      const back2 = page(SHIPPED_ORDER, { 'ashen-atlas-v1': saved });
      const state2 = run(back2, 'restore()');
      assert.ok(state2, `switch read: ${slot}[${baseIdx}] boots`);
      const actualName2 = run(back2, `revealName(${JSON.stringify(state2.gear[slot])})`);
      assert.equal(actualName2, expectedName, `switch read: ${slot}[${baseIdx}] resolves to "${expectedName}"`);
      assert.ok(run(back2, 'validSave(state)'), `switch read: ${slot}[${baseIdx}] re-validates`);
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Item with baseName + index resolves by name
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slotBases = getSlotBaseNames(ctx);
  for (const slot of Object.keys(slotBases)) {
    for (let baseIdx = 0; baseIdx < 4; baseIdx++) {
      const baseName = slotBases[slot][baseIdx];
      const ctx2 = page(BOOT_ORDER);
      run(ctx2, `(function(){
        state = starter('Test','marauder');
        state.gear.${slot}.base = ${baseIdx};
        state.gear.${slot}.baseName = "${baseName}";
        state.gear.${slot}.id = 'test-item';
        save();
      })()`);
      const saved = ctx2.store.get('ashen-atlas-v1');
      const back = page(BOOT_ORDER, { 'ashen-atlas-v1': saved });
      const state = run(back, 'restore()');
      assert.ok(state, `boot read: ${slot} with baseName="${baseName}" boots`);
      const actualName = run(back, `revealName(${JSON.stringify(state.gear[slot])})`);
      assert.equal(actualName, baseName, `boot read: ${slot} resolves by baseName to "${baseName}"`);
      assert.ok(run(back, 'validSave(state)'), `boot read: ${slot} with baseName re-validates`);

      // Switch read
      const back2 = page(SHIPPED_ORDER, { 'ashen-atlas-v1': saved });
      const state2 = run(back2, 'restore()');
      assert.ok(state2, `switch read: ${slot} with baseName="${baseName}" boots`);
      const actualName2 = run(back2, `revealName(${JSON.stringify(state2.gear[slot])})`);
      assert.equal(actualName2, baseName, `switch read: ${slot} resolves by baseName to "${baseName}"`);
      assert.ok(run(back2, 'validSave(state)'), `switch read: ${slot} with baseName re-validates`);
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Item with unknown baseName loads, repairs to slot's index-0 base, save NOT refused
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slotBases = getSlotBaseNames(ctx);
  for (const slot of Object.keys(slotBases)) {
    const idx0Name = slotBases[slot][0];
    const ctx2 = page(BOOT_ORDER);
    run(ctx2, `(function(){
      state = starter('Test','marauder');
      state.gear.${slot}.base = 0;
      state.gear.${slot}.baseName = "This Base Does Not Exist In Any Table";
      state.gear.${slot}.id = 'test-item';
      save();
    })()`);
    const saved = ctx2.store.get('ashen-atlas-v1');
    const back = page(BOOT_ORDER, { 'ashen-atlas-v1': saved });
    const state = run(back, 'restore()');
    assert.ok(state, `boot read: ${slot} with unknown baseName boots (not refused)`);
    const actualName = run(back, `revealName(${JSON.stringify(state.gear[slot])})`);
    assert.equal(actualName, idx0Name, `boot read: ${slot} repaired to index-0 base "${idx0Name}"`);
    assert.equal(state.gear[slot].base, 0, `boot read: ${slot} base index repaired to 0`);
    assert.ok(run(back, 'validSave(state)'), `boot read: ${slot} repaired save re-validates`);

    // Switch read
    const back2 = page(SHIPPED_ORDER, { 'ashen-atlas-v1': saved });
    const state2 = run(back2, 'restore()');
    assert.ok(state2, `switch read: ${slot} with unknown baseName boots (not refused)`);
    const actualName2 = run(back2, `revealName(${JSON.stringify(state2.gear[slot])})`);
    assert.equal(actualName2, idx0Name, `switch read: ${slot} repaired to index-0 base "${idx0Name}"`);
    assert.equal(state2.gear[slot].base, 0, `switch read: ${slot} base index repaired to 0`);
    assert.ok(run(back2, 'validSave(state)'), `switch read: ${slot} repaired save re-validates`);
  }
}

// ---------------------------------------------------------------------------
// 4. Full save roundtrip for each of the three shapes under BOTH readers
// ---------------------------------------------------------------------------
// This is implicitly covered by the assertions above (restore -> validSave passes)

// ---------------------------------------------------------------------------
// 5. An index the current table has no room for is REPAIRED, not refused.
//
// The probe is one past the end of each slot's own base table, so it stays honest as a table
// grows: the weapon table is the whole official list now, so index 4 is a real base and the
// row that has no room is 352. validSave refuses that index, and what the character never
// sees is the refusal, because migrate resolves every item's base before validSave runs and a
// base that matches nothing becomes the slot's first base. The point is the direction of the
// failure: a rolled-back or narrowed table costs a player a weapon base, never the character.
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slots = run(ctx, 'Object.keys(SLOT)');
  const slotBases = getSlotBaseNames(ctx);
  for (const slot of slots) {
    const tooBig = slotBases[slot].length;
    const ctx2 = page(BOOT_ORDER);
    run(ctx2, `(function(){
      state = starter('Test','marauder');
      state.gear.${slot}.base = ${tooBig};
      delete state.gear.${slot}.baseName;
      state.gear.${slot}.id = 'test-item';
      save();
    })()`);
    const saved = ctx2.store.get('ashen-atlas-v1');
    // the validator only accepts an index its own table has room for
    assert.equal(run(ctx2, `validSave(${JSON.stringify(JSON.parse(saved))})`), false,
      `${slot} base=${tooBig} is outside validSave's cap, which follows the slot's table length`);
    // and the character still comes back, on the slot's first base
    const back = page(BOOT_ORDER, { 'ashen-atlas-v1': saved });
    const state = run(back, 'restore()');
    assert.ok(state, `boot read: ${slot} base=${tooBig} keeps the character`);
    assert.equal(state.gear[slot].base, 0, `boot read: ${slot} base=${tooBig} repaired to index 0`);
    assert.equal(run(back, `revealName(${JSON.stringify(state.gear[slot])})`), slotBases[slot][0],
      `boot read: ${slot} base=${tooBig} reads as "${slotBases[slot][0]}"`);

    const back2 = page(SHIPPED_ORDER, { 'ashen-atlas-v1': saved });
    const state2 = run(back2, 'restore()');
    assert.ok(state2, `switch read: ${slot} base=${tooBig} keeps the character`);
    assert.equal(state2.gear[slot].base, 0, `switch read: ${slot} base=${tooBig} repaired to index 0`);
  }
  // And the other direction, which is the reason the table could be widened at all: an index the
  // grown weapon table does have room for is accepted and reads its own official row. The four
  // bases old saves hold stop at index 3, so 4 is the first row only this landing can hand out.
  const grown = page(BOOT_ORDER);
  run(grown, `(function(){
    state = starter('Test','marauder');
    state.gear.weapon.base = 4;
    delete state.gear.weapon.baseName;
    state.gear.weapon.id = 'test-item';
    save();
  })()`);
  const grownSaved = grown.store.get('ashen-atlas-v1');
  assert.equal(run(grown, `validSave(${JSON.stringify(JSON.parse(grownSaved))})`), true,
    'a weapon base index the official table has room for is accepted by validSave');
  const grownBack = page(BOOT_ORDER, { 'ashen-atlas-v1': grownSaved });
  const grownState = run(grownBack, 'restore()');
  assert.ok(grownState, 'boot read: a level-table weapon base keeps the character');
  assert.equal(grownState.gear.weapon.base, 4, 'boot read: index 4 keeps its index');
  assert.equal(run(grownBack, `revealName(${JSON.stringify(grownState.gear.weapon)})`), slotBases.weapon[4],
    `boot read: index 4 reads as "${slotBases.weapon[4]}"`);
}

// ---------------------------------------------------------------------------
// 5b. The NAME wins over a stale index, and the stats follow it.
//
// This is the half an out-of-range index would otherwise break: the engine's damage model
// reads BASES[slot][item.base], so an item whose baseName says one base and whose index says
// another would show one base and hit like a second one. resolveBaseName rewrites the index
// while resolving, so the number and the label can never disagree.
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slotBases = getSlotBaseNames(ctx);
  for (const slot of ['weapon', 'body']) {
    for (let want = 0; want < 4; want++) {
      const ctx2 = page(BOOT_ORDER);
      run(ctx2, `(function(){
        state = starter('Test','marauder');
        state.gear.${slot}.base = 0;
        state.gear.${slot}.baseName = ${JSON.stringify(slotBases[slot][want])};
        state.gear.${slot}.id = 'test-item';
        save();
      })()`);
      const saved = ctx2.store.get('ashen-atlas-v1');
      const back = page(BOOT_ORDER, { 'ashen-atlas-v1': saved });
      const state = run(back, 'restore()');
      assert.ok(state, `${slot} named "${slotBases[slot][want]}" boots`);
      assert.equal(state.gear[slot].base, want, `${slot} "${slotBases[slot][want]}" rewrites the stale index 0 to ${want}`);
      const label = run(back, `revealName(${JSON.stringify(state.gear[slot])})`);
      const stats = run(back, `JSON.stringify(BASES[${JSON.stringify(slot)}][state.gear[${JSON.stringify(slot)}].base])`);
      const fromName = run(back, `JSON.stringify(BASES[${JSON.stringify(slot)}][SLOT[${JSON.stringify(slot)}][2].indexOf(${JSON.stringify(label)})])`);
      assert.equal(stats, fromName, `${slot} "${label}" reads its own BASES row, not the stale index's`);
    }
  }
}

// ---------------------------------------------------------------------------
// 6. makeItem sets baseName on every item it creates
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slotBases = getSlotBaseNames(ctx);
  for (const slot of Object.keys(slotBases)) {
    const ctx2 = page(BOOT_ORDER);
    const item = run(ctx2, `makeItem('${slot}', 50, 'rare')`);
    assert.ok(item.baseName, `makeItem('${slot}') sets baseName`);
    assert.equal(item.baseName, slotBases[slot][item.base], `makeItem('${slot}') baseName matches base index`);
  }
}

// ---------------------------------------------------------------------------
// 7. migrate backfills baseName for existing items
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slotBases = getSlotBaseNames(ctx);
  for (const slot of Object.keys(slotBases)) {
    for (let baseIdx = 0; baseIdx < 4; baseIdx++) {
      const ctx2 = page(BOOT_ORDER);
      run(ctx2, `(function(){
        state = starter('Test','marauder');
        state.gear.${slot}.base = ${baseIdx};
        delete state.gear.${slot}.baseName;
        const m = migrate(state);
        return m.gear.${slot}.baseName;
      })()`);
      const baseName = run(ctx2, `migrate(starter('Test','marauder')).gear.${slot}.baseName`);
      // Actually test with a save that has no baseName
      const ctx3 = page(BOOT_ORDER);
      run(ctx3, `(function(){
        state = starter('Test','marauder');
        state.gear.${slot}.base = ${baseIdx};
        delete state.gear.${slot}.baseName;
        save();
      })()`);
      const saved = ctx3.store.get('ashen-atlas-v1');
      const back = page(BOOT_ORDER, { 'ashen-atlas-v1': saved });
      const state = run(back, 'restore()');
      assert.ok(state, `migrate: ${slot}[${baseIdx}] boots`);
      assert.equal(state.gear[slot].baseName, slotBases[slot][baseIdx], `migrate backfills baseName for ${slot}[${baseIdx}]`);
    }
  }
}

// ---------------------------------------------------------------------------
// 8. Bag items also get baseName handling
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slotBases = getSlotBaseNames(ctx);
  for (const slot of Object.keys(slotBases)) {
    for (let baseIdx = 0; baseIdx < 4; baseIdx++) {
      const baseName = slotBases[slot][baseIdx];
      const ctx2 = page(BOOT_ORDER);
      run(ctx2, `(function(){
        state = starter('Test','marauder');
        state.bag.push({...makeItem('${slot}', 50, 'rare'), base: ${baseIdx}, baseName: "${baseName}", id: 'bag-test'});
        save();
      })()`);
      const saved = ctx2.store.get('ashen-atlas-v1');
      const back = page(BOOT_ORDER, { 'ashen-atlas-v1': saved });
      const state = run(back, 'restore()');
      assert.ok(state, `boot read: bag ${slot}[${baseIdx}] with baseName boots`);
      const bagItem = state.bag.find(i => i.id === 'bag-test');
      assert.ok(bagItem, `bag item found`);
      const actualName = run(back, `revealName(${JSON.stringify(bagItem)})`);
      assert.equal(actualName, baseName, `boot read: bag ${slot} resolves by baseName to "${baseName}"`);
      assert.ok(run(back, 'validSave(state)'), `boot read: bag ${slot} with baseName re-validates`);
    }
  }
}

// ---------------------------------------------------------------------------
// 9. Every item the engine CREATES keeps (index, name) in step.
//
// A campaign quest reward forces a base after makeItem has already picked one, which is the
// one place a writer could move the index and leave the name behind - and then the name
// would win on the next load and hand the player back the base they were not given.
// ---------------------------------------------------------------------------
{
  const ctx = page(BOOT_ORDER);
  const slotBases = getSlotBaseNames(ctx);
  const created = run(ctx, `(()=>{
    state = starter('Test','marauder');
    const made = [];
    for(const slot of Object.keys(SLOT)){made.push(makeItem(slot,60,'rare'));made.push(makeItem(slot,1,'normal',true));}
    makeTabula(state.gear.body);
    made.push(state.gear.body);
    state.campaign.quests=[];
    completeQuest('swig',10);completeQuest('hag',10);
    for(const item of state.bag)made.push(item);
    return made.map(i=>({slot:i.slot,base:i.base,baseName:i.baseName,rarity:i.rarity}));
  })()`);
  assert.ok(created.length >= 20, `created ${created.length} items to check`);
  for (const item of created) {
    assert.equal(item.baseName, slotBases[item.slot][item.base],
      `created ${item.slot} item (rarity ${item.rarity}) has base ${item.base} but baseName "${item.baseName}"`);
  }
  const rewards = created.filter((i) => i.slot === 'ring' && (i.base === 1 || i.base === 2));
  assert.ok(rewards.length >= 2, `both quest reward rings are in the bag (${rewards.map((r) => r.baseName).join(', ')})`);
  assert.equal(rewards.find((r) => r.base === 1).baseName, slotBases.ring[1], 'the quest ring at index 1 is named for index 1');
  assert.equal(rewards.find((r) => r.base === 2).baseName, slotBases.ring[2], 'the quest ring at index 2 is named for index 2');
}

console.log('test-item-identity: all assertions passed');
