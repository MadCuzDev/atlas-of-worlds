// Gate: the Stash Equipment section renders as one category panel per slot group (Weapons,
// Helms, Body Armour, Gloves, Boots, Rings, Amulets), in the same panel style as the currency
// sections, with per-panel counts and every bag item in exactly one panel. The other suites
// never load src/ui.js, so this renders the real stash() in a vm with a DOM shim: a section
// that drops a category, double-counts an item, or loses the open-the-item wiring fails here.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const read = file => readFileSync(new URL(`../src/${file}.js`, import.meta.url), 'utf8');
// Same order as src/game.html (mirrors tools/test-gem-rows.mjs).
const sources = ['passive-reference', 'passive-tree', 'passive-art', 'atlas-tree', 'atlas-art',
  'gems-art', 'gem-descs', 'gem-quality', 'gem-supports', 'atlas-graph', 'passives', 'campaign',
  'campaign-ui', 'gems-reference', 'engine', 'passive-ui', 'atlas-ui', 'pob-import', 'ui', 'gems'];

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
const program = `const TREE_IMAGES={};\nMath.random=()=>0.5;\n${sources.map(read).join('\n')}`;
try {
  vm.runInContext(program, context);
} catch (error) {
  console.error('The page script will not load in a vm with a DOM shim:', String(error).slice(0, 400));
  console.error(String(error.stack || '').split('\n').slice(1, 6).join('\n'));
  process.exit(1);
}

const render = vm.runInContext(`(() => {
  state = starter('Shelves', 'scion', true);
  // One stashed item in every engine slot, plus a second ring so the Ring category has to
  // merge ring and ring2. starter=true pins base 0, whose names are unique per slot type
  // (Longsword, Barbute Helmet...); makeItem would otherwise pick the highest legal base.
  state.bag = ['weapon', 'helmet', 'body', 'gloves', 'boots', 'ring', 'ring2', 'amulet']
    .map(slot => makeItem(slot, 80, 'rare', true));
  const filled = stash();
  state.bag = [];
  return { filled, empty: stash() };
})()`, context);

// Split the rendered page into <section class="panel"> blocks and key each by its panel title.
// The symbol span inside the h2 is dropped so the key is the bare category name.
const sections = html => String(html).split(/<section class="panel">/).slice(1)
  .map(section => {
    const h2 = /<h2 class="sectionTitle">.*?<\/h2>/.exec(section)?.[0] ?? '';
    const title = h2.replace(/<span[^>]*class="symbol"[^>]*>.*?<\/span>/g, '').replace(/<[^>]+>/g, '').trim() || '(untitled)';
    return { title, body: section };
  });

const filled = sections(render.filled);
if (process.env.STASH_DUMP) for (const s of filled)
  if (['Weapons', 'Rings'].includes(s.title)) console.log(s.title, '::', s.body.slice(0, 600));
const byTitle = title => filled.filter(s => s.title === title);

// 1. Every category panel exists exactly once, plus the Equipment overview with the bag cap.
for (const title of ['Equipment', 'Weapons', 'Helms', 'Body Armour', 'Gloves', 'Boots', 'Rings', 'Amulets'])
  assert.equal(byTitle(title).length, 1, `the Stash renders exactly one "${title}" panel`);

// 2. Each item lands in its own category and nowhere else.
const homes = { 'Corroded Blade': 'Weapons', 'Iron Hat': 'Helms', 'Simple Robe': 'Body Armour',
  'Iron Gauntlets': 'Gloves', 'Iron Greaves': 'Boots', 'Iron Ring': 'Rings', 'Amber Amulet': 'Amulets' };
for (const [name, panel] of Object.entries(homes)) {
  const inPanel = byTitle(panel).filter(s => s.body.includes(`<strong class="rar-rare">${name}</strong>`));
  assert.equal(inPanel.length, 1, `${name} is listed in the ${panel} panel`);
  const elsewhere = filled.filter(s => s.title !== panel && s.title !== 'Equipment'
    && s.body.includes(`<strong class="rar-rare">${name}</strong>`));
  assert.equal(elsewhere.length, 0, `${name} appears in no other category panel`);
}

// 3. ring and ring2 share the Ring panel; its count tag counts both.
const ringPanel = byTitle('Rings')[0];
assert.equal(ringPanel.body.match(/Iron Ring/g).length, 2, 'both stashed rings show in the Rings panel');
assert.match(ringPanel.body, /<span class="tag">2<\/span>/, 'the Rings count tag counts both rings');
for (const panel of ['Weapons', 'Helms', 'Boots'])
  assert.match(byTitle(panel)[0].body, /<span class="tag">1<\/span>/, `the ${panel} count tag shows 1`);

// 4. Every tile keeps the open-the-item wiring, and the tiles total the bag size.
const tiles = render.filled.match(/class="equipTile"/g) || [];
assert.equal(tiles.length, 8, 'one tile per bag item across all category panels');
const wired = render.filled.match(/<button type="button" class="equipTile" data-action="forge-item" data-value="[a-z0-9-]+">/g) || [];
assert.equal(wired.length, 8, 'every equipment tile opens the item through forge-item');

// 5. Currency sections are untouched (Essences is the reference style this copied).
assert.equal(byTitle('Essences').length, 1, 'the currency sections still render as before');

// 6. Empty bag: no category clutter, the old fallback text survives.
const empty = sections(render.empty);
assert.equal(empty.filter(s => s.body.includes('class="equipTile"')).length, 0, 'an empty bag renders no tiles');
assert.ok(empty.some(s => s.title === 'Equipment'
  && s.body.includes('Equipment drops appear here after successful encounters.')),
  'the empty bag keeps the drop-hint fallback');
assert.ok(!empty.some(s => ['Weapons', 'Helms', 'Rings'].includes(s.title)),
  'empty categories render no panels at all');

console.log('Stash equipment category tests passed: 7 category panels, per-panel counts, rings merged, empty-bag fallback.');
