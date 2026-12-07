// Gate: the gem rows on the Build screen and in the Stash comparison actually PRINT the level and
// the xp step. The other gem suites run the engine in a vm and never load src/ui.js, so a row that
// prints no readout, or the wrong gem's readout, passes them - which is exactly the bug this gate
// caught once (the kept-gem row printed a raw lifetime total, the comparison row printed nothing).
// It loads the whole page script in a vm with a DOM shim and calls the real renderers.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const read = file => readFileSync(new URL(`../src/${file}.js`, import.meta.url), 'utf8');
// Same order as src/game.html: data and art first, engine, screens, ui.js, then gems.js. TREE_IMAGES
// is built by build.py from the passive export, so an empty map stands in for it here.
const sources = ['passive-reference', 'passive-tree', 'passive-art', 'atlas-tree', 'atlas-art',
  'gems-art', 'gem-descs', 'gem-quality', 'gem-supports', 'atlas-graph', 'passives', 'campaign',
  'campaign-ui', 'gems-reference', 'weapon-bases', 'engine', 'passive-ui', 'atlas-ui', 'pob-import', 'ui', 'gems', 'codex'];

const el = () => ({
  style: {}, dataset: {}, children: [], innerHTML: '', textContent: '', value: '', className: '',
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, removeChild() {}, remove() {}, setAttribute() {}, removeAttribute() {},
  getAttribute: () => null, addEventListener() {}, removeEventListener() {}, focus() {}, click() {},
  querySelector: () => el(), querySelectorAll: () => [], insertAdjacentHTML() {}, scrollIntoView() {},
  closest: () => null, cloneNode: () => el(), getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
});
const context = vm.createContext({
  console,
  crypto: { randomUUID },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  document: { addEventListener() {}, removeEventListener() {}, getElementById: () => el(),
    createElement: () => el(), querySelector: () => el(), querySelectorAll: () => [],
    body: el(), head: el(), documentElement: el() },
  window: { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 0, location: { href: 'http://localhost/' }, scrollTo() {} },
  navigator: { userAgent: 'node' },
  location: { href: 'http://localhost/' },
  requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  Audio: function () { return { play() { return Promise.resolve(); }, pause() {} }; },
  Image: function () { return {}; },
  IntersectionObserver: function () { return { observe() {}, disconnect() {} }; },
});
// The page keeps rendering after a timer or two; nothing here should wait for one.
const program = `const TREE_IMAGES={};\nMath.random=()=>0.5;\n${sources.map(read).join('\n')}`;
try {
  vm.runInContext(program, context);
} catch (error) {
  console.error('The page script will not load in a vm with a DOM shim:', String(error).slice(0, 400));
  console.error(String(error.stack || '').split('\n').slice(1, 6).join('\n'));
  process.exit(1);
}

const render = vm.runInContext(`(() => {
  // A character who can legally use every gem below: high level, enough attributes for an
  // exceptional support, and a six-socket weapon so both a skill and its supports are socketed.
  state = starter('Rows', 'scion', true);
  state.level = 100;
  state.gear.weapon = makeItem('weapon', 96, 'rare');
  Object.assign(state.gear.weapon, { sockets: 3, colors: ['R', 'G', 'B'], links: 3 });
  const socketed = [makeGem('fireball', 1, 40), makeGem('enhance-support', 1, 0),
    makeGem('cleave', 20, gemXpTable('cleave').totals[20])];
  state.gear.weapon.gems = socketed;
  state.activeGemId = socketed[0].id;
  // The same three gems are also kept loose, at the same levels and xp, so both screens can be
  // compared on identical rows.
  state.gemStash = [makeGem('fireball', 1, 40), makeGem('enhance-support', 1, 0)];
  return {
    build: gemPanelBody(),
    comparison: gemComparisonPanel(),
    expected: {
      fireball: gemXpLabel(gemXpProgress('fireball', 1, 40)),
      enhance: gemXpLabel(gemXpProgress('enhance-support', 1, 0)),
      cleave: gemXpLabel(gemXpProgress('cleave', 20, gemXpTable('cleave').totals[20])),
      rawCleaveTotal: gemXpTable('cleave').totals[20],
    },
  };
})()`, context);

const rows = html => String(html).split(/class="gemRow/)
  .slice(1)
  .map(row => row.split('</div>')[0]);
const rowFor = (html, name) => rows(html).find(row => row.includes(`<strong>${name}</strong>`));

const build = render.build;
const comparison = render.comparison;
const expected = render.expected;

// Build screen: one socketed row per gem, each naming that gem's own step.
for (const [name, text] of [['Fireball', expected.fireball], ['Enhance Support', expected.enhance],
  ['Cleave', expected.cleave]]) {
  const row = rowFor(build, name);
  assert.ok(row, `the Build gem panel renders a row for ${name}`);
  assert.ok(row.includes(text), `the ${name} row on Build prints "${text}": ${row.slice(0, 220)}`);
}
assert.equal(expected.cleave, 'gem level maxed',
  'a skill gem walked to its own ceiling reads as maxed, not as a full xp number');
assert.match(expected.fireball, /^40 \/ 70 XP to Lvl 2$/,
  'the first step is printed as the step itself, not as a lifetime total');
assert.match(expected.enhance, /^0 \/ [\d.]+[KMB] XP to Lvl 2$/,
  `the exceptional support's step is printed in short form: ${expected.enhance}`);

// Stash comparison: the kept rows carry the same readout. This is the screen that used to print none.
for (const [name, text] of [['Fireball', expected.fireball], ['Enhance Support', expected.enhance]]) {
  const row = rowFor(comparison, name);
  assert.ok(row, `the Stash gem comparison renders a row for kept ${name}`);
  assert.ok(row.includes(text), `the kept ${name} row prints "${text}": ${row.slice(0, 220)}`);
}

// And no row anywhere leaks a lifetime total: that is the shape of the bug, not a formatting choice.
for (const [screen, html] of [['Build', build], ['Stash comparison', comparison]])
  assert.ok(!new RegExp(`${expected.rawCleaveTotal}\\s*XP`).test(html),
    `${screen} never prints a raw lifetime xp total (${expected.rawCleaveTotal} XP)`);

console.log('Gem row readout tests passed.');
