#!/usr/bin/env node
/**
 * Add gem records to src/gems-reference.js without touching the records already there.
 *
 * The reference module is one object literal: GEM_DATA[slug] = {n,c,l,t,mx,cols,rows}.
 * New gems (a second PoEDB listing, e.g. the support gems) are produced by
 * tools/scrape-gems.mjs into its own module, and this tool folds those records into the
 * shipped file, validating each one first so a bad scrape can never land.
 *
 * Usage:
 *   node tools/extend-gems-reference.mjs --add <generated-module.js> [--dry-run]
 *
 * Refuses, and changes nothing, when a slug already exists, a record fails the schema
 * the engine reads (colour in R/G/B/X, rows length equals mx, rows start at level 1,
 * cols unique, every row aligned), or the object literal cannot be read back. Run with
 * --dry-run to see the summary without writing.
 */
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const inline = argv.find(arg => arg.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : fallback;
};
const addFile = option('add', '');
const target = path.resolve(option('into', path.join(ROOT, 'src', 'gems-reference.js')));
if (!addFile) {
  console.error('usage: node tools/extend-gems-reference.mjs --add <generated-module.js> [--into <file>] [--dry-run]');
  process.exit(2);
}

/** Pull the GEM_DATA object literal out of a module and parse it as JSON. */
function readData(file) {
  const src = readFileSync(file, 'utf8');
  const at = src.indexOf('const GEM_DATA = {');
  if (at < 0) throw new Error(`${file}: no "const GEM_DATA = {" marker`);
  let depth = 0, end = -1;
  for (let i = src.indexOf('{', at); i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (!depth) { end = i + 1; break; }
    }
  }
  if (end < 0) throw new Error(`${file}: GEM_DATA literal is not balanced`);
  return JSON.parse(src.slice(src.indexOf('{', at), end));
}

const shipped = readData(target);
const incoming = readData(addFile);
const problems = [];
const accepted = [];
for (const [slug, gem] of Object.entries(incoming)) {
  if (shipped[slug]) { problems.push(`${slug}: already in the reference (refusing to overwrite)`); continue; }
  if (!gem || typeof gem !== 'object') { problems.push(`${slug}: not an object`); continue; }
  for (const key of ['n', 'c', 'l', 't', 'mx', 'cols', 'rows']) {
    if (gem[key] === undefined) problems.push(`${slug}: missing ${key}`);
  }
  if (!['R', 'G', 'B', 'X'].includes(gem.c)) problems.push(`${slug}: bad colour ${gem.c}`);
  if (!Array.isArray(gem.t) || !gem.t.length) problems.push(`${slug}: no tags`);
  if (!Number.isInteger(gem.mx) || gem.mx < 1) problems.push(`${slug}: bad mx ${gem.mx}`);
  if (!Array.isArray(gem.cols) || !gem.cols.includes('lvl')) problems.push(`${slug}: cols must include lvl`);
  if (gem.cols && new Set(gem.cols).size !== gem.cols.length) problems.push(`${slug}: duplicate columns`);
  if (!Array.isArray(gem.rows) || gem.rows.length !== gem.mx) problems.push(`${slug}: rows ${gem.rows?.length} != mx ${gem.mx}`);
  else if (gem.rows.some((row, i) => !Array.isArray(row) || row.length !== gem.cols.length || row[gem.cols.indexOf('lvl')] !== i + 1)) {
    problems.push(`${slug}: rows are not level-aligned with cols`);
  }
  if (!/^[a-z0-9-]+$/.test(slug)) problems.push(`${slug}: slug is not lowercase-hyphenated`);
  accepted.push(slug);
}

const addedRows = accepted.reduce((sum, slug) => sum + incoming[slug].mx, 0);
console.log(`${addFile}: ${Object.keys(incoming).length} records, ${accepted.length} accepted, ${addedRows} level rows`);
console.log(`reference before: ${Object.keys(shipped).length} gems; after: ${Object.keys(shipped).length + accepted.length}`);
if (problems.length) {
  console.error(`${problems.length} problem(s), nothing written:`);
  for (const problem of problems.slice(0, 25)) console.error('  ' + problem);
  process.exit(1);
}
if (!accepted.length) {
  console.error('nothing to add');
  process.exit(1);
}
if (argv.includes('--dry-run')) {
  console.log('dry run, nothing written. added slugs (first 20): ' + accepted.slice(0, 20).join(', '));
  process.exit(0);
}

const merged = { ...shipped };
// Append, never reorder: shipped records keep their order, new ones arrive sorted, so the
// written module reads as an append and every module generated from the reference
// (gem-quality.js) keeps its byte order too.
for (const slug of [...accepted].sort()) merged[slug] = incoming[slug];
const ordered = {};
for (const slug of Object.keys(merged)) ordered[slug] = merged[slug];

const src = readFileSync(target, 'utf8');
const at = src.indexOf('const GEM_DATA = {');
const literalStart = src.indexOf('{', at);
let depth = 0, literalEnd = -1;
for (let i = literalStart; i < src.length; i++) {
  if (src[i] === '{') depth++;
  else if (src[i] === '}') { depth--; if (!depth) { literalEnd = i + 1; break; } }
}
const body = Object.entries(ordered).map(([slug, gem]) => `${JSON.stringify(slug)}:${JSON.stringify(gem)}`).join(',');
const date = new Date().toISOString().slice(0, 10);
const header = src.slice(0, src.indexOf('const GEM_DATA'))
  .replace(/^\/\/ Skill gem reference - generated by merge-gems\.mjs from PoEDB \(poedb\.tw\/us\/Skill_Gems\) data,/,
    `// Skill gem reference - PoEDB skill and support gem data (poedb.tw), joined by tools/extend-gems-reference.mjs,`)
  .replace(/\/\/ slices scraped \d{4}-\d\d-\d\d\. Source of truth: gems-listing\.json \(\d+ gems\)\./,
    `// scraped 2026-12-03, supports added ${date}. Source of truth: gems-listing.json plus the Support_Gems listing.`);
const output = `${header}const GEM_DATA = {${body}};\n` + src.slice(literalEnd);
const temporary = `${target}.tmp-${process.pid}`;
writeFileSync(temporary, output, 'utf8');
renameSync(temporary, target);

const check = readData(target);
if (Object.keys(check).length !== Object.keys(ordered).length) {
  throw new Error('written module does not read back with the expected count');
}
console.log(`wrote ${target}: ${Object.keys(check).length} gems (${accepted.length} new records, ${addedRows} new level rows)`);
