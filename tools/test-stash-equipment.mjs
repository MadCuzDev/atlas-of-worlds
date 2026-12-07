// Gate: the Stash is driven by one PoE-style glyph tab bar - All, one square per currency
// section (Currencies, Essences, Harvest, Scarabs, ...), plus Equipment and Gems - each tab
// showing its symbol with a printed label under it and a count badge, and selecting a tab
// filters the page to that one
// part of the stash. Inside the Equipment view the shelves keep their own category sub-bar
// (All plus Weapons, Helms, Body Armour, Gloves, Boots, Rings, Amulets). The other suites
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
  // Keep one gem through the real gem-stash path (first shipped gem slug), so the Gems tab
  // exercises the live comparison panel rather than only its empty state.
  const keptErr = storeGem(makeGem(Object.keys(GEM_DATA)[0], 4));
  const gemsKept = storedGems().length;
  const filled = stash();
  stashEquipTab = 'Gloves';
  const glovesView = stash();
  state.bag = [];
  stashEquipTab = 'Rings';
  const emptyRings = stash();
  stashEquipTab = 'all';
  const empty = stash();
  // Refill the bag so the master-tab views below have real content to filter.
  state.bag = ['weapon', 'helmet', 'body', 'gloves', 'boots', 'ring', 'ring2', 'amulet']
    .map(slot => makeItem(slot, 80, 'rare', true));
  stashTab = 'Essences';
  const essView = stash();
  stashTab = 'Equipment';
  const equipView = stash();
  stashTab = 'Gems';
  const gemsView = stash();
  state.gemStash = [];
  const noGemsView = stash();
  stashTab = 'all';
  return { filled, glovesView, emptyRings, empty, essView, equipView, gemsView, noGemsView, gemsKept, keptErr };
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
const sections = html => String(html).split(/<section class="panel(?: stashSection)?">/).slice(1)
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

// 10. One master tab bar drives the whole Stash: All, one glyph per currency section, plus
// Equipment and Gems, corner counts taken from the shipped data.
const masterTabs = tabButtons(render.filled, 'stash-tab');
assert.equal(masterTabs.length, meta.sections.length + 3, 'one tab per currency section, plus All, Equipment and Gems');
for (const name of [...meta.sections, 'Equipment', 'Gems'])
  assert.ok(masterTabs.some(t => t.includes(`data-value="${name}"`)), `the ${name} glyph tab exists`);
assert.ok(masterTabs.some(t => t.includes('data-value="all"') && t.includes('stashTab active')),
  'the All tab is pressed in the default view');
for (const name of ['Essences', 'Harvest', 'Scarabs'])
  assert.match(render.filled, new RegExp(`data-action="stash-tab" data-value="${name}"[^>]*>[\\s\\S]*?<i class="tabCount" aria-hidden="true">${meta.sizes[name]}</i>`),
    `the ${name} tab counts its ${meta.sizes[name]} currency types`);
assert.match(render.filled, /data-action="stash-tab" data-value="Equipment"[^>]*>[\s\S]*?<i class="tabCount" aria-hidden="true">8<\/i>/,
  'the Equipment tab counts the whole bag');
if (render.gemsKept)
  assert.match(render.filled, new RegExp(`data-action="stash-tab" data-value="Gems"[^>]*>[\\s\\S]*?<i class="tabCount" aria-hidden="true">${render.gemsKept}<\\/i>`),
    `the Gems tab counts the ${render.gemsKept} kept gems`);

// 11. A selected currency section shows only that section - no other section, no equipment
// shelves, no gems, and no equipment sub-bar.
const essSections = sections(render.essView);
assert.equal(essSections.filter(s => s.title === 'Essences').length, 1, 'the Essences tab shows the Essences panel');
assert.equal(essSections.filter(s => meta.sections.includes(s.title) && s.title !== 'Essences').length, 0,
  'the Essences tab hides every other currency section');
assert.ok(!essSections.some(s => ['Equipment', 'Kept Gems vs Active Gem'].includes(s.title)),
  'the Essences tab hides the equipment shelves and the kept gems');
assert.ok(/class="stashTab active" data-action="stash-tab" data-value="Essences"/.test(render.essView),
  'the Essences glyph is pressed while that section is open');
assert.equal(tabButtons(render.essView, 'stash-tab').length, meta.sections.length + 3,
  'the master tab bar stays available inside a section');
assert.equal(tabButtons(render.essView, 'stash-equip-tab').length, 0, 'no equipment sub-bar outside the Equipment view');

// 12. The Equipment tab shows the shelves with their category sub-bar, and nothing else.
const equipSections = sections(render.equipView);
assert.equal(equipSections.filter(s => s.title === 'Equipment').length, 1, 'the Equipment tab shows the shelves panel');
assert.equal(equipSections.filter(s => ['Weapons', 'Helms', 'Body Armour', 'Gloves', 'Boots', 'Rings', 'Amulets'].includes(s.title)).length, 7,
  'the Equipment tab shows every non-empty category panel');
assert.equal(equipSections.filter(s => meta.sections.includes(s.title)).length, 0, 'the Equipment tab hides the currency sections');
assert.ok(!equipSections.some(s => s.title === 'Kept Gems vs Active Gem'), 'the Equipment tab hides the kept gems');
assert.equal(tabButtons(render.equipView, 'stash-equip-tab').length, 8, 'the Equipment view keeps its category sub-bar');
assert.equal((render.equipView.match(/class="equipTile"/g) || []).length, 8, 'the Equipment view lists the whole bag');

// 13. The Gems tab shows the kept-gems comparison alone, and says so when nothing is kept.
assert.equal(render.keptErr, '', 'the seeded gem lands in the gem stash through storeGem');
assert.equal(render.gemsKept, 1, 'the seeded gem is the only kept gem');
const gemSections = sections(render.gemsView);
assert.equal(gemSections.filter(s => s.title === 'Kept Gems vs Active Gem').length, 1, 'the Gems tab shows the kept-gems panel');
assert.ok(gemSections.some(s => s.title === 'Kept Gems vs Active Gem' && s.body.includes('Manage Gems')),
  'the Gems tab shows the live comparison panel, not its empty state');
assert.equal(gemSections.filter(s => ['Equipment', ...meta.sections].includes(s.title)).length, 0,
  'the Gems tab hides the equipment shelves and every currency section');
assert.ok(/class="stashTab active" data-action="stash-tab" data-value="Gems"/.test(render.gemsView),
  'the Gems glyph is pressed while the gems are open');
assert.ok(sections(render.noGemsView).some(s => s.title === 'Kept Gems vs Active Gem'
  && s.body.includes('No gems kept yet.')),
  'the Gems tab states the empty gem stash instead of opening a blank page');
assert.equal(tabButtons(render.noGemsView, 'stash-tab').length, meta.sections.length + 3,
  'the tab bar survives an empty gem stash');

// 14. Every tab prints a short label under its glyph, while the tooltip and the accessible
// name keep the full section name (the printed one has to fit the square).
const labelsOf = (html, action) => Object.fromEntries(
  [...String(html).matchAll(new RegExp(`data-action="${action}" data-value="([^"]+)"[\\s\\S]*?<i class="tabLabel" aria-hidden="true">([^<]*)<\\/i>`, 'g'))]
    .map(([, value, label]) => [value, label]));
const masterLabels = labelsOf(render.filled, 'stash-tab');
for (const name of ['all', ...meta.sections, 'Equipment', 'Gems']) {
  assert.ok(masterLabels[name], `the ${name} tab prints a label under its glyph`);
  assert.ok(masterLabels[name].length <= 10, `the ${name} label "${masterLabels[name]}" is short enough to fit its square`);
}
assert.equal(masterLabels.all, 'All', 'the All tab is labelled plainly');
assert.equal(masterLabels['Fossils & Resonators'], 'Fossils', 'a long section name is shortened for print');
assert.equal(masterLabels['Influence & Eldritch'], 'Influence', 'so is a compound one');
assert.equal(masterLabels.Invitations, 'Invites', 'and one too long to print at the label size');
assert.ok(render.filled.includes('title="Fossils & Resonators"'), 'the tooltip keeps the full section name');
assert.ok(render.filled.includes('aria-label="Fossils & Resonators, 2 types"'), 'the accessible name stays full');
const subLabels = labelsOf(render.equipView, 'stash-equip-tab');
assert.equal(Object.keys(subLabels).length, 8, 'every equipment sub-tab prints a label');
assert.equal(subLabels.all, 'All', 'the sub-bar All tab is labelled');
assert.equal(subLabels['Body Armour'], 'Body', 'the two-word slot group is shortened');
assert.ok(render.equipView.includes('aria-label="Body Armour, 1 items"'), 'the sub-tab accessible name stays full');

// 15. Icon alignment: every currency and equipment category panel is marked stashSection,
// the header symbol gets a 26px centred box (the currencyIcon/itemIcon size), and it starts
// at the same 6px inset as the card tiles (1px border + 5px padding) - so each section's
// diamond header sits dead above the icons of its cards. The shared icon-box rule centres
// the glyph itself. If the card padding/border or those rules drift, this group fails.
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
assert.equal((render.essView.match(/<section class="panel stashSection">/g) || []).length, 1,
  'the Essences category panel is marked stashSection');
assert.equal((render.equipView.match(/<section class="panel stashSection">/g) || []).length, 7,
  'the seven equipment category panels are marked stashSection');
assert.ok(css.includes('.stashSection .rowHead{padding-left:6px}'),
  'the section header column matches the card icon inset');
assert.ok(css.includes('.stashSection .sectionTitle .symbol{width:26px;text-align:center;line-height:1}'),
  'the section header symbol sits centred in a 26px box');
assert.ok(css.includes('.stashSection .equipGrid .equipTile{padding-left:5px}'),
  'equipment tiles share the currency-card icon inset');
assert.ok(/\.stashGrid \.currencyRow\{padding:5px;[^}]*border:1px/.test(css),
  'currency cards keep the 6px inset the header alignment assumes (1px border + 5px padding)');
assert.ok(/\.statIcon,\.currencyIcon,\.itemIcon,\.logIcon,\.encIcon\{[^}]*place-items:center[^}]*line-height:1;text-align:center/.test(css),
  'glyph ink is centred inside every icon box');

// 16. The master tab bar spreads its tabs evenly across the panel: equal space at both
// ends and between neighbours, so the strip is centred instead of left-packed with a
// dead margin on the right. Each tab grows from 76px to at most 104px to fill the row;
// the mobile bar pins the fixed 66px squares again. If those rules drift, this group fails.
assert.ok(/\.stashTabs\{[^}]*justify-content:space-evenly/.test(css),
  'the stash section bar spaces its tabs evenly and centres the strip');
assert.ok(/\.stashTab\{[^}]*flex:1 1 76px;max-width:104px/.test(css),
  'stash tabs grow equally so the gaps stay even across the panel');
assert.ok(/@media\(max-width:625px\)\{\.stashTab\{flex:0 0 66px;max-width:none;width:66px/.test(css),
  'the mobile bar keeps its fixed 66px squares centred');

console.log('Stash tab tests passed: one glyph tab bar over currency sections, Equipment and Gems with printed labels, the equipment shelves keep their labelled category sub-bar, tab filtering, rings merged, empty states, section headers centred over their card icons, and the section bar evenly spaced across the panel.');
