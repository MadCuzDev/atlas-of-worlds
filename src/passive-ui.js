const treeView={selection:'',option:'',zoom:.5,query:'',scroll:null,center:null};
const TREE_CULL_PAD=400;
let treeCull=null,treeRaf=0;
function treeVisibleBounds(){
 const viewport=$('#treeViewport'),scale=$('#treeScale');
 if(!viewport||!scale)return null;
 const z=treeView.zoom,sx=scale.offsetLeft;
 return {l:(viewport.scrollLeft-sx)/z-TREE_CULL_PAD,t:viewport.scrollTop/z-TREE_CULL_PAD,
  r:(viewport.scrollLeft+viewport.clientWidth-sx)/z+TREE_CULL_PAD,b:(viewport.scrollTop+viewport.clientHeight)/z+TREE_CULL_PAD};
}
function edgeInView(edge,bounds){
 if(!bounds)return true;
 const [ax,ay,bx,by]=edge.p;
 return (ax>=bounds.l||bx>=bounds.l)&&(ax<=bounds.r||bx<=bounds.r)&&(ay>=bounds.t||by>=bounds.t)&&(ay<=bounds.b||by<=bounds.b);
}
function treePaint(bounds){
 treeCull=bounds||{l:-1e9,t:-1e9,r:1e9,b:1e9};
 const nodes=$('#treeNodes');
 if(!nodes)return;
 const focus=document.activeElement,focusId=focus&&focus.dataset?focus.dataset.value:null;
 nodes.innerHTML=treeNodes(treeCull);
 const backgrounds=$('#treeGroupBgs');
 if(backgrounds)backgrounds.innerHTML=treeArtReady()?PASSIVE_ART.groupBgs
  .filter(g=>g.x<=treeCull.r&&g.x+g.w>=treeCull.l&&g.y<=treeCull.b&&g.y+g.h>=treeCull.t)
  .map(g=>'<use href="#bg-'+g.i+'" x="'+g.x+'" y="'+g.y+'" width="'+g.w+'" height="'+g.h+'"/>').join(''):'';
 const layers=$('#treeEdgeLayers');
 if(layers)layers.innerHTML=treeEdges(treeCull);
 if(focusId){const el=nodes.querySelector('[data-value="'+focusId+'"]');if(el)el.focus({preventScroll:true});}
}
function treeSchedulePaint(){
 if(treeRaf)return;
 treeRaf=setTimeout(()=>{
  treeRaf=0;
  const b=treeVisibleBounds();
  if(!b)return;
  if(treeCull&&Math.abs(b.l-treeCull.l)<64&&Math.abs(b.t-treeCull.t)<64&&Math.abs(b.r-treeCull.r)<64&&Math.abs(b.b-treeCull.b)<64)return;
  treePaint(b);
 },80);
}
function refreshTreeCounters(){
 const tree=state.passiveTree,[questPoints]=passiveQuestTotals(),points=passivePoints();
 const counts=$('.passiveCounts');
 if(counts)counts.innerHTML=`<div><strong>${points}</strong><span>Skill points</span></div><div><strong>${refundBalance()}</strong><span>Refund points</span></div><div><strong>${fmt(amount('regret'))}</strong><span>Orbs of Regret</span></div>`;
 const footer=$('.treeFooter small');
 if(footer)footer.innerHTML=`${tree.allocated.length} allocated · ${questPoints} from quests · ${tree.jewels.length} jewels`;
 const select=$('#passiveClass');
 if(select){select.disabled=Boolean(tree.allocated.length);select.title=tree.allocated.length?'Refund allocated passives to change class':'Choose your character class';}
}
const passiveKind={start:'Class Start',small:'Small Passive',notable:'Notable',mastery:'Mastery',keystone:'Keystone',socket:'Jewel Socket'};
let passiveTooltipAnchor=null, passiveTooltipDismiss;
const passiveNodeSelector='[data-action="tree-node"]';
function preciseTechniqueStatus(){
 const {accuracy,life}=build();
 const format=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
 return 'Current Accuracy Rating: '+format(accuracy)+' · Maximum Life: '+format(life)+
  ' · '+(accuracy>life?'Damage condition met.':'Damage condition unmet.');
}
function passiveTooltipLines(node){
 const tree=state.passiveTree;
 if(node.kind==='start'){
  const {str,dex,int}=PASSIVE_CLASSES[node.classId];
  return passiveDescriptions({str,dex,int});
 }
 if(node.kind==='mastery'){
  const chosen=passiveMasteryEffect(node,tree.masteries[node.id]);
  if(chosen)return chosen.text;
  return ['Allocate a connected passive to choose one of these effects.',...node.effects.map(effect=>effect.text.join(' · '))];
 }
 if(node.kind==='socket'){
  const jewel=tree.jewels.find(j=>j.id===tree.socketed[node.id]);
  if(jewel){
   const [name,mods]=PASSIVE_JEWELS[jewel.base];
   return [name,...passiveDescriptions(mods)];
  }
  return ['Holds one Jewel. The socket grants the Jewel’s modifiers while it is equipped.'];
 }
 return passiveNodeLines(node);
}
function hidePassiveTooltip(){
 clearTimeout(passiveTooltipDismiss);
 if(!passiveTooltipAnchor)return;
 passiveTooltipAnchor.removeAttribute('aria-describedby');
 passiveTooltipAnchor=null;
 $('#passiveTooltip').hidden=true;
}
function showPassiveTooltip(anchor){
 const node=anchor&&PASSIVE_NODES[anchor.dataset.value];
 if(!node)return;
 hidePassiveTooltip();
 const tooltip=$('#passiveTooltip');
 tooltip.innerHTML=`<div class="passiveTooltipKind">${passiveKind[node.kind]}</div><strong>${escapeHTML(node.name)}</strong>
  <ul>${passiveTooltipLines(node).map(line=>'<li>'+escapeHTML(line)+'</li>').join('')}</ul>
  ${node.keystone==='precise'?'<p>'+escapeHTML(preciseTechniqueStatus())+'</p>':''}`;
 tooltip.hidden=false;
 passiveTooltipAnchor=anchor;
 anchor.setAttribute('aria-describedby',tooltip.id);
 const box=anchor.getBoundingClientRect(), {width,height}=tooltip.getBoundingClientRect();
 const inset=10,gap=8;
 let left=box.left+(box.width-width)/2;
 let top=box.bottom+gap;
 if(top+height>innerHeight-inset){
  top=box.top-gap-height;
  if(top<inset){
   top=box.top;
   left=box.right+gap+width<=innerWidth-inset?box.right+gap:box.left-gap-width;
  }
 }
 tooltip.style.left=clamp(left,inset,Math.max(inset,innerWidth-width-inset))+'px';
 tooltip.style.top=clamp(top,inset,Math.max(inset,innerHeight-height-inset))+'px';
}
function queuePassiveTooltipDismiss(){
 clearTimeout(passiveTooltipDismiss);
 passiveTooltipDismiss=setTimeout(hidePassiveTooltip,180);
}
function treeSelected(){
 return PASSIVE_NODES[treeView.selection]||PASSIVE_NODES[passiveStartId(state.passiveTree)];
}
function treeSelect(id,center=false){
 if(!Object.hasOwn(PASSIVE_NODES,id))return;
 treeView.selection=id;treeView.option='';
 if(center)treeView.center=id;
}
function treeSearchResults(){
 const query=treeView.query.trim().toLowerCase();
 if(!query)return '';
 const matches=Object.values(PASSIVE_NODES).filter(n=>{
  const hints=[n.name,...passiveNodeLines(n),n.description||''];
  if(n.kind==='mastery')hints.push(...n.effects.map(effect=>effect.text.join(' ')));
  return hints.some(text=>text.toLowerCase().includes(query));
 }).sort((a,b)=>Number(b.name.toLowerCase().includes(query))-Number(a.name.toLowerCase().includes(query))||
  Number(b.kind!=='small')-Number(a.kind!=='small')||a.name.localeCompare(b.name));
 return `<div class="treeResults" role="region" aria-label="Matching passives"><small>${matches.length} matches</small>${matches.slice(0,8).map(n=>
  `<button class="treeResult" type="button" data-action="tree-find" data-value="${n.id}"><strong>${escapeHTML(n.name)}</strong><small>${passiveKind[n.kind]} · ${PASSIVE_REGION[n.color]} side</small></button>`
 ).join('')}</div>`;
}
function treeDetails(){
 const tree=state.passiveTree, n=treeSelected(), allocated=tree.allocated.includes(n.id);
 const route=passiveRoute(n.id), choice=tree.masteries[n.id]||treeView.option;
 const descriptions=n.kind==='mastery'||n.kind==='start'?[]:passiveNodeLines(n);
 const action=n.kind==='start'?'':allocated?'Refund':'Allocate';
 const blocked=n.kind==='start'?'':allocated?passiveRefundProblem(n.id):passiveAllocateProblem(n.id,choice);
 const costInfo=n.kind==='start'?'':allocated?'Allocated':route.length===1?'1 Passive Skill Point':route.length+' Passive Skill Points along path';
 const info=n.kind==='start'?(n.id===passiveStartId(tree)?'Your allocated passives must connect to this class start.':'Select this class from the class menu before allocating passives.'):
  n.kind==='socket'?'Allocate this socket to equip a Jewel.':
  n.kind==='mastery'?(allocated?'Your selected Mastery effect.':'Allocate a connected passive to choose a Mastery effect.'):
  n.kind==='keystone'&&n.description?'This character simulates it as: '+n.description:'';
 const options=n.kind==='mastery'?n.effects.map(effect=>{
  const active=choice===effect.id;
  return `<button type="button" class="treeOption ${active?'selected':''}" data-action="tree-option" data-value="${effect.id}" aria-pressed="${active}" ${allocated?'disabled':''}>${effect.text.map(escapeHTML).join('<br>')}</button>`;
 }).join(''):'';
 const usedJewels=new Set(Object.values(tree.socketed));
 const jewelSelect=n.kind==='socket'&&allocated?`<div class="field"><label for="treeJewel">Socketed Jewel</label>
 <select id="treeJewel" data-tree-jewel><option value="">Empty</option>${tree.jewels.map(j=>{
  const [name,mods]=PASSIVE_JEWELS[j.base];
  return `<option value="${j.id}" ${tree.socketed[n.id]===j.id?'selected':''}>${name} · ${passiveDescriptions(mods).join(' · ')}${usedJewels.has(j.id)&&tree.socketed[n.id]!==j.id?' (socketed)':''}</option>`;
 }).join('')}</select>${tree.jewels.length?'':'<p class="summaryText">Jewels can drop from areas starting in Act IV.</p>'}</div>`:'';
 let projection='';
 if(action==='Allocate'&&!blocked&&n.kind!=='socket'){
  const next={...tree,allocated:[...tree.allocated,n.id],masteries:n.kind==='mastery'?{...tree.masteries,[n.id]:choice}:tree.masteries};
  const a=build(),b=build(state.gear,next);
  const format=n=>(n>=0?'+':'−')+fmt(Math.abs(n));
  projection=meter([['Effective DPS',format(b.dps-a.dps)],['Effective HP',format(b.ehp-a.ehp)]]);
 }
 const reference=n.kind==='notable'||n.kind==='keystone'||n.kind==='mastery'?ref('PoEDB',poeUrl(n.name)):'';
 return `<div class="treeDetailHeader"><span class="tag">${passiveKind[n.kind]}</span><h2>${escapeHTML(n.name)}</h2>${costInfo?'<small>'+costInfo+'</small>':''}</div>
 ${info?'<p class="treeCopy">'+escapeHTML(info)+'</p>':''}
 ${n.keystone==='precise'?'<p class="treeCopy">'+escapeHTML(preciseTechniqueStatus())+'</p>':''}
 ${descriptions.length?`<ul class="treeEffectList">${descriptions.map(text=>'<li>'+escapeHTML(text)+'</li>').join('')}</ul>`:''}
 ${options?`<div class="treeOptions">${options}</div>`:''}${jewelSelect}${projection}
 ${action?`<div class="treeDetailActions">${btn(action,allocated?'tree-refund':'tree-allocate',allocated?'warn':'primary',Boolean(blocked),n.id)}
 ${!allocated&&route.length>1?btn('Next Passive','tree-find','subtle',false,route[0]):''}</div>`:''}
 ${blocked?`<p class="treeCopy">${escapeHTML(blocked)}</p>`:''}
 ${reference?`<div class="treeReference">${reference}</div>`:''}`;
}
let treeArtApplied=false;
function treeArtReady(){return typeof TREE_IMAGES==='object'&&TREE_IMAGES.line}
// Each sheet's data URL goes into exactly one stylesheet rule, so a node
// sprite is a class reference and the browser never re-parses a multi-megabyte
// url() per element. Inline background-image here cost ~1.2s of style recalc
// for a screenful of nodes.
function applyTreeArt(){
 if(treeArtApplied||!treeArtReady())return;
 const style=document.createElement('style');
 style.id='treeSheetSprites';
 style.textContent=Object.entries(TREE_IMAGES)
  .map(([key,image])=>'.treeSheet-'+key+'{background-image:url("'+image+'")}').join('');
 document.head.appendChild(style);
 treeArtApplied=true;
}
function nodeArt(node,used,available){
 const art=PASSIVE_ART,lit=used||available;
 const plate=(rect,sheet,cls)=>{
  const [w,h]=art.sheetSize[sheet];
  return '<i class="'+cls+' treeSheet-'+sheet+'" style="width:'+rect[2]+'px;height:'+rect[3]+'px;background-size:'+w+'px '+h+'px;background-position:'+(-rect[0])+'px '+(-rect[1])+'px"></i>';
 };
 let icon=null,frame=null;
 switch(node.kind){
  case 'small':{
   const rect=art.coords[lit?'small':'smallOff'][node.sprite];
   if(!rect)return null;
   icon=plate(rect,lit?'skills':'skillsOff','nodeIcon');
   frame=plate(art.frame[lit?'PSSkillFrameActive':'PSSkillFrame'],'frame','nodeFrame');
   break;
  }
  case 'notable':{
   const rect=art.coords[lit?'notable':'notableOff'][node.sprite];
   if(!rect)return null;
   icon=plate(rect,lit?'skills':'skillsOff','nodeIcon');
   frame=plate(art.frame['NotableFrame'+(used?'Allocated':available?'CanAllocate':'Unallocated')],'frame','nodeFrame');
   break;
  }
  case 'keystone':{
   const rect=art.coords[lit?'keystone':'keystoneOff'][node.sprite];
   if(!rect)return null;
   icon=plate(rect,lit?'skills':'skillsOff','nodeIcon');
   frame=plate(art.frame['KeystoneFrame'+(used?'Allocated':available?'CanAllocate':'Unallocated')],'frame','nodeFrame');
   break;
  }
  case 'mastery':{
   if(used&&art.coords.mastery[node.sprite])icon=plate(art.coords.mastery[node.sprite],'mastery','nodeIcon');
   else if(art.coords.masteryOff[node.spriteOff])icon=plate(art.coords.masteryOff[node.spriteOff],'masteryOff','nodeIcon');
   else if(art.coords.mastery[node.sprite])icon=plate(art.coords.mastery[node.sprite],'mastery','nodeIcon');
   else return null;
   break;
  }
  case 'socket':
   icon=plate(art.jewel.JewelSocketActiveBlue,'jewel','nodeIcon');
   break;
  case 'start':{
   const rect=art.start['center'+node.classId];
   if(!rect)return null;
   icon=plate(rect,'groupBg','nodeIcon');
   break;
  }
  default:return null;
 }
 const box=(...rects)=>rects.filter(Boolean).reduce(([w,h],rect)=>[Math.max(w,rect[0]),Math.max(h,rect[1])],[0,0]);
 const sizes=[];
 if(icon)sizes.push(icon.match(/width:(\d+)px;height:(\d+)px/).slice(1,3).map(Number));
 if(frame)sizes.push(frame.match(/width:(\d+)px;height:(\d+)px/).slice(1,3).map(Number));
 const [w,h]=box(...sizes);
 return {html:(icon||'')+(frame||''),width:w,height:h};
}
function treeNodes(bounds){
 const tree=state.passiveTree, n=treeSelected(), route=passiveRoute(n.id);
 const onRoute=new Set(route), allocated=new Set(tree.allocated), root=passiveStartId(tree);
 const query=treeView.query.trim().toLowerCase();
 const art=treeArtReady();
 const overview=treeView.zoom<.15;
 return Object.values(PASSIVE_NODES).map(node=>{
  if(bounds&&(node.x<bounds.l||node.x>bounds.r||node.y<bounds.t||node.y>bounds.b))return '';
  const used=allocated.has(node.id)||node.id===root;
  const available=node.kind==='start'?false:node.links.some(id=>id===root||allocated.has(id));
  const match=query&&(node.name.toLowerCase().includes(query)||passiveNodeLines(node).some(s=>s.toLowerCase().includes(query)));
  const kind=passiveKind[node.kind], title=node.name+' · '+kind;
  if(overview)return '<button type="button" data-action="tree-node" data-value="'+node.id+'" class="treeNode node-'+node.kind+' hue-'+node.color+' '+(used?'is-allocated':available?'is-reachable':'')+' '+(onRoute.has(node.id)?'is-route':'')+' '+(node.id===n.id?'is-selected':'')+' '+(match?'is-match':'')+' '+(pobPreview.highlights.has(node.id)?'is-pob-match':'')+'" aria-label="'+escapeHTML(title)+(used?', allocated':'')+'" aria-pressed="'+(node.id===n.id)+'" style="left:'+node.x+'px;top:'+node.y+'px"></button>';
  const socketed=node.kind==='socket'&&tree.socketed[node.id];
  const label=node.kind==='start'||node.kind==='keystone'?node.name:'';
  const painted=art?nodeArt(node,used,available):null;
  const body=painted?painted.html+(socketed?'<i class="nodeSocketed" aria-hidden="true">♦</i>':''):
   '<span aria-hidden="true">'+(socketed?'♦':node.icon)+'</span>';
  const box=painted?'width:'+painted.width+'px;height:'+painted.height+'px;':'';
  return '<button type="button" data-action="tree-node" data-value="'+node.id+'" class="treeNode node-'+node.kind+' hue-'+node.color+' '+(used?'is-allocated':available?'is-reachable':'')+' '+(onRoute.has(node.id)?'is-route':'')+' '+(node.id===n.id?'is-selected':'')+' '+(match?'is-match':'')+' '+(pobPreview.highlights.has(node.id)?'is-pob-match':'')+'" aria-label="'+escapeHTML(title)+(used?', allocated':'')+'" aria-pressed="'+(node.id===n.id)+'" style="left:'+node.x+'px;top:'+node.y+'px;'+box+'">'+
   body+(label?'<small aria-hidden="true">'+escapeHTML(label)+'</small>':'')+'</button>';
 }).join('');
}
function treeArtDefs(){
 const art=PASSIVE_ART, [lw,lh]=art.sheetSize.line, [gw,gh]=art.sheetSize.groupBg;
 const symbol=(id,src,rect)=>'<symbol id="'+id+'" viewBox="'+rect[0]+' '+rect[1]+' '+rect[2]+' '+rect[3]+'"'+(src==='line'?' preserveAspectRatio="none"':'')+'><use href="#treeImg-'+src+'"/></symbol>';
 return '<defs>'+
  '<image id="treeImg-line" href="'+TREE_IMAGES.line+'" width="'+lw+'" height="'+lh+'"/>'+
  Object.entries(art.line).map(([key,rect])=>symbol('line-'+key,'line',rect)).join('')+
  '<image id="treeImg-groupBg" href="'+TREE_IMAGES.groupBg+'" width="'+gw+'" height="'+gh+'"/>'+
  Object.entries(art.groupBgKeys).map(([key,rect])=>symbol('bg-'+key,'groupBg',rect)).join('')+
  '</defs>';
}
function straightEdgeUse(edge,symbol){
 const [ax,ay,bx,by]=edge.p;
 const length=Math.hypot(bx-ax,by-ay);
 if(length<1)return '';
 const mx=(ax+bx)/2,my=(ay+by)/2,angle=Math.atan2(by-ay,bx-ax)*180/Math.PI;
 return '<use href="#'+symbol+'" x="'+(mx-length/2)+'" y="'+(my-8.5)+'" width="'+length+'" height="17" transform="rotate('+angle+' '+mx+' '+my+')"/>';
}
function edgePath(edge){
 if(edge.d)return '<path d="'+edge.d+'"/>';
 const [ax,ay,bx,by]=edge.p;
 return '<path d="M'+ax+' '+ay+' L'+bx+' '+by+'"/>';
}
function treeEdges(bounds){
 const tree=state.passiveTree, used=new Set([passiveStartId(tree),...tree.allocated]);
 const planned=new Set(passiveRoute(treeSelected().id));
 const groups={allocated:[],planned:[],idle:[]};
 for(const edge of PASSIVE_TREE.edges){
  if(!edgeInView(edge,bounds))continue;
  const active=used.has(edge.a)&&used.has(edge.b);
  const preview=(planned.has(edge.a)&&(used.has(edge.b)||planned.has(edge.b)))||(planned.has(edge.b)&&used.has(edge.a));
  groups[active?'allocated':preview?'planned':'idle'].push(edge);
 }
 if(treeView.zoom<.15){
  let flat='';
  for(const [kind,edges] of Object.entries(groups)){
   if(!edges.length)continue;
   flat+='<g class="edge-'+kind+'"><path d="'+edges.map(edge=>{const [ax,ay,bx,by]=edge.p;return 'M'+ax+' '+ay+'L'+bx+' '+by}).join('')+'"/></g>';
  }
  return flat;
 }
 const art=treeArtReady();
 const symbols={allocated:'line-Active',planned:'line-Intermediate',idle:'line-Normal'};
 let out='';
 for(const [kind,edges] of Object.entries(groups)){
  if(!edges.length)continue;
  out+='<g class="edge-'+kind+'">'+edges.map(edge=>{
   if(art&&edge.p&&!edge.d)return straightEdgeUse(edge,symbols[kind]);
   return edgePath(edge);
  }).join('')+'</g>';
 }
 return out;
}
function passiveScreen(){
 applyTreeArt();
 const tree=state.passiveTree, [questPoints]=passiveQuestTotals(), points=passivePoints();
 return `<header class="passiveHeader"><div><h1>Passive Skill Tree</h1><p>The official passive tree: ${Object.keys(PASSIVE_NODES).length.toLocaleString('en-US')} passives from the ${POE_PASSIVE_REFERENCE.share.version.replaceAll('_','.')} export. Allocate connected passives from your class start.</p></div>
 <div class="passiveCounts"><div><strong>${points}</strong><span>Skill points</span></div><div><strong>${refundBalance()}</strong><span>Refund points</span></div><div><strong>${fmt(amount('regret'))}</strong><span>Orbs of Regret</span></div></div></header>
 <section class="treePanel" aria-label="Character passive skills"><div class="treeToolbar">
 <div class="treeField"><label for="passiveClass">Class</label><select id="passiveClass" data-tree-class ${tree.allocated.length?'disabled':''} title="${tree.allocated.length?'Refund allocated passives to change class':'Choose your character class'}">${Object.entries(PASSIVE_CLASSES).map(([key,c])=>`<option value="${key}" ${key===tree.classId?'selected':''}>${c.name}</option>`).join('')}</select></div>
 <div class="treeField treeSearch"><label for="passiveSearch">Search passives</label><input type="search" id="passiveSearch" data-tree-search placeholder="Search by name or stat" value="${escapeHTML(treeView.query)}" autocomplete="off"><div id="treeResults">${treeSearchResults()}</div></div>
 <div class="treeZoom" aria-label="Tree view controls">
 ${btn('−','tree-zoom','small',false,'out','aria-label="Zoom out"')}${btn('+','tree-zoom','small',false,'in','aria-label="Zoom in"')}${btn('Fit','tree-zoom','small',false,'fit','aria-label="Fit whole tree"')}${btn('Class Start','tree-find','small',false,passiveStartId(tree))}${btn('Inspect PoB','pob-open','small')}
 </div></div>
 <div class="treeLayout"><div class="treeViewport" id="treeViewport" tabindex="0" aria-label="Passive skill tree graph">
 <div id="treeScale" class="treeScale" style="width:${PASSIVE_BOARD.width*treeView.zoom}px;height:${PASSIVE_BOARD.height*treeView.zoom}px">
 <div id="treeBoard" class="treeBoard${treeView.zoom<.15?' is-overview':''}" style="width:${PASSIVE_BOARD.width}px;height:${PASSIVE_BOARD.height}px;transform:scale(${treeView.zoom})">
 <svg id="treeEdges" aria-hidden="true" width="${PASSIVE_BOARD.width}" height="${PASSIVE_BOARD.height}" viewBox="0 0 ${PASSIVE_BOARD.width} ${PASSIVE_BOARD.height}">${treeArtReady()?treeArtDefs():''}<g id="treeGroupBgs"></g><g id="treeEdgeLayers"></g></svg><div id="treeNodes"></div></div></div></div>
 <aside class="treeDetails" id="treeDetails" aria-label="Selected passive">${treeDetails()}</aside></div>
 <footer class="treeFooter"><div class="treeLegend"><span><i></i> Allocated</span><span><i></i> Available</span><span><i></i> Unallocated</span>${pobPreview.highlights.size?`<span class="pobLegend"><i></i> PoB matches</span>${btn('Clear Highlights','pob-clear','small subtle')}`:''}</div><small>${tree.allocated.length} allocated · ${questPoints} from quests · ${tree.jewels.length} jewels</small></footer></section>
 <p class="treeSources">Levels and act completions award points. Refunds use quest refund points first, then Orbs of Regret. Layout, names, and modifier text use the ${ref('GGG passive tree export','https://github.com/grindinggear/skilltree-export')}; node positions follow the ${ref('Path of Building','https://github.com/PathOfBuildingCommunity/PathOfBuilding/blob/dev/src/Classes/PassiveTree.lua')} orbit layout. Effects this build does not simulate are shown but do not change your character. ${ref('Path of Building share format','https://github.com/PathOfBuildingCommunity/PathOfBuilding/blob/dev/src/Classes/PassiveSpec.lua')}.</p>`;
}
function treeRememberScroll(){
 const viewport=$('#treeViewport');
 if(viewport)treeView.scroll={left:viewport.scrollLeft,top:viewport.scrollTop};
}
function treeCenter(id){
 const viewport=$('#treeViewport'),n=PASSIVE_NODES[id];
 if(!viewport||!n)return;
 const z=treeView.zoom;
 viewport.scrollLeft=$('#treeScale').offsetLeft+n.x*z-viewport.clientWidth/2;
 viewport.scrollTop=n.y*z-viewport.clientHeight/2;
 treeRememberScroll();
}
function treeBackground(){
 const viewport=$('#treeViewport');
 if(!viewport)return;
 const levels=PASSIVE_ART.bgLevels;
 if(!levels)return;
 const entry=levels.find(level=>treeView.zoom<=level.zoom)||levels[levels.length-1];
 const image=TREE_IMAGES['bg-'+levels.indexOf(entry)];
 if(!image)return;
 viewport.style.backgroundImage='url("'+image+'")';
 // Pattern sizes are board units; multiplied by the board's current scale
 // each tile covers the same screen area the official page gives it.
 viewport.style.backgroundSize=entry.size*treeView.zoom+'px '+entry.size*treeView.zoom+'px';
}
function treeZoom(mode,anchor){
 hidePassiveTooltip();
 const viewport=$('#treeViewport');
 if(!viewport)return;
 const old=treeView.zoom;
 const zoom=mode==='fit'?Math.min(viewport.clientWidth/PASSIVE_BOARD.width,viewport.clientHeight/PASSIVE_BOARD.height)*.98:
  typeof mode==='number'?mode:  old*(mode==='in'?1.25:.8);
 treeView.zoom=clamp(zoom,.03,1.5);
 const x=anchor?.x??viewport.clientWidth/2,y=anchor?.y??viewport.clientHeight/2;
 const scale=$('#treeScale');
 const left=(viewport.scrollLeft+x-scale.offsetLeft)*treeView.zoom/old-x,top=(viewport.scrollTop+y)*treeView.zoom/old-y;
 scale.style.width=PASSIVE_BOARD.width*treeView.zoom+'px';scale.style.height=PASSIVE_BOARD.height*treeView.zoom+'px';
 const board=$('#treeBoard');
 board.style.transform='scale('+treeView.zoom+')';
 board.classList.toggle('is-overview',treeView.zoom<.15);
 treeBackground();
 viewport.scrollLeft=mode==='fit'?0:left+scale.offsetLeft;viewport.scrollTop=mode==='fit'?0:top;
 treeRememberScroll();treePaint(treeVisibleBounds());
}
function refreshTreeSelection(){
 hidePassiveTooltip();
 if(treeView.center){treeCenter(treeView.center);treeView.center=null;}
 treePaint(treeVisibleBounds());
 $('#treeDetails').innerHTML=treeDetails();
}
function setupTreeView(){
 const viewport=$('#treeViewport');
 if(!viewport)return;
 if(treeView.center){treeCenter(treeView.center);treeView.center=null;}
 else if(treeView.scroll){viewport.scrollLeft=treeView.scroll.left;viewport.scrollTop=treeView.scroll.top;}
 else treeCenter(passiveStartId(state.passiveTree));
 treeBackground();
 treePaint(treeVisibleBounds());
 viewport.addEventListener('scroll',()=>{
  treeRememberScroll();
  treeSchedulePaint();
  if(passiveTooltipAnchor&&!passiveTooltipAnchor.matches(':focus-visible'))hidePassiveTooltip();
 },{passive:true});
 viewport.addEventListener('pointerover',event=>{
  if(event.pointerType==='touch')return;
  const node=event.target.closest(passiveNodeSelector);
  if(node&&!node.contains(event.relatedTarget))showPassiveTooltip(node);
 });
 viewport.addEventListener('pointerout',event=>{
  if(event.pointerType==='touch')return;
  const node=event.target.closest(passiveNodeSelector);
  if(node&&node===passiveTooltipAnchor&&!node.contains(event.relatedTarget)&&!node.matches(':focus-visible'))queuePassiveTooltipDismiss();
 });
 viewport.addEventListener('focusin',event=>{
  if(event.target.matches(passiveNodeSelector)&&event.target.matches(':focus-visible'))showPassiveTooltip(event.target);
 });
 viewport.addEventListener('focusout',event=>{
  if(event.target===passiveTooltipAnchor)hidePassiveTooltip();
 });
 viewport.addEventListener('wheel',event=>{
  event.preventDefault();
  const factor=clamp(Math.exp(-event.deltaY*(event.deltaMode===1?.05:.0015)),.6,1.5);
  const bounds=viewport.getBoundingClientRect();
  treeZoom(treeView.zoom*factor,{x:event.clientX-bounds.left,y:event.clientY-bounds.top});
 },{passive:false});
 viewport.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch'||event.button!==0||event.target.closest('button')||event.offsetX>viewport.clientWidth&&event.target===viewport)return;
  hidePassiveTooltip();
  const at=[event.clientX+viewport.scrollLeft,event.clientY+viewport.scrollTop];
  viewport.setPointerCapture(event.pointerId);viewport.classList.add('is-panning');
  const move=e=>{viewport.scrollLeft=at[0]-e.clientX;viewport.scrollTop=at[1]-e.clientY;};
  const end=()=>{
   viewport.classList.remove('is-panning');viewport.removeEventListener('pointermove',move);treeRememberScroll();
  };
  viewport.addEventListener('pointermove',move);
  viewport.addEventListener('lostpointercapture',end,{once:true});
 });
}
