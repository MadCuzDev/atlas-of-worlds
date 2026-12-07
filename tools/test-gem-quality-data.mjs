// Validates the shipped src/gem-quality.js against src/gems-reference.js and against
// the offline PoEDB page cache: every shipped gem either has quality rows or is on the
// allow-list, every row round-trips through tools/extract-gem-quality.mjs's parser for
// spot gems, schema holds (kinds, range counts match '@' placeholders, finite numbers),
// and the engine-hook floors keep the mapping rules from silently degrading.
//   node tools/test-gem-quality-data.mjs               # cache required for spot checks
//   node tools/test-gem-quality-data.mjs --no-cache    # schema + coverage only
// When the cache is simply absent (CI runners), the spot checks skip LOUDLY with a
// CACHE-SKIP marker instead of failing - tools/gates.mjs records the skip, so a green
// run never claims a cross-check it did not see.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { parseQualityBlock } from './extract-gem-quality.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TEMP = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode')
  : path.join(ROOT, '.cache');
const CACHE = process.env.GEMS_CACHE || path.join(TEMP, 'gems-cache');
const useCache = !process.argv.includes('--no-cache') && existsSync(path.join(CACHE, 'cleave.html'));
if (!process.argv.includes('--no-cache') && !useCache)
  console.log(`CACHE-SKIP: PoEDB page cache absent at ${CACHE} - round-trip spot checks skipped, schema and coverage still enforced`);

const context = vm.createContext({});
vm.runInContext(readFileSync(path.join(ROOT, 'src', 'gems-reference.js'), 'utf8'), context);
vm.runInContext(readFileSync(path.join(ROOT, 'src', 'gem-quality.js'), 'utf8'), context);
const gems = JSON.parse(vm.runInContext('JSON.stringify(GEM_DATA)', context));
const quality = JSON.parse(vm.runInContext('JSON.stringify(GEM_QUALITY)', context));

const KINDS = new Set(['more', 'dmg', 'speed', 'more:attack', 'more:spell', 'more:projectile', 'more:area',
  'more:fire', 'more:cold', 'more:lightning', 'more:chaos', 'more:physical', 'other']);
// PoEDB lines that carry no numbers ("Quality has no effect") - Quickstep is the
// shipped gem with none, so it legitimately has no GEM_QUALITY entry.
const NO_QUALITY = new Set(['quickstep']);

// --- Coverage: every shipped skill gem present or allow-listed, no unknown slugs ---
// All 261 support gems now have quality rows (generated from GEM_DATA quality_desc
// columns). Supports are checked the same as any other gem.
let rows = 0, hooked = 0;
for (const slug of Object.keys(gems)) {
  if (NO_QUALITY.has(slug)) {
    assert.ok(!quality[slug], `${slug}: must have no quality rows (allow-listed)`);
    continue;
  }
  assert.ok(quality[slug] && quality[slug].length, `${slug}: missing quality rows`);
}
for (const slug of Object.keys(quality)) assert.ok(gems[slug], `${slug}: quality row for unknown gem`);
assert.ok(Object.keys(quality).length >= 820, `coverage floor: ${Object.keys(quality).length} gems (560 skills + 261 supports)`);

// --- Schema ---
for (const [slug, entries] of Object.entries(quality)) {
  assert.ok(Array.isArray(entries), `${slug}: rows array`);
  for (const row of entries) {
    assert.equal(row.length, 3, `${slug}: row arity`);
    const [kind, ranges, text] = row;
    assert.ok(KINDS.has(kind), `${slug}: unknown kind ${kind}`);
    assert.ok(Array.isArray(ranges) && ranges.length >= 1 && ranges.length <= 3, `${slug}: range count`);
    for (const range of ranges) {
      assert.ok(Array.isArray(range) && (range.length === 2 || (range.length === 3 && range[2] === 1)), `${slug}: range shape`);
      assert.ok(Number.isFinite(range[0]) && Number.isFinite(range[1]), `${slug}: finite bounds`);
    }
    assert.equal(text.split('@').length - 1, ranges.length, `${slug}: placeholders vs ranges in "${text}"`);
    // Two official sentences must never be welded into one word. The generator used to strip the
    // <br> between them without leaving a space, printing "…Throwing SpeedSupported Skills have…"
    // on screen; no real PoEDB sentence has a lowercase letter meeting a capital.
    assert.ok(!/[a-z)][A-Z]/.test(text), `${slug}: run-on quality text: "${text}"`);
    if (kind !== 'other') {
      hooked++;
      assert.equal(ranges.length, 1, `${slug}: hooked line must have one range: "${text}"`);
    }
    rows++;
  }
}
console.log(`GEM_QUALITY: ${Object.keys(quality).length} gems, ${rows} lines, ${hooked} engine hooks.`);
// The parser itself, with no cache needed: a <br> inside a quality block is a line separator, not a
// character to delete.
const brFixture = parseQualityBlock('<span>Additional Effects From Quality:</span>'
  + '<div class="qualityMod">Supported Skills have <span class=\'mod-value\'>(0<span class="ndash">—</span>5)'
  + '</span>% increased Mine Throwing Speed<br>Supported Skills have <span class=\'mod-value\'>(0'
  + '<span class="ndash">—</span>5)</span>% increased Trap Throwing Speed</div>');
assert.ok(brFixture && brFixture.length === 1, 'the <br> fixture parses as one quality block');
assert.equal(brFixture[0].ranges.length, 2, 'the <br> fixture keeps both number ranges');
assert.match(brFixture[0].text, /Throwing Speed Supported Skills have/,
  `a <br> between two quality sentences has to leave a space: ${JSON.stringify(brFixture[0].text)}`);

// Mapping-rule floors: the classification census measured on 2026-12-04, minus slack.
assert.ok(rows >= 560, `line floor: ${rows}`);
assert.ok(hooked >= 35, `hook floor: ${hooked}`);

// --- Classification contract: the approximation rules, in both directions ---
// Kinds the engine must apply for these gems, and 'other' for lines gated on a state
// the model does not track (an ailment, a freeze "as though", a sub-effect).
const CONTRACT = {
  'molten-strike': ['more'],           // Projectiles deal more Damage with Hits and Ailments
  'whirling-blades': ['speed'],
  'lacerate': ['speed'],
  'vigilant-strike': ['more:attack'],
  'flameblast-of-celerity': ['more:spell'],
  'siege-ballista-of-trarthus': ['more:projectile'],
  'vaal-smite': ['more:area'],
  'vaal-flameblast': ['dmg'],
  'burning-arrow': [],                 // more Damage with Ignite
  'perforate-of-bloodshed': [],        // more Damage with Bleeding
  'viper-strike-of-the-mamba': [],     // more Damage with Poison
  'glacial-hammer': [],                // Freezes as though dealing more Damage
  'earthquake': [],                    // Aftershock deals more Damage
  'consecrated-path': [],              // more Damage to closer targets
  'armageddon-brand': [],              // more Damage against a Branded Enemy
  'elemental-hit': []                  // more Damage per Elemental Ailment on the Enemy
};
for (const [slug, expected] of Object.entries(CONTRACT)) {
  const hookedKinds = (quality[slug] || []).filter(([kind]) => kind !== 'other').map(([kind]) => kind);
  assert.deepEqual(hookedKinds.sort(), [...expected].sort(), `${slug}: engine hooks are ${JSON.stringify(hookedKinds)}`);
}

// --- Round-trip: re-parse the cached PoEDB pages for spot gems ---
const SPOT = ['cleave', 'fireball', 'glacial-hammer', 'molten-strike', 'lacerate',
  'vaal-flameblast', 'tornado-shot', 'vigilant-strike', 'dominating-blow', 'quickstep'];
if (useCache) {
  for (const slug of SPOT) {
    const file = path.join(CACHE, slug + '.html');
    assert.ok(existsSync(file), `${slug}: cache page present (drop --no-cache to skip)`);
    const parsed = parseQualityBlock(readFileSync(file, 'utf8'));
    if (NO_QUALITY.has(slug)) {
      // Either no block at all or only number-free lines.
      const withNumbers = (parsed || []).filter(line => line.ranges.length);
      assert.equal(withNumbers.length, 0, `${slug}: still has no numbered quality line`);
      continue;
    }
    assert.ok(parsed, `${slug}: quality block parses`);
    const shipped = quality[slug];
    assert.equal(shipped.length, parsed.filter(line => line.ranges.length).length, `${slug}: line count matches cache`);
    parsed.filter(line => line.ranges.length).forEach((line, i) => {
      assert.equal(shipped[i][2], line.text, `${slug}: line ${i} text matches cache`);
      assert.deepEqual(shipped[i][1], line.ranges, `${slug}: line ${i} ranges match cache`);
    });
  }
  console.log('Gem quality cache round-trip passed for:', SPOT.join(', '));
}

// --- Engine contract: quality 0 changes nothing on every shipped gem ---
// Mirrored here at the data level: every range starts at min when q=0 by construction
// (interpolation is min + (max - min) * q / 20). The behavioural differentials run in
// tools/test-gems.mjs with the module injected.
console.log('Gem quality data validation passed.');
