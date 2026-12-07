// Gate: a support gem's own quality has to move a number, in the channel its official sentence
// names, and the coverage claim in tools/gate-gaps.json has to stay true.
//
// Why this shape: "+20% Quality" on Faster Attacks Support is official content for a modifier
// ("Supported Skills have +20% increased Attack Speed" -> +30% at quality 20). Applying it as a
// multiplier on the support's own value (20 * 1.1 = 22) is a number the official text never
// offers. And a quality row whose kind has no channel in this engine, or whose rule is refused
// for the skill it is linked to, cannot change anything - printing it as a bonus would be a
// promise the build does not keep, so src/ui.js labels those rows as shown only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const context = vm.createContext({
  console, Math, JSON, Date, Number, Object, Array, Set, Map, String, Boolean,
  parseInt, parseFloat, isNaN, isFinite, RegExp, Error, Promise, setTimeout: () => 0,
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  crypto: { randomUUID: () => 'u', getRandomValues: a => a.map(() => 7) },
});
// Shipped injection order for everything a quality row can depend on (src/game.html markers,
// UI-only modules left out). Loading a shorter list changes which supports the engine accepts,
// so the order here is the order the browser runs.
for (const file of ['passive-reference.js', 'passive-tree.js', 'passive-art.js', 'atlas-tree.js',
  'atlas-art.js', 'gems-art.js', 'gem-descs.js', 'gem-quality.js', 'gem-supports.js',
  'atlas-graph.js', 'passives.js', 'campaign.js', 'gems-reference.js', 'weapon-bases.js', 'engine.js', 'gems.js']) {
  vm.runInContext(readFileSync(path.join(ROOT, 'src', file), 'utf8'), context, { filename: file });
}

const GEM_SUPPORTS = JSON.parse(vm.runInContext('JSON.stringify(Object.keys(GEM_SUPPORTS))', context));
const GEM_QUALITY = JSON.parse(vm.runInContext('JSON.stringify(GEM_QUALITY)', context));

// The shipped predicate: which quality sentences the engine has a channel for.
const live = row => vm.runInContext('gemQualityLive', context)(row);

// supportRules() at a given quality, for one skill + one support on one item.
function rulesAt(skillSlug, supportSlug, quality) {
  const script = `(function(){
    const a = { slug: ${JSON.stringify(skillSlug)}, level: 1, quality: 0, kind: 'gem' };
    const g = { slug: ${JSON.stringify(supportSlug)}, level: 1, quality: ${quality}, kind: 'gem' };
    const r = supportRules({ item: { gems: [a, g] }, socket: 0 }, a, null);
    const st = (r.links || [])[0] || {};
    return { inc: r.inc, speed: r.speed, more: r.more, applied: r.applied,
      why: st.why || '', lines: (st.lines || []).slice() };
  })()`;
  return vm.runInContext(script, context);
}

// ---------------------------------------------------------------------------
// 1. Every support with a channel-shaped quality row is measured against the
//    skills its own rule really applies to. A row that reaches the engine must
//    move that channel by exactly the number the printed sentence interpolates.
// ---------------------------------------------------------------------------
const liveSupports = GEM_SUPPORTS
  .map(slug => ({ slug, rows: (GEM_QUALITY[slug] || []).filter(live) }))
  .filter(s => s.rows.length);
assert.strictEqual(liveSupports.length, 14, `expected 14 supports with a channel-shaped quality row, got ${liveSupports.length}`);

// Skills found here (by this same script, then pinned) where the support's own rule applies.
// The rest of the 14 have no live rule for any of the 564 skill gems in this build: their own
// sentence names a state or a minion link the engine does not model, so they are refused before
// quality is ever read, and the number cannot move however the row is wired.
const APPLIED_ON = {
  'awakened-minion-damage-support': 'holy-strike',
  'faster-attacks-support': 'cleave',
  'faster-casting-support': 'blood-and-sand',
  'trap-and-mine-damage-support': 'explosive-trap',
  'awakened-cast-while-channelling-support': null,
  'cast-while-channelling-support': null,
  'damage-on-full-life-support': null,
  'focused-channelling-support': null,
  'infernal-legion-support': null,
  'minion-damage-support': null,
  'predator-support': null,
  'unholy-trinity-support': null,
  'vaal-temptation-support': null,
  'volatility-support': null,
};
assert.strictEqual(Object.keys(APPLIED_ON).length, liveSupports.length,
  'the pinned support list must cover exactly the supports with a channel-shaped quality row');

const applied = Object.entries(APPLIED_ON).filter(([, skill]) => skill);
assert.strictEqual(applied.length, 4, `expected 4 of the 14 supports to reach the engine, got ${applied.length}`);

for (const [slug, skill] of applied) {
  const q0 = rulesAt(skill, slug, 0);
  const q10 = rulesAt(skill, slug, 10);
  const q20 = rulesAt(skill, slug, 20);
  assert.ok(q0.applied > 0 && q20.applied > 0, `${slug} on ${skill} must apply, so its quality has somewhere to land`);
  assert.strictEqual(q0.lines.length, q20.lines.length,
    `${slug}: quality must not add lines to the support's own rule text - the quality sentence is printed once, in the gem panel`);

  const rows = (GEM_QUALITY[slug] || []).filter(live);
  const wantSpeed = Math.max(0, ...rows.filter(r => r[0] === 'speed').map(r => r[1][0][1]));
  const wantInc = Math.max(0, ...rows.filter(r => r[0] === 'dmg').map(r => r[1][0][1]));
  assert.strictEqual(q20.speed - q0.speed, wantSpeed,
    `${slug} at quality 20 must add ${wantSpeed} to the increased action rate, got ${q20.speed - q0.speed}`);
  assert.strictEqual(q10.speed - q0.speed, wantSpeed / 2,
    `${slug} at quality 10 must add half the sentence, got ${q10.speed - q0.speed}`);
  assert.strictEqual(q20.inc - q0.inc, wantInc,
    `${slug} at quality 20 must add ${wantInc} to increased damage, got ${q20.inc - q0.inc}`);
  assert.strictEqual(q10.inc - q0.inc, wantInc / 2,
    `${slug} at quality 10 must add half the sentence, got ${q10.inc - q0.inc}`);
  assert.strictEqual(q20.more, q0.more, `${slug} must not turn a quality sentence into a multiplier`);
  const dmgRows = rows.filter(r => r[0] === 'dmg');
  assert.ok(dmgRows.length < 2 || q20.inc - q0.inc === wantInc,
    `${slug} has ${dmgRows.length} damage sentences on different scopes; one skill gets the largest, never the sum`);
}

// ---------------------------------------------------------------------------
// 2. The coverage counts, stated as what the engine really consumes.
//    'other' rows name mechanics with no channel; multi-range rows interpolate a
//    sentence but change no number. Both are printed by the UI, which has to say so.
// ---------------------------------------------------------------------------
const SUPPORTS_WITH_ROWS = GEM_SUPPORTS.filter(slug => (GEM_QUALITY[slug] || []).length);
assert.strictEqual(SUPPORTS_WITH_ROWS.length, 261, `expected 261 supports with quality rows, got ${SUPPORTS_WITH_ROWS.length}`);

let supportRows = 0, shapedRows = 0, printedOnlyRows = 0;
for (const slug of GEM_SUPPORTS) {
  for (const row of GEM_QUALITY[slug] || []) {
    supportRows++;
    if (row[0] !== 'other') shapedRows++;
    if (!live(row)) printedOnlyRows++;
  }
}
assert.strictEqual(supportRows, 270, `expected 270 support quality rows, got ${supportRows}`);
assert.strictEqual(shapedRows, 16, `expected 16 rows whose kind names a channel, got ${shapedRows}`);
assert.strictEqual(printedOnlyRows, 254, `expected 254 rows with no channel at all, got ${printedOnlyRows}`);
// 'other' rows are the only multi-range support rows today, so "names a channel" and
// "the engine reads it" are the same 16 rows. If a future data refresh breaks that, say so here.
const shapedNotRead = GEM_SUPPORTS.flatMap(slug => (GEM_QUALITY[slug] || [])
  .filter(r => r[0] !== 'other' && !live(r)).map(r => slug + ':' + r[0]));
assert.deepStrictEqual(shapedNotRead, [],
  `quality rows that name a channel the engine then skips: ${shapedNotRead.join(' ')}`);

// ---------------------------------------------------------------------------
// 3. A row the engine cannot use must not be printed as a bonus, and a row it can
//    use must not be labelled dead. Rendered through the real page code: the label
//    test once asked the row predicate about the interpolated sentence (a string)
//    and called every support dead while the engine numbers were right.
// ---------------------------------------------------------------------------
const dom = () => ({
  style: {}, dataset: {}, children: [], innerHTML: '', textContent: '', value: '', className: '',
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, removeChild() {}, remove() {}, setAttribute() {}, removeAttribute() {},
  getAttribute: () => null, addEventListener() {}, removeEventListener() {}, focus() {}, click() {},
  querySelector: () => dom(), querySelectorAll: () => [], insertAdjacentHTML() {}, scrollIntoView() {},
  closest: () => null, cloneNode: () => dom(),
  getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
});
const page = vm.createContext({
  console, crypto: { randomUUID }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  document: { addEventListener() {}, removeEventListener() {}, getElementById: () => dom(),
    createElement: () => dom(), querySelector: () => dom(), querySelectorAll: () => [],
    body: dom(), head: dom(), documentElement: dom() },
  window: { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 0, location: { href: 'http://localhost/' }, scrollTo() {} },
  navigator: { userAgent: 'node' }, location: { href: 'http://localhost/' },
  requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  Audio: function () { return { play() { return Promise.resolve(); }, pause() {} }; },
  Image: function () { return {}; },
  IntersectionObserver: function () { return { observe() {}, disconnect() {} }; },
});
// The whole page script, in the order src/game.html injects it, TREE_IMAGES built by build.py
// standing in as an empty map.
const SHIPPED = ['passive-reference', 'passive-tree', 'passive-art', 'atlas-tree', 'atlas-art',
  'gems-art', 'gem-descs', 'gem-quality', 'gem-supports', 'atlas-graph', 'passives', 'campaign',
  'campaign-ui', 'gems-reference', 'weapon-bases', 'engine', 'passive-ui', 'atlas-ui', 'pob-import', 'ui', 'gems', 'codex'];
vm.runInContext(`const TREE_IMAGES={};\n${SHIPPED.map(f => readFileSync(path.join(ROOT, 'src', f + '.js'), 'utf8')).join('\n')}`, page);

const panel = vm.runInContext(`(() => {
  state = starter('Gate', 'scion', true);
  state.level = 100;
  state.gear.weapon = makeItem('weapon', 96, 'rare');
  Object.assign(state.gear.weapon, { sockets: 3, colors: ['R','G','B'], links: 3 });
  const gems = [makeGem('cleave', 4, 0), makeGem('faster-attacks-support', 1, 0),
    makeGem('trap-and-mine-damage-support', 1, 0)];
  for (const gem of gems) gem.quality = 4;
  state.gear.weapon.gems = gems;
  state.activeGemId = gems[0].id;
  state.gemStash = [makeGem('swift-assembly-support', 1, 0)];
  state.gemStash[0].quality = 4;
  return gemPanelBody();
})()`, page);

const rowOf = name => String(panel).split(/class="gemRow/).slice(1)
  .find(row => row.includes(`<strong>${name}</strong>`));
const qualityLine = name => ((rowOf(name) || '').match(/class="gemDesc">(Quality [^<]*)/) || [])[1] || '';

// A channel-shaped sentence is printed as the bonus it can become, wherever that support's own
// rule is live. Only the largest one applies when a support writes two scopes, so this build never
// over-grants; a support whose own rule is refused for every skill (a minion link, a state this
// game does not model) still has the channel, and its number is not reached - closing that last
// step needs the link to be consulted, which is the recorded gap.
for (const name of ['Faster Attacks Support', 'Trap and Mine Damage Support']) {
  const line = qualityLine(name);
  assert.ok(line, `the ${name} row prints its quality sentence`);
  assert.ok(!/changes nothing yet|shown only/.test(line),
    `${name} has a sentence the engine applies, so its row must not be labelled dead: ${line}`);
}
// A sentence with no channel at all never moves anything and must never read as a bonus.
const deadLine = qualityLine('Swift Assembly Support');
assert.ok(/changes nothing yet/.test(deadLine),
  `a quality sentence with no channel has to say it changes nothing: ${deadLine}`);

const ui = readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
assert.ok(ui.includes('gemQualityLive'), 'src/ui.js has to ask which quality sentences change a number');
assert.strictEqual((ui.match(/changes nothing yet/g) || []).length, 2,
  'both gem listings (socketed and in the stash) have to mark a sentence with no channel');
assert.ok(!/qe\.lines\.some\(gemQualityLive\)/.test(ui),
  'the dead test runs on the GEM_QUALITY rows, not on the sentences rendered from them');
assert.ok(!/qDead/.test(ui), 'the label is per sentence, so no whole-row dead flag is kept around');

console.log(`Gem quality scaling: ${applied.length} of ${liveSupports.length} supports reach the engine and move`
  + ` their own channel by the printed sentence; ${printedOnlyRows} of ${supportRows} rows name no channel.`);
