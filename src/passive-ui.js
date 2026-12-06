const treeView={selection:'',option:'',zoom:.5,query:'',scroll:null,center:null};
const TREE_CULL_PAD=400;
const treeGraphNodes=Object.values(PASSIVE_NODES);
let treeScene=null,treeCull=null,treeRaf=0;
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
const treeNodeInView=(n,b)=>n.x>=b.l&&n.x<=b.r&&n.y>=b.t&&n.y<=b.b;
const treeGroupInView=(g,b)=>g.x<=b.r&&g.x+g.w>=b.l&&g.y<=b.b&&g.y+g.h>=b.t;
function treeBoundsChanged(previous,bounds){
 return !previous||Math.abs(bounds.l-previous.l)>=120||Math.abs(bounds.t-previous.t)>=120||
  Math.abs(bounds.r-previous.r)>=120||Math.abs(bounds.b-previous.b)>=120;
}
function treeLayer(element,items,inView,markup,onRemove){
 element.replaceChildren();
 return {element,items,inView,markup,onRemove,mounted:new Map()};
}
// Keep overlapping elements in place, including their focus and paint order.
function updateTreeLayer({element,items,inView,markup,onRemove,mounted},bounds){
 if(bounds){
  for(const [item,child] of mounted){
   if(inView(item,bounds))continue;
   onRemove?.(child);
   child.remove();
   mounted.delete(item);
  }
 }
 let next=element.firstElementChild;
 let html='',pending=[];
 const insert=()=>{
  if(!pending.length)return;
  const previous=next?next.previousElementSibling:element.lastElementChild;
  if(next)next.insertAdjacentHTML('beforebegin',html);
  else element.insertAdjacentHTML('beforeend',html);
  let child=previous?previous.nextElementSibling:element.firstElementChild;
  for(const item of pending){
   mounted.set(item,child);
   child=child.nextElementSibling;
  }
  html='';pending=[];
 };
 for(const item of items){
  if(bounds&&!inView(item,bounds))continue;
  if(mounted.has(item)){
   insert();
   next=next.nextElementSibling;
  }else{
   const entry=markup(item);
   if(entry){html+=entry;pending.push(item);}
  }
 }
 insert();
}
function updateTreeQuery(scene,query,matches){
 if(scene.style.query===query)return;
 scene.style.query=query;
 for(const [node,button] of scene.nodeLayer.mounted)button.classList.toggle('is-match',matches(node,query));
}
function updateTreeViewport(bounds){
 treeCull=bounds;
 for(const layer of treeScene.layers)updateTreeLayer(layer,bounds);
}
function treePaint(bounds){
 const nodes=$('#treeNodes');
 if(!nodes)return;
 const focused=nodes.contains(document.activeElement)?document.activeElement.dataset.value:null;
 if(nodes.contains(passiveTooltipAnchor))hidePassiveTooltip();
 treeScene=createTreeScene(nodes);
 updateTreeViewport(bounds);
 if(focused)nodes.querySelector('[data-value="'+focused+'"]')?.focus({preventScroll:true});
}
function refreshTreeViewport(){
 const b=treeVisibleBounds();
 if(b&&treeBoundsChanged(treeCull,b))updateTreeViewport(b);
}
function treeSchedulePaint(viewport){
 if(treeRaf)return;
 treeRaf=requestAnimationFrame(()=>{
  treeRaf=0;
  if(viewport.isConnected)refreshTreeViewport();
 });
}
function refreshTreeCounters(){
 const tree=state.passiveTree,[questPoints]=passiveQuestTotals(),points=passivePoints();
 const counts=$('.passiveCounts');
 if(counts)counts.innerHTML=`<div><strong>${points}</strong><span>Skill points</span></div><div><strong>${refundBalance()}</strong><span>Refund points</span></div><div><strong>${fmt(amount('regret'))}</strong><span>Orbs of Regret</span></div>`;
 const footer=$('.treeFooter small');
 if(footer)footer.innerHTML=`${tree.allocated.length} allocated · ${questPoints} from quests · ${tree.jewels.length} jewels`;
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
// One entry per official stat line, with a small mark on every line the character model
// does not read yet. The generator stores textFlags as a 0/1 string aligned with the
// lines, so the honest answer to "does this stat do anything?" sits on the line itself
// instead of only in the node's badge.
function passiveFlaggedLines(text,flags){
 return text.map((line,index)=>
  flags&&flags.length===text.length&&flags[index]==='0'
   ?'<li class="treeLineOff"><span class="treeLineMark" aria-hidden="true">\u2715</span>'+escapeHTML(line)+'</li>'
   :'<li>'+escapeHTML(line)+'</li>').join('');
}
function passiveTooltipItems(node){
 const tree=state.passiveTree;
 if(node.kind==='mastery'){
  const chosen=passiveMasteryEffect(node,tree.masteries[node.id]);
  if(chosen)return passiveFlaggedLines(chosen.text,chosen.textFlags);
 }else if(node.kind!=='start'&&node.kind!=='socket'&&node.text.length)
  return passiveFlaggedLines(node.text,node.textFlags);
 return passiveTooltipLines(node).map(line=>'<li>'+escapeHTML(line)+'</li>').join('');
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
 const tooltip=$('#passiveTooltip'),note=passiveNote(node);
 tooltip.innerHTML=`<div class="passiveTooltipKind">${passiveKind[node.kind]}</div><strong>${escapeHTML(node.name)}</strong>
  <ul>${passiveTooltipItems(node)}</ul>
  ${note?'<p class="treeNote">'+escapeHTML(note)+'</p>':''}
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
 const note=passiveNote(n,tree);
 const action=n.kind==='start'?'':allocated?'Refund':'Allocate';
 const blocked=n.kind==='start'?'':allocated?passiveRefundProblem(n.id):passiveAllocateProblem(n.id,choice);
 const costInfo=n.kind==='start'?'':allocated?'Allocated':route.length===1?'1 Passive Skill Point':route.length+' Passive Skill Points along path';
 const info=n.kind==='start'?(n.id===passiveStartId(tree)?'Your allocated passives must connect to this class start.':'Select this class from the class menu before allocating passives.'):
  n.kind==='socket'?'Allocate this socket to equip a Jewel.':
  n.kind==='mastery'?(allocated?'Your selected Mastery effect.':'Allocate a connected passive to choose a Mastery effect.'):
  n.kind==='keystone'&&n.description?'This character simulates it as: '+n.description:'';
 const options=n.kind==='mastery'?n.effects.map(effect=>{
  const active=choice===effect.id;
  return `<button type="button" class="treeOption ${active?'selected':''}" data-action="tree-option" data-value="${effect.id}" aria-pressed="${active}" ${allocated?'disabled':''}>${effect.text.map((line,index)=>(effect.textFlags&&effect.textFlags[index]==='0'
  ?'<span class="treeLineMark" aria-hidden="true">\u2715</span>':'')+escapeHTML(line)).join('<br>')}</button>`;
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
 ${descriptions.length?`<ul class="treeEffectList">${n.text.length&&n.textFlags?passiveFlaggedLines(n.text,n.textFlags):descriptions.map(text=>'<li>'+escapeHTML(text)+'</li>').join('')}</ul>`:''}
 ${options?`<div class="treeOptions">${options}</div>`:''}${jewelSelect}${projection}
 ${note?`<p class="treeNote">${escapeHTML(note)}</p>`:''}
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
function passiveNodeMatches(node,query,tree){
 return Boolean(query)&&(node.name.toLowerCase().includes(query)||passiveNodeLines(node,tree).some(line=>line.toLowerCase().includes(query)));
}
function treeNodeMarkup(node,{tree,selected,usedNodes,onRoute,query,art,overview}){
 const used=usedNodes.has(node.id);
 const available=node.kind!=='start'&&node.links.some(id=>usedNodes.has(id));
 const match=passiveNodeMatches(node,query,tree);
 const sim=PASSIVE_SIM[node.id];
 const title=node.name+' · '+passiveKind[node.kind]+(sim==='none'?' · not simulated':sim==='partial'?' · partly simulated':'');
 const socketed=node.kind==='socket'&&tree.socketed[node.id];
 const label=node.kind==='start'||node.kind==='keystone'?node.name:'';
 const painted=!overview&&art?nodeArt(node,used,available):null;
 const body=overview?'':painted?painted.html+(socketed?'<i class="nodeSocketed" aria-hidden="true">♦</i>':''):
  '<span aria-hidden="true">'+(socketed?'♦':node.icon)+'</span>';
 const box=painted?'width:'+painted.width+'px;height:'+painted.height+'px;':'';
 return '<button type="button" data-action="tree-node" data-value="'+node.id+'" class="treeNode node-'+node.kind+' hue-'+node.color+' '+(used?'is-allocated':available?'is-reachable':'')+' '+(onRoute.has(node.id)?'is-route':'')+' '+(node.id===selected?'is-selected':'')+' '+(match?'is-match':'')+' '+(sim==='none'?'is-unimplemented':sim==='partial'?'is-partial':'')+' '+(pobPreview.highlights.has(node.id)?'is-pob-match':'')+'" aria-label="'+escapeHTML(title)+(used?', allocated':'')+'" aria-pressed="'+(node.id===selected)+'" style="left:'+node.x+'px;top:'+node.y+'px;'+box+'">'+
  body+(!overview&&label?'<small aria-hidden="true">'+escapeHTML(label)+'</small>':'')+'</button>';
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
function createTreeScene(nodes){
 const tree=state.passiveTree, selected=treeSelected().id;
 const usedNodes=new Set([passiveStartId(tree),...tree.allocated]), onRoute=new Set(passiveRoute(selected));
 const art=treeArtReady(), overview=treeView.zoom<.15;
 const style={tree,selected,usedNodes,onRoute,query:treeView.query.trim().toLowerCase(),art,overview};
 const nodeLayer=treeLayer(nodes,treeGraphNodes,treeNodeInView,n=>treeNodeMarkup(n,style),child=>{
  if(child===passiveTooltipAnchor)hidePassiveTooltip();
 });
 const layers=[
  nodeLayer,
  treeBackgroundLayer($('#treeGroupBgs'),art?PASSIVE_ART.groupBgs:[],'bg-'),
  ...treeEdgeLayers($('#treeEdgeLayers'),PASSIVE_TREE.edges,style,'line-')
 ];
 return {layers,nodeLayer,style};
}
function treeBackgroundLayer(element,backgrounds,prefix){
 return treeLayer(element,backgrounds,treeGroupInView,
  g=>{
   const use='<use href="#'+prefix+g.i+'"';
   if(!g.half)return use+' x="'+g.x+'" y="'+g.y+'" width="'+g.w+'" height="'+g.h+'"/>';
   // GGG marks these sprites as half images: the official tree draws the sprite
   // above the group centre and a rotated copy below it, making a full circle.
   const half=g.w/2,cx=g.x+g.w/2,cy=g.y+g.h/2;
   const top=use+' x="'+g.x+'" y="'+(cy-half)+'" width="'+g.w+'" height="'+half+'"/>';
   const bottom=top.replace('/>',' transform="rotate(180 '+cx+' '+cy+')"/>');
   return '<g>'+top+bottom+'</g>';
  });
}
function treeEdgeLayers(element,connections,{usedNodes,onRoute,art,overview},prefix){
 const groups={allocated:[],planned:[],idle:[]};
 for(const edge of connections){
  const active=usedNodes.has(edge.a)&&usedNodes.has(edge.b);
  const preview=(onRoute.has(edge.a)&&(usedNodes.has(edge.b)||onRoute.has(edge.b)))||(onRoute.has(edge.b)&&usedNodes.has(edge.a));
  groups[active?'allocated':preview?'planned':'idle'].push(edge);
 }
 element.replaceChildren();
 const layers=[];
 const symbols={allocated:prefix+'Active',planned:prefix+'Intermediate',idle:prefix+'Normal'};
 for(const [kind,edges] of Object.entries(groups)){
  if(!edges.length)continue;
  const group=document.createElementNS(element.namespaceURI,'g');
  group.setAttribute('class','edge-'+kind);
  element.append(group);
  if(overview){
   group.innerHTML='<path d="'+edges.map(({p:[ax,ay,bx,by]})=>'M'+ax+' '+ay+'L'+bx+' '+by).join('')+'"/>';
  }else{
   layers.push(treeLayer(group,edges,edgeInView,edge=>art&&!edge.d?straightEdgeUse(edge,symbols[kind]):edgePath(edge)));
  }
 }
 return layers;
}
function passiveScreen(){
 applyTreeArt();
 const tree=state.passiveTree, [questPoints]=passiveQuestTotals(), points=passivePoints();
 return `<header class="passiveHeader"><div><h1>Passive Skill Tree</h1><p>The official passive tree: ${Object.keys(PASSIVE_NODES).length.toLocaleString('en-US')} passives from the ${POE_PASSIVE_REFERENCE.share.version.replaceAll('_','.')} export. Allocate connected passives from your class start.</p></div>
 <div class="passiveCounts"><div><strong>${points}</strong><span>Skill points</span></div><div><strong>${refundBalance()}</strong><span>Refund points</span></div><div><strong>${fmt(amount('regret'))}</strong><span>Orbs of Regret</span></div></div></header>
 <section class="treePanel" aria-label="Character passive skills"><div class="treeToolbar">
 <span class="tag">${PASSIVE_CLASSES[tree.classId].name}</span>
 <div class="treeField treeSearch"><label for="passiveSearch">Search passives</label><input type="search" id="passiveSearch" data-tree-search placeholder="Search by name or stat" value="${escapeHTML(treeView.query)}" autocomplete="off"><div id="treeResults">${treeSearchResults()}</div></div>
 <div class="treeZoom" aria-label="Tree view controls">
 ${btn('−','tree-zoom','small',false,'out','aria-label="Zoom out"')}${btn('+','tree-zoom','small',false,'in','aria-label="Zoom in"')}${btn('Fit','tree-zoom','small',false,'fit','aria-label="Fit whole tree"')}${btn('Class Start','tree-find','small',false,passiveStartId(tree))}${btn('Inspect PoB','pob-open','small')}
 </div></div>
 <div class="treeLayout"><div class="treeViewport" id="treeViewport" tabindex="0" aria-label="Passive skill tree graph">
 <div id="treeScale" class="treeScale" style="width:${PASSIVE_BOARD.width*treeView.zoom}px;height:${PASSIVE_BOARD.height*treeView.zoom}px">
 <div id="treeBoard" class="treeBoard${treeView.zoom<.15?' is-overview':''}" style="width:${PASSIVE_BOARD.width}px;height:${PASSIVE_BOARD.height}px;transform:scale(${treeView.zoom})">
 <svg id="treeEdges" aria-hidden="true" width="${PASSIVE_BOARD.width}" height="${PASSIVE_BOARD.height}" viewBox="0 0 ${PASSIVE_BOARD.width} ${PASSIVE_BOARD.height}">${treeArtReady()?treeArtDefs():''}<g id="treeGroupBgs"></g><g id="treeEdgeLayers"></g></svg><div id="treeNodes"></div></div></div></div>
 <aside class="treeDetails" id="treeDetails" aria-label="Selected passive">${treeDetails()}</aside></div>
 <footer class="treeFooter"><div class="treeLegend"><span><i></i> Allocated</span><span><i></i> Available</span><span><i></i> Unallocated</span><span class="legendUnimplemented"><i></i> Not simulated</span><span class="legendPartial"><i></i> Partly simulated</span>${pobPreview.highlights.size?`<span class="pobLegend"><i></i> PoB matches</span>${btn('Clear Highlights','pob-clear','small subtle')}`:''}</div><small>${tree.allocated.length} allocated · ${questPoints} from quests · ${tree.jewels.length} jewels</small></footer></section>
 <p class="treeSources">Levels and act completions award points. Refunds use quest refund points first, then Orbs of Regret. Layout, names, and modifier text use the ${ref('GGG passive tree export','https://github.com/grindinggear/skilltree-export')}; node positions follow the ${ref('Path of Building','https://github.com/PathOfBuildingCommunity/PathOfBuilding/blob/dev/src/Classes/PassiveTree.lua')} orbit layout. Every passive this build does not simulate carries a red dot and says so in its tooltip; the rest of its modifiers are shown for fidelity. ${ref('Path of Building share format','https://github.com/PathOfBuildingCommunity/PathOfBuilding/blob/dev/src/Classes/PassiveSpec.lua')}.</p>`;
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
 if(!levels||!treeArtReady())return;
 const entry=levels.find(level=>treeView.zoom<=level.zoom)||levels[levels.length-1];
 const key='bg-'+levels.indexOf(entry);
 if(!TREE_IMAGES[key])return;
 if(viewport.dataset.background!==key){
  viewport.style.backgroundImage='url("'+TREE_IMAGES[key]+'")';
  viewport.dataset.background=key;
 }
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
 if(treeView.zoom===old&&mode!=='fit')return;
 const x=anchor?.x??viewport.clientWidth/2,y=anchor?.y??viewport.clientHeight/2;
 const scale=$('#treeScale');
 const left=(viewport.scrollLeft+x-scale.offsetLeft)*treeView.zoom/old-x,top=(viewport.scrollTop+y)*treeView.zoom/old-y;
 scale.style.width=PASSIVE_BOARD.width*treeView.zoom+'px';scale.style.height=PASSIVE_BOARD.height*treeView.zoom+'px';
 const board=$('#treeBoard');
 board.style.transform='scale('+treeView.zoom+')';
 board.classList.toggle('is-overview',treeView.zoom<.15);
 treeBackground();
 viewport.scrollLeft=mode==='fit'?0:left+scale.offsetLeft;viewport.scrollTop=mode==='fit'?0:top;
 treeRememberScroll();
 if(treeScene.style.overview!==(treeView.zoom<.15))treePaint(treeVisibleBounds());
 else refreshTreeViewport();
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
 cancelAnimationFrame(treeRaf);
 treeRaf=0;
 if(treeView.center){treeCenter(treeView.center);treeView.center=null;}
 else if(treeView.scroll){viewport.scrollLeft=treeView.scroll.left;viewport.scrollTop=treeView.scroll.top;}
 else treeCenter(passiveStartId(state.passiveTree));
 treeBackground();
 treePaint(treeVisibleBounds());
 viewport.addEventListener('scroll',()=>{
  treeRememberScroll();
  treeSchedulePaint(viewport);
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
 let wheelFrame=0,wheelFactor=1,wheelX,wheelY;
 viewport.addEventListener('wheel',event=>{
  event.preventDefault();
  wheelFactor*=clamp(Math.exp(-event.deltaY*(event.deltaMode===1?.05:.0015)),.6,1.5);
  wheelX=event.clientX;wheelY=event.clientY;
  if(wheelFrame)return;
  wheelFrame=requestAnimationFrame(()=>{
   wheelFrame=0;
   const factor=wheelFactor;
   wheelFactor=1;
   if(!viewport.isConnected)return;
   const bounds=viewport.getBoundingClientRect();
   treeZoom(treeView.zoom*factor,{x:wheelX-bounds.left,y:wheelY-bounds.top});
  });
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
