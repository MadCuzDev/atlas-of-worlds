import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['passive-reference', 'passive-tree', 'atlas-tree', 'atlas-art', 'atlas-graph', 'passives', 'campaign', 'weapon-bases', 'engine'];
const engine = files.map(name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');
const gemsRef = readFileSync(new URL('../src/gems-reference.js', import.meta.url), 'utf8');
const gemsJs = readFileSync(new URL('../src/gems.js', import.meta.url), 'utf8');

// Match build order: ENGINE first (defines validSave), then GEMS_REFERENCE (defines GEM_DATA), then GEMS (defines migrateGems, wraps validSave)
const allCode = `Math.random=()=>0.5;\n${engine}\n${gemsRef}\n${gemsJs}`;

function run(code, stored = null) {
  const storage = { value: stored, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const context = vm.createContext({ assert, crypto: { randomUUID }, localStorage: storage });
  vm.runInContext(allCode, context);
  return vm.runInContext(code, context);
}

const legacy = run(`
  state=starter('Veteran','marauder',true);
  delete state.campaign;
  Object.assign(state,{clears:[5,3,3,3,3,3,3,3,3,3],act:9,level:52,total:90});
  state.passiveTree.refundsSpent=7;
  state.passiveTree.allocated.push(PASSIVE_NODES[passiveStartId(state.passiveTree)].links[0]);
  Object.assign(state.map,{tier:11,rarity:'magic',quality:5,mods:['hordes'],scarabs:['scarabH'],repeat:true});
  state.mapWins=state.mapWins.map((_,i)=>i<10?1:0);
  state.bossWins[0]=1;
  state.active={mode:'map',index:10,elapsed:8,map:clone(state.map)};
  JSON.stringify(state);
`);
const migrated = run(`
  assert(validSave(state));
  assert.equal(state.characterName,'Veteran');
  assert.equal(state.passiveTree.classId,'marauder');
  assert.equal(state.passiveTree.allocated.length,1);
  assert.equal(state.passiveTree.refundsSpent,7);
  assert.equal(state.level,52);
  assert(state.scionUnlocked&&campaignDone());
  assert.equal(JSON.stringify(passiveQuestTotals()),'[24,20]');
  assert.equal(refundBalance(),13);
  assert.equal(state.mapWins[9],1);
  assert.equal(state.bossWins[0],1);
  assert.equal(state.active.elapsed,8);
  assert.equal(JSON.stringify(state.active.map),JSON.stringify(state.map));
  assert.equal(JSON.stringify(migrate(clone(state))),JSON.stringify(state));
  save();
  localStorage.value;
`, legacy);
run(`
  assert(validSave(state)&&campaignDone());
  assert.equal(state.log.filter(entry=>entry.text.includes('earned quest rewards')).length,1);
  assert.equal(state.active.index,10);
`, migrated);

run(`
  function oldCampaign(clears,index){
   const old=starter('Exile','duelist',false);
   delete old.campaign;
   old.clears=clears.concat(Array(10-clears.length).fill(0));
   old.act=index;
   old.active={mode:'campaign',index,elapsed:1};
   return migrate(old);
  }
  state=oldCampaign([1],0);
  assert(validSave(state));
  assert.equal(CAMPAIGN[0].stages[state.active.stage].area,'The Coast');
  assert.equal(state.active.elapsed,1);
  assert(advance(100));
  assert(state.clears[0]>1);

  state=oldCampaign([3,2],1);
  assert(validSave(state));
  assert.equal(encounterData('campaign',1,state.map,undefined,state.active.stage).name,'The Vaal Oversoul');
  assert.equal(state.active.elapsed,1);
  assert(state.campaign.legacyApex);
  assert.equal(JSON.stringify(passiveQuestTotals()),'[3,2]');
  assert.equal(JSON.stringify(migrate(clone(state))),JSON.stringify(state));
  for(const stage of [null,-1,10000,CAMPAIGN[1].chain.length+.5]){
   assert(!validSave({...state,active:{...state.active,stage}}));
  }
  assert(!validSave({...state,clears:[4,...state.clears.slice(1)]}));
  assert(!validSave({...state,campaign:{...state.campaign,quests:['dirty','dirty']}}));
  assert(!validSave({...state,campaign:{...state.campaign,quests:['unknown']}}));
  state=oldCampaign([3,3,2],2);
  assert(validSave(state));
  assert.equal(state.active.stage,CAMPAIGN[2].chain[SCION_STAGE]);
  assert.equal(JSON.stringify(passiveQuestTotals()),'[5,4]');
  assert.equal(CAMPAIGN[2].stages.find(s=>s.step===SCION_STAGE).area,'The Upper Sceptre of God');
   // The Scion's stage is a plain area: nothing is granted for reaching it, and a
   // character who is one from creation is legal anywhere in the campaign.
   assert(validSave({...state,characterName:'Her',passiveTree:initialPassiveTree('scion')}));
  const piety=CAMPAIGN[2].stages.findIndex(s=>s.quest==='pets');
  assert.equal(claimCampaignQuest(2,piety),'');
  assert.equal(JSON.stringify(passiveQuestTotals()),'[6,4]');
  assert.match(claimCampaignQuest(2,piety),/already completed/);
  assert(!validSave({...state,active:{...state.active,stage:piety}}));

  const preview=starter('Preview','duelist',false);
  delete preview.campaign;
  preview.sideRuns=Array(10).fill(0);
  preview.clears[0]=3;
  preview.active={mode:'campaign',index:0,stage:2,elapsed:1};
  state=migrate(preview);
  assert(validSave(state));
  assert.equal(CAMPAIGN[0].stages[state.active.stage].quest,'mercy');
  assert.equal(state.active.elapsed,1);
`);

run(`
  const finish=(i,n)=>{
   assert.equal(start('campaign',i,state.map,n),'');
   const d=encounterData('campaign',i,state.map,undefined,n);
   completeRun(state.active,{...d,survival:2});
   assert(validSave(state));
  };
  const quest=(i,key)=>CAMPAIGN[i].stages.findIndex(s=>s.quest===key);
  state=starter('Ranger','ranger',false);
  assert.equal(state.passiveTree.classId,'ranger');
  assert.equal(start('map',0),'Defeat Kitava, the Insatiable, to unlock the endgame.');
  state.clears[0]=7;
  finish(0,quest(0,'mercy'));
  finish(0,quest(0,'dirty'));
  assert.equal(JSON.stringify(passiveQuestTotals()),'[0,2]');
  assert.equal(start('campaign',0,state.map,quest(0,'mercy')),'Quest already completed.');
  finish(0,quest(0,'dweller'));
  assert.equal(JSON.stringify(passiveQuestTotals()),'[1,2]');
  const root=PASSIVE_NODES[passiveStartId(state.passiveTree)];
  assert.equal(allocatePassive(root.links[0]),'');
  assert.equal(refundPassive(root.links[0]),'');
  assert.equal(refundBalance(),1);
  assert(validSave(state));

  for(const choice of ['eramir','alira','kraityn','oak']){
   state=starter('Ranger','ranger',false);
   state.act=1;
   state.clears[0]=chainLength(0);
   state.clears[1]=APEX_STAGE;
   // Clearing the other bandits now awards real experience and levels the character up, and the
   // life baseline grows 22 per level. Pin the level so these deltas measure only the reward.
   state.level=1;state.xp=0;
   const stats=build();
   assert.match(start('campaign',1),/Apex/);
   assert.equal(chooseBandit(choice),'');
   assert.notEqual(chooseBandit(choice),'');
   assert.match(start('campaign',1),/Apex/);
   if(choice!=='eramir')assert.match(start('campaign',1,state.map,quest(1,choice)),/sided/);
   for(const bandit of BANDITS.filter(key=>key!==choice))finish(1,quest(1,bandit));
   state.level=1;state.xp=0;
   assert.equal(banditOutcome(state),choice);
   assert.equal(passiveQuestTotals()[0],choice==='eramir'?1:0);
   if(choice==='alira')assert(Math.abs(build().resistance-stats.resistance-.15)<1e-10);
   if(choice==='oak')assert.equal(build().life-stats.life,40);
   if(choice==='kraityn')assert.equal(build().clearTimeFactor,stats.clearTimeFactor/1.08);
   assert.equal(start('campaign',1),'');
   assert.equal(state.active.stage,CAMPAIGN[1].chain[APEX_STAGE]);
  }
`);

run(`
  state=starter('Atlas','duelist',false);
  delete state.campaign;
  state.clears.fill(3);
  state=migrate(state);
  state.gear.weapon=makeItem('weapon',96,'rare');
  const strong=data=>({...data,survival:2});
  for(const index of [0,10,16]){
   if(index)state.mapWins[index-1]=1;
   const map={tier:index+1,rarity:'magic',quality:5,scarabs:['scarabH'],mods:['hordes'],repeat:true};
   Object.assign(state.cash,{spark:2,compass:2,scarabH:2});
   const preview=encounterData('map',index,map);
   assert.equal(preview.name,MAPS[index]);
   assert(preview.hp>0&&preview.pressure>0);
   assert.equal(start('map',index,map),'');
   assert.equal(state.log[0].text,'Entered '+MAPS[index]+'.');
   assert.equal(amount('spark'),1);
   completeRun(state.active,strong(preview));
   assert.equal(state.mapWins[index],1);
   assert.equal(state.active.index,index);
   assert.equal(amount('spark')+amount('compass')+amount('scarabH'),0);
   assert(validSave(state));
   completeRun(state.active,strong(preview));
   assert.equal(state.mapWins[index],2);
   assert.equal(state.active,null);
   assert.match(state.log[0].text,/Repeat stopped/);
  }
  state.mapWins[4]=1;
  give('polaric');
  assert.equal(start('boss',0),'');
  assert.equal(state.log[0].text,'Entered The Black Star.');
  completeRun(state.active,strong(encounterData('boss',0)));
  assert.equal(state.bossWins[0],1);
`);
run(`
  const previousPart=starter('Exile','duelist',false);
  delete previousPart.campaign;
  previousPart.clears=[3,3,3,3,2,0,0,0,0,0];
  previousPart.act=4;
  state=migrate(previousPart);
  assert(validSave(state));
  assert.equal(build().resistance,0);
  const finishBoss=index=>{
   assert.equal(start('campaign',index),'');
   const data=encounterData('campaign',index,state.map,undefined,state.active.stage);
   completeRun(state.active,{...data,survival:2});
   assert(validSave(state));
  };
  finishBoss(4);
  assert.equal(build().resistance,-.3);
  for(let i=5;i<9;i++)state.clears[i]=chainLength(i);
  state.clears[9]=chainLength(9)-1;
  assert.equal(build().resistance,-.3);
  finishBoss(9);
  assert.equal(build().resistance,-.6);
  assert(state.campaign.quests.includes('hunger'));
  const supplies=['scarabH','scarabF','scarabA','compass'].map(amount);
  assert.equal(JSON.stringify(supplies),'[2,2,2,4]');
  finishBoss(9);
  assert.equal(JSON.stringify(['scarabH','scarabF','scarabA','compass'].map(amount)),JSON.stringify(supplies));
`);
console.log('Campaign migration, quests, bandits, Kitava penalties and T1/T11/T17 map repeats passed.');