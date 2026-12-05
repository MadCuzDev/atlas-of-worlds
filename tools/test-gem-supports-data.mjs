// Validates the shipped src/gem-supports.js against src/gems-reference.js to prove the
// generated table is internally consistent and cannot crash the engine.
//   node tools/test-gem-supports-data.mjs            # normal run
//   node tools/test-gem-supports-data.mjs --offline  # accepted for consistency (no network)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OFFLINE = process.argv.includes('--offline');

// Load GEM_DATA from src/gems-reference.js
const gemSource = readFileSync(path.join(ROOT, 'src', 'gems-reference.js'), 'utf8');
assert(!/^\s*(?:import|export)\b/m.test(gemSource), 'gems-reference.js must be standalone');
const gemContext = vm.createContext({});
vm.runInContext(`${gemSource}\nglobalThis.__gemData = GEM_DATA;`, gemContext);
const GEM_DATA = JSON.parse(vm.runInContext('JSON.stringify(GEM_DATA)', gemContext));

// Load GEM_SUPPORTS from src/gem-supports.js
const supportSource = readFileSync(path.join(ROOT, 'src', 'gem-supports.js'), 'utf8');
assert(!/^\s*(?:import|export)\b/m.test(supportSource), 'gem-supports.js must be standalone');
const supportContext = vm.createContext({});
vm.runInContext(`${supportSource}\nglobalThis.__gemSupports = GEM_SUPPORTS;`, supportContext);
const GEM_SUPPORTS = JSON.parse(vm.runInContext('JSON.stringify(GEM_SUPPORTS)', supportContext));

// Bookkeeping columns that must never have a kind or display reference
const BOOKKEEPING = /^(lvl|req|str|dex|int|mis|x|mana|xp|weight|dur|radius|range|aspd|spd|cooldown|quality_col|quality_desc|act|quest|npc|character|desc|version|changes|source|ingredient|offer|charge_gen|cost_reservation_multiplier|cost_reservation_multiplier_summary|triggeredsupport|trigger_chance|totem_count|mine_count|max_count|count|mode|summons|reservation|reservation_type|reservation_override)$/i;

// Words for state the game does not model (from extract-gem-supports.mjs STATE regex)
const STATE_WORDS = [
  'with', 'against', 'when', 'while', 'per', 'foreach', 'each', 'hit', 'hits', 'blast', 'blasts',
  'blow', 'blows', 'minion', 'ailment', 'ailments', 'bleed', 'bleeding', 'ignite', 'ignited',
  'shock', 'shocked', 'shocking', 'chill', 'chilled', 'chilling', 'freeze', 'frozen',
  'poison', 'poisoned', 'scorch', 'scorched', 'wither', 'withered', 'burn', 'burning',
  'corrupted', 'enemy', 'enemies', 'target', 'targets', 'monster', 'monsters', 'corpse', 'corpses',
  'closest', 'closer', 'further', 'distance', 'metre', 'metres', 'angle', 'position',
  'lowlife', 'fulllife', 'online', 'charged', 'charges', 'charge', 'reoccur', 'boosted',
  'exert', 'exerted', 'ruthless', 'stage', 'stages', 'intensity', 'momentum', 'trauma',
  'fortification', 'rage', 'lifetap', 'inspiration', 'unsealed', 'ward', 'valour',
  'secondform', 'mirror', 'echo', 'chain', 'fork', 'pierce', 'explosion', 'shockwave',
  'aftershock', 'spike', 'spikes', 'consecrated', 'rune', 'runes', 'wolfrider', 'ballista',
  'duration', 'cooldown', 'reservation', 'penetrat', 'resist', 'radius', 'areaofeffect',
  'size', 'width', 'frequency', 'accuracy', 'dodge', 'suppress', 'overtime', 'leech',
  'recover', 'regenerat', 'consume', 'costtype', 'experience', 'socket', 'colour',
  'corrupt', 'trigger', 'caston', 'castwhen', 'cause', 'causes', 'create', 'creates',
  'summon', 'additional', 'repeat', 'wakened', 'fury', 'adrenaline', 'effectof',
  'minimum', 'maximum', 'double'
];

// Real listing tags the engine can test
const REAL_TAGS = new Set([
  'Attack', 'Spell', 'Projectile', 'Melee', 'AoE', 'Aura', 'Curse', 'Warcry', 'Vaal',
  'Bow', 'Channelling', 'Trap', 'Mine', 'Totem', 'Mark', 'Brand', 'Minion', 'Strike'
]);

// Real damage types
const REAL_TYPES = new Set(['physical', 'fire', 'cold', 'lightning', 'chaos']);

// Kind grammar validation
function validateKind(kind, slug, colIndex) {
  if (kind === 'other') return true;
  
  // Parse kind: base|gate1,gate2,...
  // Base can be: more, inc, less, speed|attacks, speed|casts, mana, mana|less, mana|more,
  // crit, critmulti, level, quality, cap, convert, added:<type>
  // Gates are comma-separated: tags=..., types=..., from=..., to=...
  
  // Handle special bases that contain |
  let base, gatesPart;
  if (kind === 'speed|attacks' || kind.startsWith('speed|attacks|')) {
    base = 'speed|attacks';
    gatesPart = kind.slice(base.length + (kind.length > base.length ? 1 : 0));
  } else if (kind === 'speed|casts' || kind.startsWith('speed|casts|')) {
    base = 'speed|casts';
    gatesPart = kind.slice(base.length + (kind.length > base.length ? 1 : 0));
  } else if (kind.startsWith('mana|')) {
    // mana|less, mana|more - the "less"/"more" is part of the base kind
    base = kind;
    gatesPart = '';
  } else {
    const firstPipe = kind.indexOf('|');
    if (firstPipe === -1) {
      base = kind;
      gatesPart = '';
    } else {
      base = kind.slice(0, firstPipe);
      gatesPart = kind.slice(firstPipe + 1);
    }
  }
  
  const validBases = new Set([
    'more', 'inc', 'less', 'speed|attacks', 'speed|casts', 'mana', 'mana|less', 'mana|more',
    'crit', 'critmulti', 'level', 'quality', 'cap', 'convert', 'added'
  ]);
  
  if (base.startsWith('added:')) {
    const type = base.slice(6);
    if (!REAL_TYPES.has(type)) {
      throw new Error(`${slug}: column ${colIndex} has invalid added type "${type}" in kind "${kind}"`);
    }
  } else if (base === 'convert') {
    // convert|from=x|to=y (these are in gatesPart, comma-separated)
    const fromMatch = gatesPart.match(/from=([^,|]+)/);
    const toMatch = gatesPart.match(/to=([^,|]+)/);
    if (!fromMatch || !toMatch) {
      throw new Error(`${slug}: column ${colIndex} convert kind missing from/to: "${kind}"`);
    }
    if (!REAL_TYPES.has(fromMatch[1]) || !REAL_TYPES.has(toMatch[1])) {
      throw new Error(`${slug}: column ${colIndex} convert kind has invalid type: "${kind}"`);
    }
  } else if (!validBases.has(base)) {
    throw new Error(`${slug}: column ${colIndex} has unknown base kind "${base}" in "${kind}"`);
  }
  
  // Validate gates (comma-separated after the base)
  if (gatesPart) {
    const gates = gatesPart.split(',');
    for (const gate of gates) {
      if (gate.startsWith('tags=')) {
        const tags = gate.slice(5).split(/[+/]/);
        for (const tag of tags) {
          if (!REAL_TAGS.has(tag)) {
            throw new Error(`${slug}: column ${colIndex} gate references unknown tag "${tag}" in "${kind}"`);
          }
        }
      } else if (gate.startsWith('types=')) {
        const types = gate.slice(6).split(/[+/]/);
        for (const type of types) {
          if (!REAL_TYPES.has(type)) {
            throw new Error(`${slug}: column ${colIndex} gate references unknown damage type "${type}" in "${kind}"`);
          }
        }
      } else if (gate.startsWith('from=') || gate.startsWith('to=')) {
        // handled above for convert
      } else {
        throw new Error(`${slug}: column ${colIndex} has unknown gate "${gate}" in "${kind}"`);
      }
    }
  }
  
  return true;
}

// Check if a column name is a bookkeeping column
function isBookkeeping(colName) {
  return BOOKKEEPING.test(colName);
}

let failures = 0;
function fail(msg) {
  console.error('FAIL:', msg);
  failures++;
}

console.log('Validating GEM_SUPPORTS...');

// 1. Exactly 261 support slugs in GEM_SUPPORTS
const supportSlugs = Object.keys(GEM_SUPPORTS);
if (supportSlugs.length !== 261) {
  fail(`Expected exactly 261 support slugs in GEM_SUPPORTS, got ${supportSlugs.length}`);
}

// 2. Every support slug exists in GEM_DATA and carries 'Support' listing tag
let supportsInData = 0;
for (const slug of supportSlugs) {
  const gem = GEM_DATA[slug];
  if (!gem) {
    fail(`Support slug "${slug}" not found in GEM_DATA`);
    continue;
  }
  supportsInData++;
  if (!gem.t || !gem.t.includes('Support')) {
    fail(`Support slug "${slug}" in GEM_DATA does not carry 'Support' tag (tags: ${gem.t?.join(',')})`);
  }
}

// 3. Exactly 564 GEM_DATA entries do NOT carry 'Support' tag
const nonSupportCount = Object.values(GEM_DATA).filter(gem => !gem.t || !gem.t.includes('Support')).length;
if (nonSupportCount !== 564) {
  fail(`Expected exactly 564 non-support gems in GEM_DATA, got ${nonSupportCount}`);
}

console.log(`  Support slugs: ${supportSlugs.length} (in GEM_DATA: ${supportsInData})`);
console.log(`  Non-support gems: ${nonSupportCount}`);

// 4. Every key of k and every index in d[].v is an integer within 0..cols.length-1
// 5. No bookkeeping column is ever given a kind or a display reference
// 6. Every kind string parses against the kind grammar
// 7. Every '@' count in d[].t equals d[].v.length
let totalKindEntries = 0;
let liveKindCount = 0;
let supportsWithLiveKind = 0;

for (const slug of supportSlugs) {
  const support = GEM_SUPPORTS[slug];
  const gem = GEM_DATA[slug];
  if (!gem) continue;
  
  const maxColIndex = gem.cols.length - 1;
  let supportHasLiveKind = false;
  
  // Validate k entries
  if (support.k) {
    for (const [keyStr, kind] of Object.entries(support.k)) {
      totalKindEntries++;
      if (kind !== 'other') {
        liveKindCount++;
        supportHasLiveKind = true;
      }
      
      const colIndex = parseInt(keyStr, 10);
      if (!Number.isInteger(colIndex) || colIndex < 0 || colIndex > maxColIndex) {
        fail(`${slug}: k key "${keyStr}" is not a valid column index (0..${maxColIndex})`);
        continue;
      }
      
      const colName = gem.cols[colIndex];
      if (isBookkeeping(colName)) {
        fail(`${slug}: column ${colIndex} ("${colName}") is a bookkeeping column but has kind "${kind}"`);
      }
      
      try {
        validateKind(kind, slug, colIndex);
      } catch (e) {
        fail(e.message);
      }
    }
  }
  
  // Validate d entries
  if (support.d) {
    for (const entry of support.d) {
      const { t, v } = entry;
      
      // Count @ symbols
      const atCount = (t.match(/@/g) || []).length;
      if (atCount !== v.length) {
        fail(`${slug}: sentence has ${atCount} @ but v has ${v.length} indices: "${t}"`);
      }
      
      for (const colIndex of v) {
        if (!Number.isInteger(colIndex) || colIndex < 0 || colIndex > maxColIndex) {
          fail(`${slug}: d.v contains invalid column index ${colIndex} (0..${maxColIndex})`);
          continue;
        }
        
        const colName = gem.cols[colIndex];
        if (isBookkeeping(colName)) {
          fail(`${slug}: column ${colIndex} ("${colName}") is a bookkeeping column but referenced in display`);
        }
        
        const kind = support.k?.[String(colIndex)];
        if (kind && kind !== 'other') {
          supportHasLiveKind = true;
        }
      }
    }
  }
  
  if (supportHasLiveKind) supportsWithLiveKind++;
}

// 8. Exclusions (x): every slug listed in x exists in GEM_SUPPORTS, never the slug itself, symmetric
// Base / Awakened / Greater tiers of the same support name must exclude one another
const family = (slug) => {
  if (slug.startsWith('awakened-')) return slug.slice(9);
  if (slug.startsWith('greater-')) return slug.slice(8);
  return slug;
};

const families = new Map();
for (const slug of supportSlugs) {
  const fam = family(slug);
  if (!families.has(fam)) families.set(fam, []);
  families.get(fam).push(slug);
}

for (const slug of supportSlugs) {
  const support = GEM_SUPPORTS[slug];
  if (!support.x) continue;
  
  for (const excluded of support.x) {
    if (excluded === slug) {
      fail(`${slug}: excludes itself in x`);
      continue;
    }
    if (!GEM_SUPPORTS[excluded]) {
      fail(`${slug}: excludes unknown slug "${excluded}"`);
      continue;
    }
    // Check symmetry
    const otherSupport = GEM_SUPPORTS[excluded];
    if (!otherSupport.x || !otherSupport.x.includes(slug)) {
      fail(`${slug}: exclusion with "${excluded}" is not symmetric`);
    }
  }
}

// Check tier families exclude each other
for (const [fam, slugs] of families) {
  if (slugs.length > 1) {
    for (const slug of slugs) {
      const support = GEM_SUPPORTS[slug];
      const excludes = support.x || [];
      for (const other of slugs) {
        if (other === slug) continue;
        if (!excludes.includes(other)) {
          fail(`${slug}: tier family member "${other}" not in exclusions`);
        }
      }
    }
  }
}

// 9. At least 90 supports carry a live (non-'other') kind, total live kinds in the hundreds
if (supportsWithLiveKind < 90) {
  fail(`Only ${supportsWithLiveKind} supports carry a live kind, expected at least 90`);
}
if (liveKindCount < 100) {
  fail(`Total live kind entries: ${liveKindCount}, expected at least 100 (hundreds)`);
}

console.log(`  Supports with live kind: ${supportsWithLiveKind}`);
console.log(`  Total live kind entries: ${liveKindCount}`);
console.log(`  Total kind entries: ${totalKindEntries}`);

// 10. Smoke read at every level: sample of at least 40 supports spread across kinds
// Pick supports with different live kinds
const kindToSupport = new Map();
for (const slug of supportSlugs) {
  const support = GEM_SUPPORTS[slug];
  const gem = GEM_DATA[slug];
  if (!gem) continue;
  
  if (support.k) {
    for (const [keyStr, kind] of Object.entries(support.k)) {
      if (kind !== 'other' && !kindToSupport.has(kind)) {
        kindToSupport.set(kind, slug);
      }
    }
  }
}

// Ensure we have at least 40 diverse supports
const sampleSlugs = [...kindToSupport.values()].slice(0, 40);
if (sampleSlugs.length < 40) {
  // Fill up with more supports
  for (const slug of supportSlugs) {
    if (sampleSlugs.length >= 40) break;
    if (!sampleSlugs.includes(slug)) sampleSlugs.push(slug);
  }
}

console.log(`  Smoke testing ${sampleSlugs.length} supports across all levels...`);

for (const slug of sampleSlugs) {
  const support = GEM_SUPPORTS[slug];
  const gem = GEM_DATA[slug];
  if (!gem) continue;
  
  const maxLevel = gem.mx;
  
  // Check row count equals mx
  if (gem.rows.length !== maxLevel) {
    fail(`${slug}: row count (${gem.rows.length}) != mx (${maxLevel})`);
    continue;
  }
  
  // Check all referenced columns at all levels
  const referencedIndices = new Set();
  if (support.k) {
    for (const keyStr of Object.keys(support.k)) {
      referencedIndices.add(parseInt(keyStr, 10));
    }
  }
  if (support.d) {
    for (const entry of support.d) {
      for (const idx of entry.v) referencedIndices.add(idx);
    }
  }
  
  for (const colIndex of referencedIndices) {
    if (colIndex < 0 || colIndex >= gem.cols.length) {
      fail(`${slug}: referenced column index ${colIndex} out of bounds (0..${gem.cols.length - 1})`);
      continue;
    }
    
    for (let level = 1; level <= maxLevel; level++) {
      const row = gem.rows[level - 1];
      if (!row) {
        fail(`${slug}: missing row for level ${level}`);
        break;
      }
      const value = row[colIndex];
      if (value !== null && value !== undefined && typeof value !== 'number') {
        // String values are okay (e.g., cost_type)
      } else if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
          fail(`${slug}: level ${level} column ${colIndex} has non-finite value: ${value}`);
        }
      }
      // null/undefined is acceptable per contract (PoEDB leaves cell blank when no value yet)
    }
  }
}

if (failures > 0) {
  console.error(`\n${failures} validation(s) failed.`);
  process.exit(1);
}

console.log(`\nPASS: ${supportSlugs.length} supports, ${nonSupportCount} non-support gems, ${supportsWithLiveKind} supports with live kinds, ${liveKindCount} live kind entries, ${sampleSlugs.length} supports smoke-tested at all levels.`);