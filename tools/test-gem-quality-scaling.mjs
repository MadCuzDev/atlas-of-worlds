import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const context = vm.createContext({});
// Load all source modules in order so all shared globals (GEM_DATA, GEM_QUALITY, GEM_SUPPORTS) are defined together
vm.runInContext(readFileSync(path.join(ROOT, 'src', 'gems-reference.js'), 'utf8'), context);
vm.runInContext(readFileSync(path.join(ROOT, 'src', 'gem-quality.js'), 'utf8'), context);
vm.runInContext(readFileSync(path.join(ROOT, 'src', 'gem-supports.js'), 'utf8'), context);
vm.runInContext(readFileSync(path.join(ROOT, 'src', 'engine.js'), 'utf8'), context);
vm.runInContext(readFileSync(path.join(ROOT, 'src', 'gems.js'), 'utf8'), context);

// Pull the shared globals out of the context
const GEM_DATA = JSON.parse(vm.runInContext('JSON.stringify(GEM_DATA)', context));
const GEM_QUALITY = JSON.parse(vm.runInContext('JSON.stringify(GEM_QUALITY)', context));
const GEM_SUPPORTS = JSON.parse(vm.runInContext('JSON.stringify(GEM_SUPPORTS)', context));

// ---------------------------------------------------------------------------
// Helper: invoke the real supportRules(entry, skill, who) with a given support quality.
// The function lives in the engine.js that was loaded into `context` above.
// ---------------------------------------------------------------------------
function runSupportRules(supportQuality) {
  // script runs inside the shared context where supportRules is a global function
  const script = `
    (function() {
      globalThis.__q = ${supportQuality};
      var skill = { slug: 'cleave', level: 1, quality: 0, kind: 'gem' };
      var support = { slug: 'faster-attacks-support', level: 1, quality: globalThis.__q, kind: 'gem' };
      var entry = { item: { gems: [skill, support] }, socket: 0 };
      var rules = supportRules(entry, skill, null);
      // Grab the first support link's status (there will be one because cleave has a socket with the support)
      var supStatus = rules.links[0] || {};
      return JSON.stringify({
        speed: rules.speed,
        more: rules.more,
        quality: rules.quality,
        lines: supStatus.lines || [],
        applies: supStatus.applies,
        why: supStatus.why,
        gate: supStatus.gate,
      });
    })()
  `;
  const resultStr = vm.runInContext(script, context);
  return JSON.parse(resultStr);
}

// ---------- Test 1: Quality 0 ----------
console.log('=== Test: faster-attacks-support with quality 0 ===');
const r0 = runSupportRules(0);
console.log('Result q=0:', JSON.stringify(r0, null, 2));

// ---------- Test 2: Quality 20 ----------
console.log('=== Test: faster-attacks-support with quality 20 ===');
const r20 = runSupportRules(20);
console.log('Result q=20:', JSON.stringify(r20, null, 2));

// ---------- Assertions ----------
// 1. speed should increase from base (cell value 20 at level 1) to 22 (20 * 1.10)
// The engine multiplies out.speed by qe.speed when quality > 0; with no quality multiplier at q=0 speed stays at base 20.
assert.strictEqual(r0.speed, 20, `speed at q=0 should be 20, got ${r0.speed}`);
// At q=20, speed should be 22 (base 20 × 1.10)
assert.strictEqual(r20.speed, 22, `speed at q=20 should be 22 (20×1.10), got ${r20.speed}`);

// 2. status.lines (the support link's printed lines) should NOT change with quality:
// quality lines are rendered by UI separately (src/ui.js line 467) so supportRules must not
// push qe.lines onto status.lines. The own-rule line is present in both cases.
assert.strictEqual(r0.lines.length, 1, `at q=0 there should be 1 line (own rule only), got ${r0.lines.length}: ${r0.lines}`);
assert.strictEqual(r20.lines.length, 1, `at q=20 there should still be 1 line (own rule only), got ${r20.lines.length}: ${r20.lines}`);
assert.deepStrictEqual(r0.lines, r20.lines, 'status.lines must be identical because quality lines are handled by UI');

// 3. The numeric effect changed (speed 20 -> 22) proving quality scaling is wired.
assert.notStrictEqual(r0.speed, r20.speed, 'quality must change the numeric effect');

// ---------------------------------------------------------------------------
// Brief sanity: all 261 supports have quality rows (except quickstep which is a skill, not a support)
// ---------------------------------------------------------------------------
let supportsWithQuality = 0;
for (const slug of Object.keys(GEM_SUPPORTS)) {
  if (GEM_QUALITY[slug] && GEM_QUALITY[slug].length > 0) {
    supportsWithQuality++;
  }
}
console.log(`Supports with quality rows: ${supportsWithQuality} / ${Object.keys(GEM_SUPPORTS).length}`);
assert.ok(supportsWithQuality === 261, `expected all 261 supports to have quality rows, got ${supportsWithQuality}`);

// ---------------------------------------------------------------------------
// Coverage measurements: total support quality rows, engine-consumable rows
// (kind not 'other'), and display-only lines. These match the gap line in
// tools/gate-gaps.json so a future change cannot silently shrink it.
// ---------------------------------------------------------------------------
let totalSupportRows = 0;
let consumableRowCount = 0;
let supportsWithConsumable = 0;
for (const slug of Object.keys(GEM_SUPPORTS)) {
  const rows = GEM_QUALITY[slug];
  if (!rows || !rows.length) continue;
  let hasConsumable = false;
  for (const row of rows) {
    totalSupportRows++;
    if (row[0] !== 'other') {
      hasConsumable = true;
      consumableRowCount++;
    }
  }
  if (hasConsumable) supportsWithConsumable++;
}
const displayOnlyCount = totalSupportRows - consumableRowCount;
assert.strictEqual(totalSupportRows, 270, `expected 270 total support quality rows, got ${totalSupportRows}`);
assert.strictEqual(supportsWithConsumable, 14, `expected 14 supports with consumable rows, got ${supportsWithConsumable}`);
assert.strictEqual(consumableRowCount, 16, `expected 16 consumable rows, got ${consumableRowCount}`);
assert.strictEqual(displayOnlyCount, 254, `expected 254 display-only lines, got ${displayOnlyCount}`);

console.log('All gem quality scaling tests passed.');