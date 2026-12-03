// The Atlas screen paints the official Atlas tree from the GGG atlastree export,
// mirroring how passive-ui.js paints the passive tree: one scaled board, a
// viewport that scrolls, sprites cut out of the shared sheets, and only the
// nodes inside the viewport in the DOM.
const atlasView={selection:'',zoom:.5,query:'',scroll:null,center:null};
const ATLAS_CULL_PAD=340;
let atlasCull=null,atlasRaf=0;
let atlasTooltipAnchor=null,atlasTooltipDismiss;
const atlasNodeSelector='[data-action="atlas-node"]';
function atlasVisibleBounds(){
 const viewport=$('#atlasViewport'),scale=$('#atlasScale');
 if(!viewport||!scale)return null;
 const z=atlasView.zoom,sx=scale.offsetLeft;
 return {l:(viewport.scrollLeft-sx)/z-ATLAS_CULL_PAD,t:viewport.scrollTop/z-ATLAS_CULL_PAD,
  r:(viewport.scrollLeft+viewport.clientWidth-sx)/z+ATLAS_CULL_PAD,b:(viewport.scrollTop+viewport.clientHeight)/z+ATLAS_CULL_PAD};
}
function atlasPaint(bounds){
 atlasCull=bounds||{l:-1e9,t:-1e9,r:1e9,b:1e9};
 const nodes=$('#atlasNodes');
 if(!nodes)return;
 const focus=document.activeElement,focusId=focus&&focus.dataset?focus.dataset.value:null;
 nodes.innerHTML=atlasNodeButtons(atlasCull);
 const backgrounds=$('#atlasGroupBgs');
 if(backgrounds)backgrounds.innerHTML=atlasArtReady()?ATLAS_ART.groupBgs
  .filter(g=>g.x<=atlasCull.r&&g.x+g.w>=atlasCull.l&&g.y<=atlasCull.b&&g.y+g.h>=atlasCull.t)
  .map(g=>'<use href="#atlas-bg-'+g.i+'" x="'+g.x+'" y="'+g.y+'" width="'+g.w+'" height="'+g.h+'"/>').join(''):'';
 const layers=$('#atlasEdgeLayers');
 if(layers)layers.innerHTML=atlasEdges(atlasCull);
 if(focusId){const el=nodes.querySelector('[data-value="'+focusId+'"]');if(el)el.focus({preventScroll:true});}
}
function atlasSchedulePaint(){
 if(atlasRaf)return;
 atlasRaf=setTimeout(()=>{
  atlasRaf=0;
  const b=atlasVisibleBounds();
  if(!b)return;
  if(atlasCull&&Math.abs(b.l-atlasCull.l)<64&&Math.abs(b.t-atlasCull.t)<64&&Math.abs(b.r-atlasCull.r)<64&&Math.abs(b.b-atlasCull.b)<64)return;
  atlasPaint(b);
 },80);
}
function atlasCountBoxes(){
 return `<div><strong>${atlasPoints()}</strong><span>Atlas points</span></div><div><strong>${state.atlas.allocated.length}</strong><span>Allocated</span></div><div><strong>${fmt(amount('unmake'))}</strong><span>Orbs of Unmaking</span></div>`;
}
function atlasFootnote(){
 return `${state.atlas.allocated.length} allocated · ${atlasPointBudget()} of ${ATLAS_TREE.points} points earned · ${ATLAS_ALLOCATABLE} allocatable passives`;
}
function refreshAtlasCounters(){
 const counts=$('#atlasCounts');
 if(counts)counts.innerHTML=atlasCountBoxes();
 const footer=$('#atlasFooter small');
 if(footer)footer.innerHTML=atlasFootnote();
}
function atlasTooltipLines(node){
 if(node.kind==='start')return ['The centre of the Atlas. Every allocated Atlas passive must connect to it.'];
 return atlasNodeLines(node);
}
function hideAtlasTooltip(){
 clearTimeout(atlasTooltipDismiss);
 if(!atlasTooltipAnchor)return;
 atlasTooltipAnchor.removeAttribute('aria-describedby');
 atlasTooltipAnchor=null;
 $('#atlasTooltip').hidden=true;
}
function showAtlasTooltip(anchor){
 const node=anchor&&ATLAS_NODES[anchor.dataset.value];
 if(!node)return;
 hideAtlasTooltip();
 const tooltip=$('#atlasTooltip'),note=atlasNote(node);
 tooltip.innerHTML=`<div class="passiveTooltipKind">${ATLAS_KIND[node.kind]}</div><strong>${escapeHTML(node.name)}</strong>
  <ul>${atlasTooltipLines(node).map(line=>'<li>'+escapeHTML(line)+'</li>').join('')}</ul>
  ${node.flavour?'<p class="treeFlavour">'+escapeHTML(node.flavour)+'</p>':''}
  ${note?'<p class="treeNote">'+escapeHTML(note)+'</p>':''}`;
 tooltip.hidden=false;
 atlasTooltipAnchor=anchor;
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
function queueAtlasTooltipDismiss(){
 clearTimeout(atlasTooltipDismiss);
 atlasTooltipDismiss=setTimeout(hideAtlasTooltip,180);
}
function atlasSelected(){
 return ATLAS_NODES[atlasView.selection]||ATLAS_NODES[ATLAS_START];
}
function atlasSelect(id,center=false){
 if(!Object.hasOwn(ATLAS_NODES,id))return;
 atlasView.selection=id;
 if(center)atlasView.center=id;
}
function atlasSearchResults(){
 const query=atlasView.query.trim().toLowerCase();
 if(!query)return '';
 const matches=Object.values(ATLAS_NODES).filter(n=>{
  const hints=[n.name,...atlasNodeLines(n),n.reminder||'',n.flavour||''];
  return hints.some(text=>text.toLowerCase().includes(query));
 }).sort((a,b)=>Number(b.name.toLowerCase().includes(query))-Number(a.name.toLowerCase().includes(query))||
  Number(b.kind==='notable'||b.kind==='keystone')-Number(a.kind==='notable'||a.kind==='keystone')||a.name.localeCompare(b.name));
 return `<div class="treeResults" role="region" aria-label="Matching Atlas passives"><small>${matches.length} matches</small>${matches.slice(0,8).map(n=>
  `<button class="treeResult" type="button" data-action="atlas-find" data-value="${n.id}"><strong>${escapeHTML(n.name)}</strong><small>${ATLAS_KIND[n.kind]}${ATLAS_SIM[n.id]==='full'?'':ATLAS_SIM[n.id]==='partial'?' · partly simulated':' · not simulated'}</small></button>`
 ).join('')}</div>`;
}
function atlasDetails(){
 const tree=state.atlas,n=atlasSelected(),allocated=tree.allocated.includes(n.id);
 const route=atlasRoute(n.id);
 const lines=n.kind==='start'?[]:atlasNodeLines(n);
 const applied=Object.keys(n.stats).length?atlasDescriptions(n.stats):[];
 const note=atlasNote(n);
 const action=n.kind==='start'?'':allocated?'Refund':'Allocate';
 const blocked=n.kind==='start'?'':allocated?atlasRefundProblem(n.id):atlasAllocateProblem(n.id);
 const costInfo=n.kind==='start'?'':allocated?'Allocated':route.length===1?'1 Atlas Point':route.length+' Atlas Points along path';
 const info=n.kind==='start'?'Your allocated Atlas passives must connect to this node.':
  n.kind==='gateway'?(n.reminder||''):
  n.kind==='mastery'?'The official Atlas export lists no Mastery effects, so this build cannot allocate or simulate Masteries.':
  applied.length?'Applied by this build: '+applied.join(' · '):'Allocated, but this build does not simulate any of its modifiers yet.';
 return `<div class="treeDetailHeader"><span class="tag">${ATLAS_KIND[n.kind]}</span><h2>${escapeHTML(n.name)}</h2>${costInfo?'<small>'+costInfo+'</small>':''}</div>
 ${info?'<p class="treeCopy">'+escapeHTML(info)+'</p>':''}
 ${lines.length?`<ul class="treeEffectList">${lines.map(text=>'<li>'+escapeHTML(text)+'</li>').join('')}</ul>`:''}
 ${n.flavour?`<p class="treeFlavour">${escapeHTML(n.flavour)}</p>`:''}
 ${note?`<p class="treeNote">${escapeHTML(note)}</p>`:''}
 ${action?`<div class="treeDetailActions">${btn(action,allocated?'atlas-refund':'atlas-allocate',allocated?'warn':'primary',Boolean(blocked),n.id)}
 ${!allocated&&route.length>1?btn('Next Node','atlas-find','subtle',false,route[0]):''}</div>`:''}
 ${blocked?`<p class="treeCopy">${escapeHTML(blocked)}</p>`:''}
 ${n.kind==='notable'||n.kind==='keystone'?`<div class="treeReference">${ref('PoEDB',poeUrl(n.name))}</div>`:''}`;
}
let atlasArtApplied=false;
function atlasArtReady(){return typeof TREE_IMAGES==='object'&&TREE_IMAGES.atlasLine}
// Like the passive tree, each sheet's data URL appears in exactly one stylesheet
// rule so a node sprite is a class reference, never a multi-megabyte inline url().
function applyAtlasArt(){
 if(atlasArtApplied||!atlasArtReady())return;
 const style=document.createElement('style');
 style.id='atlasSheetSprites';
 style.textContent=Object.entries(TREE_IMAGES)
  .filter(([key])=>key.startsWith('atlas'))
  .map(([key,image])=>'.atlasSheet-'+key+',.atlasDisc-'+key+'{background-image:url("'+image+'")}').join('');
 document.head.appendChild(style);
 // A backdrop sheet only decodes when it is first shown, which once made the
 // zoom step that crossed into it stutter. Warm the decoder for all three now.
 for(const [key,image] of Object.entries(TREE_IMAGES)){
  if(key.startsWith('atlasMap-'))new Image().src=image;
 }
 atlasArtApplied=true;
}
function atlasNodeArt(node,used,available){
 const art=ATLAS_ART,lit=used||available;
 const plate=(rect,sheet,cls)=>{
  const [w,h]=art.sheetSize[sheet];
  return '<i class="'+cls+' atlasSheet-'+sheet+'" style="width:'+rect[2]+'px;height:'+rect[3]+'px;background-size:'+w+'px '+h+'px;background-position:'+(-rect[0])+'px '+(-rect[1])+'px"></i>';
 };
 let icon=null,frame=null;
 switch(node.kind){
  case 'small':{
   const rect=art.coords[lit?'small':'smallOff'][node.sprite];
   if(!rect)return null;
   icon=plate(rect,lit?'atlasSkills':'atlasSkillsOff','nodeIcon');
   frame=plate(art.frame[lit?'PSSkillFrameActive':'PSSkillFrame'],'atlasFrame','nodeFrame');
   break;
  }
  case 'notable':case 'keystone':case 'gateway':{
   const name=node.kind==='gateway'?'Wormhole':node.kind[0].toUpperCase()+node.kind.slice(1);
   const rect=art.coords[lit?node.kind:node.kind+'Off'][node.sprite];
   if(!rect)return null;
   icon=plate(rect,lit?'atlasSkills':'atlasSkillsOff','nodeIcon');
   frame=plate(art.frame[name+'Frame'+(used?'Allocated':available?'CanAllocate':'Unallocated')],'atlasFrame','nodeFrame');
   break;
  }
  case 'mastery':{
   const rect=art.coords.mastery[node.sprite];
   if(!rect)return null;
   icon=plate(rect,'atlasMastery','nodeIcon');
   break;
  }
  case 'start':{
   icon=plate(art.start.rect,'atlasGroupBg','nodeIcon');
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
function atlasNodeButtons(bounds){
 const tree=state.atlas,n=atlasSelected(),route=atlasRoute(n.id);
 const onRoute=new Set(route),allocated=new Set(tree.allocated),root=ATLAS_START;
 const query=atlasView.query.trim().toLowerCase();
 const art=atlasArtReady();
 const overview=atlasView.zoom<.15;
 return Object.values(ATLAS_NODES).map(node=>{
  if(bounds&&(node.x<bounds.l||node.x>bounds.r||node.y<bounds.t||node.y>bounds.b))return '';
  const used=allocated.has(node.id)||node.id===root;
  const available=node.kind==='start'||node.kind==='mastery'||used?false:node.links.some(id=>id===root||allocated.has(id));
  const match=query&&(node.name.toLowerCase().includes(query)||atlasNodeLines(node).some(text=>text.toLowerCase().includes(query)));
  const sim=ATLAS_SIM[node.id];
  const title=node.name+' · '+ATLAS_KIND[node.kind]+(sim==='none'?' · not simulated':sim==='partial'?' · partly simulated':'');
  const classes='treeNode node-'+node.kind+' hue-atlas '+(used?'is-allocated':available?'is-reachable':'')+' '+
   (onRoute.has(node.id)?'is-route':'')+' '+(node.id===n.id?'is-selected':'')+' '+(match?'is-match':'')+' '+(sim==='none'?'is-unimplemented':sim==='partial'?'is-partial':'');
  if(overview)return '<button type="button" data-action="atlas-node" data-value="'+node.id+'" class="'+classes+'" aria-label="'+escapeHTML(title)+(used?', allocated':'')+'" aria-pressed="'+(node.id===n.id)+'" style="left:'+node.x+'px;top:'+node.y+'px"></button>';
  const label=node.kind==='start'||node.kind==='keystone'||node.kind==='gateway'?node.name:'';
  const painted=art?atlasNodeArt(node,used,available):null;
  const body=painted?painted.html:'<span aria-hidden="true">'+node.icon+'</span>';
  const box=painted?'width:'+painted.width+'px;height:'+painted.height+'px;':'';
  return '<button type="button" data-action="atlas-node" data-value="'+node.id+'" class="'+classes+'" aria-label="'+escapeHTML(title)+(used?', allocated':'')+'" aria-pressed="'+(node.id===n.id)+'" style="left:'+node.x+'px;top:'+node.y+'px;'+box+'">'+
   body+(label?'<small aria-hidden="true">'+escapeHTML(label)+'</small>':'')+'</button>';
 }).join('');
}
function atlasArtDefs(){
 const art=ATLAS_ART,[lw,lh]=art.sheetSize.atlasLine,[gw,gh]=art.sheetSize.atlasGroupBg;
 const symbol=(id,src,rect)=>'<symbol id="'+id+'" viewBox="'+rect[0]+' '+rect[1]+' '+rect[2]+' '+rect[3]+'"'+(src==='atlasLine'?' preserveAspectRatio="none"':'')+'><use href="#atlasImg-'+src+'"/></symbol>';
 return '<defs>'+
  '<image id="atlasImg-atlasLine" href="'+TREE_IMAGES.atlasLine+'" width="'+lw+'" height="'+lh+'"/>'+
  Object.entries(art.line).map(([key,rect])=>symbol('atlas-line-'+key,'atlasLine',rect)).join('')+
  '<image id="atlasImg-atlasGroupBg" href="'+TREE_IMAGES.atlasGroupBg+'" width="'+gw+'" height="'+gh+'"/>'+
  Object.entries(art.groupBgKeys).map(([key,rect])=>symbol('atlas-bg-'+key,'atlasGroupBg',rect)).join('')+
  '</defs>';
}
function atlasEdges(bounds){
 const tree=state.atlas,used=new Set([ATLAS_START,...tree.allocated]);
 const planned=new Set(atlasRoute(atlasSelected().id));
 const groups={allocated:[],planned:[],idle:[]};
 for(const edge of ATLAS_TREE.edges){
  if(!edgeInView(edge,bounds))continue;
  const active=used.has(edge.a)&&used.has(edge.b);
  const preview=(planned.has(edge.a)&&(used.has(edge.b)||planned.has(edge.b)))||(planned.has(edge.b)&&used.has(edge.a));
  groups[active?'allocated':preview?'planned':'idle'].push(edge);
 }
 if(atlasView.zoom<.15){
  let flat='';
  for(const [kind,edges] of Object.entries(groups)){
   if(!edges.length)continue;
   flat+='<g class="edge-'+kind+'"><path d="'+edges.map(edge=>{const [ax,ay,bx,by]=edge.p;return 'M'+ax+' '+ay+'L'+bx+' '+by}).join('')+'"/></g>';
  }
  return flat;
 }
 const art=atlasArtReady();
 const symbols={allocated:'atlas-line-Active',planned:'atlas-line-Intermediate',idle:'atlas-line-Normal'};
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
// The official Atlas backdrop is one disc of art rather than a repeating tile:
// it covers about 5180 board units centred on the start node, so it is drawn
// once on the scaled board. tools/atlas-sheets.py bakes the corner fade and the
// 90% opacity into the sheet's alpha channel: an opacity or mask property would
// make the browser re-raster a 7700 pixel element at every zoom step.
let atlasBand=-1;
function atlasBackground(){
 const disc=$('#atlasDisc');
 if(!disc)return;
 const bands=ATLAS_ART.mapArt;
 if(!bands)return;
 let index=bands.findIndex(band=>atlasView.zoom<=band.zoom);
 if(index<0)index=bands.length-1;
 const key='atlasMap-'+index;
 if(!TREE_IMAGES[key])return;
 const band=bands[index];
 // The sheet itself comes from one stylesheet rule written by applyAtlasArt, so
 // the zoom only swaps a class instead of re-parsing a megabyte data URL.
 if(atlasBand===index&&disc.classList.contains('atlasDisc-'+key))return;
 atlasBand=index;
 disc.className='atlasDisc atlasDisc-'+key;
 disc.style.width=band.size+'px';
 disc.style.height=band.size+'px';
 disc.style.left=band.x+'px';
 disc.style.top=band.y+'px';
}
function atlasZoom(mode,anchor){
 hideAtlasTooltip();
 const viewport=$('#atlasViewport');
 if(!viewport)return;
 const old=atlasView.zoom;
 const zoom=mode==='fit'?Math.min(viewport.clientWidth/ATLAS_BOARD.width,viewport.clientHeight/ATLAS_BOARD.height)*.98:
  typeof mode==='number'?mode:old*(mode==='in'?1.25:.8);
 atlasView.zoom=clamp(zoom,.03,1.5);
 if(atlasView.zoom===old&&mode!=='fit')return;
 const x=anchor?.x??viewport.clientWidth/2,y=anchor?.y??viewport.clientHeight/2;
 const scale=$('#atlasScale');
 const left=(viewport.scrollLeft+x-scale.offsetLeft)*atlasView.zoom/old-x,top=(viewport.scrollTop+y)*atlasView.zoom/old-y;
 scale.style.width=ATLAS_BOARD.width*atlasView.zoom+'px';scale.style.height=ATLAS_BOARD.height*atlasView.zoom+'px';
 const board=$('#atlasBoard');
 board.style.transform='scale('+atlasView.zoom+')';
 board.classList.toggle('is-overview',atlasView.zoom<.15);
 atlasBackground();
 viewport.scrollLeft=mode==='fit'?0:left+scale.offsetLeft;viewport.scrollTop=mode==='fit'?0:top;
 atlasRememberScroll();atlasPaint(atlasVisibleBounds());
}
function atlasRememberScroll(){
 const viewport=$('#atlasViewport');
 if(viewport)atlasView.scroll={left:viewport.scrollLeft,top:viewport.scrollTop};
}
function atlasCenter(id){
 const viewport=$('#atlasViewport'),n=ATLAS_NODES[id];
 if(!viewport||!n)return;
 const z=atlasView.zoom;
 viewport.scrollLeft=$('#atlasScale').offsetLeft+n.x*z-viewport.clientWidth/2;
 viewport.scrollTop=n.y*z-viewport.clientHeight/2;
 atlasRememberScroll();
}
function refreshAtlasSelection(){
 hideAtlasTooltip();
 if(atlasView.center){atlasCenter(atlasView.center);atlasView.center=null;}
 atlasPaint(atlasVisibleBounds());
 $('#atlasDetails').innerHTML=atlasDetails();
}
function setupAtlasView(){
 const viewport=$('#atlasViewport');
 if(!viewport)return;
 if(atlasView.center){atlasCenter(atlasView.center);atlasView.center=null;}
 else if(atlasView.scroll){viewport.scrollLeft=atlasView.scroll.left;viewport.scrollTop=atlasView.scroll.top;}
 else atlasCenter(ATLAS_START);
 atlasBackground();
 atlasPaint(atlasVisibleBounds());
 viewport.addEventListener('scroll',()=>{
  atlasRememberScroll();
  atlasSchedulePaint();
  if(atlasTooltipAnchor&&!atlasTooltipAnchor.matches(':focus-visible'))hideAtlasTooltip();
 },{passive:true});
 viewport.addEventListener('pointerover',event=>{
  if(event.pointerType==='touch')return;
  const node=event.target.closest(atlasNodeSelector);
  if(node&&!node.contains(event.relatedTarget))showAtlasTooltip(node);
 });
 viewport.addEventListener('pointerout',event=>{
  if(event.pointerType==='touch')return;
  const node=event.target.closest(atlasNodeSelector);
  if(node&&node===atlasTooltipAnchor&&!node.contains(event.relatedTarget)&&!node.matches(':focus-visible'))queueAtlasTooltipDismiss();
 });
 viewport.addEventListener('focusin',event=>{
  if(event.target.matches(atlasNodeSelector)&&event.target.matches(':focus-visible'))showAtlasTooltip(event.target);
 });
 viewport.addEventListener('focusout',event=>{
  if(event.target===atlasTooltipAnchor)hideAtlasTooltip();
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
   atlasZoom(atlasView.zoom*factor,{x:wheelX-bounds.left,y:wheelY-bounds.top});
  });
 },{passive:false});
 viewport.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch'||event.button!==0||event.target.closest('button')||event.offsetX>viewport.clientWidth&&event.target===viewport)return;
  hideAtlasTooltip();
  const at=[event.clientX+viewport.scrollLeft,event.clientY+viewport.scrollTop];
  viewport.setPointerCapture(event.pointerId);viewport.classList.add('is-panning');
  const move=e=>{viewport.scrollLeft=at[0]-e.clientX;viewport.scrollTop=at[1]-e.clientY;};
  const end=()=>{
   viewport.classList.remove('is-panning');viewport.removeEventListener('pointermove',move);atlasRememberScroll();
  };
  viewport.addEventListener('pointermove',move);
  viewport.addEventListener('lostpointercapture',end,{once:true});
 });
}
// The tree half of the Atlas screen. The Map Device panel stays in ui.js.
function atlasEffectsPanel(){
 const totals=atlasTotals();
 const rows=Object.entries(ATLAS_STATS).filter(([key])=>totals[key])
  .map(([key,[label,percent]])=>[label,fmt(totals[key])+(percent?'%':'')]);
 return `<section class="panel">${panelTitle('Atlas Modifiers In Effect','✧','<span class="tag">'+state.atlas.allocated.length+' allocated</span>')}
 ${rows.length?meter(rows):'<p class="summaryText">No allocated Atlas passive changes your Maps yet. Every node whose modifiers are not simulated says so in its tooltip.</p>'}
 <p class="summaryText">Chance modifiers add one Strongbox, Shrine or Imprisoned Monster per 100%. Pack size, rarity, map effect, Shrine buffs, Essence tiers and Harvest chances feed the map model. The rest of the official export is shown for fidelity and does nothing here.</p></section>`;
}
function atlasTreePanel(){
 applyAtlasArt();
 return `<section class="treePanel atlasPanel" aria-label="Atlas passive skill tree"><div class="treeToolbar">
 <div class="passiveCounts" id="atlasCounts">${atlasCountBoxes()}</div>
 <div class="treeField treeSearch"><label for="atlasSearch">Search Atlas passives</label><input type="search" id="atlasSearch" data-atlas-search placeholder="Search by name or modifier" value="${escapeHTML(atlasView.query)}" autocomplete="off"><div id="atlasResults">${atlasSearchResults()}</div></div>
 <div class="treeZoom" aria-label="Atlas view controls">
 ${btn('−','atlas-zoom','small',false,'out','aria-label="Zoom out"')}${btn('+','atlas-zoom','small',false,'in','aria-label="Zoom in"')}${btn('Fit','atlas-zoom','small',false,'fit','aria-label="Fit whole Atlas"')}
 </div></div>
 <div class="treeLayout"><div class="treeViewport" id="atlasViewport" tabindex="0" aria-label="Atlas passive skill tree graph">
 <div id="atlasScale" class="treeScale" style="width:${ATLAS_BOARD.width*atlasView.zoom}px;height:${ATLAS_BOARD.height*atlasView.zoom}px">
 <div id="atlasBoard" class="treeBoard atlasBoard${atlasView.zoom<.15?' is-overview':''}" style="width:${ATLAS_BOARD.width}px;height:${ATLAS_BOARD.height}px;transform:scale(${atlasView.zoom})">
 <div id="atlasDisc" class="atlasDisc" aria-hidden="true"></div><svg id="atlasEdges" aria-hidden="true" width="${ATLAS_BOARD.width}" height="${ATLAS_BOARD.height}" viewBox="0 0 ${ATLAS_BOARD.width} ${ATLAS_BOARD.height}">${atlasArtReady()?atlasArtDefs():''}<g id="atlasGroupBgs"></g><g id="atlasEdgeLayers"></g></svg><div id="atlasNodes"></div></div></div></div>
 <aside class="treeDetails" id="atlasDetails" aria-label="Selected Atlas passive">${atlasDetails()}</aside></div>
 <footer class="treeFooter" id="atlasFooter"><div class="treeLegend"><span><i></i> Allocated</span><span><i></i> Available</span><span><i></i> Unallocated</span><span class="legendUnimplemented"><i></i> Not simulated</span><span class="legendPartial"><i></i> Partly simulated</span></div><small>${atlasFootnote()}</small></footer>
 <p class="treeSources">Every map tier clear grants one Atlas point, up to the ${ATLAS_TREE.points} the official export allows. Refunding an allocated node consumes an Orb of Unmaking. Layout, names and modifier text use the ${ref('GGG Atlas tree export','https://github.com/grindinggear/atlastree-export')}; Mastery nodes are drawn from it but cannot be allocated, because the export carries no Mastery effects. Nodes marked "Not simulated" change nothing in your Maps.</p></section>`;
}
