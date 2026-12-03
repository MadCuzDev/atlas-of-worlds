'use strict';

const GEM_COLOR_MAP = {
  R: 'R', G: 'G', B: 'B', X: 'W'
};

function gemColor(slug) {
  const g = GEM_DATA[slug];
  return g ? GEM_COLOR_MAP[g.c] : 'W';
}

function gemMatchesSocket(gemSlug, socketColor) {
  if (socketColor === 'W') return true;
  const gc = gemColor(gemSlug);
  return gc === socketColor || gc === 'W';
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
  while (gemCanLevel(gem.slug, gem.level)) {
    const need = gemXpForLevel(gem.slug, gem.level + 1);
    if (gem.xp < need) break;
    gem.level++;
    log(`Your ${data.n} gem is now level ${gem.level}.`, '✚', 'green');
  }
  if (gem.level > data.mx) gem.level = data.mx;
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

function gemDpsContribution(gemEntry, stats) {
  const { gem } = gemEntry;
  const data = GEM_DATA[gem.slug];
  if (!data) return 1;
  const g = gemAt(gem.slug, gem.level);
  if (!g) return 1;
  let dmgEff = 1;
  const dmgEffCol = data.cols.indexOf('dmgEff');
  if (dmgEffCol >= 0 && g.dmgEff != null) dmgEff = g.dmgEff / 100;
  const dmgLoCol = data.cols.indexOf('dmgLo');
  const dmgHiCol = data.cols.indexOf('dmgHi');
  let flatDmg = 0;
  if (dmgLoCol >= 0 && dmgHiCol >= 0 && g.dmgLo != null && g.dmgHi != null) {
    flatDmg = (g.dmgLo + g.dmgHi) / 2;
  }
  let speedMod = 1;
  const aspdCol = data.cols.indexOf('aspd_or_cd');
  if (aspdCol >= 0 && g.aspd_or_cd != null) {
    if (data.t.includes('Spell')) {
      speedMod = 1 / (g.aspd_or_cd / 1000);
    } else {
      speedMod = g.aspd_or_cd / 100;
    }
  }
  return { dmgEff, flatDmg, speedMod };
}

function computeGemStats() {
  const active = getActiveSkillGem();
  if (!active) return { dmgEff: 1, flatDmg: 0, speedMod: 1, gem: null };
  return { ...gemDpsContribution(active, build()), gem: active.gem, slug: active.gem.slug };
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
        for (let i = 0; i < weapon.sockets; i++) {
          if (!weapon.gems[i] && gemMatchesSocket(slug, weapon.colors[i] || 'R')) {
            weapon.gems[i] = starterGem;
            break;
          }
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
        if (g && item.colors && !gemMatchesSocket(g.slug, item.colors[item.gems.indexOf(g)])) return false;
      }
    }
  }
  for (const item of x.bag || []) {
    if (item.gems) {
      if (!Array.isArray(item.gems) || item.gems.length !== item.sockets) return false;
      for (const g of item.gems) {
        if (g && !checkGem(g)) return false;
        if (g && item.colors && !gemMatchesSocket(g.slug, item.colors[item.gems.indexOf(g)])) return false;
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
      for (let i = 0; i < weapon.sockets; i++) {
        if (gemMatchesSocket('cleave', weapon.colors[i] || 'R')) {
          weapon.gems[i] = cleaveGem;
          s.activeGemId = cleaveGem.id;
          break;
        }
      }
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
  if (!gemMatchesSocket(gem.slug, item.colors[socketIndex])) return 'Gem color does not match socket.';
  if (item.gems[socketIndex]) return 'Socket already occupied.';
  item.gems = item.gems || Array(item.sockets).fill(null);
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
  // Icon from GEM_ART (loaded via GEMS_ART)
  const iconData = typeof gemIcon === 'function' ? gemIcon(gem.slug) : null;
  if (iconData) lines.push(`<img src="${iconData}" alt="" style="width:32px;height:32px;image-rendering:pixelated">`);
  lines.push(`${data.n} (Level ${gem.level})`, `Color: ${data.c}`, `XP: ${gem.xp}/${gemXpForLevel(gem.slug, gem.level + 1) || 'Max'}`);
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
// Initialize gems after GEM_DATA is loaded
if (typeof initGems === "function") initGems();
