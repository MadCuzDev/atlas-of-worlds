// Share format references: Path of Building Community, ImportTab.lua and PassiveSpec.lua.
const POB_BUILD_LIMIT=4*1024*1024;
const pobPreview={report:null,index:0,highlights:new Set()};
const pobShare=POE_PASSIVE_REFERENCE.share;
// Local node ids are the official GGG skill ids, so share codes match directly.
const pobLocalNodes=new Map(Object.values(PASSIVE_NODES)
 .filter(node=>['notable','keystone'].includes(node.kind))
 .map(node=>[Number(node.id),node]));

function decodePobBase64(text,limit){
 const data=text.replace(/\s+/g,'');
 if(!/^[\w+/-]+={0,2}$/.test(data)||data.length>Math.ceil(limit/3)*4+2){
  throw Error('Invalid or oversized share code.');
 }
 try{
  const decoded=atob(data.replaceAll('-','+').replaceAll('_','/'));
  if(decoded.length>limit)throw Error();
  return Uint8Array.from(decoded,c=>c.charCodeAt(0));
 }catch(e){
  throw Error('Invalid or oversized share code.');
 }
}
async function readPobText(stream){
 const reader=stream.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
 let length=0,text='';
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)return text+decoder.decode();
   length+=value.byteLength;
   if(length>POB_BUILD_LIMIT)throw Error('Build data exceeds 4 MB.');
   text+=decoder.decode(value,{stream:true});
  }
 }finally{
  await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
function pobSpec(title,version,classIndex,ids,overrides=[]){
 const classId=pobShare.classOrder[classIndex];
 if(!classId)throw Error('Build has an invalid class ID.');
 const alloc=[...new Set(ids)].filter(id=>!pobShare.starts.includes(id));
 return {title:title||'Passive tree',version,classId,ids:alloc,overrides:new Set(overrides)};
}
function pobTreeLink(url,versionHint=''){
 const match=url.pathname.match(/^\/(?:fullscreen-)?passive-skill-tree\/(?:(3\.\d+(?:\.\d+[a-z]*)?)\/)?([\w-]+={0,2})\/?$/i);
 if(url.protocol!=='https:'||!['pathofexile.com','www.pathofexile.com'].includes(url.hostname)||!match){
  throw Error('Paste a Path of Exile passive tree link.');
 }
 const version=match[1]?.split('.').slice(0,2).join('_')||versionHint;
 const bytes=decodePobBase64(match[2],4096);
 const data=new DataView(bytes.buffer);
 if(bytes.length<9||data.getUint32(0)!==6)throw Error('Only version 6 passive tree links are supported.');
 let offset=7;
 const ids=[];
 function readIds(count,base=0){
  if(offset+count*2>bytes.length)throw Error('The passive tree link is incomplete.');
  for(let i=0;i<count;i++,offset+=2)ids.push(data.getUint16(offset)+base);
 }
 readIds(bytes[6]);
 if(offset>=bytes.length)throw Error('The passive tree link is incomplete.');
 readIds(bytes[offset++],65536);
 if(offset>=bytes.length||offset+1+bytes[offset]*4!==bytes.length){
  throw Error('The passive tree link has an invalid Mastery section.');
 }
 return pobSpec('Path of Exile passive tree',version,bytes[4],ids);
}
function parsePobXml(xml){
 if(xml.length>POB_BUILD_LIMIT||/<!DOCTYPE/i.test(xml))throw Error('Invalid or oversized build XML.');
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.documentElement.tagName!=='PathOfBuilding'||doc.querySelector('parsererror')){
  throw Error('Paste a Path of Building 1 export code or build XML.');
 }
 const tree=doc.querySelector('PathOfBuilding > Tree');
 const children=tree?[...tree.children].filter(node=>node.tagName==='Spec'):[];
 if(!children.length||children.length>30)throw Error('Expected between 1 and 30 passive tree specs.');
 const specs=children.map(spec=>{
  const version=spec.getAttribute('treeVersion')||'';
  const title=(spec.getAttribute('title')||'').slice(0,120);
  const ids=spec.getAttribute('nodes');
  if(ids===null){
   const link=spec.querySelector('URL')?.textContent.trim();
   if(!link)throw Error('Build has a spec with no passive allocations.');
   return {...pobTreeLink(new URL(link),version),...(title?{title}:{})};
  }
  const classText=spec.getAttribute('classId');
  if(!/^[0-6]$/.test(classText||'')||!/^(?:\d{1,7}(?:,\s*\d{1,7})*)?$/.test(ids.trim())){
   throw Error('Build has invalid passive IDs.');
  }
  const list=ids.trim()?ids.split(',').map(Number):[];
  if(list.length>2000)throw Error('Build has too many passive IDs.');
  const overrides=[...spec.querySelectorAll('Overrides > Override[nodeId]')].map(node=>Number(node.getAttribute('nodeId')));
  return pobSpec(title,version,Number(classText),list,overrides);
 });
 const active=Number(tree.getAttribute('activeSpec'));
 return {specs,index:Number.isInteger(active)&&active>=1&&active<=specs.length?active-1:0};
}
async function readPobImport(input){
 const text=input.trim();
 if(!text)throw Error('Paste a build code, build XML, or versioned passive tree link.');
 if(/^https:\/\//i.test(text)){
  const url=new URL(text);
  if(url.hostname==='pobb.in'){
   throw Error('Open the pobb.in build, copy its Path of Building code, then paste the code here.');
  }
  return {specs:[pobTreeLink(url)],index:0};
 }
 if(text.startsWith('<'))return parsePobXml(text);
 let xml;
 try{
  const bytes=decodePobBase64(text,POB_BUILD_LIMIT);
  xml=await readPobText(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')));
 }catch(e){
  throw Error('Could not read the PoB export code. Copy the full code from Path of Building.');
 }
 return parsePobXml(xml);
}
function pobMatches(spec){
 if(spec.version!==pobShare.version)return [];
 return spec.ids.filter(id=>!spec.overrides.has(id)).map(id=>pobLocalNodes.get(id)).filter(Boolean);
}
function projectPobMatches(spec,matched){
 if(spec.classId!==state.passiveTree.classId){
  return '<p class="treeCopy">Stat preview requires a '+PASSIVE_CLASSES[spec.classId].name+' character.</p>';
 }
 const baseline=state.passiveTree;
 const plan={...baseline,allocated:[...baseline.allocated]};
 for(const target of matched)plan.allocated.push(...passiveRoute(target.id,plan));
 const projected=build(state.gear,plan);
 return `<p class="treeCopy">Simulated route from your current allocations, using your equipped gear.</p>${
  meter([['Additional points',plan.allocated.length-baseline.allocated.length+' ('+passivePoints()+' available)'],
   ['Projected Effective DPS',fmt(projected.dps)],['Projected Effective HP',fmt(projected.ehp)]])
 }`;
}
function pobDialogContent(){
 return `${panelTitle('Inspect a Path of Building tree','✧',btn('Close','close-dialog','small'))}
 <p class="summaryText">Preview matching 3.30 Notables and Keystones from a Path of Building export or a versioned Path of Exile tree link.</p>
 <label for="pobInput">Build code, XML, or passive tree link</label>
 <textarea id="pobInput" autocomplete="off" spellcheck="false" placeholder="Paste an export or link"></textarea>
 <div class="buttonrow">${btn('Inspect Tree','pob-inspect','primary')}</div>
 <p id="pobStatus" class="treeCopy" role="status"></p>
 <div id="pobReport">${pobReportContent()}</div>`;
}
function pobReportContent(){
 const report=pobPreview.report;
 if(!report)return '';
 const spec=report.specs[pobPreview.index], matched=pobMatches(spec);
 const title=escapeHTML(spec.title);
 const className=PASSIVE_CLASSES[spec.classId].name, version=escapeHTML(spec.version.replaceAll('_','.')||'Unversioned');
 const supported=spec.version===pobShare.version;
 const selector=report.specs.length>1?`<div class="field"><label for="pobSpec">Passive tree spec</label><select id="pobSpec" data-pob-spec>
  ${report.specs.map((tree,i)=>`<option value="${i}" ${i===pobPreview.index?'selected':''}>${escapeHTML(tree.title)}</option>`).join('')}</select></div>`:'';
 return `<section class="pobReport">${selector}<h3 class="sectionTitle">${title}</h3>
  <p class="treeCopy">${className} · ${version} · ${spec.ids.length} allocations</p>
  <p class="treeCopy">${supported?matched.length+' Notable and Keystone matched · '+(spec.ids.length-matched.length)+' other allocations are shown but not previewed':'Node matching is available for standard 3.30 trees. Convert the spec to 3.30 in Path of Building to compare it.'}</p>
  ${matched.length?`${projectPobMatches(spec,matched)}<div class="treeDetailActions">${btn('Highlight Matches','pob-highlight','primary')}</div>
  <ul class="pobMatches">${matched.map(node=>`<li>${btn(escapeHTML(node.name),'pob-highlight','small subtle',false,node.id)}<small>${passiveKind[node.kind]}</small></li>`).join('')}</ul>`:''}</section>`;
}
async function inspectPobBuild(button){
 const input=$('#pobInput'), status=$('#pobStatus'), report=$('#pobReport');
 button.disabled=true;
 status.textContent='Reading build…';
 pobPreview.report=null;
 report.innerHTML='';
 try{
  const parsed=await readPobImport(input.value);
  if(!input.isConnected||!$('#dialog').open)return;
  pobPreview.report=parsed;
  pobPreview.index=parsed.index;
  status.textContent='';
  report.innerHTML=pobReportContent();
 }catch(e){
  status.textContent=e.message;
  const shared=input.value.trim().match(/^https:\/\/pobb\.in\/([A-Za-z0-9_-]{1,64})\/?$/i);
  if(shared){
   const link=document.createElement('a');
   link.href='https://pobb.in/pob/'+shared[1];
   link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open raw build code';
   status.append(' ',link);
  }
 }finally{
  button.disabled=false;
 }
}
function highlightPobBuild(target){
 const spec=pobPreview.report?.specs[pobPreview.index];
 if(!spec)return;
 const matches=pobMatches(spec).map(node=>node.id);
 pobPreview.highlights=new Set(matches);
 if(matches.length)treeSelect(matches.includes(target)?target:matches[0],true);
 $('#dialog').close();
 update(false);
}
