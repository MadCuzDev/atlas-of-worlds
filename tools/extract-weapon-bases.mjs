#!/usr/bin/env node
/**
 * Build tools/data/weapon-bases.json: every normal weapon base poedb.tw lists for the
 * sixteen official weapon classes, with the numbers the game reads off the base.
 *
 * There is no API. Each class page (https://poedb.tw/us/One_Hand_Axes and friends) is a
 * server-rendered page of tabs; the tab named "<Class> Item /N" is the list of normal
 * bases, and every base is one card:
 *
 *   <div class="col"><div class="d-flex border-top rounded">
 *     <a class="whiteitem OneHandAxe" href="Rusted_Hatchet"><img src=".../OneHandAxe1.webp" alt="OneHandAxe1"></a>
 *     <a class="whiteitem OneHandAxe" href="Rusted_Hatchet">Rusted Hatchet</a>
 *     <div class="property">Physical Damage: <span>6-11</span></div>
 *     <div class="property">Critical Strike Chance: <span>5%</span></div>
 *     <div class="property">Attacks per Second: <span>1.5</span></div>
 *     <div class="property">Weapon Range: <span>1.1</span> metres</div>
 *     <div class="requirements">Requires Level <span>2</span>, <span>12</span> Str, <span>6</span> Dex</div>
 *     <div class="implicitMod">...</div>            // zero or more
 *
 * The law of this tool is the law of the gem pipeline: the numbers are PARSED, never
 * typed. A card is read by position of its own labels, so a swapped min/max or a
 * mis-copied attack speed cannot happen the way it happens when a table is hand-pasted
 * (docs/BACKLOG.md, the support-quality incident). Every parsed count is checked against
 * the page's OWN "<Class> Item /N" tab label, which is written on the page next to the
 * list; a class whose cards do not add up to that number is an error, not a warning.
 *
 * What poedb does NOT publish per base: an item level. So `lvl` is the printed
 * "Requires Level" - the level the character must be - and a card that prints no level
 * line is level 1 (PoE prints only the attributes that matter). `lvl` is what the drop
 * pool gates on, and the fact that it is a requirement and not an item level is recorded
 * here so nobody later reads it as one.
 *
 * Nothing is dropped. A base this build cannot use is KEPT with a flag and the reason,
 * exactly like the Codex shows not-yet-implemented content:
 *   noDamage   the card prints no Physical Damage (Energy Blade - it is a spell weapon)
 *   heist      the base's art is a Heist-only base (alt/src carries "Heist")
 *   variant    the same base name is listed twice in one class (a Royale variant)
 *   dual       the same base name is listed under two classes (Energy Blade: one hand
 *              and two hand swords) - both rows stay, each in its own class
 *
 * Usage:
 *   node tools/extract-weapon-bases.mjs                  # fetch all 16 pages, write the json
 *   node tools/extract-weapon-bases.mjs --only=Bows      # one class
 *   node tools/extract-weapon-bases.mjs --offline        # use the cached pages only
 *   node tools/extract-weapon-bases.mjs --check          # re-parse and diff against the
 *                                                        # shipped json (the gate's job)
 * Pages are cached under %LOCALAPPDATA%/Temp/opencode/weapon-bases-cache so a re-run, and
 * the CI gate, never need the network.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from './emit-weapon-table.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TEMP = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode')
  : path.join(ROOT, '.cache');
const CACHE = path.join(TEMP, 'weapon-bases-cache');
const OUT = path.join(ROOT, 'tools', 'data', 'weapon-bases.json');
const SRC_TABLE = path.join(ROOT, 'src', 'weapon-bases.js');
const SOURCE = 'https://poedb.tw/us/';

// family is the display word the game shows and the passive lines key off ("with Swords");
// hand decides one-hand / two-hand scoping. poedbClass is the page's own tab wording.
const CLASSES = [
  { slug: 'Claws', poedbClass: 'Claws', family: 'Claw', hand: 'one' },
  { slug: 'Daggers', poedbClass: 'Daggers', family: 'Dagger', hand: 'one' },
  { slug: 'Wands', poedbClass: 'Wands', family: 'Wand', hand: 'one' },
  { slug: 'One_Hand_Swords', poedbClass: 'One Hand Swords', family: 'Sword', hand: 'one' },
  { slug: 'One_Hand_Axes', poedbClass: 'One Hand Axes', family: 'Axe', hand: 'one' },
  { slug: 'One_Hand_Maces', poedbClass: 'One Hand Maces', family: 'Mace', hand: 'one' },
  { slug: 'Sceptres', poedbClass: 'Sceptres', family: 'Sceptre', hand: 'one' },
  { slug: 'Rune_Daggers', poedbClass: 'Rune Daggers', family: 'Dagger', hand: 'one' },
  { slug: 'Thrusting_One_Hand_Swords', poedbClass: 'Thrusting One Hand Swords', family: 'Sword', hand: 'one' },
  { slug: 'Bows', poedbClass: 'Bows', family: 'Bow', hand: 'two' },
  { slug: 'Staves', poedbClass: 'Staves', family: 'Staff', hand: 'two' },
  { slug: 'Two_Hand_Swords', poedbClass: 'Two Hand Swords', family: 'Sword', hand: 'two' },
  { slug: 'Two_Hand_Axes', poedbClass: 'Two Hand Axes', family: 'Axe', hand: 'two' },
  { slug: 'Two_Hand_Maces', poedbClass: 'Two Hand Maces', family: 'Mace', hand: 'two' },
  { slug: 'Warstaves', poedbClass: 'Warstaves', family: 'Staff', hand: 'two' },
  // poedb prints no one-hand/two-hand line on any card, so hand is a mapping this tool owns and the
  // gate re-states it. The rod counts as two-handed because poedb itself files every Fishing Rod
  // icon under Art/2DItems/Weapons/TwoHandWeapons/FishingRods/ - that is the reference's own
  // statement about the class, and nothing on the card contradicts it.
  { slug: 'Fishing_Rods', poedbClass: 'Fishing Rods', family: 'Fishing Rod', hand: 'two' },
];

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const inline = argv.find(arg => arg.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : fallback;
};
const has = name => argv.includes(`--${name}`);

const plain = (html) => html
  .replace(/<span class="ndash">\u2014<\/span>/g, '\u2014')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/?div[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&rsquo;/g, "'").replace(/&ndash;/g, '\u2014').replace(/&mdash;/g, '\u2014')
  .replace(/[ \t]+/g, ' ')
  .split('\n').map(line => line.trim()).filter(Boolean);

const num = (text) => {
  const m = /-?\d+(?:\.\d+)?/.exec(text);
  return m ? Number(m[0]) : null;
};

/**
 * The number printed on the page's own tab for this class, e.g. "One Hand Axes Item /27".
 * The label is taken from the tab link itself, so it cannot be confused with the Unique
 * or Crucible tabs that sit beside it.
 */
function tabCount(html, poedbClass) {
  const escape = poedbClass.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tab = new RegExp(`<a class="nav-link[^"]*"[^>]*href="#[^"]*Item"[^>]*>\\s*${escape} Item /(\\d+)`).exec(html);
  return tab ? Number(tab[1]) : null;
}

/**
 * The list of normal bases lives in ONE tab pane of the page, named "<Class>Item":
 *   <div id="BowsItem" class="tab-pane fade"> ... cards ... </div>
 * The same page also carries Unique cards, Crucible weapon passives, crafting-bench rows
 * and mod calculators, and those print the SAME property labels - a Unique "Crude Bow"
 * card sits a few tens of kilobytes away from the base "Crude Bow" card and prints a
 * different damage and attack speed. Reading the whole page and filtering by label would
 * mix them, so the pane is the rule: everything before the pane's own marker and
 * everything from the next pane marker on is cut away before any card is read.
 */
function itemPane(html, slug) {
  const paneId = slug.replace(/_/g, '') + 'Item';
  const open = new RegExp(`<div id="${paneId}" class="tab-pane[^"]*"`).exec(html);
  if (!open) return null;
  const next = /<div id="[^"]+" class="tab-pane/g.exec(html.slice(open.index + 1));
  return { paneId, from: open.index, to: next ? open.index + 1 + next.index : html.length };
}

/**
 * One card per normal base inside the Item pane. A chunk counts as a base when it carries
 * an "Attacks per Second" property and a whiteitem anchor.
 */
function parseBases(html) {
  const bases = [];
  for (const part of html.split(/<div class="col"><div class="d-flex border-top rounded">/).slice(1)) {
    const chunk = part.slice(0, 4000);
    if (!/Attacks per Second:/.test(chunk)) continue;
    const anchor = /<a class="whiteitem ([A-Za-z]+)"[^>]*href="([^"?#]+)"[^>]*>([^<]+)<\/a>/.exec(chunk);
    if (!anchor) continue;
    const [, typeClass, href, name] = anchor;
    const art = /<img[^>]*\bsrc="([^"]+)"[^>]*\balt="([^"]+)"/.exec(chunk);
    const damage = /Physical Damage:\s*<span[^>]*>([^<]*)</.exec(chunk);
    const crit = /Critical Strike Chance:\s*<span[^>]*>([^<]*)</.exec(chunk);
    const aps = /Attacks per Second:\s*<span[^>]*>([^<]*)</.exec(chunk);
    const range = /Weapon Range:\s*<span[^>]*>([^<]*)<\/span>\s*metres/.exec(chunk);
    const reqBlock = /<div class="requirements">([\s\S]*?)<\/div>/.exec(chunk);
    const reqLines = reqBlock ? plain(reqBlock[1]) : [];
    const reqText = (reqLines[0] || '').replace(/\s+/g, ' ');
    const levelLine = /\bRequires Level\b/.test(reqText);
    const attrs = {};
    for (const [, value, attr] of reqText.matchAll(/(\d+)\s*(Str|Dex|Int)/g)) attrs[attr] = Number(value);
    const implicits = [...chunk.matchAll(/<div class="implicitMod">([\s\S]*?)<\/div>/g)]
      // one entry per printed line: a card can put two implicits in one div, split by <br>
      .flatMap((m) => plain(m[1])).filter(Boolean);
    // poedb keeps a second copy of every base's numbers in a per-base tooltip file; it is
    // the independent re-read an audit can use without scraping the whole page again. Only
    // the absolute cdn url counts: a few cards carry a signed relative "?s=..." variant that
    // is not a fetchable tooltip file.
    const hover = /data-hover="(https:\/\/cdn\.poedb\.tw\/[^"]+)"/.exec(chunk);
    const flags = [];
    if (!damage) flags.push('noDamage');
    if (/heist/i.test((art ? `${art[1]} ${art[2]}` : ''))) flags.push('heist');
    bases.push({
      name: name.trim(),
      id: href,
      poedbType: typeClass,
      art: art ? art[2] : '',
      hover: hover ? hover[1] : '',
      damage: damage ? damage[1].trim() : null,
      crit: crit ? num(crit[1]) : null,
      aps: aps ? num(aps[1]) : null,
      range: range ? num(range[1]) : null,
      level: levelLine ? num(reqText.replace(/^Requires Level/, '')) : 1,
      levelPrinted: levelLine,
      str: attrs.Str || 0,
      dex: attrs.Dex || 0,
      int: attrs.Int || 0,
      reqText,
      implicits,
      flags,
    });
  }
  return bases;
}

/** Split "6-11" into a pair. A range printed with an en dash still splits. */
function damagePair(text) {
  if (!text) return null;
  const m = /(\d+(?:\.\d+)?)\s*[-\u2013\u2014]\s*(\d+(?:\.\d+)?)/.exec(text);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/**
 * Cross-check against poedb's own per-base tooltip file (the data-hover url on the card).
 * It is a separate resource with its own cache hash, so agreeing with it means the number
 * was read twice off two different files, not twice off one listing page.
 *
 * The tooltip prints the same labels as the card:
 *   Crude Bow <br> Bows <br> Physical Damage: 5-13 <br> Critical Strike Chance: 5%
 *   Attacks per Second: 1.4 <br> Requires 14 Dex
 */
function parseTooltip(text) {
  const lines = plain(text);
  const pick = (label) => {
    const line = lines.find((l) => l.startsWith(label));
    return line ? line.slice(label.length).trim() : null;
  };
  const req = lines.find((l) => /^Requires\b/.test(l)) || '';
  const attrs = {};
  for (const [, value, attr] of req.matchAll(/(\d+)\s*(Str|Dex|Int)/g)) attrs[attr] = Number(value);
  return {
    dmg: damagePair(pick('Physical Damage:')),
    crit: num(pick('Critical Strike Chance:') || ''),
    aps: num(pick('Attacks per Second:') || ''),
    level: /\bRequires Level\b/.test(req) ? num(req.replace(/^Requires Level/, '')) : 1,
    str: attrs.Str || 0,
    dex: attrs.Dex || 0,
    int: attrs.Int || 0,
  };
}

async function fetchTooltip(url) {
  const file = path.join(CACHE, 'hover', path.basename(url));
  if (existsSync(file)) return readFile(file, 'utf8');
  if (has('offline')) return null;
  // one fetch per base, so pace it: 352 tooltips in a tight loop is a self-inflicted outage
  await new Promise((resolve) => setTimeout(resolve, 120));
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (atlas-of-worlds data tool)' } });
  if (!res.ok) throw new Error(`tooltip ${url}: HTTP ${res.status}`);
  const text = await res.text();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text, 'utf8');
  return text;
}

async function fetchClass(entry) {
  const file = path.join(CACHE, `${entry.slug}.html`);
  if (existsSync(file)) return readFile(file, 'utf8');
  if (has('offline')) throw new Error(`no cached page for ${entry.slug} - drop --offline`);
  const res = await fetch(SOURCE + entry.slug, { headers: { 'user-agent': 'Mozilla/5.0 (atlas-of-worlds data tool)' } });
  if (!res.ok) throw new Error(`${entry.slug}: HTTP ${res.status}`);
  const html = await res.text();
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, html, 'utf8');
  return html;
}

async function atomicWrite(file, contents) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}`;
  await writeFile(temporary, contents, 'utf8');
  await rename(temporary, file);
}

const only = option('only', '');
const wanted = only
  ? CLASSES.filter(entry => entry.slug.toLowerCase() === only.toLowerCase().replace(/\s+/g, '_'))
  : CLASSES;
if (!wanted.length) {
  console.error(`--only=${only} matches no class`);
  process.exit(1);
}

const classes = [];
let failed = false;
for (const entry of wanted) {
  const html = await fetchClass(entry);
  const counter = tabCount(html, entry.poedbClass);
  const pane = itemPane(html, entry.slug);
  if (!pane) {
    console.error(`${entry.slug}: no "<${entry.slug}>Item" tab pane found on the page - the card layout changed`);
    failed = true;
    continue;
  }
  const rows = parseBases(html.slice(pane.from, pane.to));
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.name)) row.flags.push('variant');
    seen.add(row.name);
    const [lo, hi] = damagePair(row.damage) || [];
    row.dmg = damagePair(row.damage);
    if (row.dmg && !(row.dmg[0] <= row.dmg[1])) {
      console.error(`${entry.slug}: ${row.name} damage pair out of order: ${row.damage}`);
      failed = true;
    }
    if (row.aps === null || row.aps <= 0) {
      console.error(`${entry.slug}: ${row.name} has no usable attacks per second`);
      failed = true;
    }
    delete row.damage;
    void lo; void hi;
  }
  const ok = counter !== null && rows.length === counter;
  if (!ok) {
    console.error(`${entry.slug}: page tab says ${counter} bases, parser read ${rows.length} - do not trust this run`);
    failed = true;
  }
  console.log(`${entry.poedbClass.padEnd(26)} tab ${String(counter).padStart(3)}  parsed ${String(rows.length).padStart(3)}  ${ok ? 'ok' : 'MISMATCH'}`);
  classes.push({
    poedbClass: entry.poedbClass,
    slug: entry.slug,
    url: SOURCE + entry.slug,
    family: entry.family,
    hand: entry.hand,
    tabCount: counter,
    count: rows.length,
    bases: rows,
  });
}

// A name listed under two CLASSES (Energy Blade: one hand swords and two hand swords) is
// flagged in both, so no consumer thinks one row is a duplicate to delete. Counting classes,
// not rows, matters: the Royale variants repeat a name inside one class, and that is the
// 'variant' flag, not 'dual'.
const nameClasses = {};
for (const group of classes) nameClasses[group.slug] = new Set(group.bases.map(row => row.name));
const inClasses = {};
for (const group of classes) for (const name of nameClasses[group.slug]) inClasses[name] = (inClasses[name] || 0) + 1;
for (const group of classes)
  for (const row of group.bases) if (inClasses[row.name] > 1 && !row.flags.includes('variant')) row.flags.push('dual');

if (has('tooltips')) {
  let checked = 0;
  const bad = [];
  for (const group of classes) {
    for (const row of group.bases) {
      if (!row.hover) continue;
      const text = await fetchTooltip(row.hover);
      if (text === null) continue;
      const tip = parseTooltip(text);
      checked++;
      const fields = ['dmg', 'crit', 'aps', 'level', 'str', 'dex', 'int'];
      const wrong = fields.filter((field) => JSON.stringify(tip[field]) !== JSON.stringify(row[field]));
      if (wrong.length) bad.push(`${group.poedbClass} ${row.name}: ` + wrong.map((f) => `${f} card=${JSON.stringify(row[f])} tooltip=${JSON.stringify(tip[f])}`).join('; '));
    }
  }
  console.log(`tooltip cross-check: ${checked} bases re-read off their own tooltip file, ${bad.length} disagree`);
  for (const line of bad.slice(0, 30)) console.error('  - ' + line);
  if (bad.length) failed = true;
}

const total = classes.reduce((sum, group) => sum + group.count, 0);
const payload = {
  source: 'poedb.tw normal weapon base cards, the "<Class> Item" tab of each class page',
  note: 'No item level is published per base: level is the printed Required Level (1 when the card prints only attributes). damage is the printed physical range; crit is percent; aps is attacks per second; range is weapon range in metres, null where the class prints none (Wands, Bows).',
  fetchedBy: 'tools/extract-weapon-bases.mjs',
  total,
  classes: classes.map(group => ({
    poedbClass: group.poedbClass,
    slug: group.slug,
    url: group.url,
    family: group.family,
    hand: group.hand,
    tabCount: group.tabCount,
    count: group.count,
    bases: group.bases.map(row => ({
      name: row.name,
      id: row.id,
      poedbType: row.poedbType,
      art: row.art,
      hover: row.hover,
      dmg: row.dmg,
      crit: row.crit,
      aps: row.aps,
      range: row.range,
      level: row.level,
      levelPrinted: row.levelPrinted,
      str: row.str,
      dex: row.dex,
      int: row.int,
      reqText: row.reqText,
      implicits: row.implicits,
      flags: row.flags,
    })),
  })),
};

if (has('check')) {
  const shipped = JSON.parse(await readFile(OUT, 'utf8'));
  let drift = 0;
  for (const group of payload.classes) {
    const old = shipped.classes.find(entry => entry.slug === group.slug);
    if (!old) {
      console.error(`${group.slug} is not in the shipped data`);
      drift++;
      continue;
    }
    const before = new Map(old.bases.map(row => [row.name + '|' + row.poedbClass, row]));
    for (const row of group.bases) {
      const was = before.get(row.name + '|' + group.poedbClass);
      if (!was) {
        console.log(`  ${group.poedbClass}: NEW base ${row.name}`);
        drift++;
        continue;
      }
      const same = JSON.stringify([was.dmg, was.crit, was.aps, was.range, was.level, was.str, was.dex, was.int, was.implicits])
        === JSON.stringify([row.dmg, row.crit, row.aps, row.range, row.level, row.str, row.dex, row.int, row.implicits]);
      if (!same) {
        console.log(`  ${group.poedbClass}: ${row.name} numbers changed`);
        drift++;
      }
    }
    const gone = old.bases.filter(row => !group.bases.some(entry => entry.name === row.name));
    if (gone.length) {
      console.log(`  ${group.poedbClass}: ${gone.length} shipped bases are no longer on the page`);
      drift += gone.length;
    }
  }
  console.log(`check: shipped ${shipped.total}, parsed ${payload.total}, ${drift} differences`);
  if (drift) process.exit(1);
  console.log('parser reproduces the shipped weapon base table exactly');
  process.exit(failed ? 1 : 0);
}

await atomicWrite(OUT, JSON.stringify(payload, null, 1) + '\n');
// The shipped page cannot read tools/data, so the same rows go out as a src file. Writing the
// json without the src table would leave the game on the old numbers while the pinned data moved.
const table = render(payload);
await atomicWrite(SRC_TABLE, table);
console.log(`total ${total} bases across ${classes.length} classes -> ${OUT}`);
console.log(`shipped table -> ${SRC_TABLE} (${table.length} bytes)`);
if (failed) {
  console.error('a class did not add up - the data above is not trustworthy');
  process.exit(1);
}
