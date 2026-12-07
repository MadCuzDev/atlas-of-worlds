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
  return { kind: 'gem', slug, level: clamped, xp: Math.max(0, xp), quality: 0 };
}

// Quality comes from Gemcutter's Prisms (official currency, max +20%). Every shipped
// gem's PoEDB quality line lives in GEM_QUALITY as [kind, ranges, text]; each range
// spans quality 0..20, so a gem at quality q reads min + (max - min) * q / 20. The
// engine consumes more/dmg/speed kinds - more multiplies the gem's own damage (the
// attack/spell/projectile/area variants only when the gem carries that tag), dmg is the
// skill's plain "increased Damage", speed its attack/cast speed. A line gated on a state
// the model does not track at all (an enemy's ailments, a Brand, distance, a sub-effect
// such as Aftershock, a freeze dealt "as though dealing" damage) is classified
// display-only by the extractor; a line gated on the gem's own resource (charges,
// stages, trauma, piercing) is applied unconditionally as the documented approximation.
// gemDamage applies the hooks.
// gemQualityNumber renders one interpolated quality value. PoEDB shows quality
// effects to one decimal, but 70 of the shipped lines carry a range narrower than
// 1 (Cleave: 0 to 0.1 metres per Nearby Enemy), and one decimal turns their real
// value into a misleading "0". So: one decimal from 0.1 up, three below it, and more
// digits only if the value would still round to zero. The engine never reads this string.
function gemQualityNumber(value) {
  const a = Math.abs(Number(value) || 0);
  if (a === 0) return '0';
  let decimals = a < 0.1 ? 3 : Number.isInteger(Math.round(a * 10) / 10) ? 0 : 1;
  while (decimals < 6 && Number(a.toFixed(decimals)) === 0) decimals++;
  let text = a.toFixed(decimals);
  if (text.includes('.')) text = text.replace(/0+$/, '').replace(/\.$/, '');
  return text;
}

function gemQualityEffects(gem) {
  if (typeof GEM_QUALITY !== 'object' || !gem || gem.kind !== 'gem') return null;
  const rows = GEM_QUALITY[gem.slug];
  if (!rows || !rows.length) return null;
  const q = Math.max(0, Math.min(20, Number(gem.quality) || 0));
  const tags = (GEM_DATA[gem.slug] && GEM_DATA[gem.slug].t) || [];
  let more = 1, dmg = 1, speed = 1;
  const byType = {};
  const lines = [];
  for (const [kind, ranges, text] of rows) {
    let next = 0;
    lines.push(text.replace(/@/g, () => {
      const [min, max, plus] = ranges[next++];
      const v = min + (max - min) * q / 20;
      return (plus && v >= 0 ? '+' : (v < 0 ? '-' : '')) + gemQualityNumber(v);
    }));
    if (ranges.length !== 1) continue;
    const pct = ranges[0][0] + (ranges[0][1] - ranges[0][0]) * q / 20;
    if (kind === 'dmg') dmg *= 1 + pct / 100;
    else if (kind === 'more') more *= 1 + pct / 100;
    else if (kind === 'speed') speed *= 1 + pct / 100;
    else if (kind === 'more:attack') { if (tags.includes('Attack')) more *= 1 + pct / 100; }
    else if (kind === 'more:spell') { if (tags.includes('Spell')) more *= 1 + pct / 100; }
    else if (kind === 'more:projectile') { if (tags.includes('Projectile')) more *= 1 + pct / 100; }
    else if (kind === 'more:area') { if (tags.includes('AoE')) more *= 1 + pct / 100; }
    else if (kind.startsWith('more:')) {
      const type = kind.slice(5);
      byType[type] = (byType[type] || 1) * (1 + pct / 100);
    }
  }
  return { more, dmg, speed, byType, lines };
}

// Which of a gem's quality sentences this game can actually turn into a number. A quality row is
// one official sentence plus the ranges that interpolate its "@", and the engine only reads the
// kinds it has a channel for, in the one-sentence-per-row shape:
//   dmg    "Supported Skills deal @% increased Damage"  -> the support's increased-damage channel
//   speed  "Supported Skills have @% increased Attack Speed" -> the action-rate channel
//   more   a standalone "gain @% more Damage" on a skill gem
// A row with two range groups is one sentence whose number depends on a condition this model does
// not track, so it is display only, and 'other' rows name mechanics with no channel at all.
// gemQualityChannels() below is the consumer; this is the same test, so the UI can say honestly
// when a quality sentence is printed but changes nothing.
function gemQualityLive(row) {
  return row[1].length === 1 && (row[0] === 'dmg' || row[0] === 'speed' || row[0] === 'more');
}

// A support gem's quality line is its OWN separate modifier, in the channel its official
// sentence names: "Supported Skills have @% increased Attack Speed" is another increased
// action rate, "Supported Skills deal @% increased Damage" is another increased damage. So it
// is added to that channel, not used to scale the support's own value - Faster Attacks Support
// at +20% quality is 30 increased attack speed, not 20 scaled by 10%. One support can write two
// scoped sentences ("Supported Channelling Skills deal @% increased Damage" and "Supported
// Triggered Spells deal @% increased Damage"); this model cannot tell which half the supported
// skill belongs to, so only the largest single row per channel is taken. A sum would grant both
// halves to one skill, which is a number the official text never offers for a single skill.
function gemQualityChannels(gem) {
  if (typeof GEM_QUALITY !== 'object' || !gem || gem.kind !== 'gem') return null;
  const rows = GEM_QUALITY[gem.slug];
  if (!rows || !rows.length) return null;
  const q = Math.max(0, Math.min(20, Number(gem.quality) || 0));
  const out = { inc: 0, speed: 0, more: 1, consumed: false };
  for (const [kind, ranges] of rows) {
    if (ranges.length !== 1) continue;
    const value = ranges[0][0] + (ranges[0][1] - ranges[0][0]) * q / 20;
    if (kind === 'dmg') out.inc = Math.max(out.inc, value);
    else if (kind === 'speed') out.speed = Math.max(out.speed, value);
    else if (kind === 'more') { out.more *= 1 + value / 100; out.consumed = true; }
    else continue;
    out.consumed = true;
  }
  return out;
}

// PoEDB prints one "Experience" cell per gem level: the experience a gem needs to take the step
// FROM that level, not a running total - in 407 of the 822 listings the cells dip at bracket
// boundaries, which a running total never does. A blank cell means there is no step from that
// level: a skill gem's table ends at 19 because level 20 is the official cap, an exceptional
// support's ends after one or two steps. Read as totals the way the other columns are read, each
// blank becomes a free step, and a socketed gem walks to its listed maximum in one kill, logging
// a level for every step on the way.
function gemXpStep(slug, level) {
  const data = GEM_DATA[slug];
  if (!data) return 0;
  const xpCol = data.cols.indexOf('xp');
  if (xpCol < 0) return 0;
  const row = data.rows[clamp(level, 1, data.mx) - 1];
  return row ? Number(row[xpCol]) || 0 : 0;
}

// The running total of those steps: the experience a gem has to have earned to reach a level. A
// gem's saved xp is one of these totals, so it stays one monotonic number across saves.
function gemXpTable(slug) {
  const data = GEM_DATA[slug];
  if (!data) return { totals: [0, 0], top: 1 };
  if (data._xpTotals) return data._xpTotals;
  const totals = [0, 0];
  let top = 1;
  for (let level = 1; level < data.mx; level++) {
    const step = gemXpStep(slug, level);
    if (!(step > 0)) break;
    totals[level + 1] = totals[level] + step;
    top = level + 1;
  }
  return (data._xpTotals = { totals, top });
}

// The last level experience can actually reach, which for a 40-row skill listing is 20 and for an
// exceptional support is its official cap of 3 - the listing's own last row, not its row count.
function gemXpCeiling(slug) {
  return gemXpTable(slug).top;
}

function gemLevelFromXp(slug, xp) {
  const { totals, top } = gemXpTable(slug);
  let level = 1;
  while (level < top && (xp || 0) >= totals[level + 1]) level++;
  return level;
}

function gemCanLevel(slug, level) {
  return level < gemXpCeiling(slug);
}

// The highest level of this gem the character could actually use right now. Requirements rise with
// the gem's own level, so any automatic level past this line would switch the skill off. XP is not
// lost by stopping here: it is banked, and syncGemLevels() hands back the held levels the moment
// the character can carry them. Without a character to compare against there is nothing to hold.
function gemUsableCeiling(slug, who) {
  const top = gemXpCeiling(slug);
  if (!who) return top;
  for (let level = top; level >= 1; level--) {
    if (!gemUnmet({ kind: 'gem', slug, level }, who).length) return level;
  }
  return 1;
}

// A short "Level 68, 105 Int" for the row and the log, built from the same requirement cells
// gemUnmet reads, so the reason the gem stopped and the reason it cannot be used never disagree.
function gemRequirementBrief(need) {
  if (!need) return '';
  const parts = [];
  if (need.level) parts.push('Level ' + need.level);
  if (need.str) parts.push(need.str + ' Str');
  if (need.dex) parts.push(need.dex + ' Dex');
  if (need.int) parts.push(need.int + ' Int');
  return parts.join(', ');
}

// Where a gem stands on the step it is actually on, using exactly the thresholds addGemXp uses, so
// the screen can never promise a level the engine would not grant. The official step costs run
// from 70 experience to well past a billion, so the panel shows the current step rather than a
// gem's lifetime total against some other level's threshold.
function gemXpProgress(slug, level, xp, who) {
  const data = GEM_DATA[slug];
  if (!data) return null;
  const { totals, top } = gemXpTable(slug);
  const at = clamp(level, 1, data.mx);
  if (!(at < top)) return { maxed: true, level: at, have: 0, need: 0, next: 0 };
  const from = totals[at], need = totals[at + 1] - from;
  const have = Math.max(0, Math.min(need, (xp || 0) - from));
  // Held means the experience for the next level is already banked but addGemXp refused the level
  // because the character could not use it. The row says that instead of a bar that is full and
  // never fills. `who` is optional: without a character to compare against nothing can be held.
  const paid = (xp || 0) >= totals[at + 1];
  const held = paid && !!who && gemUnmet({ kind: 'gem', slug, level: at + 1 }, who).length > 0;
  return { maxed: false, level: at, next: at + 1, have, need, held,
    want: held ? gemRequirementBrief(gemRequirements(slug, at + 1)) : '' };
}

// The cached xp cells of the exceptional supports run past a billion, so a plain number would
// push the row wider than the panel for a step nobody can walk in one character. Written short,
// never rounded away: the size of the step is the information.
function gemXpNumber(value) {
  if (value >= 1e9) return (value / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (value >= 1e6) return (value / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (value >= 1e4) return (value / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(value);
}

function gemXpLabel(prog) {
  if (!prog) return '';
  if (prog.maxed) return 'gem level maxed';
  if (!(prog.need > 0)) return '';
  if (prog.held) return `held at Lvl ${prog.level}${prog.want ? ` · Lvl ${prog.next} needs ${prog.want}` : ''}`;
  return `${gemXpNumber(prog.have)} / ${gemXpNumber(prog.need)} XP to Lvl ${prog.next}`;
}

// A gem that is being held says so once per character, not on every clear; the row on the Gem and
// Stash screens carries the reason from then on. Keyed on the gem object, so it costs the save
// nothing - there is no new field in a saved character.
const gemHeldNotice = new WeakSet();
// Set while syncGemLevels() pays out held levels, so a catch-up is one log line instead of one
// line for every level the character just unlocked.
let gemCatchingUp = false;

function addGemXp(gem, amount) {
  if (!gem || gem.kind !== 'gem') return;
  gem.xp += amount;
  const data = GEM_DATA[gem.slug];
  if (!data) return;
  const before = gem.level;
  // The step table ends where the official listing ends, so a gem simply stops earning levels
  // there instead of running on to the last row of its listing.
  const { totals } = gemXpTable(gem.slug);
  // A gem never takes a level the character cannot use. Its requirements climb with its own level,
  // so an automatic level past gemUsableCeiling would switch the skill off - the penalty this rule
  // exists to remove. The experience is banked, not spent, and syncGemLevels() hands the held
  // levels back when the character grows. A gem already above the ceiling (an older save, or a
  // respec that took the attributes away) is left exactly where it is: this only ever raises.
  const who = gemCharacter();
  const usable = gemUsableCeiling(gem.slug, who);
  while (totals[gem.level + 1] !== undefined && gem.xp >= totals[gem.level + 1] && gem.level < usable) {
    gem.level++;
    if (!gemCatchingUp) log(`Your ${data.n} gem is now level ${gem.level}.`, '✚', 'green');
  }
  if (gem.level > data.mx) gem.level = data.mx;
  if (gemCatchingUp) {
    if (gem.level !== before) log(`Your ${data.n} gem catches up to level ${gem.level}.`, '✚', 'green');
    return;
  }
  // Saying why it stopped is the whole point: a level that quietly refuses to rise reads as broken.
  if (gem.level !== before && gem.level === usable && totals[gem.level + 1] !== undefined
    && gem.xp >= totals[gem.level + 1] && !gemHeldNotice.has(gem)) {
    gemHeldNotice.add(gem);
    log(`${data.n} gem stops at level ${gem.level} · level ${gem.level + 1} needs `
      + `${gemRequirementBrief(gemRequirements(gem.slug, gem.level + 1))}, which you do not have.`, '⚑', 'gold');
  }
}

// The character just gained a level (or the attributes that come with it), so the levels a socketed
// gem was held at became legal. They are granted in one line per gem.
function syncGemLevels() {
  if (!state || typeof getSocketedGems !== 'function') return;
  gemCatchingUp = true;
  try {
    for (const entry of getSocketedGems()) addGemXp(entry.gem, 0);
  } finally {
    gemCatchingUp = false;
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

// What the character's effective DPS would become if a kept (stash) gem replaced the
// active gem in its socket. Only that one socket and the active id are touched, and
// both are restored at once, so the Stash screen can show an honest comparison without
// the character ever noticing. Null when there is no socket to compare against or the
// gem's requirements are not met - a gem that cannot be used has no swap number.
function gemSwapDps(gem) {
  if (!gem || gem.kind !== 'gem' || !GEM_DATA[gem.slug]) return null;
  // A support has no DPS of its own: it changes a skill that is already socketed, so the
  // Stash screen compares nothing and says why instead of showing a fake number.
  if (gemIsSupport(gem.slug)) return null;
  if (gemUnmet(gem, gemCharacter()).length) return null;
  const current = getActiveSkillGem();
  let item = null, socket = -1, prev = null;
  if (current) {
    item = current.item; socket = current.socket; prev = item.gems[socket];
  } else {
    const free = freeGemSockets()[0];
    if (!free) return null;
    item = free.item; socket = free.socket;
  }
  const prevActive = state.activeGemId;
  try {
    item.gems = item.gems || Array(item.sockets).fill(null);
    item.gems[socket] = gem;
    state.activeGemId = gem.id;
    return build().dps;
  } finally {
    item.gems[socket] = prev;
    state.activeGemId = prevActive;
  }
}

function getActiveSkillGem() {  if (state.activeGemId) {
    for (const entry of getSocketedGems()) {
      // A support gem modifies a skill; it is never a skill itself, so a save that names
      // one as the active gem (an older build, or hand-edited JSON) falls through to the
      // scan below instead of driving the character.
      if (entry.gem.id === state.activeGemId) return gemIsSupport(entry.gem.slug) ? null : entry;
    }
  }
  const socketed = getSocketedGems().filter(e => {
    if (gemIsSupport(e.gem.slug)) return false;
    const g = GEM_DATA[e.gem.slug];
    return g && g.t.some(t => ['Attack', 'Spell', 'Projectile', 'AoE', 'Melee', 'Strike', 'Slam', 'Bow', 'Fire', 'Cold', 'Lightning', 'Chaos', 'Duration', 'Vaal'].includes(t));
  });
  return socketed[0] || null;
}

const GEMS_GLOBAL_SCALING = 1.0;

function migrateGems(x) {
  if (!x) return x;
  if (x.gemVersion >= 3) return x;
  // Version 2 added the gem quality field; older saves gain quality: 0 on every gem.
  // !(>= 2) rather than < 2 so a save with no gemVersion at all still patches.
  if (!(x.gemVersion >= 2)) {
    const gemPatch = g => g && g.kind === 'gem'
      ? { ...g, id: g.id || id(), quality: Math.max(0, Math.min(20, Number(g.quality) || 0)) }
      : null;
    for (const item of Object.values(x.gear || {})) {
      if (item.gems) {
        item.gems = item.gems.map(gemPatch);
      }
    }
    for (const item of x.bag || []) {
      if (item.gems) {
        item.gems = item.gems.map(gemPatch);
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
    x.gemVersion = 2;
  }
  // Version 3 keeps unsocketed gems in state.gemStash instead of destroying them, so an
  // older save simply starts with an empty stash; anything already there is cleaned.
  x.gemStash = (Array.isArray(x.gemStash) ? x.gemStash : [])
    .filter(g => g && g.kind === 'gem' && GEM_DATA[g.slug])
    .map(g => ({
      ...g,
      id: typeof g.id === 'string' ? g.id : id(),
      level: Math.max(1, Math.min(GEM_DATA[g.slug].mx, Number(g.level) || 1)),
      xp: Math.max(0, Number(g.xp) || 0),
      quality: Math.max(0, Math.min(20, Number(g.quality) || 0))
    }));
  x.gemVersion = 3;
  return x;
}

const originalValidSave = validSave;
validSave = function(x) {
  if (!originalValidSave(x)) return false;
  if (typeof x.gemVersion !== 'number') return false;
  const checkGem = g => g && typeof g === 'object' && g.kind === 'gem' && GEM_DATA[g.slug] && Number.isInteger(g.level) && g.level >= 1 && g.level <= GEM_DATA[g.slug].mx && Number.isInteger(g.xp) && g.xp >= 0 && typeof g.id === 'string'
    // Quality is optional (a save predating it simply carries none) but never out of the official 0..20 band.
    && (g.quality === undefined || (Number.isFinite(g.quality) && g.quality >= 0 && g.quality <= 20));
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
  // Kept gems: same shape as a socketed gem, and never more than the stash can hold.
  if (x.gemStash !== undefined && x.gemStash !== null) {
    if (!Array.isArray(x.gemStash) || x.gemStash.length > GEM_STASH_CAP) return false;
    for (const g of x.gemStash) if (!checkGem(g)) return false;
  }
  return true;
};

const originalStarter = starter;
starter = function(characterName, classId, scionUnlocked) {
  const s = originalStarter(characterName, classId, scionUnlocked);
  s.gemVersion = 3;
  s.activeGemId = null;
  s.gemStash = [];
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

// Unsocketed gems are kept here instead of being destroyed (2026-12-04). Socketed gems
// are never duplicated: socketStashGem moves a gem out of the stash as it lands.
const GEM_STASH_CAP = 100;

function storedGems() {
  if (!Array.isArray(state.gemStash)) state.gemStash = [];
  return state.gemStash;
}

function storeGem(gem) {
  if (!gem || gem.kind !== 'gem') return 'Not a gem.';
  if (!GEM_DATA[gem.slug]) return 'Unknown gem.';
  if (storedGems().length >= GEM_STASH_CAP) return 'The gem stash is full.';
  storedGems().push(gem);
  return '';
}

function findStashGem(gemId) {
  return storedGems().find(g => g.id === gemId) || null;
}

// Every empty socket on the gear the character is wearing, in the order the gem panel
// lists them, so a stored gem can be placed straight into one. Sockets on items kept in
// the equipment stash are deliberately not offered: a gem is socketed into what you wear.
// socketStashGem still resolves a stashed item, so a picker rendered before an item was
// unequipped cannot fail on an old page - the rule is what we offer, not a save gate.
function freeGemSockets() {
  const out = [];
  for (const item of Object.values(state.gear)) {
    if (!item || !item.sockets || !item.colors) continue;
    for (let i = 0; i < item.sockets; i++) if (!item.gems?.[i]) out.push({ item, socket: i });
  }
  return out;
}

function socketStashGem(gemId, itemId, socketIndex) {
  const gem = findStashGem(gemId);
  if (!gem) return 'That gem is not in your gem stash.';
  const item = [...Object.values(state.gear), ...state.bag].find(i => i && i.id === itemId) || null;
  const err = socketGem(item, socketIndex, gem);
  if (err) return err;
  state.gemStash = storedGems().filter(g => g.id !== gemId);
  return '';
}

function discardStashGem(gemId) {
  const stash = storedGems();
  const at = stash.findIndex(g => g.id === gemId);
  if (at < 0) return 'That gem is not in your gem stash.';
  stash.splice(at, 1);
  return '';
}

function unsocketGem(item, socketIndex) {
  if (!item || !item.gems || socketIndex < 0 || socketIndex >= item.gems.length) return null;
  const gem = item.gems[socketIndex];
  if (!gem) return null;
  item.gems[socketIndex] = null;
  if (state.activeGemId === gem.id) state.activeGemId = null;
  // Keeping the gem is the engine's decision, not the screen's, so every path that
  // unsockets one is safe. A full stash is the one case that really does lose it, and
  // that says so out loud rather than quietly.
  if (storeGem(gem)) log(`${(GEM_DATA[gem.slug] || {}).n || 'Gem'} was destroyed - the gem stash is full.`, '⚔', 'red');
  return gem;
}

function setActiveGem(gemId) {
  const found = getSocketedGems().find(e => e.gem.id === gemId);
  if (!found) return 'Gem not found in any socket.';
  // A support only ever modifies the skill beside it; making it the active skill would
  // replace the character's whole attack with a modifier, so the engine refuses it.
  if (gemIsSupport(found.gem.slug)) return `${GEM_DATA[found.gem.slug].n} is a support gem: it modifies a skill gem in the same item.`;
  // Using a skill is the part PoE gates on the character, so this is where the requirements
  // bite; socketing it was already allowed.
  const unmet = gemUnmet(found.gem, gemCharacter());
  if (unmet.length) return `${GEM_DATA[found.gem.slug].n} needs ${unmet.join(', ')} before you can use it.`;
  state.activeGemId = gemId;
  return '';
}

// Gemcutter's Prism: the official currency for gem quality ("Improves the quality of a
// gem ... The maximum quality is 20%."). PoEDB does not state how much one prism adds,
// so this follows the same pacing as the item quality currencies nearby: a small random
// step per prism against the 20 point cap. Only gems that actually have quality lines
// can take one - PoEDB marks Quickstep "Quality has no effect".
function useGemcutter(gem) {
  if (!gem || gem.kind !== 'gem') return 'Not a gem.';
  const data = GEM_DATA[gem.slug];
  if (!data) return 'Unknown gem.';
  if (typeof GEM_QUALITY !== 'object' || !(GEM_QUALITY[gem.slug] || []).length) return `${data.n} cannot gain quality.`;
  const q = Math.max(0, Math.min(20, Number(gem.quality) || 0));
  if (q >= 20) return `${data.n} is already at 20% quality.`;
  if (amount('prism') < 1) return "You need a Gemcutter's Prism.";
  spend('prism', 1);
  gem.quality = Math.min(20, q + random(1, 2));
  log(`Gemcutter's Prism · ${data.n} is now +${gem.quality}% quality.`, '✥', 'blue');
  return '';
}

// Pacing target agreed 2026-12-05: a fresh gem reaches ~Lvl 15 in the first handful of
// high-tier maps and walks 1->20 in ~40 top-tier clears. The official step table jumps
// ~9x from 19 to 20 (242M on the last step) while a T16 monster is only ~1.2x a T10,
// so per-kill XP scales with the FOURTH POWER of map tier instead of monster level.
// Constants tuned so 40 T16 clears cover 342,051,651 xp: 40 * 35 * 3.8 * 16^4.
// A clear stands in for GEM_XP_KILLS kills; campaign and boss runs are mapped onto
// fractional tiers, which brings fresh gems to ~Lvl 9 by the end of the campaign.
const GEM_XP_KILLS = 35;
const GEM_XP_PER_KILL = 3.8;
function gemRunXp(tier) {
  return Math.max(0, Math.round(GEM_XP_KILLS * GEM_XP_PER_KILL * (tier || 0) ** 4));
}
// Only socketed gems gain experience, as in the source game: gems kept in the stash wait.
function awardGemXpForTier(tier) {
  const xp = gemRunXp(tier);
  if (!(xp > 0)) return;
  for (const entry of getSocketedGems()) addGemXp(entry.gem, xp);
}

function gemTooltip(gem) {
  if (!gem || gem.kind !== 'gem') return '';
  const data = GEM_DATA[gem.slug];
  if (!data) return '';
  const g = gemAt(gem.slug, gem.level);
  let lines = [];
  const iconData = typeof gemIcon === 'function' ? gemIcon(gem.slug) : null;
  if (iconData) lines.push(`<img src="${iconData}" alt="" style="width:32px;height:32px;image-rendering:pixelated">`);
  lines.push(`${data.n} (Level ${gem.level})`, `Color: ${data.c}`, `XP: ${gemXpLabel(gemXpProgress(gem.slug, gem.level, gem.xp, gemCharacter())) || 'gem level maxed'}`, `Quality: +${Math.max(0, Math.min(20, Number(gem.quality) || 0))}%`);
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
  return `${data.n} · Level ${gem.level} · ${gem.xp} XP${gem.quality ? ` · Quality +${gem.quality}%` : ''}`;
}

// Build-order fix: engine.js ran `state=restore()` before this module loaded, so a
// restored save never saw the wrapped migrate above. Gem-migrate the live state now.
// migrateGems is idempotent (gemVersion guard); fresh visitors have state=null and
// get gems via the wrapped starter() at character creation instead.
if (state && !(state.gemVersion >= 3)) {
  state = migrateGems(state);
  save();
}