const ATLAS_STATS={
 strongbox:['% Surpassing Chance to contain a Strongbox',true],
 shrine:['% Surpassing Chance to contain a Shrine',true],
 essence:['% Surpassing Chance to contain an Imprisoned Monster',true],
 essenceMany:['% chance for Imprisoned Monsters to hold extra Essences',true],
 essenceTier:['% chance for Essences to be a tier higher',true],
 harvest:['% Surpassing Chance to contain Sacred Flora',true],
 rarity:['% increased Rarity of Items found in your Maps',true],
 packSize:['% increased Pack Size in your Maps',true],
 magic:['% increased number of Magic Monsters in your Maps',true],
 rare:['% increased number of Rare Monsters in your Maps',true],
 mapEffect:['% increased effect of Explicit Modifiers on your Maps',true],
 shrineEffect:['% increased Shrine Buff effect and duration',true],
 boxLoot:['% increased Quantity of Items in Strongboxes',true],
 boxAgain:['% chance for Strongboxes to open again',true],
 mapSupply:['% increased Maps found in your Maps',true],
 mapTierUp:['% chance for Maps found to become 1 tier higher',true],
 monsterLife:['% more Monster Life in your Maps',true],
 monsterDamage:['% more Monster Damage in your Maps',true]
};
const ATLAS_KIND={start:'Atlas Start',small:'Atlas Passive',notable:'Notable',mastery:'Mastery',keystone:'Keystone',gateway:'Atlas Gateway'};
const ATLAS_ICONS={start:'◆',small:'•',notable:'◉',mastery:'✦',keystone:'★',gateway:'∞'};
const ATLAS_BOARD={width:ATLAS_TREE.board.width,height:ATLAS_TREE.board.height};
const ATLAS_START=ATLAS_TREE.start;
function createAtlasGraph(){
 const nodes={};
 for(const [id,entry] of Object.entries(ATLAS_TREE.nodes)){
  nodes[id]={
   id,kind:entry.k,name:entry.n||'The Atlas of Worlds',x:entry.x,y:entry.y,
   stats:entry.s||{},text:entry.l||[],missing:entry.u||0,links:[],icon:ATLAS_ICONS[entry.k]
  };
  if(entry.i)nodes[id].sprite=entry.i;
  if(entry.h)nodes[id].host=entry.h;
  if(entry.f)nodes[id].flavour=entry.f;
  if(entry.r)nodes[id].reminder=entry.r;
  if(entry.v)nodes[id].variant=true;
 }
 const edges=ATLAS_TREE.edges.map(edge=>[edge.a,edge.b]);
 for(const [a,b] of edges){nodes[a].links.push(b);nodes[b].links.push(a);}
 return {nodes,edges};
}
const ATLAS_GRAPH=createAtlasGraph();
const ATLAS_NODES=ATLAS_GRAPH.nodes;
const ATLAS_ALLOCATABLE=Object.values(ATLAS_NODES).filter(node=>node.kind!=='mastery'&&node.kind!=='start').length;
// Every clear of a map tier grants an Atlas point, up to the total the official
// export allows. The start node is free, as it is on the official screen.
function atlasPointBudget(save=state){return Math.min(ATLAS_TREE.points,save.mapWins.reduce((total,wins)=>total+wins,0));}
function atlasPoints(tree=state.atlas){return Math.max(0,atlasPointBudget()-tree.allocated.length);}
function initialAtlasTree(){return {allocated:[]};}
function atlasConnected(tree,allocated=new Set(tree.allocated)){
 const seen=new Set([ATLAS_START]);
 const queue=[...seen];
 for(let i=0;i<queue.length;i++){
  for(const next of ATLAS_NODES[queue[i]].links){
   if(!seen.has(next)&&allocated.has(next)){seen.add(next);queue.push(next);}
  }
 }
 return seen;
}
function validAtlasTree(tree,save){
 if(!tree||typeof tree!=='object'||Array.isArray(tree)||!Array.isArray(tree.allocated))return false;
 const ids=new Set(tree.allocated);
 if(tree.allocated.length!==ids.size||tree.allocated.length>atlasPointBudget(save))return false;
 if(![...ids].every(id=>Object.hasOwn(ATLAS_NODES,id)&&ATLAS_NODES[id].kind!=='start'&&ATLAS_NODES[id].kind!=='mastery'))return false;
 const connected=atlasConnected(tree,ids);
 return [...ids].every(id=>connected.has(id));
}
function atlasTotals(tree=state.atlas){
 const values={};
 for(const id of tree.allocated){
  const node=ATLAS_NODES[id];
  for(const [key,value] of Object.entries(node.stats))values[key]=(values[key]||0)+value;
 }
 return values;
}
// How the official Atlas modifiers feed this build's map model. Percentage
// totals are turned into the multipliers encounterData() and rewardItems() use.
function atlasEffects(tree=state.atlas){
 const t=atlasTotals(tree);
 const percent=key=>t[key]||0;
 const monsters=percent('magic')+percent('rare');
 return {
  strongbox:percent('strongbox')/100,shrine:percent('shrine')/100,
  essence:(percent('essence')+percent('essenceMany'))/100,
  packSize:percent('packSize'),monsters,
  life:1+percent('packSize')*.008+monsters*.002+percent('monsterLife')/100,
  pressure:1+percent('packSize')*.006+monsters*.002+percent('monsterDamage')/100,
  reward:1+percent('rarity')*.006+percent('packSize')*.004+monsters*.002,
  loot:percent('rarity')/100,
  boxReward:.12+(percent('boxLoot')+percent('boxAgain'))/100,
  mapEffect:1+percent('mapEffect')/100,
  shrineEffect:1+percent('shrineEffect')/100,
  essenceTier:clamp(.45+percent('essenceTier')/100,.45,.85),
  harvestChance:clamp(.25+percent('harvest')/100*.4,.25,.65),
  harvestExtra:clamp(percent('harvest')/100*.2,0,.5),
  // Raw percentages, read by the Map device (src/engine.js start): the chance that the Map you
  // commission is one the Atlas already gave you, and the chance that such a found Map arrives
  // a tier higher than the one you asked for.
  mapSupply:percent('mapSupply'),mapTierUp:percent('mapTierUp'),
  values:t
 };
}
function atlasDescriptions(stats){
 // Every ATLAS_STATS label already starts with the '%' it is measured in ("% increased Pack Size in
 // your Maps"), so the number goes in front of the words and the label's own leading sign is dropped:
 // "2% increased Maps found in your Maps", never "2% % increased Maps found in your Maps".
 return Object.entries(stats).map(([key,value])=>{
  const [label,percent]=ATLAS_STATS[key];
  return value+(percent?'%':'')+' '+label.replace(/^%\s*/,'');
 });
}
const atlasNodeLines=node=>node.text.length?node.text:atlasDescriptions(node.stats);
// The note the tooltip and the detail panel show for everything this build does
// not simulate yet: Mastery choices are not in the official Atlas export, and
// most Atlas modifiers describe content this game does not have.
function atlasNote(node){
 if(node.kind==='start')return '';
 if(node.kind==='mastery')return 'Not implemented · the official Atlas export gives no effects for Masteries, so this node cannot be allocated.';
 if(!node.text.length)return Object.keys(node.stats).length?'':'Not implemented · this node does not change your Maps yet.';
 const done=node.text.length-node.missing;
 if(done<=0)return 'Not implemented · this node does not change your Maps yet.';
 if(node.missing)return 'Partly implemented · '+done+' of '+node.text.length+' modifiers change your Maps.';
 return '';
}
const atlasImplemented=node=>!atlasNote(node);
// Whether the modifiers of a node feed this build's map model: 'full', 'partial'
// or 'none'. Calculated once, because the paint loop asks for every visible node.
function atlasSimulation(node){
 if(node.kind==='start')return 'full';
 if(node.kind==='mastery')return 'none';
 if(!node.text.length)return Object.keys(node.stats).length?'full':'none';
 const done=node.text.length-node.missing;
 return done?node.missing?'partial':'full':'none';
}
const ATLAS_SIM=Object.fromEntries(Object.entries(ATLAS_NODES).map(([id,node])=>[id,atlasSimulation(node)]));
const ATLAS_UNSIMULATED=new Set(Object.keys(ATLAS_SIM).filter(id=>ATLAS_SIM[id]==='none'));
const ATLAS_PARTSIMULATED=new Set(Object.keys(ATLAS_SIM).filter(id=>ATLAS_SIM[id]==='partial'));
function atlasRoute(target,tree=state.atlas){
 const allocated=new Set(tree.allocated), n=ATLAS_NODES[target];
 if(!n||n.kind==='start'||n.kind==='mastery'||allocated.has(target))return [];
 const queue=[target], parent=new Map([[target,null]]);
 for(let i=0;i<queue.length;i++){
  const current=queue[i];
  if(current===ATLAS_START||allocated.has(current)){
   const route=[];
   let step=parent.get(current);
   while(step){route.push(step);step=parent.get(step);}
   return route;
  }
  for(const next of ATLAS_NODES[current].links){
   if(!parent.has(next)&&ATLAS_NODES[next].kind!=='mastery'){parent.set(next,current);queue.push(next);}
  }
 }
 return [];
}
function atlasAllocateProblem(id){
 const tree=state.atlas, n=ATLAS_NODES[id];
 if(!n||n.kind==='start'||tree.allocated.includes(id))return 'Select an unallocated Atlas passive.';
 if(n.kind==='mastery')return 'Mastery effects are not part of the Atlas export this build uses.';
 if(atlasPoints()<1)return 'No Atlas points available. Clear a map tier to earn one.';
 if(atlasRoute(id).length!==1)return 'Allocate the connected Atlas passives first.';
 return '';
}
function allocateAtlas(id){
 const error=atlasAllocateProblem(id);
 if(error)return error;
 state.atlas.allocated.push(id);
 return '';
}
function atlasRefundProblem(id){
 const tree=state.atlas;
 if(!tree.allocated.includes(id))return 'Select an allocated Atlas passive.';
 const remaining=new Set(tree.allocated.filter(key=>key!==id)), connected=atlasConnected(tree,remaining);
 for(const key of remaining)if(!connected.has(key))return 'Refund the dependent Atlas passives first.';
 if(amount('unmake')<1)return 'Requires an Orb of Unmaking.';
 return '';
}
function refundAtlas(id){
 const error=atlasRefundProblem(id);
 if(error)return error;
 spend('unmake');
 state.atlas.allocated=state.atlas.allocated.filter(key=>key!==id);
 return '';
}
