const $=s=>document.querySelector(s);
const rectKeys=['spark','shift','gild','flux','exalt','divine','purge'];
// Stash sections partition the existing currency keys by type. This is display
// grouping only: every key in CURRENCY still appears in exactly one section.
const STASH_CATEGORIES=[
 ['Currencies','◈',['spark','shift','bind','gild','flux','chisel','purge','augment','chance','gem','dye','thread','regal','annul','vaal','exalt','divine','mirror','regret','unmake','scrap','prism','compass','taintWeapon','taintArmour','fracture']],
 ['Essences','◆',['essHatred1', 'essHatred2', 'essHatred3', 'essHatred4', 'essHatred5', 'essHatred6', 'essHatred7', 'essWoe1', 'essWoe2', 'essWoe3', 'essWoe4', 'essWoe5', 'essWoe6', 'essWoe7', 'essGreed1', 'essGreed2', 'essGreed3', 'essGreed4', 'essGreed5', 'essGreed6', 'essGreed7', 'essContempt1', 'essContempt2', 'essContempt3', 'essContempt4', 'essContempt5', 'essContempt6', 'essContempt7', 'essSorrow2', 'essSorrow3', 'essSorrow4', 'essSorrow5', 'essSorrow6', 'essSorrow7', 'essAnger2', 'essAnger3', 'essAnger4', 'essAnger5', 'essAnger6', 'essAnger7', 'essTorment2', 'essTorment3', 'essTorment4', 'essTorment5', 'essTorment6', 'essTorment7', 'essFear2', 'essFear3', 'essFear4', 'essFear5', 'essFear6', 'essFear7', 'essSuffering3', 'essSuffering4', 'essSuffering5', 'essSuffering6', 'essSuffering7', 'essRage3', 'essRage4', 'essRage5', 'essRage6', 'essRage7', 'essWrath3', 'essWrath4', 'essWrath5', 'essWrath6', 'essWrath7', 'essDoubt3', 'essDoubt4', 'essDoubt5', 'essDoubt6', 'essDoubt7', 'essAnguish4', 'essAnguish5', 'essAnguish6', 'essAnguish7', 'essLoathing4', 'essLoathing5', 'essLoathing6', 'essLoathing7', 'essSpite4', 'essSpite5', 'essSpite6', 'essSpite7', 'essZeal4', 'essZeal5', 'essZeal6', 'essZeal7', 'essMisery5', 'essMisery6', 'essMisery7', 'essDread5', 'essDread6', 'essDread7', 'essScorn5', 'essScorn6', 'essScorn7', 'essEnvy5', 'essEnvy6', 'essEnvy7', 'essDesolation', 'essTrickery', 'essHysteria', 'essInsanity', 'essHorror', 'essDelirium']],
 ['Fossils & Resonators','⟡',['fossil','resonator']],
 ['Harvest','❋',['life']],
 ['Catalysts','✣',['catalyst']],
 ['Bestiary','◌',['imprint','split']],
 ['Scarabs','✹',['scarabH','scarabF','scarabA']],
 ['Influence & Eldritch','☽',['influence','hunter','awakener','eldritch','ember']],
 ['Enchantments','♦',['temper','tailoring']],
 ['Veiled Crafting','☁',['veil']],
 ['Invitations','❄',['polaric','writhing','incandescent','screaming','maven']]
];
// The Equipment section partitions the bag the same way, one panel per category in the
// image style of the currency sections. ring and ring2 share one Ring column: the engine
// keeps two jewellery slots, but a stashed ring is a ring - the Equip path still offers
// both homes. Every slot key of SLOT appears in exactly one category, so every bag item
// lands in exactly one panel.
const STASH_EQUIPMENT=[
 ['Weapons','⚔',['weapon']],
 ['Helms','♛',['helmet']],
 ['Body Armour','♜',['body']],
 ['Gloves','✋',['gloves']],
 ['Boots','♟',['boots']],
 ['Rings','◈',['ring','ring2']],
 ['Amulets','◇',['amulet']]
];
const roman=ROMAN;
let view='campaign', selectedItem='weapon', craftGroup=RECIPE_GROUPS[0], selectedDonor='', stashFilter='All', stashEquipTab='all', stashTab='all', tipTimer;
const fmt=(n)=>Math.round(n).toLocaleString('en-US');
const decimal=(n,d=1)=>n.toFixed(d);
const pct=n=>decimal(n*100,1)+'%';
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const actStatus=()=>CAMPAIGN[state.act];
const navs=[['campaign','⚔','Campaign'],['atlas','⌖','Atlas of Worlds'],['bosses','♜','Bosses'],['forge','⚒','Crafting'],['build','◉','Character'],['passives','✧','Passive Skill Tree'],['stash','▤','Stash'],['codex','◍','Codex']];
const selected=()=>SLOT[selectedItem]?state.gear[selectedItem]:state.bag.find(i=>i.id===selectedItem);
const donorItem=()=>state.bag.find(i=>i.id===selectedDonor);
const ref=(label,url)=>`<a class="poeref" href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
const btn=(label,action,classes='',disabled=false,value='',attr='')=>`<button type="button" class="btn ${classes}" data-action="${action}" data-value="${value}" ${disabled?'disabled':''} ${attr}>${label}</button>`;
function notify(message){
 const t=$('#toast');
 t.textContent=message;t.classList.add('on');
 clearTimeout(tipTimer);tipTimer=setTimeout(()=>t.classList.remove('on'),3400);
}
function panelTitle(name,symbol='',extra=''){
 return `<header class="rowHead"><h2 class="sectionTitle">${symbol?`<span aria-hidden="true" class="symbol">${symbol}</span>`:''}${name}</h2>${extra}</header>`;
}
function screenTitle(name,desc){
 return `<div class="screenTitle"><h1>${name}</h1><p>${desc}</p></div>`;
}
function meter(rows){
 return `<div class="meterList">${rows.map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>`;
}
// Character experience, the same readout the gem rows use: exact numbers where there is room, a
// percentage in the sidebar. The requirement for the next level is the published table in
// src/engine.js, so this line is what makes the level curve visible while playing.
function xpReadout(short){
 if(state.level>=MAX_LEVEL)return short?'Level cap':'Level 100 · level cap reached';
 const need=xpNeed();
 return short?Math.floor(state.xp/need*100)+'% to Level '+(state.level+1)
  :fmt(state.xp)+' / '+fmt(need)+' XP to Level '+(state.level+1);
}
function cur(key){
 const [name,symbol,tone]=CURRENCY[key];
 return `<div class="currencyRow"><span aria-hidden="true" class="currencyIcon ${tone}">${symbol}</span><span class="currencyLabel">${ref(name,currencyUrl(key))}</span><strong>${fmt(amount(key))}</strong></div>`;
}
function equipRow(slot){
 const [label,symbol]=SLOT[slot], item=state.gear[slot];
 return `<button type="button" class="equipRow" data-action="forge-item" data-value="${slot}"><span class="itemIcon" aria-hidden="true">${symbol}</span><span><span class="slotLabel">${label}</span><strong class="rar-${item.rarity}">${revealName(item)}</strong></span><span class="chev" aria-hidden="true">›</span></button>`;
}
// A ring may be worn in either ring slot, so a ring in the stash offers both homes and
// the player chooses which one to replace. Everything else has one Equip button.
function equipButtons(item){
 const homes=homeSlots(item);
 if(homes.length<2)return btn('Equip Item','equip','primary',false,item.id);
 return btn('Equip Item','equip','primary',false,`${item.id}|${homes[0]}`)+btn('Equip in Other Ring','equip','',false,`${item.id}|${homes[1]}`);
}
function renderShell(){
 const completed=CAMPAIGN.filter((a,i)=>actComplete(i)).length;
 $('#profileName').textContent=state.characterName;
 $('#profileLevel').textContent='Level '+state.level+' · '+xpReadout(true)+' · '+PASSIVE_CLASSES[state.passiveTree.classId].name;
 $('#journeyName').textContent=campaignDone()?'Atlas unlocked':actStatus().name;
 $('#journeyCount').textContent=completed+' / 10 acts';
 $('#journeyBar').style.width=completed*10+'%';
 $('#nav').innerHTML=navs.map(([key,symbol,label])=>{
  const locked=['atlas','bosses'].includes(key)&&!campaignDone();
  return `<button type="button" class="navbtn ${view===key?'active':''}" ${view===key?'aria-current="page"':''} data-action="nav" data-value="${key}"><span class="navicon" aria-hidden="true">${symbol}</span>${label}${locked?'<span class="lock" aria-label="Locked">♙</span>':''}</button>`;
 }).join('');
 const s=build();
 const rows=[['⚔','Effective DPS',fmt(s.dps),'gold'],['◈','Effective HP',fmt(s.ehp),'green'],['♥','Max Life',fmt(s.life),'red'],['✦','Character Level',state.level,'blue']];
 $('#stats').innerHTML=rows.map(([icon,label,value,tone])=>`<div class="stat"><div class="statIcon ${tone}" aria-hidden="true">${icon}</div><div><div class="statLabel">${label}</div><strong>${value}</strong></div></div>`).join('');
 // The live run panel lives in the shell, not in the individual screens, so the current area and
 // its progress bar stay on screen whatever page is open (user request 2026-12-07). It sits in
 // #liveSlot, directly under the stat row in the main column, so it also survives the mobile
 // layout where the rail moves below the page. livePanel() writes the markup once per shell
 // render; renderLive() then fills the fields it is given.
 $('#liveSlot').innerHTML=livePanel();
 $('#rail').innerHTML=`<section class="panel">${panelTitle('Currency Stash Tab','◈','<button class="textbtn" data-action="nav" data-value="stash">View all</button>')}<div class="currencyList">${rectKeys.map(cur).join('')}</div></section><section class="panel">${panelTitle('Equipped Gear','⚔','<button class="textbtn" data-action="nav" data-value="forge">Crafting Bench</button>')}<div class="equipList">${Object.keys(SLOT).map(equipRow).join('')}</div></section>`;
 $('#save').innerHTML=storageOK?'<i></i> Autosave on':'Saving unavailable';
 renderLive();
}
function livePanel(){
 return `<section class="panel" id="livePanel">${panelTitle('Current Area','⚔','<span id="liveTag" class="tag">Idle</span>')}
 <div class="encounter"><span class="encIcon" aria-hidden="true">⚑</span><div class="encInfo"><strong id="encName"></strong><small id="encArea"></small></div><span id="encNumber" class="encNumber"></span></div>
 <div class="track green encProg" role="progressbar" aria-label="Encounter progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="encProgress"><i id="encBar"></i></div>
 <div class="micro"><span id="encHint"></span><span id="encTime"></span></div></section>`;
}
function renderLive(){
 const tag=$('#liveTag');
 if(!tag)return;
 const active=state.active;
 const d=active&&encounterData(active.mode,active.index,active.map,undefined,active.stage);
 if(!d){
  $('#encName').textContent='No active area';
  $('#encArea').textContent='Enter an area to find currency and equipment.';
  $('#encNumber').textContent='—';
  $('#encHint').textContent='Idle';
  $('#encTime').textContent='';
  $('#encBar').style.width='0%';
  $('#encProgress').setAttribute('aria-valuenow','0');
  tag.className='tag';tag.textContent='Idle';
  return;
 }
 const rate=clamp(active.elapsed/d.time*100,0,100);
 $('#encName').textContent=d.name;
 $('#encArea').textContent=d.area+' · '+(d.survival<.72?'High risk':d.survival<1?'Low effective HP':'Sufficient effective HP');
 $('#encNumber').textContent=Math.floor(rate)+'%';
 $('#encHint').textContent='Health '+fmt(d.hp)+' · Monster Damage '+fmt(d.pressure);
 $('#encTime').textContent=Math.max(0,Math.ceil(d.time-active.elapsed))+'s remaining';
 $('#encBar').style.width=rate+'%';
 $('#encProgress').setAttribute('aria-valuenow',Math.floor(rate));
 tag.className='tag running';tag.textContent='● Running';
}
function logPanel(limit=5){
 const entries=state.log.slice(0,limit).map(l=>`<li><span class="logIcon ${l.tone}" aria-hidden="true">${escapeHTML(l.icon)}</span><span>${escapeHTML(l.text)}</span><time>${new Date(l.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time></li>`).join('');
 return `<section class="panel">${panelTitle('Activity Log','✧','<button class="textbtn" data-action="log">View history</button>')}<ul class="log">${entries}</ul></section>`;
}
function banditPanel(){
 if(state.act!==1||state.clears[1]<BANDIT_STAGE)return '';
 const {bandit,defeated,legacyApex}=state.campaign, outcome=banditOutcome(state);
 const prompt=legacyApex?'You retained access to the Ancient Pyramid from your old save. You can still resolve the bandit quest.':'Choose whom to help. Defeat their rivals to obtain the Apex and enter the Ancient Pyramid.';
 const choices=Object.entries(BANDIT_REWARDS).map(([id,[label,desc]])=>
  `<button type="button" class="stageBtn" data-action="bandit-choice" data-value="${id}" ${state.active?'disabled':''}><span class="encMark" aria-hidden="true">◇</span><span><strong>${label}</strong><small>${desc}</small></span></button>`).join('');
 const description=outcome?`The Apex obtained · ${BANDIT_REWARDS[outcome][1]}.`:bandit?`${BANDIT_REWARDS[bandit][0]} · ${defeated.length} / ${bandit==='eramir'?3:2} rivals defeated.`:prompt;
 return `<section class="panel">${panelTitle('Deal with the Bandits','◇')}<p class="summaryText">${description}</p>${bandit?'':`<div class="stageList">${choices}</div>`}</section>`;
}
function campaign(){
 const index=state.act, act=actStatus(), {name}=act, cleared=state.clears[index];
 const next=index<9&&actUnlocked(index+1);
 const current=act.chain[cleared], entry=current??act.stages.findIndex(s=>s.kind==='boss');
 const label=current===undefined?'Replay '+act.stages[entry].target:'Enter '+act.stages[entry].area;
 const gate=campaignStageProblem(state,index,entry);
 const acts=CAMPAIGN.map((a,i)=>{
  const done=actComplete(i), unlocked=actUnlocked(i);
  return `<button class="stageBtn ${state.act===i?'active':''}" data-action="act" data-value="${i}" ${unlocked?'':'disabled'} ${state.act===i?'aria-pressed="true"':'aria-pressed="false"'}><span class="roman">${roman[i]}</span><span><strong>${a.name}</strong><small>${done?'Complete':unlocked?state.clears[i]+' / '+chainLength(i)+' areas':'Locked'}</small></span></button>`;
 }).join('');
 const optional=act.stages.map((s,n)=>{
  if(s.required)return '';
  const bandit=s.kind==='bandit', claim=s.kind==='claim', problem=campaignStageProblem(state,index,n);
  const title=bandit?'Fight '+s.target:(claim&&!problem?'Turn in: ':'')+CAMPAIGN_QUESTS[s.quest][0];
  const reward=bandit?'Deal with the Bandits':campaignQuestReward(s.quest);
  const detail=[s.area,!bandit&&s.target,!claim&&`Level ${s.level}`,reward].filter(Boolean).join(' · ');
  return `<button type="button" class="stageBtn optEnc" data-action="${claim?'claim-quest':'run-area'}" data-value="${n}" ${problem||!claim&&state.active?'disabled':''}><span class="encMark" aria-hidden="true">${bandit?'◇':'✦'}</span><span><strong>${title}</strong><small>${detail}</small>${s.objective?`<small>${s.objective}</small>`:''}${problem?`<small>${problem}</small>`:''}</span></button>`;
 }).join('');
 const areas=act.chain.map(n=>{
  const s=act.stages[n], done=cleared>s.step, nextUp=cleared===s.step;
  const details=[s.target,s.objective,s.quest&&CAMPAIGN_QUESTS[s.quest][0]].filter(Boolean).join(' · ');
  return `<div class="areaRow ${done?'done':''}" ${nextUp?'aria-current="step"':''}><span class="areaNum">${s.step+1}</span><span><strong>${s.area}</strong>${details?`<small>${details}</small>`:''}</span><span class="areaMeta">Level ${s.level}</span><span class="areaState" aria-label="${done?'Cleared':nextUp?'Next':'Locked'}">${done?'✓':nextUp?'▸':'○'}</span>${done?btn('Replay','run-area','small subtle',Boolean(state.active),n):''}</div>`;
 }).join('');
 const objective=current===undefined?'Act complete. Revisit any area or return for unfinished quests.':gate||act.stages[entry].objective||'Follow the route from '+act.town+'.';
 return `<section class="hero"><span class="eyebrow"><span aria-hidden="true">✧</span> ${name} · ${act.region} · ${act.town}</span><h1>${name}</h1><p>${objective}</p><div class="buttonrow">${btn(state.active?'■ &nbsp; Leave Area':'▶ &nbsp; '+label,state.active?'stop':'run-area','primary',!state.active&&Boolean(gate),entry)}${next?btn('Continue to Act '+roman[index+1],'act','subtle',false,index+1):campaignDone()?btn('Open Atlas of Worlds','nav','subtle',false,'atlas'):btn('View Acts','view-stages','subtle')}${btn('Quest Tracker','view-tracker','subtle')}</div></section>
 ${logPanel()}<section id="stages" class="panel">${panelTitle('Acts','⚑','<span class="tag">'+CAMPAIGN.filter((a,i)=>actComplete(i)).length+' / 10 complete</span>')}<div class="stageList">${acts}</div></section>
 <section class="panel">${panelTitle(name+' · Area Chain','⚔','<span class="tag">'+cleared+' / '+chainLength(index)+' cleared</span>')}<div class="areaList">${areas}</div></section>
 ${banditPanel()}${optional?`<section class="panel">${panelTitle('Quests & Optional Encounters','✦')}<div class="stageList">${optional}</div></section>`:''}`;
}
function tracker(){
  return screenTitle('Campaign Quest Tracker','Track your progress through the ten acts.') + campaignTrackerPanel(state);
}
function lockedScreen(name){
 return screenTitle(name,'Complete the ten-act campaign to unlock the Atlas.')+`<section class="panel">${panelTitle('Map Device','⌖')}<p class="summaryText">Finish Act X to open the map device, allocate Atlas points, and challenge pinnacle bosses.</p>${btn('Return to Campaign','nav','primary',false,'campaign')}</section>`;
}
function estimate(d){
 return meter([['Estimated clear time',Math.ceil(d.time)+' sec'],['Monster Life',fmt(d.hp)],['Monster Damage',fmt(d.pressure)],['Effective HP / Monster Damage',pct(d.survival)],['Estimated Currency Drops',fmt(clamp(Math.round(d.reward/2.15),1,65))]]);
}
function atlas(){
 if(!campaignDone())return lockedScreen('Atlas of Worlds');
 return screenTitle('Atlas of Worlds','Choose map tier, rarity, quality, and Scarabs before activating the Map Device, then spend the Atlas points its clears grant on the official Atlas tree.')+
  `<div id="atlasMapPanels">${atlasMapPanels()}</div>${atlasTreePanel()}${logPanel()}<div id="atlasLog">${logPanel()}</div>`;
}
function atlasMapPanels(){
 const m=state.map,d=encounterData('map',m.tier-1);
 const opt=(k,label,on,enabled=true)=>`<option value="${k}" ${on?'selected':''} ${enabled?'':'disabled'}>${label}</option>`;
 const mechanics=mapMechanics(m),foundChance=atlasEffects();
 const price=mapPrice(m).map(([k,n])=>n+' '+CURRENCY[k][0]+(amount(k)<n?' (need more)':'')).join(' · ');
 const active=Boolean(state.active);
 return `<section class="panel">${panelTitle('Map Device','⌖','<span class="tag">'+state.mapWins.filter(Boolean).length+' / 17 tiers cleared</span>')}
 <div class="grid3"><div class="field"><label for="tier">Map tier</label><select id="tier" data-map="tier">${MAPS.map((name,i)=>opt(i+1,'T'+(i+1)+' · '+name,m.tier===i+1,tierUnlocked(i+1))).join('')}</select></div>
 <div class="field"><label for="rarity">Rarity</label><select id="rarity" data-map="rarity">${['normal','magic','rare'].map(r=>opt(r,r[0].toUpperCase()+r.slice(1),m.rarity===r)).join('')}</select></div>
 <div class="field"><label for="quality">Quality</label><select id="quality" data-map="quality">${[0,5,10,15,20].map(n=>opt(n,n+'%',m.quality===n)).join('')}</select></div></div>
 <div class="scarabs">${SCARABS.map(([k,n,label])=>`<label class="check" title="${n} ${label}"><input type="checkbox" data-scarab="${k}" ${m.scarabs.includes(k)?'checked':''}> ${CURRENCY[k][0]} (${amount(k)})</label>`).join('')}</div>
 <label class="check"><input type="checkbox" data-map="repeat" ${m.repeat?'checked':''}> Repeat map until currency runs out</label>
 <div class="notice">${ref(MAPS[m.tier-1],poeUrl(MAPS[m.tier-1]))}<br>${m.mods.length?m.mods.map(k=>MAP_MODS[k][0]).join(' · '):'No explicit modifiers'}<br>${mechanics.boxes} Strongboxes · ${mechanics.essences} Imprisoned Monsters · ${mechanics.shrines} Shrines<br>${price?'Each run costs '+price:'No currency cost'}${foundChance.mapSupply>0?'<br>'+fmt(foundChance.mapSupply)+'% of Maps arrive already found, so that run costs nothing'+(foundChance.mapTierUp>0?' · '+fmt(foundChance.mapTierUp)+'% of those arrive a tier higher':''):''}</div>
 <div class="buttonrow artisanActions">${btn('Run Map','map-run','primary')}${btn('Apply Chaos Orb','map-roll','',m.rarity!=='rare')}${active?btn('Leave Area','stop','warn'):''}</div>
 </section><section class="panel">${panelTitle('Map Stats','◈',d.survival<.72?'<span class="tag failure">Likely defeat</span>':'')}${estimate(d)}</section>
  ${atlasEffectsPanel()}`;
}
function bossScreen(){
 if(!campaignDone())return lockedScreen('Pinnacle Bosses');
 return screenTitle('Pinnacle Bosses','Use invitations in the Map Device. Clear the listed map tier to earn the corresponding invitation.')+
 `<section class="panel">${panelTitle('Invitations','♜')}
 <div class="atlasGrid">${BOSSES.map(([name,tier,key,,,area],i)=>{
  const unlocked=state.mapWins[tier-1],data=encounterData('boss',i);
  return `<article class="panel" style="margin:0;padding:10px"><h3 class="sectionTitle" style="font-size:16px">${name}</h3><p class="summaryText">${area} · ${state.bossWins[i]} defeated</p><p class="summaryText">${ref(CURRENCY[key][0],currencyUrl(key))} (${amount(key)}) · Tier ${tier}</p><p class="summaryText">${Math.ceil(data.time)}s estimated · ${pct(data.survival)} effective HP coverage</p>${btn('Activate','boss-run','small primary',!unlocked||amount(key)<1,i)}</article>`;
 }).join('')}</div></section>${state.active?btn('Leave Area','stop','warn') : ''}${logPanel()}`;
}
function affixText(mod){
 if(mod.tag==='veiled')return 'Unidentified Veiled Modifier';
 const [name,,,type]=AFFIX[mod.key];
 return type==='tenths'?decimal(mod.value/10)+' '+name:'+'+mod.value+(type==='%'?'%':'')+' '+name;
}
function itemAffixes(item){
 const shell=[], sides=[['Implicit modifiers',item.implicit],['Prefixes',item.mods.filter(m=>AFFIX[m.key][1]==='pre')],['Suffixes',item.mods.filter(m=>AFFIX[m.key][1]==='suf')]];
 for(const [name,mods] of sides){
  if(!mods.length)continue;
  shell.push(`<ul class="affixes"><li class="slotLabel" style="color:var(--muted)">${name}</li>${mods.map(m=>`<li>${affixText(m)} <small>${m.tag==='veiled'?'':('T'+m.tier+(m.tag==='bench'?' · Crafted':m.tag==='fractured'?' · Fractured':'')+(m.source?' · '+m.source:''))}</small></li>`).join('')}</ul>`);
 }
 return shell.join('')||'<p class="summaryText">This item has no rolled modifiers.</p>';
}
function costString(cost){
 const entries=Object.entries(cost);
 return entries.length?entries.map(([key,n])=>n+' '+CURRENCY[key][0]).join(' · '):'Free';
}
function itemOption(item,val){
 return `<option value="${val}" ${val===selectedItem?'selected':''}>${revealName(item)} · ${rarityLabel(item)} · Item level ${item.ilvl}</option>`;
}
function forge(){
 let item=selected();
 if(!item){selectedItem='weapon';item=selected();}
 const inBag=!Object.hasOwn(SLOT,selectedItem);
 const compare=inBag?build({...state.gear,[item.slot]:item}):null, stats=build();
 const signed=n=>(n>=0?'+':'−')+fmt(Math.abs(n));
 const recipes=RECIPES.map((r,i)=>{
  if(r.group!==craftGroup)return '';
  const lacks=Object.entries(r.cost).filter(([k,n])=>amount(k)<n).map(([k])=>CURRENCY[k][0]);
  const valid=canCraft(item,r,donorItem());
  return `<button class="recipe" data-action="craft" data-value="${i}" ${!valid||lacks.length?'disabled':''} title="${!valid?'Unavailable for this item':lacks.length?'Missing '+lacks.join(', '):r.desc}"><strong>${r.name}</strong><small>${r.desc}</small><span class="cost">${costString(r.cost)}</span></button>`;
 }).join('');
 const protectedMods=item.locks.map(l=>({pre:'Prefixes Cannot Be Changed',suf:'Suffixes Cannot Be Changed',attack:'Cannot Roll Attack Modifiers',caster:'Cannot Roll Caster Modifiers',multi:'Can Have up to 3 Crafted Modifiers'}[l])).join(' · ');
 const donors=awakenerDonors(item);
 const source=resolveBaseName(item);
 return screenTitle('Crafting','Use currency or the Crafting Bench on equipped items or items in your stash.')+
 `<section class="panel">${panelTitle('Item','⚒')}
 <div class="field"><label for="craftItem">Item</label><select id="craftItem" data-select-item><optgroup label="Equipped">${Object.entries(state.gear).map(([slot,i])=>itemOption(i,slot)).join('')}</optgroup><optgroup label="Equipment stash">${state.bag.map(i=>itemOption(i,i.id)).join('')}</optgroup></select></div>
 <h3 class="itemTitle rar-${item.rarity}">${revealName(item)}</h3><p class="summaryText">${ref("PoEDB",poeUrl(source))}</p><p class="summaryText">${SLOT[item.slot][0]} · ${itemDescription(item)}${item.sockets?' · '+item.colors.slice(0,item.sockets).join(' '):''}</p>
 ${baseProperties(item).length?'<p class="notice">'+baseProperties(item).join(' · ')+'</p>':''}${itemAffixes(item)}${donors.length?`<div class="field"><label for="awakenerDonor">Awakener’s Orb donor</label><select id="awakenerDonor" data-donor><option value="">Select an influenced item</option>${donors.map(d=>`<option value="${d.id}" ${d.id===selectedDonor?'selected':''}>${revealName(d)} · ${d.influence} · Item level ${d.ilvl}</option>`).join('')}</select></div>`:''}${protectedMods?'<p class="notice">'+protectedMods+'</p>':''}${item.imprint?'<p class="notice">Imprint recorded.</p>':''}
 ${compare?'<p class="notice">If equipped · '+signed(compare.dps-stats.dps)+' DPS · '+signed(compare.ehp-stats.ehp)+' effective HP</p>':''}
 ${inBag?`<div class="buttonrow artisanActions">${equipButtons(item)}${btn(vendorReturn(item)?'Vendor Item':'Discard Item','salvage','warn',false,item.id)}</div>`:''}
 </section><section class="panel">${panelTitle('Crafting Recipes','◈')}<div class="craftTabs">${RECIPE_GROUPS.map(g=>btn(g,'craft-tab',g===craftGroup?'selected':'',false,g,`aria-pressed="${g===craftGroup}"`)).join('')}</div>
 ${item.mirrored?'<div class="notice">Mirrored</div>':item.corrupt?'<div class="notice">Corrupted. Tainted Currency recipes are available where applicable.</div>':''}<div class="recipeGrid">${recipes}</div></section>`;
}
function buildScreen(){
 const b=build(), points=passivePoints();
 return screenTitle(escapeHTML(state.characterName),`Level ${state.level} · ${PASSIVE_CLASSES[state.passiveTree.classId].name} · ${xpReadout()}`)+
 `<section class="panel">${panelTitle('Active Skill Gems','⚔')}${gemPanelBody()}</section>
 <section class="panel">${panelTitle('Passive Skill Tree','✧','<span class="tag">'+points+' available</span>')}<p class="summaryText">${PASSIVE_CLASSES[state.passiveTree.classId].name} · ${state.passiveTree.allocated.length} allocated</p>${btn('Open Passive Skill Tree','nav','primary',false,'passives')}</section>
 <section class="panel">${panelTitle('Attributes','◈')}${meter([['Strength',fmt(b.strength)],['Dexterity',fmt(b.dexterity)],['Intelligence',fmt(b.intelligence)]])}</section>
 <div class="grid2"><section class="panel">${panelTitle('Offense','⚔')}${meter([['Skill',b.gemName?b.gemName+' · gem level '+b.gemLevel+(b.gemQualityValue?' · +'+b.gemQualityValue+'% quality':'')+(b.gemBlocked.length?' · needs '+b.gemBlocked.join(', '):''):'None socketed'],(b.gemQuality&&b.gemQuality.length?['Gem quality',b.gemQuality.slice(0,3).join(' · ')]:null),['Effective DPS',fmt(b.dps)],['Physical Damage',fmt(b.power)],['Accuracy Rating',fmt(b.accuracy)],['Chance to Hit',pct(b.hit)],['Chance to Hit Unique Enemies',pct(b.uniqueHit)],[b.casts?'Casts per second':'Attacks per second',decimal(b.speed,2)],['Critical chance',pct(b.crit)],['Critical multiplier',pct(b.critMulti)],['Socket link multiplier',pct(1+b.support)]].filter(Boolean))}</section><section class="panel">${panelTitle('Defense','◈')}${meter([['Effective HP',fmt(b.ehp)],['Maximum Life',fmt(b.life)],['Energy Shield',fmt(b.energyShield)],['Armour',fmt(b.armour)],['Evasion Rating',fmt(b.evasion)],['Chance to Evade',pct(b.evade)],['Spell Suppression',pct(b.suppression)],['Spell Dodge',pct(b.spellDodge)],['Physical damage reduction',pct(b.reduction)],['Elemental resistance',pct(b.resistance)],['Chaos resistance',pct(b.chaosResist)],['Increased Item Rarity',pct(b.loot)]])}</section></div>
<section class="panel">${panelTitle('Resource','✧')}${meter([['Maximum Mana',fmt(b.mana)],['Mana regeneration',decimal(b.manaRegen,1)+' per second'],['Active gem mana cost',fmt(b.manaCost)],['Mana cost of casting',decimal(b.manaCost*b.speed,1)+' per second'],['Mana regeneration covers',b.manaRegen>=b.manaCost*b.speed?'full cost':pct(b.manaCost>0?b.manaRegen/(b.manaCost*b.speed):1)]])}</section>
 <section class="panel">${panelTitle('References','◉')}<p class="summaryText">PoEDB documents the item base types, currency effects, and Atlas mechanics used here. Clear times, passive skill values, and drop rates use this simulator’s model.</p><div class="buttonrow"><a class="btn subtle" href="https://poedb.tw/us/" target="_blank" rel="noopener noreferrer">PoEDB</a><a class="btn subtle" href="https://pathofbuilding.community/" target="_blank" rel="noopener noreferrer">Path of Building Community</a></div></section>`;
}
function stash(){
 const categorized=new Set(STASH_CATEGORIES.flatMap(([,,keys])=>keys));
 const extras=Object.keys(CURRENCY).filter(k=>!categorized.has(k));
 const sections=extras.length?[...STASH_CATEGORIES,['Other','◈',extras]]:STASH_CATEGORIES;
 const currencySection=([name,symbol,keys])=>{
  const shown=stashFilter==='Owned'?keys.filter(k=>amount(k)):keys;
  const count=shown.length===keys.length?`${keys.length}`:`${shown.length} / ${keys.length}`;
  return `<section class="panel stashSection">${panelTitle(name,symbol,`<span class="tag">${count}</span>`)}${shown.length?`<div class="stashGrid">${shown.map(cur).join('')}</div>`:'<p class="summaryText">Nothing here yet.</p>'}</section>`;
 };
 // One glyph tab bar runs the whole Stash: All, one square per currency section, then
 // Equipment and Gems. Corner count = how many things that tab opens; selecting a tab
 // shows only that part of the stash, All keeps the stacked view.
 const keptGems=storedGems().length;
 const currencyTypes=sections.reduce((n,[,,ks])=>n+ks.length,0);
 // Full names stay in the tooltip and the accessible label; the printed line under the
 // glyph is shortened so a long section name still fits its square.
 const shortName=n=>({'All sections':'All','All equipment':'All','Fossils & Resonators':'Fossils','Influence & Eldritch':'Influence','Enchantments':'Enchant','Veiled Crafting':'Veiled','Body Armour':'Body','Invitations':'Invites'}[n]||n);
 const stashTabButton=(label,symbol,key,count,unit)=>{
  const on=stashTab===key;
  return `<button type="button" class="stashTab${on?' active':''}" data-action="stash-tab" data-value="${key}" aria-pressed="${on}" title="${label}" aria-label="${label}${count?', '+count+' '+unit:''}"><span aria-hidden="true">${symbol}</span><i class="tabLabel" aria-hidden="true">${shortName(label)}</i>${count?`<i class="tabCount" aria-hidden="true">${count}</i>`:''}</button>`;
 };
 const tabRow=`<div class="stashTabs" role="group" aria-label="Stash sections">${stashTabButton('All sections','☰','all',currencyTypes+state.bag.length+keptGems,'things')}${sections.map(([name,symbol,keys])=>stashTabButton(name,symbol,name,keys.length,'types')).join('')}${stashTabButton('Equipment','⛁','Equipment',state.bag.length,'items')}${stashTabButton('Gems','⚔','Gems',keptGems,'gems')}</div>`;
 // One bag item as a compact tile: slot glyph, revealed name, rarity and item level.
 // Same data-action as the old two-line rows, so opening the item is unchanged.
 const equipmentTile=i=>`<button type="button" class="equipTile" data-action="forge-item" data-value="${i.id}"><span class="itemIcon" aria-hidden="true">${SLOT[i.slot][1]}</span><span><strong class="rar-${i.rarity}">${revealName(i)}</strong><small>${rarityLabel(i)} · ilvl ${i.ilvl}</small></span></button>`;
 const itemsOf=([,,slots])=>state.bag.filter(i=>slots.includes(i.slot));
 // Inside the Equipment view, the shelves keep their own category bar (All plus one glyph
 // per slot group), the same square-tab style one level down.
 const equipTabButton=(label,symbol,key)=>{
  const count=key==='all'?state.bag.length:itemsOf(STASH_EQUIPMENT.find(([name])=>name===key)).length;
  const on=stashEquipTab===key;
  return `<button type="button" class="stashTab${on?' active':''}" data-action="stash-equip-tab" data-value="${key}" aria-pressed="${on}" title="${label}" aria-label="${label}${count?', '+count+' items':''}"><span aria-hidden="true">${symbol}</span><i class="tabLabel" aria-hidden="true">${shortName(label)}</i>${count?`<i class="tabCount" aria-hidden="true">${count}</i>`:''}</button>`;
 };
 const equipTabRow=`<div class="stashTabs" role="group" aria-label="Equipment categories">${equipTabButton('All equipment','⛁','all')}${STASH_EQUIPMENT.map(([name,symbol])=>equipTabButton(name,symbol,name)).join('')}</div>`;
 const equipmentSection=([name,symbol,slots])=>{
  const items=itemsOf([name,symbol,slots]);
  // The selected category always renders its panel, empty included; the All view hides
  // empty shelves so the page stays short.
  if(!items.length&&stashEquipTab==='all')return '';
  return `<section class="panel stashSection">${panelTitle(name,symbol,`<span class="tag">${items.length}</span>`)}${items.length?`<div class="equipGrid">${items.map(equipmentTile).join('')}</div>`:'<p class="summaryText">Nothing here yet.</p>'}</section>`;
 };
 const equipPanels=(stashEquipTab==='all'?STASH_EQUIPMENT:STASH_EQUIPMENT.filter(([name])=>name===stashEquipTab)).map(equipmentSection).join('');
 // The Equipment view: the shelves panel, carrying its own category bar, then one panel
 // per shown category. An empty bag in the All view keeps the drop hint instead.
 const equipmentView=()=>state.bag.length||stashEquipTab!=='all'
  ? `<section class="panel">${panelTitle('Equipment','⛁','<span class="tag">'+state.bag.length+' / 42</span>')}${equipTabRow}</section>`+equipPanels
  : `<section class="panel">${panelTitle('Equipment','⛁','<span class="tag">0 / 42</span>')}${equipTabRow}<p class="summaryText">Equipment drops appear here after successful encounters.</p></section>`;
 // The Gems view: kept gems measured against the active gem. The panel hides itself when
 // nothing is kept, so the tab says so instead of opening an empty page.
 const gemsView=()=>gemComparisonPanel()||`<section class="panel">${panelTitle('Kept Gems vs Active Gem','⚔','<span class="tag">0</span>')}<p class="summaryText">No gems kept yet. Gems you keep from drops are compared with your active gem here.</p></section>`;
 // The selected tab decides what shows: one currency section, the Equipment shelves, the
 // kept gems, or - on All - everything stacked as before.
 const body=stashTab==='all'
  ? sections.map(currencySection).join('')+equipmentView()+gemComparisonPanel()
  : stashTab==='Equipment'?equipmentView()
  : stashTab==='Gems'?gemsView()
  : sections.filter(([name])=>name===stashTab).map(currencySection).join('');
 return screenTitle('Stash','Browse currencies, essences, fossils, Scarabs, invitations, equipment, and gems.')+
 `<div class="buttonrow">${btn(stashFilter==='All'?'Show Owned':'Show All','stash-filter','small')}</div>`+
 `<section class="panel">${panelTitle('Stash sections','☰',`<span class="tag">${sections.length+2}</span>`)}${tabRow}</section>`+
 body;
}

// Kept gems against the one currently powering the character: the same build() the
// Offense panel uses, simulated once per gem, so the number here is the number that
// would really land if you socketed it. Read-only here - socketing happens on Build.
function gemComparisonPanel(){
 const kept=storedGems();
 if(!kept.length)return '';
 const b=build();
 const current=getActiveSkillGem();
 const rows=kept.slice(0,16).map(gem=>{
  const d=GEM_DATA[gem.slug];if(!d)return '';
  const icon=gemIcon(gem.slug),q=Math.max(0,Math.min(20,gem.quality||0));
  const unmet=gemUnmet(gem,gemCharacter());
  const swap=unmet.length?null:gemSwapDps(gem);
  const delta=swap!==null&&b.dps>0?(swap-b.dps)/b.dps:null;
  const verdict=unmet.length?'<span class="tag failure">Cannot be used</span>'
   :delta===null?'<span class="tag">No socket to compare</span>'
   :`<span class="tag ${delta>0?'running':delta<0?'failure':''}">${delta>0?'+':''}${(delta*100).toFixed(1)}% DPS</span>`;
  return `<div class="gemRow${unmet.length?' blocked':''}">${icon?`<img class="gemicon" src="${icon}" alt="">`:''}<span><strong>${d.n}</strong><small>Lvl ${gem.level} · ${gemXpLabel(gemXpProgress(gem.slug,gem.level,gem.xp,gemCharacter()))} · Quality +${q}% · in your gem stash</small></span><span class="buttonrow gemActions">${verdict}</span></div>`;
 }).join('');
 const more=kept.length>16?`<p class="notice">${kept.length-16} more kept gems are listed on the Build screen.</p>`:'';
 return `<section class="panel">${panelTitle('Kept Gems vs Active Gem','⚔',current?`<span class="tag">${(GEM_DATA[current.gem.slug]||{}).n||'Gem'} · ${fmt(b.dps)} DPS</span>`:'<span class="tag">No active gem</span>')}<div class="gemList">${rows}</div>${more}<p class="notice">Each tag is the effective DPS this gem would give in place of your active gem. Socket them from the gem panel on the Build screen.</p><div class="buttonrow">${btn('Manage Gems','nav','small',false,'build')}</div></section>`;
}
const views={campaign,atlas,bosses:bossScreen,forge,build:buildScreen,passives:passiveScreen,stash,tracker,codex:codexScreen};
const activeFocus=element=>Object.entries(element?.dataset||{}).filter(([k])=>['action','value','map','scarab','selectItem','donor','treeSearch','treeJewel','atlasSearch','codexSearch'].includes(k));
function update(preserveFocus=true,keepTree=false){
 const focused=document.activeElement;
 const focus=preserveFocus?activeFocus(focused):null;
 if(!keepTree){
  hidePassiveTooltip();
  hideAtlasTooltip();
  hideCodexTooltip();
  treeRememberScroll();
  atlasRememberScroll();
  $('.shell').classList.toggle('tree-open',view==='passives'||view==='atlas');
 }
 renderShell();
 if(keepTree&&view==='passives'){
  refreshTreeCounters();
  $('#treeDetails').innerHTML=treeDetails();
 }else if(keepTree&&view==='atlas'){
  $('#atlasMapPanels').innerHTML=atlasMapPanels();
  $('#atlasLog').innerHTML=logPanel();
  refreshAtlasCounters();
  $('#atlasDetails').innerHTML=atlasDetails();
  renderLive();
 }else{
  treeScene=null;
  atlasScene=null;
  $('#screen').innerHTML=views[view]();
  renderLive();
  if(view==='passives')setupTreeView();
  else if(view==='atlas')setupAtlasView();
 }
 if(focus?.length&&document.activeElement!==focused){
  const match=[...document.querySelectorAll('button,select,input')].find(e=>!e.disabled&&focus.every(([key,value])=>e.dataset[key]===value));
  match?.focus({preventScroll:true});
 }
}
function openDialog(html){
 const d=$('#dialog');
 d.innerHTML=html;
 if(!d.open)d.showModal();
}
// The character slots, rendered inside Save & Settings: one honest row per slot with
// the real summary from that slot's save. Play on an empty slot boots creation into
// it, because switching only moves the active-slot key and reloads - boot already
// offers creation when the booted slot holds no save. Delete is offered only for a
// slot the page is not playing.
// A save is readable only in the browser storage of the address it was written from, and
// every address has its own: the deployed site, a local preview on a port, and a downloaded
// copy opened as a file are three separate, mutually invisible sets. Naming which one this
// page is reading is the only way a player can tell an empty set from a lost character.
function saveHome(){
 // The page script is also loaded headless in the test vm, where there is no location at
 // all, so read it defensively rather than assume a browser.
 const here=typeof location==='object'?location:{};
 if(here.protocol==='file:')return 'a copy opened from a file on this computer';
 return here.host||'this browser';
}
// The raw bytes under a slot key, without judging them. A save this version refuses still
// occupies the key, and the difference between an empty slot and a refused one is the
// difference between a free slot and the only copy of a character.
const slotBytes=n=>{try{return localStorage.getItem(slotKey(n));}catch(e){return null;}};
function characterRows(){
 const active=activeSlot();
 const rows=[];
 for(let n=1;n<=CHARACTER_SLOTS;n++){
  const held=readSlot(n);
  // Never call a refused save "not yet created": that is the label that talks a player into
  // creating over the only copy. Say what the slot actually holds.
  const unreadable=!held&&slotBytes(n)!==null;
  const info=held?`${escapeHTML(held.characterName)} · Level ${held.level} · Act ${roman[Math.min(held.act,9)]} · ${PASSIVE_CLASSES[held.passiveTree?.classId]?.name||'Exile'}`
   :unreadable?'Holds data this version cannot read. Creating here would replace it.'
   :'Not yet created';
  // An unreadable slot still has to be reachable, so it keeps a way in - but the copy
  // of its bytes comes first, and the create button is marked as the destructive one.
  const actions=n===active?(state?'<span class="tag running">Playing</span>':'<span class="tag">Booted into this slot</span>')
   :unreadable?btn('Save a copy','slot-dump','',false,String(n))
     +btn('Create here','character-play','warn',false,String(n))
   :btn(held?'Play':'Create','character-play','',false,String(n))
    +(held?btn('Delete','character-delete','warn',false,String(n)):'');
  rows.push(`<div class="characterRow${n===active?' active':''}"><span><strong>Character ${n}</strong><small>${info}</small></span><div class="buttonrow">${actions}</div></div>`);
 }
 return rows.join('');
}
function settings(){
 return `${panelTitle(state?'Save & Settings':'Import Save','⚙',btn('Close','close-dialog','small'))}
 ${state?`<p class="summaryText">Progress is saved in this browser for <strong>${escapeHTML(saveHome())}</strong>. Every web address and every browser keeps its own set of saves, so a downloaded copy of this page starts empty. Active areas can generate up to eight hours of offline progress.</p>`:`<p class="summaryText">No save was found in Character ${activeSlot()} of <strong>${escapeHTML(saveHome())}</strong>. Every web address and every browser keeps its own set of saves, so a downloaded copy of this page starts empty. The slots below show what this address does hold; Import Save brings a save in from anywhere.</p>`}
 <div class="subHead">Characters</div>${characterRows()}
 <label for="saveData">Save data</label><textarea id="saveData" aria-label="Save data" spellcheck="false" placeholder="Paste saved JSON here to import."></textarea><div class="buttonrow">
 ${state?btn('Show Save Data','export')+btn('Download Save','download'):''}${btn('Import Save','import')}${location.protocol!=='file:'?btn('Download HTML Game','download-game'):''}${state?btn('New Character','reset-confirm','warn'):''}</div>`;
}
// Skill gem roster panel: socketed gems with activate/remove, per-empty-socket
// pickers over all 564 PoEDB gems (search-capped, socket-colour filtered). The
// gems.js helpers run at render/click time, after every module has evaluated.
const GEM_SOCKET_NAMES={R:'Red',G:'Green',B:'Blue',W:'White'};
const GEM_PICKER_CAP=60;
let gemPicker=null;
function findGemHostItem(id){
 for(const item of Object.values(state.gear))if(item&&item.id===id)return item;
 return state.bag.find(i=>i.id===id)||null;
}
function gemSocketRef(value){
 const hash=String(value).indexOf('#');if(hash<0)return null;
 const item=findGemHostItem(String(value).slice(0,hash)),socket=Number(String(value).slice(hash+1));
 return item&&Number.isInteger(socket)&&socket>=0&&socket<(item.sockets||0)?{item,socket}:null;
}
function gemRequirementText(need){
 return need?[need.level?'Lvl '+need.level:'',need.str?need.str+' Str':'',need.dex?need.dex+' Dex':'',need.int?need.int+' Int':''].filter(Boolean).join(' · '):'';
}
// What the supports in this item do to this skill gem, in the game's own words. The engine
// already decided which of them apply (tags, requirements, the level cap, exclusion pairs),
// so the screen only has to say which and why - a support that silently did nothing would be
// the one thing a player could not debug from a damage number.
function gemSupportNotes(item,socket,gem,who){
 if(gemIsSupport(gem.slug))return '';
 const rules=supportRules({item,socket,gem},gem,who);
 if(!rules.links.length)return '';
 return rules.links.map(link=>`<small class="gemDesc${link.applies?'':' gemWarn'}">${link.name} Lvl ${link.level}: ${link.applies?'applied':'not applied - '+link.why}${link.lines.length?` · ${link.lines.join(' ')}`:''}${link.applies&&link.gate?` · part of it skipped: it ${link.gate}`:''}</small>`).join('');
}
function gemPanelBody(){
 const socketed=getSocketedGems();
 // Every gem is measured against this character once, not once per row.
 const who=gemCharacter();
 const rows=socketed.map(({item,slot,socket,gem})=>{
  const d=GEM_DATA[gem.slug];if(!d)return '';
  const icon=gemIcon(gem.slug),active=state.activeGemId===gem.id,xpText=gemXpLabel(gemXpProgress(gem.slug,gem.level,gem.xp,who));
  const desc=gemDescription(gem.slug);
  const q=Math.max(0,Math.min(20,gem.quality||0)),qualityRows=typeof GEM_QUALITY==='object'?GEM_QUALITY[gem.slug]:null;
  const qe=gemQualityEffects(gem);
  // A support's quality sentence is applied only where this game has a channel for it, and the test
  // is on the GEM_QUALITY rows, never on the interpolated sentences gemQualityEffects renders: a
  // sentence is a string, and asking the row predicate about a string calls every row dead.
  const qRows=(typeof GEM_QUALITY==='object'&&GEM_QUALITY[gem.slug])||[];
  // One quality sentence at a time: the ones this engine has a channel for print as a bonus, the
  // rest have to say they change nothing, or the player reads a bonus they are not getting.
  const qualityText=qe&&qe.lines.length
    ?qe.lines.map((line,i)=>line+(gemIsSupport(gem.slug)&&typeof gemQualityLive==='function'&&!gemQualityLive(qRows[i])?' (changes nothing yet)':'')).join(' · ')
    :'';
  // The requirement is printed only when the character does not meet it: that row already carries a
  // warning line, and a gem that works has nothing to apologise for. Where the character is the
  // reason a gem stopped levelling, the XP readout says so instead.
  const unmet=gemUnmet(gem,who),wants=unmet.length?gemRequirementText(gemRequirements(gem.slug,gem.level)):'';
  return `<div class="gemRow${active?' active':''}${unmet.length?' blocked':''}">${icon?`<img class="gemicon" src="${icon}" alt="">`:''}<span><strong>${d.n}</strong><small>Lvl ${gem.level} · ${slot} socket ${socket+1} (${GEM_SOCKET_NAMES[item.colors[socket]]||item.colors[socket]}) · ${xpText}${d.c==='X'?' · colourless':(gemMatchesSocket(gem.slug,item.colors[socket])?'':' · off-colour')}${wants?' · wants '+wants:''} · Quality +${q}%</small>${unmet.length?`<small class="gemWarn">You still need ${unmet.join(', ')} to use this gem. It is socketed but does nothing.</small>`:''}${q&&qe?`<small class="gemDesc">Quality +${q}% · ${qualityText}</small>`:''}${desc?`<small class="gemDesc">${desc}</small>`:''}${gemSupportNotes(item,socket,gem,who)}</span><span class="buttonrow gemActions">${gemIsSupport(gem.slug)?'<span class="tag">Support</span>':unmet.length?'<span class="tag failure">Cannot be used</span>':(active?'<span class="tag">Active</span>':btn('Set Active','gem-activate','primary',false,gem.id))}${q<20&&qualityRows&&qualityRows.length&&amount('prism')>0?btn('Use Prism','gem-prism','small',false,item.id+'#'+socket):''}${btn('Remove','gem-remove','warn',false,item.id+'#'+socket)}</span></div>`;
 }).join('');
 const free=freeGemSockets();
 const empty=free.map(({item,socket:i})=>`<button type="button" class="stageBtn" data-action="gem-pick" data-value="${item.id}#${i}"><span><strong>Socket a Gem</strong><small>${revealName(item)} · socket ${i+1} (${GEM_SOCKET_NAMES[item.colors[i]]||item.colors[i]})</small></span></button>`);
 // Kept (unsocketed) gems: same rows as socketed ones, but placed into a free socket
 // instead of set active, and a prismatic step is still allowed on them.
 const kept=storedGems().map(gem=>{
  const d=GEM_DATA[gem.slug];if(!d)return '';
  const icon=gemIcon(gem.slug),q=Math.max(0,Math.min(20,gem.quality||0)),qualityRows=typeof GEM_QUALITY==='object'?GEM_QUALITY[gem.slug]:null;
  const qe=gemQualityEffects(gem);
  const qRows=(typeof GEM_QUALITY==='object'&&GEM_QUALITY[gem.slug])||[];
  // A support's quality sentence is applied only where this game has a channel for it, and the test
  // is on the GEM_QUALITY rows, never on the interpolated sentences gemQualityEffects renders: a
  // sentence is a string, and asking the row predicate about a string calls every row dead.
  const qualityText=qe&&qe.lines.length
    ?qe.lines.map((line,i)=>line+(gemIsSupport(gem.slug)&&typeof gemQualityLive==='function'&&!gemQualityLive(qRows[i])?' (changes nothing yet)':'')).join(' · ')
    :'';
  // The requirement is printed only when the character does not meet it: that row already carries a
  // warning line, and a gem that works has nothing to apologise for. Where the character is the
  // reason a gem stopped levelling, the XP readout says so instead.
  const unmet=gemUnmet(gem,who),wants=unmet.length?gemRequirementText(gemRequirements(gem.slug,gem.level)):'';
  const places=free.map(({item,socket})=>btn('Into '+revealName(item)+' #'+(socket+1),'gem-keep-socket','small',false,gem.id+'#'+item.id+'#'+socket)).join('');
  return `<div class="gemRow${unmet.length?' blocked':''}">${icon?`<img class="gemicon" src="${icon}" alt="">`:''}<span><strong>${d.n}</strong><small>Lvl ${gem.level} · in your gem stash · ${gemXpLabel(gemXpProgress(gem.slug,gem.level,gem.xp,who))}${wants?' · wants '+wants:''} · Quality +${q}%</small>${unmet.length?`<small class="gemWarn">You still need ${unmet.join(', ')} before this gem can be used.</small>`:''}${q&&qe?`<small class="gemDesc">Quality +${q}% · ${qualityText}</small>`:''}</span><span class="buttonrow gemActions">${places}${q<20&&qualityRows&&qualityRows.length&&amount('prism')>0?btn('Use Prism','gem-keep-prism','small',false,gem.id):''}${btn('Destroy','gem-keep-discard','warn',false,gem.id)}</span></div>`;
 }).join('');
 return `<div class="gemList">${rows||'<p class="notice">No gems socketed yet. Use a socket below to choose any of the '+Object.keys(GEM_DATA).length+' PoEDB skill gems.</p>'}</div>`+
  (empty.length?`<div class="grid2 gemSocketGrid">${empty.join('')}</div>`:'')+
  (kept?`<h3 class="sectionTitle">Gem Stash</h3><div class="gemList">${kept}</div>`:'')+
    '<p class="notice">The active gem powers your damage. Any gem fits any socket colour · the colour is only a hint about the stats a gem wants. Gems are socketed into the gear you are wearing - a socket on an item kept in the Stash is not offered. A gem whose requirements you do not meet stays socketed but does nothing until you grow into it. Gems gain XP from runs. Spend a Gemcutter\'s Prism on a socketed gem to improve its quality up to +20% - the quality lines under each gem are what that changes. Removing a gem keeps it in the gem stash below, where it waits for a free socket on your equipped gear and can gain quality there too.</p>'+
  `<p class="notice">Legacy stance skills (kept for save compatibility):</p><div class="grid2">${Object.entries(SKILLS).map(([k,[name,desc]])=>`<button type="button" class="stageBtn ${k===state.skills?'active':''}" data-action="skill" data-value="${k}" aria-pressed="${k===state.skills}"><span><strong>${name}</strong><small>${desc}</small></span></button>`).join('')}</div>`;
}
function gemPickerDialog(){
 if(!gemPicker)return '';
 const color=gemPicker.item.colors[gemPicker.socket];
 return panelTitle('Socket a Gem','⚔',btn('Cancel','close-dialog','small'))+
  `<p class="summaryText">${revealName(gemPicker.item)} · socket ${gemPicker.socket+1} (${GEM_SOCKET_NAMES[color]||color}). Any gem fits any socket; colour only marks the stats a gem wants.</p>`+
  `<div class="field"><label for="gemSearchInput">Search gems</label><input id="gemSearchInput" type="search" data-gem-search autocomplete="off" placeholder="Name, slug or tag"></div>`+
  '<div class="gemList" id="gemResults">'+gemPickerResults()+'</div>';
}
function gemPickerResults(){
 if(!gemPicker)return '';
 const color=gemPicker.item.colors[gemPicker.socket],query=gemPicker.query.trim().toLowerCase();
   const hits=Object.entries(GEM_DATA).filter(([slug,d])=>!query||(d.n+' '+slug+' '+d.t.join(' ')).toLowerCase().includes(query));
   // Measured once: 825 listings (564 skills, 261 supports) must not each call build().
   const who=gemCharacter();
   // Gems this character can actually use come first, then the colour matches, then by name.
   const rank=slug=>(gemUnmet(makeGem(slug,GEM_DATA[slug].l),who).length?2:0)+(gemMatchesSocket(slug,color)?0:1);
   const matches=hits.sort((a,b)=>(rank(a[0])-rank(b[0]))||a[1].n.localeCompare(b[1].n));
 const rows=matches.slice(0,GEM_PICKER_CAP).map(([slug,d])=>{
  const icon=gemIcon(slug),desc=gemDescription(slug);
  const need=gemRequirements(slug,d.l),unmet=gemUnmet(makeGem(slug,d.l),who),wants=gemRequirementText(need);
  return `<button type="button" class="gemRow gemPick${unmet.length?' blocked':''}" data-action="gem-socket" data-value="${slug}">${icon?`<img class="gemicon" src="${icon}" alt="">`:''}<span><strong>${d.n}</strong><small>Lvl ${d.l} · ${d.c==='X'?'Colourless':GEM_SOCKET_NAMES[d.c]||d.c}${gemMatchesSocket(slug,color)?'':' · off-colour'} · ${d.t.join(', ')}${wants?' · wants '+wants:''}${gemIsSupport(slug)?' · support: modifies the skill gem in this item':''}</small>${unmet.length?`<small class="gemWarn">You need ${unmet.join(', ')} to use it.</small>`:''}${desc?`<small class="gemDesc">${desc.length>140?desc.slice(0,140)+'…':desc}</small>`:''}</span></button>`;
 }).join('');
 return `<p class="notice">${matches.length} matching gem${matches.length===1?'':'s'}${matches.length>GEM_PICKER_CAP?' · showing the first '+GEM_PICKER_CAP:''}</p>`+(rows||'<p class="notice">No gems match this search.</p>');
}

function afterAction(){save();update();}
function setView(next){view=next;window.scrollTo({top:0,behavior:'instant'});}
function focusScreenHeading(){
 const heading=$('#main h1');
 heading.setAttribute('tabindex','-1');
 heading.focus({preventScroll:true});
}
// Opening an entry, and going back from one, is a page change: both repaint #screen from the first
// row, so both start at the top with the new heading focused rather than at a scroll position that
// now belongs to different content.
function codexScreenTop(){
 window.scrollTo({top:0,behavior:'instant'});
 focusScreenHeading();
}
function showCharacterCreation(){
 const creation=$('#characterCreation');
 const classes=Object.entries(PASSIVE_CLASSES).map(([key,{name,str,dex,int}])=>`<label class="classChoice"><input type="radio" name="classId" value="${key}" required>
  <span><strong>${name}</strong><small>${str} STR · ${dex} DEX · ${int} INT</small>
  ${key==='scion'?'<small>Starts at the centre of the tree</small>':''}</span></label>`).join('');
 hidePassiveTooltip();
 hideAtlasTooltip();
 $('.shell').hidden=true;
 // The slot being created into can still hold save data this version refuses to read.
 // That warning belongs at the one place holding the button which would replace it, so the
 // copy is offered before the destructive step, not after.
 const stuck=slotBytes(activeSlot())!==null;
 creation.innerHTML=`<header class="hero creationHero"><span class="eyebrow">✧ Atlas of Worlds</span><h1 tabindex="-1">Create your exile</h1><p>Your class sets your starting attributes and where you begin on the shared Passive Skill Tree.</p></header>
 ${stuck?`<div class="panel">Character ${activeSlot()} of <strong>${escapeHTML(saveHome())}</strong> already holds save data that this version cannot read. Save that copy before creating here, so none of it is lost. ${btn('Save a copy','slot-dump','',false,String(activeSlot()))}</div>`:''}
 <form id="characterForm" class="panel">
 <fieldset class="classField"><legend class="sectionTitle">Choose a class</legend><div class="classGrid">${classes}</div></fieldset>
 <div class="field creationName"><label for="characterName">Character name</label>
 <input id="characterName" name="characterName" type="text" maxlength="23" required pattern="${CHARACTER_NAME_PATTERN}" aria-describedby="characterNameHint" autocomplete="off" spellcheck="false">
 <small id="characterNameHint">3–23 letters or underscores.</small></div>
 ${state?`<p class="summaryText">Creating this character replaces ${escapeHTML(state.characterName)} in Character ${activeSlot()}. The other slots keep their own saves.</p>`:(stuck?'':`<p class="summaryText">No character was found in Character ${activeSlot()} of <strong>${escapeHTML(saveHome())}</strong>. Slots, web addresses and browsers each hold their own set of saves: another slot is listed under ⚙, and Import Save brings a save over from anywhere.</p>`)}
 <div class="buttonrow"><button type="submit" class="btn primary">Create Character</button>
 ${state?btn('Cancel','cancel-creation','subtle'):btn('Import an existing save','settings','subtle')}</div></form>`;
 creation.hidden=false;
 window.scrollTo({top:0,behavior:'instant'});
 creation.querySelector('h1').focus({preventScroll:true});
 $('#characterForm').addEventListener('submit',event=>{
  event.preventDefault();
  const fields=new FormData(event.currentTarget);
  const name=fields.get('characterName'), classId=fields.get('classId');
  if(!validCharacterName(name)||!Object.hasOwn(PASSIVE_CLASSES,classId))return;
  enterCharacter(starter(name,classId));
 });
}
function enterCharacter(next){
 state=next;
 selectedItem='weapon';
 selectedDonor='';
 Object.assign(treeView,{selection:'',option:'',zoom:.5,query:'',scroll:null,center:null});
 Object.assign(atlasView,{selection:'',zoom:.5,query:'',scroll:null,center:null});
 pobPreview.highlights.clear();
 $('#screen').replaceChildren();
 $('#characterCreation').hidden=true;
 $('.shell').hidden=false;
 setView('campaign');
 afterAction();
 focusScreenHeading();
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action]');
 if(!button||button.disabled)return;
 const action=button.dataset.action,value=button.dataset.value??'';
 let error='';
 switch(action){
  case 'nav':if(Object.hasOwn(views,value))setView(value);break;
   // The Codex is read-only, so its actions only move the shelf, the page and the search box.
  case 'codex-path':codexNavigate(value);break;
  case 'codex-open':{
   // A row clicked from a search or a section overview moves onto the shelf that holds it and
   // opens there, so the entry always sits under the path it was found on. The entry replaces the
   // shelf list now, so the view starts at the top of it and the keyboard lands on its heading.
   const leaf=button.dataset.codexLeaf||codexPath;
   if(leaf.includes('/')&&leaf!==codexPath){codexPath=leaf;codexShown=CODEX_PAGE;codexOpen=value;}
   else codexOpen=codexOpen===value?'':value;
   afterAction();
   codexScreenTop();
   return;
  }
  case 'codex-close':{
   // Back to the shelf the entry came from, with the search words the player typed still in the box.
   codexOpen='';
   afterAction();
   codexScreenTop();
   return;
  }
  case 'codex-more':codexShown+=CODEX_PAGE;break;
    // Widening a search keeps the words the player typed; only the breadcrumb and a path chip
    // reset them.
  case 'codex-search-all':codexPath=value;codexOpen='';codexShown=CODEX_PAGE;break;
  case 'codex-clear':codexQuery='';break;
  case 'act':if(actUnlocked(Number(value)))state.act=Number(value);break;
  case 'view-stages':$('#stages').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return;
   // break, not return: the tail of this handler calls afterAction(), and afterAction()
   // is what renders views[view]() into #screen. A view switch that returns early changes
   // `view` and paints nothing, so the button looked dead.
   case 'view-tracker':setView('tracker');break;
   case 'run-area':error=start('campaign',state.act,state.map,Number(value));break;
   case 'claim-quest':error=claimCampaignQuest(state.act,Number(value));break;
   // Same turn-in, from the tracker: the value carries "act|stage" because the tracker shows
   // every unlocked act at once and state.act is only the act the Campaign screen is on.
   case 'tracker-claim':{
    const [trackerAct,trackerStage]=String(value).split('|').map(Number);
    error=claimCampaignQuest(trackerAct,trackerStage);
    break;
   }
   case 'bandit-choice':error=chooseBandit(value);break;
  case 'map-run':error=start('map',state.map.tier-1);break;
  case 'boss-run':error=start('boss',Number(value));break;
  case 'stop':state.active=null;log('Left area.','■','blue');break;
  case 'map-roll':
   if(state.map.rarity!=='rare')return;
   if(!spend('flux'))error='Rerolling requires one Chaos Orb.';
   else state.map.mods=mapRoll(state.map.rarity);
   break;
  case 'atlas-node':
  case 'atlas-find':{
   atlasSelect(value,action==='atlas-find');
   if(button.closest('#atlasResults'))atlasView.query='';
   refreshAtlasSelection();
   const search=$('#atlasSearch');
   if(!atlasView.query&&search?.value){search.value='';$('#atlasResults').innerHTML='';}
   const node=[...$('#atlasNodes').querySelectorAll('button')].find(node=>node.dataset.value===value);
   node?.focus({preventScroll:true});
   if(action==='atlas-node'&&event.pointerType==='touch')showAtlasTooltip(node);
   return;
  }
  case 'atlas-zoom':atlasZoom(value);return;
  case 'atlas-allocate':
  case 'atlas-refund':{
   error=action==='atlas-allocate'?allocateAtlas(value):refundAtlas(value);
   if(error){notify(error);return;}
   save();renderLive();refreshAtlasCounters();refreshAtlasSelection();return;
  }
  case 'forge-item':selectedItem=value;setView('forge');break;
  case 'craft-tab':craftGroup=value;break;
  case 'craft':{
   const item=selected();
   if(item){error=craft(item,Number(value),donorItem());if(!error)notify(RECIPES[Number(value)].name+' applied.');}
   break;
  }
  case 'equip':{
   const [id,hint]=String(value).split('|');
   const idx=state.bag.findIndex(i=>i.id===id);
   if(idx<0)return;
   const item=state.bag[idx];
   // A ring fits either ring slot: the button names the one it should replace.
   const target=equipTarget(item,hint,selectedItem);
   state.bag[idx]=state.gear[target];state.gear[target]=item;selectedItem=target;
   log('Equipped '+rarityLabel(item)+' '+revealName(item)+'.','⚔','green');notify('Equipped '+rarityLabel(item)+' '+revealName(item)+'.');
   break;
  }
  case 'salvage-confirm':{
   const item=state.bag.find(i=>i.id===value);
   if(!item)return;
   const reward=vendorReturn(item);
   state.bag=state.bag.filter(i=>i.id!==value);selectedItem=item.slot;
   $('#dialog').close();
   if(reward){give(...reward);log('Vendor recipe · '+reward[1]+' × '+CURRENCY[reward[0]][0]+'.','⚒','gold');}
   else log('Discarded '+revealName(item)+'.','⚒','gold');
   break;
  }
  case 'salvage':{
   const item=selected(),reward=item&&vendorReturn(item);
   if(!item)return;
   const title=reward?'Vendor Item':'Discard Item';
   const desc=reward?'Sell '+revealName(item)+' for '+reward[1]+' × '+CURRENCY[reward[0]][0]+'.':'Discard '+revealName(item)+'?';
   openDialog(`${panelTitle(title,'⚒',btn('Cancel','close-dialog','small'))}<p class="summaryText">${desc}</p>${btn(title,'salvage-confirm','warn',false,value)}`);
   return;
  }
  case 'skill':if(Object.hasOwn(SKILLS,value))state.skills=value;break;
  case 'gem-activate':error=setActiveGem(value);break;
  case 'gem-remove':{
   const ref=gemSocketRef(value);
   if(!ref)break;
   const gem=unsocketGem(ref.item,ref.socket);
   if(gem&&GEM_DATA[gem.slug])log('Removed '+GEM_DATA[gem.slug].n+' gem \u00b7 kept in your gem stash.','\u2694','blue');
   break;
  }
  case 'gem-prism':{
   const ref=gemSocketRef(value);
   if(!ref)break;
   error=useGemcutter(ref.item.gems?.[ref.socket]);
   break;
  }
  // Kept (unsocketed) gems, listed under the gem panel: place, prism or destroy.
  case 'gem-keep-socket':{
   const[gemId,itemId,socket]=String(value).split('#');
   error=socketStashGem(gemId,itemId,Number(socket));
   break;
  }
  case 'gem-keep-prism':error=useGemcutter(findStashGem(value));break;
  case 'gem-keep-discard':error=discardStashGem(value);break;
  case 'gem-pick':{
   const ref=gemSocketRef(value);
   if(!ref||ref.item.gems?.[ref.socket])return;
   gemPicker={...ref,query:''};
   openDialog(gemPickerDialog());
   $('#gemSearchInput')?.focus();
   return;
  }
  case 'gem-socket':{
   if(!gemPicker)return;
   const gem=makeGem(value,1,0);
   if(!gem){notify('Unknown gem.');return;}
   error=socketGem(gemPicker.item,gemPicker.socket,gem);
   if(!error){
    if(!state.activeGemId)setActiveGem(gem.id);
    log('Socketed '+GEM_DATA[value].n+' into '+revealName(gemPicker.item)+'.','\u2694','blue');
    gemPicker=null;
    $('#dialog').close();
   }
   break;
  }
  case 'tree-node':
  case 'tree-find':{
   treeSelect(value,action==='tree-find');
   if(button.closest('.treeResults'))treeView.query='';
   refreshTreeSelection();
   const search=$('#passiveSearch');
   if(!treeView.query&&search.value){search.value='';$('#treeResults').innerHTML='';}
   const node=[...$('#treeNodes').querySelectorAll('button')].find(node=>node.dataset.value===value);
   node?.focus({preventScroll:true});
   if(action==='tree-node'&&event.pointerType==='touch')showPassiveTooltip(node);
   return;
  }
  case 'tree-option':
   treeView.option=value;
   $('#treeDetails').innerHTML=treeDetails();
   [...$('#treeDetails').querySelectorAll('.treeOption')].find(node=>node.dataset.value===value)?.focus();
   return;
  case 'tree-zoom':treeZoom(value);return;
  case 'pob-open':openDialog(pobDialogContent());$('#pobInput').focus();return;
  case 'pob-inspect':void inspectPobBuild(button);return;
  case 'pob-highlight':highlightPobBuild(value);return;
  case 'pob-clear':pobPreview.highlights.clear();update(false);return;
  case 'tree-allocate':
  case 'tree-refund':{
   error=action==='tree-allocate'?allocatePassive(value,treeView.option):refundPassive(value);
   if(action==='tree-refund')treeView.option='';
   if(error){notify(error);return;}
   save();renderLive();refreshTreeCounters();refreshTreeSelection();return;
  }
  case 'stash-filter':stashFilter=stashFilter==='All'?'Owned':'All';break;
  case 'stash-equip-tab':stashEquipTab=value;break;
  case 'stash-tab':stashTab=value;break;
  case 'settings':openDialog(settings());return;
  case 'log':openDialog(panelTitle('Activity History','✧',btn('Close','close-dialog','small'))+logPanel(30).match(/<ul[\s\S]*<\/ul>/)[0]);return;
  case 'close-dialog':$('#dialog').close();return;
  case 'export':{
   save();const area=$('#saveData');area.value=JSON.stringify(state);area.select();return;
  }
  case 'download-game':{
   fetch(location.href).then(response=>{if(!response.ok)throw Error('Unavailable');return response.blob();}).then(blob=>{
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);link.download='atlas-of-worlds.html';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
   }).catch(()=>notify('The game download is unavailable.'));
   return;
  }
  case 'download':{
   save();const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='atlas-of-worlds-save.json';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return;
  }
  // A slot holding bytes this version refuses still holds the only copy of a character.
  // Handing over those exact bytes keeps that copy while a later version may read it again,
  // which is what creating in that slot would destroy.
  case 'slot-dump':{
   const n=Number(value),raw=heldSlot(n)?slotBytes(n):null;
   if(raw===null){notify('That slot holds no save data.');return;}
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a.download='atlas-of-worlds-character-'+n+'-as-saved.json';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return;
  }
   case 'import':{
    let imported;
    try{
     imported=migrate(JSON.parse($('#saveData').value));
     if(!validSave(imported))throw Error('Invalid save');
    }catch(e){notify('The save data is invalid.');return;}
    $('#dialog').close();
    enterCharacter(imported);
    notify('Game save imported.');
    return;
   }
   case 'reset-confirm':openDialog(`${panelTitle('New Character','⚙',btn('Cancel','settings','small'))}<p class="summaryText">Creating a new character replaces ${escapeHTML(state.characterName)} in Character ${activeSlot()}. The other slots keep their own saves.</p>${btn('Open Character Creation','reset','warn')}`);return;
   case 'reset':$('#dialog').close();showCharacterCreation();return;
   // A switch writes the current save, moves the active-slot key and reloads, so the
   // new character boots through the normal path - validation and offline progress and,
   // for an empty slot, character creation - exactly like any other visit.
   case 'character-play':{
    const n=Number(value);
    if(!state||!heldSlot(n)||n===activeSlot())return;
    // Works for both buttons: Play moves to a held save, Create moves to an empty
    // slot, where boot opens character creation. save() stays silent from the
    // moment the switch starts until the page reloads.
    if(!switchToSlot(n))notify('The browser is blocking save data.');
    return;
   }
   case 'character-delete':{
    const n=Number(value),held=state&&heldSlot(n)&&n!==activeSlot()?readSlot(n):null;
    if(!held)return;
    openDialog(`${panelTitle('Delete Character','⚙',btn('Cancel','settings','small'))}<p class="summaryText">${escapeHTML(held.characterName)} and all of this character's progress will be deleted. The empty slot can hold a new character.</p>${btn('Delete Character','character-delete-confirm','warn',false,String(n))}`);return;
   }
   case 'character-delete-confirm':{
    if(!state||!deleteSlot(Number(value))){notify('That character cannot be deleted.');return;}
    notify('Character deleted.');
    openDialog(settings());return;
   }
   case 'cancel-creation':
    $('#characterCreation').hidden=true;
    $('.shell').hidden=false;
    update(false,Boolean(treeScene||atlasScene));
    focusScreenHeading();
    return;
  default:return;
 }
 if(error){notify(error);return;}
 afterAction();
});
document.addEventListener('change',event=>{
 const element=event.target;
 if(Object.hasOwn(element.dataset,'pobSpec')){
  const index=Number(element.value);
  if(pobPreview.report?.specs[index]){
   pobPreview.index=index;
   $('#pobReport').innerHTML=pobReportContent();
   $('#pobSpec').focus();
  }
  return;
 }
 if(Object.hasOwn(element.dataset,'treeJewel')){
  const error=socketPassiveJewel(treeSelected().id,element.value);
  if(error){notify(error);return;}
 }else if(Object.hasOwn(element.dataset,'selectItem')){selectedItem=element.value;selectedDonor='';}
 else if(Object.hasOwn(element.dataset,'donor'))selectedDonor=element.value;
 else if(element.dataset.scarab){
  const k=element.dataset.scarab;
  state.map.scarabs=state.map.scarabs.filter(x=>x!==k);
  if(element.checked)state.map.scarabs.push(k);
 }else if(element.dataset.map){
  const k=element.dataset.map;
  if(k==='tier'||k==='quality')state.map[k]=Number(element.value);
  else if(k==='repeat'){state.map.repeat=element.checked;if(state.active?.mode==='map')state.active.map.repeat=element.checked;}
  else if(k==='rarity'){state.map.rarity=element.value;state.map.mods=mapRoll(element.value);}
 }else return;
 afterAction();
});
document.addEventListener('input',event=>{
 if(Object.hasOwn(event.target.dataset,'atlasSearch')){
  hideAtlasTooltip();
  atlasView.query=event.target.value;
  $('#atlasResults').innerHTML=atlasSearchResults();
  updateTreeQuery(atlasScene,atlasView.query.trim().toLowerCase(),atlasNodeMatches);
  return;
 }
 if(Object.hasOwn(event.target.dataset,'gemSearch')){
  if(gemPicker)gemPicker.query=event.target.value;
  const box=$('#gemResults');
  if(box)box.innerHTML=gemPickerResults();
  return;
 }
 if(Object.hasOwn(event.target.dataset,'codexSearch')){
  // Only the list below the search box and the buttons beside it are repainted, so the caret
  // survives a keystroke: the input node itself is never replaced.
  codexQuery=event.target.value;codexOpen='';codexShown=CODEX_PAGE;
  // The keystroke replaces the rows, and a preview anchored to a row that is no longer there would
  // keep showing an entry the new list does not contain.
  hideCodexTooltip();
  const box=$('#codexBody');
  if(box)box.innerHTML=codexBody();
  const tools=$('#codexTools');
  if(tools)tools.innerHTML=codexSearchTools();
  return;
 }
 if(!Object.hasOwn(event.target.dataset,'treeSearch'))return;
 hidePassiveTooltip();
 treeView.query=event.target.value;
 $('#treeResults').innerHTML=treeSearchResults();
 updateTreeQuery(treeScene,treeView.query.trim().toLowerCase(),(node,query)=>passiveNodeMatches(node,query,state.passiveTree));
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape')return;
 hidePassiveTooltip();hideAtlasTooltip();hideCodexTooltip();
 // A preview alone just closes. An open entry is a page of its own, so Escape leaves it the way the
 // Back button does, with the search words the player typed kept.
 if(codexOpen&&view==='codex'){codexOpen='';window.scrollTo({top:0,behavior:'instant'});update();}
});
document.addEventListener('pointerdown',event=>{
 if(passiveTooltipAnchor&&!event.target.closest(passiveNodeSelector+', #passiveTooltip'))hidePassiveTooltip();
 if(atlasTooltipAnchor&&!event.target.closest(atlasNodeSelector+', #atlasTooltip'))hideAtlasTooltip();
 if(codexTooltipAnchor&&!event.target.closest(codexRowSelector+', #codexTooltip'))hideCodexTooltip();
});
// A Codex row is not a disclosure any more - hovering previews the entry, clicking opens its page - so
// the preview is wired on the document, where it survives the wholesale repaints #codexBody gets from a
// keystroke or a page change. Touch is left out exactly as the two boards do it: a tap should open the
// entry, not preview it first.
const codexRowSelector='.codexRow';
document.addEventListener('pointerover',event=>{
 if(event.pointerType==='touch')return;
 const row=event.target.closest(codexRowSelector);
 if(row&&!row.contains(event.relatedTarget))showCodexTooltip(row);
});
document.addEventListener('pointerout',event=>{
 if(event.pointerType==='touch')return;
 const row=event.target.closest(codexRowSelector);
 if(row&&row===codexTooltipAnchor&&!row.contains(event.relatedTarget)&&!row.matches(':focus-visible'))queueCodexTooltipDismiss();
});
document.addEventListener('focusin',event=>{
 if(event.target.matches(codexRowSelector)&&event.target.matches(':focus-visible'))showCodexTooltip(event.target);
});
document.addEventListener('focusout',event=>{
 if(event.target===codexTooltipAnchor)hideCodexTooltip();
});
// The preview is fixed to the viewport while the page scrolls under it, so scrolling drops it the way
// the tree and Atlas viewports drop theirs.
document.addEventListener('scroll',()=>{
 if(codexTooltipAnchor&&!codexTooltipAnchor.matches(':focus-visible'))hideCodexTooltip();
},{passive:true});
// The preview box never takes the pointer (pointer-events:none), so there is nothing to hold open when
// the pointer leaves it: it is dismissed by leaving the row.
$('#passiveTooltip').addEventListener('pointerenter',()=>clearTimeout(passiveTooltipDismiss));
$('#passiveTooltip').addEventListener('pointerleave',()=>{
 if(!passiveTooltipAnchor?.matches(':focus-visible'))queuePassiveTooltipDismiss();
});
$('#atlasTooltip').addEventListener('pointerenter',()=>clearTimeout(atlasTooltipDismiss));
$('#atlasTooltip').addEventListener('pointerleave',()=>{
 if(!atlasTooltipAnchor?.matches(':focus-visible'))queueAtlasTooltipDismiss();
});
window.addEventListener('resize',()=>{
 hidePassiveTooltip();
 hideAtlasTooltip();
 hideCodexTooltip();
 const viewport=$('#treeViewport');
 if(viewport)treeSchedulePaint(viewport);
 const atlasViewport=$('#atlasViewport');
 if(atlasViewport)atlasSchedulePaint(atlasViewport);
});
if(state){
 const away=Math.min(28800,Math.max(0,(Date.now()-state.time)/1000));
 if(away>20&&state.active){
  const before=state.total;
  advance(away);
  if(state.total>before)log('Areas cleared offline · '+(state.total-before)+' clears.','◷','green');
 }
 $('.shell').hidden=false;
 save();
 update(false);
}else{
 showCharacterCreation();
}
let last=Date.now(), lastSave=last;
setInterval(()=>{
 const now=Date.now(), elapsed=clamp((now-last)/1000,0,28800);
 last=now;
 if(!state)return;
 if(state.active){
  const changed=advance(elapsed), playing=$('#characterCreation').hidden;
  if(changed){
   save();lastSave=now;
   if(playing)update(true,Boolean(treeScene||atlasScene));
  }else if(playing)renderLive();
 }
 if(now-lastSave>5000){save();lastSave=now;}
},250);
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='hidden')save();
});
window.addEventListener('pagehide',save);
