// Validates the shipped src/gems-reference.js (raw PoEDB column schema, produced by
// tools/merge-gems.mjs from tools/gem-parts) against the pinned 564-gem listing kept at
// tools/data/gems-listing.json, and re-parses PoEDB pages via tools/scrape-gems.mjs to
// prove the shipped rows match the live (or cached, with --offline) site at every level
// for spot gems. The page cache is a dev-machine artifact; where it is absent (CI runners)
// the re-parse cross-check skips LOUDLY and the hand-copied pinned checkpoints still run,
// so the gate stays honest everywhere and never passes silently in a weaker mode.
//   node tools/test-gems-data.mjs            # fetch 5 spot pages live
//   node tools/test-gems-data.mjs --offline  # read them from the gems-cache
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parseGem, slugFor } from './scrape-gems.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMP = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode')
  : path.join(ROOT, '.cache');
// The listing is tracked: the gate must run on a clean checkout. The page cache is 250 MB
// of scraped PoEDB HTML and lives only on the machine that scraped it.
const LISTING = process.env.GEMS_LISTING || path.join(ROOT, 'tools', 'data', 'gems-listing.json');
const CACHE = process.env.GEMS_CACHE || path.join(TEMP, 'gems-cache');
const OFFLINE = process.argv.includes('--offline');
const listing = JSON.parse(readFileSync(LISTING, 'utf8'));
const source = readFileSync(new URL('../src/gems-reference.js', import.meta.url), 'utf8');
assert(!/^\s*(?:import|export)\b/m.test(source), 'gems-reference.js must be standalone, with no imports/exports');

const context = vm.createContext({});
vm.runInContext(`${source}\nglobalThis.__gemData = GEM_DATA;`, context);
const gems = JSON.parse(vm.runInContext('JSON.stringify(GEM_DATA)', context));
function gemAt(slug, level) {
  return JSON.parse(vm.runInContext(`JSON.stringify(gemAt(${JSON.stringify(slug)}, ${JSON.stringify(level)}))`, context));
}

const expectedSlugs = listing.map(entry => slugFor(entry.href));
assert.equal(listing.length, 564, 'pinned listing must contain 564 entries');
assert.equal(new Set(expectedSlugs).size, 564, 'pinned listing slugs must be unique');
// The module carries the 564 skill listings first, in the pinned order, and then the 261
// support listings the support extractor added (tools/extract-gem-supports.mjs). The listing
// tag "Support" is the split - it is PoEDB's own, not a guess - and every support gate in
// tools/test-gem-supports-data.mjs reads the same tag, so the two files cannot disagree about
// which half a gem belongs to.
const moduleKeys = Object.keys(gems);
const supportKeys = moduleKeys.filter(slug => (gems[slug].t || []).includes('Support'));
const skillKeys = moduleKeys.filter(slug => !(gems[slug].t || []).includes('Support'));
assert.equal(moduleKeys.length, 825, 'module must contain exactly 825 gems (564 skills + 261 supports)');
assert.equal(skillKeys.length, 564, 'module must contain exactly 564 skill gems');
assert.equal(supportKeys.length, 261, 'module must contain exactly 261 support gems');
assert.deepEqual(moduleKeys.slice(0, 564), expectedSlugs, 'the first 564 module keys must match the pinned skill listing in order');
assert.deepEqual(skillKeys, expectedSlugs, 'the supports must all sit after the pinned skill listings');
assert.equal(new Set(supportKeys).size, 261, 'support slugs must be unique');
assert.ok(!supportKeys.some(slug => expectedSlugs.includes(slug)), 'no support may also be a skill listing');
assert.ok(supportKeys.every(slug => gems[slug].mx >= 1 && gems[slug].rows.length === gems[slug].mx), 'supports must carry contiguous level rows like skills');

const colors = { red: 'R', green: 'G', blue: 'B', tags: 'X' };
let rowCount = 0;
let levelsOnly = 0;
for (const entry of listing) {
  const slug = slugFor(entry.href);
  const gem = gems[slug];
  assert(gem, `missing ${slug}`);
  assert.equal(gem.n, entry.name, `${slug}: display name`);
  assert.equal(gem.c, colors[entry.cls] || 'X', `${slug}: color`);
  assert.equal(gem.l, Number(entry.req), `${slug}: base required level from pinned listing`);
  assert.deepEqual(gem.t, entry.tags.split(',').map(tag => tag.trim()).filter(Boolean), `${slug}: tags`);
  assert(Number.isInteger(gem.mx) && gem.mx >= 1, `${slug}: invalid max level`);
  assert(Array.isArray(gem.cols) && Array.isArray(gem.rows), `${slug}: cols/rows must be arrays`);
  assert.equal(new Set(gem.cols).size, gem.cols.length, `${slug}: duplicate columns`);
  // Raw PoEDB schema: 'lvl' is the only universal column (utility gems are LEVELS-ONLY).
  assert(gem.cols.includes('lvl'), `${slug}: missing lvl column`);
  if (gem.cols.length === 1 && gem.cols[0] === 'lvl') {
    assert.equal(gem.mx, 10, `${slug}: LEVELS-ONLY gems cap at 10`);
    levelsOnly++;
  }
  assert.equal(gem.rows.length, gem.mx, `${slug}: rows must end at mx`);
  const levelIndex = gem.cols.indexOf('lvl');
  for (let index = 0; index < gem.rows.length; index++) {
    const row = gem.rows[index];
    assert.equal(row.length, gem.cols.length, `${slug} level ${index + 1}: row/cols length mismatch`);
    assert.equal(row[levelIndex], index + 1, `${slug}: levels must be contiguous 1..mx`);
    for (const value of row) {
      assert(value === null || ['number', 'string', 'boolean'].includes(typeof value), `${slug}: unsupported cell type`);
      if (typeof value === 'number') assert(Number.isFinite(value), `${slug}: non-finite number`);
    }
  }
  for (const level of new Set([1, 10, gem.mx])) {
    if (level > gem.mx) continue;
    const expected = Object.fromEntries(gem.cols.map((column, index) => [column, gem.rows[level - 1][index]]));
    assert.deepEqual(gemAt(slug, level), expected, `${slug}: gemAt mismatch at ${level}`);
  }
  rowCount += gem.mx;
}
// gemAt boundaries: unknown slugs return null; out-of-range levels clamp defensively
// (validSave already rejects bad gem levels, so clamping is never observable in game).
assert.equal(gemAt('not-a-gem', 1), null, 'unknown slug must return null');
assert.deepEqual(gemAt('cleave', 0), gemAt('cleave', 1), 'level below range must clamp to level 1');
assert.deepEqual(gemAt('cleave', 1.5), gemAt('cleave', 1), 'fractional level must clamp down');
assert.deepEqual(gemAt('cleave', gems.cleave.mx + 1), gemAt('cleave', gems.cleave.mx), 'level above mx must clamp to mx');
console.log(`Schema passed: 564 gems, ${rowCount} contiguous rows, ${levelsOnly} LEVELS-ONLY; gemAt boundaries passed.`);

// Spot gems: checkpoints are hand-copied PoEDB values (raw column names); map connects
// the shipped raw schema to scrape-gems.mjs's normalized parseGem columns for re-parse.
const SPOT = [
  {
    href: 'Cleave',
    map: { req: 'req', str: 'str', dex: 'dex', xp: 'xp', mana: 'mana', aspd: 'aspd', radius: 'radius', damage_pct: 'damagepct', effectiveness: 'effectiveness', base_radius: 'baseradius' },
    expected: {
      1: { req: 1, str: 0, dex: 0, xp: 70, mana: 7, aspd: 80, radius: 0, damagepct: 179.4, effectiveness: 179.4, baseradius: 20 },
      10: { req: 32, str: 47, dex: 33, xp: 453996, mana: 9, aspd: 80, radius: 0.5, damagepct: 294.3, effectiveness: 294.3, baseradius: 20 },
      40: { req: 100, str: null, dex: null, xp: null, mana: 15, aspd: 80, radius: 1.8, damagepct: 1174.3, effectiveness: 1174.3, baseradius: 20 }
    }
  },
  {
    href: 'Fireball',
    map: { req: 'req', int: 'int', xp: 'xp', dmgLo: 'dmglo', dmgHi: 'dmghi', mana: 'mana', radius: 'base_radius' },
    expected: {
      1: { req: 1, int: 0, xp: 70, dmglo: 9, dmghi: 14, mana: 5, base_radius: 1 },
      10: { req: 32, int: 75, xp: 453996, dmglo: 157, dmghi: 236, mana: 11, base_radius: 1.4 },
      40: { req: 100, int: null, xp: null, dmglo: 11041, dmghi: 16562, mana: 26, base_radius: 2.4 }
    }
  },
  {
    href: 'Vaal_Cleave',
    map: { req: 'req', str: 'str', dex: 'dex', xp: 'xp', aspd: 'aspd', radius: 'radius', damage_pct: 'damagepct', effectiveness: 'effectiveness', souls: 'souls_per_use', soul_gain_prevention: 'soul_gain_prevention' },
    expected: {
      1: { req: 1, str: 0, dex: 0, xp: 70, aspd: 80, radius: 1.5, damagepct: 287.5, effectiveness: 287.5, souls_per_use: 25, soul_gain_prevention: 4 },
      10: { req: 32, str: 47, dex: 33, xp: 453996, aspd: 80, radius: 1.9, damagepct: 446, effectiveness: 446, souls_per_use: 25, soul_gain_prevention: 4 },
      40: { req: 100, str: null, dex: null, xp: null, aspd: 80, radius: 3.2, damagepct: 1590.6, effectiveness: 1590.6, souls_per_use: 25, soul_gain_prevention: 4 }
    }
  },
  {
    href: 'Cleave_of_Rage',
    map: { req: 'req', str: 'str', dex: 'dex', xp: 'xp', mana: 'mana', aspd: 'aspd', radius: 'radius', damage_pct: 'damagepct', effectiveness: 'effectiveness' },
    expected: {
      1: { req: 1, str: 0, dex: 0, xp: 70, mana: 7, aspd: 80, radius: 20, damagepct: 179.4, effectiveness: 179.4 },
      10: { req: 32, str: 47, dex: 33, xp: 453996, mana: 9, aspd: 80, radius: 20, damagepct: 294.3, effectiveness: 294.3 },
      40: { req: 100, str: null, dex: null, xp: null, mana: 15, aspd: 80, radius: 20, damagepct: 1174.3, effectiveness: 1174.3 }
    }
  },
  {
    href: 'Summon_Skeletons',
    map: { req: 'req', int: 'int', xp: 'xp', mana: 'mana', summons: 'summons_skeleton_warriors', max_summoned: 'maximum_summoned_skeletons_lo', max_summoned_quality: 'maximum_summoned_skeletons_hi' },
    expected: {
      1: { req: 10, int: 29, xp: 9569, mana: 5, summons_skeleton_warriors: 2, maximum_summoned_skeletons_lo: 5, maximum_summoned_skeletons_hi: 1 },
      10: { req: 42, int: 96, xp: 921777, mana: 10, summons_skeleton_warriors: 2, maximum_summoned_skeletons_lo: 6, maximum_summoned_skeletons_hi: 1 },
      40: { req: 100, int: null, xp: null, mana: 25, summons_skeleton_warriors: 5, maximum_summoned_skeletons_lo: 9, maximum_summoned_skeletons_hi: 1 }
    }
  }
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function liveHtml(href) {
  if (OFFLINE) return readFileSync(path.join(CACHE, `${slugFor(href)}.html`), 'utf8');
  let error;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const response = await fetch(`https://poedb.tw/us/${href}`, {
        headers: { 'user-agent': 'AtlasOfWorldsGemDataTest/1.0' },
        signal: AbortSignal.timeout(30_000)
      });
      if (response.ok) return await response.text();
      error = new Error(`HTTP ${response.status}`);
      if (response.status !== 429 && response.status < 500) break;
    } catch (caught) {
      error = caught;
    }
    if (attempt < 5) await sleep(Math.min(16_000, 1000 * 2 ** (attempt - 1)));
  }
  throw error;
}

// Where the page cache is absent in offline mode, the re-parse cross-check is skipped with
// a loud CACHE-SKIP marker (tools/gates.mjs records it); the pinned checkpoints below still run.
const cacheReady = !OFFLINE || existsSync(path.join(CACHE, `${slugFor(SPOT[0].href)}.html`));
if (!cacheReady)
  console.log(`CACHE-SKIP: PoEDB page cache absent at ${CACHE} - re-parse cross-check skipped, pinned checkpoints still enforced`);

const printedRows = [];
for (const spot of SPOT) {
  const entry = listing.find(item => item.href === spot.href);
  const slug = slugFor(spot.href);
  let live = null;
  if (cacheReady) {
    const html = await liveHtml(spot.href);
    live = parseGem(html, entry);
    assert.equal(live.n, gems[slug].n, `${slug}: name differs from ${OFFLINE ? 'cached' : 'live'} PoEDB`);
    assert.equal(live.c, gems[slug].c, `${slug}: color differs`);
    assert.equal(live.l, gems[slug].l, `${slug}: base level differs`);
    assert.equal(live.mx, gems[slug].mx, `${slug}: max level differs`);
    // Full re-parse cross-check: every mapped column at every gem level.
    for (const [normKey, rawKey] of Object.entries(spot.map)) {
      assert(live.cols.includes(normKey), `${slug}: parseGem output missing ${normKey}`);
      const normIndex = live.cols.indexOf(normKey);
      for (let level = 1; level <= live.mx; level++) {
        const liveValue = live.rows[level - 1][normIndex];
        const shippedValue = gemAt(slug, level)[rawKey];
        assert.deepEqual(shippedValue, liveValue, `${slug} level ${level}: ${rawKey} differs from ${OFFLINE ? 'cached' : 'live'} PoEDB`);
      }
    }
  }
  // Hand-copied checkpoints against shipped values - the shipped data checked against
  // truth written into this file, so these need no cache and run on every machine.
  for (const [levelText, expected] of Object.entries(spot.expected)) {
    const level = Number(levelText);
    const actual = gemAt(slug, level);
    for (const [column, value] of Object.entries(expected)) {
      assert.deepEqual(actual[column], value, `${slug} level ${level}: ${column} differs from pinned PoEDB checkpoint`);
    }
    printedRows.push({
      gem: entry.name,
      lvl: level,
      req: actual.req,
      str: actual.str ?? null,
      dex: actual.dex ?? null,
      int: actual.int ?? null,
      mana: actual.mana ?? null,
      dmglo: actual.dmglo ?? null,
      dmghi: actual.dmghi ?? null,
      damagepct: actual.damagepct ?? null,
      effectiveness: actual.effectiveness ?? null,
      aspd: actual.aspd ?? null,
      xp: actual.xp ?? null
    });
  }
  if (live) {
    const checkedColumns = Object.keys(spot.map).length;
    console.log(`${OFFLINE ? 'Cache' : 'Live'} matched: ${entry.name} (${checkedColumns} columns x all ${live.mx} levels) — https://poedb.tw/us/${spot.href}`);
  }
  if (!OFFLINE) await sleep(400);
}
assert.equal(gems.cleave.mx, 40);
assert.equal(gems.fireball.mx, 40);
assert.equal(gems['vaal-cleave'].mx, 40);
assert.equal(gems['cleave-of-rage'].mx, 40);
assert.equal(gems['summon-skeletons'].mx, 40);

console.log(`\nExact ${OFFLINE ? 'cached' : 'live'} PoEDB spot-check table (null = absent):`);
console.table(printedRows);
console.log(`PASS: 825 listings (564 skills + 261 supports); all schemas and gemAt checks passed; five full ${OFFLINE ? 'cached' : 'live'} entries cross-checked level by level${cacheReady ? '' : ' SKIPPED (cache absent, CACHE-SKIP above)'}; pinned checkpoints enforced; ${statSync(new URL('../src/gems-reference.js', import.meta.url)).size.toLocaleString('en-US')} byte module.`);
