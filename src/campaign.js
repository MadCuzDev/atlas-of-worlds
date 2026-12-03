'use strict';
const ROMAN=['I','II','III','IV','V','VI','VII','VIII','IX','X'];

// A required route through each act. Branches are placed beside their entrance;
// returning to a junction or carrying a story item back is folded into the clear.
// Stages: area, area level, kind, unique monster, quest ID, story objective.
const CAMPAIGN = [
 {region:'Silenus Bluffs',town:"Lioneye's Watch",stages:[
  ['The Twilight Strand',1,'area','Hillock',null,'Enemy at the Gate'],
  ['The Coast',2,'area'],['The Tidal Island',3,'side','Hailrake','mercy','Recover Nessa’s Medicine Chest'],
  ['The Mud Flats',4,'area',null,null,'Breaking Some Eggs · Find the three glyphs'],
  ['The Fetid Pool',5,'side','Kadavrus the Defiler','dirty'],
  ['The Submerged Passage',5,'area','Brood Princess'],
  ['The Flooded Depths',6,'side','The Deep Dweller','dweller'],
  ['The Ledge',6,'area','Kuduku, the False God'],['The Climb',7,'area','Ironpoint the Forsaken'],
  ['The Lower Prison',8,'area'],
  ['The Upper Prison',9,'unique','Brutus, Lord Incarcerator',null,'The Caged Brute · Clear the Warden’s chambers'],
  ["Prisoner's Gate",10,'area'],['The Ship Graveyard',11,'area'],
  ['The Ship Graveyard Cave',12,'side','Captain Fairgraves','mariner','Recover the Allflame and face Fairgraves back on the shore'],
  ['The Cavern of Wrath',12,'area'],['The Cavern of Anger',13,'area'],
  ["Merveil's Lair",13,'boss','Merveil, the Siren',null,"The Siren's Cadence"]
 ]},
 {region:'Phrecia',town:'The Forest Encampment',stages:[
  ['The Southern Forest',13,'area'],['The Old Fields',14,'area'],
  ['The Den',15,'side','The Great White Beast','beast'],
  ['The Crossroads',15,'area'],['The Broken Bridge',16,'bandit','Kraityn','kraityn'],
  ['The Fellshrine Ruins',16,'side',null,'fellshrine'],
  ['The Crypt Level 1',17,'side',null,'crypt'],
  ['The Crypt Level 2',18,'side','Archbishop Geofri','ground','Recover the Golden Hand for Yeena'],
  ['The Chamber of Sins Level 1',15,'area'],
  ['The Chamber of Sins Level 2',16,'unique','Fidelitas, the Mourning',null,'Intruders in Black · Recover the Baleful Gem'],
  ['The Riverways',15,'area'],['The Western Forest',17,'area'],
  ['The Western Forest',17,'bandit','Alira','alira'],
  ['The Western Forest',17,'side','Captain Arteri','forward','Open the blocked road to Prisoner’s Gate'],
  ["The Weaver's Chambers",18,'unique','The Weaver',null,"Sharp and Cruel · Recover Maligaro's Spike"],
  ['The Wetlands',19,'area',null,null,'The Root of the Problem · Open the Vaal Ruins'],
  ['The Wetlands',19,'bandit','Oak','oak'],
  ['The Vaal Ruins',20,'area'],['The Northern Forest',21,'area'],
  ['The Dread Thicket',21,'side','Aidan the Frenzied','thicket'],
  ['The Caverns',22,'area'],
  ['The Ancient Pyramid',23,'boss','The Vaal Oversoul',null,'Shadow of the Vaal · Use the Apex']
 ]},
 {region:'Sarn',town:'The Sarn Encampment',stages:[
  ['The City of Sarn',23,'area','Guard Captain',null,'Rescue Clarissa'],
  ['The Slums',24,'area'],['The Crematorium',25,'unique','Piety',null,"Lost in Love · Recover Tolman's bracelet"],
  ['The Sewers',26,'area'],['The Sewers',26,'side',null,'victario','Recover the three busts for Hargan'],
  ['The Marketplace',26,'area'],['The Catacombs',27,'side',null,'catacombs'],
  ['The Battlefront',27,'area',null,null,'The Ribbon Spool'],
  ['The Docks',29,'area',null,null,'Fiery Dust · Recover the Thaumetic Sulphite'],
  ['The Solaris Temple Level 1',27,'area'],['The Solaris Temple Level 2',28,'area',null,null,'The Gemling Queen · Clear the Undying Blockage'],
  ['The Ebony Barracks',29,'unique','General Gravicius',null,'Sever the Right Hand'],
  ['The Lunaris Temple Level 1',29,'area'],
  ['The Lunaris Temple Level 2',30,'unique','Piety of Theopolis',null,"Recover Piety's Tower Key"],
  ['The Sarn Encampment',33,'claim',null,'pets','Report Piety’s death to Grigor'],
  ['The Imperial Gardens',30,'area'],['The Library',30,'side',null,'library'],
  ['The Archives',31,'side',null,'fixture','Find the four Golden Pages for Siosa'],
  ['The Imperial Gardens',30,'side',null,'swig','Collect Chitus’ Plum and the Decanter Spiritus from the Docks; bring them to Captain Fairgraves'],
  ['The Sceptre of God',32,'area','Caliga, Imperatrix'],
  ['The Upper Sceptre of God',33,'boss','Dominus, High Templar',null,'The Sceptre of God']
 ]},
 {region:'Highgate',town:'Highgate',stages:[
  ['The Aqueduct',33,'area'],['The Dried Lake',34,'unique','Voll, Emperor of Purity',null,"Breaking the Seal · Recover Deshret's Banner"],
  ['The Mines Level 1',34,'area'],['The Mines Level 2',35,'area'],
  ['The Mines Level 2',35,'side',null,'spirit','Free Deshret’s spirit for Tasuni'],
  ['The Crystal Veins',36,'area'],["Kaom's Dream",37,'area'],
  ["Kaom's Stronghold",38,'unique','King Kaom',null,'The King of Fury · Eye of Fury'],
  ["Daresso's Dream",37,'area'],['The Grand Arena',38,'unique','Daresso, King of Swords',null,'The King of Desire · Eye of Desire'],
  ['The Belly of the Beast Level 1',38,'area'],['The Belly of the Beast Level 2',39,'unique','Piety, the Abomination'],
  ['The Harvest',40,'unique','Maligaro, Doedre and Shavronne',null,'Corpus Malachus'],
  ['The Black Core',40,'boss','Malachai, the Nightmare',null,'The Eternal Nightmare'],
  ['The Ascent',40,'area',null,null,'Return to Oriath · Open the resonator']
 ]},
 {region:'Oriath',town:"Overseer's Tower",stages:[
  ['The Slave Pens',41,'unique','Overseer Krow',null,'The Key to Freedom'],
  ['The Control Blocks',41,'area','Justicar Casticus'],['The Control Blocks',41,'side',null,'science','Recover the Miasmeter for Vilenta'],
  ['Oriath Square',42,'area'],['The Templar Courts',42,'area'],
  ['The Chamber of Innocence',43,'unique','High Templar Avarius and Innocence',null,'Death to Purity'],
  ["Overseer's Tower",45,'claim',null,'purity','Tell Bannon that Innocence has fallen'],
  ['The Torched Courts',44,'area'],['The Ruined Square',44,'area','Utula',null,"The King's Feast"],
  ['The Ossuary',44,'area',null,null,'The Ravenous God · Recover the Sign of Purity'],
  ['The Reliquary',44,'side',null,'torments',"Recover Kitava's three torments for Lani"],
  ['The Cathedral Rooftop',45,'boss','Kitava, the Insatiable',null,'The Ravenous God · Survive until Sin intervenes']
 ]},
 {region:'The Coast',town:"Lioneye's Watch",stages:[
  ['The Twilight Strand',45,'side',null,'grace','Clear the Strand of undead for Lilly Roth'],
  ['The Coast',45,'area'],['The Tidal Island',45,'side','Riptide','bestel','Recover Bestel’s Manuscript from the wreck'],
  ['The Mud Flats',46,'unique','The Dishonoured Queen',null,'Recover the Eye of Conquest'],
  ['The Karui Fortress',46,'unique','Tukohama, Karui God of War',null,'The Father of War'],
  ["Lioneye's Watch",50,'claim',null,'father','Tell Tarkleigh that Tukohama has fallen'],
  ['The Ridge',46,'area'],['The Lower Prison',47,'area'],
  ["Shavronne's Tower",47,'unique','Shavronne the Returned',null,'Essence of Umbra'],
  ["Prisoner's Gate",47,'area'],["Prisoner's Gate",47,'side','Abberath, the Cloven One','cloven'],
  ['The Western Forest',48,'area'],['The Riverways',48,'area'],
  ['The Wetlands',48,'side','Ryslatha, the Puppet Mistress','puppet'],
  ['The Southern Forest',49,'area'],['The Cavern of Anger',49,'area','Brinecrack',null,'Recover the Black Flag'],
  ['The Beacon',49,'area',null,null,'Light the Beacon and sail with Weylam Roth'],
  ["The Brine King's Reef",50,'boss','Tsoagoth, the Brine King',null,'The Brine King']
 ]},
 {region:'Phrecia',town:'The Bridge Encampment',stages:[
  ['The Broken Bridge',50,'area'],['The Broken Bridge',50,'side',null,'locket'],
  ['The Crossroads',51,'area'],['The Fellshrine Ruins',51,'area','Bundle of Woe'],
  ['The Crypt',51,'area',null,null,"Recover Maligaro's Map"],
  ['The Chamber of Sins Level 1',52,'area'],
  ["Maligaro's Sanctum",52,'unique','Maligaro, the Artist',null,'Essence of the Artist · Recover the Black Venom'],
  ['The Chamber of Sins Level 2',52,'area',null,null,'Web of Secrets · Use the Obsidian Key'],
  ['The Den',53,'area','The Great White Bones'],
  ['The Ashen Fields',53,'unique','Ralakesh, Master of a Million Faces',null,'The Master of a Million Faces'],
  ['The Bridge Encampment',55,'claim',null,'faces','Tell Eramir that Ralakesh has fallen'],
  ['The Northern Forest',53,'area'],['The Northern Forest',53,'side',null,'greust'],
  ['The Dread Thicket',53,'area',null,null,'The Mother of Spiders · Collect seven Fireflies'],
  ['The Dread Thicket',53,'side','Gruthkul, Mother of Despair','despair'],
  ['The Causeway',54,'area'],['The Causeway',54,'side',null,'kishara'],
  ['The Vaal City',54,'area',null,null,'Give Yeena the Fireflies'],
  ['The Temple of Decay Level 1',54,'area','Blightblade'],
  ['The Temple of Decay Level 2',55,'boss','Arakaali, Spinner of Shadows',null,'The Mother of Spiders']
 ]},
 {region:'Sarn',town:'The Sarn Encampment',stages:[
  ['The Sarn Ramparts',55,'area'],['The Toxic Conduits',56,'area'],
  ["Doedre's Cesspool",56,'unique','Doedre the Vile',null,'Essence of the Hag'],
  ['The Sarn Encampment',60,'claim',null,'hag','Tell Maramoa that Doedre has fallen'],
  ['The Grand Promenade',56,'side','Ondar, the Betrayer','promenade'],
  ['The Quay',57,'area'],['The Quay',57,'side','Tolman','love','Bring Clarissa the Ankh of Eternity'],
  ['The Grain Gate',57,'area'],['The Grain Gate',57,'side','Gemling Legionnaires','gemling'],
  ['The Imperial Fields',58,'area','Effigy of Fear'],
  ['The Solaris Temple Level 1',59,'area'],
  ['The Solaris Temple Level 2',59,'unique','Dawn, Harbinger of Solaris',null,'Solar Eclipse · Recover the Sun Orb'],
  ['The Solaris Concourse',58,'area'],['The Lunaris Concourse',58,'area'],
  ['The Bath House',57,'side','Hector Titucius, Eternal Servant','wings','Recover the Wings of Vastiri for Hargan'],
  ['The High Gardens',58,'side','Yugul, Reflection of Terror','reflection'],
  ['The Lunaris Temple Level 1',59,'area'],
  ['The Lunaris Temple Level 2',59,'unique','Dusk, Harbinger of Lunaris',null,'Lunar Eclipse · Recover the Moon Orb'],
  ['The Harbour Bridge',60,'boss','Solaris, Eternal Sun and Lunaris, Eternal Moon',null,'Use the Sun and Moon Orbs']
 ]},
 {region:'Highgate',town:'Highgate',stages:[
  ['The Blood Aqueduct',61,'area'],['The Descent',61,'area'],['The Vastiri Desert',61,'area'],
  ['The Vastiri Desert',61,'side',null,'storm'],
  ['The Oasis',61,'side','Shakari, Queen of the Sands','sands'],
  ['The Foothills',62,'area','Boulderback'],['The Foothills',62,'side',null,'fastis','Recover the Calendar of Fortune'],
  ['The Tunnel',62,'area'],['The Quarry',63,'area'],
  ['The Quarry',63,'side','Kira and Garukhan, Queen of the Winds','ruler','Rescue Oyun'],
  ['The Refinery',63,'unique','General Adus',null,'Recover the Trarthan Powder'],
  ['The Boiling Lake',62,'unique','The Basilisk',null,'Recover the Basilisk Acid'],
  ['The Belly of the Beast',63,'area','Droolmaw',null,'Recurring Nightmare · Open the Beast'],
  ['The Rotting Core',64,'boss','The Depraved Trinity',null,'Recurring Nightmare']
 ]},
 {region:'Oriath',town:'Oriath Docks',stages:[
  ['The Cathedral Rooftop',64,'area',null,null,'Safe Passage · Rescue Bannon'],
  ['The Ravaged Square',64,'area','The Rotten Matriarch'],
  ['The Control Blocks',66,'side','Vilenta','vilenta'],
  ['The Reliquary',67,'side',null,'tsoatha','Recover the Teardrop for Lilly'],
  ['The Ossuary',67,'side',null,'ghosts','Recover the Elixir of Allure for Weylam'],
  ['The Torched Courts',65,'area'],
  ['The Desecrated Chambers',65,'unique','Avarius, Reassembled',null,'Death and Rebirth · Recover the Staff of Purity'],
  ['The Canals',66,'area'],
  ['The Feeding Trough',67,'boss','Kitava, the Insatiable','hunger']
 ]}
];

// The third value is the passive refund award. Small item rewards use existing
// consumables or jewels where the original reward type isn't simulated.
const CAMPAIGN_QUESTS={
 mercy:['Mercy Mission',0,0,{chisel:2}],dirty:['A Dirty Job',0,2],dweller:['The Dweller of the Deep',1,0],
 mariner:['The Marooned Mariner',1,0],forward:['The Way Forward',1,0,null,0],
 beast:['The Great White Beast',0,0,{scrap:2}],fellshrine:['Explore the Fellshrine Ruins',0,0],
 crypt:['Explore the Crypt Level 1',0,0],ground:['Through Sacred Ground',1,2],thicket:['Explore the Dread Thicket',0,0],
 victario:["Victario's Secrets",1,2],catacombs:['Explore the Catacombs',0,0],
 swig:['A Swig of Hope',0,0,{slot:'ring',base:1}],pets:["Piety's Pets",1,0],
 library:['Explore the Library',0,0],fixture:['A Fixture of Fate',0,0,{bind:1}],
 spirit:['An Indomitable Spirit',1,2],science:['In Service to Science',1,0],purity:['Death to Purity',0,0,'crimson'],torments:["Kitava's Torments",1,2],
 grace:['Fallen from Grace',0,2],father:['The Father of War',1,0],
 cloven:['The Cloven One',1,0],puppet:['The Puppet Mistress',1,0],bestel:["Bestel's Epic",0,0,{gild:1}],
 locket:['The Silver Locket',0,0,{bind:1}],faces:['The Master of a Million Faces',1,0],
 greust:['In Memory of Greust',0,0,{gild:1}],despair:['Queen of Despair',1,0],kishara:["Kishara's Star",1,2],
 hag:['Essence of the Hag',0,0,{slot:'ring',base:2}],promenade:['Explore the Grand Promenade',0,0],love:['Love is Dead',1,2],gemling:['The Gemling Legion',1,0],
 wings:['The Wings of Vastiri',0,0,'crimson'],reflection:['Reflection of Terror',1,0],
 storm:['The Storm Blade',0,0,{gild:1}],fastis:['Fastis Fortuna',0,2],sands:['Queen of the Sands',1,0],
 ruler:['The Ruler of Highgate',1,0],vilenta:["Vilenta's Vengeance",1,0],
 tsoatha:['Map to Tsoatha',0,0,{gild:1}],ghosts:['No Love for Old Ghosts',0,2],hunger:['An End to Hunger',2,0]
};
const BANDIT_REWARDS={
 eramir:['Help Eramir','Kill all three · +1 passive skill point'],
 alira:['Help Alira','Kill Kraityn and Oak · +15% to all elemental resistances'],
 kraityn:['Help Kraityn','Kill Alira and Oak · 8% increased movement speed'],
 oak:['Help Oak','Kill Alira and Kraityn · +40 maximum life']
};
const BANDITS=['alira','kraityn','oak'];
const QUEST_STAGES=new Map();
for(const [index,act] of CAMPAIGN.entries()){
 act.name='Act '+ROMAN[index];
 act.chain=[];
 act.stages=act.stages.map(([area,level,kind,target,quest,objective],n)=>{
  const required=kind!=='side'&&kind!=='bandit'&&kind!=='claim';
  const step=act.chain.length;
  if(required)act.chain.push(n);
  const stage={area,level,kind,target,quest,objective,step,required};
  if(quest&&kind!=='bandit')QUEST_STAGES.set(quest,{index,stage});
  return stage;
 });
}
const SCION_UNLOCK_ACT=2;
const SCION_STAGE=CAMPAIGN[SCION_UNLOCK_ACT].stages.find(s=>s.area==='The Upper Sceptre of God').step;
const APEX_STAGE=CAMPAIGN[1].stages.find(s=>s.kind==='boss').step;
const BANDIT_STEPS=Object.fromEntries(CAMPAIGN[1].stages.filter(s=>s.kind==='bandit').map(s=>[s.quest,s.step]));
const BANDIT_STAGE=BANDIT_STEPS.kraityn;
const chainLength=i=>CAMPAIGN[i].chain.length;
const newCampaign=()=>({version:1,quests:[],bandit:null,defeated:[],legacyApex:false});
const QUEST_PREREQUISITES={crypt:'fellshrine',ground:'crypt',fixture:'library'};
// The unversioned development handoff stored raw stage indexes on active
// encounters but only a per-act count for past optional clears.
const PREVIEW_OPTIONAL=[
 {2:'mercy',4:'dirty',15:'mariner'},
 {3:'kraityn',9:'beast',12:'oak',13:'alira',16:'thicket'},
 {5:'victario',6:'catacombs'},
 {4:'spirit'},
 {7:'torments'},
 {2:'bestel',11:'puppet'},
 {10:'despair',11:'kishara'},
 {2:'promenade',12:'wings',13:'reflection'},
 {},
 {6:'vilenta',7:'ghosts'}
];
function banditOutcome(save){
 const {bandit,defeated}=save.campaign;
 return bandit&&BANDITS.every(key=>key===bandit||defeated.includes(key))?bandit:null;
}
function campaignStageProblem(save,index,n){
 const stage=CAMPAIGN[index]?.stages[n];
 if(!Number.isInteger(n)||!stage)return 'Select an area.';
 if(index>0&&save.clears[index-1]<chainLength(index-1))return 'Complete the previous act to unlock this one.';
 if(save.clears[index]<stage.step)return 'Reach this area first.';
 if(stage.kind==='bandit'){
  if(!save.campaign.bandit)return 'Agree to a bandit quest outcome first.';
  if(save.campaign.bandit===stage.quest)return 'You sided with this bandit.';
  if(save.campaign.defeated.includes(stage.quest))return 'Bandit already defeated.';
 }else if(!stage.required&&save.campaign.quests.includes(stage.quest))return 'Quest already completed.';
 const prerequisite=QUEST_PREREQUISITES[stage.quest];
 if(prerequisite&&!save.campaign.quests.includes(prerequisite))return 'Complete '+CAMPAIGN_QUESTS[prerequisite][0]+' first.';
 if(index===1&&stage.step===APEX_STAGE&&!save.campaign.legacyApex&&!banditOutcome(save))return 'Finish Deal with the Bandits to obtain the Apex.';
 return '';
}
function validCampaign(save){
 const c=save.campaign;
 if(c?.version!==1||!Array.isArray(c.quests)||!Array.isArray(c.defeated)||typeof c.legacyApex!=='boolean'||
  (c.bandit!==null&&!Object.hasOwn(BANDIT_REWARDS,c.bandit)))return false;
 const spent=new Set(c.quests);
 if(spent.size!==c.quests.length||c.quests.some(key=>!QUEST_STAGES.has(key)))return false;
 if(c.bandit&&save.clears[1]<BANDIT_STAGE)return false;
 if(new Set(c.defeated).size!==c.defeated.length||c.defeated.some(key=>
  !c.bandit||key===c.bandit||!BANDITS.includes(key)||save.clears[1]<BANDIT_STEPS[key]))return false;
 const outcome=banditOutcome(save);
 if(c.legacyApex&&(save.clears[1]<APEX_STAGE||outcome))return false;
 if(save.clears[1]>APEX_STAGE&&!outcome&&!c.legacyApex)return false;
 if(!save.clears.every((n,i)=>n<=chainLength(i)&&(!i||!n||save.clears[i-1]===chainLength(i-1))))return false;
 if(save.act>0&&save.clears[save.act-1]!==chainLength(save.act-1))return false;
 return [...QUEST_STAGES].every(([key,{index,stage}])=>{
  if(stage.required)return spent.has(key)===(save.clears[index]>stage.step);
  if(!spent.has(key)||key==='forward'&&save.clears[0]===chainLength(0))return true;
  const prerequisite=QUEST_PREREQUISITES[key];
  return save.clears[index]>=stage.step&&(!index||save.clears[index-1]===chainLength(index-1))&&(!prerequisite||spent.has(prerequisite));
 });
}

function migrateCampaign(save){
 if(Object.hasOwn(save,'campaign'))return;
 const old=save.clears;
 if(!Array.isArray(old)||old.length!==CAMPAIGN.length||old.some(n=>!Number.isSafeInteger(n)||n<0))return;
 // The development handoff used longer counters without recording quest IDs.
 // A positive later act (or a paid/running map) also proves prior completion.
 const preview=Array.isArray(save.sideRuns);
 const oldLengths=preview?[15,12,17,13,8,12,11,10,11,6]:Array(10).fill(3);
 const atlasReached=save.active?.mode==='map'||save.active?.mode==='boss'||
  save.mapWins?.some(n=>n>0)||save.bossWins?.some(n=>n>0);
 const furthest=atlasReached?10:Math.max(0,old.findLastIndex(n=>n>0),save.act);
 save.clears=old.map((n,i)=>{
  const length=chainLength(i), was=oldLengths[i];
  if(n>=was||i<furthest)return length;
  if(n===was-1)return CAMPAIGN[i].stages.find(s=>s.kind==='boss').step;
  return Math.min(n,length-1);
 });
 save.campaign=newCampaign();
 for(const [key,{index,stage}] of QUEST_STAGES){
  const [,points,refunds,,legacyAct=index]=CAMPAIGN_QUESTS[key];
  if(stage.required?save.clears[index]>stage.step:
   (points||refunds)&&save.clears[legacyAct]===chainLength(legacyAct)){
   const prerequisite=QUEST_PREREQUISITES[key];
   if(prerequisite){
    const earlier=QUEST_PREREQUISITES[prerequisite];
    if(earlier&&!save.campaign.quests.includes(earlier))save.campaign.quests.push(earlier);
    if(!save.campaign.quests.includes(prerequisite))save.campaign.quests.push(prerequisite);
   }
   save.campaign.quests.push(key);
  }
 }
 if(save.clears[1]===chainLength(1)){
  save.campaign.bandit='eramir';
  save.campaign.defeated=[...BANDITS];
 }else if(save.clears[1]>=APEX_STAGE)save.campaign.legacyApex=true;
 if(save.active?.mode==='campaign'&&CAMPAIGN[save.active.index]){
  const {index,stage:oldStage}=save.active, step=save.clears[index];
  // The old first and second clear were generic areas, the third was the
  // actual act boss, and a completed act's active run was a generic replay.
  const act=CAMPAIGN[index];
  save.active.stage=act.chain[step===act.chain.length?0:step];
  if(preview){
   const quest=PREVIEW_OPTIONAL[index][oldStage];
   const n=quest?act.stages.findIndex(s=>s.quest===quest):-1;
   if(n>=0&&act.stages[n].step<=step){
    // The preview only allowed fighting bandits. Keep that unfinished fight
    // on its kill-all route; it did not award any bandit bonus mid-act.
    if(act.stages[n].kind==='bandit'&&!save.campaign.bandit)save.campaign.bandit='eramir';
    if(!campaignStageProblem(save,index,n))save.active.stage=n;
   }
  }
 }
 delete save.sideRuns;
 if(Array.isArray(save.log)){
  save.log.unshift({text:'Campaign progress and earned quest rewards carried forward.',icon:'⚑',tone:'gold',time:Date.now()});
  save.log=save.log.slice(0,30);
 }
}
