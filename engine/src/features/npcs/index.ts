// L6 功能：NPC 與關係（NPC_SYSTEM 第 1、2 節、3.1～3.3、4.1、4.4～4.7、第 5 節、第 7 節、第 12 節；DATA 第 8 節；dev/adr/0016 第三、七節；dev/work/M2-npcs.md）。
//
// 三種人：固定 NPC（內容 npc；存檔只記變動）、生成 NPC（每區一份名單，第一次走進一區時建立）、臨時 NPC（事件的路人；有了關係條目就升格進名單）。
// 主角和每個認識的人有一個關係條目（meet 之後才有）；親密度是量表 affinity，條目記已知的事、見面的時間、關注與一句話。
// 互動選單（聊天、送禮、誘惑、交涉、威嚇、偷竊、讀橋；interact.ts）也在這個功能；共同記憶（memory.ts）、NPC 自己的日子（life.ts）、每區名單的變動（churn.ts）也在（M2-npc-life）；名冊（M2-roster）不在這裡。
//
// 接上核心的地方：
//   內容  npc（核心的種類，載入之後 ready 補查新欄位：kind、guard、wealth、haunts、paths……；只有 id 與名字的舊 id 表照收）、
//         npc_gen（每區一筆：人數、職業與勢力的權重、名字池、出沒表模板）、name_pool（名字池）、npc_rule（id: default，蓋掉內建的規則數字）
//   量表  affinity（−100～100、照人、AI 一件事最多 ±8）；同名的效果與條件核心自動有
//   效果  meet（{ npc }：建立關係條目，必要時把人放進 state.actors；臨時角色在這時升格）、npc_known（{ npc, fact }：把一件事記進已知的事，同一件不重複）
//   條件  knows（{ npc? }）、affinity_stage（{ npc?, min?, max? }，段寫 id 或第幾段）
//   變更  npcs.roster、npcs.gen、npcs.drop、npcs.promote、npcs.sweep、npcs.meet、npcs.known、npcs.watch、npcs.relation、npcs.patch、npcs.did（今天做過的互動；形狀見各自的註解）
//   掛鉤  creation.step（建角第 5 步：生命軌跡帶 npc 的結果，生成一個人、認識、進名單、設關係；creation.ts）、report.before（報告的位置換到還沒有名單的一區，就建那一區的名單）、director.cast（指定的固定 NPC、主角認識的人、照當下的區新生成的人；生成的可以由發起的人指定 id）、
//         save.loaded（舊存檔的固定人物補上內容寫的屬性與基本功；contentStats.ts，fix-v017 F1）、
//         activity.end（事件結束：臨時角色有條目的升格，沒有的清掉）、npc.spawn（生成一位留下來的人：資料、角色、名單，不掛臨時記號；M7-small-6）、
//         image.newcomers（自動立繪：這份紀錄的 npcs.meet 新建了關係條目的人；subject.ts，0ek-E、dev/adr/0117）、
//         body.of、body.patch（主角以外的人的身體，夥伴的療程與手術用；body.ts：讀寫 look，性別換了連 gender；高優先第 3 項）
//   狀態  state.ext.npcs：{ gen, rosters, seq, rel, over }（形狀見 model.ts）
// 行動種類  資料裡 owner 是 npcs 的 npc_chat、npc_gift、npc_seduce、npc_ask_small／mid／big、npc_intimidate、npc_steal、npc_read_bridge（ready 時註冊；interact.ts）
// 報告：npc.meet、npc.watch、各種互動（kind 都是 social）。
// M6-npc-life：內容 npc_life（日子的列，lifeRows.ts）、效果 npc_news／npc_state、變更 npcs.life.cooldown／state、lifeSettings／setLifeSettings（改的是存檔規則 { op: 'rules' }）；狀態 state.ext.npcs 多 cooldown、states。
// M2-npc-life：內容 npc_life_rule（id: default）；效果 memory；變更 npcs.memory.*（add、edit、delete、keep）與 npcs.life.*（join、leave、move、news、attr）；
//   掛鉤 report.before（照 8.1 節記一筆共同記憶，記成那份報告的最後一筆變更）、time.passed（順序 16：自己的日子與名單的變動）、rewind.keep（記憶跟著狀態回去，只有流水號接著走）；
//   報告 npc.life（downtime；有變化時一份，出事的帶 npc_life 的觸發點）、npc.memory（玩家的操作）；狀態 state.ext.npcs 多 memories、memSeq、news。

// M6-people・子（dev/adr/0023 P1～P9 與文末補記）：街上的人站在格子上（cells.ts：k.grid.peopleOn 回答、npcSame／npcNear、nearBlock；model.ts：resolveHaunt／npcsHere／hauntHere）、
//   條件 npc_here（同一處）與 npc_near（相鄰）、掛點 action.target 的回答（interact.ts）、附近的人 nearbyPeople（nearby.ts）、掛點 transit.passengers 的回答（cells.ts）、
//   遠端傳訊三種行動 npcs.msg.chat／news／meet（msg.ts；認識的人不在身邊也能傳訊，當面的互動仍要相鄰）；規則表 npc_interact_rule 多 far_kinds 與 msg。

import type { Actor, Change, Condition, ConditionCtx, Effect, Feature, GameState, Kernel, NpcSpawnAnswer, NpcSpawnQuery, ReportDraft } from '../../core'
import { ActionBlocked, ContentError, Rng, clone, hash32, isRecord, isSafeInt, isValidTime, meterOf, thenOf, toMinutes } from '../../core'
import { installNpcsAi, meetForms } from './ai'
import { npcPatch, npcSheet } from './body'
import { installCells } from './cells'
import { STREET_KIND, streetRuleProblems } from './street'
import { answerCreation as answerLifepath } from './creation'
import type { GenOpts } from './generate'
import { NPC_BODY_FIELDS, NPC_BODY_GRADED, generateNpc, npcBodyIndex, planRoster, takenNames } from './generate'
import { installInteract, registerInteractions } from './interact'
import { installCallExamples } from './callExamples'
import { installCheckTags } from './checkTags'
import { STATS_MARK, hasContentStats, repairContentStats } from './contentStats'
import { installLife, lifeProblems } from './life'
import { installMessages, registerMessages } from './msg'
import type { Npc, NpcKind, PathRow } from './model'
import { answerNewcomers, answerSubject } from './subject'
import { installDesc } from './desc'
import { installDescribe } from './describe'
import { bindPerson } from './bind'
import { installRel } from './rel'
import { ceilOf, gateWaiting, installTemplates, lineWaiting, templateProblems } from './templates'
import {
  AFFINITY, AXES, CALL_MAX, EXT, GENDERS, GEN_KIND, NPC_KIND, NPC_KINDS, OWNER, POOL_KIND, RULE_KIND, SCENE_TEMP, TEMP_FLAG, HOLD_FLAG,
  affinityStage, cityIds, ensureNpcs, genProblems, isTemp, knowFactText, knows, npcOf, npcRules, placeWhereMet, npcsProblems, parseFact, poolProblems, readNpcs, relationOf, rosterIds, ruleProblems, stageIndex, STAGES,
} from './model'

export { CALL_EXAMPLE_KIND, CALL_EXAMPLE_SIDES, callExamples } from './callExamples'
export type { CallExampleSide, CallExampleView } from './callExamples'
export { FIGURES, figureWeights, genEntryOf, genId, generateNpc, genderWeights, isStructured, npcLookText, npcOutfit, planRoster } from './generate'
// NPC-GEN-1：取名、義體與外貌的句子（dev/adr/0053）
export { bucketsOf, drawCall, drawName, drawNick, nickEligible, pickGiven } from './genName'
export type { DrawnName } from './genName'
export { attitudeOf, bridgeMarkLine, chooseStyle, drawBeast, drawBridgeLevel, drawCyberware, drawLookText, fillTemplate, outfitLine, resolveBrand } from './genLook'
export type { CyberPiece, LookInput, LookText } from './genLook'
export { BEAST_ATTITUDES, BEAST_SCHOOLS, BRIDGE_LEVELS, DEFAULT_CYBER_RULES, DEFAULT_LOOK_RULES, DEFAULT_NAME_RULES, LOOK_PARTS, NAME_BUCKETS, NPC_TEXT_TABLES, cyberRuleProblems, lookRuleProblems, nameRuleProblems } from './genRules'
export type { BeastAttitude, BeastSchool, BridgeLevel, CyberRow, CyberRules, CyberView, LookBeast, LookContract, LookCyber, LookOutfit, LookPart, LookRules, NameBucket, NameRules, NickRules, StyleSet } from './genRules'
export { DESC_TEXT_MAX, descState, isFixed, npcDescOf } from './desc'
export { NPC_DESC_KIND, describeNpc } from './describe'
export type { DescView } from './desc'
export { DEFAULT_REL_TAGS, REL_TAG_KIND, confirmRel, dismissRel, isLover, relPending, relTagOf, relTags, setRel, setRelBlock } from './rel'
export type { RelTag } from './rel'
export { AFFINITY_MAX, BUILTIN_TEMPLATES, RELATION_EVENT, TEMPLATE_KIND, ceilOf, gateView, gateWaiting, gatesOf, hintText, lineWaiting, templateById, unmetGate } from './templates'
export type { Gate, GateView, Need, Template } from './templates'
export { TOPIC_KIND, topicsOf } from './topics'
export type { Topic } from './topics'
export { nearBlock, npcNear, npcSame, ridersOf } from './cells'
export { FACE_ONLY, MSG_CHAT, MSG_KINDS, MSG_MEET, MSG_NEWS, messageBlock, messageEffects, messageInput, messageOptions } from './msg'
export type { MessageView, MsgActionInput, MsgKind } from './msg'
export { NO_ACTION_WHY, nearbyPeople, passersHere } from './nearby'
export type { NearbyPerson, PasserView } from './nearby'
export { counterOf } from './room'
export type { Counter } from './room'
export { npcView } from './view'
export type { NpcView } from './view'
export {
  CATEGORY_NAME, CHAT_DONE_NOTE, DEFAULT_INTERACT_RULES, INTERACT_KINDS, INTERACT_RULE_KIND, READ_CATEGORIES, difficulty, factionOf, giftGain, giftLiked, giftTier, hasDeck, interactBlock, interactInput, interactRuleProblems, interactRules, interactions,
  revealFacts, shieldOf, successChance, tableEffects, MSG_PREFIX, isFarKind,
  DEAL_COLD, DEAL_DC_SPAN, DEAL_FAIL, DEAL_SUCCESS, dealInput, dealOf, dealRefDc,
} from './interact'
export type { Deal } from './interact'
export { SCENE_AFFINITY, SCENE_AFFINITY_RANGE, SCENE_AFFINITY_STEP, SEDUCE_KINDS, sceneAffinityOf, seduceGate, sharedTendency } from './seduce'
export type { SeduceGate } from './seduce'
export { ACT_FORM, FLAVOR_FORM, NEWS_FORM, untoldNews } from './ai'
export { CONSULT_KIND, CONSULT_NAME, GIFT_NOTE_MAX } from './interact'
export type { DcMod, InteractExtra, InteractKind, InteractRules, InteractionView, NpcActionInput, ReadCategory } from './interact'
export type { GenOpts } from './generate'
export { NEWS_MAX, TRIGGER_WHATS, chaserOf, lifeDraft, lifeProblems, lifeSettings, lifeSubjects, newsOf, setLifeSettings } from './life'
export type { LifeDeps, LifeSettings } from './life'
export { BANNED_EFFECTS, CONDITION_IDS, DEFAULT_INTIMATE_AT, DEFAULT_LIFE_ROWS, LIFE_CATCHUP_RANGE, LIFE_EVERY_RANGE, LIFE_FLAG_PREFIX, LIFE_INTIMATE_RANGE, LIFE_ROW_KIND, P_SOURCES, WHO_KINDS, conditionsOf, defaultRows, lifeRowCrossProblems, lifeRowProblems, lifeRowsOf, whoHits } from './lifeRows'
export type { LifeResult, LifeRow, PFormula, PSource, WhoSubject } from './lifeRows'
// 世界編輯器的「誰會擲」（M7-engine-followups 第 2 項）：engine/src/index.ts 從 features 匯出給介面
export { lifeRowReach } from './reach'
export type { LifeReach, LifeReachNpc, ReachView } from './reach'
export { PROTECT_FLAG } from './churn'
export { DEFAULT_LIFE_RULES, LIFE_RULE_KIND, lifeRules } from './lifeRules'
export { DEFAULT_STREET_RULES, PASSER_ROLE, STREET_KIND, doingOf, passerPeople, streetRuleProblems, streetRules, walkCell } from './street'
export type { ActivityRow, PasserKind, StreetRules } from './street'
export type { LifeRules, MemoryRules } from './lifeRules'
export { MEMORY_MERGE_QUEUE, MEMORY_MERGE_TEXTS, MEMORY_MERGE_WAIT, MERGE_FORM, MERGE_REF, bridgeless, compactMemories, daysIn, editMemory, forgetMemory, importanceOf, memoriesOf, memoriesUntil, memoriesWith, memoryChanges, mentionedIn, recallForAi, memoryMergesOf, participantsOf, pinMemory, recall, remember } from './memory'
export type { MemoryPatch, RecallOpts, RememberInput } from './memory'
export {
  ABSENT_CONDITIONS, AFFINITY, AXES, BODIES, BRIDGE_PARAMS, CALL_MAX, DEFAULT_NPC_RULES, GENDERS, GENDER_TAG, KIND_NAME, NPC_KINDS, SCENE_TEMP, STAGES, TAG_STATES, TEMP_FLAG, STATE_AWAY,
  FIGURE_BANDS, affinityStage, doneToday, hauntMatches, knowFactText, knownFacts, knows, normalizeHaunt, npcEntryProblems, npcOf, npcRules, npcsHere, hauntBlocks, hauntHere, pickBlock, resolveHaunt, whereNow, npcsProblems, occupationRowOf, parseFact, readNpcs, relationOf, rosterIds, cityIds, inCity, ruleProblems as npcRuleProblems, stageIndex, stateOn, whereIs,
} from './model'
export type { DescField, DescPart, GateState, LifeSettingsPatch, Memory, MemoryMerge, MemoryWhere, NewsItem, RelPending } from './model'
export type { Axis, BridgeParam, FigureBand, FigureMod, FigureRules, Gender, GenEntry, Haunt, OccupationRow, KnownFact, Look, Npc, NpcEntry, NpcKind, NpcRules, NpcsState, PathRow, PoolEntry, Relation, RosterEntry, StageDef, StageView, TagState, Tendencies } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const own = (o: object, key: string): boolean => Object.hasOwn(o, key)

// ---- 變成角色 ----

/** 把一個人變成角色（Actor）：屬性、基本功、橋參數、傾向、路數（只有行者）。 */
export function buildActor(k: Pick<Kernel, 'content'>, n: Npc): Actor {
  const rules = npcRules(k)
  return {
    id: n.id, name: n.name, role: 'npc', age: n.age, ...(n.gender !== undefined ? { gender: n.gender } : {}),
    attrs: { ...n.attrs }, skills: { ...n.skills }, perks: [],
    hp: rules.stats.hp_base + n.attrs.body * 2, load: 0, afterglow: 0, sink: n.sink, conditions: [],
    ext: {
      // 身體（masc、fem、andro；夜課的學習條件讀性經歷裡每個對象的身體與外表的性別，結算時從這裡抄）
      ...(n.body !== undefined ? { body: n.body } : {}),
      bridge: n.bridge ? { ...n.bridge } : null,
      tendency: { axes: { ...n.tendencies.axes }, points: Object.fromEntries(AXES.map((a) => [a, 0])), tags: { ...n.tendencies.tags } },
      ...(n.paths.length > 0 ? { paths: clone(n.paths) as PathRow[] } : {}),
      // 屬性與基本功照內容寫過了：讀檔時不用再補（contentStats.ts）
      ...(n.source === 'fixed' && hasContentStats(k, n.id) ? { [STATS_MARK]: true } : {}),
    },
  }
}

/**
 * 把這個人放進 state.actors 要的變更（屬性、基本功、ext.bridge、ext.tendency、ext.paths）；已經是角色的回傳空的。
 * 查不到這個人（不是固定的、也不是生成的）丟錯：那是呼叫的人的錯。
 */
export function actorOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors' | 'ext'>, id: string): Change[] {
  if (own(state.actors, id)) return []
  const n = npcOf(k, state, id)
  if (!n) throw new Error(`查不到 ${id} 這個人（不是固定的、也不是生成的），沒辦法把他變成角色。`)
  return [{ op: 'actor.add', actor: buildActor(k, n) }]
}

// ---- 關係與升格 ----

const placeOf = (state: Pick<GameState, 'location'>): { district?: string; block?: string } => ({
  ...(state.location.district !== undefined ? { district: state.location.district } : {}), ...(state.location.block !== undefined ? { block: state.location.block } : {}),
})

/** 臨時角色沒有資料時，照他現在這一區補一筆（名字與年齡沿用角色；其餘照生成的規則）。 */
function adoptNpc(k: Kernel, state: GameState, a: Actor): Npc {
  const district = state.location.district ?? ''
  const base = generateNpc(k, state, district, `adopt:${a.id}`, { id: a.id, name: a.name, taken: takenNames(k, state) })
  const n: Npc = base ?? {
    id: a.id, name: a.name, kind: 'citizen', source: 'gen', age: a.age, guard: 13, wealth: 1, home: { district }, haunts: [{ district }],
    persona: { attrs: [], quadrants: [] }, tendencies: { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} }, bridge: null, sink: 0, paths: [], flags: [],
    attrs: { ...a.attrs }, skills: {}, look: {},
  }
  return { ...n, age: a.age }
}

/** 升格：臨時角色進他那一區的名單、拿掉臨時的記號。 */
export function promote(state: Pick<GameState, 'actors' | 'ext'>, id: string): Change[] {
  return [{ op: 'npcs.promote', npc: id }, ...(isTemp(state, id) ? [{ op: 'actor.ext', id, key: TEMP_FLAG, value: null } as Change] : [])]
}

/** 這個人現在能不能「認識」：查得到資料，或是沒有資料的臨時角色（而且主角站在某一區）。回傳原因，可以就是 null。 */
function cannotMeet(k: Kernel, state: GameState, id: string): string | null {
  if (id === state.pc) return '主角不用認識自己。'
  // 這一場的臨時對象（0is；dev/adr/0119）：只為那一場成人場景存在，不進名冊、不留關係
  if (own(state.actors, id) && state.actors[id]!.ext[SCENE_TEMP] === true) return `${state.actors[id]!.name}只在這一場，不會留在你的名單上。`
  if (npcOf(k, state, id)) return null
  if (isTemp(state, id)) return state.location.district ? null : '你現在不在任何一區，沒辦法把這個路人留在名單上。'
  return '查不到這個人。'
}

/** 認識一個人要套的變更：必要時變成角色、建關係條目（已經認識的只更新最後一次見面）、臨時角色升格。 */
export function meetChanges(k: Kernel, state: GameState, id: string): Change[] {
  const out: Change[] = []
  let rec = npcOf(k, state, id)
  if (!rec) {
    rec = adoptNpc(k, state, state.actors[id]!)
    out.push({ op: 'npcs.gen', npc: rec })
    // 新生成的人遇見的當下放在主角這一塊，直到下一個時段（0i8；使用者 2026-12-11）
    out.push(...placeWhereMet(k, state, id))
  }
  if (!own(state.actors, id)) out.push({ op: 'actor.add', actor: buildActor(k, rec) })
  out.push({ op: 'npcs.meet', npc: id, time: clone(state.time), at: placeOf(state) })
  if (isTemp(state, id)) out.push(...promote(state, id))
  return out
}

const nameOf = (k: Kernel, state: GameState, id: string): string => state.actors[id]?.name ?? npcOf(k, state, id)?.name ?? id

const draft = (state: GameState, action: string, text: string, changes: Change[], result: string): ReportDraft => ({
  kind: 'social', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
  timeline: [{ layer: 'meat', text, tag: action }], changes, outcome: { result, summary: text },
})

/** 認識（或又見到）一個人。報告 npc.meet。不成立丟 ActionBlocked，原因寫成一句話。 */
export function meetNpc(k: Kernel, state: GameState, id: string): ReportDraft {
  const why = cannotMeet(k, state, id)
  if (why) throw new ActionBlocked(why)
  const again = knows(state, id)
  const name = nameOf(k, state, id)
  const text = again ? `又見到了${name}。` : `認識了${name}。`
  const d = draft(state, 'npc.meet', text, meetChanges(k, state, id), again ? 'seen' : 'met')
  // 填表代辦（M7-ai-wiring-b）：第一次認識生成的人 → 細節 flavor_roster；又見到而且有還沒寫過的近況 → npc_news
  const forms = meetForms(k, state, id, again)
  return forms.length > 0 ? { ...d, forms } : d
}

/** 關注（或取消關注）一個認識的人：被關注的人會自己過日子（NPC_SYSTEM 第 9 節）。報告 npc.watch。 */
export function watchNpc(k: Kernel, state: GameState, id: string, on = true): ReportDraft {
  if (!knows(state, id)) throw new ActionBlocked('你還不認識這個人，沒辦法關注他。')
  const name = nameOf(k, state, id)
  const text = on ? `開始關注${name}。` : `不再關注${name}。`
  return draft(state, 'npc.watch', text, [{ op: 'npcs.watch', npc: id, on }], on ? 'watch' : 'unwatch')
}

export interface CallNames {
  call_them?: string | null
  call_me?: string | null
}

/** 這個人現在的稱呼（沒填的是 undefined）：正文與程式寫的句子都照用。 */
export function callNamesOf(state: Pick<GameState, 'ext'>, id: string): { call_them?: string; call_me?: string } {
  const r = readNpcs(state).rel[id]
  return { ...(r && typeof r.call_them === 'string' && r.call_them ? { call_them: r.call_them } : {}), ...(r && typeof r.call_me === 'string' && r.call_me ? { call_me: r.call_me } : {}) }
}

/** 不能改稱呼的原因（給玩家看的完整句子；可以改是 null）。改稱呼不花時間、不改任何數值；原樣收，只看字數。 */
export function callNamesBlock(state: GameState, id: string, names: CallNames): string | null {
  if (!knows(state, id)) return '你還不認識這個人，沒辦法改稱呼。'
  if (names.call_them === undefined && names.call_me === undefined) return '要改「你怎麼叫對方」或「對方怎麼叫你」。'
  for (const [key, label] of [['call_them', '你怎麼叫對方'], ['call_me', '對方怎麼叫你']] as const) {
    const v = names[key]
    if (v !== undefined && v !== null && (typeof v !== 'string' || v.length > CALL_MAX)) return `「${label}」最多 ${CALL_MAX} 個字。`
  }
  return null
}

/** 改稱呼（報告 npc.call）：寫空字串或 null 是清掉。親密度很淺（20 以下）的人被叫得太親，正文會寫他的反應，數字不變。 */
export function callNamesDraft(k: Kernel, state: GameState, id: string, names: CallNames): ReportDraft {
  const block = callNamesBlock(state, id, names)
  if (block) throw new ActionBlocked(block)
  const name = nameOf(k, state, id)
  return draft(state, 'npc.call', `改了和${name}的稱呼。`, [{ op: 'npcs.call', npc: id, ...(names.call_them !== undefined ? { call_them: names.call_them } : {}), ...(names.call_me !== undefined ? { call_me: names.call_me } : {}) }], 'call')
}

/** 主角現在對這個人的親密度（量表 affinity）。 */
export const affinityOf = (k: Pick<Kernel, 'meters'>, state: GameState, id: string): number => meterOf(k, state, AFFINITY, id)

/** 親密度的階段（還不認識的人是 null：沒有條目就沒有階段）。 */
export function stageNow(k: Pick<Kernel, 'meters'>, state: GameState, id: string) {
  return knows(state, id) ? affinityStage(affinityOf(k, state, id)) : null
}

// ---- 變更的格式 ----

function recordProblems(n: unknown): string[] {
  if (!isRecord(n)) return ['npc 要是一筆資料']
  const p: string[] = []
  if (!isText(n.id)) p.push('npc.id 要是 id')
  if (!isText(n.name)) p.push('npc.name 要有名字')
  if (!(NPC_KINDS as readonly unknown[]).includes(n.kind)) p.push(`npc.kind 要是 ${NPC_KINDS.join('、')}`)
  if (!isSafeInt(n.age)) p.push('npc.age 要是整數')
  else if (n.age < 18) p.push(`所有 NPC 都是成年人：age 要 18 以上（拿到 ${n.age}）`)
  if (!isRecord(n.home) || typeof n.home.district !== 'string') p.push('npc.home 要是 { district }')
  if (!Array.isArray(n.haunts) || !Array.isArray(n.paths) || !Array.isArray(n.flags)) p.push('npc 的 haunts、paths、flags 要是陣列')
  if (!isRecord(n.tendencies) || !isRecord(n.attrs) || !isRecord(n.skills) || !isRecord(n.persona)) p.push('npc 的 tendencies、attrs、skills、persona 要是物件')
  return p
}

const PATCHABLE = ['name', 'nick', 'age', 'gender', 'body', 'faction', 'occupation', 'guard', 'wealth', 'home', 'haunts', 'persona', 'tendencies', 'bridge', 'sink', 'paths', 'flags', 'attrs', 'skills', 'look'] as const

function addToRoster(s: ReturnType<typeof ensureNpcs>, id: string, district: string | undefined): void {
  if (!district) return
  const r = (s.rosters[district] ??= { built: false, ids: [] })
  if (!r.ids.includes(id)) r.ids.push(id)
}

function registerChanges(k: Kernel): void {
  const text = (v: unknown, what: string): string[] => (isText(v) ? [] : [`${what} 要是 id`])
  const needKnown = (state: GameState, id: unknown): string[] => (isText(id) && knows(state, id) ? [] : [`還不認識 ${String(id)}：要先 meet`])

  // 一區的名單建好：ids 是名單（固定的在前），gen 是這次新生成的人（整筆）
  k.changes.register<Change & { district: string; ids: string[]; gen: Npc[]; seq: number }>({
    op: 'npcs.roster', owner: OWNER,
    validate: (state, c) => [
      ...text(c.district, 'district'),
      ...(Array.isArray(c.ids) && c.ids.every(isText) && new Set(c.ids).size === c.ids.length ? [] : ['ids 要是不重複的 id 陣列']),
      ...(Array.isArray(c.gen) ? c.gen.flatMap((n, i) => [...recordProblems(n).map((m) => `gen[${i}]：${m}`), ...(isRecord(n) && isText(n.id) && own(readNpcs(state).gen, n.id) ? [`gen[${i}]：${n.id} 已經有了`] : [])]) : ['gen 要是陣列']),
      ...(isSafeInt(c.seq) && c.seq >= 0 ? [] : ['seq 要是 0 以上的整數']),
      ...(isText(c.district) && readNpcs(state).rosters[c.district]?.built === true ? [`${c.district} 的名單已經建好了`] : []),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      for (const n of c.gen) s.gen[n.id] = clone(n)
      s.rosters[c.district] = { built: true, ids: [...c.ids] }
      s.seq[c.district] = Math.max(s.seq[c.district] ?? 0, c.seq)
    },
  })
  // 存一筆生成的人（臨時生成的、臨時角色補的資料）；不進名單
  k.changes.register<Change & { npc: Npc }>({
    op: 'npcs.gen', owner: OWNER,
    validate: (state, c) => [...recordProblems(c.npc), ...(isRecord(c.npc) && isText(c.npc.id) && own(readNpcs(state).gen, c.npc.id) ? [`${c.npc.id} 已經有了`] : [])],
    apply(state, c) { ensureNpcs(state).gen[c.npc.id] = clone(c.npc) },
  })
  // 把沒有關係的生成人整筆拿掉（資料與名單）；有條目的不能丟
  k.changes.register<Change & { npc: string }>({
    op: 'npcs.drop', owner: OWNER,
    validate: (state, c) => [...text(c.npc, 'npc'), ...(isText(c.npc) && !own(readNpcs(state).gen, c.npc) ? [`${c.npc} 不是生成的人`] : []), ...(isText(c.npc) && knows(state, c.npc) ? [`${c.npc} 已經有關係條目，不能丟`] : [])],
    apply(state, c) {
      const s = ensureNpcs(state)
      delete s.gen[c.npc]
      for (const r of Object.values(s.rosters)) r.ids = r.ids.filter((x) => x !== c.npc)
    },
  })
  // 升格：進他那一區的名單（名單還沒建就先記下，建的時候併進去）
  k.changes.register<Change & { npc: string }>({
    op: 'npcs.promote', owner: OWNER,
    validate: (state, c) => [...text(c.npc, 'npc'), ...(isText(c.npc) && !own(readNpcs(state).gen, c.npc) && !k.content.has(NPC_KIND, c.npc) ? [`查不到 ${c.npc} 這個人`] : [])],
    apply(state, c) {
      const s = ensureNpcs(state)
      const district = own(s.gen, c.npc) ? s.gen[c.npc]!.home.district : npcOf(k, state, c.npc)?.home.district
      addToRoster(s, c.npc, district)
    },
  })
  // 事件結束時整理臨時角色（照套用到這裡的狀態：有條目的升格，沒有的清掉；隊上的不動）
  // 這一場的臨時對象（SCENE_TEMP；0is）不看條目一律清掉，連關係條目一起（只為那一場存在，不進名冊、不留關係）
  k.changes.register<Change>({
    op: 'npcs.sweep', owner: OWNER,
    validate: () => [],
    apply(state) {
      const s = ensureNpcs(state)
      for (const a of Object.values(state.actors)) {
        if (a.ext[TEMP_FLAG] !== true || a.id === state.pc || state.party.includes(a.id) || isText(a.ext[HOLD_FLAG])) continue
        if (own(s.rel, a.id) && a.ext[SCENE_TEMP] !== true) {
          delete a.ext[TEMP_FLAG]
          addToRoster(s, a.id, s.gen[a.id]?.home.district)
        } else {
          delete state.actors[a.id]
          delete s.gen[a.id]
          delete s.rel[a.id]
          for (const r of Object.values(s.rosters)) r.ids = r.ids.filter((x) => x !== a.id)
        }
      }
    },
  })
  // 建立關係條目；已經有的只更新最後一次見面
  k.changes.register<Change & { npc: string; time: GameState['time']; at?: { district?: string; block?: string } }>({
    op: 'npcs.meet', owner: OWNER,
    validate: (state, c) => [
      ...text(c.npc, 'npc'), ...(isValidTime(c.time) ? [] : ['time 要是時間']),
      ...(isText(c.npc) && !npcOf(k, state, c.npc) ? [`查不到 ${c.npc} 這個人`] : []),
      ...(isText(c.npc) && c.npc === state.pc ? ['主角不用認識自己'] : []),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      const cur = s.rel[c.npc]
      if (cur) cur.last = clone(c.time)
      else s.rel[c.npc] = { first: clone(c.time), last: clone(c.time), ...(c.at ? { at: clone(c.at) } : {}), known: [], watch: false, relation: '' }
    },
  })
  // 已知的事：同一件不重複
  k.changes.register<Change & { npc: string; fact: string }>({
    op: 'npcs.known', owner: OWNER,
    validate: (state, c) => [...needKnown(state, c.npc), ...(parseFact(c.fact) ? [] : ['fact 要是 tendency:<標籤>、bridge、contract、secret:<關鍵字> 或 recent:<地方>'])],
    apply(state, c) {
      const r = ensureNpcs(state).rel[c.npc]!
      if (!r.known.includes(c.fact)) r.known.push(c.fact)
    },
  })
  k.changes.register<Change & { npc: string; on: boolean }>({
    op: 'npcs.watch', owner: OWNER,
    validate: (state, c) => [...needKnown(state, c.npc), ...(typeof c.on === 'boolean' ? [] : ['on 要是 true 或 false'])],
    apply(state, c) { ensureNpcs(state).rel[c.npc]!.watch = c.on },
  })
  // 稱呼（NPC_SYSTEM 7.0 節）：你怎麼叫他、他怎麼叫你；空字串或 null 是清掉
  k.changes.register<Change & { npc: string; call_them?: string | null; call_me?: string | null }>({
    op: 'npcs.call', owner: OWNER,
    validate: (state, c) => [
      ...needKnown(state, c.npc),
      ...(['call_them', 'call_me'] as const).flatMap((f) => (c[f] === undefined || c[f] === null || (typeof c[f] === 'string' && (c[f] as string).length <= CALL_MAX) ? [] : [`${f} 要是 ${CALL_MAX} 字以內的字串，或 null（清掉）`])),
    ],
    apply(state, c) {
      const r = ensureNpcs(state).rel[c.npc]!
      for (const f of ['call_them', 'call_me'] as const) {
        if (c[f] === undefined) continue
        if (c[f] === null || c[f] === '') delete r[f]
        else r[f] = c[f] as string
      }
    },
    describe: (c, s) => `稱呼改了：${nameOf(k, s, c.npc)}`,
  })
  // 與主角的關係（一句話；AI 提議、玩家確認或改寫）
  k.changes.register<Change & { npc: string; text: string }>({
    op: 'npcs.relation', owner: OWNER,
    validate: (state, c) => [...needKnown(state, c.npc), ...(typeof c.text === 'string' && c.text.length <= 200 ? [] : ['text 要是 200 字以內的字串'])],
    apply(state, c) { ensureNpcs(state).rel[c.npc]!.relation = c.text },
  })
  // 固定 NPC 的變動（淺層蓋掉內容的欄位）；生成的人直接改那一筆
  k.changes.register<Change & { npc: string; patch: Record<string, unknown> }>({
    op: 'npcs.patch', owner: OWNER,
    validate: (state, c) => [
      ...(isText(c.npc) && !npcOf(k, state, c.npc) ? [`查不到 ${String(c.npc)} 這個人`] : []),
      ...(isRecord(c.patch) ? Object.keys(c.patch).filter((f) => !(PATCHABLE as readonly string[]).includes(f)).map((f) => `patch.${f}：這一欄不能改（可以改的：${PATCHABLE.join('、')}）`) : ['patch 要是物件']),
      ...(isRecord(c.patch) && c.patch.age !== undefined && !(isSafeInt(c.patch.age) && c.patch.age >= 18) ? ['patch.age 要是 18 以上的整數：所有 NPC 都是成年人'] : []),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      if (own(s.gen, c.npc)) s.gen[c.npc] = { ...s.gen[c.npc]!, ...clone(c.patch) } as Npc
      else {
        // 推導進城的固定 NPC（不在任何名單上）改住處：先放進新住處那一區的名單，免得新住處已經建好時他消失（dev/adr/0078 第四節）
        const virtual = isRecord(c.patch.home) && !rosterIds(state).includes(c.npc) && cityIds(k, state).includes(c.npc)
        s.over[c.npc] = { ...(s.over[c.npc] ?? {}), ...clone(c.patch) } as Partial<Npc>
        if (virtual) addToRoster(s, c.npc, npcOf(k, state, c.npc)?.home.district)
      }
    },
  })
}

// ---- 登場角色（director.cast） ----

/** 內容裡住在這一區的固定 NPC（照 id 排，名單用；不佔名額）。 */
export function fixedHomed(k: Kernel, state: GameState, district: string): Npc[] {
  return k.content.list(NPC_KIND)
    .map((e) => npcOf(k, state, e.id)!)
    .filter((n) => n.home.district === district)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
}

const castOf = (k: Kernel, state: GameState, id: string): { actor: string; changes?: Change[] } => {
  const changes = actorOf(k, state, id)
  return changes.length > 0 ? { actor: id, changes } : { actor: id }
}

function castKnown(k: Kernel, state: GameState, event: string, role: string, spec: Record<string, unknown>): { actor: string; changes?: Change[] } | undefined {
  const ok = knownPool(k, state, Object.keys(readNpcs(state).rel).sort(), spec)
  if (ok.length === 0) return undefined
  const id = new Rng(hash32(state.rng.seed, 'npcs/cast', event, role, state.time.day)).pick(ok)
  return castOf(k, state, id)
}

/** known 的篩選（種類、區、勢力、親密度的階段、每個候選人各測一次的 requires）：照給的順序留下過得了的。 */
function knownPool(k: Kernel, state: GameState, ids: readonly string[], spec: Record<string, unknown>): string[] {
  const minStage = spec.stage === undefined ? 0 : (stageIndex(spec.stage) ?? 0)
  const kinds = spec.kind === undefined ? null : (Array.isArray(spec.kind) ? spec.kind : [spec.kind])
  const requires = spec.requires === undefined ? [] : (Array.isArray(spec.requires) ? spec.requires : [spec.requires])
  const ok: string[] = []
  for (const id of ids) {
    const n = npcOf(k, state, id)
    if (!n || id === state.pc) continue
    if (kinds && !kinds.includes(n.kind)) continue
    if (spec.district !== undefined && n.home.district !== spec.district) continue
    if (spec.faction !== undefined && n.faction !== spec.faction) continue
    if (affinityStage(meterOf(k, state, AFFINITY, id)).index < minStage) continue
    // 其餘的條件照每個候選人各測一次（ctx.actor 是候選人）
    const ctx = { state, stats: k.stats, timeRules: k.timeRules, actor: id }
    if (!requires.every((c) => isRecord(c) && k.conditions.test(c as Condition, ctx))) continue
    ok.push(id)
  }
  return ok
}

/** 傾向標籤的狀態排名（M7-engine-I BQ16）：深 3、有 2、心底 1、沒有 0；條件 tendency_tag 沒有人註冊時都是 0。 */
const TAG_RANK: ReadonlyArray<[string, number]> = [['deep', 3], ['has', 2], ['latent', 1]]
function tagRank(k: Kernel, state: GameState, tag: string): number {
  if (!state.pc || !k.conditions.kinds().includes('tendency_tag')) return 0
  const ctx = { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc }
  for (const [st, rank] of TAG_RANK) if (k.conditions.test({ kind: 'tendency_tag', tag, state: st } as Condition, ctx)) return rank
  return 0
}

/**
 * pick.top_tag 的候選（M7-engine-I BQ16；dev/adr/0056 第二節）：每一位流竄 AI（內容 rogue_ai，id 是 ai_<產品>；它的 NPC 是 npc_<產品>，DATA 1.1 節）
 * 對應的傾向標籤在那條軸上（rogue_ai.axis，沒寫看 tendency_tag.axis），內容篩選沒關掉牠（rogue_ai.filter），主角那個標籤的狀態最高的那幾位。
 * 一個都沒有（主角那條軸上沒有任何標籤）回空的。
 */
function topTagPool(k: Kernel, state: GameState, axis: string): string[] {
  if (!k.content.hasKind('rogue_ai')) return []
  let best = 0
  let out: string[] = []
  for (const ai of k.content.list<{ id: string; tag?: unknown; axis?: unknown; filter?: unknown }>('rogue_ai')) {
    if (!ai.id.startsWith('ai_') || typeof ai.tag !== 'string') continue
    const tagAxis = typeof ai.axis === 'string' ? ai.axis : (k.content.hasKind('tendency_tag') ? k.content.get<{ id: string; axis?: unknown }>('tendency_tag', ai.tag)?.axis : undefined)
    if (tagAxis !== axis) continue
    if (typeof ai.filter === 'string' && state.rules.contentOff.includes(ai.filter)) continue
    const npc = `npc_${ai.id.slice(3)}`
    if (!npcOf(k, state, npc) || npc === state.pc) continue
    const rank = tagRank(k, state, ai.tag)
    if (rank === 0 || rank < best) continue
    if (rank > best) { best = rank; out = [] }
    out.push(npc)
  }
  return out.sort()
}

/** 問別的功能註冊的條件；沒有人註冊是 false。 */
const asks = (k: Kernel, state: GameState, c: { kind: string } & Record<string, unknown>): boolean =>
  k.conditions.kinds().includes(c.kind) && k.conditions.test(c as Condition, { state, stats: k.stats, timeRules: k.timeRules, ...(state.pc ? { actor: state.pc } : {}) })

/** 這個人現在和主角同行：在隊上，或這一趟召集時排的同行。 */
const alongside = (k: Kernel, state: GameState, id: string): boolean => state.party.includes(id) || asks(k, state, { kind: 'in_tagalong', who: id })

/** 人在別處、自己來得了：不同行、不住在主角家、身上沒有被抓、在忙、躲風頭的狀態（會按門鈴、會在街上被撞見的人；v0.1.7 校對 §5.4）。 */
const ABSENT = ['arrested', 'busy', 'lying_low']
function elsewhere(k: Kernel, state: GameState, id: string): boolean {
  if (alongside(k, state, id) || asks(k, state, { kind: 'home_resident', npc: id })) return false
  const now = toMinutes(state.time)
  return !(state.actors[id]?.conditions ?? []).some((c) => ABSENT.includes(c.id) && (c.until === undefined || c.until > now))
}

/**
 * cast 的 pick（M7-engine-I IM4／GG-9／BQ16；dev/adr/0056 第二節）：照規則挑一位。
 * 候選：寫了 top_tag 是那條軸上主角狀態最高的標籤對應的流竄 AI（不必認識）；其餘是主角認識的人。和 known 一起寫的，known 的篩選照算。
 * roster（名冊上，條件 in_roster）、gate_waiting（停在要關係事件的門檻）、relation_step（停在關係線的下一步；寫數字只收那一步）都要成立。
 * party（v0.1.7）：true 只收同行的（隊上或這一趟的同行）；false 只收人在別處、來得了的（elsewhere）。
 * 剩好幾位時照種子抽一位（同一件事、同一個代號、同一天抽到同一位；top_tag 同分也是這樣抽）；一位都沒有用 otherwise（查得到的固定 NPC），再沒有就不答（導演用臨時角色）。
 */
function castPick(k: Kernel, state: GameState, event: string, role: string, pick: Record<string, unknown>, known: Record<string, unknown>): { actor: string; changes?: Change[] } | undefined {
  const base = typeof pick.top_tag === 'string' ? topTagPool(k, state, pick.top_tag) : Object.keys(readNpcs(state).rel).sort()
  const ctxOf = (id: string) => ({ state, stats: k.stats, timeRules: k.timeRules, actor: id })
  const rosterOn = k.conditions.kinds().includes('in_roster')
  const ok = knownPool(k, state, base, known).filter((id) => {
    if (pick.roster === true && !(rosterOn && k.conditions.test({ kind: 'in_roster', who: id } as Condition, ctxOf(id)))) return false
    if (pick.gate_waiting === true && !gateWaiting(k, state, id)) return false
    if (typeof pick.party === 'boolean' && !(pick.party ? alongside(k, state, id) : elsewhere(k, state, id))) return false
    if (pick.relation_step !== undefined) {
      const step = lineWaiting(k, state, id)
      if (step === null || (typeof pick.relation_step === 'number' && step !== pick.relation_step)) return false
    }
    return true
  })
  if (ok.length > 0) return castOf(k, state, new Rng(hash32(state.rng.seed, 'npcs/cast', event, role, state.time.day)).pick(ok))
  const other = typeof pick.otherwise === 'string' ? pick.otherwise : undefined
  return other !== undefined && other !== state.pc && npcOf(k, state, other) ? castOf(k, state, other) : undefined
}

/**
 * 事件指定的性別、職業、財力、年齡（M7-engine-A 第 3 節）：導演已經把 gender 換成這一版、拿掉被篩選關掉之後的陣列。
 * 格式不對的鍵不帶（載入時導演已經擋了；這裡是最後一道）。
 */
function castLooks(spec: Record<string, unknown>): Pick<GenOpts, 'genders' | 'occupation' | 'wealthMin' | 'age'> {
  const out: Pick<GenOpts, 'genders' | 'occupation' | 'wealthMin' | 'age'> = {}
  const g = spec.gender
  const list = typeof g === 'string' ? [g] : Array.isArray(g) ? g.filter((x): x is string => typeof x === 'string') : []
  const genders = list.filter((x) => (GENDERS as readonly string[]).includes(x))
  if (genders.length > 0) out.genders = genders
  if (isText(spec.occupation)) out.occupation = spec.occupation.trim()
  if (isSafeInt(spec.wealth_min) && spec.wealth_min >= 0) out.wealthMin = spec.wealth_min
  const a = spec.age
  if (isSafeInt(a)) out.age = a
  else if (Array.isArray(a) && a.length === 2 && isSafeInt(a[0]) && isSafeInt(a[1])) out.age = [a[0], a[1]]
  return out
}

function castGen(k: Kernel, state: GameState, event: string, role: string, spec: Record<string, unknown>): { actor: string; changes?: Change[] } | undefined {
  const district = typeof spec.district === 'string' ? spec.district : state.location.district
  if (!district) return undefined
  const uid = state.seq.uid + 1
  // 發起的人可以指定 id（委託的目標「委託 id_target」；M7-engine-followups-5 X4）；格式不對或已經有人用了照舊用臨時的 id
  const id = typeof spec.id === 'string' && /^[a-z0-9][a-z0-9_.:-]{0,79}$/.test(spec.id) && !state.actors[spec.id] ? spec.id : `tmp_${uid}_${role}`
  const kind: NpcKind = (NPC_KINDS as readonly unknown[]).includes(spec.kind) ? (spec.kind as NpcKind) : 'citizen'
  const n = generateNpc(k, state, district, `tmp:${event}:${role}:${uid}`, {
    id, kind, taken: takenNames(k, state),
    ...(typeof spec.faction === 'string' ? { faction: spec.faction } : {}), ...(isText(spec.name) ? { name: spec.name } : {}),
    ...castLooks(spec),
  })
  if (!n) return undefined
  const a = buildActor(k, n)
  a.ext[TEMP_FLAG] = true
  // 任務的成人場景要的這一場的臨時對象（gen.scene_only；0is、dev/adr/0119）：不能認識、場景結束一律清掉
  if (spec.scene_only === true) a.ext[SCENE_TEMP] = true
  // 發起的人要留著用到結束的（委託的目標：再來一次要是同一個人）：sweep 先不清，由發起的人拿掉記號
  if (isText(spec.hold)) a.ext[HOLD_FLAG] = spec.hold
  return { actor: id, changes: [{ op: 'npcs.gen', npc: n }, { op: 'actor.add', actor: a }] }
}

/**
 * 掛點 npc.spawn 的回答（M7-small-6；dev/adr/0062）：照 gen 生一位留下來的人——存資料（npcs.gen）、放進 state.actors（不掛臨時記號，事件結束的 sweep 不清他）、
 * 進他那一區的名單（npcs.promote）。不建關係條目（要認識照舊走 meet）。gen 的寫法同 cast 的 gen（castLooks 讀 gender、occupation、wealth_min、age），
 * 另外 kind（沒寫是 citizen）、faction、name、district（沒寫是主角現在這一區）。id 已經有人用了、沒有區、生不出來就不答。
 */
function spawnAnswer(k: Kernel, q: NpcSpawnQuery): NpcSpawnAnswer | undefined {
  const { state, gen } = q
  const district = isText(gen.district) ? gen.district : state.location.district
  if (!district || own(state.actors, q.id) || npcOf(k, state, q.id)) return undefined
  const kind: NpcKind = (NPC_KINDS as readonly unknown[]).includes(gen.kind) ? (gen.kind as NpcKind) : 'citizen'
  const n = generateNpc(k, state, district, `spawn:${q.seed}`, {
    id: q.id, kind, taken: takenNames(k, state),
    ...(isText(gen.faction) ? { faction: gen.faction } : {}), ...(isText(gen.name) ? { name: gen.name } : {}),
    ...castLooks(gen),
  })
  if (!n) return undefined
  return { actor: q.id, changes: [{ op: 'npcs.gen', npc: n }, { op: 'actor.add', actor: buildActor(k, n) }, { op: 'npcs.promote', npc: q.id }] }
}

// ---- 功能 ----

/**
 * 這個人的任務線（M7-small-3；dev/work/M7-engine-I.md GI-3）：內容 quest 裡起點是他的那一條——
 * 流竄 AI 的線（start.kind 'rogue'，start.rogue 是 ai_<x>；他是 npc_<x>，DATA 1.1 節）排前面，再來是 NPC 的線（start.kind 'npc'，start.npc 是他）；
 * 同一類照 id 排序取第一條。沒有載入 quest、或沒有對得上的是 undefined。只讀內容，不 import quest。
 */
export function questOfNpc(k: Pick<Kernel, 'content'>, actor: string): string | undefined {
  if (!k.content.hasKind('quest')) return undefined
  const ai = actor.startsWith('npc_') ? `ai_${actor.slice('npc_'.length)}` : null
  const rank = (q: { start?: unknown }): number => {
    const st = isRecord(q.start) ? q.start : null
    if (!st) return -1
    if (st.kind === 'rogue' && ai !== null && st.rogue === ai) return 0
    if (st.kind === 'npc' && st.npc === actor) return 1
    return -1
  }
  const hits = k.content.list<{ id: string; start?: unknown }>('quest').map((q) => ({ id: q.id, r: rank(q) })).filter((x) => x.r >= 0)
  hits.sort((a, b) => a.r - b.r || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return hits[0]?.id
}

export const npcsFeature: Feature = {
  id: OWNER,
  install(k: Kernel) {
    // 玩家改設定、記帳式的小動作不寫正文、不算一樓（改稱呼、關注、改記憶、關係標籤、NPC 日子的規則；M7-quiet-moves）。認識（npc.meet）有填表代辦，照舊寫
    for (const action of ['npc.call', 'npc.watch', 'npc.memory', 'npc.rel', 'npc.life_rules']) k.chainRoutes.route({ action, chain: 'daily', owner: OWNER })
    // 檢定的情境標籤 target:*（M7-perk-stats）：對象是有勢力的 NPC 時
    installCheckTags(k)
    // 生成的人與記憶越玩越多：凍結共用，不每步複製（dev/adr/0146）。變更一律從 ensureNpcs 拿可以改的那一份
    k.sealed.ext(EXT, OWNER)

    k.content.defineKind({ kind: GEN_KIND, owner: OWNER, validate: genProblems })
    k.content.defineKind({ kind: POOL_KIND, owner: OWNER, validate: poolProblems })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind({ kind: STREET_KIND, owner: OWNER, overridable: true, validate: streetRuleProblems })
    // 稱呼範例（0cs-6A）：可以點的字，不是白名單
    installCallExamples(k)

    // ---- 量表：個人的親密度（NPC_SYSTEM 第 7 節；效果與條件核心自動有，key 是人的 id） ----
    // ceilOf：好感度門檻（M6-npc-rel；NPC_SYSTEM 7.4 節）——第一道沒過的門檻的 at，沒有就是 100；內建與 AI 的往上加一起被夾，final: true 的不管（核心）
    k.meters.define({ kind: AFFINITY, owner: OWNER, name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc', cap: { down: 8, up: 8 }, ceilOf: (state, key) => ceilOf(k, state, key),
      // 裁決 11（ADR 0022 F4）：玩家要求不夾值（floor 那一級）時模板的上限照樣套；被夾住時報告多一句提醒
      ceilAtFloor: true,
      ceilNotice: (state, key, at) => `${npcOf(k, state, key)?.name ?? key}對你的好感停在 ${at}：再往上要先有別的進展。`,
    })

    registerChanges(k)
    installInteract(k)
    // M6-people：街上的人站在格子上（回答 k.grid.peopleOn；cells.ts）
    installCells(k)
    // 遠端傳訊（msg.ts）：報告前的記錄（今天傳過了、約見面的狀況）
    installMessages(k)
    // M6-npc-rel：固定 NPC 的描述、關係標籤、好感度的模板（desc.ts、rel.ts、templates.ts）；話題的掛點在 topics.ts
    installDesc(k)
    installDescribe(k)
    installRel(k)
    installTemplates(k)
    // 共同記憶、NPC 自己的日子、每區名單的變動（M2-npc-life；life.ts、memory.ts、churn.ts）
    installLife(k, { actorOf: (state, id) => actorOf(k, state, id), buildActor: (n) => buildActor(k, n) })
    // AI 的接縫（M7-ai-wiring-b；ai.ts）：新的人、flavor_roster、npc_news、npc_act、資料種類 relations、memories、rel_tags
    installNpcsAi(k, { buildActor, placeOf })

    // ---- 效果 ----
    interface MeetEffect extends Effect { npc: string }
    k.effects.register<MeetEffect>({
      kind: 'meet', owner: OWNER,
      guide: { name: '認識', fields: { npc: '人的 id（必填）' } },
      validate: (raw) => (isText(raw.npc) ? [] : ['npc 要是人的 id']),
      clamp(e, ctx) {
        const why = cannotMeet(k, ctx.state, e.npc)
        return why ? { effect: null, note: { from: e.npc, to: null, limit: 'meet', notice: `${why}沒有算認識。` } } : { effect: e }
      },
      toChanges: (e, ctx) => meetChanges(k, ctx.state, e.npc),
      describe: (e, ctx) => (knows(ctx.state, e.npc) ? `又見到了：${nameOf(k, ctx.state, e.npc)}` : `認識了：${nameOf(k, ctx.state, e.npc)}`),
    })
    interface KnownEffect extends Effect { npc: string; fact: string }
    k.effects.register<KnownEffect>({
      kind: 'npc_known', owner: OWNER,
      guide: { name: '得知對方的事', fields: { npc: '人的 id（必填）', fact: 'tendency:<標籤>、bridge、contract、secret:<關鍵字> 或 recent:<地方>（必填）' } },
      validate: (raw) => [...(isText(raw.npc) ? [] : ['npc 要是人的 id']), ...(parseFact(raw.fact) ? [] : ['fact 要是 tendency:<標籤>、bridge、contract、secret:<關鍵字> 或 recent:<地方>'])],
      clamp(e, ctx) {
        if (!knows(ctx.state, e.npc)) return { effect: null, note: { from: e.fact, to: null, limit: 'npc_known', notice: '你還不認識這個人，這件事沒有記下來。' } }
        // 同一件不重複：已經記過的整筆拿掉，不提醒
        return relationOf(ctx.state, e.npc)!.known.includes(e.fact) ? { effect: null } : { effect: e }
      },
      toChanges: (e): Change[] => [{ op: 'npcs.known', npc: e.npc, fact: e.fact }],
      describe(e, ctx) {
        const tagName = (t: string): string => String(k.content.get('tendency_tag', t)?.name ?? t)
        const placeName = (p: string): string => String(k.content.get('block', p)?.name ?? k.content.get('district', p)?.name ?? p)
        return `記下了：${nameOf(k, ctx.state, e.npc)}${knowFactText(e.fact, tagName, placeName)}`
      },
    })

    // ---- 條件 ----
    const whose = (c: { npc?: unknown }, ctx: ConditionCtx): string => (typeof c.npc === 'string' ? c.npc : (ctx.actor ?? ''))
    k.conditions.register<Condition & { npc?: string }>({
      kind: 'knows', owner: OWNER,
      validate: (raw) => (raw.npc === undefined || isText(raw.npc) ? [] : ['npc 要是人的 id']),
      test: (c, ctx) => knows(ctx.state, whose(c, ctx)),
    })
    k.conditions.register<Condition & { npc?: string; min?: string | number; max?: string | number }>({
      kind: 'affinity_stage', owner: OWNER,
      validate: (raw) => [
        ...(raw.npc === undefined || isText(raw.npc) ? [] : ['npc 要是人的 id']),
        ...(['min', 'max'] as const).filter((f) => raw[f] !== undefined && stageIndex(raw[f]) === null).map((f) => `${f} 要寫段的 id（${STAGES.map((s) => s.id).join('、')}）或第幾段（0～${STAGES.length - 1}）`),
        ...(raw.min === undefined && raw.max === undefined ? ['要寫 min 或 max'] : []),
      ],
      // 還不認識的人沒有條目，也就沒有階段：不成立
      test(c, ctx) {
        const id = whose(c, ctx)
        if (!id || !knows(ctx.state, id)) return false
        const at = affinityStage(meterOf(k, ctx.state, AFFINITY, id)).index
        return at >= (c.min === undefined ? 0 : (stageIndex(c.min) ?? 0)) && at <= (c.max === undefined ? STAGES.length - 1 : (stageIndex(c.max) ?? STAGES.length - 1))
      },
    })

    // 條件 look { field, value, who? }（M4-followups-2 第 11 項）：外觀詞條（CHARACTER 第 1 節、DATA 第 8 節 look）：欄位的詞條等於 value（欄位是陣列就包含 value）。
    // 主角看建角寫的 actor.ext.profile.look，具名人與生成的人看他自己的 look；who 沒寫是這一次條件問的那個人（沒有就是主角）。沒有這個欄位、不認得的人不成立。
    // 身體細節（M6-body；CHARACTER 1.2）：field 寫 'body.<欄位>'（例：body.bust_size）進 look.body；value 可以是一串、等於其中一個就成立，
    // 有級數的欄位另可寫 min、max（照表的順序，和 creation 的條件 look_body 同一個意思；欄位表在 generate.ts 的 NPC_BODY_FIELDS）。主角與生成的人都讀得到，固定 NPC 與舊存檔沒有 body 就不成立
    k.conditions.register<Condition & { field: string; value?: string | string[]; min?: string; max?: string; who?: string }>({
      kind: 'look', owner: OWNER,
      validate(raw) {
        const p: string[] = []
        if (!isText(raw.field)) return ['field 要是外觀的欄位名']
        if (raw.who !== undefined && !isText(raw.who)) p.push('who 要是人的 id')
        if (!raw.field.startsWith('body.')) {
          if (!isText(raw.value)) p.push('value 要是詞條（字串）')
          if (raw.min !== undefined || raw.max !== undefined) p.push('min、max 只能用在身體細節（field 寫 body.<欄位>）')
          return p
        }
        const sub = raw.field.slice(5)
        if (!Object.hasOwn(NPC_BODY_FIELDS, sub)) return [...p, `field：身體細節沒有「${sub}」這個欄位（可以寫：${Object.keys(NPC_BODY_FIELDS).map((f) => `body.${f}`).join('、')}）`]
        const inList = (v: unknown): boolean => npcBodyIndex(sub, v) >= 0
        if (raw.value !== undefined) {
          const list = Array.isArray(raw.value) ? raw.value : [raw.value]
          if (list.length === 0 || !list.every(inList)) p.push(`value：${sub} 的選項是 ${NPC_BODY_FIELDS[sub]!.join('、')}`)
        }
        for (const side of ['min', 'max'] as const) {
          if (raw[side] === undefined) continue
          if (!NPC_BODY_GRADED.includes(sub)) p.push(`${side}：${sub} 沒有級數，只能用 value`)
          else if (!inList(raw[side])) p.push(`${side}：${sub} 的選項是 ${NPC_BODY_FIELDS[sub]!.join('、')}`)
        }
        if (raw.value === undefined && raw.min === undefined && raw.max === undefined) p.push('要寫 value、min 或 max')
        return p
      },
      test(c, ctx) {
        const id = typeof c.who === 'string' ? c.who : (ctx.actor ?? ctx.state.pc ?? '')
        const a = own(ctx.state.actors, id) ? ctx.state.actors[id] : undefined
        const prof = a && isRecord(a.ext.profile) ? a.ext.profile : undefined
        const look = prof && isRecord(prof.look) ? prof.look : npcOf(k, ctx.state, id)?.look
        if (c.field.startsWith('body.')) {
          const sub = c.field.slice(5)
          const v = isRecord(look?.body) ? (look.body as Record<string, unknown>)[sub] : undefined
          const at = npcBodyIndex(sub, v)
          if (at < 0) return false
          if (c.value !== undefined && !(Array.isArray(c.value) ? c.value : [c.value]).includes(v as string)) return false
          if (c.min !== undefined && at < npcBodyIndex(sub, c.min)) return false
          if (c.max !== undefined && at > npcBodyIndex(sub, c.max)) return false
          return true
        }
        const v = look?.[c.field]
        return Array.isArray(v) ? v.includes(c.value as string) : v === c.value
      },
    })

    // ---- 舊存檔：已經是角色的固定人物補上內容寫的屬性與基本功（contentStats.ts；fix-v017 F1）----
    k.hooks.on('save.loaded', OWNER, ({ state }) => repairContentStats(k, state))

    // ---- 第一次走進一區就建那一區的名單：報告走到哪一區（location 變更的最後一筆，沒有就是現在的位置）----
    k.hooks.on('report.before', OWNER, ({ state, draft: d }) => {
      let district = state.location.district
      for (const c of d.changes) if (c.op === 'location' && isRecord(c.to) && typeof c.to.district === 'string') district = c.to.district
      if (!district || readNpcs(state).rosters[district]?.built) return
      const change = planRoster(k, state, district, fixedHomed(k, state, district))
      return change ? [change] : undefined
    })

    // ---- 事件與任務裡親密度加了的人就是認識的人：還沒有條目的補上，人脈與關係才有他（fix-long T5 第 9 條）。臨時角色不算：留不留由事件自己寫 meet ----
    k.hooks.on('report.before', OWNER, ({ state, draft: d }) => {
      if (d.kind !== 'event') return
      const ids = new Set(d.changes.filter((c) => c.op === 'meter' && c.kind === AFFINITY && typeof c.key === 'string' && typeof c.delta === 'number' && c.delta > 0).map((c) => c.key as string))
      const out = [...ids].filter((id) => !knows(state, id) && !isTemp(state, id) && npcOf(k, state, id) !== undefined && cannotMeet(k, state, id) === null
        && !d.changes.some((c) => c.op === 'npcs.meet' && c.npc === id)).flatMap((id) => meetChanges(k, state, id))
      return out.length > 0 ? out : undefined
    })

    // ---- 事件結束：臨時角色有條目的升格、沒有的清掉。要等這一份報告的變更都套上去才知道有沒有條目（結局的效果可能正好 meet），所以是一筆照套用時的狀態整理的變更 ----
    // 這件事接著開了別的活動（把俘虜帶走：成人場景；劫囚：戰鬥）時先不清：臨時的登場角色就是那段活動的對象，
    // 等場景做完（kind scene）或下一件事件結束再清（M2-closeout 第 9 項：不然場景開不起來，「找不到對象」）
    // 做完還有下一段（origin.then：場景做完再接續 chain；M7-small-5）也先不清：下一件沿用同一批登場角色
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, result }) => {
      if (kind !== 'event' && kind !== 'scene') return
      if (kind === 'event' && Array.isArray(result.launch) && result.launch.length > 0) return
      if (thenOf(origin).length > 0) return
      if (kind === 'scene' && origin.ext?.event_open === true) return // 事件還有下一段（4502）：等事件自己收尾
      return Object.values(state.actors).some((a) => a.ext[TEMP_FLAG] === true) ? { changes: [{ op: 'npcs.sweep' }] } : undefined
    })

    // 進場前先不做（v0.1.7）：這一場沒有 activity.end，為它生的臨時對象在這裡清掉
    k.hooks.on('scene.cancel', OWNER, ({ state, origin }) =>
      (origin.ext?.event_open !== true && Object.values(state.actors).some((a) => a.ext[TEMP_FLAG] === true) ? { changes: [{ op: 'npcs.sweep' }] } : undefined))

    // ---- 建角的第 5 步（M4-creation-lifepath）：生命軌跡裡有關係的人（掛點 creation.step 由 features/creation 宣告，這裡只認名字） ----
    ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void)('creation.step', OWNER, ((p: Parameters<typeof answerLifepath>[1]) => answerLifepath(k, p, { buildActor: (n) => buildActor(k, n) })) as never)

    // ---- 登場角色：指定的固定 NPC、主角認識的人（照條件挑）、照當下的區新生成的人 ----
    // 生圖的人物資料（M7-image-subjects）：NPC 與隊伍成員的名字、年齡、性別、look.body
    k.hooks.on('image.subject', OWNER, ({ state, subject }) => answerSubject(k, state, subject))
    // 自動立繪（0ek-E；dev/adr/0117）：這份紀錄裡第一次出現在人際關係裡的人
    k.hooks.on('image.newcomers', OWNER, ({ state, report }) => answerNewcomers(state, report))
    // 事件要求戀人、同行的人：本人帶成 $a（0lz；bind.ts）
    ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void)('director.bind', OWNER, (({ state, event }: { state: GameState; event: { id: string } }) => bindPerson(k, state, event)) as never)
    k.hooks.on('director.cast', OWNER, ({ state, event, role, spec, tokens }) => {
      // 代號指到一個認識、還不是角色的人（不在身邊的戀人）：就是他（性別對不上這一版的照 gen 生）
      const named = isRecord(spec.gen) ? tokens?.[role] : undefined
      const who = named !== undefined && named !== state.pc ? npcOf(k, state, named) : undefined
      if (who && (!Array.isArray((spec.gen as Record<string, unknown>).gender) || ((spec.gen as { gender: unknown[] }).gender).includes(who.gender))) return castOf(k, state, named!)
      if (typeof spec.npc === 'string') return npcOf(k, state, spec.npc) && spec.npc !== state.pc ? castOf(k, state, spec.npc) : undefined
      // 挑人的規則（M7-engine-I；和 known 一起寫的 known 的篩選照算）
      if (isRecord(spec.pick)) return castPick(k, state, event, role, spec.pick, isRecord(spec.known) ? spec.known : {})
      if (isRecord(spec.known)) return castKnown(k, state, event, role, spec.known)
      if (isRecord(spec.gen)) return castGen(k, state, event, role, spec.gen)
    })
    // ---- 生成一位留下來的人（掛點 npc.spawn；M7-small-6：打工的生成雇主）----
    k.hooks.on('npc.spawn', OWNER, (q) => spawnAnswer(k, q))
    // ---- 登場角色的屬性（M7-engine-I BP8；掛點由 director 宣告）：事件的 $a.faction 是他的勢力（固定與生成的都照 npcOf）；
    //      $a.quest 是他的任務線（M7-small-3；GI-3：questOfNpc）。不是 NPC 不答；兩項都沒有不答 ----
    k.hooks.on('director.role', OWNER, ({ state, actor }) => {
      const n = npcOf(k, state, actor)
      if (!n) return undefined
      const quest = questOfNpc(k, actor)
      const out = { ...(isText(n.faction) ? { faction: n.faction } : {}), ...(quest ? { quest } : {}) }
      return Object.keys(out).length > 0 ? out : undefined
    })
    // ---- 契約的個人持約人是哪個勢力（M7-engine-I GH-2；掛點由 contract 宣告）：固定與生成的人都照 npcOf 的 faction；沒有勢力不答 ----
    k.hooks.on('contract.npc_faction', OWNER, ({ state, npc }) => {
      const f = npcOf(k, state, npc)?.faction
      return isText(f) ? f : undefined
    })
    // ---- 主角以外的人的身體（高優先第 3 項；核心掛點 body.of、body.patch；body.ts）：主角歸 creation，其餘（固定與生成的）歸 npcs；誰能做療程由 bodywork 問 ----
    k.hooks.on('body.of', OWNER, ({ state, who }) => npcSheet(k, state, who))
    k.hooks.on('body.patch', OWNER, (q) => npcPatch(k, q))
  },

  ready(k: Kernel) {
    const problems = [...npcsProblems(k), ...templateProblems(k), ...lifeProblems(k)]
    if (problems.length > 0) throw new ContentError(problems)
    // 資料裡 owner 是 npcs 的互動（聊天、送禮、誘惑、交涉、威嚇、偷竊、讀橋）：沒有的那一種就不存在
    registerInteractions(k, { meetChanges })
    // 遠端傳訊（傳訊聊天、問近況、約見面）：從 npc_chat 那一筆衍生；資料沒有就沒有
    registerMessages(k)
  },
}
