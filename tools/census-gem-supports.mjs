#!/usr/bin/env node
/**
 * Census of what PoEDB support-gem level tables actually contain, written to shape the
 * classification law in tools/extract-gem-supports.mjs. It reads the cached support pages
 * (the same cache tools/scrape-gems.mjs fills) and reports:
 *   - which level-table columns exist (requirement columns vs effect sentence columns)
 *   - the effect sentence families, with counts, after replacing numbers with @
 *   - how many supports carry each family, and how many effect columns are numeric
 *   - which supports carry an "cannot be used with" exclusion line
 * The output is a starting map for the extractor, not a shipped artifact; keeping it in
 * the repo means the law can be re-checked whenever the scrape is refreshed.
 *
 * Usage: node tools/census-gem-supports.mjs [--cache <dir>] [--listing <support listing>]
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const TEMP = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode') : '.cache';
const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const inline = argv.find(arg => arg.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : fallback;
};
const CACHE = option('cache', process.env.GEMS_CACHE || path.join(TEMP, 'gems-cache'));
const listingPath = option('listing', process.env.GEMS_SUPPORT_LISTING || path.join(TEMP, 'gems-support-listing.json'));

const slugFor = href => String(href).toLowerCase().replace(/_/g, '-').replace(/[^a-z0-9-]/g, '');
const listing = JSON.parse(readFileSync(listingPath, 'utf8'));

/** Pick the level-effect table: the one whose first header cell is Level. */
function levelTable(html) {
  for (const match of html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)) {
    const head = [...match[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map(h => h[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim());
    if (head.length >= 3 && /^Level$/i.test(head[0]) && head.some(h => /Experience/i.test(h))) return head;
  }
  return null;
}

const families = new Map();
const columns = new Map();
const showAll = argv.includes('--all');
let withTable = 0, missing = [];
let effectsTotal = 0, nonNumeric = 0;
const exclusions = [];
for (const entry of listing) {
  const file = path.join(CACHE, `${slugFor(entry.href)}.html`);
  if (!existsSync(file)) { missing.push(entry.href); continue; }
  const head = levelTable(readFileSync(file, 'utf8'));
  if (!head) { missing.push(entry.href + ' (no level table)'); continue; }
  withTable++;
  for (const column of head) {
    if (/^(Level|Experience)$/i.test(column)) continue;
    columns.set(column.replace(/\d+(\.\d+)?/g, '@'), (columns.get(column.replace(/\d+(\.\d+)?/g, '@')) || 0) + 1);
    if (/^(Requires Level|Str|Dex|Int|Str\/Dex|Str\/Int|Dex\/Int|Str\/Dex\/Int)$/i.test(column)) continue;
    effectsTotal++;
    if (!/\d/.test(column)) { nonNumeric++; continue; }
    const family = column.replace(/\d+(\.\d+)?/g, '@').replace(/\s+/g, ' ');
    const seen = families.get(family) || { count: 0, gems: [] };
    seen.count++;
    if (seen.gems.length < 3) seen.gems.push(entry.href);
    families.set(family, seen);
  }
  const page = readFileSync(file, 'utf8');
  const excl = page.match(/can ?not be used with ([^<.]{3,200})/i) || page.match(/Excludes:? ?([^<.]{3,160})/i);
  if (excl) exclusions.push({ href: entry.href, text: excl[1].replace(/<[^>]+>/g, ' ').trim().slice(0, 120) });
}

console.log(`listing ${listing.length} supports · pages with a level table: ${withTable} · missing: ${missing.length}`);
if (missing.length) console.log('missing:', missing.slice(0, 10).join(', '));
console.log(`effect columns: ${effectsTotal} (${nonNumeric} carry no number)`);
console.log(`supports with an exclusion line: ${exclusions.length}`);
console.log(`\ndistinct effect sentence families: ${families.size} (top 40 by count)`);
for (const [family, info] of [...families].sort((a, b) => b[1].count - a[1].count)) {
  if (!showAll && info.count < 3) continue;
  console.log(`  ${String(info.count).padStart(3)}x  ${family.slice(0, 110)}   [${info.gems.join(', ')}]`);
}
console.log(`\ndistinct column names: ${columns.size} (top 25)`);
for (const [column, count] of [...columns].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${String(count).padStart(3)}x  ${column.slice(0, 90)}`);
