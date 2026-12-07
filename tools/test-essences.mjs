import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph', 'passives', 'campaign', 'weapon-bases', 'engine'];
const engine = files.map(name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');
const gemsRef = readFileSync(new URL('../src/gems-reference.js', import.meta.url), 'utf8');
const gemsJs = readFileSync(new URL('../src/gems.js', import.meta.url), 'utf8');
function run(code, stored = null) {
  const storage = { value: stored, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
  vm.runInContext(`Math.random=()=>0.5;\n${engine}\n${gemsRef}\n${gemsJs}`, context);
  return vm.runInContext(code, context);
}

const POEDB = {
  essHatred1: ['Whispering Essence of Hatred', 'Whispering_Essence_of_Hatred'],
  essHatred2: ['Muttering Essence of Hatred', 'Muttering_Essence_of_Hatred'],
  essHatred3: ['Weeping Essence of Hatred', 'Weeping_Essence_of_Hatred'],
  essHatred4: ['Wailing Essence of Hatred', 'Wailing_Essence_of_Hatred'],
  essHatred5: ['Screaming Essence of Hatred', 'Screaming_Essence_of_Hatred'],
  essHatred6: ['Shrieking Essence of Hatred', 'Shrieking_Essence_of_Hatred'],
  essHatred7: ['Deafening Essence of Hatred', 'Deafening_Essence_of_Hatred'],
  essWoe1: ['Whispering Essence of Woe', 'Whispering_Essence_of_Woe'],
  essWoe2: ['Muttering Essence of Woe', 'Muttering_Essence_of_Woe'],
  essWoe3: ['Weeping Essence of Woe', 'Weeping_Essence_of_Woe'],
  essWoe4: ['Wailing Essence of Woe', 'Wailing_Essence_of_Woe'],
  essWoe5: ['Screaming Essence of Woe', 'Screaming_Essence_of_Woe'],
  essWoe6: ['Shrieking Essence of Woe', 'Shrieking_Essence_of_Woe'],
  essWoe7: ['Deafening Essence of Woe', 'Deafening_Essence_of_Woe'],
  essGreed1: ['Whispering Essence of Greed', 'Whispering_Essence_of_Greed'],
  essGreed2: ['Muttering Essence of Greed', 'Muttering_Essence_of_Greed'],
  essGreed3: ['Weeping Essence of Greed', 'Weeping_Essence_of_Greed'],
  essGreed4: ['Wailing Essence of Greed', 'Wailing_Essence_of_Greed'],
  essGreed5: ['Screaming Essence of Greed', 'Screaming_Essence_of_Greed'],
  essGreed6: ['Shrieking Essence of Greed', 'Shrieking_Essence_of_Greed'],
  essGreed7: ['Deafening Essence of Greed', 'Deafening_Essence_of_Greed'],
  essContempt1: ['Whispering Essence of Contempt', 'Whispering_Essence_of_Contempt'],
  essContempt2: ['Muttering Essence of Contempt', 'Muttering_Essence_of_Contempt'],
  essContempt3: ['Weeping Essence of Contempt', 'Weeping_Essence_of_Contempt'],
  essContempt4: ['Wailing Essence of Contempt', 'Wailing_Essence_of_Contempt'],
  essContempt5: ['Screaming Essence of Contempt', 'Screaming_Essence_of_Contempt'],
  essContempt6: ['Shrieking Essence of Contempt', 'Shrieking_Essence_of_Contempt'],
  essContempt7: ['Deafening Essence of Contempt', 'Deafening_Essence_of_Contempt'],
  essSorrow2: ['Muttering Essence of Sorrow', 'Muttering_Essence_of_Sorrow'],
  essSorrow3: ['Weeping Essence of Sorrow', 'Weeping_Essence_of_Sorrow'],
  essSorrow4: ['Wailing Essence of Sorrow', 'Wailing_Essence_of_Sorrow'],
  essSorrow5: ['Screaming Essence of Sorrow', 'Screaming_Essence_of_Sorrow'],
  essSorrow6: ['Shrieking Essence of Sorrow', 'Shrieking_Essence_of_Sorrow'],
  essSorrow7: ['Deafening Essence of Sorrow', 'Deafening_Essence_of_Sorrow'],
  essAnger2: ['Muttering Essence of Anger', 'Muttering_Essence_of_Anger'],
  essAnger3: ['Weeping Essence of Anger', 'Weeping_Essence_of_Anger'],
  essAnger4: ['Wailing Essence of Anger', 'Wailing_Essence_of_Anger'],
  essAnger5: ['Screaming Essence of Anger', 'Screaming_Essence_of_Anger'],
  essAnger6: ['Shrieking Essence of Anger', 'Shrieking_Essence_of_Anger'],
  essAnger7: ['Deafening Essence of Anger', 'Deafening_Essence_of_Anger'],
  essTorment2: ['Muttering Essence of Torment', 'Muttering_Essence_of_Torment'],
  essTorment3: ['Weeping Essence of Torment', 'Weeping_Essence_of_Torment'],
  essTorment4: ['Wailing Essence of Torment', 'Wailing_Essence_of_Torment'],
  essTorment5: ['Screaming Essence of Torment', 'Screaming_Essence_of_Torment'],
  essTorment6: ['Shrieking Essence of Torment', 'Shrieking_Essence_of_Torment'],
  essTorment7: ['Deafening Essence of Torment', 'Deafening_Essence_of_Torment'],
  essFear2: ['Muttering Essence of Fear', 'Muttering_Essence_of_Fear'],
  essFear3: ['Weeping Essence of Fear', 'Weeping_Essence_of_Fear'],
  essFear4: ['Wailing Essence of Fear', 'Wailing_Essence_of_Fear'],
  essFear5: ['Screaming Essence of Fear', 'Screaming_Essence_of_Fear'],
  essFear6: ['Shrieking Essence of Fear', 'Shrieking_Essence_of_Fear'],
  essFear7: ['Deafening Essence of Fear', 'Deafening_Essence_of_Fear'],
  essSuffering3: ['Weeping Essence of Suffering', 'Weeping_Essence_of_Suffering'],
  essSuffering4: ['Wailing Essence of Suffering', 'Wailing_Essence_of_Suffering'],
  essSuffering5: ['Screaming Essence of Suffering', 'Screaming_Essence_of_Suffering'],
  essSuffering6: ['Shrieking Essence of Suffering', 'Shrieking_Essence_of_Suffering'],
  essSuffering7: ['Deafening Essence of Suffering', 'Deafening_Essence_of_Suffering'],
  essRage3: ['Weeping Essence of Rage', 'Weeping_Essence_of_Rage'],
  essRage4: ['Wailing Essence of Rage', 'Wailing_Essence_of_Rage'],
  essRage5: ['Screaming Essence of Rage', 'Screaming_Essence_of_Rage'],
  essRage6: ['Shrieking Essence of Rage', 'Shrieking_Essence_of_Rage'],
  essRage7: ['Deafening Essence of Rage', 'Deafening_Essence_of_Rage'],
  essWrath3: ['Weeping Essence of Wrath', 'Weeping_Essence_of_Wrath'],
  essWrath4: ['Wailing Essence of Wrath', 'Wailing_Essence_of_Wrath'],
  essWrath5: ['Screaming Essence of Wrath', 'Screaming_Essence_of_Wrath'],
  essWrath6: ['Shrieking Essence of Wrath', 'Shrieking_Essence_of_Wrath'],
  essWrath7: ['Deafening Essence of Wrath', 'Deafening_Essence_of_Wrath'],
  essDoubt3: ['Weeping Essence of Doubt', 'Weeping_Essence_of_Doubt'],
  essDoubt4: ['Wailing Essence of Doubt', 'Wailing_Essence_of_Doubt'],
  essDoubt5: ['Screaming Essence of Doubt', 'Screaming_Essence_of_Doubt'],
  essDoubt6: ['Shrieking Essence of Doubt', 'Shrieking_Essence_of_Doubt'],
  essDoubt7: ['Deafening Essence of Doubt', 'Deafening_Essence_of_Doubt'],
  essAnguish4: ['Wailing Essence of Anguish', 'Wailing_Essence_of_Anguish'],
  essAnguish5: ['Screaming Essence of Anguish', 'Screaming_Essence_of_Anguish'],
  essAnguish6: ['Shrieking Essence of Anguish', 'Shrieking_Essence_of_Anguish'],
  essAnguish7: ['Deafening Essence of Anguish', 'Deafening_Essence_of_Anguish'],
  essLoathing4: ['Wailing Essence of Loathing', 'Wailing_Essence_of_Loathing'],
  essLoathing5: ['Screaming Essence of Loathing', 'Screaming_Essence_of_Loathing'],
  essLoathing6: ['Shrieking Essence of Loathing', 'Shrieking_Essence_of_Loathing'],
  essLoathing7: ['Deafening Essence of Loathing', 'Deafening_Essence_of_Loathing'],
  essSpite4: ['Wailing Essence of Spite', 'Wailing_Essence_of_Spite'],
  essSpite5: ['Screaming Essence of Spite', 'Screaming_Essence_of_Spite'],
  essSpite6: ['Shrieking Essence of Spite', 'Shrieking_Essence_of_Spite'],
  essSpite7: ['Deafening Essence of Spite', 'Deafening_Essence_of_Spite'],
  essZeal4: ['Wailing Essence of Zeal', 'Wailing_Essence_of_Zeal'],
  essZeal5: ['Screaming Essence of Zeal', 'Screaming_Essence_of_Zeal'],
  essZeal6: ['Shrieking Essence of Zeal', 'Shrieking_Essence_of_Zeal'],
  essZeal7: ['Deafening Essence of Zeal', 'Deafening_Essence_of_Zeal'],
  essMisery5: ['Screaming Essence of Misery', 'Screaming_Essence_of_Misery'],
  essMisery6: ['Shrieking Essence of Misery', 'Shrieking_Essence_of_Misery'],
  essMisery7: ['Deafening Essence of Misery', 'Deafening_Essence_of_Misery'],
  essDread5: ['Screaming Essence of Dread', 'Screaming_Essence_of_Dread'],
  essDread6: ['Shrieking Essence of Dread', 'Shrieking_Essence_of_Dread'],
  essDread7: ['Deafening Essence of Dread', 'Deafening_Essence_of_Dread'],
  essScorn5: ['Screaming Essence of Scorn', 'Screaming_Essence_of_Scorn'],
  essScorn6: ['Shrieking Essence of Scorn', 'Shrieking_Essence_of_Scorn'],
  essScorn7: ['Deafening Essence of Scorn', 'Deafening_Essence_of_Scorn'],
  essEnvy5: ['Screaming Essence of Envy', 'Screaming_Essence_of_Envy'],
  essEnvy6: ['Shrieking Essence of Envy', 'Shrieking_Essence_of_Envy'],
  essEnvy7: ['Deafening Essence of Envy', 'Deafening_Essence_of_Envy'],
  essDesolation: ['Essence of Desolation', 'Essence_of_Desolation'],
  essTrickery: ['Essence of Trickery', 'Essence_of_Trickery'],
  essHysteria: ['Essence of Hysteria', 'Essence_of_Hysteria'],
  essInsanity: ['Essence of Insanity', 'Essence_of_Insanity'],
  essHorror: ['Essence of Horror', 'Essence_of_Horror'],
  essDelirium: ['Essence of Delirium', 'Essence_of_Delirium']
};

const currency = JSON.parse(run(`JSON.stringify(CURRENCY)`));
for (const [key, [name, slug]] of Object.entries(POEDB)) {
  assert.ok(currency[key], `missing CURRENCY key ${key}`);
  assert.equal(currency[key][0], name, `${key} label mismatch`);
  assert.equal(currency[key][0].replaceAll("'", '').replaceAll(' ', '_'), slug, `${key} slug mismatch`);
}
assert.equal(Object.keys(currency).filter(k => k.startsWith('ess')).length, 106, 'expected 106 ess* keys in CURRENCY');
assert.equal(Object.hasOwn(currency, 'essence'), false, 'legacy bare essence key must be removed from CURRENCY');

const labels = Object.values(currency).map(row => row[0]);
assert.equal(new Set(labels).size, labels.length, 'duplicate CURRENCY labels found');

const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
assert(!ui.includes("'essence,"), 'ui.js still contains a bare essence stash key');
for (const key of Object.keys(POEDB)) {
  assert(ui.includes(`'${key}'`), `ui.js Essences stash array missing ${key}`);
}

console.log('Essence labels match PoEDB table; no duplicates; UI stash complete.');

// --- Test 3: migration of pre-fix saves (essGreed7 fold) ---

// Fixture A: current save (terminology 2) that had cash.essence = 5 and
// already had essGreed7 = 2. Fold must give essGreed7 = 7, remove the
// legacy 'essence' key, pass validSave, and be idempotent.
const migratedA = run(`
  const legacy = starter('Veteran','marauder',true);
  legacy.cash.essGreed7 = 2;
  legacy.cash.essence = 5;
  const migrated = migrate(legacy);
  const idem = (() => {
    const c = JSON.parse(JSON.stringify(migrated));
    migrate(c);
    return JSON.stringify(c) === JSON.stringify(migrated);
  })();
  ({essGreed7: migrated.cash.essGreed7,
   essenceGone: !Object.hasOwn(migrated.cash, 'essence'),
   valid: validSave(migrated),
   idempotent: idem});
`);
console.log('migration (terminology 2, essGreed7=2, essence=5):', migratedA);
assert.equal(migratedA.essGreed7, 7, 'essGreed7 should be 2+5=7');
assert.equal(migratedA.essenceGone, true, 'legacy essence key must be gone');
assert.equal(migratedA.valid, true, 'migrated save must pass validSave');
assert.equal(migratedA.idempotent, true, 'migration must be idempotent');

// Fixture B: pre-terminology-2 save (terminology 1) with cash.essence = 5.
const migratedB = run(`
  const legacy = starter('Veteran','marauder',true);
  legacy.terminology = 1;
  legacy.cash.essence = 5;
  const migrated = migrate(legacy);
  const idem = (() => {
    const c = JSON.parse(JSON.stringify(migrated));
    migrate(c);
    return JSON.stringify(c) === JSON.stringify(migrated);
  })();
  ({essGreed7: migrated.cash.essGreed7,
   essenceGone: !Object.hasOwn(migrated.cash, 'essence'),
   valid: validSave(migrated),
   idempotent: idem});
`);
console.log('migration (terminology 1, essence=5):', migratedB);
assert.equal(migratedB.essGreed7, 5, 'essGreed7 should be 5');
assert.equal(migratedB.essenceGone, true, 'legacy essence key must be gone');
assert.equal(migratedB.valid, true, 'migrated save must pass validSave');
assert.equal(migratedB.idempotent, true, 'migration must be idempotent');

console.log('Migration tests passed: essence folded into essGreed7, legacy key removed, validSave true, idempotent.');
