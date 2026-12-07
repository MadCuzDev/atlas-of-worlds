#!/usr/bin/env node
/**
 * Character slots: three characters share one browser, each in its own save key,
 * with one active-slot key deciding which one the page boots into.
 *
 * The suite runs src/engine.js in a vm over a multi-key localStorage mock (the other
 * suites mock a single key, which cannot show slots apart) and checks:
 *   - a save at the original key becomes Character 1, with no migration;
 *   - save() and restore() follow the active slot, and switching writes only the
 *     active-slot key - the other slots are untouched;
 *   - a junk active-slot value boots slot 1, as a first visit does;
 *   - once a switch has started, save() is silent until reload, so the autosave
 *     ticker cannot write the departing character into the slot being switched to;
 *   - a slot the page plays cannot be deleted, an empty slot deletes to nothing;
 *   - the Scion is an ordinary class: a new character may be one, and an old save
 *     that recorded her as locked still validates after migration;
 *   - a character wears a ring in each of the two ring slots, and a save written when
 *     there was only one ring slot gains the second ring on load.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph', 'passives', 'campaign', 'weapon-bases', 'engine'];
const engine = files.map(name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');

function run(code, initial = {}) {
  const store = new Map(Object.entries(initial));
  const context = vm.createContext({
    assert,
    crypto: { randomUUID },
    localStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)); },
      removeItem: key => { store.delete(key); }
    }
  });
  vm.runInContext(`Math.random=()=>0.5;\n${engine}`, context);
  return vm.runInContext(code, context);
}

// The save at the original key is Character 1: no migration, no second copy, and
// save() keeps writing the same key it always used.
run(`
localStorage.setItem(SAVE_KEY,JSON.stringify(starter('Legacy','marauder',false)));
assert(activeSlot()===1);
assert(restore().characterName==='Legacy');
assert(readSlot(2)===null&&readSlot(3)===null);
state=restore();state.level=7;save();
assert(JSON.parse(localStorage.getItem(SAVE_KEY)).level===7);
assert(localStorage.getItem(SAVE_KEY+'-2')===null&&localStorage.getItem(SAVE_KEY+'-3')===null);
assert(activeSlot()===1);
`);

// Two characters in two keys: switching moves the active-slot key only, and each
// slot keeps its own save while boot reads the active one.
run(`
localStorage.setItem(SAVE_KEY,JSON.stringify(starter('One','marauder',false)));
localStorage.setItem(SAVE_KEY+'-2',JSON.stringify(starter('Two','ranger',false)));
state=restore();
assert(state.characterName==='One');
save();
assert(setSlot(2)&&activeSlot()===2);
assert(restore().characterName==='Two');
state=restore();state.level=12;save();
assert(JSON.parse(localStorage.getItem(SAVE_KEY+'-2')).level===12);
const untouched=JSON.parse(localStorage.getItem(SAVE_KEY));
assert(untouched.characterName==='One'&&untouched.level===1);
assert(!setSlot(0)&&!setSlot(4)&&!setSlot('2')&&activeSlot()===2);
`);

// A junk or out-of-range active-slot value falls back to slot 1, like a first visit.
for (const junk of ['banana', '0', '99', '', '1.5']) {
  run(`
  assert(activeSlot()===1);
  assert(restore()===null);
  `, { 'ashen-atlas-v1-slots': junk });
}

// Deletion: never the played slot, never an empty one; a held inactive slot goes
// completely, its save key and nothing else.
run(`
localStorage.setItem(SAVE_KEY,JSON.stringify(starter('One','marauder',false)));
localStorage.setItem(SAVE_KEY+'-2',JSON.stringify(starter('Two','ranger',false)));
assert(!deleteSlot(1));
assert(deleteSlot(2));
assert(readSlot(2)===null);
assert(localStorage.getItem(SAVE_KEY+'-2')===null);
assert(!deleteSlot(2));
assert(!deleteSlot(4));
assert(localStorage.getItem(SAVE_KEY)!==null);
`);

// The autosave race: the switcher's ticker fires between moving the active-slot
// key and the page reload. From the moment switching starts, save() is silent, so
// the departing character never lands in the slot being switched to.
run(`
localStorage.setItem(SAVE_KEY,JSON.stringify(starter('One','marauder',false)));
state=restore();state.level=3;save();
setSlot(2);
switching=true;
state.level=9;save();
assert(JSON.parse(localStorage.getItem(SAVE_KEY)).level===3);
assert(localStorage.getItem(SAVE_KEY+'-2')===null);
`);

// A corrupt slot is never booted: restore on a junk payload is the empty-slot path.
run(`
localStorage.setItem(SAVE_KEY+'-3','{not json');
assert(readSlot(3)===null);
localStorage.setItem(SAVE_KEY+'-3',JSON.stringify({v:1}));
assert(readSlot(3)===null);
`, {});

// The Scion is an ordinary class: a fresh character may be one with no flag set
// anywhere, and an old save that recorded her as locked still validates after
// migration, which forces the legacy field true.
run(`
const her=starter('Her','scion');
assert(her.passiveTree.classId==='scion'&&her.scionUnlocked===true);
assert(validSave(her));
localStorage.setItem(SAVE_KEY,JSON.stringify(her));
assert(readSlot(1).passiveTree.classId==='scion');
`);
run(`
const old=starter('Old','scion');
old.scionUnlocked=false;
const moved=migrate(old);
assert(moved.scionUnlocked===true&&moved.passiveTree.classId==='scion');
assert(validSave(moved));
`);

// Two ring slots: a new character wears a ring in each, the second behaves exactly
// like jewellery (no socket, no colour, and the ring affix pool), and a save written
// when there was only one ring slot gains the second one on load.
run(`
assert(Object.hasOwn(SLOT,'ring2')&&Object.keys(SLOT).length===8);
const fresh=starter('Fresh','marauder');
assert(Object.keys(fresh.gear).join()==='weapon,helmet,body,gloves,boots,ring,ring2,amulet');
assert(fresh.gear.ring.slot==='ring'&&fresh.gear.ring2.slot==='ring2');
assert(fresh.gear.ring.id!==fresh.gear.ring2.id);
assert(fresh.gear.ring2.sockets===0&&fresh.gear.ring2.colors.length===0);
assert(BASES.ring.length===BASES.ring2.length&&BASES.ring.every((b,i)=>BASES.ring2[i].level===b.level));
assert(validSave(fresh));
const ring=makeItem('ring2',50,'rare');
ring.mods=[];
assert(affixPool(ring,null,key=>key==='leech').includes('leech'));
const twin=makeItem('ring',50,'rare');
twin.mods=[];
assert(affixPool(twin,null,key=>key==='leech').includes('leech'));
assert(homeSlots({slot:'ring'}).join()==='ring,ring2'&&homeSlots({slot:'ring2'}).join()==='ring2,ring');
assert(homeSlots({slot:'weapon'}).join()==='weapon'&&homeSlots({slot:'amulet'}).join()==='amulet');
// Equipping asks where the item goes: the chosen slot when it is a legal home, the slot
// on screen when that is one, otherwise the item's own slot.
assert(equipTarget({slot:'ring'},'ring2','ring')==='ring2');
assert(equipTarget({slot:'ring2'},'ring','ring2')==='ring');
assert(equipTarget({slot:'ring'},'','ring2')==='ring2');
assert(equipTarget({slot:'ring'},'amulet','ring2')==='ring2');
assert(equipTarget({slot:'ring'},'ring','weapon')==='ring');
assert(equipTarget({slot:'boots'},'ring','ring2')==='boots');
`);
run(`
const solo=starter('Solo','witch');
delete solo.gear.ring2;
assert(!validSave(solo));
const fixed=migrate(solo);
assert(fixed.gear.ring2.slot==='ring2'&&fixed.gear.ring2.ilvl===1);
assert(validSave(fixed));
`);

// starter() and validSave still round-trip through a slot, so a created character is
// a legal save in its new key.
run(`
assert(setSlot(3));
state=starter('Three','shadow',false);
save();
assert(readSlot(3).characterName==='Three');
assert(activeSlot()===3);
assert(restore().characterName==='Three');
`);

console.log('test-characters: all assertions passed');
