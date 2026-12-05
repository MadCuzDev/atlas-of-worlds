'use strict';

// Campaign Quest Tracker UI
// Pure UI module - no engine state mutations, only rendering helpers.
// Injected after CAMPAIGN, before ENGINE (pure data pattern).

const CAMPAIGN_QUEST_ORDER = [
  // Act 1
  'mercy','dirty','dweller','mariner',
  // Act 2
  'forward','beast','fellshrine','crypt','ground','thicket',
  // Act 3
  'victario','catacombs','swig','pets','library','fixture',
  // Act 4
  'spirit','science','purity','torments',
  // Act 5
  'grace','father','cloven','puppet','bestel',
  // Act 6
  'locket','faces','greust','despair','kishara',
  // Act 7
  'hag','promenade','love','gemling','wings','reflection',
  // Act 8
  'storm','fastis','sands','ruler',
  // Act 9
  'vilenta','tsoatha','ghosts',
  // Act 10
  'hunger'
];

const QUEST_KIND = {
  required: 'required',
  side: 'side',
  bandit: 'bandit',
  claim: 'claim'
};

function questKind(key) {
  for (const act of CAMPAIGN) {
    for (const stage of act.stages) {
      if (stage.quest === key) {
        if (stage.kind === 'bandit') return QUEST_KIND.bandit;
        if (stage.kind === 'claim') return QUEST_KIND.claim;
        return stage.required ? QUEST_KIND.required : QUEST_KIND.side;
      }
    }
  }
  return QUEST_KIND.side;
}

function questAct(key) {
  for (let i = 0; i < CAMPAIGN.length; i++) {
    for (const stage of CAMPAIGN[i].stages) {
      if (stage.quest === key) return i;
    }
  }
  return -1;
}

function questStage(key) {
  for (let i = 0; i < CAMPAIGN.length; i++) {
    const act = CAMPAIGN[i];
    for (let n = 0; n < act.stages.length; n++) {
      if (act.stages[n].quest === key) return { index: i, stage: n };
    }
  }
  return null;
}

function questState(save, key) {
  const c = save.campaign;
  const loc = questStage(key);
  if (!loc) return 'unknown';
  const { index, stage } = loc;
  const stageData = CAMPAIGN[index].stages[stage];
  const completed = c.quests.includes(key);
  const available = save.clears[index] >= stageData.step &&
    (index === 0 || save.clears[index - 1] === chainLength(index - 1)) &&
    (!stageData.quest || !QUEST_PREREQUISITES[stageData.quest] || c.quests.includes(QUEST_PREREQUISITES[stageData.quest]));

  if (completed) return 'completed';
  if (available) return 'available';
  if (save.clears[index] > 0 || (index > 0 && save.clears[index - 1] > 0)) return 'locked';
  return 'future';
}

function questRewardText(key) {
  const entry = CAMPAIGN_QUESTS[key];
  if (!entry) return '';
  const [, points, refunds, items] = entry;
  const parts = [];
  if (points) parts.push(`${points} passive skill ${points === 1 ? 'point' : 'points'}`);
  if (refunds) parts.push(`${refunds} passive refund ${refunds === 1 ? 'point' : 'points'}`);
  if (typeof items === 'string') parts.push(PASSIVE_JEWELS[items][0]);
  else if (items?.slot) parts.push(SLOT[items.slot][2][items.base]);
  else if (items) for (const [currency, count] of Object.entries(items)) parts.push(`${count} × ${CURRENCY[currency][0]}`);
  return parts.join(' · ') || '—';
}

function campaignTrackerPanel(save) {
  const actsHtml = CAMPAIGN.map((act, actIndex) => {
    const done = actComplete(actIndex);
    const unlocked = actUnlocked(actIndex);
    const cleared = save.clears[actIndex];
    const total = chainLength(actIndex);
    const actQuests = act.stages
      .filter(s => s.quest && s.kind !== 'bandit')
      .map(s => s.quest);

    const questRows = actQuests.map(key => {
      const state = questState(save, key);
      const entry = CAMPAIGN_QUESTS[key];
      if (!entry) return '';
      const [name] = entry;
      const kind = questKind(key);
      const loc = questStage(key);
      const stageData = loc ? CAMPAIGN[loc.index].stages[loc.stage] : null;
      const objective = stageData?.objective || '';
      const reward = questRewardText(key);
      const isClaim = kind === QUEST_KIND.claim;

      let stateBadge = '';
      let actionBtn = '';
      if (state === 'completed') {
        stateBadge = '<span class="questBadge done">✓ Completed</span>';
      } else if (state === 'available') {
        stateBadge = '<span class="questBadge avail">● Available</span>';
        if (isClaim) {
          // The tracker lists every act at once, so its button names the act as well as the
          // stage. claimCampaignQuest(index, stage) takes the act from state.act on the
          // Campaign screen, where that is the act on display; here it would claim whatever
          // stage that other act happens to hold at the same index.
          actionBtn = `<button class="textbtn" data-action="tracker-claim" data-value="${loc.index}|${loc.stage}">Turn in</button>`;
        }
      } else if (state === 'locked') {
        stateBadge = '<span class="questBadge locked">🔒 Locked</span>';
      } else {
        stateBadge = '<span class="questBadge future">○ Future</span>';
      }

      const kindLabel = kind === QUEST_KIND.required ? '⚔ Required' : kind === QUEST_KIND.side ? '✦ Side' : '⚑ Claim';
      const kindClass = kind === QUEST_KIND.required ? 'req' : kind === QUEST_KIND.side ? 'side' : 'claim';

      return `
        <div class="questRow ${kindClass} ${state}" data-quest="${key}">
          <div class="questMain">
            <span class="questKind ${kindClass}">${kindLabel}</span>
            <strong>${escapeHTML(name)}</strong>
            ${objective ? `<small class="questObj">${escapeHTML(objective)}</small>` : ''}
          </div>
          <div class="questMeta">
            ${stateBadge}
            <small class="questReward">${escapeHTML(reward)}</small>
            ${actionBtn}
          </div>
        </div>
      `;
    }).join('');

    const actClass = done ? 'done' : unlocked ? 'active' : 'locked';
    return `
      <details class="actPanel ${actClass}" ${done || unlocked ? 'open' : ''}>
        <summary>
          <span class="actRoman">${roman[actIndex]}</span>
          <strong>${escapeHTML(act.name)}</strong> — ${escapeHTML(act.region)}
          <span class="actProgress">${cleared} / ${total} areas</span>
          ${done ? '<span class="actBadge done">✓ Complete</span>' : unlocked ? '<span class="actBadge active">▸ In Progress</span>' : '<span class="actBadge locked">🔒 Locked</span>'}
        </summary>
        <div class="questList">${questRows}</div>
      </details>
    `;
  }).join('');

  const banditHtml = banditTrackerPanel(save);

  return `
    <section class="panel">
      ${panelTitle('Campaign Quest Tracker', '⚑', '<span class="tag">' + CAMPAIGN.filter((a, i) => actComplete(i)).length + ' / 10 acts complete</span>')}
      <div class="campaignTracker">
        ${actsHtml}
      </div>
      ${banditHtml}
    </section>
  `;
}

function banditTrackerPanel(save) {
  if (save.act !== 1 || save.clears[1] < BANDIT_STAGE) return '';
  const { bandit, defeated, legacyApex } = save.campaign;
  const outcome = banditOutcome(save);
  const prompt = legacyApex
    ? 'You retained access to the Ancient Pyramid from your old save. You can still resolve the bandit quest.'
    : 'Choose whom to help. Defeat their rivals to obtain the Apex and enter the Ancient Pyramid.';
  const choices = Object.entries(BANDIT_REWARDS).map(([id, [label, desc]]) => {
    const isChosen = bandit === id;
    const isDefeated = defeated.includes(id);
    const status = isChosen ? 'Chosen' : isDefeated ? 'Defeated' : '';
    return `
      <button type="button" class="stageBtn ${isChosen ? 'chosen' : ''} ${isDefeated ? 'defeated' : ''}"
        data-action="bandit-choice" data-value="${id}" ${save.active ? 'disabled' : ''}>
        <span class="encMark" aria-hidden="true">◇</span>
        <span><strong>${label}</strong><small>${desc}</small></span>
        ${status ? `<span class="banditStatus">${status}</span>` : ''}
      </button>
    `;
  }).join('');

  const description = outcome
    ? `The Apex obtained · ${BANDIT_REWARDS[outcome][1]}.`
    : bandit
      ? `${BANDIT_REWARDS[bandit][0]} · ${defeated.length} / ${bandit === 'eramir' ? 3 : 2} rivals defeated.`
      : prompt;

  return `
    <section class="panel">
      ${panelTitle('Deal with the Bandits', '◇')}
      <p class="summaryText">${escapeHTML(description)}</p>
      <div class="stageList">${choices}</div>
    </section>
  `;
}

// panelTitle and escapeHTML are provided by ui.js (injected later, hoisted to script scope).
