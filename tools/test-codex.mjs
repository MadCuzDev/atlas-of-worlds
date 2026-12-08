// Gate: the Codex lists the content this build ships, and every row it lists can be opened.
//
// The Codex reads its rows from the shipped tables (GEM_DATA, CURRENCY, BASES, MAPS, BOSSES,
// CAMPAIGN, RECIPES, PASSIVE_STATS, ATLAS_STATS, XP_TOTAL), so a data refresh that renames or drops
// a section would otherwise shrink the page in silence. This gate pins a floor per shelf against
// what the tables hold today, and renders every shelf plus the detail of EVERY row in a vm with a
// DOM shim: a detail that reads a column which no longer exists is a broken page, not a smaller
// page. The rendered text is also scanned for undefined / NaN / [object, the three ways a table
// read goes wrong without throwing.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const read = file => readFileSync(new URL(`../src/${file}.js`, import.meta.url), 'utf8');
// Same order as src/game.html: data and art first, engine, screens, ui.js, gems.js, then the Codex.
const sources = ['passive-reference', 'passive-tree', 'passive-art', 'atlas-tree', 'atlas-art',
  'gems-art', 'gem-descs', 'gem-quality', 'gem-supports', 'atlas-graph', 'passives', 'campaign',
  'campaign-ui', 'gems-reference', 'weapon-bases', 'engine', 'passive-ui', 'atlas-ui', 'pob-import', 'ui', 'gems',
  'codex'];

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

const report = vm.runInContext(`(() => {
  const problems = [], shelves = [];
  const bad = (source, where) => {
    // Gem and passive icons are inline base64 art: a base64 alphabet contains "NaN", so the art is
    // stripped before the text is scanned for a read that went wrong.
    const html = source.replace(/src="[^"]*"/g, 'src=""');
    for (const needle of ['undefined', 'NaN', '[object', 'function ', '>null<']) {
      const at = html.indexOf(needle);
      if (at >= 0) problems.push(where + ' prints ' + needle + ': ' +
        html.slice(Math.max(0, at - 110), at + 60).replace(/\\s+/g, ' '));
    }
  };
  // A character who legally owns every read the Codex makes about "this character": endgame level
  // and a cleared Map ladder, so the per-row state reads are exercised at their widest.
  state = starter('Codex', 'scion', true);
  state.level = 100;
  state.gear.weapon = makeItem('weapon', 96, 'rare');
  for (let i = 0; i < 10; i++) state.clears[i] = chainLength(i);
  state.mapWins = state.mapWins.map(() => 3);
  view = 'codex';

  codexNavigate('');
  const home = codexBody();
  bad(home, 'Codex home');
  const total = codexLeaves('').reduce((n, l) => n + codexLeafCount(l.section.id, l.sub.id), 0);

  // Every shelf: its rows, the shelf page, and the detail of every row.
  const readsForward = (text, where) => {
    // PoEDB's Level column is a CHARACTER level for an exceptional support (Bonespire Support asks
    // 72 and caps at gem level 15), so printing it beside the cap makes a page count backwards.
    for (const m of text.matchAll(/\\b(\\d{1,3}) (?:to|of) (\\d{1,3})\\b/gi)) {
      if (Number(m[1]) > Number(m[2])) problems.push(where + ' prints a level range that counts down: ' + m[0]);
    }
  };
  for (const { section, sub } of codexLeaves('')) {
    codexNavigate(section.id + '/' + sub.id);
    const rows = codexLeafRows(section.id, sub.id);
    shelves.push({ path: section.id + '/' + sub.id, count: rows.length,
      badge: rows.filter(r => r.badge).length });
    if (!rows.length) { problems.push('shelf ' + section.id + '/' + sub.id + ' is empty'); continue; }
    const page = codexBody();
    bad(page, 'shelf ' + section.id + '/' + sub.id);
    const pageText = page.replace(/<[^>]*>/g, ' ');
    if (pageText.includes('@')) problems.push('the shelf page ' + section.id + '/' + sub.id + ' prints a raw @ placeholder');
    readsForward(pageText, 'the shelf page ' + section.id + '/' + sub.id);
    for (const row of rows) {
      let detail = '';
      try { detail = row.detail(); } catch (error) { problems.push('detail of ' + row.id + ' threw: ' + error); continue; }
      if (typeof detail !== 'string' || detail.length < 60) problems.push('detail of ' + row.id + ' is not a panel');
      else bad(detail, 'detail of ' + row.id);
      // A quality or rule sentence carries its number as @ in the tables. The panel has to fold the
      // range and print the number, so a bare @ anywhere is a sentence the player cannot read.
      const plain = detail.replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ');
      if (plain.includes('@')) problems.push('the panel of ' + row.id +
        ' prints a raw @ placeholder: ' + plain.slice(Math.max(0, plain.indexOf('@') - 70), plain.indexOf('@') + 30));
      readsForward(plain, 'the panel of ' + row.id);
    }
  }
  // A clicked row is a PAGE of its own now, and a hover previews that same body: the shelf list has
  // to be gone under it, the entry's own name has to be the heading, the shelf has to stay one action
  // away, and every row a list draws has to resolve back to its entry through the shelf printed on it.
  const entryPages = [];
  for (const path of ['gear/weapon', 'gear/amulet', 'gems/skill', 'gems/support', 'currency/orbs',
    'atlas/nodes', 'campaign/acts', 'passives/stats']) {
    const [sectionId, subId] = path.split('/');
    const leaf = codexLeaf(sectionId, subId);
    codexNavigate(path);
    const rows = codexLeafRows(sectionId, subId);
    const list = codexBody();
    // A row in the middle of the shelf, so both neighbours exist wherever the shelf has three rows.
    const at = Math.min(3, Math.floor((rows.length - 1) / 2));
    const row = rows[at];
    codexOpen = row.id;
    const page = codexBody(), screen = codexScreen(), detail = row.detail(), preview = codexPreviewHtml(row, leaf);
    entryPages.push({
      path, rows: rows.length, at,
      listed: Math.min(rows.length, CODEX_PAGE),
      // A hover looks its row up by the shelf printed on the row; a row that does not resolve is a row
      // whose preview silently does nothing.
      hoverMisses: rows.filter(each => codexRowAt(path, each.id) !== each).length,
      leafMarks: list.split('data-codex-leaf="' + path + '"').length - 1,
      entryPage: page.split('class="panel codexDetail codexEntry"').length - 1,
      listRows: page.split('class="codexRow"').length - 1,
      detailTwice: page.split(detail).length - 1,
      heading: screen.includes('<h1>' + row.name + '</h1>'),
      // The breadcrumb names the entry and offers the way back, so a player who opens an entry from a
      // search still sees which shelf it came from and can get there.
      crumbBack: screen.includes('\u203a</span>' + escapeHTML(row.name)) &&
        screen.split('data-action="codex-close"').length - 1 >= 2,
      back: page.includes('data-action="codex-close">Back to ' + escapeHTML(leaf.label)),
      steps: page.split('class="btn small codexStep"').length - 1,
      position: page.includes('entry ' + (rows.indexOf(row) + 1) + ' of ' + rows.length),
      previewHasName: preview.includes(escapeHTML(row.name)),
      previewHasDetail: preview.includes(detail),
      // The old behaviour: the detail appended under a list that stayed on screen.
      oldAppend: /class="panel codexDetail">/.test(page)
    });
    codexOpen = '';
  }
  // A row clicked out of a search result lands on the shelf that holds it, and the entry page then
  // counts itself against the filtered shelf, not the whole of it.
  codexNavigate('gems/skill');
  codexQuery = 'fire';
  const fireRows = codexRowsOf('gems', 'skill', 'fire');
  codexOpen = fireRows[0].id;
  const firePage = codexBody();
  const fireEntry = {
    named: firePage.includes(fireRows[0].name),
    filtered: firePage.includes('entry 1 of ' + fireRows.length) && /matching “fire”/.test(firePage),
    smallerThanShelf: fireRows.length < codexLeafCount('gems', 'skill')
  };
  codexQuery = ''; codexOpen = ''; codexNavigate('');

  // The section pages, with no leaf picked yet.
  for (const section of CODEX_SECTIONS) {
    codexNavigate(section.id);
    bad(codexBody(), 'section ' + section.id);
  }
  // Search: across everything, and inside one section.
  codexNavigate('');
  codexQuery = 'sword';
  const swordHits = (codexBody().match(/data-action="codex-open"/g) || []).length;
  codexQuery = 'orb of alchemy';
  const orbHits = (codexBody().match(/data-action="codex-open"/g) || []).length;
  codexNavigate('currency');
  codexQuery = 'essence';
  const essencePage = codexBody();
  const essenceHits = (essencePage.match(/data-action="codex-open"/g) || []).length;
  // A shelf with more hits than the page lists has to say how many, and the section search names
  // the total, so a short list is never read as "that is everything".
  const essenceMore = (essencePage.match(/(\\d+) more on this shelf/g) || [])
    .reduce((sum, text) => sum + Number(/\\d+/.exec(text)[0]), 0);
  const essenceTotal = Number(/(\\d+) Codex entries match/.exec(essencePage)?.[1] ?? 0);
  // A support the tables carry no sentence for is explained in words; it still runs in the engine,
  // so it must not wear the "this build cannot use it" badge.
  const supportRows = codexLeafRows('gems', 'support');
  const wordedSupport = supportRows.some(row => /no rule sentence/.test(row.detail()));
  // Widening a search must keep the words. A shelf page offers one step up to its own section, a
  // section page offers the whole Codex, and the wider page has to find at least as much.
  codexNavigate('gems/skill');
  codexQuery = 'sword';
  const shelfHits = (codexBody().match(/data-action="codex-open"/g) || []).length;
  const widen = /data-action="codex-search-all" data-value="([^"]*)">([^<]*)</.exec(codexSearch());
  // The input handler repaints #codexTools, not the whole row, so the buttons have to live inside
  // that span or they only show up after a full redraw.
  const toolsInside = /id="codexTools"><button/.test(codexSearch());
  codexPath = widen ? widen[1] : '<<missing>>';
  codexOpen = '';
  codexShown = CODEX_PAGE;
  const wideHits = (codexBody().match(/data-action="codex-open"/g) || []).length;
  codexPath = 'gems';
  const sectionWiden = /data-action="codex-search-all" data-value="([^"]*)">([^<]*)</.exec(codexSearch());
  codexNavigate('');
  const blankBox = codexSearch();
  codexQuery = 'zzzz nothing';
  const noneHits = (codexBody().match(/data-action="codex-open"/g) || []).length;
  codexQuery = '';

  // Which gem columns the shipped listings really carry, counted here so the gate can demand a
  // printed name for every column shared by many gems.
  const colCount = {}, colTypes = {};
  for (const d of Object.values(GEM_DATA)) {
    for (const [i, c] of d.cols.entries()) {
      colCount[c] = (colCount[c] || 0) + 1;
      colTypes[c] = colTypes[c] || new Set();
      for (const row of d.rows) {
        const v = row[i];
        if (v === null || v === undefined) continue;
        colTypes[c].add(typeof v);
      }
    }
  }
  return {
    problems, shelves, total, swordHits, orbHits, essenceHits, essenceMore, essenceTotal, noneHits,
    entryPages, fireEntry,
    shelfHits, wideHits, toolsInside, wordedSupport,
    supportBadged: supportRows.filter(r => r.badge).length,
    widenTo: widen ? widen[1] : null, widenLabel: widen ? widen[2] : null,
    sectionWidenTo: sectionWiden ? sectionWiden[1] : null,
    sectionWidenLabel: sectionWiden ? sectionWiden[2] : null,
    blankBox,
    home: (home.match(/data-action="codex-path"/g) || []).length,
    sectionIds: CODEX_SECTIONS.map(s => s.id),
    gear: CODEX_GEAR.map(g => [g[0], (SLOT[g[0]] || [])[2] ?
      [...new Set(SLOT[g[0]][2].map((_, i) => baseClass(g[0], i)))].sort().join('/') : '',
      (SLOT[g[0]] || [])[2] ? SLOT[g[0]][2].length : 0]),
    // Row i of the weapon shelf has to print the class of row i of the table: the shelf is the only
    // place a player reads which of the sixteen official classes a base belongs to.
    weaponClasses: (() => {
      const rows = codexLeafRows('gear', 'weapon'), byClass = {};
      let missing = 0;
      rows.forEach((row, i) => {
        const cls = WEAPON_BASES[i].cls;
        if (!row.tags.includes(cls)) missing++;
        byClass[cls] = (byClass[cls] || 0) + 1;
      });
      return { rows: rows.length, classes: Object.keys(byClass).length, missing,
        levels: rows.filter((row, i) => /Required Level /.test(row.meta)).length };
    })(),
    shared: Object.entries(colCount).filter(([c, n]) => n >= 20 && c !== 'lvl').sort((a, b) => b[1] - a[1]),
    types: Object.fromEntries(Object.entries(colTypes).map(([c, s]) => [c, [...s].join('/')])),
    plumbing: [...CODEX_PLUMBING],
    named: CODEX_COL
  };
})()`, context);

const { problems, shelves, total, swordHits, orbHits, essenceHits, essenceMore, essenceTotal,
  noneHits, home, sectionIds, gear, weaponClasses, shared, types, plumbing, named,
  shelfHits, wideHits, toolsInside, wordedSupport, supportBadged, entryPages, fireEntry,
  widenTo, widenLabel, sectionWidenTo, sectionWidenLabel, blankBox } = report;

if (problems.length) {
  console.error(problems.length + ' problem(s):');
  for (const p of problems.slice(0, 30)) console.error(' - ' + p);
  process.exit(1);
}

console.log('Codex: ' + sectionIds.length + ' sections, ' + shelves.length + ' shelves, ' + total + ' entries');
for (const s of shelves) console.log('  ' + s.path.padEnd(20) + String(s.count).padStart(5) + (s.badge ? '  badged ' + s.badge : ''));

// --- floors: what the shipped tables hold today, so a refresh that drops a section fails here --
const floor = {
  'gems/skill': 500, 'gems/support': 250, 'gems/quality': 500, 'gems/levelling': 400,
  'gear/weapon': 352, 'gear/helmet': 4, 'gear/body': 4, 'gear/gloves': 4, 'gear/boots': 4,
  'gear/ring': 4, 'gear/amulet': 4, 'gear/affixes': 10,
  'currency/orbs': 30, 'currency/essences': 100, 'currency/fossils': 2, 'currency/scarabs': 3,
  'maps/tiers': 17, 'maps/mods': 6, 'maps/device': 3, 'bosses/unique': 5, 'campaign/acts': 10,
  'passives/classes': 7, 'passives/stats': 130, 'atlas/effects': 18, 'atlas/nodes': 6,
  'character/levels': 100, 'character/skills': 4
};
const counts = Object.fromEntries(shelves.map(s => [s.path, s.count]));
for (const [path, min] of Object.entries(floor)) {
  assert.ok(counts[path] >= min, 'Codex shelf ' + path + ' lists ' + (counts[path] ?? 'nothing') +
    ', expected at least ' + min);
}
for (const group of ['g0', 'g1', 'g2', 'g3']) {
  const found = shelves.find(s => s.path.endsWith('/' + group));
  assert.ok(found && found.count >= 3, 'Codex lists the recipe group ' + group + ': ' +
    (found ? found.count + ' recipes' : 'the shelf is missing'));
}
assert.ok(shelves.length >= 26, 'expected at least 26 shelves, saw ' + shelves.length);
assert.ok(total >= 2900, 'the Codex lists ' + total + ' entries, expected at least 2900');
assert.equal(home, sectionIds.length + shelves.length, 'the Codex home links every section and shelf');

// The gear shelves ARE the item classes: each shelf's slot needs a class label to print and has to
// list exactly the bases the engine holds for that slot. The weapon shelf prints the family word of
// every row, which is the word the official passive lines key off ("with Swords", "with Bows"), and
// the row's tags carry the official poedb class the base sits under.
assert.equal(gear.length, 7, 'the Codex lists seven gear classes, saw ' + gear.length);
for (const [slot, label, bases] of gear) {
  for (const word of label.split('/')) {
    assert.ok(/^[A-Z][A-Za-z ]+$/.test(word),
      'the ' + slot + ' shelf prints "' + word + '" as an item class');
  }
  assert.ok(bases >= 4, 'the ' + slot + ' shelf lists ' + bases + ' bases');
  assert.equal(counts['gear/' + slot], bases, 'the ' + slot + ' shelf lists ' + counts['gear/' + slot] +
    ' rows but the engine holds ' + bases + ' bases');
}
// Sixteen official weapon classes, and every one of them printed on its own rows: a base whose
// class never reaches the page is content the player cannot look up.
assert.equal(weaponClasses.missing, 0, weaponClasses.missing +
  ' weapon rows do not print the class of their own table row');
assert.equal(weaponClasses.classes, 16, 'the weapon shelf prints ' + weaponClasses.classes +
  ' official weapon classes, expected all 16');
assert.equal(weaponClasses.levels, weaponClasses.rows, 'a weapon row without a printed Required Level');
// The family words are fewer than the classes: poedb splits Swords into three shelves, the game's
// own wordings say "Sword" for all three.
assert.equal(gear.find(g => g[0] === 'weapon')[1].split('/').length, 10,
  'the weapon shelf prints ' + gear.find(g => g[0] === 'weapon')[1] + ' item classes');
assert.ok(new Set(gear.map(g => g[1])).size >= 6, 'the seven gear classes collapse into fewer than six labels');

// A search has to cross shelves: "sword" is a base name and a gem tag, "orb of alchemy" is a
// currency stack and a recipe cost, "essence" inside Currency is a shelf of them. A query that
// matches nothing must list nothing.
assert.ok(swordHits > 0, 'searching "sword" finds no Codex entry');
assert.ok(orbHits > 0, 'searching "orb of alchemy" finds no Codex entry');
// A shelf is capped at 12 rows per panel so a section search stays readable, but it has to account
// for the rest in words: the rows shown plus the "N more" notices equal the match count it prints.
assert.ok(essenceHits >= 12, 'searching "essence" inside Currency listed only ' + essenceHits + ' rows');
assert.ok(essenceHits <= 12 * 4, 'a section search listed more rows than its page cap allows');
assert.ok(essenceTotal >= 106, 'searching "essence" inside Currency found only ' + essenceTotal + ' matches');
assert.equal(essenceHits + essenceMore, essenceTotal, 'the capped shelves show ' + essenceHits +
  ' rows and ' + essenceMore + ' more, but say ' + essenceTotal + ' match');
// The step up keeps the words the player typed: a shelf offers its own section, a section offers
// the whole Codex, the wider page finds at least as much, and an empty box offers nothing.
assert.ok(widenTo === 'gems', 'a search typed on the skill-gem shelf offers no step up to Gems (saw ' +
  JSON.stringify(widenLabel) + ')');
assert.ok(/Gems/.test(widenLabel || ''), 'the shelf widen button reads "' + widenLabel + '", not the section it opens');
assert.ok(shelfHits > 0 && wideHits >= shelfHits, 'widening "sword" from the skill-gem shelf (' + shelfHits +
  ' hits) to Gems found only ' + wideHits);
assert.ok(sectionWidenTo === '' && sectionWidenLabel, 'a search typed on the Gems section offers no whole-Codex step up');
assert.ok(/whole Codex/.test(sectionWidenLabel || ''), 'the section widen button reads "' + sectionWidenLabel + '"');
// The keystroke handler repaints #codexTools only, so the buttons have to be inside that span.
assert.ok(toolsInside, 'the search buttons are not inside <span id="codexTools">, so typing would never show them');
assert.ok(!/codex-search-all|codex-clear/.test(blankBox), 'an empty search box still offers search buttons');
// The row behaviour the player asked for: hovering a Codex row previews the entry, clicking it opens a
// page for that one entry instead of printing the details under the list. Pinned as rendered output,
// because that is what both the hover and the click read.
assert.equal(entryPages.length, 8, 'the entry-page check only ran on ' + entryPages.length + ' shelves');
for (const e of entryPages) {
  assert.equal(e.hoverMisses, 0, e.hoverMisses + ' rows of ' + e.path +
    ' cannot be looked up from the shelf printed on the row, so hovering them would do nothing');
  assert.equal(e.leafMarks, e.listed, 'the ' + e.path + ' list names its shelf on ' + e.leafMarks +
    ' of the ' + e.listed + ' rows it draws');
  assert.equal(e.entryPage, 1, 'opening a ' + e.path + ' row does not render an entry page');
  assert.equal(e.listRows, 0, 'the ' + e.path + ' entry page still draws the shelf list under the entry');
  assert.ok(!e.oldAppend, 'the detail of a ' + e.path + ' row is still appended under the list');
  assert.equal(e.detailTwice, 1, 'the ' + e.path + ' entry page prints its detail ' + e.detailTwice + ' times');
  assert.ok(e.heading, 'an open ' + e.path + ' entry does not name itself in the screen heading');
  assert.ok(e.crumbBack, 'the breadcrumb of an open ' + e.path + ' entry cannot step back to its shelf');
  assert.ok(e.back, 'the ' + e.path + ' entry page has no action back to the shelf it came from');
  assert.ok(e.position, 'the ' + e.path + ' entry page does not say which entry of its shelf it is');
  assert.ok(e.previewHasName && e.previewHasDetail, 'the hover preview of a ' + e.path +
    ' row shows less than the page that row opens');
}
// The neighbours on the shelf: an entry in the middle of a shelf steps to both sides, and the buttons
// only disappear at the ends, where there is genuinely nothing on that side.
for (const e of entryPages) {
  const wants = (e.at > 0 ? 1 : 0) + (e.at < e.rows - 1 ? 1 : 0);
  assert.equal(e.steps, wants, 'the ' + e.path + ' entry page offers ' + e.steps +
    ' neighbour buttons where its shelf calls for ' + wants);
}
// A row clicked out of a search result opens on the shelf that holds it and counts itself against the
// matches on screen, never against the whole shelf.
assert.ok(fireEntry.named, 'a gem clicked out of a "fire" search does not open its own page');
assert.ok(fireEntry.smallerThanShelf && fireEntry.filtered,
  'an entry opened from a search does not count itself against the filtered shelf');

// The rule the user chose: content this build cannot use yet is listed and badged, never hidden.
const essences = shelves.find(s => s.path === 'currency/essences');
assert.ok(essences.badge >= 100, 'the Essences shelf badges only ' + essences.badge +
  ' of its ' + essences.count + ' stacks as not used by this build yet');
// The other half of the same rule: a badge says the ENGINE cannot use it. Every support runs, so a
// support missing only a sentence block in the tables wears no badge and is explained in words.
assert.ok(!supportBadged, 'the support shelf badges ' + supportBadged + ' rows that this build does apply');
assert.ok(wordedSupport, 'a support with no sentence in the tables is not explained in words on its panel');
const quality = shelves.find(s => s.path === 'gems/quality');
assert.ok(quality.badge >= 500, 'the Gem quality shelf badges only ' + quality.badge +
  ' of ' + quality.count + ' quality listings as printed but not applied');
assert.equal(noneHits, 0, 'a search for a word nothing holds still listed rows');

// The per-level gem table only prints a column it can name, and every column shared by 20 or more
// listings has to have that name: a refresh that renames one would show the raw key to the player.
// A gem listing carries 811 different column names across 825 listings, most of them numbers that
// only appear inside that gem's own sentences. The rule this gate holds: any column shared by 20 or
// more listings and holding NUMBERS must have a printed heading, because a number the table drops is
// information the player loses. Columns holding prose (quality_desc, charge_gen) carry themselves in
// the sentences and need no heading; CODEX_PLUMBING names the two that only point at other columns,
// and a plumbing column that starts holding numbers has to be printed instead.
assert.ok(shared.length >= 12, 'expected the shared gem columns, measured ' + shared.length);
const plumbingSet = new Set(plumbing);
const numericShared = [];
for (const [column, seen] of shared) {
  const value = types[column] || 'nothing';
  const numeric = value === 'number';
  if (plumbingSet.has(column)) {
    assert.ok(!numeric, 'the Codex calls the gem column ' + column + ' plumbing, but ' + seen +
      ' listings hold numbers in it');
    continue;
  }
  if (numeric) numericShared.push([column, seen]);
  assert.ok(!numeric || named[column], 'the Codex has no printed name for the numeric gem column ' +
    column + ' (' + seen + ' listings)');
}
// And the reverse: a column the Codex prints in a numeric grid has to hold numbers.
for (const column of Object.keys(named)) {
  if (column === 'lvl' || !types[column]) continue;
  assert.equal(types[column], 'number', 'the Codex prints the gem column ' + column +
    ' in the per-level table, but the listings hold ' + types[column]);
}
console.log('numeric shared gem columns: ' + numericShared.map(([c, n]) => c + ':' + n).join(' '));
console.log('Codex gate passed: every shelf populated, every row opens, ' + numericShared.length +
  ' shared numeric gem columns are all named, ' + plumbing.length + ' plumbing columns stay out.');
