'use strict';

const GEM_COLOR_MAP = {
  R: 'R', G: 'G', B: 'B', X: 'W'
};

function gemColor(slug) {
  const g = GEM_DATA[slug];
  return g ? GEM_COLOR_MAP[g.c] : 'W';
}

// Advisory only, never a gate (user rule 2026-12-04: any gem fits any socket
// colour, e.g. Tornado Shot in a red socket). Socket colour is shown in the UI
// and used to order the picker, nothing more.
function gemMatchesSocket(gemSlug, socketColor) {
  if (socketColor === 'W') return true;
  const gc = gemColor(gemSlug);
  return gc === socketColor || gc === 'W';
}

// gems-art.js (GEM_ART sha->dataURI, GEM_ICON slug->sha) evaluates before this
// module in the built page; the typeof guards keep tools/test-gems.mjs harnesses
// that skip the 1.3 MB art file working unchanged.
function gemIcon(slug) {
  if (typeof GEM_ICON !== 'object' || typeof GEM_ART !== 'object') return null;
  const sha = GEM_ICON[slug];
  return sha && GEM_ART[sha] ? GEM_ART[sha] : null;
}

function gemDescription(slug) {
  return typeof GEM_DESC === 'object' ? (GEM_DESC[slug] || null) : null;
}

// A gem is gated by the character, never by the socket. The official level table carries a
// Required Level column and Strength/Dexterity/Intelligence columns that grow with the gem's
// own level, so the same gem asks for more the further it has levelled. Socketing stays free
// (colour is a hint, user rule 2026-12-04); what a gem you have not grown into cannot do is be
// used, exactly like a red gem in Path of Exile.
function gemRequirements(slug, level) {
  const data = GEM_DATA[slug];
  if (!data) return null;
  const at = name => {
    const i = data.cols.indexOf(name);
    if (i < 0) return 0;
    // PoEDB publishes requirement columns only while they change: every gem's Strength/
    // Dexterity/Intelligence cells stop after gem level 20, while Required Level runs on to
    // level 100. A blank cell means "still the last printed number", so walk back to it;
    // reading the blank as 0 would make a level 40 gem cheaper than the same gem at 20.
    for (let l = Math.min(level, data.mx); l >= 1; l--) {
      const row = data.rows[l - 1];
      const v = row ? row[i] : null;
      if (v !== null && v !== undefined) return Number(v) || 0;
    }
    return 0;
  };
  return { level: at('req'), str: at('str'), dex: at('dex'), int: at('int') };
}

// `who` is the character the gem has to fit: its level and the three attributes build() reports.
// The answer is the list of things still missing, so panels and messages can name them.
function gemUnmet(gem, who) {
  const need = gem && gem.kind === 'gem' ? gemRequirements(gem.slug, gem.level) : null;
  if (!need || !who) return [];
  const out = [];
  if ((who.level || 0) < need.level) out.push('Level ' + need.level);
  if ((who.strength || 0) < need.str) out.push(need.str + ' Strength');
  if ((who.dexterity || 0) < need.dex) out.push(need.dex + ' Dexterity');
  if ((who.intelligence || 0) < need.int) out.push(need.int + ' Intelligence');
  return out;
}

// The character every gem is measured against. build() is the only place attributes are settled,
// and it never calls back into gemUnmet, so this cannot recurse.
function gemCharacter() {
  if (typeof build !== 'function' || !state) return null;
  const b = build();
  return { level: state.level, strength: b.strength, dexterity: b.dexterity, intelligence: b.intelligence };
}

function makeGem(slug, level = 1, xp = 0) {
  const data = GEM_DATA[slug];
  if (!data) return null;
  const clamped = clamp(level, 1, data.mx);
  return { kind: 'gem', slug, level: clamped, xp: Math.max(0, xp) };
}

function gemXpForLevel(slug, level) {
  const data = GEM_DATA[slug];
  if (!data) return 0;
  const idx = clamp(level, 1, data.mx) - 1;
  const row = data.rows[idx];
  if (!row) return 0;
  const xpCol = data.cols.indexOf('xp');
  return xpCol >= 0 ? (row[xpCol] || 0) : 0;
}

function gemLevelFromXp(slug, xp) {
  const data = GEM_DATA[slug];
  if (!data) return 1;
  for (let i = 0; i < data.rows.length; i++) {
    const row = data.rows[i];
    const xpCol = data.cols.indexOf('xp');
    const need = xpCol >= 0 ? (row[xpCol] || 0) : Infinity;
    if (xp < need) return Math.max(1, i);
  }
  return data.mx;
}

function gemCanLevel(slug, level) {
  const data = GEM_DATA[slug];
  return data && level < data.mx;
}

function addGemXp(gem, amount) {
  if (!gem || gem.kind !== 'gem') return;
  gem.xp += amount;
  const data = GEM_DATA[gem.slug];
  if (!data) return;
  const before = gem.level;
  while (gemCanLevel(gem.slug, gem.level)) {
    const need = gemXpForLevel(gem.slug, gem.level + 1);
    if (gem.xp < need) break;
    gem.level++;
    log(`Your ${data.n} gem is now level ${gem.level}.`, '✚', 'green');
  }
  if (gem.level > data.mx) gem.level = data.mx;
  // A gem keeps levelling even when it runs ahead of the character, exactly as in Path of
  // Exile, and then it can no longer be used. That has to be announced: the alternative is a
  // player watching their damage fall with nothing saying why. Only the crossing is logged,
  // so a gem that has already outrun the character does not report every further level.
  if (gem.level !== before) {
    const who = gemCharacter();
    if (who && gemUnmet(gem, who).length && !gemUnmet({ kind: 'gem', slug: gem.slug, level: before }, who).length) {
      log(`${data.n} gem now needs ${gemUnmet(gem, who).join(', ')} to be used.`, '⚠', 'red');
    }
  }
}

function gemAtLevel(slug, level) {
  return gemAt(slug, level);
}

function getSocketedGems() {
  const out = [];
  for (const item of Object.values(state.gear)) {
    if (!item.sockets || !item.colors) continue;
    for (let i = 0; i < item.sockets; i++) {
      const gem = item.gems?.[i];
      if (gem) out.push({ item, slot: item.slot, socket: i, gem });
    }
  }
  for (const item of state.bag) {
    if (!item.sockets || !item.colors) continue;
    for (let i = 0; i < item.sockets; i++) {
      const gem = item.gems?.[i];
      if (gem) out.push({ item, slot: 'bag', socket: i, gem });
    }
  }
  return out;
}

function getActiveSkillGem() {
  if (state.activeGemId) {
    for (const entry of getSocketedGems()) {
      if (entry.gem.id === state.activeGemId) return entry;
    }
  }
  const socketed = getSocketedGems().filter(e => {
    const g = GEM_DATA[e.gem.slug];
    return g && g.t.some(t => ['Attack', 'Spell', 'Projectile', 'AoE', 'Melee', 'Strike', 'Slam', 'Bow', 'Fire', 'Cold', 'Lightning', 'Chaos', 'Duration', 'Vaal'].includes(t));
  });
  return socketed[0] || null;
}

const GEMS_GLOBAL_SCALING = 1.0;

function migrateGems(x) {
  if (!x) return x;
  if (x.gemVersion === 1) return x;
  for (const item of Object.values(x.gear || {})) {
    if (item.gems) {
      item.gems = item.gems.map(g => g && g.kind === 'gem' ? { ...g, id: g.id || id() } : null);
    }
  }
  for (const item of x.bag || []) {
    if (item.gems) {
      item.gems = item.gems.map(g => g && g.kind === 'gem' ? { ...g, id: g.id || id() } : null);
    }
  }
  const oldSkill = x.skills;
  if (oldSkill && SKILLS[oldSkill]) {
    const mapping = {
      cleave: 'cleave',
      volley: 'heavy-strike',
      ward: 'glacial-hammer',
      curse: 'glacial-hammer'
    };
    const slug = mapping[oldSkill] || 'cleave';
    const starterGem = makeGem(slug, 1, 0);
    if (starterGem) {
      starterGem.id = id();
      const weapon = x.gear.weapon;
      if (weapon && weapon.sockets > 0) {
        weapon.gems = weapon.gems || Array(weapon.sockets).fill(null);
        // Prefer a colour-matching socket, but never leave a migrated character
        // with no active gem: socket colour is advice, not a rule (2026-12-04).
        let at = weapon.gems.findIndex((g, i) => !g && gemMatchesSocket(slug, weapon.colors[i] || 'R'));
        if (at < 0) at = weapon.gems.findIndex(g => !g);
        if (at >= 0) {
          weapon.gems[at] = starterGem;
          x.activeGemId = starterGem.id;
        }
      }
    }
  }
  x.gemVersion = 1;
  return x;
}

const originalValidSave = validSave;
validSave = function(x) {
  if (!originalValidSave(x)) return false;
  if (typeof x.gemVersion !== 'number') return false;
  const checkGem = g => g && typeof g === 'object' && g.kind === 'gem' && GEM_DATA[g.slug] && Number.isInteger(g.level) && g.level >= 1 && g.level <= GEM_DATA[g.slug].mx && Number.isInteger(g.xp) && g.xp >= 0 && typeof g.id === 'string';
  for (const item of Object.values(x.gear || {})) {
    if (item.gems) {
      if (!Array.isArray(item.gems) || item.gems.length !== item.sockets) return false;
      for (const g of item.gems) {
        if (g && !checkGem(g)) return false;
        // Socket colour is not a save-validity rule: any gem fits any socket.
      }
    }
  }
  for (const item of x.bag || []) {
    if (item.gems) {
      if (!Array.isArray(item.gems) || item.gems.length !== item.sockets) return false;
      for (const g of item.gems) {
        if (g && !checkGem(g)) return false;
        // Socket colour is not a save-validity rule: any gem fits any socket.
      }
    }
  }
  if (x.activeGemId !== undefined && x.activeGemId !== null && typeof x.activeGemId !== 'string') return false;
  return true;
};

const originalStarter = starter;
starter = function(characterName, classId, scionUnlocked) {
  const s = originalStarter(characterName, classId, scionUnlocked);
  s.gemVersion = 1;
  s.activeGemId = null;
  const cleaveGem = makeGem('cleave', 1, 0);
  if (cleaveGem) {
    cleaveGem.id = id();
    const weapon = s.gear.weapon;
    if (weapon && weapon.sockets > 0) {
      weapon.gems = Array(weapon.sockets).fill(null);
      // Same rule as everywhere else: colour is a hint, any gem fits any socket,
      // so a class whose weapon has no matching socket still starts active.
      let at = weapon.gems.findIndex((g, i) => gemMatchesSocket('cleave', weapon.colors[i] || 'R'));
      if (at < 0) at = 0;
      weapon.gems[at] = cleaveGem;
      s.activeGemId = cleaveGem.id;
    }
  }
  return s;
};

const originalMigrate = migrate;
migrate = function(x) {
  x = originalMigrate(x);
  return migrateGems(x);
};

function socketGem(item, socketIndex, gem) {
  if (!item || socketIndex < 0 || socketIndex >= (item.sockets || 0)) return 'Invalid socket.';
  if (!gem || gem.kind !== 'gem') return 'Not a gem.';
  // No colour gate: every gem sockets into every colour (2026-12-04).
  item.gems = item.gems || Array(item.sockets).fill(null);
  if (item.gems[socketIndex]) return 'Socket already occupied.';
  item.gems[socketIndex] = { ...gem, id: gem.id || id() };
  return '';
}

function unsocketGem(item, socketIndex) {
  if (!item || !item.gems || socketIndex < 0 || socketIndex >= item.gems.length) return null;
  const gem = item.gems[socketIndex];
  if (!gem) return null;
  item.gems[socketIndex] = null;
  if (state.activeGemId === gem.id) state.activeGemId = null;
  return gem;
}

function setActiveGem(gemId) {
  const found = getSocketedGems().find(e => e.gem.id === gemId);
  if (!found) return 'Gem not found in any socket.';
  // Using a skill is the part PoE gates on the character, so this is where the requirements
  // bite; socketing it was already allowed.
  const unmet = gemUnmet(found.gem, gemCharacter());
  if (unmet.length) return `${GEM_DATA[found.gem.slug].n} needs ${unmet.join(', ')} before you can use it.`;
  state.activeGemId = gemId;
  return '';
}

function awardGemXpFromKill(monsterLevel) {
  const baseXp = 5 + Math.floor(monsterLevel / 2);
  for (const entry of getSocketedGems()) {
    addGemXp(entry.gem, baseXp);
  }
}

function gemTooltip(gem) {
  if (!gem || gem.kind !== 'gem') return '';
  const data = GEM_DATA[gem.slug];
  if (!data) return '';
  const g = gemAt(gem.slug, gem.level);
  let lines = [];
  const iconData = typeof gemIcon === 'function' ? gemIcon(gem.slug) : null;
  if (iconData) lines.push(`<img src="${iconData}" alt="" style="width:32px;height:32px;image-rendering:pixelated">`);
  lines.push(`${data.n} (Level ${gem.level})`, `Color: ${data.c}`, `XP: ${gem.xp}/${gemXpForLevel(gem.slug, gem.level + 1) || 'Max'}`);
  const desc = gemDescription(gem.slug);
  if (desc) lines.push(desc);
  for (const col of data.cols) {
    if (col === 'lvl' || col === 'req' || col === 'xp') continue;
    const val = g[col];
    if (val != null) lines.push(`${col}: ${val}`);
  }
  return lines.join('\n');
}

function gemItemDescription(gem) {
  if (!gem || gem.kind !== 'gem') return '';
  const data = GEM_DATA[gem.slug];
  if (!data) return '';
  return `${data.n} · Level ${gem.level} · ${gem.xp} XP`;
}

// Build-order fix: engine.js ran `state=restore()` before this module loaded, so a
// restored save never saw the wrapped migrate above. Gem-migrate the live state now.
// migrateGems is idempotent (gemVersion guard); fresh visitors have state=null and
// get gems via the wrapped starter() at character creation instead.
if (state && state.gemVersion !== 1) {
  state = migrateGems(state);
  save();
}