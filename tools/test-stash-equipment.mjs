// Gate: the Stash renders two glyph tab bars in the PoE style - one for the Equipment
// shelves (All plus Weapons, Helms, Body Armour, Gloves, Boots, Rings, Amulets) and one
// for the currency sections (All plus Currencies, Essences, Harvest, Scarabs, ...) - each
// square tab showing the category symbol with a corner count, and selecting a tab filters
// the page to that one category. The other suites never load src/ui.js, so this renders
// the real stash() in a vm with a DOM shim: a section that drops a category,
// double-counts an item, or loses the open-the-item wiring fails here.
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
  stashEquipTab = 'Gloves';
  const glovesView = stash();
  state.bag = [];
  stashEquipTab = 'Rings';
  const emptyRings = stash();
  stashEquipTab = 'all';
  const empty = stash();
  stashCurTab = 'Essences';
  const essView = stash();
  stashCurTab = 'all';
  return { filled, glovesView, emptyRings, empty, essView };
})()`, context);

// What the currency tab bar must hold, computed from the shipped data, not hard-coded.
const meta = vm.runInContext(`(() => {
  const cat = new Set(STASH_CATEGORIES.flatMap(([,,k]) => k));
  const extras = Object.keys(CURRENCY).filter(k => !cat.has(k));
  const sections = [...STASH_CATEGORIES.map(([n]) => n), ...(extras.length ? ['Other'] : [])];
  const sizes = {};
  for (const [name,,keys] of [...STASH_CATEGORIES, ...(extras.length ? [['Other','◈',extras]] : [])]) sizes[name] = keys.length;
  return { sections, sizes, types: Object.keys(CURRENCY).length };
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

// 6. Empty bag: no category clutter, the old fallback text survives, the tab bar stays
// so the shelves can still be browsed.
const empty = sections(render.empty);
assert.equal(empty.filter(s => s.body.includes('class="equipTile"')).length, 0, 'an empty bag renders no tiles');
assert.ok(empty.some(s => s.title === 'Equipment'
  && s.body.includes('Equipment drops appear here after successful encounters.')),
  'the empty bag keeps the drop-hint fallback');
assert.ok(!empty.some(s => ['Weapons', 'Helms', 'Rings'].includes(s.title)),
  'empty categories render no panels at all');

// 7. The tab bar: All plus one glyph tab per category, each wired to stash-equip-tab.
const tabButtons = (html, action) => String(html).match(new RegExp(`<button type="button" class="stashTab(?: active)?" data-action="${action}" data-value="[^"]+"`, 'g')) || [];
const allTabs = tabButtons(render.filled, 'stash-equip-tab');
assert.equal(allTabs.length, 8, 'the tab bar holds All plus the seven categories');
assert.ok(allTabs.some(t => t.includes('data-value="all"') && t.includes('stashTab active')),
  'the All tab is pressed in the default view');
for (const name of ['Weapons', 'Helms', 'Body Armour', 'Gloves', 'Boots', 'Rings', 'Amulets'])
  assert.ok(allTabs.some(t => t.includes(`data-value="${name}"`)), `the ${name} glyph tab exists`);
// Corner counts: All shows the whole bag, Rings merges both ring slots.
assert.match(render.filled, /data-action="stash-equip-tab" data-value="all"[^>]*>.*?<i class="tabCount" aria-hidden="true">8<\/i>/s,
  'the All tab counts the whole bag');
assert.match(render.filled, /data-value="Rings"[^>]*>.*?<i class="tabCount" aria-hidden="true">2<\/i>/s,
  'the Rings tab counts both ring slots together');

// 8. Selecting a tab filters to that one category and presses its glyph.
const gloves = sections(render.glovesView);
assert.equal(gloves.filter(s => ['Weapons', 'Helms', 'Body Armour', 'Boots', 'Rings', 'Amulets'].includes(s.title)).length, 0,
  'the Gloves tab hides every other category panel');
assert.equal(gloves.filter(s => s.title === 'Gloves').length, 1, 'the Gloves tab shows the Gloves panel');
assert.ok(/class="stashTab active" data-action="stash-equip-tab" data-value="Gloves"/.test(render.glovesView),
  'the Gloves glyph is pressed while the Gloves shelf is open');
assert.equal(tabButtons(render.glovesView, 'stash-equip-tab').length, 8, 'the tab bar stays available inside a category');

// 9. A selected empty category still renders its shelf (with the empty note), and the
// drop-hint fallback only belongs to the All view.
const rings = sections(render.emptyRings);
assert.equal(rings.filter(s => s.title === 'Rings').length, 1, 'a selected empty category still renders its panel');
assert.ok(rings.some(s => s.title === 'Rings' && s.body.includes('Nothing here yet.')),
  'the selected empty category says so instead of vanishing');
assert.ok(!render.emptyRings.includes('Equipment drops appear here after successful encounters.'),
  'the drop-hint fallback shows only in the All view');

// 10. The currency sections share the tab UI: All plus one glyph per section, corner
// counts from the shipped data, and selecting one shows only that section's panel.
const curTabs = tabButtons(render.filled, 'stash-cur-tab');
assert.equal(curTabs.length, meta.sections.length + 1, 'one currency tab per section, plus All');
for (const name of meta.sections)
  assert.ok(curTabs.some(t => t.includes(`data-value="${name}"`)), `the ${name} glyph tab exists`);
assert.match(render.filled, /data-action="stash-cur-tab" data-value="all"[^>]*>.*?<i class="tabCount" aria-hidden="true">/s,
  'the currency All tab carries a corner count');
for (const name of ['Essences', 'Harvest', 'Scarabs'])
  assert.match(render.filled, new RegExp(`data-value="${name}"[^>]*>[\\s\\S]*?<i class="tabCount" aria-hidden="true">${meta.sizes[name]}</i>`),
    `the ${name} tab counts its ${meta.sizes[name]} currency types`);
assert.ok(curTabs.some(t => t.includes('data-value="all"') && t.includes('stashTab active')),
  'the currency All tab is pressed by default');
const essSections = sections(render.essView);
assert.equal(essSections.filter(s => s.title === 'Essences').length, 1, 'the Essences tab shows the Essences panel');
assert.equal(essSections.filter(s => meta.sections.includes(s.title) && s.title !== 'Essences').length, 0,
  'the Essences tab hides every other currency section');
assert.ok(/class="stashTab active" data-action="stash-cur-tab" data-value="Essences"/.test(render.essView),
  'the Essences glyph is pressed while that section is open');
assert.equal(tabButtons(render.essView, 'stash-cur-tab').length, meta.sections.length + 1,
  'the currency tab bar stays available inside a section');
assert.ok(essSections.some(s => s.title === 'Equipment'), 'the Equipment shelves are untouched by currency tabs');

console.log('Stash equipment category tests passed: 7 category panels, glyph tab bars for shelves and currency sections, tab filtering, rings merged, empty-shelf states.');
