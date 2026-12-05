#!/usr/bin/env node
/**
 * Parse a PoEDB gem listing page into the listing JSON that the rest of the gem
 * pipeline reads (gems-listing.json for the shipped 564 active gems, and a second
 * listing for support gems).
 *
 * The listing shape is fixed and must stay identical to gems-listing.json:
 *   [{ name, href, cls, req, tags }]
 *   name  display name, e.g. "Chance to Bleed Support"
 *   href  PoEDB page path after /us/, e.g. "Chance_to_Bleed_Support" (the scraper
 *         slugs it: lowercase, underscores to hyphens)
 *   cls   the socket colour class word from the anchor class gem_red|gem_green|gem_blue,
 *         exactly as the shipped gems-listing.json stores it (the shipped file also has
 *         a handful of rows where the old scraper caught the tag div instead - "tags")
 *   req   required level as a string ("" when PoEDB prints none)
 *   tags  the listing tag line, comma separated, e.g. "Attack, Physical, Support"
 *
 * Usage:
 *   node tools/scrape-gem-listing.mjs --page Support_Gems
 *       fetch https://poedb.tw/us/Support_Gems and write the listing
 *   node tools/scrape-gem-listing.mjs --page Skill_Gems --out <file>
 *   node tools/scrape-gem-listing.mjs --html <cached page> --out <file>
 *   node tools/scrape-gem-listing.mjs --check <listing.json> --page Skill_Gems
 *       re-parse the page and diff it against an existing listing (a gate: the
 *       parser must reproduce the shipped listing before a new one is trusted)
 *
 * No dependencies. Network is a single request.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TEMP = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode')
  : path.join(ROOT, '.cache');
const SOURCE = 'https://poedb.tw/us/';

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const inline = argv.find(arg => arg.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : fallback;
};
const has = name => argv.includes(`--${name}`);

const page = option('page', 'Support_Gems');
const outFile = option('out', path.join(TEMP, `gems-${page.toLowerCase().replace(/[^a-z]+/g, '-')}-listing.json`));
const htmlFile = option('html', '');
const checkFile = option('check', '');

/**
 * Pull every gem row out of a listing page. Rows look like:
 *   <tr data-filters="Attack, ..."><td><a class="gem_red" href="/us/X"><img ...></a>
 *   <td><a class="gem_red" href="/us/X">Name</a> (1)<div class="gem_tags small">Tags</div>
 * The name is taken from the last gem anchor in the row (the icon anchor comes first),
 * so a page that adds or removes a leading cell still parses.
 */
function parseListing(html) {
  const rows = [];
  const seen = new Set();
  for (const part of html.split(/<tr data-filters=/).slice(1)) {
    const chunk = part.slice(0, 4000);
    const anchors = [...chunk.matchAll(/<a class="gem_(red|green|blue|any)"[^>]*href="\/us\/([^"?#]+)"[^>]*>([^<]*)</g)];
    const named = anchors.filter(a => a[3].trim());
    if (!named.length) continue;
    const [, clsMatch, href, name] = named[named.length - 1];
    if (seen.has(href)) continue;
    seen.add(href);
    const tags = /<div class="gem_tags small">([^<]*)<\/div>/.exec(chunk);
    const req = new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</a>\\s*\\((\\d+)\\)`).exec(chunk);
    rows.push({
      name: name.trim(),
      href,
      cls: clsMatch,
      req: req ? req[1] : '',
      tags: tags ? tags[1].trim() : '',
    });
  }
  return rows;
}

async function atomicWrite(file, contents) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}`;
  await writeFile(temporary, contents, 'utf8');
  await rename(temporary, file);
}

const html = htmlFile ? await readFile(htmlFile, 'utf8')
  : await (await fetch(`${SOURCE}${page}`, { headers: { 'user-agent': 'Mozilla/5.0 (atlas-of-worlds data tool)' } })).text();
const rows = parseListing(html);
if (!rows.length) {
  console.error(`no gem rows found on ${page} - the listing markup changed`);
  process.exit(1);
}

const byColour = rows.reduce((all, row) => (all[row.cls] = (all[row.cls] || 0) + 1, all), {});
console.log(`${page}: ${rows.length} gems, colours ${JSON.stringify(byColour)}`);
const noReq = rows.filter(row => !row.req).length;
if (noReq) console.log(`  rows without a printed required level: ${noReq}`);

await atomicWrite(outFile, JSON.stringify(rows, null, 0));
console.log(`wrote ${outFile}`);

if (checkFile) {
  const shipped = JSON.parse(await readFile(checkFile, 'utf8'));  const before = new Set(shipped.map(row => row.href));
  const now = new Set(rows.map(row => row.href));
  const missing = [...before].filter(href => !now.has(href));
  const added = [...now].filter(href => !before.has(href));
  const changed = rows.filter(row => {
    const old = shipped.find(entry => entry.href === row.href);
    return old && (old.name !== row.name || old.cls !== row.cls || String(old.req) !== String(row.req) || old.tags !== row.tags);
  }).map(row => row.href);
  console.log(`check against ${checkFile}: ${shipped.length} shipped, ${missing.length} missing, ${added.length} added, ${changed.length} changed`);
  if (missing.length) console.log('  missing:', missing.slice(0, 12).join(', '));
  if (added.length) console.log('  added:', added.slice(0, 12).join(', '));
  if (changed.length) console.log('  changed:', changed.slice(0, 12).join(', '));
  if (missing.length) console.log(`  note: ${missing.length} shipped entries are not on this listing page - PoEDB spreads utility and Exceptional gems over several pages, that is not a parser failure`);
  if (changed.length) {
    console.error('listing parser does not reproduce the shipped listing - do not trust the new listing yet');
    process.exit(1);
  }
  console.log('listing parser reproduces the shipped listing for every shared entry');
}
