// Extracts the "Additional Effects From Quality" block of every shipped skill gem
// from the offline PoEDB page cache (the one tools/scrape-gems.mjs populates) and
// writes src/gem-quality.js: GEM_QUALITY[slug] = [[kind, ranges, text], ...].
//
// PoEDB renders each quality line as <div class="qualityMod"> with its numbers in
// <span class="mod-value">(min—max)</span> pairs, the dash itself nested in a
// <span class="ndash"> - flatten that first or the mod-value regex closes early.
// The pair spans quality 0% to quality 20%, so a gem at quality q reads
// min + (max - min) * q / 20. The extractor keeps the exact line text with '@'
// where each number sat, so the UI can render the line back at the gem's quality.
//
// kind marks what the engine may consume; everything else stays a display line:
//   more / more:fire|cold|lightning|chaos|physical / more:attack / more:spell
//     -> more-multiplier on the gem's own damage; the attack/spell/projectile/area
//        variants only when the gem carries that tag
//   dmg    -> plain "increased Damage" on the skill itself
//   speed  -> attack/cast speed multiplier
//   other  -> shown in the panel, not simulated (projectiles, radius, cooldown,
//             minions, conditions the model does not track)
// Lines with more than one number pair are always 'other': several effects share
// one div and cannot be attributed to one hook safely.
//
// A quality line gated on a state this model does not track at all is 'other' too:
// an enemy's ailments or their shock/chill effect, a Brand, distance, another
// sub-effect of the skill (Aftershock, Explosion, Shockwave, a Debuff), or a freeze
// simulated as extra damage. A line gated on the gem's OWN resource (charges, stages,
// trauma, piercing) is applied unconditionally - that is the documented approximation,
// because a quality line that changed nothing would read to the player as a bug.
//
//   node tools/extract-gem-quality.mjs            # from %LOCALAPPDATA%/Temp/opencode/gems-cache
//   GEMS_CACHE=<dir> node tools/extract-gem-quality.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TEMP = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode')
  : path.join(ROOT, '.cache');
const CACHE = process.env.GEMS_CACHE || path.join(TEMP, 'gems-cache');
const OUTPUT = process.env.GEM_QUALITY_OUTPUT || path.join(ROOT, 'src', 'gem-quality.js');

// Ordered rules, first match wins; tested against the line text ('@' = number pair).
// Lines the engine must not multiply - see the kind notes above.
const DISPLAY = [
  /as though dealing/i,
  /with (Bleeding|Ignite|Poison|Scourge|Wither)/i,
  /Branded Enemy|Burning enemies|on Full Life|Stunned|Chill Effect|Shock Effect|Elemental Ailment on the Enemy/i,
  /closer targets|dissipate|per previous Projectile|currently waiting|Main Hand/i,
  /^(Aftershock|Explosion|Shattering Spikes|Burning Damage|Debuff|Final Burst|Shockwave)\b/
];

const RULES = [
  // Type- and slot-gated "more" lines come before the catch-all.
  [/more (Fire|Cold|Lightning|Chaos|Physical) Damage/i, m => 'more:' + m[1].toLowerCase()],
  [/more Attack Damage/i, () => 'more:attack'],
  [/more Spell Damage/i, () => 'more:spell'],
  [/more Projectile Damage/i, () => 'more:projectile'],
  [/more Area Damage/i, () => 'more:area'],
  [/more [A-Za-z,' -]*Damage/i, () => 'more'],
  // Only the skill's own "increased Damage" - Totem/Minion/enemy-taken variants end
  // in other words and fall through to display.
  [/@% increased Damage$/, () => 'dmg'],
  [/more (Attack|Cast) Speed/i, () => 'speed'],
  [/increased (Attack|Cast) Speed/, () => 'speed'],
  [/Fires Projectiles @% faster/, () => 'speed']
];

function decode(raw) {
  return raw.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&rsquo;/g, '’')
    .replace(/&hellip;/g, '…').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/"/g, '"');
}

// Returns [{text, ranges:[[min,max,plus?],...]}] or null. Reuses the qualityMod div
// structure PoEDB renders under "Additional Effects From Quality:".
export function parseQualityBlock(html) {
  const marker = html.indexOf('Additional Effects From Quality');
  if (marker < 0) return null;
  const segment = html.slice(marker, marker + 4000);
  const div = /<div class="qualityMod">([\s\S]*?)<\/div>/g;
  const lines = [];
  let match;
  while ((match = div.exec(segment))) {
    // Flatten the em-dash span first: it nests inside mod-value.
    let raw = match[1].replace(/<span class="ndash">—<\/span>/g, '—');
    raw = raw.replace(/<span class=['"]mod-value['"]>([\s\S]*?)<\/span>/g,
      (_, inner) => '\u0001' + inner.replace(/<[^>]+>/g, '') + '\u0002');
    raw = decode(raw.replace(/<[^>]+>/g, '').replace(/<br\s*\/?>/gi, ' ')).replace(/\s+/g, ' ').trim();
    if (!raw) continue;
    const filled = raw.match(/\u0001([\s\S]*?)\u0002/g) || [];
    const text = raw.replace(/\u0001[\s\S]*?\u0002/g, '@').trim();
    const ranges = [];
    for (const chunk of filled) {
      let value = chunk.slice(1, -1).trim();
      const plus = value.startsWith('+');
      value = value.replace(/^\+/, '').replace(/[()\s]+$/g, '');
      const pair = value.match(/^\(?(-?\d+(?:\.\d+)?)\s*(?:—|-|–)\s*(-?\d+(?:\.\d+)?)\)?$/);
      if (pair) {
        const min = Number((plus ? '+' : '') + pair[1]);
        const max = Number((plus ? '+' : '') + pair[2]);
        ranges.push(plus ? [min, max, 1] : [min, max]);
      }
    }
    if (!text) continue;
    lines.push({ text, ranges });
  }
  return lines.length ? lines : null;
}

function classify(line) {
  if (line.ranges.length !== 1) return 'other';
  if (DISPLAY.some(pattern => pattern.test(line.text))) return 'other';
  for (const [pattern, kind] of RULES) {
    const hit = pattern.exec(line.text);
    if (hit) return kind(hit);
  }
  return 'other';
}

function main() {
  const reference = readFileSync(path.join(ROOT, 'src', 'gems-reference.js'), 'utf8');
  const context = vm.createContext({});
  vm.runInContext(reference, context);
  const gems = JSON.parse(vm.runInContext('JSON.stringify(GEM_DATA)', context));

  const quality = {};
  const census = new Map();
  let lines = 0, hooked = 0, skipped = 0, missing = [];
  for (const [slug, gem] of Object.entries(gems)) {
    // Support gems are in the reference too, but PoEDB gives them no "Additional Effects
    // From Quality" block: their quality column is the gem's own experience or cooldown
    // bonus, not a scaling of the supported skill. Modelling support quality is a separate
    // step (docs/BACKLOG.md), so they are skipped here rather than reported as missing.
    if ((gem.t || []).includes('Support')) continue;
    const file = path.join(CACHE, slug + '.html');
    if (!existsSync(file)) { missing.push(slug); continue; }
    const parsed = parseQualityBlock(readFileSync(file, 'utf8'));
    if (!parsed) { missing.push(slug); continue; }
    const rows = [];
    for (const line of parsed) {
      if (!line.ranges.length) { skipped++; continue; } // "Quality has no effect" & friends
      const kind = classify(line);
      if (kind !== 'other') hooked++;
      rows.push([kind, line.ranges, line.text]);
      census.set(kind, (census.get(kind) || 0) + 1);
      lines++;
    }
    if (rows.length) quality[slug] = rows;
  }

  if (missing.length) {
    console.error('Missing quality blocks for:', missing.join(', '));
    process.exitCode = 1;
  }
  const header = `// Skill gem quality - generated by tools/extract-gem-quality.mjs from the
// "Additional Effects From Quality" blocks of PoEDB gem pages (cache of 2026-12-04).
// Schema: GEM_QUALITY[slug] = [[kind, ranges, text], ...]; a range [min, max, plus?]
// spans quality 0% to 20%, so a gem at quality q reads min + (max - min) * q / 20,
// and the optional plus flag marks PoEDB lines that render with a leading '+'.
// kind: more|more:<type>|more:attack|more:spell|more:projectile|more:area|dmg|speed drive
// the engine (the tagged kinds only when the gem carries that tag); every
// row, whatever its kind, also renders as a panel line by replacing each '@' in
// text with the number at the gem's quality.
const GEM_QUALITY = `;
  const body = JSON.stringify(quality, (key, value) => Array.isArray(value) ? value : value);
  writeFileSync(OUTPUT, header + body + ';\n', 'utf8');
  console.log('gems with quality:', Object.keys(quality).length, '/', Object.keys(gems).length);
  console.log('lines:', lines, 'hooked:', hooked, 'skipped (no numbers):', skipped);
  console.log('kinds:', [...census.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => k + '=' + n).join(' '));
  console.log('wrote', OUTPUT);
}

// Importing the module (tools/test-gem-quality-data.mjs) only brings the parser;
// main runs for the CLI.
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) main();
