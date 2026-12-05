#!/usr/bin/env node
/**
 * Fetch and independently re-parse the Level Effect tables on PoEDB.
 *
 * NOTE: this is the provenance/cross-check tool, NOT the shipped data pipeline.
 * The shipped src/gems-reference.js (raw PoEDB column schema) is built by
 * tools/merge-gems.mjs from tools/gem-parts; this scraper writes its own
 * normalized render to gems-reference.generated.js in the temp cache dir, and
 * tools/test-gems-data.mjs uses parseGem to cross-check shipped rows level by
 * level against live (or cached) pages.
 *
 * Usage:
 *   node tools/scrape-gems.mjs                 # resume from cache, then generate
 *   node tools/scrape-gems.mjs --fetch-only    # populate/resume the HTML cache
 *   node tools/scrape-gems.mjs --offline       # generate without network access
 *   node tools/scrape-gems.mjs --refresh       # fetch every page again
 *   node tools/scrape-gems.mjs --only Cleave,Fireball
 *
 * No dependencies are required. Network requests are sequential, at least 400ms
 * apart, and 429/5xx responses use exponential backoff (including Retry-After).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TEMP = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode')
  : path.join(ROOT, '.cache');
const LISTING = process.env.GEMS_LISTING || path.join(TEMP, 'gems-listing.json');
const CACHE = process.env.GEMS_CACHE || path.join(TEMP, 'gems-cache');
const OUTPUT = process.env.GEMS_OUTPUT || path.join(TEMP, 'gems-reference.generated.js');
const SOURCE = 'https://poedb.tw/us/';
const DELAY_MS = 400;
const MAX_ATTEMPTS = 7;

const argv = process.argv.slice(2);
const args = new Set(argv);
const onlyArg = argv.find(arg => arg.startsWith('--only='));
/** Read the value of a --name value / --name=value flag ('' when absent). */
function optionValue(name) {
  const inline = argv.find(arg => arg.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : '';
}
const onlyIndex = argv.indexOf('--only');
const onlyValue = onlyArg ? onlyArg.slice('--only='.length) : onlyIndex >= 0 ? argv[onlyIndex + 1] : '';
const only = new Set(onlyValue.split(',').filter(Boolean).map(value => value.toLowerCase().replaceAll('_', '-')));

export const slugFor = href => href.toLowerCase().replaceAll('_', '-');
const cacheFile = href => path.join(CACHE, `${slugFor(href)}.html`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function atomicWrite(file, contents) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, contents);
  await rename(temporary, file);
}

function usableHtml(html) {
  return html.includes('newItemPopup GemPopup') && html.includes('<title>');
}

async function fetchPage(href) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(new URL(href, SOURCE), {
        headers: {
          'user-agent': 'AtlasOfWorldsGemData/1.0 (reproducible PoEDB reference scraper)',
          accept: 'text/html,application/xhtml+xml'
        }
      });
      if (response.ok) {
        const html = await response.text();
        if (!usableHtml(html)) throw new Error('response did not contain a gem popup');
        await atomicWrite(cacheFile(href), html);
        return html;
      }
      lastError = new Error(`HTTP ${response.status}`);
      if (response.status !== 429 && response.status < 500) break;
      const retryAfter = Number(response.headers.get('retry-after'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : Math.min(60_000, 1000 * 2 ** (attempt - 1));
      console.warn(`  ${href}: HTTP ${response.status}; retry ${attempt}/${MAX_ATTEMPTS - 1} in ${wait}ms`);
      await sleep(wait);
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        const wait = Math.min(60_000, 1000 * 2 ** (attempt - 1));
        console.warn(`  ${href}: ${error.message}; retry ${attempt}/${MAX_ATTEMPTS - 1} in ${wait}ms`);
        await sleep(wait);
      }
    }
  }
  throw lastError;
}

async function loadPages(listing, { offline = false, refresh = false } = {}) {
  await mkdir(CACHE, { recursive: true });
  const pages = new Map();
  const failures = [];
  let downloaded = 0;
  let cached = 0;
  let lastFetch = 0;
  for (let index = 0; index < listing.length; index++) {
    const entry = listing[index];
    const slug = slugFor(entry.href);
    if (only.size && !only.has(slug) && !only.has(entry.href.toLowerCase())) continue;
    let html = null;
    if (!refresh && existsSync(cacheFile(entry.href))) {
      html = await readFile(cacheFile(entry.href), 'utf8');
      if (!usableHtml(html)) html = null;
    }
    if (html) {
      cached++;
    } else if (!offline) {
      const wait = DELAY_MS - (Date.now() - lastFetch);
      if (lastFetch && wait > 0) await sleep(wait);
      try {
        lastFetch = Date.now();
        html = await fetchPage(entry.href);
        downloaded++;
        console.log(`[${index + 1}/${listing.length}] fetched ${entry.href}`);
      } catch (error) {
        failures.push({ href: entry.href, error: error.message });
        console.error(`[${index + 1}/${listing.length}] FAILED ${entry.href}: ${error.message}`);
      }
    } else {
      failures.push({ href: entry.href, error: 'not cached (offline)' });
    }
    if (html) pages.set(slug, html);
  }
  return { pages, failures, downloaded, cached };
}

const ENTITIES = {
  amp: '&', apos: "'", gt: '>', lt: '<', nbsp: ' ', quot: '"',
  ndash: '–', mdash: '—', hellip: '…', times: '×'
};

/** Convert PoEDB's static HTML fragments to comparable plain text. */
export function htmlText(fragment) {
  return fragment
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
      if (entity[0] === '#') {
        const hex = entity[1]?.toLowerCase() === 'x';
        return String.fromCodePoint(Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10));
      }
      return ENTITIES[entity.toLowerCase()] ?? whole;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function compactDisplayed(value) {
  return value.replace(/\s+/g, '');
}

function numericParts(raw) {
  const value = raw.trim();
  if (!value) return [];
  // PoEDB separates independent values with a comma AND a space. Commas
  // without a following space are thousands separators (including damage).
  const parts = value.split(/,\s+(?=[+-]?(?:\d|\.\d))/);
  if (!parts.every(part => /^[+-]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)%?$/.test(part.trim()))) return null;
  return parts.map(part => Number(part.trim().replace(/%$/, '').replaceAll(',', '')));
}

function parseCell(raw) {
  if (!raw) return { values: [null] };
  const numbers = numericParts(raw);
  if (numbers) return { values: numbers.length ? numbers : [null] };
  return { values: [raw], text: true };
}

function genericName(label) {
  let name = label
    .replace(/[+#]/g, ' ')
    .replace(/\b\d[\d,]*(?:\.\d+)?\b/g, ' ')
    .replace(/%/g, ' percent ')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!name) name = 'buff_value';
  if (/^\d/.test(name)) name = `stat_${name}`;
  return name;
}

function isDamageRange(header) {
  return /\b\d[\d,]*(?:\.\d+)?\s+to\s+\d[\d,]*(?:\.\d+)?\s+(?:[A-Za-z]+\s+){0,6}Damage\b/i.test(header);
}

function columnName(header, context) {
  if (/^Level$/i.test(header)) return 'lvl';
  if (/^Requires Level$/i.test(header)) return 'req';
  if (/^Str(?:ength)?$/i.test(header)) return 'str';
  if (/^Dex(?:terity)?$/i.test(header)) return 'dex';
  if (/^Int(?:elligence)?$/i.test(header)) return 'int';
  if (/^Experience$/i.test(header)) return 'xp';
  if (/^Mana(?: Cost)?$/i.test(header)) return 'mana';
  if (/^Life(?: Cost)?$/i.test(header)) return 'life';
  if (/^Energy Shield(?: Cost)?$/i.test(header)) return 'energy_shield';
  if (/^Base Damage$/i.test(header)) return 'damage_pct';
  if (isDamageRange(header)) return 'damage_range';
  if (/radius of Consecrated Ground/i.test(header)) return 'consecrated_ground_radius';
  if (/metres?\s+to\s+radius|^Base radius is\b|^\+?[\d.]+\s*metres?\s+to\s+radius/i.test(header)) return 'radius';
  if (/^Base duration is\b/i.test(header)) return 'dur';
  if (/^Regenerate\b[\s\S]*\bof Life per second/i.test(header)) return 'regen';
  if (/^Summons\b[\s\S]*\bSkeleton Warriors/i.test(header)) return 'summons';
  if (/^Summons\b[\s\S]*\bSkeleton Soldiers/i.test(header)) return 'skeleton_soldier_count';
  if (/^Summons\b[\s\S]*\bSkeleton Archers/i.test(header)) return 'skeleton_archer_count';
  if (/^Summons\b[\s\S]*\bSkeleton Mages/i.test(header)) return 'skeleton_mage_count';
  if (/^Maximum\b[\s\S]*\bSummoned Skeletons/i.test(header)) return 'max_summoned';
  if (/^Summons\b/i.test(header)) return 'summons';
  if (/^Maximum\b[\s\S]*\bSummoned\b/i.test(header)) return 'max_count';
  if (/Hit Rate for each blade/i.test(header)) return 'hit_rate';
  if (/active spinning blades/i.test(header)) return 'blade_count';
  if (/^Reservation/i.test(header)) return 'reservation';
  if (/^Cooldown/i.test(header)) return 'cooldown';
  if (/^Cast Time/i.test(header)) return 'cast_time';
  if (/^Critical Strike Chance/i.test(header)) return 'crit_chance';
  if (/^Effectiveness of Added Damage/i.test(header)) return 'effectiveness';
  if (context.hasBaseDamage && /^[A-Za-z][A-Za-z0-9]*$/.test(header) && !/\s/.test(header)) {
    context.skillDamageCount++;
    return context.skillDamageCount === 1 ? 'effectiveness' : `skill_effectiveness_${context.skillDamageCount}`;
  }
  return genericName(header);
}

function propertyName(label) {
  const exact = {
    'Attack Speed': 'aspd',
    'Cast Speed': 'spd',
    'Attack Damage': 'damage_pct',
    'Effectiveness of Added Damage': 'effectiveness',
    'Cast Time': 'cast_time',
    'Cooldown Time': 'cooldown',
    'Critical Strike Chance': 'crit_chance',
    Radius: 'radius',
    'AoE Radius': 'aoe_radius',
    Range: 'range',
    Duration: 'dur',
    Reservation: 'reservation',
    'Souls Per Use': 'souls',
    'Can Store': 'stored_uses',
    'Soul Gain Prevention': 'soul_gain_prevention',
    Armour: 'armor',
    Armor: 'armor',
    Evasion: 'evasion',
    Block: 'block'
  };
  return exact[label] || genericName(label);
}

function firstNumber(value) {
  const match = value.replaceAll(',', '').match(/[+-]?(?:\d+(?:\.\d+)?|\.\d+)/);
  return match ? Number(match[0]) : null;
}

function makeColumnBuilder(mx) {
  const columns = [];
  const used = new Set();
  function add(name, values) {
    let unique = name;
    for (let suffix = 2; used.has(unique); suffix++) unique = `${name}_${suffix}`;
    used.add(unique);
    const normalized = Array.from({ length: mx }, (_, index) => values[index] ?? null);
    columns.push({ name: unique, values: normalized });
    return unique;
  }
  function constant(name, value, { replaceEmpty = true } = {}) {
    const existing = columns.find(column => column.name === name);
    if (existing) {
      if (replaceEmpty && existing.values.every(cell => cell === null) && value !== null) {
        existing.values.fill(value);
      }
      return existing.name;
    }
    return add(name, Array(mx).fill(value));
  }
  return { columns, add, constant };
}

function extractLevelTable(html) {
  const match = html.match(/<h5[^>]*>\s*Level Effect[\s\S]*?<\/h5>\s*<div class="table-responsive"><table[\s\S]*?<\/table>/i);
  if (!match) return null;
  const table = match[0];
  const headers = [...table.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map(cell => htmlText(cell[1]));
  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map(row => [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => htmlText(cell[1])))
    .filter(row => row.length);
  if (!headers.length || !rows.length) throw new Error('empty Level Effect table');
  for (const row of rows) {
    if (row.length !== headers.length) throw new Error(`Level Effect row has ${row.length}/${headers.length} cells`);
  }
  return { headers, rows };
}

function extractPopup(html) {
  const popup = html.match(/<div class="newItemPopup GemPopup[\s\S]*?<div class="itemboximage">/i)?.[0] || '';
  const properties = [...popup.matchAll(/<div class="property">([\s\S]*?)<\/div>/gi)]
    .map(property => htmlText(property[1]));
  const mods = [...popup.matchAll(/<div class="explicitMod">([\s\S]*?)<\/div>/gi)]
    .map(mod => htmlText(mod[1].replace(/<span class="secondary collapse">[\s\S]*?<\/span>/gi, '')))
    .filter(Boolean);
  const quality = [...popup.matchAll(/<div class="qualityMod">([\s\S]*?)<\/div>/gi)]
    .map(mod => htmlText(mod[1])).filter(Boolean).join(' | ');
  return { properties, mods, quality };
}

function qualityColumn(quality, columns) {
  if (!quality || /^Quality has no effect$/i.test(quality)) return 'NONE';
  const names = new Set(columns.map(column => column.name));
  if (/radius/i.test(quality) && names.has('radius')) return 'radius';
  if (/Maximum Summoned Skeletons/i.test(quality) && names.has('max_summoned')) return 'max_summoned';
  if (/Hit Rate/i.test(quality) && names.has('hit_rate')) return 'hit_rate';
  if (/Detonation Speed/i.test(quality) && names.has('detonation_speed')) return 'detonation_speed';
  if (/Skill Effect Duration/i.test(quality) && names.has('dur')) return 'dur';
  if (/Cooldown/i.test(quality) && names.has('cooldown')) return 'cooldown';
  return 'buff_value';
}

/** Level-column typos found while parsing, reported by main(); empty when clean. */
export const levelIssues = [];

/** Parse one listing entry from its cached live PoEDB page. */
export function parseGem(html, entry) {
  const table = extractLevelTable(html);
  const popup = extractPopup(html);
  let sourceRows = table?.rows || [];
  if (!sourceRows.length) {
    const levelProperty = popup.properties.find(property => /^Level:/i.test(property));
    const range = levelProperty?.match(/\(1\s*[—–-]\s*(\d+)\)/);
    const mx = range ? Number(range[1]) : 1;
    sourceRows = Array.from({ length: mx }, (_, index) => [String(index + 1)]);
    table = { headers: ['Level'], rows: sourceRows };
  }
  const mx = sourceRows.length;
  const levels = sourceRows.map(row => Number(row[0]));
  const issuesBefore = levelIssues.length;
  for (let index = 0; index < mx; index++) {
    if (levels[index] === index + 1) continue;
    // A PoEDB typo, not a game rule: the level column of a level-effect table always
    // runs 1..max, so when only that column is broken (Windburst Support prints 30 twice)
    // the row order is trusted and the slip is reported, never silently swallowed.
    levelIssues.push(`${entry.href}: level column ${levels.join(',')} → repaired to 1..${mx}`);
    break;
  }
  if (levels.some((level, index) => level !== index + 1)) levels.forEach((_, index) => { levels[index] = index + 1; });
  const context = {
    hasBaseDamage: table.headers.some(header => /^Base Damage$/i.test(header)),
    damageRangeCount: table.headers.filter(isDamageRange).length,
    skillDamageCount: 0
  };
  const { columns, add, constant } = makeColumnBuilder(mx);
  let damageRangeIndex = 0;

  table.headers.forEach((header, columnIndex) => {
    let name = columnName(header, context);
    const cells = sourceRows.map(row => parseCell(row[columnIndex]));
    if (name === 'damage_range') {
      const pairs = cells.map(cell => cell.values);
      if (pairs.some(values => values.length !== 2 || values.some(value => typeof value !== 'number'))) {
        throw new Error(`${entry.href}: expected numeric damage pair in ${header}`);
      }
      const low = pairs.map(values => values[0]);
      const high = pairs.map(values => values[1]);
      if (context.damageRangeCount === 1 || damageRangeIndex === 0) {
        add('dmgLo', low);
        add('dmgHi', high);
      }
      if (context.damageRangeCount > 1) {
        const type = header.match(/\b(Physical|Fire|Cold|Lightning|Chaos)\s+Damage\b/i)?.[1].toLowerCase() || `range${damageRangeIndex + 1}`;
        const contextName = /with Attacks/i.test(header) ? 'attack'
          : /with Spells/i.test(header) ? 'spell'
          : /per Power Charge/i.test(header) ? 'powerCharge'
          : /per Endurance Charge/i.test(header) ? 'enduranceCharge'
          : /per Frenzy Charge/i.test(header) ? 'frenzyCharge' : '';
        const stem = `${contextName}${type[0].toUpperCase()}${type.slice(1)}`;
        add(`${stem}DmgLo`, low);
        add(`${stem}DmgHi`, high);
      }
      damageRangeIndex++;
      return;
    }
    const width = Math.max(...cells.map(cell => cell.values.length));
    for (let part = 0; part < width; part++) {
      const partName = part === 0 ? name : name === 'max_summoned' ? `max_summoned_quality` : `${name}_${part + 1}`;
      add(partName, cells.map(cell => cell.values[part] ?? null));
    }
  });

  if (!columns.some(column => column.name === 'lvl')) add('lvl', levels);
  else if (levelIssues.length > issuesBefore) {
    // The header loop already wrote the printed level column; overwrite it with the
    // repaired 1..max sequence so the rows stay level-aligned.
    const written = columns.find(column => column.name === 'lvl');
    written.values = levels.slice();
  }
  if (!columns.some(column => column.name === 'req')) constant('req', Number(entry.req));
  if (!columns.some(column => column.name === 'mana')) constant('mana', null);

  for (const property of popup.properties) {
    const colon = property.indexOf(':');
    if (colon < 0) {
      const stored = property.match(/^Can Store\s+(\d+)\s+Uses?/i);
      if (stored) constant('stored_uses', Number(stored[1]));
      continue;
    }
    const label = property.slice(0, colon).trim();
    const value = property.slice(colon + 1).trim();
    if (/^(Level|Requires Level)$/i.test(label)) continue;
    if (/^Cost$/i.test(label)) {
      const type = /Energy Shield/i.test(value) ? 'es' : /Life/i.test(value) ? 'life' : /Mana/i.test(value) ? 'mana' : null;
      if (type) constant('cost_type', type);
      if (type === 'mana') {
        const scalar = value.match(/^(\d+)\s+Mana$/i);
        const percent = value.match(/^(\d+(?:\.\d+)?)\s*%\s+Mana(\s+per\s+second)?$/i);
        if (scalar) constant('mana', Number(scalar[1]));
        else if (percent) constant('mana', `${percent[1]}%${percent[2] ? '/s' : ''}`);
        else if (columns.find(column => column.name === 'mana').values.every(cell => cell === null)) {
          constant('mana_summary', compactDisplayed(value));
        }
      }
      continue;
    }
    if (/^Reservation$/i.test(label)) {
      constant('reservation', firstNumber(value));
      constant('reservation_type', /Energy Shield/i.test(value) ? 'es' : /Life/i.test(value) ? 'life' : /Mana/i.test(value) ? 'mana' : 'all');
      continue;
    }
    let name = propertyName(label);
    if (name === 'radius' && columns.some(column => column.name === 'radius')) name = 'base_radius';
    if (/^Can Store$/i.test(label)) name = 'stored_uses';
    if (/Instant/i.test(value) && /^(cast_time|cooldown)$/.test(name)) {
      constant(name, 0);
      continue;
    }
    const number = firstNumber(value);
    const isRange = /[—–-]\s*\d/.test(value) && /\(/.test(value);
    if (isRange) {
      if (!columns.some(column => column.name === name)) constant(`${name}_summary`, compactDisplayed(value));
    } else if (number !== null) {
      constant(name, number);
    }
  }

  for (const mod of popup.mods) {
    let match = mod.match(/^Base duration is\s+([\d.]+)\s+seconds?/i);
    if (match) constant('dur', Number(match[1]));
    match = mod.match(/^Base secondary duration is\s+([\d.]+)\s+seconds?/i);
    if (match) constant('secondary_dur', Number(match[1]));
    match = mod.match(/Mines get\s+([\d.]+)\s*%\s+more Detonation Speed/i);
    if (match) constant('detonation_speed', Number(match[1]));
    match = mod.match(/([\d.]+)\s*%\s+increased Hit Rate for each blade/i);
    if (match) constant('hit_rate', Number(match[1]));
    match = mod.match(/Can have up to\s+(\d+)\s+active spinning blades/i);
    if (match) constant('blade_count', Number(match[1]));
    match = mod.match(/([\d.]+)\s*%\s+more Damage for each blade/i);
    if (match) constant('damage_per_blade', Number(match[1]));
    match = mod.match(/^Base radius is\s+([\d.]+)\s+metres?/i);
    if (match) constant('radius', Number(match[1]));
    if (/\bGain\b[\s\S]*\bCharge/i.test(mod) && !/[—–]/.test(mod)) constant('charge_gen', mod);
    match = mod.match(/(?:Maximum|Can have up to)\s+(\d+)\s+[\s\S]*?\bCharges?\b/i);
    if (match) constant('charge_max', Number(match[1]));
    match = mod.match(/(?:Maximum|Can have up to)\s+(\d+)\s+[\s\S]*?\bTotems?\b/i);
    if (match) constant('totem_count', Number(match[1]));
    match = mod.match(/(?:Maximum|Can have up to)\s+(\d+)\s+[\s\S]*?\bMines?\b/i);
    if (match) constant('mine_count', Number(match[1]));
    match = mod.match(/([\d.]+)\s*%\s+chance to trigger/i);
    if (match) constant('trigger_chance', Number(match[1]));
  }

  const tags = entry.tags ? entry.tags.split(',').map(tag => tag.trim()).filter(Boolean) : [];
  if (tags.includes('Vaal')) constant('mode', 'vaal');
  if (tags.includes('Stance')) constant('mode', 'stance');
  if (tags.includes('Totem')) constant('totem_count', 1);
  const skeletonMods = popup.mods.join(' ');
  const skeletonTypes = [
    /Skeleton (?:Warriors|Soldiers)/i.test(skeletonMods) ? 'melee' : null,
    /Skeleton Archers/i.test(skeletonMods) ? 'ranged' : null,
    /Skeleton Mages/i.test(skeletonMods) ? 'spellcaster' : null
  ].filter(Boolean);
  if (skeletonTypes.length) {
    constant('minion_type', skeletonTypes.length > 1 ? 'mixed' : skeletonTypes[0]);
    constant('decay', true);
    const summons = columns.find(column => column.name === 'summons');
    if (summons) add('skeleton_warrior_count', summons.values);
  }
  constant('quality_col', qualityColumn(popup.quality, columns));
  constant('quality_desc', popup.quality || null);

  const priority = [
    'lvl', 'req', 'str', 'dex', 'int', 'xp', 'dmgLo', 'dmgHi', 'mana', 'aspd', 'spd',
    'cooldown', 'radius', 'range', 'dur', 'damage_pct', 'effectiveness', 'cast_time',
    'crit_chance', 'reservation', 'reservation_type', 'cost_type', 'summons', 'max_summoned',
    'max_count', 'minion_type', 'regen', 'hit_rate', 'blade_count', 'detonation_speed',
    'quality_col', 'quality_desc'
  ];
  columns.sort((a, b) => {
    const ai = priority.indexOf(a.name), bi = priority.indexOf(b.name);
    return (ai < 0 ? priority.length : ai) - (bi < 0 ? priority.length : bi);
  });
  return {
    n: entry.name,
    c: ({ red: 'R', green: 'G', blue: 'B', tags: 'X' })[entry.cls] || 'X',
    l: Number(entry.req),
    t: tags,
    mx,
    cols: columns.map(column => column.name),
    rows: Array.from({ length: mx }, (_, row) => columns.map(column => column.values[row]))
  };
}

function renderModule(data) {
  const date = new Date().toISOString().slice(0, 10);
  const body = Object.entries(data).map(([slug, gem]) => `  ${JSON.stringify(slug)}: ${JSON.stringify(gem)}`).join(',\n');
  return `/*\n * PoEDB skill-gem reference data. Generated by tools/scrape-gems.mjs.\n * Source: https://poedb.tw/us/Skill_Gems and each listing entry's primary Level Effect table.\n * Retrieved/generated: ${date}. Do not hand-edit; rerun the scraper to update.\n *\n * GEM_DATA[slug]: { n, c, l, t, mx, cols, rows }. Slugs are the listing href\n * lowercased with underscores changed to hyphens. c is R/G/B/X, l is the base\n * required level, t is the listing tag array, and rows contain contiguous levels\n * 1..mx. Every row aligns with cols; unavailable cells are null.\n *\n * Core columns: lvl, req, str, dex, int, xp, dmgLo/dmgHi (damage ranges), mana,\n * aspd/spd, cooldown, radius, range, dur. Extended columns use the vocabulary in\n * GEM_DATA_EXTENDED_VOCABULARY.md (minion counts, reservation, charges, totems,\n * mines, triggers, buffs, quality, and gem-specific snake_case statistics).\n * Percentages are numeric percent values, times are seconds, and distances are\n * metres. PoEDB properties displayed only as level-range summaries are retained\n * in *_summary columns; the scraper never interpolates values PoEDB does not show.\n * Primary Vaal tables are mode=\"vaal\"; unrelated secondary skill tables are not\n * merged. gemAt returns a fresh object keyed by cols, or null for invalid input.\n */\nconst GEM_DATA = {\n${body}\n};\n\nfunction gemAt(slug, level) {\n  const gem = GEM_DATA[slug];\n  if (!gem || !Number.isInteger(level) || level < 1 || level > gem.mx) return null;\n  const row = gem.rows[level - 1];\n  const result = {};\n  for (let i = 0; i < gem.cols.length; i++) result[gem.cols[i]] = row[i];\n  return result;\n}\n`;
}

async function main() {
  const listing = JSON.parse(await readFile(LISTING, 'utf8'));
  const unique = new Set(listing.map(entry => slugFor(entry.href))).size;
  if (!listing.length || unique !== listing.length) {
    throw new Error(`Listing has ${listing.length} entries but only ${unique} unique slugs`);
  }
  const expectArg = optionValue('expect');
  if (expectArg && (listing.length !== Number(expectArg) || unique !== Number(expectArg))) {
    throw new Error(`Expected ${expectArg} unique listing entries; received ${listing.length}`);
  }
  const { pages, failures, downloaded, cached } = await loadPages(listing, {
    offline: args.has('--offline'), refresh: args.has('--refresh')
  });
  console.log(`Cache: ${cached}; fetched: ${downloaded}; parsed pages: ${pages.size}; failures: ${failures.length}`);
  if (failures.length) {
    await atomicWrite(path.join(CACHE, 'failures.json'), `${JSON.stringify(failures, null, 2)}\n`);
    throw new Error(`${failures.length} page fetch(es) failed; rerun to resume`);
  }
  if (args.has('--fetch-only')) return;
  if (only.size) throw new Error('--only is for --fetch-only; refusing to write a partial data module');
  const data = {};
  let totalRows = 0;
  for (const entry of listing) {
    const slug = slugFor(entry.href);
    const gem = parseGem(pages.get(slug), entry);
    // 'lvl' is the only universal column; LEVELS-ONLY utility gems have no stat columns.
    if (!gem.cols.includes('lvl')) {
      throw new Error(`${slug}: required lvl column missing`);
    }
    if (new Set(gem.cols).size !== gem.cols.length) throw new Error(`${slug}: duplicate output columns`);
    if (gem.rows.length !== gem.mx || gem.rows.some((row, index) => row.length !== gem.cols.length || row[gem.cols.indexOf('lvl')] !== index + 1)) {
      throw new Error(`${slug}: invalid generated rows`);
    }
    data[slug] = gem;
    totalRows += gem.mx;
  }
  const output = renderModule(data);
  await atomicWrite(OUTPUT, output);
  console.log(`Generated ${Object.keys(data).length} gems (${totalRows} level rows); failures: 0`);
  if (levelIssues.length) {
    console.log(`Repaired level columns (${levelIssues.length}):`);
    for (const issue of levelIssues) console.log(`  ${issue}`);
  }
  console.log(`Wrote ${OUTPUT} (${Buffer.byteLength(output).toLocaleString('en-US')} bytes)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.stack || error);
    process.exitCode = 1;
  });
}
