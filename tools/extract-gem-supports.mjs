#!/usr/bin/env node
/**
 * Build src/gem-supports.js: what each support gem does to the skill gem linked with it.
 *
 * The numbers are already in src/gems-reference.js - a support page is one column per
 * effect sentence and one value per gem level. What was missing is the meaning of a
 * column: does it change the damage the skill deals, its mana cost, its speed, or some
 * state the game does not model? This tool answers that per column and writes
 *
 *   GEM_SUPPORTS[slug] = {
 *     k: { <column index>: "<kind>" },  // same index as that gem's cols array
 *     x: [ "<slug>", ... ],             // supports that may not run beside this one
 *     d: [ { t: "<sentence with @>", v: [<column index>, ...] } ]
 *   }
 *
 * `d` is the official wording, in page order: one entry per effect sentence of the
 * PoEDB level table, each '@' standing for the value of one of its columns (the flat
 * damage of an added-damage support is ONE sentence over two columns, so v has two).
 * The build screen substitutes the values at the support's level and prints every
 * sentence, applied or not - the player always sees what the gem says.
 *
 * Kind grammar (the engine side lives in src/engine.js supportEffects):
 *   more                       % more damage                     (multiplicative)
 *   inc                        % increased damage                (additive between incs)
 *   less                       % less damage                     (a penalty, applied)
 *   ...|tags=Attack,types=fire gate the line on the supported skill's tags / damage type
 *   added:T                    the gem's dmgLo/dmHi pair adds flat T damage
 *   speed|attacks|casts        attack or cast speed of the supported skill
 *   mana|less | mana|more      mana cost of the supported skill
 *   crit                       % to critical strike chance (flat percentage points)
 *   critmulti                  % to critical strike multiplier (points)
 *   level                      +# to the level of the supported skill gem (gated)
 *   quality                    +% to the quality of the supported skill gem
 *   cap                        only supports skills requiring level <= value
 *   convert|from=x|to=y        % of the skill's own damage of one type becomes another
 *   other                      no modelled effect; shown in full, never applied
 *
 * The law is the one the quality table already follows (docs/BACKLOG.md): model only the
 * state the engine tracks. A sentence gated on an ailment, an enemy state, a charge, a
 * proc chance, a distance, a trigger, a minion, a duration or a resource the game does
 * not simulate is "other" - its number is still printed on the build screen, it just
 * does not move DPS. A gate is enforced only when the official sentence itself states
 * it, exactly like the socket colour rule: "Supported Attack Skills" gates on the
 * Attack tag; the listing tags of a support gem are a picker hint, never a rule.
 *
 * Every rule is anchored on the WHOLE column name (punctuation and spaces removed, the
 * way src/engine.js matches gem columns) and carries its own guard: the middle and the
 * tail of the sentence are tested against STATE - words for state the model has none of
 * - so "deal @% more damage WITH ailments" and "increased attack speed PER momentum"
 * are never read as plain more/speed.
 *
 * The flat added damage is the one effect PoEDB gives as two unnamed columns (dmgLo /
 * dmgHi), so the page's own sentence decides its type and its gates: the header that
 * belongs to the pair is the one no named column claims, and its two level-1 numbers
 * must equal the pair's level-1 values. "Supported Skills have 4 to 6 added Cold
 * Damage" is cold damage added to the skill; "Deals 102 to 11540 Chaos Damage" is the
 * support's own separate blast (Hextoad) and is never folded into the skill.
 *
 * Usage:
 *   node tools/extract-gem-supports.mjs              # write src/gem-supports.js
 *   node tools/extract-gem-supports.mjs --census     # print kind -> sentence families
 *   node tools/extract-gem-supports.mjs --audit      # page/column mapping problems
 *   GEMS_CACHE=<dir> node tools/extract-gem-supports.mjs
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = process.env.GEM_SUPPORTS_OUTPUT || path.join(ROOT, 'src', 'gem-supports.js');
const TEMP = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode')
  : path.join(ROOT, '.cache');
const CACHE = process.env.GEMS_CACHE || path.join(TEMP, 'gems-cache');
const CENSUS = process.argv.includes('--census');
const AUDIT = process.argv.includes('--audit');

const context = vm.createContext({});
vm.runInContext(readFileSync(path.join(ROOT, 'src/gems-reference.js'), 'utf8'), context);
const gems = JSON.parse(vm.runInContext('JSON.stringify(GEM_DATA)', context));

// Bookkeeping columns, never an effect on the supported skill. The triggered_* /
// TriggeredSupport* columns name a sub-skill the support grants (Hextoad's toad blast),
// which the model has no way to cast, and *_count / *_chance / reservation_* are PoEDB
// plumbing for the same thing.
const SKIP = /^(lvl|req|str|dex|int|mis|x|mana|xp|weight|dur|radius|range|aspd|spd|cooldown|quality_col|quality_desc|act|quest|npc|character|desc|version|changes|source|ingredient|offer|charge_gen|cost_reservation_multiplier|cost_reservation_multiplier_summary|triggeredsupport|trigger_chance|totem_count|mine_count|max_count|count|mode|summons|reservation|reservation_type|reservation_override)$/i;

// Words for state the game does not model at all. Tested on the column name with
// punctuation REMOVED (like the rules), so no word boundaries exist and every word is
// chosen so it cannot occur inside an uninvolved word: "per(?!cent)" gates "per
// momentum" without firing inside "percent"; "if" is left out entirely because it lives
// inside "modification"; "for" likewise because it lives inside "transform".
const STATE = /(with|against|when|while|per(?!cent)|foreach|each|hits?|blasts?|blows?|minion|ailments?|bleed|bleeding|ignite|ignited|shock|shocked|shocking|chill|chilled|chilling|freeze|frozen|poison|poisoned|scorch|scorched|wither|withered|burn|burning|corrupted|enem(y|ies)|targets?|monsters?|corpses|closest|closer|further|distance|metres|angle|position|lowlife|fulllife|online|charged|charges|charge|reoccur|boosted|exert|exerted|ruthless|stages|intensity|momentum|trauma|fortification|rage|lifetap|inspiration|unsealed|(?<!re|t)ward|valour|secondform|mirror|echo|chain|fork|pierce|explosion|shockwave|aftershock|spikes?|consecrated|runes|wolfrider|ballista|duration|cooldown|reservation|penetrat|resist|radius|areaofeffect|size|width|frequency|accuracy|dodge|suppress|overtime|leech|recover|regenerat|consume|costtype|experience|socket|colour|corrupt|trigger|caston|castwhen|causes|creates|summon|additional|repeat|wakened|fury|adrenaline|effectof|minimum|maximum|double)/;

// The active gem tags the engine can test (measured over GEM_DATA), so a gate is only
// ever written in words build() can check. Trap, Mine and Totem are real listing tags
// too, so their supports gate honestly instead of silently boosting everything.
const TAG_WORDS = [
  ['attacks', 'Attack'], ['attack', 'Attack'], ['spells', 'Spell'], ['spell', 'Spell'],
  ['projectiles', 'Projectile'], ['projectile', 'Projectile'], ['melee', 'Melee'], ['area', 'AoE'],
  ['aura', 'Aura'], ['curse', 'Curse'], ['hexes', 'Curse'], ['hex', 'Curse'],
  ['warcry', 'Warcry'], ['vaal', 'Vaal'], ['bow', 'Bow'], ['channelling', 'Channelling'],
  ['traps', 'Trap'], ['trap', 'Trap'], ['mines', 'Mine'], ['mine', 'Mine'],
  ['totems', 'Totem'], ['totem', 'Totem'], ['mark', 'Mark'], ['brand', 'Brand'],
  ['minions', 'Minion'], ['minion', 'Minion'], ['strikes', 'Strike'], ['strike', 'Strike']
];
const TYPE_WORDS = ['physical', 'fire', 'cold', 'lightning', 'chaos'];

// Gate words straight out of a sentence fragment: tags the skill must carry (tags=),
// damage types it must deal (types=). A gate the engine cannot test must never silently
// change damage, so only these tags and the five real damage types are ever emitted.
function gates(frag) {
  const name = String(frag || '');
  const tags = [], types = [];
  for (const [word, tag] of TAG_WORDS) if (name.includes(word) && !tags.includes(tag)) tags.push(tag);
  for (const type of TYPE_WORDS) if (name.includes(type) && !types.includes(type)) types.push(type);
  if (name.includes('elemental')) types.push('fire', 'cold', 'lightning');
  // "Trap AND Mine damage" means either category (a union of two gates); words written
  // next to each other ("Projectile Attack") must carry both. The engine reads + as AND
  // and / as OR, so the sentence's own conjunction decides which one is emitted. No gate
  // word in this data contains "and" inside it, so a plain "and" is the union sign.
  const join = /and/.test(name) ? '/' : '+';
  const parts = [];
  if (tags.length) parts.push('tags=' + tags.join(join));
  if (types.length) parts.push('types=' + types.join(join));
  return parts;
}

function withGates(kind, frag) {
  const parts = gates(frag);
  return parts.length ? kind + '|' + parts.join(',') : kind;
}

// A damage/crit/speed line is applied only when its middle and tail name nothing STATE
// forbids: every official tail ("with Ailments", "per Inspiration Charge", ...) is a
// condition the game has none of. The prefix of a "Supported X Skills deal..." sentence
// names who deals the damage, so it carries a gate the same way the middle does.
function clean(span) {
  return !span || !STATE.test(span);
}

// Ordered rules; first match wins. m names the capture groups in the pattern.
const RULES = [
  // The supported gem itself.
  [/^tolevelofsupported([a-z]*)skillgems$/, m => withGates('level', m[1])],
  [/^percenttoqualityofsupportedskillgems$/, () => 'quality'],
  [/^thisgemcanonlysupportskillgemsrequiringlevelorlower$/, () => 'cap'],
  // Mana cost of the supported skill.
  [/^(.*)percentlessmanacost(.*)$/, m => clean(m[1] + m[2]) ? 'mana|less' : 'other'],
  [/^(.*)percentmoremanacost(.*)$/, m => clean(m[1] + m[2]) ? 'mana|more' : 'other'],
  [/^(.*)percentreducedmanacost(.*)$/, m => clean(m[1] + m[2]) ? 'mana|less' : 'other'],
  [/^(.*)percentincreasedmanacost(.*)$/, m => clean(m[1] + m[2]) ? 'mana|more' : 'other'],
  // Critical strikes: chance is flat percentage points, multiplier is points.
  [/^(.*)toaveragecriticalstrikechance(.*)$/, m => clean(m[1] + m[2]) ? 'crit' : 'other'],
  [/^(.*)tocriticalstrikechance(.*)$/, m => clean(m[1] + m[2]) ? 'crit' : 'other'],
  [/^(.*)criticalstrikemultiplier(.*)$/, m => clean(m[1] + m[2]) ? 'critmulti' : 'other'],
  [/^(.*)criticalstrikedamage(.*)$/, m => clean(m[1] + m[2]) ? 'critmulti' : 'other'],
  // Speed of the supported skill. "more Melee Attack Speed" and "more Spell Cast Speed"
  // name a gate between the amount and the speed, so the middle is a gate, not a
  // condition; the kind still says which speed moves.
  [/^(.*)percent(more|increased)(.*)attackspeed(.*)$/, m =>
    clean(m[1] + ' ' + m[3] + ' ' + m[4]) ? withGates('speed|attacks', m[1] + ' ' + m[3]) : 'other'],
  [/^(.*)percent(more|increased)(.*)castspeed(.*)$/, m =>
    clean(m[1] + ' ' + m[3] + ' ' + m[4]) ? withGates('speed|casts', m[1] + ' ' + m[3]) : 'other'],
  // Damage conversion between two real types.
  [/^(.*)percentof(physical|fire|cold|lightning|chaos)damageconvertedto(physical|fire|cold|lightning|chaos)damage(.*)$/,
    m => clean(m[1] + m[4]) ? 'convert|from=' + m[2] + '|to=' + m[3] : 'other'],
  // Damage. The prefix may say who deals it (supported attacks / traps / totems), the
  // middle names a gate, the tail is a condition. Minion lines never apply - no minions
  // are modelled - and a prefix naming modelled state (triggered, chained) is display too.
  [/^(supported[a-z]*|minions[a-z]*)(?:skills)?dealpercent(more|less|increased)(.*)damage(.*)$/, m => {
    if (/minion/.test(m[1]) || !clean(m[1] + ' ' + m[3] + ' ' + m[4])) return 'other';
    const word = m[2] === 'increased' ? 'inc' : m[2];
    return withGates(word, m[1] + ' ' + m[3]);
  }],
  [/^(.*)havepercent(more|less|increased)(.*)damage(.*)$/, m => {
    if (/minion/.test(m[1]) || !clean(m[1] + ' ' + m[3] + ' ' + m[4])) return 'other';
    const word = m[2] === 'increased' ? 'inc' : m[2];
    return withGates(word, m[1] + ' ' + m[3]);
  }],
  // Added flat damage written as a sentence column instead of a dmgLo/dmHi pair.
  [/^(.*)(?:skills?|attacks|spells)havetoadded(physical|fire|cold|lightning|chaos)damage(.*)$/, m =>
    clean(m[1] + m[3]) ? withGates('added:' + m[2], m[1]) : 'other']
];

function typeOf(part) {
  const name = String(part || '');
  for (const type of TYPE_WORDS) if (name.includes(type)) return type;
  return null;
}

function kindFor(col) {
  const name = col.replace(/[^a-z0-9]/g, '');
  for (const [pattern, make] of RULES) {
    const hit = pattern.exec(name);
    if (!hit) continue;
    const kind = make({ ...hit, 0: hit[0], 1: hit[1], 2: hit[2], 3: hit[3], 4: hit[4] });
    if (typeof kind === 'string' && kind) return kind;
  }
  return 'other';
}

// Awakened, Greater and the base gem are one support written at three tiers: a skill may
// only take one of them. Derived from the slug, how the game names them, never from tags.
const TIERS = ['awakened', 'greater'];
function family(slug) {
  for (const tier of TIERS) if (slug.startsWith(tier + '-')) return slug.slice(tier.length + 1);
  return slug;
}

const decode = raw => String(raw).replace(/<span class="ndash">—<\/span>/g, '—')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&rsquo;/g, '’').replace(/&hellip;/g, '…')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/<[^>]+>/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim();

// The header row of the "Level Effect" table: one cell per column of the gem's data,
// spelled as the official sentence with the level-1 value in it. PoEDB renders the
// damage range of an added-damage support as one header over the two dmgLo/dmHi
// columns, so that header is the one no named column claims.
function levelHeaders(html) {
  for (const block of html.matchAll(/<thead><tr>([\s\S]*?)<\/tr>\s*<\/thead>/g)) {
    const cells = [...block[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map(cell => decode(cell[1]));
    if (cells[0] !== 'Level') continue;
    return cells;
  }
  return null;
}

// Column names spell the numbers out: PoEDB's "deal 20% less Damage" is the column
// supported_skills_deal_percent_less_damage, and a value that grows with the gem level
// is written "#%". So a sentence is compared by writing its numbers the same way.
const norm = text => String(text).toLowerCase()
  .replace(/%/g, 'percent')
  .replace(/[#\d.]+/g, '')
  .replace(/[^a-z]/g, '');
const numbers = text => (String(text).match(/[#]|\d+(?:\.\d+)?/g) || [])
  .map(token => (token === '#' ? null : Number(token)));

// One sentence and the columns whose values sit in it. PoEDB writes the value of a
// growing column as "#" or as its level-1 number, and a literal number ("up to 1
// additional Trap") stays put, so the placeholders are found by VALUE: every token that
// equals one of the expected values claims it (a "#" claims any value still unclaimed),
// and the claim ORDER follows the sentence, because the page does not always write the
// numbers in column order ("gain Swiftness for 1.5 seconds" at "reach 3 Momentum").
// A value with no token in its own sentence is reported as left over: the page shows it
// but the number cannot be read out of the text, so it stays display-only.
function fill(sentence, values) {
  const taken = values.map(() => false);
  const order = [];
  const text = String(sentence).replace(/#|\d+(?:\.\d+)?/g, token => {
    const real = values.findIndex((value, i) => !taken[i] && value !== null && value !== undefined
      && (token === '#' || Number(value) === Number(token)));
    // A bare "#" is the page writing this column's own number, even where the level-1 row
    // is blank (bloodthirst-support's "Supported Attacks deal #% more Damage" starts blank
    // and grows), so a blank column still claims its placeholder and the engine simply
    // finds nothing to apply at that level.
    const at = real === -1 && token === '#'
      ? values.findIndex((value, i) => !taken[i])
      : real;
    if (at === -1) return token;
    taken[at] = true;
    order.push(at);
    return '@';
  });
  return { text, order, left: taken.map((used, i) => (used ? -1 : i)).filter(i => i >= 0) };
}

// Maps a gem's effect columns onto the official sentences of its page. Returns
// [{ index, col, sentence }] in column order, and the display entries
// [{ t, v }] in page order - sentence is null for a column the page never names.
// A column the page never names is a silent display-only column when it is one half of
// a damage range nobody named; every other case is a problem worth reading.
function sentencesFor(gem, headers, problems, silent, slug) {
  const cells = gem.cols.map((col, index) => ({ col, key: norm(col), index }))
    .filter(cell => !SKIP.test(cell.col));
  const heads = (headers ? headers.slice(1) : []).map(text => ({ text, key: norm(text) }));
  const byColKey = new Map();
  for (const cell of cells) {
    if (!byColKey.has(cell.key)) byColKey.set(cell.key, []);
    byColKey.get(cell.key).push(cell);
  }
  const byHeadKey = new Map();
  heads.forEach((head, at) => {
    if (!byHeadKey.has(head.key)) byHeadKey.set(head.key, []);
    byHeadKey.get(head.key).push(at);
  });

  const sentence = new Map(); // column index -> sentence
  const spareHeads = [];
  for (const [key, group] of byColKey) {
    const found = byHeadKey.get(key) || [];
    if (found.length === group.length && found.length) {
      group.forEach((cell, i) => sentence.set(cell.index, found[i]));
    } else if (found.length === 1) {
      // One header over several columns: the flat damage of an added-damage support, or
      // a sentence PoEDB split across two columns ("up to a Maximum of @%").
      for (const cell of group) sentence.set(cell.index, found[0]);
    } else {
      spareHeads.push(...found);
      if (found.length) problems.push(slug + ': ' + found.length + ' headers for ' + group.length + ' columns of ' + group[0].col);
    }
  }
  // Headers no column name claimed at all: the flat damage of an added-damage support
  // ("Supported Skills have 4 to 6 added Cold Damage" over its dmgLo / dmgHi pair).
  for (const [key, found] of byHeadKey) if (!byColKey.has(key)) spareHeads.push(...found);

  // Those pairs have no column name (dmgLo / dmgHi, or ColdDmgLo for a type-named one),
  // so their sentence is picked out of the spare headers by matching numbers to values.
  // A support page can carry several ranges (the gem's own copied damage, an added type,
  // a buff's damage), and two of them often read the same at level 1, so the column name
  // decides: a column written ColdDmgLo belongs to the header that names Cold Damage, and
  // a column written dmgLo to a header that names no damage type at all.
  const unnamed = cells.filter(cell => /dmg(?:lo|hi)$/.test(cell.key) && !sentence.has(cell.index));
  const qualifies = (cell, key) => {
    const stem = cell.key.replace(/dmg(?:lo|hi)$/, '');
    for (const type of TYPE_WORDS) if (stem.includes(type) !== key.includes(type)) return false;
    const extra = stem.replace(new RegExp(TYPE_WORDS.join('|'), 'g'), '');
    return !extra || key.includes(extra);
  };
  const usedSpare = new Set();
  for (let at = 0; at + 1 < unnamed.length; at += 2) {
    const pair = unnamed.slice(at, at + 2);
    const values = pair.map(cell => (gem.rows[0] || [])[cell.index]);
    const pick = spareHeads.find(at2 => {
      if (usedSpare.has(at2)) return false;
      const nums = numbers(heads[at2].text);
      return nums.length === 2 && nums[0] === values[0] && nums[1] === values[1]
        && qualifies(pair[0], heads[at2].key) && qualifies(pair[1], heads[at2].key);
    });
    if (pick === undefined) { silent.push(slug + ': range ' + pair.map(c => c.col).join('/') + ' named by no header'); continue; }
    usedSpare.add(pick);
  for (const cell of pair) sentence.set(cell.index, pick);
  }

  // Display groups in page order: one entry per header cell, with every column whose
  // value sits in it (a damage range has two).
  const rows = cells.map(cell => ({ index: cell.index, col: cell.col, at: sentence.get(cell.index) }));
  for (const row of rows) if (row.at === undefined) {
    const half = /dmg(?:lo|hi)$/.test(norm(row.col));
    (half ? silent : problems).push(slug + ': no sentence for column ' + row.col);
  }
  const groups = heads.map((head, at) => ({
    sentence: head.text,
    v: rows.filter(row => row.at === at).map(row => row.index)
  })).filter(group => group.v.length);
  return { rows, groups };
}

const supports = Object.entries(gems).filter(([, gem]) => (gem.t || []).includes('Support'));
const byFamily = new Map();
for (const [slug] of supports) {
  const key = family(slug);
  if (!byFamily.has(key)) byFamily.set(key, []);
  byFamily.get(key).push(slug);
}

const table = {};
const census = new Map();
const families = new Map();
const problems = [];
const silent = [];
let missingPages = 0;
for (const [slug, gem] of supports) {
  const file = path.join(CACHE, slug + '.html');
  const headers = existsSync(file) ? levelHeaders(readFileSync(file, 'utf8')) : null;
  if (!headers) { missingPages++; problems.push(slug + ': no level table in the cache'); }
  const { rows, groups } = sentencesFor(gem, headers, problems, silent, slug);
  const cells = (headers ? headers.slice(1) : []);

  // Display first, rules after: a column only counts as APPLIED when its own sentence
  // carries its number, so a value the page writes somewhere else - a sub-skill's own
  // "250%" under the name TriggeredSupportPyre, a chance written as the bare "%" of a
  // sentence, a damage range no header names - stays display-only and can never be read
  // as damage. The sentence is still shown as the page writes it.
  const display = [];
  const applied = new Set();
  for (const group of groups) {
    const values = group.v.map(index => (gem.rows[0] || [])[index]);
    const made = fill(group.sentence, values);
    const columns = made.order.map(at => group.v[at]);
    columns.forEach(index => applied.add(index));
    for (const at of made.left) {
      silent.push(slug + ': value ' + values[at] + ' outside its sentence: ' + group.sentence.slice(0, 60));
    }
    // PoEDB writes a triggered sub-skill's own table under the sub-skill's internal name
    // ("TriggeredSupportPyre"), which is no player's English - keep that off the build
    // screen. A real official sentence never claimed a number is kept ("Ignore Stuns
    // while Using Supported Skills").
    const identifier = !columns.length && !/\s/.test(group.sentence);
    if (identifier) { silent.push(slug + ': sub-skill header not shown: ' + group.sentence); continue; }
    display.push({ t: made.text.replace(/(?<=[a-z.])(?=[A-Z][a-z])/g, ' '), v: columns });
  }

  const kinds = {};
  for (const row of rows) {
    // A damage pair has no name of its own; its page sentence is the only thing that
    // says which type it adds and whether anything gates it, so every column is read
    // through the sentence the page puts over it.
    const sentence = row.at === undefined ? null : cells[row.at];
    const kind = sentence && applied.has(row.index) ? kindFor(norm(sentence)) : 'other';
    kinds[row.index] = kind;
    census.set(kind, (census.get(kind) || 0) + 1);
    if (!families.has(kind)) families.set(kind, new Map());
    if (!families.get(kind).has(sentence || row.col)) families.get(kind).set(sentence || row.col, slug);
  }

  const entry = { k: kinds };
  const siblings = (byFamily.get(family(slug)) || []).filter(other => other !== slug);
  if (siblings.length) entry.x = siblings;
  if (display.length) entry.d = display;
  table[slug] = entry;
}

if (CENSUS || AUDIT) {
  console.log('supports: ' + supports.length + '  tier families: ' +
    [...byFamily.values()].filter(list => list.length > 1).length + '  pages without table: ' + missingPages);
  console.log('kinds: ' + [...census.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => k + '=' + n).join(' '));
}
if (AUDIT) {
  const unique = [...new Set(problems)];
  console.log('\nproblems: ' + unique.length);
  for (const line of unique.slice(0, 400)) console.log('  ' + line);
  const quiet = [...new Set(silent)];
  console.log('\ndisplay-only columns, read from the page but never applied: ' + quiet.length);
  for (const line of quiet.slice(0, 40)) console.log('  ' + line);
}
if (CENSUS) {
  for (const kind of [...families.keys()].sort()) {
    const list = families.get(kind);
    console.log('\n### ' + kind + ' (' + list.size + ' families)');
    for (const [sentence, slug] of list) console.log('   ' + String(sentence).slice(0, 84) + '   [' + slug + ']');
  }
}
if (!CENSUS && !AUDIT) {
  const header = `// Support gem rules - generated by tools/extract-gem-supports.mjs from the effect
// sentences of the PoEDB support pages (cache of 2026-12-04) and the column names of
// src/gems-reference.js.
// GEM_SUPPORTS[slug] = { k: { <column index>: "<kind>" }, x: [excluded support slugs],
// d: [{ t: "<sentence>", v: [<column index>, ...] }] }. A column index is an index into
// that gem's cols array, so the value at a gem level is GEM_DATA[slug].rows[level - 1]
// [index]; each '@' in a d sentence is filled by its v column in order. Kind grammar:
// tools/extract-gem-supports.mjs, applied by supportEffects in src/engine.js. "other" is
// display-only: the official sentence is shown on the build screen, its number is never
// applied.
`;
  writeFileSync(OUTPUT, header + 'const GEM_SUPPORTS = ' + JSON.stringify(table) + ';\n', 'utf8');
  console.log('wrote ' + OUTPUT + ' (' + Object.keys(table).length + ' supports)');
  console.log('kinds: ' + [...census.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => k + '=' + n).join(' '));
}
