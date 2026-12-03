import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

// Usage: node tools/fetch-gem-icons.mjs [--listing <json>] [--cache <dir>] [--out <file>]
//                                [--delay <ms>] [--limit <n>] [--force] [--quiet]
//
// Reads a gem listing (a JSON array of { name, href, cls, req, tags } objects, one per
// skill gem), opens each gem's PoEDB page (poedb.tw/us/<href>), takes the item icon the
// page draws under Art/2DItems/Gems/, downloads it, and rewrites src/gems-art.js:
//
//   const GEM_ICON  slug  -> shared icon key
//   const GEM_ART   key   -> "data:<type>;base64,....", the bytes exactly as served
//
// The icon is the gem's inventory art, not the larger skill art the page also lists, so
// it is the picture the gem tooltips and the socket grid want. Gems that share an icon
// (every alternate quality / transfigured variant does) share one key, so each distinct
// image is stored once and src/gems-art.js stays small. Look an icon up with
// GEM_ART[GEM_ICON[slug]].
//
// Requests are sequential and rate limited (--delay, default 400ms) because the pages are
// a wiki, not an API. Every response is cached under --cache (default
// $GEM_ICON_CACHE or <tmpdir>/gem-icons-cache), so an interrupted run resumes where it
// stopped: re-running only fetches what is missing. --force refetches everything.
//
// The gem listing itself is not checked in; pass --listing (or set GEM_LISTING).

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const at = argv.indexOf(name);
  return at === -1 || at + 1 >= argv.length ? fallback : argv[at + 1];
};
const listingPath = path.resolve(option('--listing', process.env.GEM_LISTING || path.join(root, 'gems-listing.json')));
const cacheDir = path.resolve(option('--cache', process.env.GEM_ICON_CACHE || path.join(os.tmpdir(), 'gem-icons-cache')));
const outPath = path.resolve(option('--out', path.join(root, 'src', 'gems-art.js')));
const delay = Math.max(0, Number(option('--delay', '400')) || 0);
const limit = argv.includes('--limit') ? Number(option('--limit', '0')) : Infinity;
const force = argv.includes('--force');
const quiet = argv.includes('--quiet');

const PAGE_BASE = 'https://poedb.tw/us/';
const USER_AGENT = 'fetch-gem-icons/1.0 (atlas-of-worlds; PoEDB gem icons)';
// Gem item art lives under Art/2DItems/Gems/ on the CDN; the skill icons a page also
// lists (Art/2DArt/SkillIcons/...) are a different, larger picture.
const ICON_PATTERN = /^https:\/\/[^/]+\/image\/Art\/2DItems\/Gems\/[^"]+\.webp$/;
const GEM_PREFIX = '/image/Art/2DItems/Gems/';
const RETRIES = 3;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function atomic(file, data) {
  const tmp = file + '.tmp';
  writeFileSync(tmp, data);
  renameSync(tmp, file);
}

// The cache holds the resolved icon URL per gem page (so a rerun does not walk 564
// pages again) and every image byte, named by a hash of its URL.
const cache = { pages: {}, art: {} };
const indexFile = path.join(cacheDir, 'index.json');
function loadCache() {
  try {
    const saved = JSON.parse(readFileSync(indexFile, 'utf8'));
    if (saved && saved.version === 1) {
      cache.pages = saved.pages || {};
      cache.art = saved.art || {};
    }
  } catch {}
}
function saveCache() {
  atomic(indexFile, JSON.stringify({ version: 1, pages: cache.pages, art: cache.art }));
}

async function request(url, asText) {
  let failure = null;
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(60000) });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return asText ? await response.text() : Buffer.from(await response.arrayBuffer());
    } catch (error) {
      failure = error;
      await sleep(delay * 2 * (attempt + 1));
    }
  }
  throw new Error(url + ': ' + (failure && failure.message));
}

function iconFromPage(html) {
  // The gem card wraps its item art in div.itemboximage, item icon first. If that box is
  // ever rearranged, the page's og:image points at the same icon.
  const box = html.indexOf('<div class="itemboximage">');
  const sources = [];
  if (box !== -1) {
    for (const match of html.slice(box, box + 4000).matchAll(/<img[^>]*\bsrc="([^"]+)"/g)) sources.push(match[1]);
  }
  const meta = html.match(/<meta property="og:image" content="([^"]+)"/);
  if (meta) sources.push(meta[1]);
  for (const source of sources) if (ICON_PATTERN.test(source)) return source;
  return null;
}

function artFile(url) {
  return path.join(cacheDir, 'art', createHash('sha256').update(url).digest('hex').slice(0, 24) + '.webp');
}

// A cached entry counts only when its file is still there with the length it was stored
// with; anything else is fetched again.
function cached(url) {
  const entry = cache.art[url];
  if (!entry) return null;
  const file = artFile(url);
  try {
    if (!existsSync(file) || statSync(file).size !== entry.bytes) return null;
    const bytes = readFileSync(file);
    if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) return null;
    return { bytes, type: entry.type, sha256: entry.sha256 };
  } catch {
    return null;
  }
}

const listing = JSON.parse(readFileSync(listingPath, 'utf8').replace(/\r\n/g, '\n'));
if (!Array.isArray(listing) || !listing.some(gem => gem && typeof gem.href === 'string')) {
  throw new Error('Expected a gem listing: a JSON array of objects with an href.');
}
const gems = listing.filter(gem => gem && typeof gem.href === 'string' && gem.href).slice(0, limit === Infinity ? undefined : limit);
if (!existsSync(cacheDir)) mkdirSync(cacheDir, { recursive: true });
if (!existsSync(path.join(cacheDir, 'art'))) mkdirSync(path.join(cacheDir, 'art'), { recursive: true });
loadCache();

const started = Date.now();
const resolved = [];
const missing = [];
let pages = 0, downloads = 0;
for (const [index, gem] of gems.entries()) {
  const slug = gem.href;
  let icon = cache.pages[slug];
  if (icon === undefined || force) {
    await sleep(delay);
    const html = await request(PAGE_BASE + slug, true);
    icon = html === null ? null : iconFromPage(html);
    cache.pages[slug] = icon;
    saveCache();
    pages++;
    if (!quiet && pages % 25 === 0) console.log('pages', pages + '/' + gems.length);
  }
  if (!icon) {
    missing.push(slug);
    if (!quiet) console.log('no icon found for ' + slug);
    continue;
  }
  let art = force ? null : cached(icon);
  if (!art) {
    await sleep(delay);
    const bytes = await request(icon, false);
    if (bytes === null) {
      missing.push(slug);
      if (!quiet) console.log('icon 404 for ' + slug + ': ' + icon);
      continue;
    }
    const type = 'image/webp';
    art = { bytes, type, sha256: createHash('sha256').update(bytes).digest('hex') };
    atomic(artFile(icon), bytes);
    cache.art[icon] = { file: path.basename(artFile(icon)), bytes: bytes.length, type, sha256: art.sha256 };
    saveCache();
    downloads++;
  }
  resolved.push({ slug, icon, ...art });
}

// Identical images are stored once: the key is the art path of the first gem (in art path
// order) that uses them, so it stays stable and readable.
const byHash = new Map();
for (const entry of resolved) {
  if (!byHash.has(entry.sha256)) byHash.set(entry.sha256, []);
  byHash.get(entry.sha256).push(entry);
}
const keyOf = entry => entry.icon.slice(entry.icon.indexOf(GEM_PREFIX) + GEM_PREFIX.length);
const gemIcon = {}, gemArt = {};
for (const group of byHash.values()) {
  const paths = group.map(keyOf).sort();
  const key = paths[0];
  const first = group[0];
  gemArt[key] = 'data:' + first.type + ';base64,' + first.bytes.toString('base64');
  for (const entry of group) gemIcon[entry.slug] = key;
}
const sortedIcon = Object.fromEntries(Object.keys(gemIcon).sort().map(slug => [slug, gemIcon[slug]]));
const sortedArt = Object.fromEntries(Object.keys(gemArt).sort().map(key => [key, gemArt[key]]));

const types = new Set(resolved.map(entry => entry.type));
const rawBytes = [...byHash.values()].reduce((sum, group) => sum + group[0].bytes.length, 0);
const listingName = path.basename(listingPath);
atomic(outPath,
  '// Generated from the PoEDB gem pages of ' + listingName + ' by tools/fetch-gem-icons.mjs. Do not edit.\n' +
  '// One entry per distinct gem icon (gems sharing art share one key), bytes as served.\n' +
  '// GEM_ICON: gem slug (the PoEDB page name) -> GEM_ART key.\n' +
  '// GEM_ART: icon key (Art/2DItems/Gems/ with the prefix stripped) -> "data:' +
  'image/webp;base64,..." data URI.\n' +
  'const GEM_ICON=' + JSON.stringify(sortedIcon) + ';\n' +
  'const GEM_ART=' + JSON.stringify(sortedArt) + ';\n');

const outSize = statSync(outPath).size;
if (missing.length) atomic(path.join(cacheDir, 'missing.json'), JSON.stringify(missing, null, 1) + '\n');
console.log('Wrote ' + path.relative(root, outPath).replace(/\\/g, '/') + ' (' + outSize + ' bytes).');
console.log('gems', gems.length, 'icons', resolved.length, 'distinct', Object.keys(sortedArt).length,
  'missing', missing.length, 'types', [...types].join(','));
console.log('unique image bytes', rawBytes, 'dedupe', resolved.length ?
  (resolved.length / Object.keys(sortedArt).length).toFixed(2) + ' gems per image' : 'n/a');
console.log('page fetches', pages, 'image fetches', downloads, 'in', ((Date.now() - started) / 1000).toFixed(1) + 's');