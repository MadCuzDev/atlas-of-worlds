'use strict';
const BOSSES = [
 ['The Black Star',5,'polaric',5200,2100,'Polaric Void'],
 ['The Infinite Hunger',8,'writhing',11200,4200,'Seething Chyme'],
 ['The Searing Exarch',11,'incandescent',24000,7800,'Absence of Patience and Wisdom'],
 ['The Eater of Worlds',14,'screaming',42000,12000,'Absence of Symmetry and Harmony'],
 ['The Maven',17,'maven',70000,17000,'Absence of Mercy and Empathy']
];
const MAPS = ['Beach Map','Dunes Map','Jungle Valley Map','Atoll Map','Cemetery Map','City Square Map','Crimson Temple Map','Burial Chambers Map','Strand Map','Mesa Map','Coves Map','Bog Map','Tower Map','Tropical Island Map','Defiled Cathedral Map','Glacier Map','Abomination Map'];
const CURRENCY = {
 spark:["Orb of Transmutation",'✦','blue',0,1], shift:["Orb of Alteration",'◈','gray',0,1], bind:["Orb of Binding",'✧','green',0,1],
 gild:["Orb of Alchemy",'◉','gold',0,2], flux:["Chaos Orb",'✺','red',0,2], chisel:["Blacksmith's Whetstone",'⟐','gray',0,1],
 purge:["Orb of Scouring",'◇','gray',0,2], augment:["Orb of Augmentation",'✚','blue',1,2], chance:["Orb of Chance",'☄','violet',1,2],
 gem:["Jeweller's Orb",'◬','blue',1,2], dye:["Chromatic Orb",'◒','violet',2,2], thread:["Orb of Fusing",'⛓','gray',2,2],
 regal:["Regal Orb",'♜','gold',3,2], prism:["Gemcutter's Prism",'✥','blue',12,2], 
essHatred1:["Whispering Essence of Hatred",'◆','red',1,1],
essHatred2:["Muttering Essence of Hatred",'◆','red',2,2],
essHatred3:["Weeping Essence of Hatred",'◆','red',3,3],
essHatred4:["Wailing Essence of Hatred",'◆','red',4,4],
essHatred5:["Screaming Essence of Hatred",'◆','red',5,5],
essHatred6:["Shrieking Essence of Hatred",'◆','red',6,6],
essHatred7:["Deafening Essence of Hatred",'◆','red',7,7],
essWoe1:["Whispering Essence of Woe",'◆','red',1,1],
essWoe2:["Muttering Essence of Woe",'◆','red',2,2],
essWoe3:["Weeping Essence of Woe",'◆','red',3,3],
essWoe4:["Wailing Essence of Woe",'◆','red',4,4],
essWoe5:["Screaming Essence of Woe",'◆','red',5,5],
essWoe6:["Shrieking Essence of Woe",'◆','red',6,6],
essWoe7:["Deafening Essence of Woe",'◆','red',7,7],
essGreed1:["Whispering Essence of Greed",'◆','red',1,1],
essGreed2:["Muttering Essence of Greed",'◆','red',2,2],
essGreed3:["Weeping Essence of Greed",'◆','red',3,3],
essGreed4:["Wailing Essence of Greed",'◆','red',4,4],
essGreed5:["Screaming Essence of Greed",'◆','red',5,5],
essGreed6:["Shrieking Essence of Greed",'◆','red',6,6],
essGreed7:["Deafening Essence of Greed",'◆','red',7,7],
essContempt1:["Whispering Essence of Contempt",'◆','red',1,1],
essContempt2:["Muttering Essence of Contempt",'◆','red',2,2],
essContempt3:["Weeping Essence of Contempt",'◆','red',3,3],
essContempt4:["Wailing Essence of Contempt",'◆','red',4,4],
essContempt5:["Screaming Essence of Contempt",'◆','red',5,5],
essContempt6:["Shrieking Essence of Contempt",'◆','red',6,6],
essContempt7:["Deafening Essence of Contempt",'◆','red',7,7],
essSorrow2:["Muttering Essence of Sorrow",'◆','red',2,2],
essSorrow3:["Weeping Essence of Sorrow",'◆','red',3,3],
essSorrow4:["Wailing Essence of Sorrow",'◆','red',4,4],
essSorrow5:["Screaming Essence of Sorrow",'◆','red',5,5],
essSorrow6:["Shrieking Essence of Sorrow",'◆','red',6,6],
essSorrow7:["Deafening Essence of Sorrow",'◆','red',7,7],
essAnger2:["Muttering Essence of Anger",'◆','red',2,2],
essAnger3:["Weeping Essence of Anger",'◆','red',3,3],
essAnger4:["Wailing Essence of Anger",'◆','red',4,4],
essAnger5:["Screaming Essence of Anger",'◆','red',5,5],
essAnger6:["Shrieking Essence of Anger",'◆','red',6,6],
essAnger7:["Deafening Essence of Anger",'◆','red',7,7],
essTorment2:["Muttering Essence of Torment",'◆','red',2,2],
essTorment3:["Weeping Essence of Torment",'◆','red',3,3],
essTorment4:["Wailing Essence of Torment",'◆','red',4,4],
essTorment5:["Screaming Essence of Torment",'◆','red',5,5],
essTorment6:["Shrieking Essence of Torment",'◆','red',6,6],
essTorment7:["Deafening Essence of Torment",'◆','red',7,7],
essFear2:["Muttering Essence of Fear",'◆','red',2,2],
essFear3:["Weeping Essence of Fear",'◆','red',3,3],
essFear4:["Wailing Essence of Fear",'◆','red',4,4],
essFear5:["Screaming Essence of Fear",'◆','red',5,5],
essFear6:["Shrieking Essence of Fear",'◆','red',6,6],
essFear7:["Deafening Essence of Fear",'◆','red',7,7],
essSuffering3:["Weeping Essence of Suffering",'◆','red',3,3],
essSuffering4:["Wailing Essence of Suffering",'◆','red',4,4],
essSuffering5:["Screaming Essence of Suffering",'◆','red',5,5],
essSuffering6:["Shrieking Essence of Suffering",'◆','red',6,6],
essSuffering7:["Deafening Essence of Suffering",'◆','red',7,7],
essRage3:["Weeping Essence of Rage",'◆','red',3,3],
essRage4:["Wailing Essence of Rage",'◆','red',4,4],
essRage5:["Screaming Essence of Rage",'◆','red',5,5],
essRage6:["Shrieking Essence of Rage",'◆','red',6,6],
essRage7:["Deafening Essence of Rage",'◆','red',7,7],
essWrath3:["Weeping Essence of Wrath",'◆','red',3,3],
essWrath4:["Wailing Essence of Wrath",'◆','red',4,4],
essWrath5:["Screaming Essence of Wrath",'◆','red',5,5],
essWrath6:["Shrieking Essence of Wrath",'◆','red',6,6],
essWrath7:["Deafening Essence of Wrath",'◆','red',7,7],
essDoubt3:["Weeping Essence of Doubt",'◆','red',3,3],
essDoubt4:["Wailing Essence of Doubt",'◆','red',4,4],
essDoubt5:["Screaming Essence of Doubt",'◆','red',5,5],
essDoubt6:["Shrieking Essence of Doubt",'◆','red',6,6],
essDoubt7:["Deafening Essence of Doubt",'◆','red',7,7],
essAnguish4:["Wailing Essence of Anguish",'◆','red',4,4],
essAnguish5:["Screaming Essence of Anguish",'◆','red',5,5],
essAnguish6:["Shrieking Essence of Anguish",'◆','red',6,6],
essAnguish7:["Deafening Essence of Anguish",'◆','red',7,7],
essLoathing4:["Wailing Essence of Loathing",'◆','red',4,4],
essLoathing5:["Screaming Essence of Loathing",'◆','red',5,5],
essLoathing6:["Shrieking Essence of Loathing",'◆','red',6,6],
essLoathing7:["Deafening Essence of Loathing",'◆','red',7,7],
essSpite4:["Wailing Essence of Spite",'◆','red',4,4],
essSpite5:["Screaming Essence of Spite",'◆','red',5,5],
essSpite6:["Shrieking Essence of Spite",'◆','red',6,6],
essSpite7:["Deafening Essence of Spite",'◆','red',7,7],
essZeal4:["Wailing Essence of Zeal",'◆','red',4,4],
essZeal5:["Screaming Essence of Zeal",'◆','red',5,5],
essZeal6:["Shrieking Essence of Zeal",'◆','red',6,6],
essZeal7:["Deafening Essence of Zeal",'◆','red',7,7],
essMisery5:["Screaming Essence of Misery",'◆','red',5,5],
essMisery6:["Shrieking Essence of Misery",'◆','red',6,6],
essMisery7:["Deafening Essence of Misery",'◆','red',7,7],
essDread5:["Screaming Essence of Dread",'◆','red',5,5],
essDread6:["Shrieking Essence of Dread",'◆','red',6,6],
essDread7:["Deafening Essence of Dread",'◆','red',7,7],
essScorn5:["Screaming Essence of Scorn",'◆','red',5,5],
essScorn6:["Shrieking Essence of Scorn",'◆','red',6,6],
essScorn7:["Deafening Essence of Scorn",'◆','red',7,7],
essEnvy5:["Screaming Essence of Envy",'◆','red',5,5],
essEnvy6:["Shrieking Essence of Envy",'◆','red',6,6],
essEnvy7:["Deafening Essence of Envy",'◆','red',7,7],
essDesolation:["Essence of Desolation",'◆','red',1,1],
essTrickery:["Essence of Trickery",'◆','red',1,1],
essHysteria:["Essence of Hysteria",'◆','red',1,1],
essInsanity:["Essence of Insanity",'◆','red',1,1],
essHorror:["Essence of Horror",'◆','red',1,1],
essDelirium:["Essence of Delirium",'◆','red',1,1], annul:["Orb of Annulment",'⊖','gray',4,3],
 fossil:["Jagged Fossil",'⟡','green',4,3], catalyst:["Prismatic Catalyst",'✣','gold',5,3], vaal:["Vaal Orb",'⬗','red',6,4],
 life:["Wild Crystallised Lifeforce",'❋','green',6,4], exalt:["Exalted Orb",'❈','gold',8,4],
 divine:["Divine Orb",'☼','violet',9,4], mirror:["Mirror of Kalandra",'◐','blue',19,8],
 fracture:["Fracturing Orb",'▣','blue',12,6], influence:["Crusader's Exalted Orb",'☽','violet',13,6], awakener:["Awakener's Orb",'✥','violet',15,7],
 veil:["Veiled Exalted Orb",'☁','gray',10,4], eldritch:["Lesser Eldritch Ichor",'⌖','blue',11,5], ember:["Lesser Eldritch Ember",'☀','red',11,5],
 temper:["Tempering Orb",'♦','red',14,5], tailoring:["Tailoring Orb",'▧','green',14,5], compass:["Cartographer's Chisel",'◩','gray',10,2],
 scarabH:["Ambush Scarab",'♜','gold',10,3], scarabF:["Essence Scarab",'✹','red',10,3], scarabA:["Domination Scarab",'❖','green',10,3],
 imprint:["Craicic Chimeral",'◌','green',8,4], split:["Fenumal Plagued Arachnid",'◫','gray',13,5],
 scrap:["Armourer's Scrap",'▤','gray',0,2], resonator:['Primitive Chaotic Resonator','◫','green',4,3],
 hunter:["Hunter's Exalted Orb",'◆','green',13,6], regret:['Orb of Regret','◇','gray',3,3], unmake:['Orb of Unmaking','◇','gray',10,2],
 taintWeapon:["Tainted Blacksmith's Whetstone",'⬗','red',11,5], taintArmour:["Tainted Armourer's Scrap",'⬗','red',11,5],
 polaric:['Polaric Invitation','❄','blue',99,4], writhing:['Writhing Invitation','◈','blue',99,4], incandescent:['Incandescent Invitation','☀','red',99,4],
 screaming:['Screaming Invitation','◉','blue',99,4], maven:["The Maven's Writ",'✧','violet',99,4]
};
// A weapon's base list is the official table (src/weapon-bases.js, generated by
// tools/emit-weapon-table.mjs from poedb's cards). The index into WEAPON_BASES is what a saved
// weapon stores, so the first four rows are the bases older saves point at - that order is part
// of the save format, not a detail of this file.
const WEAPON_NAMES=WEAPON_BASES.map(base=>base.name);
const SLOT = {
 weapon:['Weapon','⚔',WEAPON_NAMES],
 helmet:['Helmet','♛',['Iron Hat','Barbute Helmet','Close Helmet','Eternal Burgonet']],
 body:['Body armour','♜',['Simple Robe','Copper Plate','Full Plate','Astral Plate']],
 gloves:['Gloves','✋',['Iron Gauntlets','Steel Gauntlets','Antique Gauntlets','Titan Gauntlets']],
 boots:['Boots','♟',['Iron Greaves','Steel Greaves','Antique Greaves','Titan Greaves']],
 ring:['Ring','◈',['Iron Ring','Coral Ring','Two-Stone Ring','Vermillion Ring']],
 ring2:['Ring','◈',['Iron Ring','Coral Ring','Two-Stone Ring','Vermillion Ring']],
 amulet:['Amulet','◇',['Amber Amulet','Jade Amulet','Turquoise Amulet','Onyx Amulet']]
};
// Both ring slots draw from the same four bases, so a ring is a ring whichever hand
// of jewellery it sits in: the affix pool, socket rules and catalyst recipes below
// treat ring and ring2 alike.
const JEWELLERY=['ring','ring2','amulet'];
// The two ring slots hold the same bases, so a ring may be worn in either one. The
// equip path asks homeSlots where an item fits instead of trusting its own slot key.
const SLOT_TWINS={ring:'ring2',ring2:'ring'};
const homeSlots=item=>SLOT_TWINS[item.slot]?[item.slot,SLOT_TWINS[item.slot]]:[item.slot];
// Where an item goes when it is equipped: the slot the player asked for if that is a
// legal home, otherwise the slot they are looking at, otherwise its own slot.
const equipTarget=(item,hint,selected)=>{
  const homes=homeSlots(item);
  return homes.includes(hint)?hint:homes.includes(selected)?selected:homes[0];
};
// Base properties and ranges are from the linked PoEDB item pages. The weapon half IS the official
// table: damage, attacks per second, base crit and weapon range read off the row, so a base needs
// no hand-written numbers anywhere in the engine.
//
// A card states its accuracy in one of two wordings, and they are two different stats: "+N to
// Accuracy Rating" is a flat rating, "N% increased Global Accuracy Rating" multiplies the total.
// Both are read as the stat they name, which is what the official model does. This is also why the
// four bases old saves hold need no pinned numbers any more: Corroded Blade and Bastard Sword print
// the increased form, Longsword and Vaal Greatsword the flat form, and each now lands where it belongs.
const weaponAccuracy=base=>{
 const flat=base.implicits.find(line=>/^\+\d+ to Accuracy Rating$/.test(line));
 return flat?Number(/\d+/.exec(flat)[0]):0;
};
const weaponAccuracyPct=base=>{
 const pct=base.implicits.find(line=>/^\d+% increased Global Accuracy Rating$/.test(line));
 return pct?Number(/\d+/.exec(pct)[0]):0;
};
const weaponRow=(base,index)=>({physical:base.dmg,aps:base.aps,crit:base.crit,range:base.range,
 level:base.level,family:base.family,hand:base.hand,accuracy:weaponAccuracy(base),
 accuracyPct:weaponAccuracyPct(base)});
const BASES={
 weapon:WEAPON_BASES.map(weaponRow),
 helmet:[{armour:[9,13],level:1},{armour:[92,115],level:18},{armour:[130,150],level:26},{armour:[373,429],level:69}],
 body:[{es:[14,20],level:3},{armour:[176,221],level:17},{armour:[284,319],level:28},{armour:[711,782],res:10,level:62}],
 gloves:[{armour:[6,9],level:1},{armour:[116,127],level:35},{armour:[129,154],level:39},{armour:[242,278],level:69}],
 boots:[{armour:[6,9],level:1},{armour:[32,42],level:9},{armour:[122,144],level:37},{armour:[241,278],level:68}],
 ring:[{physical:[1,4],level:2},{life:25,level:4},{res:14,dualRes:true,level:20},{incLife:6,level:80}],
 ring2:[{physical:[1,4],level:2},{life:25,level:4},{res:14,dualRes:true,level:20},{incLife:6,level:80}],
 amulet:[{str:25,level:7},{dex:25,level:7},{dex:20,int:20,level:20},{str:13,dex:13,int:13,level:25}]
};
// The item class a base belongs to. Armour has one class per slot; a weapon's class is on its own
// row of the official table, and that word is exactly what the official passive lines key off
// ("with Swords", "with Bows"). baseClass() is the only reader: the Codex shelves gear by it and
// build() uses it for the weapon-type wordings below, and none of it is written to a save.
const BASE_CLASS={helmet:'Helmet',body:'Chest',gloves:'Gloves',boots:'Boots',
 ring:'Ring',ring2:'Ring',amulet:'Amulet'};
const baseClass=(slot,index)=>slot==='weapon'?(WEAPON_BASES[index]?.family||'Weapon'):BASE_CLASS[slot];
// One hand or two, from the same row: the lines that say "with Two Handed Melee Weapons" need it,
// and a Bow or Warstaff is two-handed even though its family word says otherwise.
const baseHand=(slot,index)=>slot==='weapon'?(WEAPON_BASES[index]?.hand||'two'):null;
// The weapon-type words a base answers, and they are what the official wordings match against.
// One base answers several at once: a Thrusting One Hand Sword is a Sword AND a one-handed melee
// weapon, while a Warstaff is deliberately not a Staff (the game keeps those classes apart) and a
// Bow is never a melee weapon. The list mirrors the words tools/read-passive-export.mjs stores on
// its weapon-type stats, and tools/test-weapon-bases.mjs fails if a stored word belongs to no base.
const WEAPON_WORD_BY_CLASS={'Claws':'Claw','Daggers':'Dagger','Rune Daggers':'Dagger','Wands':'Wand',
 'One Hand Swords':'Sword','Thrusting One Hand Swords':'Sword','Two Hand Swords':'Sword',
 'One Hand Axes':'Axe','Two Hand Axes':'Axe','One Hand Maces':'Mace','Two Hand Maces':'Mace',
 'Sceptres':'Sceptre','Bows':'Bow','Staves':'Staff','Warstaves':'Warstaff','Fishing Rods':'Fishing Rod'};
const weaponWords=(index)=>{
 const row=WEAPON_BASES[index];
 if(!row)return new Set();
 const words=new Set();
 if(WEAPON_WORD_BY_CLASS[row.cls])words.add(WEAPON_WORD_BY_CLASS[row.cls]);
 if(row.family!=='Bow')words.add(row.hand==='two'?'Two Handed Melee Weapon':'One Handed Melee Weapon');
 return words;
};
// The bases a drop may roll from: the whole official table except the duplicate Royale rows (two
// bases, same display name as another base, so a save naming one would be ambiguous) and the
// Energy Blades, which print no physical damage and would power an attack with nothing.
const WEAPON_DROP=WEAPON_BASES.map((base,index)=>({base,index}))
 .filter(({base})=>!base.flags.includes('variant')&&base.dmg).map(({index})=>index);
// Required Level is the only gate poedb publishes per base (there is no item level on a base card),
// so it is the drop gate: a drop can only wear a base its level reaches. The band keeps the pick
// near the level - a level 30 drop draws from bases needing 19 to 30 - so a low-end base never
// disappears from a high-level character's world either, and the pool is never empty because the
// cheapest bases print Required Level 1.
const WEAPON_LEVEL_BAND=12;
const weaponBaseIndex=ilvl=>{
 const reached=WEAPON_DROP.filter(index=>WEAPON_BASES[index].level<=ilvl);
 const near=reached.filter(index=>WEAPON_BASES[index].level>ilvl-WEAPON_LEVEL_BAND);
 const pool=near.length?near:reached;
 return pool.length?pick(pool):WEAPON_DROP[0];
};
const average=range=>range?(range[0]+range[1])/2:0;
function baseProperties(item){
 const b=BASES[item.slot][item.base];
 if(item.rarity==='relic')return ['6 Linked White Sockets','No Socket Requirements'];
 return [
  b.physical?'Physical Damage '+b.physical.join('–'):'',
  b.crit?'Critical Strike Chance '+b.crit+'%':'',
  b.aps?'Attacks per Second '+b.aps.toFixed(2):'',
  b.range?'Weapon Range '+b.range+' metres':'',
  b.armour?'Armour '+b.armour.join('–'):'',
  b.es?'Energy Shield '+b.es.join('–'):'',
  b.accuracy?'+'+b.accuracy+' to Accuracy Rating':'',
  // A card states its accuracy in one of the two wordings, and the panel prints whichever it uses:
  // these are different stats, so printing a flat number for a card that says "increased" would put
  // a figure on the item the model does not apply.
  b.accuracyPct?b.accuracyPct+'% increased Global Accuracy Rating':'',
  b.life?'+'+b.life+' to Maximum Life':'',
  b.incLife?b.incLife+'% increased Maximum Life':'',
  b.res?'+'+b.res+'% to '+(b.dualRes?'Fire and Lightning Resistances':'All Elemental Resistances'):'',
  b.str?'+'+b.str+' to Strength':'',
  b.dex?'+'+b.dex+' to Dexterity':'',
  b.int?'+'+b.int+' to Intelligence':'',
  // A weapon card prints its requirements, and the printed Required Level is what decides whether
  // a drop can wear the base. Requirements are shown, never enforced: a socket colour is a hint in
  // this game, and an attribute gate would be a new way to lose an item over nothing.
  item.slot==='weapon'?weaponRequires(item.base):''
 ].filter(Boolean);
}
// The requirement line in the shape the official card prints it, from the same pinned numbers.
const weaponRequires=index=>{
 const base=WEAPON_BASES[index];
 if(!base)return '';
 const stats=[base.str?base.str+' Str':'',base.dex?base.dex+' Dex':'',base.int?base.int+' Int':'']
  .filter(Boolean);
 return 'Requires ' + ['Level ' + base.level, ...stats].filter(Boolean).join(', ');
};
const AFFIX = {
 power:['Physical Damage','pre',12,'flat'], damage:['Increased Physical Damage','pre',20,'%'], life:['to Maximum Life','pre',32,'flat'], leech:['% of Physical Attack Damage Leeched as Life','pre',7,'tenths'],
 armour:['Armour','pre',32,'flat'], ward:['Energy Shield','pre',25,'flat'], speed:['Increased Attack Speed','suf',12,'%'],
 resist:['to all Elemental Resistances','suf',9,'%'], crit:['Increased Critical Strike Chance','suf',5,'%'], multi:['Critical Strike Multiplier','suf',15,'%'],
 regen:['Life regenerated per second','suf',10,'flat'], loot:['Increased Rarity of Items Found','suf',8,'%']
};
const SCARABS = [['scarabH',4,'Additional Strongboxes'],['scarabF',3,'Additional Imprisoned Monsters'],['scarabA',3,'Additional Shrines']];
// The Atlas tree's chance modifiers add the corresponding map content. One point
// of chance is a tenth of a guaranteed object, so 100% adds one Strongbox.
function mapMechanics(m){
 const chance=atlasTotals();
 const added=key=>Math.floor((chance[key]||0)/100);
 return {
  boxes:(m.scarabs.includes('scarabH')?4:0)+added('strongbox'),
  essences:(m.scarabs.includes('scarabF')?3:0)+Math.floor(((chance.essence||0)+(chance.essenceMany||0))/100),
  shrines:(m.scarabs.includes('scarabA')?3:0)+added('shrine')
 };
}
// The Atlas offers "X% increased Maps found in your Maps" and "Maps found have X% chance to become
// 1 tier higher". This game commissions a Map from the device instead of carrying one in a bag, so
// the honest reading is a chance that the Map you commission is one the Atlas already gave you: the
// run costs no currency, and such a found Map can arrive one tier higher, held to the same ladder
// the device list uses. One roll per run, so it can never hand out a stack of Maps.
function foundMap(index){
 const {mapSupply:supply,mapTierUp:tierUp}=atlasEffects();
 if(!(supply>0)||Math.random()>=supply/100)return {index,found:false};
 const higher=index+1<MAX_MAP_TIER&&tierUnlocked(index+2)&&Math.random()<tierUp/100;
 return {index:higher?index+1:index,found:true,tier:higher};
}
const SKILLS = {
 cleave:['Cleave','A melee attack that hits enemies in an arc.',1,1,0],
 volley:['Heavy Strike','Single-target attack with a chance to deal Double Damage.',1.27,1,-.10],
 ward:['Perforate','Sand Stance spreads spikes over a wider area.',.98,1,.12],
 curse:['Lacerate','Blood Stance grants a chance to cause Bleeding.',1.12,1,.02]
};
const SAVE_KEY='ashen-atlas-v1';
const CHARACTER_SLOTS=3;
const SLOT_KEY=SAVE_KEY+'-slots';
const CHARACTER_NAME_PATTERN='[A-Za-z_]{3,23}';
const characterNamePattern=new RegExp('^'+CHARACTER_NAME_PATTERN+'$');
const validCharacterName=name=>typeof name==='string'&&name===name.trim()&&characterNamePattern.test(name);
const MAX_LEVEL=100;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const random=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const pick=list=>list[random(0,list.length-1)];
const amount=(key)=>state.cash[key] || 0;
const give=(key,count=1)=>{state.cash[key]=amount(key)+count;};
const spend=(key,count=1)=>{if(amount(key)<count)return false;give(key,-count);return true;};
const clone=value=>JSON.parse(JSON.stringify(value));
const id=()=>globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
// An item's base is the pair (index, name): SLOT's third entry is the name list and BASES is
// the row that same index reads for damage and armour, so every writer has to move the two
// halves together. Writing one without the other is what makes a stale index show one base
// and hit like another once the tables grow.
const setBase=(item,index)=>{
 const list=SLOT[item.slot]?.[2];
 if(!list||!Number.isInteger(index)||index<0||index>=list.length)return false;
 item.base=index;item.baseName=list[index];
 return true;
};
function makeItem(slot,ilvl,rarity='normal',starter=false){
 // A weapon draws a base from the official table by its Required Level; every other slot still
 // takes the best of its four rows the drop level reaches, as it always has.
 const quality=0, base=starter?0:slot==='weapon'?weaponBaseIndex(ilvl):
  BASES[slot].findLastIndex((b,index)=>index===0||ilvl>=b.level);
 const item={id:id(),slot,ilvl,base,rarity,quality,sockets:JEWELLERY.includes(slot)?0:1,links:1,
  colors:JEWELLERY.includes(slot)?[]:['R'],mods:[],locks:[],implicit:[],corrupt:false,
  baseName:SLOT[slot][2][base]};
 if(rarity==='relic')makeTabula(item);
 else if(rarity!=='normal')reroll(item,rarity);
 return item;
}
function makeTabula(item){
 item.rarity='relic';item.mods=[];item.implicit=[];item.sockets=6;item.links=6;item.colors=Array(6).fill('W');
 setBase(item,0);
}
function migrate(x){
 if(!x||x.v!==1)return x;
 // A save whose fixed-length arrays are SHORT is repaired, not refused. validSave demands
 // exactly 10 clears, 17 map tiers and 5 boss wins, and a refusal is not a warning: restore()
 // answers null, the page opens character creation, and creating writes over the only copy of
 // that character. One missing trailing entry (the 2026-12-07 report: 16 mapWins) must never
 // cost a player their exile. Only a short array is padded with zeros - an array that is
 // longer than the engine has slots for is still a save this build cannot honour.
 for(const [key,count] of [['clears',10],['mapWins',17],['bossWins',5]]){
  if(Array.isArray(x[key])&&x[key].length<count)x[key]=[...x[key],...Array(count-x[key].length).fill(0)];
 }
 if(Array.isArray(x.atlas)){
  // Saves from before the Atlas tree used the official export had a short list
  // of hand-made Atlas modifiers. Their points go back to the player.
  x.atlas=initialAtlasTree();
  if(Array.isArray(x.log)){
   x.log.unshift({text:'The Atlas now follows the official tree. Previous Atlas allocations were refunded.',icon:'✧',tone:'gold',time:Date.now()});
   x.log=x.log.slice(0,30);
  }
 }
 if(!Object.hasOwn(x,'passiveTree')){
  x.passiveTree=initialPassiveTree();
  if(x.paths&&Object.values(x.paths).some(n=>Number.isInteger(n)&&n>0)&&Array.isArray(x.log)){
   x.log.unshift({text:'Passive skill points are available to allocate in the new tree.',icon:'✦',tone:'gold',time:Date.now()});
   x.log=x.log.slice(0,30);
  }
 }
 delete x.paths;
 if(x.passiveTree&&Array.isArray(x.passiveTree.allocated)&&
  x.passiveTree.allocated.some(id=>!Object.hasOwn(PASSIVE_NODES,String(id)))){
  const old=x.passiveTree;
  x.passiveTree={...initialPassiveTree(),
   classId:Object.hasOwn(PASSIVE_CLASSES,old.classId)?old.classId:'duelist',
   jewels:Array.isArray(old.jewels)?old.jewels:[],
   refundsSpent:Number.isInteger(old.refundsSpent)?old.refundsSpent:0};
  if(Array.isArray(x.log)){
   x.log.unshift({text:'The passive tree now follows the official layout. Allocated passives were refunded.',icon:'✦',tone:'gold',time:Date.now()});
   x.log=x.log.slice(0,30);
  }
 }
 if(!Object.hasOwn(x,'characterName'))x.characterName='Exile';
 // The Scion is an ordinary class now, so the flag that once recorded her rescue is
 // simply true: old saves keep the key and no rewrite is needed to play her.
 x.scionUnlocked=true;
 // The second ring slot arrives with this version, so a save written before it gets a
 // plain starting ring in the new slot. This sits above the terminology short-circuit
 // below, which returns current saves early.
 if(x.gear&&!Object.hasOwn(x.gear,'ring2'))x.gear.ring2=makeItem('ring2',1,'normal',true);
 migrateCampaign(x);
 if(x.cash&&x.cash.essence){x.cash.essGreed7=(x.cash.essGreed7||0)+x.cash.essence;delete x.cash.essence;}
 // An item's base is a NAME, not an index. A base table grows between builds, and an index
 // that is out of the current table would be refused by validSave - and a refusal is not a
 // warning, it is a deleted character (readSlot answers null, the page opens character
 // creation, and creating a character writes over the only copy of that slot). So the base
 // is resolved HERE, before validSave ever sees the save: the saved baseName wins, a save
 // that predates baseName keeps its index, and a base that matches nothing falls back to
 // the slot's first base. resolveBaseName rewrites the index to match, so every reader
 // after this one sees the same base. This runs even for terminology===2 saves.
 for(const item of [...Object.values(x.gear||{}),...(Array.isArray(x.bag)?x.bag:[])]){
  resolveBaseName(item);
  if(item?.imprint)resolveBaseName(item.imprint);
 }
 if(x.terminology===2)return x;
 for(const [k,to] of [['craft','spark'],['key','polaric'],['crest','flux']]){
  if(x.cash?.[k])x.cash[to]=(x.cash[to]||0)+x.cash[k];
  if(x.cash)delete x.cash[k];
 }
 const fix=item=>{
  if(!item||typeof item!=='object')return;
  if(item.influence==='Eclipse')item.influence='Crusader';
  if(item.influence==='Converged')item.influence='Crusader and Hunter';
  if(item.enchant==='Temper')item.enchant='Tempering Orb';
  if(item.enchant==='Tailor')item.enchant='Tailoring Orb';
  if(Array.isArray(item.locks))item.locks=item.locks.map(k=>k==='life'?'caster':k);
  if(item.rarity==='relic'){
   if(item.slot==='body'&&item.base===0)makeTabula(item);
   else item.rarity='rare';
  }
  if(item.imprint&&typeof item.imprint==='object'&&!item.imprint.imprint)fix(item.imprint);
 };
 for(const item of Object.values(x.gear||{}))fix(item);
 for(const item of Array.isArray(x.bag)?x.bag:[])fix(item);
 x.terminology=2;
 if(Array.isArray(x.log))x.log=[];
 return x;
}
function starter(characterName,classId){
  const time=Date.now();
  const s = {v:1,terminology:2,characterName,scionUnlocked:true,time,act:0,clears:Array(10).fill(0),campaign:newCampaign(),mapWins:Array(17).fill(0),bossWins:Array(5).fill(0),level:1,xp:0,skills:'cleave',passiveTree:initialPassiveTree(classId),
  cash:{spark:4,shift:2,bind:2,gild:1,flux:2,chisel:5,scrap:5},gear:Object.fromEntries(Object.keys(SLOT).map(slot=>[slot,makeItem(slot,1,'normal',true)])),
  bag:[makeItem('weapon',2),makeItem('body',2)],atlas:initialAtlasTree(),map:{tier:1,rarity:'normal',scarabs:[],quality:0,mods:[],repeat:true},active:null,
  log:[{text:'Act I available.',icon:'⚑',tone:'blue',time},{text:'Currency available in the Stash.',icon:'◈',tone:'gold',time}],total:0};
  return s;
}

function validSave(x){
 const record=value=>value && typeof value==='object' && !Array.isArray(value);
 if(!record(x)||!validCharacterName(x.characterName)||typeof x.scionUnlocked!=='boolean')return false;
 const natural=(value,max=1e9)=>Number.isInteger(value)&&value>=0&&value<=max;
 const numericArray=(a,len)=>Array.isArray(a)&&a.length===len&&a.every(n=>natural(n));
 const mods=a=>Array.isArray(a)&&a.length<=8&&a.every(m=>record(m)&&Object.hasOwn(AFFIX,m.key)&&natural(m.tier,6)&&m.tier>0&&natural(m.value,1000)&&(!m.tag||['bench','fractured','implicit','veiled'].includes(m.tag))&&(!m.source||['Crusader','Hunter','Eater of Worlds','Searing Exarch'].includes(m.source)));
  const item=(i,slot=i?.slot)=>record(i)&&i.slot===slot&&Object.hasOwn(SLOT,slot)&&typeof i.id==='string'&&/^[a-z0-9-]{1,80}$/i.test(i.id)&&natural(i.ilvl,100)&&natural(i.base,SLOT[slot][2].length-1)&&['normal','magic','rare','relic'].includes(i.rarity)&&natural(i.quality,40)&&natural(i.sockets,6)&&natural(i.links,6)&&mods(i.mods)&&mods(i.implicit)&&Array.isArray(i.colors)&&i.colors.every(c=>['R','G','B','W'].includes(c))&&Array.isArray(i.locks)&&i.locks.every(l=>['pre','suf','attack','caster','multi'].includes(l))&&(!i.influence||['Crusader','Hunter','Crusader and Hunter'].includes(i.influence))&&(!i.enchant||['Tempering Orb','Tailoring Orb'].includes(i.enchant))&&(!i.imprint||(record(i.imprint)&&!i.imprint.imprint&&item(i.imprint,slot)))&&(!i.corrupt||i.corrupt===true);
 const map=m=>record(m)&&natural(m.tier,17)&&m.tier>=1&&['normal','magic','rare'].includes(m.rarity)&&Array.isArray(m.scarabs)&&m.scarabs.every(k=>SCARABS.some(s=>s[0]===k))&&new Set(m.scarabs).size===m.scarabs.length&&natural(m.quality,20)&&Array.isArray(m.mods)&&m.mods.every(k=>Object.hasOwn(MAP_MODS,k))&&typeof m.repeat==='boolean';
 const encounter=e=>{
  if(!record(e)||!Number.isFinite(e.elapsed)||e.elapsed<0)return false;
  if(e.mode==='campaign')return natural(e.index,9)&&!campaignStageProblem(x,e.index,e.stage)&&CAMPAIGN[e.index].stages[e.stage].kind!=='claim';
  if(x.clears[9]!==chainLength(9))return false;
  if(e.mode==='map')return natural(e.index,16)&&map(e.map)&&e.map.tier===e.index+1&&(!e.index||x.mapWins[e.index-1]>0);
  return e.mode==='boss'&&natural(e.index,4)&&x.mapWins[BOSSES[e.index][1]-1]>0;
 };
 return x.v===1&&Number.isFinite(x.time)&&natural(x.act,9)&&numericArray(x.clears,10)&&validCampaign(x)&&
  numericArray(x.mapWins,17)&&numericArray(x.bossWins,5)&&natural(x.level,MAX_LEVEL)&&x.level>=1&&natural(x.xp)&&
  Object.hasOwn(SKILLS,x.skills)&&validPassiveTree(x.passiveTree,x)&&record(x.cash)&&Object.keys(x.cash).every(k=>Object.hasOwn(CURRENCY,k)&&natural(x.cash[k]))&&
  record(x.gear)&&Object.keys(SLOT).every(k=>item(x.gear[k],k))&&Array.isArray(x.bag)&&x.bag.length<=42&&x.bag.every(i=>item(i))&&
  validAtlasTree(x.atlas,x)&&map(x.map)&&(x.active===null||encounter(x.active))&&Array.isArray(x.log)&&x.log.length<=30&&
  x.log.every(l=>record(l)&&typeof l.text==='string'&&typeof l.icon==='string'&&['blue','red','green','gold'].includes(l.tone)&&Number.isFinite(l.time)&&Math.abs(l.time)<8.64e15)&&natural(x.total);
}
// Up to CHARACTER_SLOTS characters live in this browser. The first slot keeps the
// original save key, so a save made before character slots simply becomes Character 1;
// slots 2 and 3 are the same key with a suffix. Which character the page boots into is
// stored beside the saves, and switching writes only that one key before reloading -
// boot then validates the new save and applies offline progress exactly as on any
// other visit, and an empty slot boots into character creation as it always has.
let cachedSlot=0;
function activeSlot(){
 if(!cachedSlot){
  cachedSlot=1;
  try{const n=Number(localStorage.getItem(SLOT_KEY));if(Number.isInteger(n)&&n>=1&&n<=CHARACTER_SLOTS)cachedSlot=n;}catch(e){}
 }
 return cachedSlot;
}
const slotKey=n=>n>1?SAVE_KEY+'-'+n:SAVE_KEY;
const heldSlot=n=>Number.isInteger(n)&&n>=1&&n<=CHARACTER_SLOTS;
function readSlot(n){
 try{const raw=migrate(JSON.parse(localStorage.getItem(slotKey(n))));if(validSave(raw))return raw;}catch(e){}
 return null;
}
function setSlot(n){
 if(!heldSlot(n))return false;
 try{localStorage.setItem(SLOT_KEY,String(n));}catch(e){return false;}
 cachedSlot=n;return true;
}
// The one honest switch: write the current save to its own slot, move the active-slot
// key, then reload the page so the new character boots through the normal path. The
// switching flag matters: the autosave ticker runs on a timer, and between setSlot and
// the reload it would otherwise write the departing character into the new slot.
let switching=false;
function switchToSlot(n){
 if(!state||!heldSlot(n)||n===activeSlot())return false;
 save();
 if(!setSlot(n))return false;
 switching=true;
 location.reload();
 return true;
}
// Only a character the page is not playing can be deleted, so the live save is never
// the one that vanishes under the running game.
function deleteSlot(n){
 if(!heldSlot(n)||n===activeSlot())return false;
 try{
  if(localStorage.getItem(slotKey(n))===null)return false;
  localStorage.removeItem(slotKey(n));
 }catch(e){return false;}
 return true;
}
function restore(){return readSlot(activeSlot());}
let storageOK=true;
function save(){
 if(!state||switching)return;
 state.time=Date.now();
 try{localStorage.setItem(slotKey(activeSlot()),JSON.stringify(state));storageOK=true;}catch(e){storageOK=false;}
}
function log(text,icon='✦',tone='gold'){
 state.log.unshift({text,icon,tone,time:Date.now()});
 if(state.log.length>30)state.log.pop();
}
function actComplete(i){return state.clears[i]>=chainLength(i);}
function campaignDone(){return actComplete(9);}
function actUnlocked(i){return i===0 || actComplete(i-1);}
function tierUnlocked(tier){return tier===1 || state.mapWins[tier-2]>0;}
function affixCap(item,side){return item.rarity==='magic'?1:item.rarity==='normal'?0:3-(side==='suf'?item.locks.length:0);}
function locked(item,mod){return mod.tag==='fractured'||item.locks.includes(AFFIX[mod.key][1]);}
function rollMod(item,key,tag){
 const maxTier=clamp(6-Math.floor((item.ilvl-1)/16),1,6);
 const tier=random(maxTier,Math.min(6,maxTier+2));
 const value=Math.round(AFFIX[key][2]*(7-tier)*random(85,115)/100);
 return {key,tier,value,...(tag?{tag}:{})};
}
function affixPool(item,side,bias){
 return Object.keys(AFFIX).filter(key=> {
  const [name,type]=AFFIX[key];
  return (!side||type===side)&&!item.mods.some(m=>m.key===key)&&item.mods.filter(m=>AFFIX[m.key][1]===type).length<affixCap(item,type)&&
   !(item.locks.includes('attack')&&['power','damage','speed','crit','multi','leech'].includes(key))&&!(item.locks.includes('caster')&&['ward'].includes(key))&&
   (!['power','leech'].includes(key)||['weapon',...JEWELLERY].includes(item.slot))&&(!bias||bias(key));
 });
}
function addMod(item,bias,tag){
 const pool=affixPool(item,null,bias);
 if(!pool.length)return false;
 const mod=rollMod(item,pick(pool),tag);
 item.mods.push(mod);
 return true;
}
function reroll(item,rarity,count,forced,bias){
 item.mods=item.mods.filter(mod=>locked(item,mod));
 item.rarity=rarity;
 if(forced&&!item.mods.some(m=>m.key===forced)&&affixPool(item,null,k=>k===forced).length)item.mods.push(rollMod(item,forced));
 const target=count??(rarity==='magic'?random(1,2):rarity==='normal'?0:random(4,6));
 while(item.mods.length<target){
  if(bias&&Math.random()<.75&&addMod(item,bias))continue;
  if(!addMod(item))break;
 }
 item.locks=[];
}
// Resolve an item's base name from its baseName field (preferred) or base index (fallback).
// For relics, always returns 'Tabula Rasa'. If baseName is present but not found in the
// current SLOT table, repairs the item to that slot's index-0 base and returns that name.
function resolveBaseName(item){
 // A relic is Tabula Rasa, which is the slot's first base. Its index is normalised too: a
 // relic that kept an index from a table this build no longer has would label itself correctly
 // and be powered by an undefined BASES row.
 if(item?.rarity==='relic'){setBase(item,0);return 'Tabula Rasa';}
 const slotBases = SLOT[item?.slot]?.[2];
 if(!slotBases) return 'Unknown';
 if(typeof item.baseName==='string'&&item.baseName){
  const idx = slotBases.indexOf(item.baseName);
  // The name wins, and the index is moved to match: BASES is read by index, so a name and
  // an index that disagree would label the item one base and power it as another.
  if(setBase(item,idx)) return item.baseName;
  setBase(item,0);
  return slotBases[0];
 }
 // No baseName: fall back to index
 if(Number.isInteger(item.base) && item.base >= 0 && item.base < slotBases.length){
  setBase(item,item.base);
  return slotBases[item.base];
 }
 // Invalid index: repair to index 0
 setBase(item,0);
 return slotBases[0];
}
function revealName(item){
 return resolveBaseName(item);
}
function rarityLabel(item){return {normal:'Normal',magic:'Magic',rare:'Rare',relic:'Unique'}[item.rarity];}
function poeUrl(name){
 return 'https://poedb.tw/us/'+encodeURIComponent(name.replaceAll("'",'').replaceAll(' ','_'));
}
function currencyUrl(key){
 if(['scarabH','scarabF','scarabA'].includes(key))return 'https://poedb.tw/us/Fragment_Stash_Tab';
 if(key==='imprint')return poeUrl('Imprint');
 return poeUrl(CURRENCY[key][0]);
}
function itemDescription(item){return [
 rarityLabel(item)+' · Item level '+item.ilvl,
 item.quality?'+'+item.quality+'% quality':'',
 item.sockets?item.sockets+(item.sockets===1?' socket':' sockets')+' · '+item.links+' linked':'',
 item.influence?item.influence+' influence':'',
 item.enchant?'Enchanted':'',
 item.catalyst?'Resistance quality '+item.catalyst+'%':'',
 item.corrupt?'Corrupted':'',
 item.mirrored?'Mirrored':''
 ].filter(Boolean).join(' · ');}

function build(gear=state.gear,tree=state.passiveTree){
 const {values:p,keystones}=passiveTotals(tree);
 const mod=key=>p[key]||0;
 // The weapon-type wordings ("with Swords", "Mace or Sceptre Attacks deal...", "while wielding a
 // Staff") store the word they name next to their number, as a list of [word, number] pairs, the
 // way Damage Conversion stores its triples. A pair is paid only while the held weapon's base
 // answers that word, and weaponWords() reads the words straight off the official base row: a Bow
 // therefore never pays a "with Swords" bonus, a one-handed base never pays a "with Two Handed
 // Melee Weapons" one, and none of it is ever written to a save.
 const held=gear.weapon?weaponWords(gear.weapon.base):new Set();
 // The same row decides the melee-only wordings. Before every base carried its class, "increased
 // Melee Damage" was paid by whatever was equipped, including a Bow; now it is not.
 const melee=held.has('One Handed Melee Weapon')||held.has('Two Handed Melee Weapon');
 const wmod=key=>(Array.isArray(p[key])?p[key]:[]).reduce((sum,[word,value])=>
  sum+(held.has(word)?value:0),0);
 let strength=mod('str'),dexterity=mod('dex'),intelligence=mod('int'),baseAccuracy=0,baseAccuracyPct=0,
  bootGloveArmour=0,helmetES=0;
 let bodyHasLife=false;
 const a=Object.fromEntries(Object.keys(AFFIX).map(k=>[k,0]));
 let support=0,socketGuard=0,basePower=0,baseArmour=0,baseLife=0,baseES=0,lifeIncrease=0,attackRate=1.45,baseCrit=5;
 for(const item of Object.values(gear)){
  if(item.rarity!=='relic'){
   const base=BASES[item.slot][item.base];
   const quality=1+item.quality/100;
   basePower+=average(base.physical)*quality;
   baseArmour+=average(base.armour)*quality;
   baseLife+=base.life||0;
   strength+=base.str||0;dexterity+=base.dex||0;intelligence+=base.int||0;
   baseAccuracy+=base.accuracy||0;
   baseAccuracyPct+=base.accuracyPct||0;
   if(item.slot==='boots'||item.slot==='gloves')bootGloveArmour+=average(base.armour)*quality;
   if(item.slot==='helmet')helmetES+=average(base.es)*quality;
   baseES+=average(base.es)*quality;
   lifeIncrease+=base.incLife||0;
   a.resist+=(base.res||0)*(base.dualRes?2/3:1)*(1+(item.catalyst||0)/100);
   if(base.aps)attackRate=base.aps;
   // The base's Critical Strike Chance, from the same official row: a Claw seeds 5.8% and a Bow
   // 5%, where the model used a flat 5% for every weapon. The four bases older saves hold all
   // print 5%, so a character built before this landing keeps exactly the seed it had.
   if(base.crit)baseCrit=base.crit;
   if(item.enchant==='Tempering Orb')basePower+=average(base.physical)*.08;
   if(item.enchant==='Tailoring Orb')baseArmour+=average(base.armour)*.08;
  }
  if(item.slot==='weapon'||item.slot==='body'){
   support+=Math.max(0,item.links-1)*.095;
   for(const color of item.colors.slice(1,Math.min(item.links,item.sockets))){
    if(color==='R'||color==='W')support+=.026;
    if(color==='G'||color==='W')a.speed+=3;
    if(color==='B'||color==='W')socketGuard+=.045;
   }
  }
  for(const affix of [...item.mods,...item.implicit]){
   if(affix.tag==='veiled')continue;
   a[affix.key]+=affix.value*(1+(affix.key==='resist'?(item.catalyst||0)/100:0));
   if(affix.key==='life'&&item.slot==='body')bodyHasLife=true;
   if(affix.key==='armour'&&(item.slot==='boots'||item.slot==='gloves'))bootGloveArmour+=affix.value;
   if(affix.key==='ward'&&item.slot==='helmet')helmetES+=affix.value;
  }
 }
 const level=state.level;
 const bandit=banditOutcome(state);
 const ci=keystones.has('ci'), blood=keystones.has('blood'), iron=keystones.has('iron'), acrobatics=keystones.has('acrobatics');
 const resolute=keystones.has('resolute'), precise=keystones.has('precise');
 const magebane=keystones.has('magebane'), unwavering=keystones.has('unwavering'), zealot=keystones.has('zealot');
 const eternal=keystones.has('eternal'), reaver=keystones.has('reaver');
 // The "at least 6 Life Masteries allocated" threshold is resolved in passiveTotals: it knows which
 // Mastery panel each allocated Mastery belongs to and only reports the bonus once the requirement
 // is met, because the wording counts Masteries of its own panel. Here it is a number on the pool.
 const lifePerAllocated=mod('lifePerAllocated');
 const life=ci?1:(130+level*22+baseLife+a.life+mod('life')+Math.floor(strength/2)+(bandit==='oak'?40:0))*
  (1+(lifeIncrease+mod('lifePct')+lifePerAllocated)/100)*(blood?1+keystoneValues.bloodLife/100:1);
  const gemStats = computeGemStats({ level, strength, dexterity, intelligence });
  const gemEhpMult = 1.0;
 // The active skill gem decides how the character fights. A gem tagged Spell casts, so
 // Cast Speed drives the action rate and Spell Damage / Spell Critical Strike Chance drive
 // its hits; an attack gem swings the weapon, so Attack Speed, the melee families and
 // Attack Physical Damage drive it. gemDamage publishes each gem's own base damage split by
 // element, so a passive damage multiplier only ever meets damage of the type it describes.
 const gemTags=gemStats.tags||[];
 const casts=!!gemStats.isSpell;
 const gemSpeedMod=gemStats.speedMod||1;
 // Skill-kind wordings ("Minions deal increased Damage", "with Bows", "of Aura Skills")
 // land only while the active gem carries that PoEDB skill tag, the same way the Projectile
 // and AoE credits read gemTags. The model simulates the skill's own output rather than a
 // separate Minion, Totem, Trap or Mine entity, so the multiplier scales the tagged gem.
 const kindAny=(...tags)=>tags.some(tag=>gemTags.includes(tag))?1:0;
 const kMinion=kindAny('Minion'),kBow=kindAny('Bow'),kTotem=kindAny('Totem'),
  kTrap=kindAny('Trap'),kMine=kindAny('Mine'),kAura=kindAny('Aura'),
  kCursed=kindAny('Hex','Curse'),kWarcry=kindAny('Warcry'),kRetaliation=kindAny('Retaliation'),
  kHerald=kindAny('Herald'),kLink=kindAny('Link'),kMark=kindAny('Mark'),kBrand=kindAny('Brand');
 // "increased Accuracy Rating with Bows" only lifts the accuracy a Bow-tagged gem swings with. The
 // weapon's own "% increased Global Accuracy Rating" implicit is a global multiplier too, so it joins
 // this multiplier rather than the flat total.
 const accuracy=Math.max(0,(baseAccuracy+level*4+dexterity*Math.max(2,mod('dexAccuracy'))+mod('accuracy')+level*mod('accuracyLevel')+intelligence*mod('intAccuracy')+kBow*mod('bowAccuracy'))*(1+(mod('accuracyPct')+wmod('weaponAccuracy')+baseAccuracyPct)/100));
 const enemyEvasion=14+level*2.4;
 const hitChance=rating=>resolute?1:clamp(1.25*rating/(rating+(enemyEvasion/5)**.9),.05,1);
 // The "against Unique Enemies" wordings never touch the plain fight: uniqueAccuracy lifts only
 // the accuracy used against Unique enemies and uniqueMulti only the crit multiplier inside the
 // Unique-damage term, so stats.dps and the displayed hit chance stay untouched by both.
 const hit=hitChance(accuracy), uniqueHit=hitChance(accuracy*(1+mod('uniqueAccuracy')/100));
 const power=16+level*4.4+basePower+a.power;
 const attackMore=precise&&accuracy>life?1+keystoneValues.preciseDamage/100:1;
 // Mastery wordings that widen the full-life window the model pays conditional bonuses for.
 const fullLifeWindow=Math.max(.65,mod('fullLifeThreshold')/100);
 // The other conditionals in the export are averaged over an encounter the same way: part of
 // a fight is spent with an undamaged Energy Shield pool, part with having been Hit, and most
 // of it without having taken a Damage since the last dodge or dodge-cooldown.
 const fullEnergyShieldWindow=.5;
 const hitRecentlyWindow=.4;
 const notDamagedRecentlyWindow=.8;
 const stunLoss=unwavering?0:.04*(1-clamp(mod('avoidStun')/100,0,1))/(1+mod('stunThreshold')/100);
 // The Energy Shield pool is settled before the damage block because the "while on Full Energy
 // Shield" wordings feed the damage multipliers as well as the defence ones. A character with
 // no Energy Shield never pays them.
 const energyShield=(baseES+a.ward+mod('esFlat')+helmetES*mod('helmetES')/100)*
  (1+(mod('es')+Math.floor(intelligence/5))/100);
 const fullEnergyShield=energyShield>0?fullEnergyShieldWindow:0;

 // Blood Magic pays a flat 7 Life per action. The "Cost Life" masteries instead replace part of
 // the gem's Mana cost, and the unqualified "Skills Cost Life" wording covers spells too; this
 // sits after casts is known so both branches can see it. The model pays the Life side of the
 // trade as a permanent drain on the Life pool (it lowers Effective HP through recovery) and
 // leaves the gem's Mana cost untouched, so the Mana the skill no longer spends is not credited
 // back. Only the wordings that name a percentage are mapped; the bare "Skills Cost Life instead
 // of Mana" line on Sanguimancy is deliberately not, because its percentage is not in the export.
 const lifeCost=blood?7:life*(mod('costLifePercent')+(casts?0:mod('costLifePercentAttack')))/100;
 // The per-enemy close-range Mastery bonus is paid for a pack of this many enemies, which is
 // the average the model assumes for a clear.
 const closeEnemies=2;
 const speed=casts?1.25*gemSpeedMod*(1+(mod('castSpeed')+kMinion*mod('minionSpeed')+
  kTotem*mod('totemCastSpeed')+kTrap*mod('trapSpeed')+kMine*mod('mineSpeed')+
  kCursed*mod('curseSpeed')+kWarcry*mod('warcrySpeed')+kRetaliation*mod('retaliationSpeed')+
  kLink*mod('linkCastSpeed')+kMark*mod('markCastSpeed')+kBrand*mod('brandCastSpeed'))/100):
  attackRate*gemSpeedMod*(1+(a.speed+mod('speed')+wmod('weaponSpeed')+
   mod('closeAttackSpeed')*closeEnemies+mod('fullLifeSpeed')*fullLifeWindow+kBow*mod('bowSpeed')+
  kMinion*mod('minionSpeed')+kTotem*mod('totemAttackSpeed')+kTrap*mod('trapSpeed')+
  kMine*mod('mineSpeed')+kWarcry*mod('warcrySpeed')+kRetaliation*mod('retaliationSpeed'))/100);
 const typed=gemStats.typed||{};
 // A spell gem that publishes no base damage of its own still scales off the weapon, which
 // is what the PoEDB effectiveness and damage-percentage columns describe. That hit is
 // physical, so it joins the physical bucket before any conversion moves it.
 const gemCarriesDamage=Object.values(typed).some(bucket=>(bucket.perHit||0)+(bucket.perSecond||0)>0);
 const weaponHit=life<=lifeCost||casts&&gemCarriesDamage?0:power*(gemStats.dmgEff||1)*attackMore*(1-stunLoss);
 if(weaponHit){const bucket=typed.physical||(typed.physical={perHit:0,perSecond:0});bucket.perHit+=weaponHit;}
 // Damage Conversion, read straight from the mastery stat text: each entry moves a
 // percentage of one damage type into another before the multipliers for the target type
 // are applied.
 for(const [from,to,percent] of (mod('conversion')||[])){
  const share=Math.max(0,Math.min(100,percent))/100;
  const source=typed[from]||{perHit:0,perSecond:0};
  const hit=(source.perHit||0)*share;
  const second=(source.perSecond||0)*share;
  if(!hit&&!second)continue;
  typed[from]={perHit:(source.perHit||0)-hit,perSecond:(source.perSecond||0)-second};
  const target=typed[to]||(typed[to]={perHit:0,perSecond:0});
  target.perHit+=hit;target.perSecond+=second;
 }
 // "<Family> Attacks deal N% increased Damage with Hits and Ailments", and the same form for
 // one/two-handed melee weapons: the Hits half covers every damage type the attack deals, while
 // Ailments are not modelled, so this joins the attack-wide increase. The separate "increased
 // Physical Damage with <family>" line stays in the physical branch below. A wording that names
 // only Ailments is left unmapped by the generator: crediting it here would invent damage of a
 // stream this model never deals.
 const weaponHits=casts?0:wmod('weaponHits');
 const sharedIncrease=a.damage+mod('globalDamage')+mod('fullEsDamage')*fullEnergyShield+
  kMinion*mod('minionDamage')+kTotem*mod('totemDamage')+kTrap*mod('trapDamage')+
  kMine*mod('mineDamage')+kRetaliation*mod('retaliationDamage')+kBow*mod('bowDamage')+
  wmod('wieldDamage')+
  (casts?mod('spellDamage')+wmod('wieldSpell')
   :mod('attackDamage')+(melee?mod('meleeDamageAll'):0)+
    weaponHits+Math.floor(strength/5));
 const projectileDamage=gemTags.includes('Projectile')?mod('projectileDamage'):0;
 const typeIncrease=type=>(type==='physical'?
   sharedIncrease+mod('damage')+(casts?0:(melee?mod('meleeDamage'):0)+wmod('weaponPhys'))+projectileDamage:
  type==='chaos'?sharedIncrease+mod('chaosDamage')+projectileDamage:
   sharedIncrease+mod('elementalDamage')+mod(type+'Damage')+(casts?0:mod('elementalAttack')+mod(type+'Attack'))+wmod('weaponElemental')+projectileDamage)/100;
 // Damage over Time Multipliers scale only the perSecond half of each element: the per-hit
 // half is a hit, not a damage-over-time stream. The per-type Multiplier keys reach mod()
 // through the element name, the same route the per-type Damage and Attack keys take. A DoT
 // wording that also names a skill kind pays both gates: the stream of its element and the tag
 // of the active gem, so "+X% to Fire Damage over Time Multiplier with Attack Skills" is inert
 // on a spell and "Damage Over Time with Spell Skills" is inert on a Bow.
 const dotScale=type=>(mod('dotIncrease')+mod('dotGlobal')+mod(type+'Dot')+
 kBow*mod('bowDot')+(casts?mod('spellDot'):mod(type+'AttackDot')))/100;
 const attackBase=Object.keys(typed).reduce((total,type)=>{
   const bucket=typed[type]||{perHit:0,perSecond:0};
   return total+((bucket.perHit||0)*speed+(bucket.perSecond||0)*(1+dotScale(type)))*(1+typeIncrease(type));
  },0)*(1+support);
 // The base's own Critical Strike Chance is the seed the increases multiply: every base in the
 // official table prints one, and the four bases old saves hold all print 5%, so a character
 // built before this landing keeps exactly the number it had.
 const criticalScale=(baseCrit/100)*(1+(mod('crit')+(casts?mod('spellCrit'):mod('attackCrit'))+
  kMinion*mod('minionCrit')+kTotem*mod('totemCrit')+kTrap*mod('trapCrit')+
  kMine*mod('mineCrit')+kBow*mod('bowCrit')+wmod('weaponCrit')+wmod('wieldCrit'))/100)+a.crit/100;
 const crit=resolute||precise?0:clamp(criticalScale,0,1);
 const critMulti=1.5+(a.multi+mod('multi')+(casts?mod('spellMulti'):melee?mod('meleeMulti'):0)+
  kTotem*mod('totemMulti')+kTrap*mod('trapMulti')+kMine*mod('mineMulti')+kBow*mod('bowMulti')+
  wmod('weaponMulti')+wmod('wieldMulti'))/100;
 const dps=attackBase*hit*(1+crit*(critMulti-1));
 const dpsUnique=attackBase*uniqueHit*(1+crit*(critMulti+mod('uniqueMulti')/100-1));

 // "while Leeching" masteries are averaged over the encounter like the other
 // conditional bonuses, at the same partial uptime as full-life suppression.
 const leechUptime=.65;
 const evasionRating=(25+level*3)*(1+(mod('evasion')+mod('hitRecentlyEvasion')*hitRecentlyWindow+mod('armourWhileLeeching')*leechUptime+(iron||magebane?0:Math.floor(dexterity/5)))/100);
 const evasion=iron?0:evasionRating;
 const evade=evasion&&!unwavering?clamp(1-1.25*(25+level*2.5)/(25+level*2.5+(evasion/5)**.9),0,.70):0;
 const armour=(baseArmour+a.armour+mod('armourFlat')+bootGloveArmour*(1+mod('bootsGlovesArmour')/100)+(iron?evasionRating:0))*(1+(mod('armour')+mod('armourWhileLeeching')*leechUptime)/100);
 const reduction=clamp(armour/(armour+level*21+70),0,.90);
 // Kitava lowers uncapped resistances after each part, leaving caps intact.
 const resistPenalty=(actComplete(4)?30:0)+(actComplete(9)?30:0);
 const banditResist=bandit==='alira'?15:0;
 const elementalResistances=['fire','cold','lightning'].map(element=>{
  const cap=Math.min(.90,.75+(mod('maxRes')+mod(element+'Cap'))/100);
  return clamp((a.resist+mod('resist')+mod(element+'Res')+banditResist-resistPenalty)/100,-.60,cap);
 });
 const resistance=elementalResistances.reduce((sum,value)=>sum+value,0)/elementalResistances.length;
 // Combat is averaged over an encounter. Conditional full-life suppression assumes partial
 // uptime; a Full Life mastery widens the window the model pays it for.
 const suppressionChance=mod('suppress')+mod('fullLifeSuppress')*fullLifeWindow+
  mod('fullEsSuppress')*fullEnergyShield+(magebane?Math.floor(dexterity/keystoneValues.magebaneDexterity):0);
 const suppression=acrobatics?0:clamp(suppressionChance/100,0,1);
 const spellDodge=acrobatics?clamp(suppressionChance*keystoneValues.acrobaticsConversion/10000,0,keystoneValues.acrobaticsCap/100):0;
 const regeneration=a.regen+mod('regen')/100*(zealot?energyShield:life);
 const rechargeUptime=.12*(1+mod('esRechargeDelay')/100);
 const rechargeRate=1+mod('esRecharge')/100;
 // Ghost Reaver forbids Recharge outright. Eternal Youth redirects it to the Life pool, where
 // it has to scale off Life to be worth anything, so the Energy Shield stops recharging.
 // Energy Shield recovery is settled below, once Leech is known.
 const rechargeToShield=reaver||eternal?0:energyShield/3*rechargeUptime*rechargeRate;
 const rechargeToLife=eternal?life/3*rechargeUptime*rechargeRate:0;
 const physical=.55*(1-reduction)*(1-evade)*(1-mod('fullEsPhys')/100*fullEnergyShield);
 const elemental=.39*(1-resistance)*(.4*(1-evade)+.6*(1-suppression*.5)*(1-spellDodge));
 const chaosResist=clamp(mod('chaosRes')/100,-.60,.75);
 const chaos=ci?0:.06*(1+resistPenalty/100)*(1-chaosResist)/life;
 const damageRate=((physical+elemental)/(life+energyShield)+chaos)*(1-Math.min(.30,mod('extraCritReduction')/100)*.10);
 // Leech scales with the damage the active gem actually deals; recoup pays back a share of
 // the damage actually taken across the same averaged encounter. "X% of Leech is Instant"
 // lifts the per-second cap because that share arrives on the hit itself.
 const incoming=damageRate*(life+energyShield);
 const instantShare=clamp(mod('instantLeech'),0,100)/100;
 const lifeLeechCap=life*(.2+.8*instantShare)*(eternal?1-keystoneValues.eternalLeechLess/100:1);
 const leechGain=attackBase*hit*(a.leech/1000+mod('leech')/100)*(1+mod('leechEffect')/100);
 // Ghost Reaver moves the leech into the Energy Shield pool at a doubled ceiling; Eternal
 // Youth lowers the Life ceiling. A leech into an empty Energy Shield pool recovers nothing.
 const lifeLeech=reaver?0:Math.min(lifeLeechCap,leechGain);
 const shieldLeech=reaver?Math.min(energyShield*(.2+.8*instantShare)*keystoneValues.reaverLeechCapMult,leechGain):0;
 const lifeRecovery=ci?0:(zealot?0:regeneration*(eternal?1-keystoneValues.eternalRegenLess/100:1))+lifeLeech+
  incoming*clamp(mod('recoup')/100,0,.5)+rechargeToLife;
 const shieldRecovery=energyShield*mod('esRegen')/100+(zealot?regeneration:0)+rechargeToShield+shieldLeech;
 const recovery=Math.max(.65,1+(lifeRecovery+shieldRecovery-speed*lifeCost)/(life+energyShield));
 // Mana is reported on the character sheet; the active gem's own cost, the gem's mana
 // column, and the efficiency passives decide whether that cast rate is sustainable.
 const mana=(60+level*8+mod('manaFlat'))*(1+(mod('manaPct')+Math.floor(intelligence/10))/100);
 const gemManaCost=(gemStats.mana||0)*(1-Math.min(90,mod('manaCostEff')+(casts?mod('manaCostEffSpells'):0))/100);
 const manaRegen=mana*.01*(1+mod('manaRegen')/100)+mod('manaRegenFlat')+mod('manaPerHit')*speed*hit+
  incoming*clamp(mod('manaRecoup'),0,50)/100+(casts?0:attackBase*hit*clamp(mod('manaLeech'),0,50)/100);
 const armourMovement=mod('ignoreArmourMovement')||!BASES.body[gear.body.base].armour||gear.body.rarity==='relic'?1:1.035;
 // Area of effect shortens a clear only when the active gem actually covers an area.
 const areaBonus=(gemTags.includes('AoE')?mod('areaOfEffect')+mod('aoeSpell')*(casts?1:0)+
  mod('aoeMelee')*(casts?0:1):0)+kAura*mod('auraArea')+kCursed*mod('curseArea')+
  kWarcry*mod('warcryArea')+kMinion*mod('minionArea')+
  kRetaliation*mod('retaliationArea')+kHerald*mod('heraldArea');
 const clearTimeFactor=armourMovement/
  ((1+clamp(mod('movementSpeed')+mod('undamagedMovement')*notDamagedRecentlyWindow,0,300)*.0035)*
   (1+clamp(areaBonus,0,60)*.002))/(bandit==='kraityn'?1.08:1);
 const ehp=recovery*(1+socketGuard)*gemEhpMult/damageRate;
 // The panels need to say which gem powers the character and, when the character has not grown
 // into it, what is missing - so the reason never has to be recomputed outside build().
 const gemName=gemStats.slug&&GEM_DATA[gemStats.slug]?GEM_DATA[gemStats.slug].n:gemStats.slug||null;
 return {dps,dpsUnique,ehp,power,speed,crit,critMulti,life,energyShield,armour,reduction,resistance,chaosResist,recovery,support,loot:a.loot/100,
  strength,dexterity,intelligence,hit,uniqueHit,accuracy,evasion,evade,suppression,spellDodge,clearTimeFactor,mana,manaRegen,manaCost:gemManaCost,casts,
  gemName,gemLevel:gemStats.gem?gemStats.gem.level:0,gemBlocked:gemStats.blocked,
  gemQuality:gemStats.qualityLines||[],gemQualityValue:gemStats.gem?gemStats.gem.quality||0:0};
}
const MAP_MODS={
 hordes:['Monsters have more Life',1.29,1,1.18], fury:['Monsters deal increased Damage',1,1.25,1.20], ward:['Monsters have increased Armour',1.19,1.08,1.19],
 storm:['Monsters deal extra Physical Damage as Lightning',1.03,1.21,1.19], thicket:['Increased Monster Pack Size',1.17,1.13,1.18], echo:['Monsters have increased Attack and Cast Speed',1.15,1.15,1.20]
};
function mapRoll(rarity){
 if(rarity==='normal')return [];
 const pool=Object.keys(MAP_MODS);
 return Array.from({length:rarity==='magic'?random(1,2):random(4,6)},()=>pool.splice(random(0,pool.length-1),1)[0]);
}
const MAP_COST={normal:null,magic:'spark',rare:'gild'};
function mapPrice(m){return [[MAP_COST[m.rarity],1],['compass',m.quality/5],...m.scarabs.map(k=>[k,1])].filter(([k,n])=>k&&n);}
function encounterData(mode,index,m=state.map,stats=build(),stageNum){
 const activeMap=mode==='map';
 let name, area, hp, pressure, reward, stage, typical, floor, campaignArea, uniqueBoss=mode==='boss';
 if(mode==='campaign'){
  if(campaignStageProblem(state,index,stageNum))return null;
  campaignArea=CAMPAIGN[index].stages[stageNum];
  const {area:areaName,level,kind,target,step,required}=campaignArea;
  if(kind==='claim')return null;
  const boss=kind==='boss', pace=step/chainLength(index);
  uniqueBoss=boss||kind==='bandit'||kind==='unique'||(!required&&Boolean(target));
  name=boss?target:target?areaName+' — '+target:areaName;
  area=(boss?CAMPAIGN[index].name+' boss':required?'Campaign area':'Optional encounter')+' · Level '+level;
  hp=560*1.42**index*(.84+.30*pace)*(boss?1.34:uniqueBoss?1.14:1);
  pressure=118*1.31**index*(.90+.16*pace)*(boss?1.32:uniqueBoss?1.12:1);
  reward=boss?2.1+index*.40:.58+index*.12;
  stage=index;typical=12;floor=5;
 }else if(activeMap){
  name=MAPS[index];area='Tier '+m.tier+' · '+m.rarity;
  hp=15000*1.165**index;pressure=2150*1.16**index;reward=6.9+index*.64;stage=10+Math.floor(index*.58);typical=15;floor=6;
  for(const key of m.mods){const [,h,p,r]=MAP_MODS[key];hp*=h;pressure*=p;reward*=r;}
  const {boxes,essences}=mapMechanics(m),atlas=atlasEffects();
  reward*=1+m.quality/100+boxes*atlas.boxReward;
  reward*=atlas.reward;
  hp*=(1+boxes*.025+essences*.045)*atlas.life*atlas.mapEffect;
  pressure*=atlas.pressure*atlas.mapEffect;
 }else{
  const [boss,,,reqDps,reqEhp,zone]=BOSSES[index];
  name=boss;area=zone;hp=reqDps*12;pressure=reqEhp;reward=20+index*9;stage=12+index*2;typical=18;floor=8;
 }
 const shrines=activeMap?mapMechanics(m).shrines:0;
 const shrineEffect=activeMap?atlasEffects().shrineEffect:1;
 const dps=(uniqueBoss?stats.dpsUnique:stats.dps)*(1+shrines*.07*shrineEffect);
 const ehp=stats.ehp*(1+shrines*.045*shrineEffect);
 const time=clamp(hp/dps,floor,typical*12)*(uniqueBoss?1:stats.clearTimeFactor);
 const survival=dps>0?ehp/(pressure*Math.max(1,(time/typical)**.57)):0;
 return {name,area,hp,pressure,reward,stage,time,survival,dps,ehp,campaignArea};
}
function start(mode,index,map=state.map,stage){
 if(state.active)return 'Leave the current area first.';
 if(mode==='campaign'){
  const act=CAMPAIGN[index];
  stage??=act?.chain[Math.min(state.clears[index],act.chain.length-1)];
  const error=campaignStageProblem(state,index,stage);
  if(error)return error;
  if(act.stages[stage].kind==='claim')return 'Talk to the quest giver in town.';
 }
 if(mode!=='campaign'&&!campaignDone())return 'Defeat Kitava, the Insatiable, to unlock the endgame.';
 if(mode==='map'){
  if(!tierUnlocked(index+1))return 'Clear the previous map tier first.';
  const found=foundMap(index);
  if(!found.found){
   const cost=mapPrice(map);
   const missing=cost.find(([key,count])=>amount(key)<count);
   if(missing)return 'You need '+missing[1]+' '+CURRENCY[missing[0]][0]+'.';
   for(const [key,n] of cost)spend(key,n);
  }
  if(found.index!==index){
   index=found.index;
   map={...map,tier:index+1};
   log('Found a Tier '+(index+1)+' Map on the Atlas · the device cost nothing.','◇','gold');
  }else if(found.found)log('Found that Map on the Atlas already · the device cost nothing.','◇','gold');
 }
 if(mode==='boss'){
  const [,tier,invitation]=BOSSES[index];
  if(!state.mapWins[tier-1])return 'Clear tier '+tier+' first.';
  if(!spend(invitation))return 'Requires '+CURRENCY[invitation][0]+'.';
 }
 const data=encounterData(mode,index,map,undefined,stage);
 state.active={mode,index,elapsed:0,...(mode==='campaign'?{stage}:mode==='map'?{map:clone(map)}:{})};
 log('Entered '+data.name+'.','⚑','blue');
 return '';
}
function chooseBandit(choice){
 if(state.active)return 'Leave the current area first.';
 if(state.campaign.bandit)return 'You have already agreed to a bandit quest outcome.';
 if(!Object.hasOwn(BANDIT_REWARDS,choice)||!actUnlocked(1)||state.clears[1]<BANDIT_STAGE)return 'Reach the Crossroads first.';
 state.campaign.bandit=choice;
 log('Deal with the Bandits · '+BANDIT_REWARDS[choice][0]+'.','⚑','blue');
 return '';
}
function campaignQuestReward(key){
 const [,points,refunds,items]=CAMPAIGN_QUESTS[key];
 const rewards=[];
 if(points)rewards.push(points+' passive skill '+(points===1?'point':'points'));
 if(refunds)rewards.push(refunds+' passive refund points');
 if(typeof items==='string')rewards.push(PASSIVE_JEWELS[items][0]);
 else if(items?.slot)rewards.push(SLOT[items.slot][2][items.base]);
 else if(items)for(const [currency,count] of Object.entries(items))rewards.push(count+' × '+CURRENCY[currency][0]);
 return rewards.join(' · ');
}
function claimCampaignQuest(index,n){
 const stage=CAMPAIGN[index]?.stages[n];
 if(stage?.kind!=='claim')return 'Select a quest to turn in.';
 const error=campaignStageProblem(state,index,n);
 if(error)return error;
 completeQuest(stage.quest,stage.level);
 return '';
}
function completeQuest(key,level){
 if(!key||state.campaign.quests.includes(key))return;
 state.campaign.quests.push(key);
 const [name,,,items]=CAMPAIGN_QUESTS[key];
 let reward=campaignQuestReward(key);
 if(typeof items==='string'){
  if(state.passiveTree.jewels.length<20)state.passiveTree.jewels.push({id:id(),base:items});
  else{give('spark',2);reward='2 × '+CURRENCY.spark[0]+' (jewel inventory full)';}
 }else if(items?.slot){
  if(state.bag.length<42){
   const item=makeItem(items.slot,level);
   setBase(item,items.base);
   state.bag.unshift(item);
  }else{give('spark',2);reward='2 × '+CURRENCY.spark[0]+' (stash equipment full)';}
 }else if(items)for(const [currency,count] of Object.entries(items))give(currency,count);
 log(name+' complete'+(reward?' · '+reward:'')+'.','✦','green');
}
// Experience requirements are the published Path of Exile numbers: XP_TOTAL[n-1] is the TOTAL
// experience needed to reach level n, so the experience for the next level is the difference of
// two neighbours - the published "XP to Gain" column. Written out rather than fetched because
// the game is one offline file. Cached copy for the gate: tools/data/xp-table.json.
const XP_TOTAL=[0,525,1760,3781,7184,12186,19324,29377,43181,61693,85990,117506,157384,207736,269997,346462,439268,551295,685171,843709,1030734,1249629,1504995,1800847,2142652,2535122,2984677,3496798,4080655,4742836,5490247,6334393,7283446,8348398,9541110,10874351,12361842,14018289,15859432,17905634,20171471,22679999,25456123,28517857,31897771,35621447,39721017,44225461,49176560,54607467,60565335,67094245,74247659,82075627,90631041,99984974,110197515,121340161,133497202,146749362,161191120,176922628,194049893,212684946,232956711,255001620,278952403,304972236,333233648,363906163,397194041,433312945,472476370,514937180,560961898,610815862,664824416,723298169,786612664,855129128,929261318,1009443795,1096169525,1189918242,1291270350,1400795257,1519130326,1646943474,1784977296,1934009687,2094900291,2268549086,2455921256,2658074992,2876116901,3111280300,3364828162,3638186694,3932818530,4250334444];
// Experience that takes the character from `level` to `level`+1; 0 at the cap.
function xpStep(level){
 const l=Math.max(1,Math.min(MAX_LEVEL,Math.floor(Number(level)||1)));
 return l>=MAX_LEVEL?0:XP_TOTAL[l]-XP_TOTAL[l-1];
}
// One area pays a share of the step for the area's own level, the way the source game scales
// experience with monster level: a low-level area stops paying as the character grows.
function areaXp(referenceLevel,share){return Math.round(Math.max(0,share)*xpStep(referenceLevel));}
function getXP(xp){
 state.xp+=xp;
 let gained=0;
 while(state.level<MAX_LEVEL&&state.xp>=xpNeed()){
  state.xp-=xpNeed();state.level++;gained++;
 }
 if(state.level>=MAX_LEVEL)state.xp=0;
 if(gained)log('Reached level '+state.level+' · '+gained+' skill '+(gained===1?'point':'points')+' earned.','✚','green');
 // Levels a socketed gem was held at because the character could not use them become legal here,
 // so the gem catches up in the same moment the character grows.
 if(gained&&typeof syncGemLevels==='function')syncGemLevels();
}
function xpNeed(){return xpStep(state.level);}
// How much of one level's requirement a single area pays. Tuned so one clean campaign run ends
// close to the area levels it walks through, and endgame tiers stay in a band.
const CAMPAIGN_XP_SHARE=0.62;
const CAMPAIGN_XP_KIND={area:1,side:0.85,unique:1.15,bandit:1.3,boss:1.6,claim:0};
const MAX_MAP_TIER=MAPS.length;
const MAP_XP_MONSTER_LEVEL=tier=>82+clamp(Number(tier)||1,1,MAX_MAP_TIER);
const MAP_XP_SHARE=0.07;
const MAP_XP_BOX=0.06; // an Atlas box adds monster packs, so it adds experience
const MAP_XP_ESSENCE=0.03;
const BOSS_XP_SHARE=0.22;
function endgameXp(mode,index,active){
 if(mode==='boss')return areaXp(90+2*index,BOSS_XP_SHARE);
 const map=active?.map||{};
 const bonus=1+MAP_XP_BOX*(Number(map.boxes)||0)+MAP_XP_ESSENCE*(Number(map.essences)||0);
 return areaXp(MAP_XP_MONSTER_LEVEL(map.tier||index+1),MAP_XP_SHARE*bonus);
}
function rewardItems(data,active,firstClear){
 const d=data.stage, map=active.mode==='map', boss=active.mode==='boss';
 const campaign=data.campaignArea, actBoss=campaign?.kind==='boss';
 const weights=Object.entries(CURRENCY).filter(([k,row])=>d>=row[3]&&!['life'].includes(k));
 const preferred=['spark','shift','bind','gild','flux','chisel','scrap'];
 const collected={};
 function award(key,n=1){give(key,n);collected[key]=(collected[key]||0)+n;}
 // Keep the old act-scale loot economy across a much longer route; the real
 // area level still controls which bases and tiers can drop.
 const expected=data.reward/2.15;
 const rolls=campaign?Math.floor(expected)+(Math.random()<expected%1?1:0):clamp(Math.round(expected),1,65);
 for(let i=0;i<rolls;i++){
  const [key,row]=pick(weights);
  if(Math.random()<.52||Math.random()<row[4]*.075)award(pick(preferred),random(1,Math.max(1,Math.ceil(d/8))));
  else if(Math.random()<.55/row[4]+Math.min(.36,(d-row[3])*.025))award(key);
  else award(pick(preferred));
 }
 if(map){
  const atlas=atlasEffects(),{essences}=mapMechanics(active.map);
  for(let i=0;i<essences;i++){
   if(Math.random()<atlas.essenceTier)award('essGreed7');
  }
  if(Math.random()<atlas.harvestChance)award('life',random(40,90)+(Math.random()<atlas.harvestExtra?random(40,90):0));
  // An Orb of Regret is meant to be plannable (2026-12-05), so every map clear rolls for
  // one directly at ~6% - about one per 16 clears. The random currency pool above can also
  // produce one, so the true rate is a little better than that.
  if(Math.random()<.06)award('regret');
  for(const [,tier,key] of BOSSES)if(active.index+1===tier&&(!state.mapWins[active.index]||Math.random()<.35))award(key);
 }
 if(boss)award(pick(['exalt','divine','fracture','influence','hunter','awakener']));
 if(firstClear&&actBoss&&active.index===9){award('scarabH',2);award('scarabF',2);award('scarabA',2);award('compass',4);}
 const short=Object.entries(collected).filter(([,n])=>n).slice(0,6).map(([key,n])=>n+' '+CURRENCY[key][0]).join(', ');
 if(short)log('Loot · '+short+(Object.keys(collected).length>6?' and more.':'.'),'◆','gold');
 if(d>=3&&state.passiveTree.jewels.length<20&&Math.random()<(map?.14:boss?.5:actBoss?.09:.035)){
  const base=pick(Object.keys(PASSIVE_JEWELS));
  state.passiveTree.jewels.push({id:id(),base});
  log('Found '+PASSIVE_JEWELS[base][0]+'.','⬗','blue');
 }
 const dropChance=(campaign?(actBoss?.80:.26):.53)+(map?Math.min(.18,atlasEffects().loot*.05):0)+(boss?.55:0)+Math.min(.35,build().loot*.10);
 if(campaign&&d>=3&&Math.random()<(actBoss?.17:.055)){give('essGreed7');log('Found '+CURRENCY.essGreed7[0]+'.','◆','gold');}
 const number=(Math.random()<dropChance?1:0)+(boss?1:0);
 for(let i=0;i<number;i++){
  if(state.bag.length>=42)continue;
  const slot=pick(Object.keys(SLOT)), ilvl=clamp(campaign?.level??67+active.index*(boss?4:1),1,96);
  const rarity=boss||Math.random()<.45+Math.min(.42,d*.02+build().loot*.035+(map?atlasEffects().loot*.03:0))?'rare':d>1?'magic':'normal';
  const item=makeItem(slot,ilvl,rarity);
  item.sockets=item.sockets?random(1,socketsCap(item)):0;
  item.links=item.sockets?random(1,item.sockets):1;
  syncColors(item);
  state.bag.unshift(item);log('Found '+revealName(item)+'.','⬗','blue');
 }
}
function completeRun(active,data){
 const {mode,index}=active;
 state.active=null;
 if(!data){log('The area is no longer available.','■','blue');return;}
 if(data.survival<.72){
  log('Defeated in '+data.name+' · Improve effective health or clear speed.','✕','red');
  return;
 }
 state.total++;
 const stage=data.campaignArea;
 const firstClear=stage?.required&&stage.step===state.clears[index];
 rewardItems(data,active,firstClear);
 // Socketed gems learn from cleared areas. Map tier drives the curve (data.stage is the
 // loot stage, not the tier); bosses and campaign acts are mapped onto fractional tiers.
 awardGemXpForTier(mode==='map'?clamp(Number(active.map?.tier)||0,0,16):mode==='boss'?4+index*2.4:(index+1)/2.6);
 if(mode==='campaign'){
  completeCampaignRun(index,stage,firstClear);
  return;
 }
 getXP(endgameXp(mode,index,active));
 if(mode==='map'){
  state.mapWins[index]++;
  log(data.name+' cleared'+(atlasPointBudget()>=ATLAS_TREE.points?' · Atlas points complete.':' · Atlas point earned.'),'✧','green');
  if(active.map.repeat){
   const error=start('map',index,active.map);
   if(error)log('Repeat stopped · '+error,'■','red');
  }
 }else{
  state.bossWins[index]++;
  log(data.name+' defeated.','♜','green');
 }
}
function completeCampaignRun(index,stage,firstClear){
 // One clear pays a share of the step for the area's own level, so the campaign follows the
 // official requirement curve instead of a flat act bonus. Bosses pay more, revisits pay half.
 const share=CAMPAIGN_XP_SHARE*(CAMPAIGN_XP_KIND[stage.kind]??1);
 getXP(Math.max(1,Math.round(areaXp(stage.level,share)*(firstClear||!stage.required?1:.5))));
 if(stage.kind==='bandit'){
  state.campaign.defeated.push(stage.quest);
  log(stage.target+' defeated.','✧','green');
  const outcome=banditOutcome(state);
  if(outcome){
   state.campaign.legacyApex=false;
   log('Deal with the Bandits complete · The Apex · '+BANDIT_REWARDS[outcome][1].split(' · ')[1]+'.','✦','green');
  }
  return;
 }
 if(firstClear)state.clears[index]++;
 completeQuest(stage.quest,stage.level);
 if(!firstClear){
  if(stage.required)log(stage.area+' cleared again.','✧','green');
  return;
 }
 if(index===4&&stage.kind==='boss')log('Sin rescues you from Kitava. Elemental and chaos resistances reduced by 30%.','⚑','gold');
 if(index===9&&stage.kind==='boss')log('Kitava is slain. Elemental and chaos resistances reduced by another 30%.','⚑','gold');
 if(actComplete(index)){
  const unlock=index===9?'The Karui Shores · Atlas unlocked.':CAMPAIGN[index+1].name+' unlocked.';
  log(CAMPAIGN[index].name+' complete · '+unlock,'✧','green');
  return;
 }
 const error=start('campaign',index);
 if(error)log(error,'⚑','gold');
}
function advance(seconds){
 let changed=false, iterations=0;
 while(seconds>0&&state.active&&iterations<4000){
  const active=state.active, data=encounterData(active.mode,active.index,active.map,undefined,active.stage);
  const remaining=data?Math.max(0,data.time-active.elapsed):0;
  if(seconds<remaining){active.elapsed+=seconds;break;}
  seconds-=remaining;
  completeRun(active,data);changed=true;iterations++;
 }
 return changed;
}
const RECIPE_GROUPS=['Currency','Crafting Bench','Essence, Delve & Harvest','Influence & Bestiary'];
const isRare=i=>i.rarity==='rare';
const modSide=(i,key)=>AFFIX[key][1];
const mutable=i=>i.mods.filter(m=>!locked(i,m));
const socketsCap=i=>i.sockets?Math.min(['weapon','body'].includes(i.slot)?6:4,i.ilvl>=50?6:i.ilvl>=35?5:i.ilvl>=25?4:i.ilvl>=2?3:2):0;
function syncColors(item){
 item.colors=item.colors.slice(0,item.sockets);
 while(item.colors.length<item.sockets)item.colors.push(pick(['R','G','B']));
}
function vendorReturn(item){
 if(item.sockets===6&&item.links===6)return ['thread',20];
 if(item.sockets===6)return ['gem',7];
 const colors=item.colors.slice(0,item.links);
 if(['R','G','B'].every(c=>colors.includes(c)))return ['dye',1];
 return null;
}
const qcap=i=>i.rarity==='relic'?1:Math.max(1,5-Math.floor(i.ilvl/20));
const benchRoom=(i,key)=>!i.mods.some(m=>m.key===key)&&i.mods.filter(m=>modSide(i,m.key)===modSide(i,key)).length<affixCap(i,modSide(i,key))&&i.mods.filter(m=>m.tag==='bench').length+i.locks.length<(i.locks.includes('multi')?3:1);
const isArmour=i=>['helmet','body','gloves','boots'].includes(i.slot);
const fractured=i=>i.mods.some(mod=>mod.tag==='fractured');
const raiseQuality=i=>{i.quality=Math.min(20,i.quality+qcap(i));};
const canMeta=(i,k)=>!i.locks.includes(k)&&!(k==='pre'&&i.locks.includes('suf'))&&!(k==='suf'&&i.locks.includes('pre'))&&i.mods.filter(m=>AFFIX[m.key][1]==='suf').length<affixCap(i,'suf')&&i.mods.filter(m=>m.tag==='bench').length+i.locks.length<(i.locks.includes('multi')?3:1);
const signaturePool=(i,who)=>affixPool(i,null,k=>(who==='Crusader'?['resist','ward','armour']:['life','crit','regen']).includes(k));
const canInfluence=(i,who)=>isRare(i)&&i.ilvl>=68&&!i.influence&&!fractured(i)&&!i.implicit.some(m=>m.source)&&signaturePool(i,who).length>0;
function applyInfluence(item,who){
 item.influence=who;
 item.mods.push({...rollMod(item,pick(signaturePool(item,who))),source:who});
}
function awakenerDonors(item){
 const single=i=>['Crusader','Hunter'].includes(i.influence);
 if(!single(item))return [];
 return state.bag.filter(i=>i.slot===item.slot&&i!==item&&single(i)&&i.influence!==item.influence&&!i.corrupt&&!i.mirrored);
}
const canEldritch=i=>isArmour(i)&&!i.influence&&i.rarity!=='relic';
function applyEldritch(i,source){
 const other=source==='Eater of Worlds'?'Searing Exarch':'Eater of Worlds';
 const pools=source==='Eater of Worlds'?{helmet:['regen','ward'],body:['life','armour'],gloves:['speed','damage'],boots:['regen','ward']}:
  {helmet:['resist','regen'],body:['armour','resist'],gloves:['speed','crit'],boots:['resist','regen']};
 i.implicit=i.implicit.filter(m=>m.source===other);
 const key=pick(pools[i.slot]),mod=rollMod({...i,ilvl:1},key,'implicit');
 i.implicit.push({...mod,source,tier:6});
}
function enchant(i,name){
 i.enchant=name;
 if(i.sockets&&Math.random()<.20){
  i.sockets=random(1,socketsCap(i));i.links=random(1,i.sockets);syncColors(i);
 }
}
const recipe=(group,name,desc,cost,valid,apply,target='regular')=>({group,name,desc,cost,valid,apply,target});
function canCraft(item,recipe,donor){
 return !!recipe&&!item.mirrored&&(recipe.target==='corrupted'?Boolean(item.corrupt):!item.corrupt)&&recipe.valid(item,donor);
}
const RECIPES=[
 recipe('Currency','Orb of Transmutation','Upgrade a normal item to magic and roll modifiers.',{spark:1},i=>i.rarity==='normal',i=>reroll(i,'magic')),
 recipe('Currency','Orb of Alteration','Reroll magic modifiers.',{shift:1},i=>i.rarity==='magic',i=>reroll(i,'magic')),
 recipe('Currency','Orb of Augmentation','Add a missing magic modifier.',{augment:1},i=>i.rarity==='magic'&&affixPool(i).length,i=>addMod(i)),
 recipe('Currency','Orb of Binding','Upgrade a normal item to rare. Link up to four sockets.',{bind:1},i=>i.rarity==='normal',i=>{reroll(i,'rare',4);if(i.sockets){i.sockets=Math.min(4,socketsCap(i));i.links=Math.min(4,i.sockets);syncColors(i);}}),
 recipe('Currency','Orb of Alchemy','Upgrade a normal item to rare and roll modifiers.',{gild:1},i=>i.rarity==='normal',i=>reroll(i,'rare')),
 recipe('Currency','Chaos Orb','Roll new modifiers on a rare item.',{flux:1},isRare,i=>reroll(i,'rare')),
 recipe('Currency','Orb of Scouring','Remove unprotected modifiers and restore normal rarity when possible.',{purge:1},i=>i.rarity!=='normal'&&i.rarity!=='relic',i=>{const stay=i.mods.filter(m=>locked(i,m));reroll(i,stay.length?'rare':'normal',0);}),
 recipe('Currency','Orb of Chance','Upgrade a normal item to a random rarity.',{chance:1},i=>i.rarity==='normal',i=>{const r=Math.random();if(r<.025&&i.slot==='body'&&i.base===0)makeTabula(i);else reroll(i,r<.24?'rare':'magic');}),
 recipe('Currency','Regal Orb','Upgrade magic to rare, retaining and adding modifiers.',{regal:1},i=>i.rarity==='magic',i=>{i.rarity='rare';addMod(i);}),
 recipe('Currency','Exalted Orb','Add a random modifier to a rare item.',{exalt:1},i=>isRare(i)&&affixPool(i).length,i=>addMod(i)),
 recipe('Currency','Orb of Annulment','Remove one random unprotected modifier.',{annul:1},i=>mutable(i).length,i=>i.mods.splice(i.mods.indexOf(pick(mutable(i))),1)),
 recipe('Currency','Divine Orb','Reroll modifier values within their current tiers.',{divine:1},i=>mutable(i).length,i=>{for(const m of mutable(i))m.value=Math.round(AFFIX[m.key][2]*(7-m.tier)*random(85,115)/100);}),
 recipe('Currency',CURRENCY.chisel[0],'Increase the quality of a weapon, up to 20%.',{chisel:1},i=>i.slot==='weapon'&&i.quality<20,i=>raiseQuality(i)),
 recipe('Currency',CURRENCY.scrap[0],'Increase the quality of an armour item, up to 20%.',{scrap:1},i=>isArmour(i)&&i.quality<20,i=>raiseQuality(i)),
 recipe('Currency','Jeweller’s Orb','Randomize sockets within the base and item-level limit.',{gem:1},i=>i.rarity!=='relic'&&socketsCap(i)>1,i=>{i.sockets=random(1,socketsCap(i));i.links=Math.min(i.sockets,i.links);syncColors(i);}),
 recipe('Currency','Orb of Fusing','Randomize the largest linked socket group.',{thread:1},i=>i.rarity!=='relic'&&i.sockets>1,i=>{i.links=random(1,i.sockets);}),
 recipe('Currency','Chromatic Orb','Randomize the colors of existing sockets.',{dye:1},i=>i.rarity!=='relic'&&i.sockets>0,i=>{i.colors=Array.from({length:i.sockets},()=>pick(['R','G','B']));}),
 recipe('Crafting Bench','Four Linked Sockets','Guarantee four connected sockets on an eligible base.',{thread:5},i=>i.rarity!=='relic'&&i.sockets>=4,i=>{i.links=4;}),
 recipe('Crafting Bench','Six Linked Sockets','Guarantee six connected sockets on an eligible base.',{thread:1500},i=>i.rarity!=='relic'&&i.sockets===6,i=>{i.links=6;}),
 recipe('Crafting Bench','+# to Maximum Life','Add a crafted life prefix when space is available.',{spark:6},i=>i.slot!=='weapon'&&benchRoom(i,'life'),i=>i.mods.push({key:'life',tier:4,value:25+Math.floor(i.ilvl*.7),tag:'bench'})),
 recipe('Crafting Bench','+#% to All Elemental Resistances','Add a crafted resistance suffix when space is available.',{shift:8},i=>i.slot!=='weapon'&&benchRoom(i,'resist'),i=>i.mods.push({key:'resist',tier:4,value:9+Math.floor(i.ilvl*.21),tag:'bench'})),
 recipe('Crafting Bench','#% Increased Physical Damage','Add a crafted increased damage prefix when space is available.',{spark:4},i=>i.slot==='weapon'&&benchRoom(i,'damage'),i=>i.mods.push({key:'damage',tier:4,value:16+Math.floor(i.ilvl*.47),tag:'bench'})),
 recipe('Crafting Bench','Remove Crafted Modifiers','Remove bench modifiers and crafting restrictions.',{purge:1},i=>i.locks.length||i.mods.some(m=>m.tag==='bench'),i=>{i.mods=i.mods.filter(m=>m.tag!=='bench');i.locks=[];}),
 recipe('Crafting Bench','Prefixes Cannot Be Changed','Preserve active prefixes during the next reforge or annulment.',{divine:2},i=>isRare(i)&&canMeta(i,'pre'),i=>i.locks.push('pre')),
 recipe('Crafting Bench','Suffixes Cannot Be Changed','Preserve active suffixes during the next reforge or annulment.',{divine:2},i=>isRare(i)&&canMeta(i,'suf'),i=>i.locks.push('suf')),
 recipe('Crafting Bench','Cannot Roll Attack Modifiers','Block new attack modifiers until the next reforge.',{divine:1},i=>isRare(i)&&canMeta(i,'attack'),i=>i.locks.push('attack')),
 recipe('Crafting Bench','Cannot Roll Caster Modifiers','Prevent Caster modifiers from being added while this craft is present.',{divine:1},i=>isRare(i)&&canMeta(i,'caster'),i=>i.locks.push('caster')),
 recipe('Crafting Bench','Can Have up to 3 Crafted Modifiers','Allow up to three crafted modifiers total, including this modifier.',{divine:2},i=>isRare(i)&&canMeta(i,'multi'),i=>i.locks.push('multi')),
 recipe('Essence, Delve & Harvest',CURRENCY.essGreed7[0],'Reforge with a guaranteed Life modifier. Grants maximum Life on armour, Life regeneration on jewellery, and physical attack damage leeched as Life on weapons.',{essGreed7:1},i=>i.rarity==='normal'||isRare(i),i=>{
  const key=i.slot==='weapon'?'leech':isArmour(i)?'life':'regen';
  i.locks=[];i.mods=i.mods.filter(m=>m.tag==='fractured');
  reroll(i,'rare',undefined,key);
  const mod=i.mods.find(m=>m.key===key&&m.tag!=='fractured');
  if(mod)mod.value=key==='leech'?random(41,44):key==='regen'?random(48,64):i.slot==='body'?random(160,174):random(91,105);
 }),
 recipe('Essence, Delve & Harvest',CURRENCY.fossil[0],'Use a one-socket Resonator to reforge a rare with more Physical modifiers and no Chaos modifiers.',{fossil:1,resonator:1},i=>i.rarity==='normal'||isRare(i),i=>{
  i.locks=[];
  reroll(i,'rare',undefined,undefined,k=>['power','damage','leech'].includes(k));
 }),
 recipe('Essence, Delve & Harvest','Reforge Life','Spend Wild Crystallised Lifeforce at the Horticrafting Station to reforge a Rare item with a Life modifier.',{life:75},i=>isRare(i),i=>reroll(i,'rare',undefined,i.slot==='weapon'?'leech':'life',k=>['life','regen','leech'].includes(k))),
 recipe('Essence, Delve & Harvest',CURRENCY.catalyst[0],'Add quality to jewellery that enhances Resistance modifiers.',{catalyst:1},i=>JEWELLERY.includes(i.slot)&&(i.catalyst||0)<20,i=>{i.catalyst=Math.min(20,(i.catalyst||0)+(i.rarity==='normal'?5:i.rarity==='magic'?2:1));}),
 recipe('Currency',CURRENCY.vaal[0],'Corrupt an item. Possible outcomes include a new implicit, white sockets, or a Rare reforge.',{vaal:1},i=>true,i=>{
  const roll=random(1,4);
  if(roll===1){i.locks=[];reroll(i,'rare');}
  if(roll===2)i.implicit=[rollMod(i,pick(['damage','life','resist']),'implicit')];
  if(roll===3&&i.sockets)i.colors[random(0,i.sockets-1)]='W';
  i.corrupt=true;
 }),
 recipe('Influence & Bestiary',CURRENCY.fracture[0],'Lock a random modifier on an eligible Rare item with at least four modifiers.',{fracture:1},i=>isRare(i)&&i.mods.length>=4&&!i.influence&&!fractured(i),i=>{pick(i.mods).tag='fractured';}),
 recipe('Influence & Bestiary',CURRENCY.influence[0],'Add Crusader influence and a Crusader modifier to an eligible Rare item.',{influence:1},i=>canInfluence(i,'Crusader'),i=>applyInfluence(i,'Crusader')),
 recipe('Influence & Bestiary',CURRENCY.hunter[0],'Add Hunter influence and a Hunter modifier to an eligible Rare item.',{hunter:1},i=>canInfluence(i,'Hunter'),i=>applyInfluence(i,'Hunter')),
 recipe('Influence & Bestiary',CURRENCY.awakener[0],'Consume an item of the same class with a different influence. Reforge the target with both influences and retain one influenced modifier from each item when possible.',{awakener:1},(i,donor)=>awakenerDonors(i).some(item=>item===donor),(i,donor)=>{
  const mods=[...new Map([pick(i.mods.filter(m=>m.source===i.influence)),pick(donor.mods.filter(m=>m.source===donor.influence))].filter(Boolean).map(m=>[m.key,m])).values()];
  state.bag.splice(state.bag.indexOf(donor),1);
  i.influence='Crusader and Hunter';
  i.locks=[];i.mods=mods;
  const target=random(4,6);
  while(i.mods.length<target&&addMod(i)){}
 }),
 recipe('Influence & Bestiary','Veiled Exalted Orb','Replace a random mutable modifier with a hidden one.',{veil:1},i=>isRare(i)&&!i.mods.some(m=>m.tag==='veiled')&&mutable(i).length,i=>{const m=pick(mutable(i));i.mods.splice(i.mods.indexOf(m),1);addMod(i,undefined,'veiled');}),
 recipe('Influence & Bestiary','Unveil Modifier','Reveal and strengthen the veiled modifier.',{},i=>i.mods.some(m=>m.tag==='veiled'),i=>{const m=i.mods.find(m=>m.tag==='veiled');m.value=Math.round(m.value*1.35);delete m.tag;}),
 recipe('Influence & Bestiary',CURRENCY.eldritch[0],'Apply a Lesser Eater of Worlds implicit, retaining any Searing Exarch implicit.',{eldritch:1},canEldritch,i=>applyEldritch(i,'Eater of Worlds')),
 recipe('Influence & Bestiary',CURRENCY.ember[0],'Apply a Lesser Searing Exarch implicit, retaining any Eater of Worlds implicit.',{ember:1},canEldritch,i=>applyEldritch(i,'Searing Exarch')),
 recipe('Influence & Bestiary',CURRENCY.temper[0],'Add or replace a weapon enchantment. Socket count and links may change.',{temper:1},i=>i.slot==='weapon',i=>enchant(i,'Tempering Orb')),
 recipe('Influence & Bestiary',CURRENCY.tailoring[0],'Add or replace a body armour enchantment. Socket count and links may change.',{tailoring:1},i=>i.slot==='body'&&i.rarity!=='relic',i=>enchant(i,'Tailoring Orb')),
 recipe('Influence & Bestiary','Create an Imprint','Use a Craicic Chimeral at the Blood Altar to imprint a Magic item.',{imprint:1},i=>i.rarity==='magic'&&!i.imprint&&!fractured(i),i=>{i.imprint=clone(i);}),
 recipe('Influence & Bestiary','Imprint','Return the item to its recorded state and consume the imprint.',{},i=>!!i.imprint&&!fractured(i),i=>{const prior=i.imprint;delete i.imprint;Object.assign(i,prior);}),
 recipe('Influence & Bestiary','Split an Item','Use a Fenumal Plagued Arachnid at the Blood Altar to divide explicit modifiers between two copies.',{split:1},i=>isRare(i)&&!i.split&&!i.imprint&&!i.influence&&!i.locks.length&&i.mods.length>=2&&!fractured(i)&&state.bag.length<42,i=>{const other={...clone(i),id:id(),split:true};other.mods=i.mods.splice(Math.ceil(i.mods.length/2));i.split=true;state.bag.unshift(other);}),
 recipe('Influence & Bestiary','Mirror of Kalandra','Make an unmodifiable copy without consuming the original.',{mirror:1},i=>i.rarity!=='relic'&&state.bag.length<42,i=>{const copy={...clone(i),id:id(),mirrored:true};delete copy.imprint;state.bag.unshift(copy);}),
 recipe('Currency',CURRENCY.taintWeapon[0],'Randomise the quality of a corrupted weapon.',{taintWeapon:1},i=>i.slot==='weapon',i=>{i.quality=random(0,29);},'corrupted'),
 recipe('Currency',CURRENCY.taintArmour[0],'Randomise the quality of corrupted armour.',{taintArmour:1},isArmour,i=>{i.quality=random(0,29);},'corrupted')
];
function craft(item,index,donor){
 const r=RECIPES[index];
 if(!canCraft(item,r,donor))return 'This recipe is unavailable for the selected item.';
 for(const [k,n] of Object.entries(r.cost))if(amount(k)<n)return 'You need '+CURRENCY[k][0]+'.';
 for(const [key,count] of Object.entries(r.cost))spend(key,count);
 r.apply(item,donor);
 log(r.name+' · '+revealName(item)+'.','⚒','gold');
 return '';
}

// Gem system
// A gem whose requirements the character does not meet is socketed but unusable: it grants
// nothing, exactly like a red gem in Path of Exile. The gate lives here rather than in
// gemDamage, because only this call has the character in hand - gemDamage stays a pure read of
// the gem's own numbers, which the panels and tools/test-gems.mjs call directly.

// Support gems modify the skill gems in the SAME ITEM: an item's sockets are this game's
// version of a linked group, so a support is resolved beside the skill's own numbers and never
// as a global modifier. tools/extract-gem-supports.mjs labelled every column of the 261
// official support pages with a kind (grammar in that file's header) under the same law as the
// quality table: only state the engine tracks is applied, everything else is printed in the
// player's own words and never moves damage. The numbers are already in GEM_DATA - a support
// page is one column per effect sentence and one row per gem level - so the value of a support
// column at that support's own level is data.rows[level - 1][cols[column]], and a blank cell
// means the official table has no value for that level yet, so the line contributes nothing.
function gemIsSupport(slug) {
  const data = typeof GEM_DATA === 'object' ? GEM_DATA[slug] : null;
  return !!(data && (data.t || []).includes('Support'));
}

// The supports sitting in the other sockets of the skill gem's own item, in socket order. The
// order is not cosmetic: two supports that may not run beside each other resolve in it, first
// socket wins, and the loser says so on the Build screen instead of vanishing.
function supportLinks(entry) {
  const item = entry && entry.item;
  if (!item || !Array.isArray(item.gems) || !Number.isInteger(entry.socket)) return [];
  const out = [];
  for (let index = 0; index < item.gems.length; index++) {
    if (index === entry.socket) continue;
    const gem = item.gems[index];
    if (gem && gem.kind === 'gem' && gemIsSupport(gem.slug)) out.push({ gem, socket: index });
  }
  return out;
}

// "more|tags=Attack,types=fire+cold+lightning" -> the one effect plus the gates that sentence
// carried. tags= gates on the SUPPORTED SKILL's own listing tags, where + means it must carry
// every one and / means any one (the extractor wrote the page's own "and"/"or"). types= is never
// a gate: it is the scope the multiplier lands on, so "more Elemental Damage" moves fire, cold
// and lightning and leaves the physical hit alone. attacks/casts are gates the speed kinds need,
// and the sign is what a mana line does (mana|less is a discount).
function supportKind(text) {
  const parts = String(text || '').split('|');
  const head = parts.shift();
  const effect = { kind: head, type: null, tags: [], tagsAll: true, types: [],
    attacks: false, casts: false, sign: 1, from: null, to: null };
  if (head.includes(':')) { effect.type = head.slice(head.indexOf(':') + 1); effect.kind = head.slice(0, head.indexOf(':')); }
  for (const part of parts) {
    if (part.startsWith('tags=')) {
      const list = part.slice(5);
      effect.tagsAll = !list.includes('/');
      effect.tags = list.split(/[+/]/).filter(Boolean);
    }
    else if (part.startsWith('types=')) effect.types = part.slice(6).split(/[+/]/).filter(Boolean);
    else if (part === 'attacks') effect.attacks = true;
    else if (part === 'casts') effect.casts = true;
    else if (part === 'less') effect.sign = -1;
    else if (part === 'more') effect.sign = 1;
    else if (part.startsWith('from=')) effect.from = part.slice(5);
    else if (part.startsWith('to=')) effect.to = part.slice(3);
  }
  return effect;
}

// What the supports in one item do to one skill gem. Every support gets a status whether or not
// it applies, with the reason in words, because a support that silently does nothing is the one
// thing a player cannot debug from a damage number. Only three gates are enforced, and every one
// of them is stated by the official sentence itself: the skill's tags, the support's own
// requirements, and a "can only support Skill Gems requiring Level N or lower" cap.
// The damage types a skill's own numbers carry. A skill with no element tag has its damage put
// in the physical bucket by gemDamage() below, so it IS the physical skill those sentences talk
// about: Cleave carries no "Physical" tag and still answers "Supported Physical Skill Gems".
// PoEDB tags the element but never the physical of an ordinary hit, which is why the fallback
// belongs here and in gemDamage(), in one voice.
function skillDamageTypes(skillTags) {
  const lowered = (skillTags || []).map(tag => String(tag).toLowerCase());
  const elements = ['fire', 'cold', 'lightning', 'chaos', 'physical'].filter(tag => lowered.includes(tag));
  return elements.length ? elements : ['physical'];
}

function supportRules(entry, skill, who) {
  const out = { level: 0, quality: 0, more: 1, inc: 0, moreType: {}, incType: {},
    speed: 0, mana: 1, crit: 0, critMulti: 0, added: {}, convert: [], links: [], applied: 0 };
  const table = typeof GEM_SUPPORTS === 'object' ? GEM_SUPPORTS : null;
  if (!table) return out;
  // Gates read the SKILL's own listing tags ("Attack", "Spell", "Link", "Chaos"), which live
  // in GEM_DATA next to its numbers; a gem item carries only its slug and level.
  const skillData = GEM_DATA[skill && skill.slug] || {};
  const skillTags = skillData.t || [];
  const taken = [];
  for (const link of supportLinks(entry)) {
    const gem = link.gem, data = GEM_DATA[gem.slug], rules = table[gem.slug];
    const status = { name: data ? data.n : gem.slug, slug: gem.slug, level: gem.level,
      socket: link.socket, applies: false, why: 'does not change anything this character can feel',
      gate: '', lines: [] };
    out.links.push(status);
    if (!data || !rules) { status.why = 'has no official rule table'; continue; }
    const conflicting = rules.x || [];
    if (taken.some(slug => conflicting.includes(slug))) {
      status.why = 'cannot run beside another support in this item';
      continue;
    }
    // A GEM_DATA row is an array of cells; gemAt() is the call that turns one into the
    // header-keyed object every other reader in this codebase uses, so the support's own
    // level goes through it and a blank official cell stays null.
    const row = (typeof gemAt === 'function' ? gemAt(gem.slug, clamp(gem.level, 1, data.mx)) : null) || {};
    const cell = index => {
      const value = Number(row[data.cols[index]]);
      return Number.isFinite(value) ? value : null;
    };
    // The official wording, always read out first, applied or not: the screen shows the player
    // what the gem promises even where the model has none of the state it talks about.
    for (const group of rules.d || []) {
      let at = 0;
      status.lines.push(String(group.t).replace(/@/g, () => {
        const value = cell(group.v[at++]);
        return value === null ? '—' : String(value);
      }));
    }
    const unmet = typeof gemUnmet === 'function' && who ? gemUnmet(gem, who) : [];
    if (unmet.length) { status.why = 'needs ' + unmet.join(', ') + ' first'; continue; }
    // The level cap is a link rule, not a line: over it this support takes no part at all.
    let capped = false;
    for (const col in rules.k) {
      if (rules.k[col] !== 'cap') continue;
      const limit = cell(Number(col));
      const requires = typeof gemRequirements === 'function'
        ? (gemRequirements(skill.slug, skill.level) || {}).level || 0 : 0;
      if (limit !== null && requires > limit) {
        status.why = 'only supports gems requiring Level ' + limit + ' or lower';
        capped = true;
      }
    }
    if (capped) continue;
    // Flat added damage is the one effect the pages write as an unnamed lo/hi pair over two
    // columns, so those pairs are averaged exactly like the skill's own damage range.
    const pairs = {};
    for (const col in rules.k) {
      const kind = rules.k[col];
      if (!kind.startsWith('added:')) continue;
      (pairs[kind] = pairs[kind] || []).push(cell(Number(col)));
    }
    let live = 0;
    // The first gate that rejected a line, in words. Without it a support that is simply the
    // wrong TYPE for this skill reads the same as one whose numbers PoEDB left blank.
    let gate = '';
    const nameTags = list => list.join(list.length > 1 ? ' and ' : ' ');
    // "Fire", "Fire or Cold", "Fire, Cold or Lightning" - the elements a sentence asks for, read
    // the way the game's own wording reads them.
    const nameTypes = list => list.length < 2 ? list.join('')
      : list.slice(0, -1).join(', ') + ' or ' + list[list.length - 1];
    for (const col in rules.k) {
      const effect = supportKind(rules.k[col]);
      if (effect.kind === 'other' || effect.kind === 'cap') continue;
      if (effect.tags.length && !(effect.tagsAll
        ? effect.tags.every(tag => skillTags.includes(tag))
        : effect.tags.some(tag => skillTags.includes(tag)))) {
        gate = gate || 'only supports skills tagged ' + nameTags(effect.tags);
        continue;
      }
      if (effect.attacks && !skillTags.includes('Attack')) { gate = gate || 'only supports Attack skills'; continue; }
      if (effect.casts && !skillTags.includes('Spell')) { gate = gate || 'only supports Spell skills'; continue; }
      const scoped = effect.types.length ? effect.types : null;
      // types= means two different things depending on the kind. On a damage kind it is the
      // SCOPE the multiplier lands on ("more Elemental Damage" moves fire/cold/lightning and
      // leaves the physical hit alone). On any other kind it is a GATE written in the same
      // sentence ("Supported Fire Skills gain +2 Levels"), so a skill that is not of that
      // element takes no part of the line at all. Both readings use the same element set the
      // damage model uses, so a sentence cannot ask for a tag the numbers never carry.
      const skillDamage = skillDamageTypes(skillTags);
      if (scoped && !scoped.some(type => skillDamage.includes(type))) {
        gate = gate || 'does not deal ' + nameTypes(scoped.map(type => type[0].toUpperCase() + type.slice(1))) + ' Damage';
        continue;
      }
      if (scoped && effect.kind === 'convert' && !skillDamage.includes(effect.from)) {
        gate = gate || 'does not deal ' + nameTypes([effect.from[0].toUpperCase() + effect.from.slice(1)]) + ' Damage to convert';
        continue;
      }
      const push = (map, value) => {
        if (!scoped) return null;
        for (const type of scoped) map[type] = (map[type] || 0) + value;
        return true;
      };
      let value = null;
      if (effect.kind === 'added') {
        const pair = pairs[rules.k[col]] || [];
        const known = pair.filter(amount => amount !== null);
        if (!known.length) continue;
        value = known.reduce((total, amount) => total + amount, 0) / known.length;
        const type = effect.type || 'physical';
        out.added[type] = (out.added[type] || 0) + value;
      }
      else {
        value = cell(Number(col));
        if (value === null) continue;
        switch (effect.kind) {
          case 'more':
            if (scoped) for (const type of scoped) out.moreType[type] = (out.moreType[type] || 1) * (1 + value / 100);
            else out.more *= 1 + value / 100;
            break;
          case 'less':
            if (scoped) for (const type of scoped) out.moreType[type] = (out.moreType[type] || 1) * (1 - value / 100);
            else out.more *= 1 - value / 100;
            break;
          case 'inc':
            if (!push(out.incType, value)) out.inc += value;
            break;
          case 'speed':
            // Attack speed and cast speed are one number in this model (the action rate), and
            // the gate above already decided which skills this line may touch at all.
            out.speed += value;
            break;
          case 'mana':
            out.mana *= 1 + effect.sign * value / 100;
            break;
          case 'crit': out.crit += value; break;
          case 'critmulti': out.critMulti += value; break;
          case 'level': out.level += Math.round(value); break;
          case 'quality': out.quality += Math.round(value); break;
          case 'convert':
            if (effect.from && effect.to) out.convert.push([effect.from, effect.to, value]);
            break;
          default: continue;
        }
      }
      live++;
    }
    if (!live) {
      // Three different situations read alike unless they are named: the support's own sentence
      // is display-only (its state is not modelled), the skill fails a gate the sentence wrote,
      // or every value PoEDB left blank for this level. The default line only fits the last one.
      if (gate) status.why = gate;
      else if (Object.values(rules.k).length && Object.values(rules.k).every(kind => kind === 'other' || kind === 'cap'))
        status.why = 'its official rule speaks about a state this game does not model yet';
      continue;
    }
    status.applies = true;
    status.why = '';
    // A support's own quality (from a Gemcutter's Prism) is a modifier in its own right, so it
    // lands in the same channel its official sentence already writes: an "@% increased Damage"
    // quality line adds to this support's increased damage, an "@% increased Attack Speed" line
    // adds to its increased action rate. Scaling the support's own value instead - the shape a
    // multiplier tempts you into - understates it: Faster Attacks Support at +20% quality is 30
    // increased attack speed, not 20 x 1.1 = 22. The interpolated sentence the player reads is
    // printed by src/ui.js from the same rows, so the number shown and the number applied agree.
    if (gem.quality > 0) {
      const qc = typeof gemQualityChannels === 'function' ? gemQualityChannels(gem) : null;
      if (qc) {
        out.inc += qc.inc;
        out.speed += qc.speed;
        out.more *= qc.more;
      }
    }
    // A support can bite on one line and be refused on another ("Awakened Brutality" gives the
    // critical multiplier to a spell but its physical damage line needs a physical skill). The
    // player sees the applied numbers, so the refused half has to be named too, or the number
    // they expected is missing with no explanation.
    if (gate) status.gate = gate;
    taken.push(gem.slug);
    out.applied++;
  }
  return out;
}

function computeGemStats(who) {
  const active = getActiveSkillGem();
  if (!active) return { dmgEff: 1, flatDmg: 0, speedMod: 1, gem: null, blocked: [] };
  const blocked = typeof gemUnmet === 'function' && who ? gemUnmet(active.gem, who) : [];
  if (blocked.length) {
    return { dmgEff: 1, flatDmg: 0, speedMod: 1, isSpell: false, tags: [], typed: {}, mana: 0,
      blocked, gem: active.gem, slug: active.gem.slug };
  }
  return { ...gemDamage(active, who), blocked: [], gem: active.gem, slug: active.gem.slug };
}

function gemDamage(gemEntry, who) {
  const { gem } = gemEntry;
  const data = GEM_DATA[gem.slug];
  if (!data) return { dmgEff: 1, flatDmg: 0, speedMod: 1, isSpell: false, tags: [], typed: {}, mana: 0 };
  // Supports are read before the gem's own row, because "Support Skill Gems gain +# Levels"
  // and "+#% Quality" move the row and the quality that are looked up. Everything else lands
  // on the numbers below, so a support only ever touches THIS item's skill.
  const sup = supportRules(gemEntry, gem, who || null);
  const level = clamp(gem.level + sup.level, 1, data.mx);
  const quality = clamp((gem.quality || 0) + sup.quality, 0, 20);
  const g = gemAt(gem.slug, level);
  if (!g) return { dmgEff: 1, flatDmg: 0, speedMod: 1, isSpell: data.t.includes('Spell'), tags: data.t || [], typed: {}, mana: 0 };

  const tags = data.t || [];
  const isSpell = tags.includes('Spell');

  // PoEDB column names are free-form; match them with punctuation removed so both
  // the shipped 'deals_base_fire_damage_per_second' and its slugified twin resolve.
  const normal = name => String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
  const column = name => data.cols.findIndex(col => normal(col) === normal(name));
  const value = name => {
    const index = column(name);
    if (index < 0) return null;
    const raw = Number(g[data.cols[index]]);
    return Number.isFinite(raw) ? raw : null;
  };

  let dmgEff = 1;
  const damagePercent = value('damagepct'), effectiveness = value('effectiveness');
  if (damagePercent != null) dmgEff = damagePercent / 100;
  else if (effectiveness != null) dmgEff = effectiveness / 100;

  let flatDmg = 0;
  const damageLow = value('dmglo'), damageHigh = value('dmghi');
  if (damageLow != null && damageHigh != null) flatDmg = (damageLow + damageHigh) / 2;

  let speedMod = 1;
  const attacksPerSecond = value('aspd');
  if (attacksPerSecond != null) speedMod = attacksPerSecond / 100;

  // The gem's own base damage belongs to the element its tags name. A gem with no
  // element tag, or with several, splits its damage across physical / those elements
  // so the per-type passive multipliers in build() only meet the damage they apply to.
  const typed = {};
  const addType = (type, perHit, perSecond) => {
    const bucket = typed[type] || (typed[type] = { perHit: 0, perSecond: 0 });
    bucket.perHit += perHit;
    bucket.perSecond += perSecond;
  };
  // PoEDB tags are capitalised ("Fire", "Chaos"), the model's stat keys are not.
  const lowered = tags.map(tag => String(tag).toLowerCase());
  const elements = ['fire', 'cold', 'lightning', 'chaos'].filter(tag => lowered.includes(tag));
  for (const type of elements.length ? elements : ['physical']) addType(type, flatDmg / (elements.length || 1), 0);
  for (const type of ['fire', 'cold', 'lightning', 'chaos', 'physical']) {
    const perSecond = value('deals_base_' + type + '_damage_per_second');
    if (perSecond != null) addType(type, 0, perSecond);
  }

  // Gem quality (GEM_QUALITY via gems.js gemQualityEffects): the more/dmg lines
  // multiply this gem's own contribution only - the weapon hit rides on dmgEff, the
  // gem's own damage sits in typed - and the speed line multiplies speedMod. Type-
  // conditioned more lines land on their bucket; conditional effects the model does
  // not simulate stay display lines. gem.quality is 0..20, so quality 0 changes
  // nothing on every shipped gem.
  const qe = typeof gemQualityEffects === 'function'
    ? gemQualityEffects({ ...gem, level, quality }) : null;
  if (qe) {
    dmgEff *= qe.dmg * qe.more;
    speedMod *= qe.speed;
    for (const bucket of Object.values(typed)) {
      const mult = qe.dmg * qe.more;
      bucket.perHit *= mult;
      bucket.perSecond *= mult;
    }
    for (const [type, mult] of Object.entries(qe.byType)) {
      const bucket = typed[type];
      if (bucket) {
        bucket.perHit *= mult;
        bucket.perSecond *= mult;
      }
    }
  }

  // Support gems share the skill gem's item, so their multipliers land on this gem's own
  // numbers and nowhere else: dmgEff carries the weapon hit, typed carries the gem's damage,
  // speedMod is the action rate. "more" multiplies, "inc" adds into the same slot the gem's
  // own Damage/Effectiveness already sits in, and flat added damage opens a bucket for an
  // element the skill never had - which is the whole point of Ice Bite Support.
  dmgEff *= (1 + sup.inc / 100) * sup.more;
  speedMod *= 1 + sup.speed / 100;
  for (const [type, mult] of Object.entries(sup.moreType)) {
    const bucket = typed[type];
    if (bucket) { bucket.perHit *= mult; bucket.perSecond *= mult; }
  }
  for (const [type, amount] of Object.entries(sup.added)) {
    const bucket = typed[type] || (typed[type] = { perHit: 0, perSecond: 0 });
    bucket.perHit += amount;
  }

  const manaCost = value('mana');
  return { dmgEff, flatDmg, speedMod, isSpell, tags, typed,
    mana: manaCost != null ? manaCost * sup.mana : 0,
    level, quality, supports: sup.links, appliedSupports: sup.applied,
    crit: sup.crit, critMulti: sup.critMulti, qualityLines: qe ? qe.lines : [] };
}


let state=restore();


