// Passive stat-line audit (lead tool, read-only). Reads the generator's rules table and the
// shipped tree exactly like tools/test-passive-coverage.mjs, then groups every OFFICIAL stat
// line that no rule maps yet into wording families, with how often each family appears and how
// many nodes or Mastery effects would start changing the character if the family were mapped.
// This is the ground truth behind docs/BACKLOG.md's passive coverage line: it says what is left,
// not what a subagent believed. Run: node tools/passive-line-audit.mjs [top]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => readFileSync(path.join(root, name), 'utf8');

const generator = read('tools/read-passive-export.mjs');
const rules = vm.runInNewContext('[' + generator.match(/\nconst rules = \[([\s\S]*?)\n\];/)[1] + ']');
const tree = vm.runInNewContext(read('src/passive-tree.js') + '\nPASSIVE_TREE;');

// Every line with where it occurs, so a family can be judged by the nodes it would wake up.
// The generated tree keys nodes by id in the map; the entry itself has no id field.
const occurrences = new Map();
const bump = (line, id, kind) => {
  if (!occurrences.has(line)) occurrences.set(line, { count: 0, nodes: new Set(), kinds: new Set() });
  const seen = occurrences.get(line);
  seen.count++;
  seen.nodes.add(id);
  seen.kinds.add(kind);
};
for (const [id, node] of Object.entries(tree.nodes)) {
  for (const line of node.l || []) bump(line, id, node.k);
  for (const effect of node.e || []) for (const line of effect.t || []) bump(line, id, node.k);
}

const unmapped = [];
for (const [line, info] of occurrences) {
  if (rules.some(rule => rule[0].test(line))) continue;
  unmapped.push({ line, ...info });
}

// Family key: the wording with every number replaced, so "+14% to Cold Resistance" and
// "+8% to Cold Resistance" are one family.
const familyKey = line => line.replace(/\d+(?:\.\d+)?/g, '#');
const families = new Map();
for (const entry of unmapped) {
  const key = familyKey(entry.line);
  if (!families.has(key)) families.set(key, { key, lines: 0, nodes: new Set(), kinds: new Set(), samples: [] });
  const family = families.get(key);
  family.lines += entry.count;
  for (const id of entry.nodes) family.nodes.add(id);
  for (const kind of entry.kinds) family.kinds.add(kind);
  if (family.samples.length < 2) family.samples.push(entry.line);
}

const top = Number(process.argv[2] || 60);
const sorted = [...families.values()].sort((a, b) => b.lines - a.lines || a.key.length - b.key.length);
const totalLines = [...occurrences.values()].reduce((sum, info) => sum + info.count, 0);
const mapped = [...occurrences.entries()].filter(([line]) => rules.some(rule => rule[0].test(line)))
  .reduce((sum, [, info]) => sum + info.count, 0);

console.log(`Stat lines: ${totalLines} total, ${mapped} mapped, ${totalLines - mapped} unmapped`);
console.log(`${unmapped.length} distinct unmapped lines in ${families.size} wording families.\n`);

// --themes: group every unmapped line by the mechanic it would need, which is the ground truth
// behind docs/PASSIVE-GAPS.md. First matching theme wins, so the list runs specific to general.
if (process.argv.includes('--themes')) {
  const themeDefs = [
    ['Triggered skills, Grants, cooldowns and limited uses',
      /grants level|is triggered|triggered (?:while|when|to)|triggering|triggers|can be triggered|cannot be triggered|cooldown|\buses?\b (?:left|remaining)|per use|# uses|for (?:the )?(?:first|next) \d+ uses|become usable|\brecall\b/i],
    ['Traps, Mines and Timers: arming, durability, placement and detonation',
      /\bmine\b|\bmines\b|\bdetonat|trap|\btimer\b|tripwire|beartrap|\bartillery\b/i],
    ['Ailments you cause or that are on enemies (chance, duration, effect, damage with them)',
      /ailment|ignit|bleed|poison|chill|freez|frozen|shock|scrambl|\bsap\b|sunder|skitter|caustic|inflict|\bburn(ing)?\b|scorch|cremat|wither/i],
    ['Enemy is in a state the build does not track (conditions, exposures, "against Enemies that are")',
      /against (?:an? )?(?:enem|monst)|enem(?:ies|on)?\s+(?:that are|who are|afflicted|standing|stunned|ignited|burning|frozen|shocked|poisoned|bleeding|blinded|cursed|scarred|damaged|unaffected|that (?:have|can|cannot|are))|non-?cursed enem|unaffected|exposure|brand|\bmarks?\b|vulnerable|crushed|scoured|enslaved|broken|\bblind\b|\[blind|intimidat|unnerv|scorn|enslave|\bcrush\b|\bpeel\b|expose/i],
    ['Weapon class or held item type (with Axes, while holding a Shield, Main Hand Weapon)',
      /\bwith (?:axes|swords|claws|wands|staves|maces|sceptres|bows|one[- ]handed|two[- ]handed|offs?et weapons|offswords|daggers|swords|warstaves|focuses|tome|katar|machete|trap tool)|dual wield|holding a |wielding|using (?:a|an) |main hand|off hand|two handed|one handed|weapon type|shield\b|\bstaff\b|\btwo hand/i],
    ['What is equipped, and the mods, sockets or classes on it',
      /equipp?ed|equipment|if your (?:equipped|weapons?|armour)|per (?:socket|affix)|has a (?:red|blue|green|white) socket|shaped|influence|corrupted item/i],
    ['Block, stun and stagger as events the fight model never rolls',
      /\bblock|stun|stagger|knockback|overlap|ignore (?:your )?stun/i],
    ['Flasks, Charges, Tinctures and other consumable or stacked resources',
      /flask|endurance char|frenzy char|power char|\bcharges?\b|tincture|mana burn|soul core|transformation|\boil\b|draught/i],
    ['Reservation and reserved Life, Mana or Es',
      /reserv/i],
    ['Minions, Totems and Constructs beyond their damage (life, count, placement, exploding)',
      /minion|spectre|skeleton|golem|homunculus|summon|effigy|simulacrum|construct|totem|\bartillery\b|pinnacle|spool/i],
    ['Events and recent history (Recently, when you Kill, per Block, how long you have been X)',
      /recently|when you |each time|on (?:kill|block|hit|cast|death)|per (?:kill|hit|block|second you|(?:enemy |monster )?killed|use)|you.?ve been|for each (?:different|enemy|nearby|charge|second)|have (?:not )?been (?:hit|damaged|killed|blocking)|life per enemy|mana per enemy|when (?:an? enemy|enemies) (?:are )?killed|that (?:you|are) kill/i],
    ['Targeting: additional Targets, Chains, Projectiles, number of hits, range in metres',
      /additional target|number of (?:targets|projectiles|chains|times)|chain|pierce|piercing|targets? (?:gain|are|hit|within)|metres|to (?:your )?range|strike range|trigger radius|area of effect of (?:your )?(?:trap|mine|area)|\btargets\b/i],
    ['Support and link structure (Socketed Gems are Supported by, Links, Support gem quality)',
      /socketed gems|supported by|support gem|links?\b|linked|virtual (?:frenzy|power|endurance) support|awakened|quality of socketed|gem socket/i],
    ['Curses, Auras and their potency or limits',
      /\bcurse|aura|hex|decurse|hex limit|mana reservation of (?:curse|aura)|non-?curse aura/i],
    ['Movement, position, facing and light radius',
      /light radius|while (?:stationary|moving|running|idle|not moving|on the move|turned|facing)|stationary|\bmove\b|movement speed|facing|per degree|direction/i],
    ['Enemy defence rolls (cannot Block or Evade you, ignoring Damage Reduction, Defend with Armour)',
      /cannot (?:block|evade|dodge)|damage reduction|defend with|armour (?:is|takes|reduction)|reduce.{0,20}armour|enemy (?:armour|defence|evasion)/i],
    ['Buffs, Stances and states on you (Fortified, Onslaught, Rage, Guard, Ward, Low Life)',
      /fortified|onslaught|unnerve|roused|rallying|enduring|\brage\b|stance|guard skill|\bward\b|suppression|suppress|phasing|mirage|anvil|bliss|momentum|equilibrium|weighted|fanatic|low life|high (?:life|energy shield)|when on |while (?:on|under|affected by|beneath)|buff/i],
    ['Atlas, Maps, loot and other systems this game does not have',
      /\bmap\b|atlas|treasure|rarity|quantity|drop|magic (?:items?|monsters?)|unique (?:items?|monsters?)|blight|incursion|maven|echoscope|delirium|heist|expedition|delve|essence|shrine|abyss|crucible|labyrinth|vindication|talisman|masterwork| expedition|pinnacle of ageless/i],
  ].map(([title, re]) => [title, new RegExp(re.source, 'i')]);
  const OTHER = 'Other wording this build has no mechanic for yet';
  const buckets = new Map();
  const bucket = title => {
    if (!buckets.has(title)) buckets.set(title, { title, lines: 0, nodes: new Set(), kinds: new Set(), samples: [] });
    return buckets.get(title);
  };
  const whyAt = process.argv.indexOf('--why');
  if (whyAt > 0) {
    const line = process.argv[whyAt + 1] || '';
    const def = themeDefs.find(([, re]) => re.test(line));
    console.log((def ? def[0] : OTHER) + '\n  <- ' + line);
    process.exit(0);
  }
  for (const entry of unmapped) {
    const def = themeDefs.find(([, re]) => re.test(entry.line));
    const group = bucket(def ? def[0] : OTHER);
    group.lines += entry.count;
    for (const id of entry.nodes) group.nodes.add(id);
    for (const kind of entry.kinds) group.kinds.add(kind);
    if (group.samples.length < 3) group.samples.push(entry.line);
  }
  const groups = [...buckets.values()].filter(group => group.lines).sort((a, b) => b.lines - a.lines);
  for (const group of groups) {
    console.log(String(group.lines).padStart(5) + '  ' + String(group.nodes.size).padStart(4) + ' nodes  ' + group.title);
    for (const sample of group.samples) console.log('             e.g. ' + sample);
  }
  console.log(`\nTheme report covers ${groups.reduce((sum, group) => sum + group.lines, 0)} of ${totalLines - mapped} unmapped lines.`);
  process.exit(0);
}

// A node or effect is woken only when the family is the last one it needs, so report both the
// reach (how many carriers hold at least one unmapped line of this family) and the share of
// carriers whose every unmapped line belongs to families listed above it.
let wakeNodes = new Set(), wakeEffects = 0;
for (const family of sorted.slice(0, top)) {
  console.log(String(family.lines).padStart(5) + '  ' + String(family.nodes.size).padStart(4) + ' nodes  [' +
    [...family.kinds].join(',') + ']  ' + family.key + (family.samples.length > 1 ? '   e.g. ' + family.samples[0] : ''));
}

// How many carriers would go live if every family listed above were mapped.
const covered = new Set(sorted.slice(0, top).map(family => family.key));
const carriers = [];
for (const [id, node] of Object.entries(tree.nodes)) {
  const own = (node.l || []).filter(line => !rules.some(rule => rule[0].test(line)));
  if (own.length) carriers.push({ id, k: node.k, need: own });
  for (const effect of node.e || []) {
    const need = (effect.t || []).filter(line => !rules.some(rule => rule[0].test(line)));
    if (need.length) carriers.push({ id: id + '/' + effect.i, k: 'mastery', need });
  }
}
const ready = carriers.filter(carrier => carrier.need.every(line => covered.has(familyKey(line))));
const partial = carriers.filter(carrier => carrier.need.some(line => covered.has(familyKey(line))));
console.log(`\nTop ${top} families would make ${ready.length} carriers fully live and ${partial.length} partly live` +
  ` out of ${carriers.length} carriers with something unmapped.`);
const kinds = {};
for (const carrier of ready) kinds[carrier.k] = (kinds[carrier.k] || 0) + 1;
console.log('Carrier kinds among fully live carriers: ' +
  Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(', '));
