// The Codex: one screen that lists the content this build actually ships, so a player can see
// what exists instead of discovering it one drop at a time.
//
// Every row is read from the shipped tables when the screen is opened - nothing in here is a
// hand-typed list of content - so the page cannot drift from the game. What the tables carry and
// the engine does not use yet is LISTED and badged, never hidden: the honest size of the world
// (154 currency keys, 1118 Atlas nodes) tells the player more than a shorter page, and the badge
// says which of it this build can feel. tools/test-codex.mjs asserts a floor per section, so a
// data refresh that empties a section fails the build instead of quietly shrinking the Codex.
// The Codex reads state only to answer "can this character use it"; it never writes anything, and
// touches neither validSave nor migrate.

const CODEX_PAGE = 60;
// Shared numeric columns of a gem listing, in the order the table prints them. A gem's other
// columns are per-sentence placeholders (811 different names across 825 listings) and stay in the
// tooltip; the sentences themselves are printed as text in the support detail below.
const CODEX_COL = {
  lvl: 'Level', req: 'Requires', xp: 'Gem XP', str: 'Str', dex: 'Dex', int: 'Int',
  mana: 'Mana', cost_reservation_multiplier: 'Reservation multiplier',
  aspd: 'Speed', cast_time: 'Cast time', cooldown: 'Cooldown', dur: 'Duration',
  radius: 'Radius', baseradius: 'Radius', base_radius: 'Radius', effectiveness: 'Effect %',
  damagepct: 'Damage %', base_damage: 'Base damage', dmglo: 'Damage min', dmghi: 'Damage max',
  dmgLo: 'Damage min', dmgHi: 'Damage max', crit_chance: 'Crit %', fires_projectiles: 'Projectiles',
  souls_per_use: 'Souls per use', soul_gain_prevention: 'Soul gain prevention'
};
// Two columns that are not a number to print: quality_col names another column the gem's quality
// line reads, quality_desc is the official sentence itself. They stay out of the per-level grid,
// and tools/test-codex.mjs asserts a plumbing column never holds a number, so a refresh that turns
// one into real data has to give it a printed name above instead of hiding it.
const CODEX_PLUMBING = new Set(['quality_col', 'quality_desc']);
// Gear shelves of the Codex: one shelf per equipment slot. A weapon's item class is on its own row
// of the official table (a Claw, a Bow, a Two Hand Sword), so this shelf is named for the slot, not
// for one class - it holds all 352 bases, and each row carries its class and Required Level.
const CODEX_GEAR = [
  ['weapon', 'Weapons', '⚔'], ['helmet', 'Helmets', '♛'], ['body', 'Body armour', '♜'],
  ['gloves', 'Gloves', '✋'], ['boots', 'Boots', '♟'], ['ring', 'Rings', '◈'], ['amulet', 'Amulets', '◇']
];

let codexPath = '', codexQuery = '', codexOpen = '', codexShown = CODEX_PAGE;
const codexCache = new Map();
// codexOpen is the ENTRY the screen is on, not a row expanded inside the list: on a shelf path it
// replaces the list with that entry's own page. The hover preview keeps its own anchor state, in the
// shape the passive and Atlas tooltips already use.
// `var`, not `let`: this file injects AFTER ui.js, and ui.js hides every open preview from update(),
// which runs while its own boot code executes. A hoisted function declaration may reach these, a
// temporal-dead-zone binding would throw and take the whole screen down with it.
var codexTooltipAnchor = null, codexTooltipDismiss;

const codexBadge = (text, tone = '') => `<span class="codexBadge${tone ? ' ' + tone : ''}">${text}</span>`;
const codexNotice = text => `<p class="notice">${text}</p>`;

// A row: id, printed name, one line of facts, an optional badge, the words search reads, and a
// detail() that writes the panel. detail is a function so 825 gems do not each build a table.
const codexRow = (id, name, meta, detail, extra = {}) =>
  ({ id, name, meta: meta || '', detail, badge: extra.badge || '', tags: (extra.tags || []).join(' '), icon: extra.icon || '' });

// --- sections -------------------------------------------------------------------------------
// Each leaf names its rows builder. Rows are cached per leaf: every table here is fixed for the
// session, and 825 gems are not rebuilt for every keystroke.
const CODEX_SECTIONS = [
  { id: 'gems', label: 'Gems', symbol: '◈', blurb: 'Skill gems, the supports that modify them, quality and levelling.', subs: [
    { id: 'skill', label: 'Skill gems', symbol: '⚔', rows: codexSkillGems },
    { id: 'support', label: 'Support gems', symbol: '✦', rows: codexSupportGems },
    { id: 'quality', label: 'Gem quality', symbol: '✥', rows: codexQualityGems },
    { id: 'levelling', label: 'Gem levelling', symbol: '↻', rows: codexLevelingGems }
  ] },
  { id: 'gear', label: 'Weapons & Armour', symbol: '⚔', blurb: 'Every base by item class, and the modifier families that roll on them.', subs:
    CODEX_GEAR.map(([slot, label, symbol]) => ({ id: slot, label, symbol, rows: () => codexBaseRows(slot) }))
    .concat([{ id: 'affixes', label: 'Modifier families', symbol: '✚', rows: codexAffixRows }]) },
  { id: 'currency', label: 'Currency', symbol: '◉', blurb: 'What each stack in the stash tab does in this build.', subs: [
    { id: 'orbs', label: 'Orbs & fragments', symbol: '✦', rows: () => codexCurrencyRows('orb') },
    { id: 'essences', label: 'Essences', symbol: '◆', rows: () => codexCurrencyRows('essence') },
    { id: 'fossils', label: 'Fossils & Resonators', symbol: '❂', rows: () => codexCurrencyRows('fossil') },
    { id: 'scarabs', label: 'Scarabs', symbol: '⛨', rows: () => codexCurrencyRows('scarab') }
  ] },
  { id: 'maps', label: 'Maps', symbol: '⌖', blurb: 'The Map Device: tiers, the modifiers a Map can carry, and what clears it.', subs: [
    { id: 'tiers', label: 'Map tiers', symbol: '⌖', rows: codexMapRows },
    { id: 'mods', label: 'Map modifiers', symbol: '✚', rows: codexMapModRows },
    { id: 'device', label: 'Device cost', symbol: '⚒', rows: codexDeviceRows }
  ] },
  { id: 'bosses', label: 'Bosses', symbol: '♜', blurb: 'Unique fights, what invites them and what they drop.', subs: [
    { id: 'unique', label: 'Unique bosses', symbol: '♜', rows: codexBossRows }
  ] },
  { id: 'campaign', label: 'Campaign', symbol: '?', blurb: 'The ten acts, their regions and towns.', subs: [
    { id: 'acts', label: 'Acts', symbol: '?', rows: codexActRows }
  ] },
  { id: 'crafting', label: 'Crafting', symbol: '⚒', blurb: 'Every recipe this build can run, with its cost.', subs:
    RECIPE_GROUPS.map((group, i) => ({ id: 'g' + i, label: group, symbol: '⚒', rows: () => codexRecipeRows(group) })) },
  { id: 'passives', label: 'Passives', symbol: '✧', blurb: 'The passive board, the classes, and the stat lines this build applies.', subs: [
    { id: 'classes', label: 'Classes', symbol: '◉', rows: codexClassRows },
    { id: 'stats', label: 'Applied stats', symbol: '✚', rows: codexPassiveStatRows }
  ] },
  { id: 'atlas', label: 'Atlas', symbol: '⌖', blurb: 'The Atlas board and the effects this build changes your Maps with.', subs: [
    { id: 'effects', label: 'Applied effects', symbol: '✚', rows: codexAtlasEffectRows },
    { id: 'nodes', label: 'Atlas nodes', symbol: '⌖', rows: codexAtlasNodeRows }
  ] },
  { id: 'character', label: 'Character', symbol: '◉', blurb: 'Level curve and the skills a character starts with.', subs: [
    { id: 'levels', label: 'Level curve', symbol: '↻', rows: codexLevelRows },
    { id: 'skills', label: 'Combat skills', symbol: '⚔', rows: codexSkillTableRows }
  ] }
];

const codexSection = id => CODEX_SECTIONS.find(s => s.id === id);
const codexLeaf = (section, sub) => (codexSection(section)?.subs || []).find(s => s.id === sub);
// Rows of a leaf, built once per session.
function codexLeafRows(section, sub) {
  const leaf = codexLeaf(section, sub);
  if (!leaf) return [];
  const key = section + '/' + sub;
  if (!codexCache.has(key)) codexCache.set(key, leaf.rows());
  return codexCache.get(key);
}
function codexLeafCount(section, sub) { return codexLeafRows(section, sub).length; }
// Every leaf in order, so the counts on the section cards and a global search never miss one.
function codexLeaves(section) {
  return (section ? [codexSection(section)] : CODEX_SECTIONS).flatMap(s => s.subs.map(sub => ({ section: s, sub })));
}

// --- gems -----------------------------------------------------------------------------------
// `l` in the reference table is PoEDB's own Level column, and for an exceptional support that is the
// CHARACTER level it asks for (Bonespire Support: 72) rather than a gem level below its cap of 15.
// makeGem clamps it, so a fresh drop sits at min(l, mx); that is the number the page may print.
const codexGemStart = d => Math.min(d.l, d.mx);
function codexGemRow(slug, kind) {
  const d = GEM_DATA[slug];
  const need = gemRequirements(slug, d.l);
  const wants = gemRequirementText(need);
  const quality = GEM_QUALITY[slug] || [];
  return codexRow(slug, d.n, 'Level ' + codexGemStart(d) + ' of ' + d.mx + ' · ' + (d.c === 'X' ? 'Colourless' : GEM_SOCKET_NAMES[d.c] || d.c)
    + (wants ? ' · wants ' + wants : '') + ' · ' + d.t.join(', '), () => codexGemDetail(slug), {
    tags: d.t,
    icon: gemIcon(slug),
    // A badge here means "this build cannot use it", the same promise as every other shelf. A
    // support with no rule sentence still runs in the engine and still prints its numbers below,
    // so it is not badged: the panel says what is missing in words instead.
    badge: kind === 'quality' && !quality.some(gemQualityLive) ? 'Printed, not applied' : ''
  });
}
function codexSkillGems() { return Object.keys(GEM_DATA).filter(s => !gemIsSupport(s)).map(s => codexGemRow(s, 'skill')); }
function codexSupportGems() { return Object.keys(GEM_DATA).filter(gemIsSupport).map(s => codexGemRow(s, 'support')); }
// Quality: one row per gem that has an official "Additional Effects From Quality" block. The
// badge is the shipped test itself (gemQualityLive), so the page cannot claim more than the model.
function codexQualityGems() {
  return Object.keys(GEM_QUALITY).filter(s => GEM_DATA[s]).map(s => codexGemRow(s, 'quality'));
}
// Levelling: a gem that can gain levels at all, i.e. an official Experience column with a step in
// it. gemXpTable reads the same column the levelling code does.
function codexLevelingGems() {
  return Object.keys(GEM_DATA).filter(s => gemXpCeiling(s) > codexGemStart(GEM_DATA[s])).map(s => {
    const d = GEM_DATA[s], table = gemXpTable(s);
    return codexRow(s, d.n, 'Level ' + codexGemStart(d) + ' to ' + gemXpCeiling(s) + ' · '
      + fmt(table.totals[gemXpCeiling(s)] || 0) + ' XP total',
      () => codexGemDetail(s), { tags: d.t, icon: gemIcon(s) });
  });
}
function codexGemDetail(slug) {
  const d = GEM_DATA[slug];
  const desc = gemDescription(slug);
  const need = gemRequirements(slug, d.l);
  // Only the columns with a printed name go in the table; a listing's other columns are the
  // numbers inside its own sentences, and those are printed as sentences above. Two columns can
  // share one printed heading (dmglo and dmgLo are both "Damage min"), so a heading is used once.
  const cols = [], headings = new Set();
  for (const c of d.cols) {
    if (c === 'lvl' || CODEX_PLUMBING.has(c) || !CODEX_COL[c]) continue;
    if (headings.has(CODEX_COL[c])) continue;
    headings.add(CODEX_COL[c]);
    cols.push(c);
  }
  const levels = Math.min(d.mx, 40);
  const head = cols.map(c => `<th>${CODEX_COL[c]}</th>`).join('');
  const body = Array.from({ length: levels }, (_, i) => {
    const row = gemAt(slug, i + 1);
    return `<tr><td class="codexNum">${i + 1}</td>${cols.map(c => `<td class="codexNum">${row[c] == null ? '—' : row[c]}</td>`).join('')}</tr>`;
  }).join('');
  const quality = (GEM_QUALITY[slug] || []).map(row => {
    const ranges = row[1] || [];
    // A quality range spans 0% to 20% quality and the engine folds it the same way, so the sentence
    // is printed at +20%: the number a fully augmented gem reaches. Each @ takes the next range.
    let at = 0;
    const text = String(row[2]).replace(/@/g, () => {
      const value = Number((ranges[at++] || [])[1]);
      return Number.isFinite(value) ? String(value) : '@';
    });
    return `<li>${escapeHTML(text)} ${codexBadge(gemQualityLive(row) ? 'Applied by this build' : 'Printed, not applied', gemQualityLive(row) ? 'ok' : 'dim')}</li>`;
  }).join('');
  const sentences = ((GEM_SUPPORTS[slug] || {}).d || []).map(group => {
    let at = 0;
    const row = gemAt(slug, Math.min(d.mx, 20));
    return `<li>${String(group.t).replace(/@/g, () => {
      const value = Number(row[d.cols[group.v[at++]]]);
      return Number.isFinite(value) ? value : '—';
    })}</li>`;
  }).join('');
  const xp = gemXpTable(slug);
  return `${desc ? `<p class="codexLead">${desc}</p>` : ''}
  ${meter([['Requires', gemRequirementText(need) || 'nothing at Level ' + codexGemStart(d)],
    ['Gem levels', '1 to ' + d.mx], ['A fresh drop is Level', codexGemStart(d)],
    ['Type', gemIsSupport(slug) ? 'Support gem' : 'Skill gem'], ['Tags', d.t.join(', ') || '—']])}
  ${sentences ? `<div class="sectionTitle">Official rules, at Level ${Math.min(d.mx, 20)}</div><ul class="codexList">${sentences}</ul>`
    // Some supports have no sentence block in the tables at all. They are still implemented, so
    // the panel names the gap in words rather than badge it as missing content.
    : gemIsSupport(slug) ? codexNotice('The tables carry no rule sentence for this support, so its effect is only the per-level listing below.') : ''}
  ${gemXpCeiling(slug) > codexGemStart(d) ? `<div class="sectionTitle">Levelling</div>${codexNotice('Levels ' + codexGemStart(d) + ' to ' + gemXpCeiling(slug) + ' · ' + fmt(xp.totals[gemXpCeiling(slug)] || 0) + ' experience in total.')}` : ''}
  ${quality ? `<div class="sectionTitle">Quality at +20%</div><ul class="codexList">${quality}</ul>` : ''}
  <details class="codexTable" open><summary>Per-level listing (${levels} levels${d.mx > levels ? ' of ' + d.mx : ''})</summary>
  <div class="codexScroll"><table class="codexGrid"><thead><tr><th>Level</th>${head}</tr></thead><tbody>${body}</tbody></table></div></details>`;
}

// --- gear -----------------------------------------------------------------------------------
function codexBaseRows(slot) {
  return SLOT[slot][2].map((name, i) => {
    const base = BASES[slot][i];
    // A weapon base publishes a Required Level and no item level, so the shelf says which of the
    // two it is looking at instead of calling every number the same thing.
    const gate = slot === 'weapon' ? 'Required Level ' + base.level : 'item Level ' + base.level;
    return codexRow(slot + ':' + i, name, baseClass(slot, i) + ' · ' + gate,
      () => codexBaseDetail(slot, i),
      // The family word is what the passive lines key off, and the official class is the shelf the
      // base sits on at poedb, so both are searchable tags here.
      { tags: [baseClass(slot, i), ...(slot === 'weapon' ? [WEAPON_BASES[i].cls] : []), SLOT[slot][0]] });
  });
}
function codexBaseDetail(slot, index) {
  const lines = baseProperties({ slot, base: index, rarity: 'normal' });
  return `${meter([['Item class', baseClass(slot, index)],
   ...(slot === 'weapon' ? [['Official class', WEAPON_BASES[index].cls],
     ['Hands', baseHand(slot, index) === 'two' ? 'Two Handed' : 'One Handed']] : []),
   ['Slot', SLOT[slot][0]],
   [slot === 'weapon' ? 'Required Level' : 'Base item Level', BASES[slot][index].level]])}
  <ul class="codexList">${lines.map(l => `<li>${l}</li>`).join('')}</ul>
  ${codexNotice('A drop rolls one of these bases and then the modifier families listed under Modifier Families, up to its rarity.')}`;
}
function codexAffixRows() {
  return Object.entries(AFFIX).map(([key, [label, position, value, kind]]) => codexRow('affix:' + key, label,
    (position === 'pre' ? 'Prefix' : 'Suffix') + ' · up to ' + (kind === 'tenths' ? value / 10 : value) + (kind === '%' ? '%' : ''),
    () => `${meter([['Family', key], ['Position', position === 'pre' ? 'Prefix' : 'Suffix'],
      ['Highest tier of this build', (kind === 'tenths' ? value / 10 : value) + (kind === '%' ? '%' : '')]])}
      <p class="codexLead">Rarity decides how many families an item drop can carry; the item's Level decides which tiers of a family can roll, and a Map drop rolls its own modifiers the same way.</p>`,
    { tags: [label, position === 'pre' ? 'prefix' : 'suffix'] }));
}

// --- currency -------------------------------------------------------------------------------
// Which kind a currency key is, from the shipped key names and the tables that consume them:
// the Codex shelves are derived, so a new stack lands on a shelf without hand-sorting.
function codexKind(key) {
  if (/^ess[A-Z]/.test(key)) return 'essence';
  if (/^(fossil|resonator)/.test(key)) return 'fossil';
  if (/^scarab/.test(key)) return 'scarab';
  return 'orb';
}
const codexScarabTier = Object.fromEntries(SCARABS.map(([key, tier, effect]) => [key, [tier, effect]]));
// The keys the Map Device itself spends, read from the shipped price rule: a magic Map an Orb of
// Transmutation, a rare Map an Orb of Alchemy, Map Quality one Compass per fifth point.
const codexDeviceKeys = [MAP_COST.normal, MAP_COST.magic, MAP_COST.rare, 'compass'].filter(Boolean);
function codexCurrencyRows(kind) {
  return Object.keys(CURRENCY).filter(key => codexKind(key) === kind).map(key => {
    const [name, icon] = CURRENCY[key];
    const uses = RECIPES.filter(r => Object.hasOwn(r.cost || {}, key));
    const invited = BOSSES.findIndex(b => b[2] === key);
    const scarab = codexScarabTier[key];
    const device = codexDeviceKeys.includes(key);
    return codexRow('cur:' + key, name, uses.length ? uses.map(r => r.name).join(' · ')
      : invited >= 0 ? 'Invites ' + BOSSES[invited][0] : scarab ? 'Tier ' + scarab[0] + ' Scarab · ' + scarab[1]
      : device ? 'Spent at the Map Device' : 'Held in the stash tab',
      () => `${meter([['Stack', name], ['Spent by', uses.length ? uses.length + ' recipe' + (uses.length === 1 ? '' : 's') : device ? 'the Map Device' : 'nothing yet']])}
      ${device ? '<ul class="codexList"><li>Paid to the Map Device: a magic Map costs an Orb of Transmutation, a rare Map an Orb of Alchemy, Map Quality one Compass per fifth point.</li></ul>' : ''}
      ${uses.length ? `<ul class="codexList">${uses.map(r => `<li><strong>${r.name}</strong> — ${r.desc}</li>`).join('')}</ul>` : ''}
      ${invited >= 0 ? `<ul class="codexList"><li>Spent to fight <strong>${BOSSES[invited][0]}</strong> (Tier ${BOSSES[invited][1]}).</li></ul>` : ''}
      ${scarab ? `<ul class="codexList"><li>Pinned to a Map commission for one run: <strong>${scarab[1]}</strong>.</li></ul>` : ''}
      ${uses.length || invited >= 0 || scarab || device ? '' : codexNotice('This build lets you hold it and spend nothing: the crafting recipe that would consume it is not implemented yet.')}`,
      { icon, badge: !uses.length && invited < 0 && !scarab && !device ? 'No use in this build yet' : '', tags: [name] });
  });
}

// --- maps -----------------------------------------------------------------------------------
function codexMapRows() {
  return MAPS.map((name, i) => codexRow('map:' + i, name, 'Tier ' + (i + 1) + ' · unlocked by clearing Tier ' + i,
    () => `${meter([['Tier', i + 1], ['Device cost', '1 Orb of Alchemy for a Rare Map'], ['Cleared', state.mapWins[i] ? state.mapWins[i] + ' run' + (state.mapWins[i] === 1 ? '' : 's') : 'not yet in this character']])}
    <ul class="codexList"><li>Commissioned from the Map Device; a magic Map costs an Orb of Transmutation, a rare Map an Orb of Alchemy.</li>
    <li>Atlas effect: ${pct(atlasTotals().mapSupply || 0)} chance this build has that Map already found, so the run costs no currency.</li>
    <li>Atlas effect: ${pct(atlasTotals().mapTierUp || 0)} chance a found Map is one tier higher, never above a tier you have cleared.</li></ul>`,
    { tags: [name, 'tier ' + (i + 1)] }));
}
function codexMapModRows() {
  return Object.entries(MAP_MODS).map(([key, [text]]) => codexRow('mapmod:' + key, text, 'Rolls on a magic or rare Map',
    () => `<p class="codexLead">${text}</p>${codexNotice('A magic Map rolls one or two of these, a rare Map four to six. Monster Life, Damage, Armour, Pack Size, extra Physical as Lightning, and Action Speed all reach the encounter.')}`,
    { tags: [text] }));
}
function codexDeviceRows() {
  const price = [['normal', 'Normal Map'], ['magic', 'Magic Map'], ['rare', 'Rare Map']].map(([rarity, label]) =>
    codexRow('cost:' + rarity, label, 'Device cost: ' + (MAP_COST[rarity] ? CURRENCY[MAP_COST[rarity]][0] : 'nothing'),
      () => `<p class="codexLead">${label}: ${rarity === 'normal' ? 'no modifiers and no currency' : rarity === 'magic' ? 'one or two Map modifiers' : 'four to six Map modifiers'}.</p>
      <ul class="codexList"><li>Map Quality is paid for in Compasses, one per fifth point.</li>
      <li>A pinned Scarab costs one of itself and lasts one run.</li>
      <li>Allocated Atlas points add Strongboxes, Shrines, Imprisoned Monsters and Sacred Flora to the Map instead of charging currency.</li></ul>`,
      { tags: [label, rarity] }));
  return price;
}
function codexBossRows() {
  return BOSSES.map(([name, tier, invitation, hp, damage, reward], i) => codexRow('boss:' + i, name,
    'Tier ' + tier + ' · ' + fmt(hp) + ' Life · ' + fmt(damage) + ' Monster Damage',
    () => `${meter([['Tier', tier], ['Life', fmt(hp)], ['Monster Damage', fmt(damage)], ['Requires', CURRENCY[invitation][0]]])}
    <ul class="codexList"><li>The invitation is spent to open the fight; clearing the Map tier above is what unlocks it.</li>
    <li>Reward: <strong>${reward}</strong>.</li></ul>`,
    { tags: [name, CURRENCY[invitation][0]] }));
}

// --- campaign -------------------------------------------------------------------------------
// CAMPAIGN is normalised when it loads: every stage becomes {area, level, kind, objective,
// required} and act.name is already "Act I". The Codex prints that, and says which stages the
// main path has to walk versus the optional ones it can skip.
function codexActRows() {
  return CAMPAIGN.map((act, i) => codexRow('act:' + i, act.name,
    act.region + ' · ' + act.town + ' · ' + act.chain.length + ' required of ' + act.stages.length + ' stages',
    () => `${meter([['Region', act.region], ['Town', act.town], ['Stages on the main path', act.chain.length],
      ['Optional stages', act.stages.length - act.chain.length]])}
    <ul class="codexList">${act.stages.map(stage => `<li><strong>${stage.step + 1}. ${stage.area}</strong> · Level ${stage.level}${stage.required ? '' : ' · optional'}${stage.objective ? ' — ' + stage.objective : ''}</li>`).join('')}</ul>
    ${codexNotice('A side area, a Bandit choice or a quest claim is optional: the chain that unlocks the next Act does not count it.')}`,
    { tags: [act.region, act.town, act.name] }));
}

// --- crafting -------------------------------------------------------------------------------
function codexRecipeRows(group) {
  return RECIPES.filter(r => r.group === group).map(r => {
    const cost = Object.entries(r.cost || {}).map(([key, n]) => `${n}× ${CURRENCY[key] ? CURRENCY[key][0] : key}`).join(' · ');
    return codexRow('rec:' + r.name, r.name, cost || 'no cost', () => `<p class="codexLead">${r.desc}</p>
      ${meter([['Group', r.group], ['Cost', cost || 'nothing'], ['Applies to', r.target === 'regular' ? 'a normal, magic or rare item' : r.target]])}`,
      { tags: [r.name, group] });
  });
}

// --- passives -------------------------------------------------------------------------------
// PASSIVE_CLASSES spreads the published class attributes (str/dex/int) and adds the colour the
// board is drawn in; PASSIVE_STARTS maps that class to its start node on PASSIVE_NODES.
function codexClassRows() {
  return Object.entries(PASSIVE_CLASSES).map(([key, cls]) => {
    const start = PASSIVE_NODES[PASSIVE_STARTS[key]];
    return codexRow('class:' + key, cls.name, `${cls.str} Str · ${cls.dex} Dex · ${cls.int} Int · starts at ${start ? start.name : 'the board'}`,
      () => `${meter([['Class', cls.name], ['Starting attributes', cls.str + ' Str, ' + cls.dex + ' Dex, ' + cls.int + ' Int'],
        ['Start node', start ? start.name : '—'], ['Side of the board', PASSIVE_REGION[cls.color] || '—']])}
      <p class="codexLead">Every class shares one passive board; the start node decides which side of it you grow from. Ascendancies are not part of this build.</p>`,
      { tags: [cls.name, PASSIVE_REGION[cls.color] || ''] });
  });
}
// The stat lines the passive engine actually applies: PASSIVE_STATS is the vocabulary every
// applied line is written in, so this list is the shipped rule, not a claim.
function codexPassiveStatRows() {
  return Object.entries(PASSIVE_STATS).map(([key, [text, percent]]) => {
    // The same printed prefix the character panel uses (passives.js): an attribute or a "to ..."
    // line reads as a gain, a percentage line carries the % after its number.
    const prefix = ['str', 'dex', 'int'].includes(key) || text.startsWith('to ') ? '+' : '';
    return codexRow('stat:' + key, prefix + text, (percent ? 'percentage' : 'flat') + ' line · key ' + key,
      () => `<p class="codexLead">A ${percent ? 'percentage' : 'flat'} line. The character panel prints one as its number followed by “${prefix}${text}”. A passive, notable or keystone that writes the key <strong>${key}</strong> changes the character through it.</p>`,
      { tags: [text, key] });
  });
}

// --- atlas ----------------------------------------------------------------------------------
function codexAtlasEffectRows() {
  return Object.entries(ATLAS_STATS).map(([key, [label]]) => {
    // The table writes a percentage key as "% Name": the leading % is the unit, not part of the
    // name, so the panel prints the name once and puts the unit with the number.
    const unit = label.trimStart().startsWith('%') ? '%' : '';
    const name = label.replace(/^%\s*/, '');
    return codexRow('atlasstat:' + key, name, key,
      () => `<p class="codexLead">${name}. Allocated Atlas lines add to this key; the number is folded when your Maps are built, never stored.</p>
      ${meter([['This character', fmt(atlasTotals()[key] || 0) + unit], ['Stat key', key]])}`,
      { tags: [name, key] });
  });
}
// One row per Atlas node KIND, with the honest count of nodes whose every line this build applies.
function codexAtlasNodeRows() {
  const counts = {};
  for (const node of Object.values(ATLAS_NODES)) counts[node.kind] = (counts[node.kind] || 0) + 1;
  return Object.entries(ATLAS_KIND).map(([kind, label]) => {
    const nodes = Object.values(ATLAS_NODES).filter(n => n.kind === kind);
    const live = nodes.filter(atlasImplemented).length;
    return codexRow('atlaskind:' + kind, label, (counts[kind] || 0) + ' nodes · ' + live + ' change everything they list',
      () => `${meter([['Nodes of this kind', counts[kind] || 0], ['Every line applied', live], ['Lines still ahead of the build', nodes.length - live]])}
      ${codexNotice('A node that lists a mechanic this build has no hook for is marked "Partly implemented" on the Atlas screen, and the missing line is printed there.')}`,
      { tags: [label, kind] });
  });
}

// --- character ------------------------------------------------------------------------------
function codexLevelRows() {
  return Array.from({ length: MAX_LEVEL }, (_, i) => codexRow('lvl:' + (i + 1), 'Level ' + (i + 1),
    i + 1 >= MAX_LEVEL ? 'level cap' : fmt(XP_TOTAL[i + 1] - XP_TOTAL[i]) + ' XP to the next level',
    () => `${meter([['Level', i + 1], ['Total XP to stand here', fmt(XP_TOTAL[i])],
      ['Next step', i + 1 >= MAX_LEVEL ? 'level cap' : fmt(XP_TOTAL[i + 1] - XP_TOTAL[i]) + ' XP']])}
      <p class="codexLead">The published experience table, the same one the run writes into your character.</p>`,
    { tags: ['level ' + (i + 1)] }));
}
function codexSkillTableRows() {
  return Object.entries(SKILLS).map(([key, [name, text]]) => codexRow('skill:' + key, name, text,
    () => `<p class="codexLead">${text}</p>${codexNotice('Skill gems carry the real numbers; this table is the base attack set a character swings through.')}`,
    { tags: [name, text] }));
}

// --- screen ---------------------------------------------------------------------------------
const codexMatch = (row, query) => (row.name + ' ' + row.meta + ' ' + row.tags).toLowerCase().includes(query);
function codexRowsOf(section, sub, query) {
  const rows = codexLeafRows(section, sub);
  return query ? rows.filter(row => codexMatch(row, query)) : rows;
}
function codexTab(label, symbol, count, action, value, active) {
  return `<button type="button" class="stashTab${active ? ' active' : ''}" data-action="${action}" data-value="${value}">
  <span aria-hidden="true">${symbol}</span><i class="tabLabel">${label}</i><i class="tabCount">${count}</i></button>`;
}
function codexSearchTools(){
  const [sectionId, subId] = codexPath.split('/');
  const section = codexSection(sectionId);
  // One shelf filters one shelf, so the button beside the box widens the same words instead of
  // throwing them away: shelf -> its section, section -> the whole Codex.
  const query = codexQuery.trim();
  if (!query) return '';
  return (section ? `<button type="button" class="textbtn" data-action="codex-search-all" data-value="${subId ? sectionId : ''}">Search ${subId ? 'all of ' + escapeHTML(section.label) : 'the whole Codex'}</button>` : '') +
    '<button type="button" class="textbtn" data-action="codex-clear">Clear search</button>';
}
// The buttons change with the query, so they sit in their own span: a keystroke repaints the list
// and that span, and never the input the caret is in.
function codexSearch(){
  return `<div class="codexSearch"><input class="codexInput" type="search" data-codex-search placeholder="Search every Codex entry" value="${escapeHTML(codexQuery)}" aria-label="Search the Codex"><span class="codexTools" id="codexTools">${codexSearchTools()}</span></div>`;
}
// Codex home: one card per section with the real counts behind it.
function codexHome() {
  if (codexQuery.trim()) return codexSearchResults('');
  return CODEX_SECTIONS.map(s => `<section class="panel">${panelTitle(s.label, s.symbol, `<span class="tag">${codexLeaves(s.id).reduce((n, l) => n + codexLeafCount(l.section.id, l.sub.id), 0)}</span>`)}
    <p class="summaryText">${s.blurb}</p>
    <div class="codexChips">${s.subs.map(sub => `<button type="button" class="codexChip" data-action="codex-path" data-value="${s.id}/${sub.id}">${sub.symbol} ${sub.label} <span class="codexCount">${codexLeafCount(s.id, sub.id)}</span></button>`).join('')}</div></section>`).join('');
}
// A search typed at the home or section level crosses the leaves and groups the hits by path, so
// the answer always names the shelf the entry lives on.
function codexSearchResults(sectionId) {
  const query = codexQuery.trim().toLowerCase();
  const leaves = codexLeaves(sectionId);
  let hits = 0;
  const panels = leaves.map(({ section, sub }) => {
    const rows = codexRowsOf(section.id, sub.id, query);
    if (!rows.length) return '';
    hits += rows.length;
    return `<section class="panel">${panelTitle(section.label + ' › ' + sub.label, sub.symbol, `<span class="tag">${rows.length}</span>`)}
    <div class="codexListRows">${rows.slice(0, 12).map(row => codexRowHtml(row, section.id + '/' + sub.id)).join('')}</div>
    ${rows.length > 12 ? codexNotice(rows.length - 12 + ' more on this shelf.') : ''}</section>`;
  }).join('');
  return codexNotice(hits ? hits + ' Codex entries match “' + codexQuery.trim() + '”.' : 'No Codex entry matches “' + codexQuery.trim() + '”.') + (panels || '');
}
function codexRowHtml(row, path) {
  // The caret points forward because the row is a way into a page, not a disclosure that opens in
  // place. data-codex-leaf is what a hover reads to find this row again in its own shelf.
  return `<button type="button" class="codexRow" data-action="codex-open" data-value="${row.id}" data-codex-leaf="${path}">
  ${row.icon ? `<img class="gemicon" src="${row.icon}" alt="">` : ''}
  <span><strong>${escapeHTML(row.name)}</strong><small>${escapeHTML(row.meta)}</small></span>
  ${row.badge ? codexBadge(row.badge, 'dim') : ''}<i class="codexCaret" aria-hidden="true">›</i></button>`;
}
// A row is addressable by the shelf it was drawn from plus its own id, so the hover preview needs no
// second copy of the row data and cannot drift from the list.
const codexRowAt = (path, id) => {
  const [section, sub] = String(path || '').split('/');
  return codexLeafRows(section, sub).find(row => row.id === id) || null;
};
// The entry the screen is on: only a shelf path holds one, and a path change or a search drops it.
// A query the entry no longer matches drops it too, so the page never shows an entry the shelf its
// breadcrumb names would not list.
function codexEntryRow() {
  const [sectionId, subId] = codexPath.split('/');
  if (!codexOpen || !codexLeaf(sectionId, subId)) return null;
  return codexRowsOf(sectionId, subId, codexQuery.trim().toLowerCase()).find(row => row.id === codexOpen) || null;
}
// The preview and the page print the same body from row.detail(): a hover can never promise more than
// the click delivers, and the click never hides a fact the preview showed.
const codexPreviewHtml = (row, leaf) => `<div class="passiveTooltipKind">${escapeHTML(leaf ? leaf.label : 'Codex')}</div>
  <strong>${escapeHTML(row.name)}</strong>
  ${row.meta ? `<p class="codexPreviewMeta">${escapeHTML(row.meta)}</p>` : ''}
  ${row.detail()}
  <p class="codexPreviewHint">Click to open the full entry.</p>`;
// The test vm has no DOM: the tooltip only ever runs from a browser event, and every read of the
// element goes through here, so a headless render never reaches for one. A declaration, so ui.js can
// hide a preview from its boot-time update() even though this file injects after it.
function codexTooltipElement() {
  return typeof document === 'object' && document.getElementById ? document.getElementById('codexTooltip') : null;
}
function hideCodexTooltip() {
  clearTimeout(codexTooltipDismiss);
  if (codexTooltipAnchor) codexTooltipAnchor.removeAttribute('aria-describedby');
  codexTooltipAnchor = null;
  const tip = codexTooltipElement();
  if (tip) tip.hidden = true;
}
function queueCodexTooltipDismiss() {
  clearTimeout(codexTooltipDismiss);
  codexTooltipDismiss = setTimeout(hideCodexTooltip, 180);
}
function showCodexTooltip(anchor) {
  const tip = codexTooltipElement(), row = codexRowAt(anchor.dataset.codexLeaf, anchor.dataset.value);
  if (!tip || !row) return;
  hideCodexTooltip();
  const [sectionId, subId] = String(anchor.dataset.codexLeaf || '').split('/');
  tip.innerHTML = codexPreviewHtml(row, codexLeaf(sectionId, subId));
  tip.hidden = false;
  codexTooltipAnchor = anchor;
  anchor.setAttribute('aria-describedby', tip.id);
  // The same clamp the passive board uses: below the row when there is room, above it when there is
  // not, beside it when neither side fits, so a preview is never cut off by a screen edge.
  const box = anchor.getBoundingClientRect(), { width, height } = tip.getBoundingClientRect();
  const inset = 10, gap = 8;
  let left = box.left + (box.width - width) / 2;
  let top = box.bottom + gap;
  if (top + height > innerHeight - inset) {
    top = box.top - gap - height;
    if (top < inset) {
      top = box.top;
      left = box.right + gap + width <= innerWidth - inset ? box.right + gap : box.left - gap - width;
    }
  }
  tip.style.left = clamp(left, inset, Math.max(inset, innerWidth - width - inset)) + 'px';
  tip.style.top = clamp(top, inset, Math.max(inset, innerHeight - height - inset)) + 'px';
}
// The entry page: the shelf stays one click away in the breadcrumb and the back button, and the
// neighbours on the same shelf are here too, so reading 352 weapon bases is a walk down the shelf
// rather than a search per base.
function codexEntryPage(rows, row, leaf, section) {
  const at = rows.indexOf(row);
  const step = (offset, label) => {
    const other = rows[at + offset];
    return other ? `<button type="button" class="btn small codexStep" data-action="codex-open" data-value="${other.id}" data-codex-leaf="${codexPath}" title="${escapeHTML(label + ': ' + other.name)}">${escapeHTML(label)}<small>${escapeHTML(other.name)}</small></button>` : '';
  };
  return `<section class="panel codexDetail codexEntry">${panelTitle(row.name, leaf.symbol, row.badge ? codexBadge(row.badge, 'dim') : '')}
  ${row.meta ? `<p class="codexLead">${escapeHTML(row.meta)}</p>` : ''}
  ${row.detail()}
  <div class="buttonrow codexEntryNav">${step(-1, 'Previous entry')}<button type="button" class="btn small" data-action="codex-close">Back to ${escapeHTML(leaf.label)}</button>${step(1, 'Next entry')}</div>
  <p class="notice">${escapeHTML(section.label)} › ${escapeHTML(leaf.label)} · entry ${at + 1} of ${rows.length}${codexQuery.trim() ? ' matching “' + escapeHTML(codexQuery.trim()) + '”' : ''} on this shelf.</p></section>`;
}
// The screen: heading, breadcrumb and search stay put; everything below them is codexBody(), so a
// keystroke repaints only the list and the search box keeps the caret (the Atlas and passive
// searches work the same way).
function codexScreen() {
  const [sectionId] = codexPath.split('/');
  const section = codexSection(sectionId);
  const leaf = codexLeaf(sectionId, codexPath.split('/')[1]);
  const entry = codexEntryRow();
  const crumb = codexPath ? `<div class="codexCrumb"><button type="button" class="textbtn" data-action="codex-path" data-value="">Codex</button><span>›</span>${
    leaf ? `<button type="button" class="textbtn" data-action="codex-path" data-value="${section.id}">${section.label}</button><span>›</span>${
      entry ? `<button type="button" class="textbtn" data-action="codex-close">${leaf.label}</button><span>›</span>${escapeHTML(entry.name)}` : leaf.label}` : section.label}</div>` : '';
  return screenTitle(entry ? entry.name : leaf ? leaf.label : section ? section.label : 'Codex',
    entry ? `${section.label} › ${leaf.label} · one entry, read straight from the tables this build ships`
      : leaf ? section.label + ' · every entry read straight from the tables this build ships'
      : 'Everything this build ships, shelf by shelf: ' + codexLeaves('').reduce((n, l) => n + codexLeafCount(l.section.id, l.sub.id), 0) + ' entries. Content the tables carry but the engine cannot use yet is listed and badged, never hidden.')
    + crumb + codexSearch() + `<div id="codexBody">${codexBody()}</div>`;
}
function codexBody() {
  const [sectionId, subId] = codexPath.split('/');
  const section = codexSection(sectionId);
  if (!section) {
    return `<div class="stashTabs">${CODEX_SECTIONS.map(s => codexTab(s.label, s.symbol,
      codexLeaves(s.id).reduce((n, l) => n + codexLeafCount(l.section.id, l.sub.id), 0), 'codex-path', s.id, false)).join('')}</div>` + codexHome();
  }
  const leaf = codexLeaf(sectionId, subId);
  if (!leaf) {
    return `<div class="stashTabs">${section.subs.map(sub => codexTab(sub.label, sub.symbol,
      codexLeafCount(section.id, sub.id), 'codex-path', section.id + '/' + sub.id, false)).join('')}</div>`
      + (codexQuery.trim() ? codexSearchResults(section.id)
        : section.subs.map(sub => `<section class="panel">${panelTitle(sub.label, sub.symbol, `<span class="tag">${codexLeafCount(section.id, sub.id)}</span>`)}
        <div class="codexListRows">${codexLeafRows(section.id, sub.id).slice(0, 6).map(row => codexRowHtml(row, section.id + '/' + sub.id)).join('')}</div></section>`).join(''));
  }
  const rows = codexRowsOf(sectionId, subId, codexQuery.trim().toLowerCase());
  const opened = codexOpen ? rows.find(row => row.id === codexOpen) : null;
  // A clicked row IS the page now: the list is replaced rather than left above a panel, so the entry
  // the player asked for is what they are looking at, with its own name in the heading.
  if (opened) return codexEntryPage(rows, opened, leaf, section);
  return `<section class="panel">${panelTitle(leaf.label, leaf.symbol, `<span class="tag">${rows.length}</span>`)}
    ${rows.length > codexShown ? codexNotice('Showing the first ' + codexShown + ' of ' + rows.length + '.') : ''}
    <div class="codexListRows">${rows.slice(0, codexShown).map(row => codexRowHtml(row, codexPath)).join('') || codexNotice('Nothing on this shelf matches “' + codexQuery.trim() + '”.')}</div>
    ${rows.length > codexShown ? `<div class="buttonrow"><button type="button" class="btn small" data-action="codex-more">Show ${CODEX_PAGE} more</button></div>` : ''}</section>`;
}
function codexNavigate(path) { codexPath = path; codexOpen = ''; codexShown = CODEX_PAGE; codexQuery = ''; }
