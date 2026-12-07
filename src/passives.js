const PASSIVE_CLASSES={
 witch:{name:'Witch',...POE_PASSIVE_REFERENCE.classes.witch,color:'int'},
 shadow:{name:'Shadow',...POE_PASSIVE_REFERENCE.classes.shadow,color:'dexint'},
 ranger:{name:'Ranger',...POE_PASSIVE_REFERENCE.classes.ranger,color:'dex'},
 duelist:{name:'Duelist',...POE_PASSIVE_REFERENCE.classes.duelist,color:'strdex'},
 marauder:{name:'Marauder',...POE_PASSIVE_REFERENCE.classes.marauder,color:'str'},
 templar:{name:'Templar',...POE_PASSIVE_REFERENCE.classes.templar,color:'strint'},
 scion:{name:'Scion',...POE_PASSIVE_REFERENCE.classes.scion,color:'scion'}
};
const PASSIVE_REGION={int:'Witch',dexint:'Shadow',dex:'Ranger',strdex:'Duelist',str:'Marauder',strint:'Templar',scion:'Centre'};
const PASSIVE_STATS={
 str:['Strength',false],dex:['Dexterity',false],int:['Intelligence',false],life:['to maximum Life',false],
 lifePct:['increased maximum Life',true],regen:['of Life Regenerated per second',true],
 esRegen:['of Energy Shield Regenerated per second',true],damage:['increased Physical Damage',true],
 speed:['increased Attack Speed',true],crit:['increased Critical Strike Chance',true],multi:['to Critical Strike Multiplier',true],
 armour:['increased Armour',true],armourFlat:['to Armour',false],evasion:['increased Evasion Rating',true],es:['increased Energy Shield',true],
 esFlat:['to maximum Energy Shield',false],resist:['to all Elemental Resistances',true],fireRes:['to Fire Resistance',true],
 maxRes:['to maximum Elemental Resistances',true],accuracy:['to Accuracy Rating',false],accuracyPct:['increased Accuracy Rating',true],
 suppress:['chance to Suppress Spell Damage',true],leech:['of Physical Attack Damage Leeched as Life',true],
 globalDamage:['increased Damage',true],meleeDamage:['increased Melee Physical Damage',true],
 // Weapon-type wordings. Each value is a list of [weapon word, number] pairs, the same shape the
 // Damage Conversion list uses: the word is the condition, so build() pays only the pairs the
 // equipped weapon's base actually satisfies.
 weaponPhys:['increased Physical Damage with a weapon type',true],
 weaponSpeed:['increased Attack Speed with a weapon type',true],
 weaponCrit:['increased Critical Strike Chance with a weapon type',true],
 weaponMulti:['to Critical Strike Multiplier with a weapon type',true],
 weaponAccuracy:['increased Accuracy Rating with a weapon type',true],
 weaponElemental:['increased Elemental Damage with a weapon type',true],
 weaponHits:['increased Damage with Hits from a weapon type',true],
 // The wider "while wielding a <type>" form, which also reaches spells.
 wieldSpell:['increased Spell Damage while wielding a weapon type',true],
 wieldCrit:['increased Critical Strike Chance while wielding a weapon type',true],
 wieldMulti:['to Critical Strike Multiplier while wielding a weapon type',true],
 wieldDamage:['increased Damage while wielding a weapon type',true],
 esRecharge:['increased Energy Shield Recharge Rate',true],
 esRechargeDelay:['faster start of Energy Shield Recharge',true],
 fullLifeSuppress:['chance to Suppress Spell Damage while on Full Life',true],
 fireCap:['to maximum Fire Resistance',true],coldCap:['to maximum Cold Resistance',true],lightningCap:['to maximum Lightning Resistance',true],
 coldRes:['to Cold Resistance',true],lightningRes:['to Lightning Resistance',true],
 avoidStun:['chance to Avoid being Stunned',true],stunThreshold:['increased Stun Threshold',true],
 ignoreArmourMovement:['ignore movement penalties from Armour',false],
 manaFlat:['to maximum Mana',false],manaPct:['increased maximum Mana',true],
 manaRegen:['increased Mana Regeneration Rate',true],manaPerHit:['Mana gained per Enemy Hit with Attacks',false],
 manaCostEff:['increased Mana Cost Efficiency',true],manaCostEffSpells:['increased Mana Cost Efficiency of Spells',true],
 manaLeech:['of Attack Damage Leeched as Mana',true],
 castSpeed:['increased Cast Speed',true],areaOfEffect:['increased Area of Effect',true], aoeSpell:['increased Area of Effect of Spell Skills',true],aoeMelee:['increased Area of Effect of Melee Skills',true],
 movementSpeed:['increased Movement Speed',true],spellDamage:['increased Spell Damage',true],
 attackDamage:['increased Attack Damage',true],meleeDamageAll:['increased Melee Damage',true],
 elementalDamage:['increased Elemental Damage',true],elementalAttack:['increased Elemental Damage with Attack Skills',true],
 fireAttack:['increased Fire Damage with Attack Skills',true],coldAttack:['increased Cold Damage with Attack Skills',true],
 lightningAttack:['increased Lightning Damage with Attack Skills',true],fireDamage:['increased Fire Damage',true],
 coldDamage:['increased Cold Damage',true],lightningDamage:['increased Lightning Damage',true],
 chaosDamage:['increased Chaos Damage',true],projectileDamage:['increased Projectile Damage',true],
 spellCrit:['increased Spell Critical Strike Chance',true],attackCrit:['increased Critical Strike Chance for Attacks',true],
 spellMulti:['to Critical Strike Multiplier for Spell Damage',true],meleeMulti:['to Melee Critical Strike Multiplier',true],
 chaosRes:['to Chaos Resistance',true],leechEffect:['increased total Recovery per second from Leech',true],
 recoup:['of Damage taken Recouped as Life',true],
 closeAttackSpeed:['increased Attack Speed per Enemy in Close Range',true],
 extraCritReduction:['reduced Extra Damage from Critical Strikes',true],
 manaRegenFlat:['Mana Regenerated per second',false],manaRecoup:['of Damage taken Recouped as Mana',true],
 lifePerAllocated:['more Maximum Life with enough Masteries allocated',true],
 lifePerAllocatedCount:['required Masteries allocated',false],
 fullLifeThreshold:['Full Life threshold',true],
 costLifePercent:['Skills Cost Life instead of this percentage of Mana Cost',true],
 costLifePercentAttack:['Attack Skills Cost Life instead of this percentage of Mana Cost',true],
 instantLeech:['of Leech is Instant',true],
 armourWhileLeeching:['increased Armour and Evasion Rating while Leeching',true],
 intAccuracy:['Accuracy Rating equal to Intelligence',false],
 dexAccuracy:['Accuracy Rating granted per Dexterity',false],
 accuracyLevel:['to Accuracy Rating per Level',false],
 uniqueAccuracy:['more Accuracy Rating against Unique Enemies',true],
 uniqueMulti:['to Critical Strike Multiplier against Unique Enemies',true],
 helmetES:['increased Energy Shield from the equipped Helmet',true],
 bootsGlovesArmour:['increased Armour from the equipped Boots and Gloves',true],
 fullEsPhys:['less Physical Damage Taken while on Full Energy Shield',true],
 fullEsDamage:['increased Damage while on Full Energy Shield',true],
 fullEsSuppress:['chance to Suppress Spell Damage while on Full Energy Shield',true],
 fullLifeSpeed:['increased Attack Speed when on Full Life',true],
 undamagedMovement:['increased Movement Speed if you have not taken Damage Recently',true],
 hitRecentlyEvasion:['increased Evasion Rating if you have been Hit Recently',true],
 // Skill-kind families: build() credits each one only while the active gem carries that
 // PoEDB skill tag.
 minionDamage:['increased Damage with Minion Skills',true],
 minionSpeed:['increased Minion Attack and Cast Speed',true],
 minionCrit:['increased Minion Critical Strike Chance',true],
 minionArea:['increased Area of Effect of Minion Skills',true],
 totemDamage:['increased Totem Damage',true],
 totemAttackSpeed:['increased Attack Speed of Totem Attacks',true],
 totemCastSpeed:['increased Cast Speed of Totem Spells',true],
 totemCrit:['increased Critical Strike Chance with Totem Skills',true],
 totemMulti:['to Critical Strike Multiplier with Totem Skills',true],
 trapDamage:['increased Trap Damage',true],
 mineDamage:['increased Mine Damage',true],
 trapCrit:['increased Critical Strike Chance with Traps',true],
 mineCrit:['increased Critical Strike Chance with Mines',true],
 trapMulti:['to Critical Strike Multiplier with Traps',true],
 mineMulti:['to Critical Strike Multiplier with Mines',true],
 trapSpeed:['increased Trap Throwing Speed',true],
 mineSpeed:['increased Mine Throwing Speed',true],
 auraArea:['increased Area of Effect of Aura Skills',true],
 curseArea:['increased Area of Effect of Curse and Hex Skills',true],
 warcryArea:['increased Area of Effect of Warcry Skills',true],
 curseSpeed:['increased Cast Speed of Curse Skills',true],
 retaliationDamage:['increased Retaliation Skill Damage',true],
 retaliationSpeed:['increased Retaliation Skill Speed',true],
 warcrySpeed:['increased Warcry Speed',true],
 bowDamage:['increased Damage with Bows',true],
 bowSpeed:['increased Attack Speed with Bows',true],
 bowCrit:['increased Critical Strike Chance with Bows',true],
 bowMulti:['to Critical Strike Multiplier with Bows',true],
 bowAccuracy:['increased Accuracy Rating with Bows',true],
 // Damage over Time Multiplier families: they scale the perSecond half of each element.
 dotGlobal:['to Damage over Time Multiplier',true],
 dotIncrease:['increased Damage over Time',true],
 physicalDot:['to Physical Damage over Time Multiplier',true],
 fireDot:['to Fire Damage over Time Multiplier',true],
 coldDot:['to Cold Damage over Time Multiplier',true],
 chaosDot:['to Chaos Damage over Time Multiplier',true],
 // The same Multipliers when the wording also names a skill kind: they pay the element stream
 // and the gem tag, and the table lists a key only when the export can actually produce it.
 bowDot:['increased Damage over Time with Bows',true],
 spellDot:['increased Damage over Time with Spell Skills',true],
 // The export only ever phrases the Attack-scoped Multiplier for Fire, so only Fire is
 // labelled - the engine still reads the other elements through the same element loop.
 fireAttackDot:['to Fire Damage over Time Multiplier with Attack Skills',true],
 retaliationArea:['increased Area of Effect of Retaliation Skills',true],
 heraldArea:['increased Area of Effect of Herald Skills',true],
 linkCastSpeed:['increased Cast Speed of Link Skills',true],
 markCastSpeed:['increased Cast Speed of Mark Skills',true],
 brandCastSpeed:['increased Cast Speed of Brand Skills',true],
 conversion:['Damage Conversion',false]
};
const {keystoneValues}=POE_PASSIVE_REFERENCE;
const PASSIVE_JEWELS={
 crimson:['Crimson Jewel',{lifePct:5,damage:12}],
 viridian:['Viridian Jewel',{speed:5,evasion:10}],
 cobalt:['Cobalt Jewel',{es:7,multi:10}]
};
const PASSIVE_ICONS={start:'◆',small:'•',notable:'◉',mastery:'✦',keystone:'★',socket:'⬡'};
const PASSIVE_BOARD={width:PASSIVE_TREE.board.width,height:PASSIVE_TREE.board.height};
function createPassiveGraph(){
 const nodes={};
 for(const [id,entry] of Object.entries(PASSIVE_TREE.nodes)){
  nodes[id]={
   id,kind:entry.k,name:entry.n,x:entry.x,y:entry.y,color:entry.c,stats:entry.s||{},
   text:entry.l||[],textFlags:entry.f||'',links:[],icon:PASSIVE_ICONS[entry.k],implemented:entry.m||0
  };
  if(entry.cls)nodes[id].classId=entry.cls;
  if(entry.i)nodes[id].sprite=entry.i;
  if(entry.q)nodes[id].spriteOff=entry.q;
  if(entry.ks)nodes[id].keystone=entry.ks;
  if(entry.d)nodes[id].description=entry.d;
  if(entry.e)nodes[id].effects=entry.e.map(effect=>({id:effect.i,text:effect.t,textFlags:effect.f||'',stats:effect.s||{},implemented:effect.m||0}));
 }
 const edges=PASSIVE_TREE.edges.map(edge=>[edge.a,edge.b]);
 for(const [a,b] of edges){nodes[a].links.push(b);nodes[b].links.push(a);}
 return {nodes,edges};
}
const PASSIVE_GRAPH=createPassiveGraph();
const PASSIVE_NODES=PASSIVE_GRAPH.nodes;
const PASSIVE_STARTS=Object.fromEntries(Object.values(PASSIVE_NODES)
 .filter(node=>node.kind==='start').map(node=>[node.classId,node.id]));
const passiveStartId=tree=>PASSIVE_STARTS[tree.classId];
function passiveQuestTotals(save=state){
 const points=banditOutcome(save)==='eramir'?1:0;
 return save.campaign.quests.reduce(([p,r],key)=>[p+CAMPAIGN_QUESTS[key][1],r+CAMPAIGN_QUESTS[key][2]],[points,0]);
}
function initialPassiveTree(classId='duelist'){
 return {classId,allocated:[],masteries:{},socketed:{},jewels:[],refundsSpent:0};
}
const passiveMasteryEffect=(node,id)=>node.effects.find(effect=>effect.id===id);
function normalConnectivity(tree,allocated=new Set(tree.allocated)){
 const seen=new Set([passiveStartId(tree)]);
 const queue=[...seen];
 for(let i=0;i<queue.length;i++){
  for(const next of PASSIVE_NODES[queue[i]].links){
   if(!seen.has(next)&&allocated.has(next)){seen.add(next);queue.push(next);}
  }
 }
 return seen;
}
function validPassiveTree(tree,save){
 if(!tree||!Object.hasOwn(PASSIVE_CLASSES,tree.classId)||!Array.isArray(tree.allocated)||!Array.isArray(tree.jewels)||
  !tree.masteries||typeof tree.masteries!=='object'||Array.isArray(tree.masteries)||
  !tree.socketed||typeof tree.socketed!=='object'||Array.isArray(tree.socketed))return false;
 if(!Number.isInteger(tree.refundsSpent)||tree.refundsSpent<0||tree.refundsSpent>passiveQuestTotals(save)[1])return false;
 const ids=new Set(tree.allocated);
 if(tree.allocated.length!==ids.size||ids.size>save.level-1+passiveQuestTotals(save)[0])return false;
 if(![...ids].every(id=>Object.hasOwn(PASSIVE_NODES,id)&&PASSIVE_NODES[id].kind!=='start'))return false;
 const connected=normalConnectivity(tree,ids), chosen=new Set();
 for(const id of ids){
  const n=PASSIVE_NODES[id];
  if(!connected.has(id))return false;
  if(n.kind==='mastery'){
   const choice=tree.masteries[id];
   if(chosen.has(id)||!passiveMasteryEffect(n,choice))return false;
   chosen.add(id);
  }
 }
 if(Object.keys(tree.masteries).length!==chosen.size)return false;
 if(tree.jewels.length>20||!tree.jewels.every(j=>j&&Object.hasOwn(PASSIVE_JEWELS,j.base)&&typeof j.id==='string'&&/^[a-z0-9-]{1,80}$/i.test(j.id)))return false;
 const available=new Set(tree.jewels.map(j=>j.id)), used=new Set();
 if(available.size!==tree.jewels.length)return false;
 for(const [node,jewel] of Object.entries(tree.socketed)){
  if(!ids.has(node)||PASSIVE_NODES[node].kind!=='socket'||!available.has(jewel)||used.has(jewel))return false;
  used.add(jewel);
 }
 return true;
}
function passiveTotals(tree=state.passiveTree){
 const cls=PASSIVE_CLASSES[tree.classId], values={str:cls.str,dex:cls.dex,int:cls.int};
 // Numeric stat keys simply add up; Damage Conversion is a list of [from, to, percent]
 // entries, so it accumulates as a list instead of a number.
 const add=stats=>{for(const [key,value] of Object.entries(stats)){
  const current=values[key];
  values[key]=Array.isArray(value)?[...(Array.isArray(current)?current:[]),...value]:(current||0)+value;
 }};
 const keystones=new Set();
 // A Mastery node is named after the panel it belongs to ("Life Mastery"), and a threshold wording
 // such as "at least 6 Life Masteries allocated" sits on a Mastery of the very panel it counts.
 // Counting panels therefore happens here, where each node's name is known, and not in the damage
 // formula, which only ever sees summed numbers and cannot tell a Life Mastery from a Flux one.
 const panels={}, sources=[], thresholds=[];
 for(const id of tree.allocated){
  const n=PASSIVE_NODES[id];
  if(n.kind==='keystone'&&n.keystone)keystones.add(n.keystone);
  if(n.kind==='mastery'){
   let stats=passiveMasteryEffect(n,tree.masteries[id]).stats;
   panels[n.name]=(panels[n.name]||0)+1;
   if(stats.lifePerAllocated){
    thresholds.push({panel:n.name,need:stats.lifePerAllocatedCount,amount:stats.lifePerAllocated});
    stats={...stats};delete stats.lifePerAllocated;
   }
   add(stats);
  }
  else if(n.kind==='socket'&&tree.socketed[id]){
   const jewel=tree.jewels.find(j=>j.id===tree.socketed[id]);
   add(PASSIVE_JEWELS[jewel.base][1]);
  }else add(n.stats);
 }
 // The bonus is paid once per Mastery that offers it, but only when enough Masteries of its own
 // panel are allocated: other panels and small Passive Skills never fill the requirement.
 for(const {panel,need,amount} of thresholds)
  if((panels[panel]||0)>=need)add({lifePerAllocated:amount});
 return {values,keystones,panels};
}
const passiveElementName=element=>String(element).charAt(0).toUpperCase()+String(element).slice(1);
function passiveDescriptions(stats){
 return Object.entries(stats).map(([key,value])=>{
  // Damage Conversion carries [from, to, percent] entries rather than a number.
  if(key==='conversion')return value.map(([from,to,ratio])=>
   ratio+'% of '+passiveElementName(from)+' Damage Converted to '+passiveElementName(to)+' Damage').join('; ');
  // The weapon-type keys carry [weapon word, number] pairs. A tree node with these always carries
  // its official wording, which is what the panel shows; the pair form is only the fallback a
  // stat-only source (a Jewel) would need, and it stays readable instead of crashing.
  if(Array.isArray(value))return value.map(([word,number])=>
   (number>0?'+':'')+number+(PASSIVE_STATS[key][1]?'%':'')+' '+PASSIVE_STATS[key][0]+' ('+word+')').join('; ');
  const [label,percent]=PASSIVE_STATS[key];
  const prefix=['str','dex','int'].includes(key)||label.startsWith('to ')?'+':'';
  return prefix+value+(percent?'%':'')+' '+label;
 });
}
function passiveNodeLines(node,tree=state.passiveTree){
 if(node.kind==='start'){
  const {str,dex,int}=PASSIVE_CLASSES[node.classId];
  return passiveDescriptions({str,dex,int});
 }
 if(node.kind==='mastery'){
  const chosen=passiveMasteryEffect(node,tree.masteries[node.id]);
  if(chosen)return chosen.text;
  return ['Choose one effect after allocating this Mastery.'];
 }
 return node.text.length?node.text:passiveDescriptions(node.stats);
}
// The note the tooltip and the detail panel show for every passive this build
// does not simulate: the export lists the whole game's modifiers, only a part of
// which feed the character model here.
function passiveNote(node,tree=state.passiveTree){
 if(node.kind==='start'||node.kind==='socket')return '';
 if(node.kind==='keystone')return node.keystone?'':'Not implemented · this keystone does not change your character yet.';
 if(node.kind==='mastery'){
  const chosen=passiveMasteryEffect(node,tree.masteries[node.id]);
  if(chosen)return chosen.implemented?'':'Not implemented · this Mastery effect does not change your character yet.';
  const done=node.effects.filter(effect=>effect.implemented).length;
  if(!done)return 'Not implemented · no effect of this Mastery changes your character yet.';
  return 'Partly implemented · '+done+' of '+node.effects.length+' effects change your character.';
 }
 const done=node.implemented;
 if(done<=0)return 'Not implemented · this passive does not change your character yet.';
 if(done<node.text.length)return 'Partly implemented · '+done+' of '+node.text.length+' modifiers change your character.';
 return '';
}
const passiveImplemented=node=>!passiveNote(node);
// Whether a passive's modifiers reach this build's character model: 'full',
// 'partial' or 'none'. Calculated once, because the paint loop asks for every
// visible node; the mastery case looks at its effects, not the chosen one.
function passiveSimulation(node){
 if(node.kind==='start'||node.kind==='socket')return 'full';
 if(node.kind==='keystone')return node.keystone?'full':'none';
 if(node.kind==='mastery'){
  const done=node.effects.filter(effect=>effect.implemented).length;
  return done?done<node.effects.length?'partial':'full':'none';
 }
 return node.implemented?node.implemented<node.text.length?'partial':'full':'none';
}
const PASSIVE_SIM=Object.fromEntries(Object.entries(PASSIVE_NODES).map(([id,node])=>[id,passiveSimulation(node)]));
const PASSIVE_UNSIMULATED=new Set(Object.keys(PASSIVE_SIM).filter(id=>PASSIVE_SIM[id]==='none'));
const PASSIVE_PARTSIMULATED=new Set(Object.keys(PASSIVE_SIM).filter(id=>PASSIVE_SIM[id]==='partial'));
function passivePoints(tree=state.passiveTree){
 return state.level-1+passiveQuestTotals()[0]-tree.allocated.length;
}
function refundBalance(){
 return passiveQuestTotals()[1]-state.passiveTree.refundsSpent;
}
function passiveRoute(target,tree=state.passiveTree){
 const allocated=new Set(tree.allocated), n=PASSIVE_NODES[target];
 if(!n||n.kind==='start'||allocated.has(target))return [];
 const root=passiveStartId(tree);
 const queue=[target], parent=new Map([[target,null]]);
 for(let i=0;i<queue.length;i++){
  const current=queue[i];
  if(current===root||allocated.has(current)){
   const route=[];
   let step=parent.get(current);
   while(step){route.push(step);step=parent.get(step);}
   return route;
  }
  for(const next of PASSIVE_NODES[current].links){
   if(!parent.has(next)&&(PASSIVE_NODES[next].kind!=='start'||next===root)){
    parent.set(next,current);queue.push(next);
   }
  }
 }
 return [];
}
function passiveAllocateProblem(id,choice){
 const t=state.passiveTree,n=PASSIVE_NODES[id];
 if(!n||n.kind==='start'||t.allocated.includes(id))return 'Select an unallocated passive.';
 if(passivePoints()<1)return 'No passive skill points available.';
 if(passiveRoute(id).length!==1)return 'Allocate the connected passives first.';
 if(n.kind==='mastery'&&!passiveMasteryEffect(n,choice))return 'Choose a Mastery effect.';
 return '';
}
function allocatePassive(id,choice){
 const error=passiveAllocateProblem(id,choice);
 if(error)return error;
 const t=state.passiveTree;
 t.allocated.push(id);
 if(PASSIVE_NODES[id].kind==='mastery')t.masteries[id]=choice;
 // Attributes come from this tree, and a gem is never levelled past what the character can use, so
 // the node that pays a gem's missing Strength is also the node that releases its held levels.
 if(typeof syncGemLevels==='function')syncGemLevels();
 return '';
}
function passiveRefundProblem(id){
 const t=state.passiveTree;
 if(!t.allocated.includes(id))return 'Select an allocated passive.';
 const remaining=new Set(t.allocated.filter(key=>key!==id)), connected=normalConnectivity(t,remaining);
 for(const key of remaining)if(!connected.has(key))return 'Refund the dependent passives first.';
 if(refundBalance()<1&&amount('regret')<1)return 'Requires an Orb of Regret or a passive refund point.';
 return '';
}
function refundPassive(id){
 const error=passiveRefundProblem(id);
 if(error)return error;
 const t=state.passiveTree;
 if(refundBalance()>0)t.refundsSpent++;
 else spend('regret');
 t.allocated=t.allocated.filter(key=>key!==id);
 delete t.masteries[id];delete t.socketed[id];
 return '';
}
function socketPassiveJewel(node,id){
 const t=state.passiveTree;
 if(!t.allocated.includes(node)||PASSIVE_NODES[node].kind!=='socket')return 'Allocate the Jewel Socket first.';
 if(!id){delete t.socketed[node];return '';}
 if(!t.jewels.some(j=>j.id===id))return 'Choose an owned Jewel.';
 for(const [socket,jewel] of Object.entries(t.socketed))if(jewel===id)delete t.socketed[socket];
 t.socketed[node]=id;
 return '';
}
