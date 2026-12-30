// L6 功能 quest：任務線的底座（M6-quest；DATA 第 14 節；dev/adr/0021 第四節、W20、W21、W35、W38、W86）。
// 這一張只做底座：內容種類、條件與效果的寫法轉換、劇情計數器、旗標、效果 start_quest、存檔的形狀、讀檔的孤兒與重新夾值、三個視圖、載入檢查與警告。
// 任務點的執行（M6-quest-run；run.ts：活動 quest、視窗、七種動作、結算、期限、互斥）、七種開頭的觸發（M6-quest-start；triggers.ts）與傳奇終幕的選版（M6-legend；legend.ts）都已接上。
//
// 接上核心的地方：
//   內容  quest（任務線，overridable）、story_rule（規則表，id: default，overridable）、counter（劇情計數器，overridable；內建的 wall、hizakura、contract、truth 寫在 model.ts）
//   效果  counters（ai: false；每個計數器出 story_counter 變更，記 counter_log）、start_quest（ai: false；開頭，不成立整筆落空、報告記一行原因）
//   條件  quest { quest, status?, ending? }、hour_range { from, to }（requires 的 hours 轉出來的；核心的 time 條件沒有鐘點）
//   狀態  state.ext.quest（model.ts）；旗標 state.flags['story:<名>']、計數器 state.counters['story:<id>']，不在 ext 裡
//   活動  quest（order 32，M6-quest-run；一個任務點一個視窗）；k.grid.usesOf 回答「任務：<任務點>」；activity.end 結算戰鬥、輿論戰、委託交回的結果
//   掛鉤  game.new（起始值不是 0 的計數器寫起始值）；save.loaded（孤兒搬到 orphans、計數器重新夾值並出探針警告）；
//         report.after（run.ts 的 tick：期限、互斥、第一次看到、整條線停住，加上每天 08:00 更新牆報貼文第一次成立的時間；合成一份草稿，沒變就不出報告）；
//         relate.cast（cast.ts：任務的報告草稿這一次的對象；寫正文的 people 與算關係都看，0cn）
//         report.after（ferry.ts，0cr：渡口搭話的觸發點 colony_ai 由任務線回答，搭話＝敲門；開不了給一句話）
//         narrate.opening（triggers.ts 的 questOpening，0cw：開局停在家裡時，出門會彈出的 door 開頭那一幕放 next、找你的人放 people）
//   開頭  triggers.ts：auto、block、door（出門，0cg）的 report.after（排在 tick 之後；block 的開頭那一幕是 ext.quest.intro、活動 quest 進行中）、回答 npcs.topics 與 director.pool（只認名字與格式）、
//         k.grid.usesOf（看牆報、敲門）；入口 talkQuest、acceptIntro、skipIntro、acceptPost、knockDoor
//   警告  check.ts：可達性、讀沒人寫的旗標、寫別條線前綴的旗標、計數器沒人推或沒人讀……（沒有任何任務線時是空的）
// 不碰別的功能：不用 npcs 的程式，只問條件有沒有人註冊（in_party、in_roster、npc_here、tendency_tag）。

import type { Change, Feature, GameState, Kernel } from '../../core'
import { ContentError, clone } from '../../core'
import { questRelateCast } from './cast'
import { allQuestProblems, questProblems, questWarnings } from './check'
import { installFerryTalk } from './ferry'
import { counterFixups, installCounters } from './counters'
import { COUNTER_KIND, EXT, OWNER, QUEST_KIND, RULE_KIND, counterProblems, questEntry, readStore, ruleProblems, storeChange } from './model'
import type { Orphan } from './model'
import { installLegend } from './legend'
import { installLostWindow, lostWindow } from './lost'
import { LEAVE_ACTION, SEEN_ACTION, installRun } from './run'
import { deckTip, weaponTip } from './sources'
import { installStart } from './start'
import { installTips } from './tips'
import { SKIP_ACTION, installTriggers } from './triggers'

export { COUNTER_DELTA_MAX, DEFAULT_COUNTERS, DEFAULT_PREFIXES, DEFAULT_STORY_RULES, LINES, LINE_NAME, NODE_KINDS, START_KINDS, counterDef, counterDefs, endingsOf, introOf, isFlagName, prefixOf, questEntries, questEntry, questOf, questRules, storyFlag } from './model'
export type { ActiveQuest, ClosedQuest, CounterDef, DoneQuest, LineId, LogEntry, Orphan, QuestEntry, QuestIntro, QuestRecord, QuestStore, StoryPrefix, StoryRules } from './model'
export { allOf, convertEffect, convertEffects, convertFeed, convertOutcome, convertRequires, EFFECT_ARGS, EFFECT_DEFAULTS, emptyOutcome, requiresHold, requiresWhy } from './convert'
export type { Outcome } from './convert'
export { canComplete, compileQuest, questProblems, questWarnings } from './check'
export { questCast, questRelateCast } from './cast'
export { counterChanges, counterFixups } from './counters'
export { TAGLESS, checksTags, notYetLine, rogueNameOf, startBlock, startPending, startPlan } from './start'
export type { StartHow, StartPlan } from './start'
export { FERRY_REFUSE_ACTION, FERRY_TALK_POINT, ferryTalkDraft, ferryTalkTargets, linesOfRogue, onFerryTalk } from './ferry'
export {
  BOARD_NAME, BOARD_USE, DEFAULT_BOND_WEIGHT, EXIT_ACTION, INTRO_ACCEPT, INTRO_ACTION, INTRO_SKIP, INTRO_TAG, KNOCK_NAME, KNOCK_USE, POOL_PREFIX, SKIP_ACTION, SKIP_TAG, NODE_ACT, NODE_TALK_ACTION, NODE_TALK_TAG, START_ACTION, START_TAG, TALK_ACT, TALK_LABEL, TOPIC_PREFIX,
  acceptIntro, acceptPost, autoCandidates, autoDraft, bondPool, boardUses, boardsHere, doorLines, enteredLines, introText, introView, knockDoor, knockUses, onBoard, onReport, parseKnockId, placeOfState, questOpening, reopenIntro, rogueDoorOf, skippedIntros, skipIntro, talkQuest, topicRows,
} from './triggers'
export type { IntroView, SkippedIntro, TopicRow } from './triggers'
import { questMarkers } from './views'
export { applyPosted, boardPosts, isBoardType, postedChanges, questLog, questMarkers, questOrphans, whereOf } from './views'
export type { BoardPost, DoneNodeView, MarkerAt, MissedNodeView, NextNodeView, OpenNodeView, QuestLogEntry, QuestLogGroup, QuestMarker, QuestPlace, QuestWhere } from './views'
export {
  ACT_ACTION, CLOSED_ACTION, DEADLINE_ACTION, DEADLINE_TAG, END_TAG, LEAVE_ACTION, NODE_ACTION, NODE_TAG, OPEN_ACTION, POSTED_ACTION, QUEST_ACTIVITY, SEEN_ACTION,
  actNode, currentMapKind, endingDraft, leaveNode, openNode, parseUseId, questHere, questUses, targetIds, seeQuest, tick, useId, waitingOn, windowOf, windowView,
} from './run'
export type { CheckView, OpinionPick, WindowOptionView, WindowView } from './run'
export { deadlineView, remainingDays } from './deadline'
export type { DeadlineView } from './deadline'
export { availability, hereMatches, NO_PLAY } from './nodes'
export { NO_VARIANT, legendHint, pickVariant, pickedOf, variantCoverageProblems, variantsOf } from './legend'
export type { Variant } from './legend'

/**
 * 讀檔修復的孤兒：進度引用的線在現在的資料裡沒有 → 整筆搬到 orphans；線還在、進行中的任務點不在 → 只搬那一點的狀態與選擇。
 * 開著的視窗指到的線或任務點不在的，視窗一起收掉（lost.ts）：不然活動 quest 一直擋著，視窗又畫不出來。
 * 不崩、不進日誌（日誌只增不改）。回傳變更；沒有東西要搬、要收是 []。
 */
export function orphanChanges(k: Kernel, state: GameState): Change[] {
  const store = readStore(state)
  const moved: Orphan[] = []
  const lost = lostWindow(k, store) !== null
  if (lost) delete store.window
  for (const from of ['active', 'done', 'closed'] as const) {
    for (const id of Object.keys(store[from])) {
      const e = questEntry(k, id)
      if (!e) {
        moved.push({ from, quest: id, data: clone(store[from][id]) })
        delete store[from][id]
        continue
      }
      if (from !== 'active') continue
      const a = store.active[id]!
      const ids = new Set((Array.isArray(e.nodes) ? e.nodes : []).map((n) => (n as { id?: unknown }).id))
      for (const nid of Object.keys(a.nodes)) {
        if (ids.has(nid)) continue
        moved.push({ from, quest: id, node: nid, data: { state: a.nodes[nid], ...(a.picks[nid] !== undefined ? { pick: a.picks[nid] } : {}) } })
        delete a.nodes[nid]
        delete a.picks[nid]
        delete a.picked[nid]
      }
    }
  }
  if (moved.length === 0 && !lost) return []
  store.orphans.push(...moved)
  return [storeChange(store)]
}

export const questFeature: Feature = {
  id: OWNER,

  install(kernel) {
    const k = kernel as Kernel
    // 任務線的進度每走一步問好幾次：凍結共用，唯讀的讀法（peekStore）才能只清一次（dev/adr/0146）。變更都是整份換掉（storeChange）
    k.sealed.ext(EXT, OWNER)
    // 翻日誌（把條目標成看過）：不寫正文、不算一樓（M7-quiet-moves）。其餘的任務報告照舊寫
    k.chainRoutes.route({ action: SEEN_ACTION, chain: 'daily', owner: OWNER })
    // 先放著（離開任務）、現在不管（開場那一幕答不接）：「先不做」，沒有劇情，也不寫正文、不算一樓（M7-quiet-moves-2）。開場、任務本體照舊寫
    k.chainRoutes.route({ action: LEAVE_ACTION, chain: 'daily', owner: OWNER })
    k.chainRoutes.route({ action: SKIP_ACTION, chain: 'daily', owner: OWNER })
    k.content.defineKind({ kind: QUEST_KIND, owner: OWNER, overridable: true, validate: (e) => questProblems(k, e, 'load') })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind({ kind: COUNTER_KIND, owner: OWNER, overridable: true, validate: counterProblems })
    installCounters(k)
    installLostWindow(k)
    installStart(k)

    k.hooks.on('game.new', OWNER, ({ state }) => {
      const { changes } = counterFixups(k, state, 'new')
      return changes.length > 0 ? changes : undefined
    })

    k.hooks.on('save.loaded', OWNER, ({ state }) => {
      const out: Change[] = []
      const fix = counterFixups(k, state, 'load')
      for (const w of fix.warnings) k.probe.emit(OWNER, 'counter.reclamped', { warning: w })
      out.push(...fix.changes)
      const orphans = orphanChanges(k, state)
      if (orphans.length > 0) {
        k.probe.emit(OWNER, 'orphans.moved', { count: (orphans[0] as unknown as { value: { orphans: unknown[] } }).value.orphans.length })
        out.push(...orphans)
      }
      return out.length > 0 ? out : undefined
    })

    // 期限、互斥、第一次看到、整條線停住、牆報第一次成立的時間：run.ts 的 report.after（installRun）
    installRun(k)
    // 路數線的地點提示（v0.1.6 決定⑨）：回答動態牆的 social.feed（tips.ts）
    installTips(k)
    // 這間店因為區域狀態（火拼……）關門時，現在做得了的任務點在裡面就照樣進得去（world 的掛點，照名字掛）：第一天就可能火拼，開場任務不能等它兩到五天
    ;(k.hooks.on as unknown as (name: string, owner: string, fn: (p: { state: GameState; block: string; facility: string }) => boolean | undefined) => void).call(
      k.hooks, 'world.enter_facility.allow', OWNER, ({ state, block, facility }) => questMarkers(k, state, { block, facility }).length > 0 || undefined)
    // 甲板、武器構裝在哪裡買得到：委託的內海面也問這一句（v0.1.9 H8）
    k.hooks.on('quest.net_tip', OWNER, ({ state, what }) => (what === 'deck' ? deckTip(k, state) : weaponTip(k, state)))
    // 任務的報告這一次的對象（0cn；dev/adr/0091）：外殼寫正文的 people 與 <bystanders> 的排除、草稿鏈的算關係都問 relate.cast
    k.hooks.on('relate.cast', OWNER, (q) => {
      const ids = questRelateCast(k, q)
      return ids.length > 0 ? ids : undefined
    })
    // 傳奇終幕的選版（M6-legend）：撤退與失敗回到入口時把快照裡的 picked 拿掉
    installLegend(k)
    // 七種開頭的觸發（M6-quest-start）：auto、block 的 report.after（排在 tick 之後）、回答 npcs.topics、director.pool、格子的牆報與敲門
    installTriggers(k)
    installFerryTalk(k)
    // 要地裡（活動 site；M6-sites）：任務點的視窗與結算也放行（活動還沒登記時 allow 先記著；沒裝 sites 就沒有這回事）
    k.activity.allow('site', 'quest.start', OWNER)
    k.activity.allow('site', 'commit:quest.', OWNER)
  },

  // 載入之後：每一條線的錯誤（引用別的內容的都在這裡查）。照引擎慣例整批擋下（W21）
  ready(kernel) {
    const k = kernel as Kernel
    const problems = allQuestProblems(k)
    if (problems.length > 0) throw new ContentError(problems)
  },

  warnings(kernel) {
    return questWarnings(kernel as Kernel)
  },
}

