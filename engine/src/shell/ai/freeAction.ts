// L7 外殼：自由行動的任務鏈（AI_TASKS 3.1 節）與它用到的任務（4.1 節）：judge、reward、relate、narrate、polish。
//
//   擲骰 → 判定 → 參考範圍 →（新的人）→ 算回報（驗證、夾值）→（算關係）→ 寫正文（收 <results>、交 <covered>）→（潤色）→ 套用
//
// 新的人（dev/adr/0027 第五節）：程式的一步，問掛點 action.new_person（管人的功能生出骨架與名字）；AI 補的細節（flavor_roster）是背景的填表代辦，不在鏈上等。
// 算關係（M7-ai-wiring）：一般的鏈的 AI 那一半接上了：對象、好感的變化、關係標籤的提議、一則共同記憶，經效果的登錄表驗證與夾值（來源是 ai）。
//
// 判定與寫正文之間一定隔著程式；結果的步驟都在寫正文之前；寫正文之後的步驟不交出新的數值。
// 規則的文字由組裝照段落 id 取（提示詞組 → engine/data/prompts 的預設 → 這裡的退路文字；compose.ts、M7-core-prompts）；
// build 只給變動後段：每一段一個標籤，其中 <input> 是機器讀的 JSON（假的服務商與測試靠它）。

import type { ActorId, Change, ClampNote, GameState, ReportDraft, ReportForm, ReportNarration } from '../../core/types'
import type { NewPersonAnswer, RelateCastQuery } from '../../core/state/hooks'
import { clone, readGuard } from '../../core/util/clone'
import { defaultMeterKey } from '../../core/state/meters'
import type { Kernel } from '../../core/kernel'
import type { ActionInput } from '../../core/action/kinds'
import type { ActionPending, Judgment } from '../../core/action/action'
import { actionMinutes, actionPrelude, actionTailChanges, buildActionReport, fallbackJudgment, fallbackReward, foldActionTime, kindFallback, prepareAction, rewardByRules, rewardHint, sanitizeJudgment } from '../../core/action/action'
import { DEGREE_NAME, VERDICT_NAME } from '../../core/rules/check'
import type { Effect, EffectCtx, ResolvedEffects } from '../../core/rules/effects'
import { effectCtx as makeEffectCtx } from '../../core/rules/grades'
import { isRecord } from '../../core/util/sanitize'
import type { ChainCtx, ChainDef, ChainTemplate } from './chain'
import type { NetFrame } from './net'
import { narrateNetOf, netRecordOf, netReportPart, netWrapOf } from './net'
import type { CallNames } from './people'
import { arrangedHere, avatarTextFor, bystandersFor, countRows, inMeatRun, inNetNow, leftOutside, narrateFrame, peopleFor, personFor, pronounOf, relateFrame, saidHere } from './people'
import type { SceneRelateInput, SceneRewardInput } from './sceneTasks'
import { SCENE_RELATE_RULE, SCENE_REWARD_RULE, isSceneRelate, isSceneReward, sceneRelateCheck, sceneRelatePrompt, sceneRewardCheck, sceneRewardFallback, sceneRewardPrompt } from './sceneTasks'
import type { TaskPromptSpec } from './compose'
import type { ReportLine } from './flow'
import type { TaskDef, TaskRegistry } from './tasks'
import { ruleSections } from './compose'
import { LANGUAGE_RULE } from './vars'
import { HARD_ALL, HARD_RESULTS, HARD_WRITES, hardList } from './promptset'
import { stChatOf } from './stchat'
import { EXCHANGE_LINE, dropExchange, dropFailedPayments, goodsLines, normalizeReward, peopleLines, placeLines, quoteFound, netItems, reconcileSpend, rewardGoods, rewardOutput, rewardPeople, rewardPlaces, rewardSpots, rewardStaples, spotLines } from './rewardFormat'
import { moveTarget, spotNamesSaid } from '../../features/world/names'
import { objectSchema } from './outputSchema'
import { cleanBreakTags, cleanRequestTags, cleanStrayTail } from './proseTags'
import { sentResults, withoutCutNote } from './ruleNotes'

const STR = { type: 'string' } as const

/**
 * 判定交的（submit_judgment；0an：每一層都 additionalProperties: false）。degree 必填，其餘選填（沒寫照程式的參考值：屬性、基本功、DC、時間）。
 * minutes、dc 的範圍由 sanitizeJudgment 夾。
 */
export const JUDGE_SCHEMA = objectSchema({
  degree: { enum: ['critical', 'success', 'fail', 'fumble'] }, attr: STR, skill: STR, dc: { type: 'number' }, reason: STR, twist: STR,
  minutes: { type: 'number' }, new_person: { type: 'boolean' }, asked: STR,
}, ['degree'])

/**
 * 判定的 system 講 <input> 的 places 的一句（0ed；dev/adr/0106；一直都在：system 不隨請求變；那個鍵有才有，placesSaid）。
 * 待修 0ed（測試 session 0ds 重驗 M2）：「我前往鯨落」的轉折寫「抵達鯨落時……」，人其實沒到（被擋下、或算回報沒交前往），轉折卻進了摘要與記憶。
 * 判定在算回報之前，不知道去不去得了：玩家要去那裡時，理由與轉折只寫出發與路上。只是提到（打聽傳聞）照平常判定。
 */
export const JUDGE_PLACES_RULE = '<input> 的 places（有才有）是玩家的話提到的地方（街區或區的名字，現在站的不算）。玩家要去那裡時，人到不到得了不由你決定：移動由程式在你之後算，可能去不了；理由與轉折只寫出發與路上的事，不寫已經到了那裡、進去之後的事。只是提到、沒有要去時，照平常判定。'

/**
 * 判定的 system 講場景層 <person> 的「現在穿著」的一句（0ge；dev/work/0ge-dress-rule.md；一直都在：system 不隨請求變；那一欄有才有）。
 * 0fz 重驗：全裸打「整理一下儀容，準備出門」，判定的理由 3/6 寫成穿戴整齊、穿上衣櫃裡的外套與襯衫，正文再跟著寫。
 * 判定的 <person>（judge.json 的 person_desc 的 pc 的 wear）和寫正文同一份。只說事實與正面的寫法：穿著只照裝備狀態，這一步不會改變它。
 */
export const JUDGE_WEAR_RULE = '<person> 的「現在穿著」（有才有）是主角現在身上看得到的穿著，一件一個「名字（格位）」，後面接「沒穿……」的是看得到的地方沒穿的，「外套敞開」「外套已經扣上」是外套現在的樣子。穿著只照裝備狀態，這一步不會改變它：理由與轉折提到衣物時，只寫到拿起、找到、拿在手上為止，穿上要玩家自己到裝備頁操作；提到主角身上的穿著時照「現在穿著」寫，沒穿的就是沒穿。'

/**
 * 判定的 system 講 <input> 的 actor 的 pronoun 的一句（0ge；一直都在；那個鍵有才有，pronounOf）。
 * 0fz 重驗 A1：判定的理由寫「他拍平夾克」，其他理由都寫「她」：判定的請求沒有主角的外觀，AI 只能猜他或她。
 * 建角時玩家選的人稱代名詞（她、他、祂）原樣當事實送；沒選或選「自訂」時沒有這個鍵。
 * 0ll-C（r46 錯 14）：理由與轉折是給玩家讀的，視角是第二人稱，正文寫「你」、摘要卻寫「她」；規則改成提到主角一律寫「你」，代名詞只當事實。
 */
export const JUDGE_PRONOUN_RULE = '<input> 的 actor 的 pronoun（有才有）是玩家扮演的主角的人稱代名詞，只是參考的事實：理由與轉折是給玩家讀的，視角是第二人稱，提到主角一律寫「你」，不寫他的名字，也不用這個代名詞。'

/**
 * 判定的 system 講 <goods> 的一句（0gk；一直都在：system 不隨請求變；那一段有才有）。
 * 待修 0gk（0fp 重驗 N3）：買熱咖啡 6 次，扣的錢 2、15、3 不一，3 次正文寫付了錢、現金沒少。算回報的金額依據「照抄判定的一段字」，判定的理由與轉折卻是 AI 自己編的價錢，
 * 沒有任何一個價錢的來源。判定也看得到玩家的話提到的物品與店家標價；寫到付錢時照標價，沒有標價的不寫金額（金額由算回報照 <prices> 定）。
 * 沒買成錢不動是引擎定的（dropFailedPayments），判定不知道就會寫「吞了你六塊錢」，和結果那一行打架（r55 E）。
 */
export const JUDGE_GOODS_RULE = '<goods>（有才有）是玩家的話提到名字的物品與店家的標價；站在店裡的，標價後面接這間店今天上架的剩餘件數（貨架上的事實）。理由與轉折寫到付錢時，金額照標價寫；<goods> 沒有的東西，只寫付了錢，不自己編金額。沒買成的話，錢不會少。'

/**
 * 判定的 system 講 <outcomes> 的一句（0hn；一直都在：system 不隨請求變；那一段有才有）。
 * 待修 0hn（0fl，測試 session W16）：殺價失敗，結果是「今天的價錢不變」，轉折卻寫「價錢比剛才高了一截」。有些行動的結果完全由規則表照成功程度查出來（算回報不問 AI），
 * 判定不知道表怎麼寫。請求帶 <outcomes>：每一種成功程度程式已經定好的結果，理由與轉折在那個結果之內寫。
 */
export const JUDGE_OUTCOMES_RULE = '<outcomes>（有才有）是這種行動每一種成功程度程式已經定好的結果，不由你決定。你選定成功程度之後，理由與轉折照那一級的結果寫，它沒有提的後果不另外編。'

/** 判定的 <input> 的 actor 的 pronoun（0ge）：沒有就沒有這個鍵。 */
const pronounPart = (state: GameState, id: string): { pronoun?: string } => {
  const p = pronounOf(state, id)
  return p !== undefined ? { pronoun: p } : {}
}

/** 判定的 <input> 的 places（0ed）：沒有就沒有這個鍵。 */
const placesOf = (names: readonly string[]): { places?: string[] } => (names.length > 0 ? { places: [...names] } : {})

/**
 * 算關係交的（submit_relationship）：一般的鏈與成人場景收尾共用一份。一般的鏈收 id、amount、tag、memory；場景收尾收 id、amount（check 要求 amount）。
 * 好感的範圍由 check 夾（relateCheck、sceneRelateCheck）。
 */
export const RELATE_SCHEMA = objectSchema({
  items: { type: 'array', items: objectSchema({ id: STR, amount: { type: 'integer' }, tag: STR, memory: STR }, ['id']) },
})

/**
 * 算回報的輸出格式那一句（0an）。reward 不送結構化輸出：每一筆是一個效果，欄位隨種類變（效果的登錄表沒有欄位的宣告），
 * 列不完的鍵 Anthropic 的 schema 寫不出來（每一層要 additionalProperties: false）。所以格式寫在這一句，回來的字照樣由 check 解析、驗證。
 * 實際送的是 build 換上的 rewardOutput（rewardFormat.ts；待修 #23：from 的合法來源、整數、<people> 的 id、每一種效果的寫法）；這一句是 spec 的退路。
 */
export const REWARD_OUTPUT = '用 submit_reward 的格式交出。只回一個 JSON 物件，不要加說明、不要用程式碼區塊：{ "items": [ { "kind": "<種類>", …這個種類的欄位, "from": { "source": "<依據的來源>", "quote": "<照抄的一段字>" } } ] }；玩家明說要的那一筆加 "asked"（照抄玩家的原話）。沒有東西可以給就交 { "items": [] }。'

/**
 * 算回報講花費的一句（0fp；dev/adr/0112；預設資料 reward 的 framework 第 6 點是「6. 」接這一句）：判定寫了付錢、交出東西時，那幾筆也要交（負數）。
 * 測試 session C11：買了熱咖啡，現金一直是 8,500，背包裡沒有咖啡——role 只說「交出拿到的東西」，付出去的錢沒人交。
 */
/** 買東西失敗時結果裡的那一行（0i8）。 */
export const NOT_BOUGHT_LINE = '沒買成：這次的錢沒有動。'
export const REWARD_SPEND_RULE = '判定或玩家的話寫了主角付錢、交出東西時，那幾筆也要交：付出去的錢交 cash 或 cred 的負數，交出去的東西交 item 的負數；依據照抄判定或玩家原話裡的那一段字。買到、收下的東西用 <goods> 或參考範圍裡的 id。付的錢照價錢寫：<goods> 有標價的東西，金額就是標價（買幾件乘幾件）；沒有標價的東西（<goods> 裡沒有它），金額照 <prices>（有才有）裡同類東西的標價；同一樣東西每次付的錢一樣。'
/**
 * 算回報講時間的一句（0fp；預設資料 reward 的 framework 第 7 點是「7. 」接這一句）：判定的 minutes 已經算進時間，time 只給另外多花的（EVENTS 2.4 節：時間是判定加上 time）。
 * 測試 session C10：失敗的結果寫「時間：過了 1 小時」，時鐘卻走了 2 小時 30 分鐘（判定的 90 分鐘加上 time 的 1 小時）。
 */
export const REWARD_TIME_RULE = '時間已經照 <input> 的 minutes（判定花的分鐘）算進去了；time 只給判定以外、另外多花的時間，沒有就不交 time。'
/**
 * 算回報講進店的一句（0fp；預設資料 reward 的 framework 第 5 點是「5. 」接這一句）：要進一間店或設施時，block 與 at 照 <facilities> 那一行寫（同一塊街區裡也算）。
 * 測試 session C10：「去糖罐找一位熟客」「去半夢的後門找夢露」正文寫進了店，人還在街上——<places> 只有街區，AI 交不出進店的前往。
 */
export const REWARD_SPOT_RULE = '玩家要進一間店或設施時交前往（move），block 與 at 照 <facilities> 那一行前面的兩個代號寫；那間店就在現在這塊街區裡也一樣要交。'

/** data/ai/chains.json 的那一筆（AI_TASKS 2.7 節），原樣照抄。 */
export const FREE_ACTION_TEMPLATE: ChainTemplate = {
  chain: 'free_action',
  name: '自由行動',
  steps: [
    { id: 'roll', kind: 'code', run: 'roll_check' },
    { id: 'judge', kind: 'ai', task: 'judge', needs: ['roll'] },
    { id: 'hint', kind: 'code', run: 'reward_hint', needs: ['judge'] },
    { id: 'person', kind: 'code', run: 'new_person', needs: ['judge'], when: 'new_person' },
    { id: 'reward', kind: 'ai', task: 'reward', needs: ['judge', 'hint'] },
    { id: 'relate', kind: 'ai', task: 'relate', needs: ['judge', 'person'], when: 'cast_present' },
    { id: 'text', kind: 'ai', task: 'narrate', needs: ['judge', 'person', 'reward', 'relate'], mode: 'new' },
    { id: 'apply', kind: 'apply' },
  ],
  hooks: ['after_text'],
}

export interface JudgeInput {
  state: GameState
  pending: ActionPending
  /**
   * 重擲：這一次判定的屬性、基本功與 DC 照上一次的（0i8；重擲只換骰面，不換考的是什麼、難度多少）。
   * 判定的結果（成功程度、理由、轉折）照新的骰面重寫。第一次判定沒有。
   */
  pinned?: { attr: string; skill?: string; dc: number }
}
export interface JudgeOutput {
  judgment: Judgment
  clamps: ClampNote[]
}
export interface RewardInput {
  /** 算回報驗證用的狀態：鏈開始時的狀態，先套上行動的起手變更（ActionKindDef.prelude） */
  state: GameState
  pending: ActionPending
  judgment: Judgment
  hint: Effect[]
}
/**
 * 自由行動的算回報定案的結果（0ed；dev/adr/0106）：效果驗證、夾值後的那一份，加上 unreached——算回報交了、但現在去不了的「前往」的街區名字
 * （splitStuckMoves 換成一行「沒去成」的那幾筆；0ds）。沒有就沒有這個鍵。有的時候判定與算回報都是照「到得了」寫的：
 * 算回報交的記憶不收（這一步的記憶改由報告的摘要記），報告的摘要與 timeline 不帶判定的轉折（settledJudgment）。
 * exchange：現金與帳戶直接互換被擋下（dropExchange），一樣處理（判定寫的是「存進去了」）。
 */
export interface RewardResult extends ResolvedEffects {
  unreached?: string[]
  exchange?: true
}
/** 算關係（relate）收到的：在場有具名的人，與這一次結算的摘要。 */
export interface RelateInput {
  cast: Array<{ id: string; name: string } & CallNames>
  report: Record<string, unknown>
  /**
   * 驗證與夾值用的狀態（鏈開始時的；dev/adr/0027 第四節）：不放進請求（build 只送 cast 與 report）。
   * 試跑的樣本沒有它：那時只驗格式，不算變更。
   */
  state?: GameState
  /**
   * 這份草稿已經給過親密度的人（草稿的變更裡有他的親密度 meter；0bp）：算關係對他交的 amount 不算，標籤與共同記憶照收。
   * 不放進請求。只有鏈的寫法要求時才有（draftChains 的 relateYieldsAffinity；現在只有打工，親密度是規則表算的獨立一筆）。
   */
  settled?: readonly string[]
}
/** 算關係交出的定案結果。退路什麼都不記（AI_TASKS 4.1 節 relate 的退路：「一般的鏈不變」）。 */
export interface RelateOutput {
  changes: Change[]
  lines: string[]
  /** 成人場景收尾的算關係才有（M4-core-scene-ai）：每個對象這一場的親密度變化（已經夾在那一級的範圍裡）；放進 SceneEnv.closing.relate */
  affinity?: Record<string, number>
}
export const NO_RELATION: RelateOutput = { changes: [], lines: [] }

/** 在場有具名的 NPC（自由行動看隊上與場上的角色；role 是 npc）。 */
export function castOf(state: GameState): RelateInput['cast'] {
  return Object.values(state.actors).filter((a) => a.role === 'npc').map((a) => personFor(state, a.id))
}

/** 算關係一次最多看幾個人（AI_TASKS 4.1 節；超過的照順序截掉）。 */
export const RELATE_CAST_MAX = 8
/** 一則共同記憶最多幾個字（npcs 的 memory 效果收 200 字；這裡收得更短，一句話）。 */
export const RELATE_MEMORY_MAX = 120
/** 一筆的欄位。 */
const RELATE_FIELDS = ['id', 'amount', 'tag', 'memory'] as const

/**
 * 一般的鏈交什麼（規則的 general 段落的程式退路；成人場景收尾不用它）：每一筆的欄位。關係標籤的清單由注入配方給（npcs 登記的資料種類 rel_tags；
 * 沒給就不寫 tag）。預設資料、提示詞組可以蓋。
 */
export const RELATE_GENERAL_RULE = [
  'items 是一串，每一筆一個人：id（<cast> 裡的 id）；amount（好感的變化，整數，沒變就不寫）；tag（提議的關係標籤，只能用 <data> 的 rel_tags 列出的 id，沒有列就不寫）；memory（一句共同記憶，這一次真的發生的事；玩家扮演的主角寫「你」，不寫「主角」或他的名字，成功、失敗、大失敗都一樣；沒有就不寫）。',
  '這一次沒有變化的人不寫；誰都沒有變化就交 { "items": [] }。',
]

/**
 * 這一次真的在場、有互動的具名 NPC（dev/adr/0027 第四節；暫定）：ids 的順序（行動的對象、隊伍……），去重、只留 role 是 npc 的角色，最多 RELATE_CAST_MAX 位。
 * 沒參與的旁人（視野內的 bystanders）不算。
 */
export function relateCast(state: GameState, ids: readonly (string | undefined)[]): RelateInput['cast'] {
  const seen = new Set<string>()
  const out: RelateInput['cast'] = []
  for (const id of ids) {
    if (!id || seen.has(id) || state.actors[id]?.role !== 'npc') continue
    seen.add(id)
    out.push(personFor(state, id))
    if (out.length >= RELATE_CAST_MAX) break
  }
  return out
}

/**
 * 掛點 relate.cast 的回答（dev/adr/0029 第二節）：每個回答都收，接起來（照功能安裝的順序）。回答要是一串字串，不是就丟錯點名是誰；
 * 處理函式只讀（嚴格模式替它把關）。人選的去重、只留 NPC、上限由 relateCast 做。
 */
export function relateCastAnswers(k: Kernel, q: RelateCastQuery): string[] {
  if (k.hooks.owners('relate.cast').length === 0) return []
  const changed = k.strict ? readGuard(q.state) : null
  const answers = k.hooks.run('relate.cast', q)
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`relate.cast 的掛鉤直接改了狀態：${paths.join('、')}`)
  const out: string[] = []
  for (const { owner, result } of answers) {
    if (result === undefined || result === null) continue
    if (!Array.isArray(result) || !result.every((x) => typeof x === 'string' && x !== '')) throw new Error(`relate.cast（${owner}）回的格式不對：要是一串角色 id（字串）`)
    out.push(...result)
  }
  return out
}

/**
 * 算關係一般的鏈的驗證（PROMPTS 5.4 節；dev/adr/0027 第四節）：只驗格式與範圍，不看字的內容。
 * raw 是 { items: [{ id, amount?, tag?, memory? }] }：不能有別的欄；id 要在 <cast> 裡、不重複；amount 是整數；tag 是關係標籤的 id（效果 relation_tag 驗）；
 * memory 是一句話（1～RELATE_MEMORY_MAX 字，超過不截斷、算不過）。每一筆換成效果（affinity、relation_tag、memory；這一局沒有那種效果的欄不收），
 * 經 k.effects.resolve 驗證與夾值（來源 ai：單次上限、關係標籤只放進待確認）。沒有 state（試跑的樣本）只驗格式。
 */
export function relateCheck(k: Kernel, raw: unknown, input: RelateInput): { ok: true; value: RelateOutput; clamps: ClampNote[] } | { ok: false; errors: string[] } {
  if (!isRecord(raw) || !Array.isArray(raw.items)) return { ok: false, errors: ['items：要是一個陣列'] }
  const errors: string[] = Object.keys(raw).filter((f) => f !== 'items').map((f) => `${f}：沒有這個欄位，只能有 items`)
  const ids = new Set(input.cast.map((c) => c.id))
  const seen = new Set<string>()
  const effects: Effect[] = []
  const has = (kind: string): boolean => k.effects.has(kind)
  const settled = new Set(input.settled ?? [])
  raw.items.forEach((it, i) => {
    const at = `items[${i}]`
    if (!isRecord(it)) return void errors.push(`${at}：要是一個物件`)
    for (const f of Object.keys(it)) if (!(RELATE_FIELDS as readonly string[]).includes(f)) errors.push(`${at}.${f}：沒有這個欄位（可以寫：${RELATE_FIELDS.join('、')}）`)
    if (typeof it.id !== 'string' || !ids.has(it.id)) return void errors.push(`${at}.id：要是 <cast> 裡的人（${[...ids].join('、') || '沒有'}）`)
    if (seen.has(it.id)) return void errors.push(`${at}.id：${it.id} 重複了，一個人只寫一筆`)
    seen.add(it.id)
    if (it.amount !== undefined) {
      if (typeof it.amount !== 'number' || !Number.isSafeInteger(it.amount)) errors.push(`${at}.amount：要是整數`)
      else if (it.amount !== 0 && !settled.has(it.id)) {
        if (has('affinity')) effects.push({ kind: 'affinity', key: it.id, amount: it.amount })
        else errors.push(`${at}.amount：這一局沒有親密度`)
      }
    }
    if (it.tag !== undefined) {
      if (typeof it.tag !== 'string' || it.tag.trim() === '') errors.push(`${at}.tag：要是關係標籤的 id`)
      else if (has('relation_tag')) effects.push({ kind: 'relation_tag', npc: it.id, tag: it.tag })
      else errors.push(`${at}.tag：這一局沒有關係標籤`)
    }
    if (it.memory !== undefined) {
      const m = typeof it.memory === 'string' ? it.memory.trim() : ''
      if (m === '') errors.push(`${at}.memory：要是一句話`)
      else if (Array.from(m).length > RELATE_MEMORY_MAX) errors.push(`${at}.memory：${Array.from(m).length} 字，超過 ${RELATE_MEMORY_MAX} 字`)
      else if (has('memory')) effects.push({ kind: 'memory', text: m, weight: 1, who: [it.id] })
      else errors.push(`${at}.memory：這一局沒有共同記憶`)
    }
  })
  if (errors.length > 0) return { ok: false, errors }
  if (!input.state) return { ok: true, value: { changes: [], lines: [] }, clamps: [] }
  const resolved = k.effects.resolve(effects, makeEffectCtx(k, input.state, { source: 'ai', clampAsked: true }), 'items')
  if (resolved.errors.length > 0) return { ok: false, errors: resolved.errors }
  // auto：這幾句的重要程度由程式照整份報告定（npcs 的 memoryChanges），不是 AI 定。
  // with：一人一句，每句只算那個人的；同一件事裡其他在場的人（<cast> 與隊友）另外記著，不會被寫成沒參與
  const beside = [...new Set([...ids, ...(input.state.party ?? [])])].filter((id) => id !== input.state!.pc && !leftOutside(k, input.state!).includes(id))
  const changes = resolved.changes.map((c) => (c.op === 'npcs.memory.add' ? { ...c, auto: true, with: beside } : c))
  return { ok: true, value: { changes, lines: resolved.lines }, clamps: resolved.clamps }
}

export interface NarrateInput {
  /** 寫正文的模式（PROMPTS 5.2 節的表：new、continue、rewrite、event_open、defeat_cliffhanger、pitch、deal、combat……；NARRATE_MODES） */
  mode: string
  /** 報告的摘要（寫正文收到的報告）。自由行動是判定的結果；戰鬥是結果與 timeline；每一條鏈各自決定放什麼 */
  report: Record<string, unknown>
  /** 定案的結果，一行一筆；編號是 1 起算的行號 */
  results: string[]
  /**
   * 玩家寫的寫法指令（略過的場景、戰鬥結束、戰敗事件；最多 200 字）：原樣放進 <direction>，我們這端不篩選、不改寫、不提示（使用者 2026-11-25）；
   * 不合規的由服務商擋，被擋時照一般 AI 失敗走退路。只影響經過與文風，不改任何結果與數字。
   */
  direction?: string
  /**
   * 身邊沒參與這件事的人（dev/adr/0023 P10；NPC_SYSTEM 5.3、PROMPTS 的 <bystanders>）：視野內、依距離、最多 4 位，只有名字與身分。
   * 只當背景；非空才有這個鍵（沒有人時請求和以前逐位元組相同）。潤色（polish）不帶。
   */
  bystanders?: Array<{ name: string; role?: string }>
  /**
   * 玩家在畫面上剛讀到的那段內容文字（0cn；dev/adr/0091；AI_TASKS 2.7 節）：草稿的 narration.story（任務點、選項、結果寫好的字……），一行一段，
   * 原樣放進 <story>（照這段寫，不要和它矛盾）。不是結果：<results>、<covered> 與驗證都不看它。非空才有這個鍵（沒有時請求和以前逐位元組相同）
   */
  story?: string[]
  /** continue 模式：已經寫好的正文（原樣放進 <written>，接著寫；dev/adr/0027 第三節）。有才有這個鍵 */
  written?: string
  /** 散文槽（文字槽寫了 narrate）：這一段最多幾個字；超過算驗證不過（會重試）。有才有這個鍵 */
  max?: number
  /** 這一份寫的是內海時，沒跟進去、留在外面的隊友（actor id；narrated.ts 的 outsideOf）：只給注入資料的 here 與 cast，不進 <input>。有才有這個鍵 */
  outside?: string[]
  /** 寫的是哪一份已經提交的報告（id；散文槽、開場白、重寫、續寫）：前文只到它之前（TaskPrompt.at），不進 <input>。有才有這個鍵 */
  at?: string
  /** 重寫、續寫（shell/pastNarrate.ts）：組提示詞讀 at 那一份的時候的狀態（TaskPrompt.past），不進 <input>。有才有這個鍵 */
  past?: true
  /** 這一份的對象（id，最重要的在前；v0.1.7 B1）：people 混著主角與隊伍，光看它分不出誰是對象。給世界書，不進請求的字。有才有這個鍵 */
  cast?: string[]
  /** 這一份寫的任務線（flow.ts；v0.1.7 B9）：上一段是別條線、或這一份是開頭時不帶上一段的正文。不進請求的字。有才有這個鍵 */
  line?: ReportLine
}

/**
 * 寫正文的模式（PROMPTS 5.2 節的表；dev/adr/0027 第三節）：<mode> 那一段送「id：寫法」；表裡沒有的（new、combat、polish……）只送 id（和以前逐位元組相同）。
 * 寫法是程式的退路文字；預設資料、提示詞組改的是規則的段落，這一句跟著模式走。寫法裡提到別的段落只寫標籤的名字、不加角括號（<mode> 在 user 訊息裡，
 * 不讓一段的內容裡出現另一段的標籤）。
 */
export const NARRATE_MODES: Readonly<Record<string, string>> = {
  continue: '接著已經寫好的正文（written 那一段）往下寫，不重複它、不改任何結果。',
  rewrite: '照玩家的意思（direction 那一段）把這一段重寫；results 的每一行照樣要在，內容必須和它們一致。',
  event_open: '把 report 裡事件的開頭寫成一段，停在選項之前；不替主角選、不寫之後的事。',
  defeat_cliffhanger: '寫戰敗之後的前半：把 report 的「開頭」那一幕寫成一段，停在選項之前；不替主角選、不寫之後的事。',
  pitch: '用中間人的口吻開口，介紹 report 裡的委託；內容照它寫，不加條件、不改報酬。',
  deal: '寫話裡的角力；選項與結果照程式結算的寫。',
  // M7-chains（dev/adr/0029 第三節）：委託結束、收播、戰鬥中每一回合的一小段
  gig: '寫成一場團的尾聲：這一趟的評價、報酬與路線的後果照 results 寫，帶到每一個去了的人。',
  broadcast: '寫收播：觀眾的反應、這一場的目標與熱度照 results 寫，短篇。',
  combat_round: '只寫 report 裡這一回合的幾拍，三到五句；照 timeline 的順序，不寫回合以外的事、不預告結果。',
  // 0cw（dev/adr/0095）：開場白——開局的幾則日誌（建角、出身帶來的夥伴、回到住處……）合成一段
  // 0cv O1（真 AI 重驗 0cw：7 個出身有 3 個寫到推門、伸手拉門把、站在門口）：收尾一定還在屋裡，門外的事最多是跡象。只寫正面的要求，不列出門的動作（0bq：反例會被照抄）
  // 0e3 O1（0.3.14 重驗仍 3／7：人在屋裡卻走到門邊、手搭在門把或門框上，「門還沒開」字面上沒違反）：把最後一個畫面寫成正面的樣子——
  // 主角在屋裡原本待的地方做自己的事、聽見門外的跡象、人還在原處（使用者的規格：停在門外有人、主角還沒動）
  // 0h9（使用者 2026-12-11）：出身夥伴照出沒表在別處，開場白照她們實際的位置寫（people 的 where），不寫她們在屋裡；寫成正面的樣子（0bq：反例會被照抄）
  opening: '這是開局的第一段：把 report 裡開局的這幾件事照 timeline 與摘要的順序寫成一段開場，交代主角是誰、從哪裡來、身邊有誰（people 是主角開局時生活裡的人；有 where 的人，where 就是她現在的位置，開場白照 where 寫：她在那裡過自己的日子，在主角的屋裡只有想起她、或手機裡來的消息；沒有 where 的人才在主角身邊）。結尾主角還在住處的屋裡：門還沒開、還沒出門，出門是玩家下一步自己選的事。最後一個畫面是主角在屋裡原本待著的地方（例如床邊、桌前、窗邊）做自己的事，門外傳來有人在等的跡象（腳步聲、有人叫門），主角聽見了，人還在原處、還沒往門口去。',
}

/** <mode> 那一段的內容：表裡有寫法的送「id：寫法」，其餘只送 id。 */
export const modeLine = (mode: string): string => (Object.hasOwn(NARRATE_MODES, mode) ? `${mode}：${NARRATE_MODES[mode]}` : mode)

/** <bystanders> 那一段的內容：一行一位「名字（身分）」，沒有身分只寫名字。 */
export const bystanderLines = (list: ReadonlyArray<{ name: string; role?: string }>): string => countRows(list.map((b) => (b.role ? `${b.name}（${b.role}）` : b.name))).join('\n')

/** 寫正文的 system 講 <bystanders> 的一句（一直都在：system 不隨請求變，M7-context-core；這一段有才有）。 */
export const BYSTANDERS_RULE = '<bystanders>（有才有）是身邊沒參與這件事的人，只當背景：不讓他們說話或動作影響結果，不給他們任何結果。'
/**
 * 寫正文的 system 講 <story> 的一句（0cn；dev/adr/0091；一直都在：system 不隨請求變；這一段有才有）。
 * 待修 Q10：玩家剛在任務視窗讀到的任務點、選項的敘事沒進請求，正文和它對不上。
 */
export const STORY_RULE = '<story>（有才有）是玩家在畫面上讀過的那段內容文字（任務點、選項與結果寫好的字，建角時的出身與玩家自己寫的背景）：照這段寫，不要和它矛盾；玩家已經讀過，不整段照抄。它不是結果，不改 <results>。'
/**
 * 寫正文的 system 講 <report> 的 next 的一句（0cw；dev/adr/0095；一直都在：system 不隨請求變；這個鍵有才有）。
 * 開場白帶「出門時會彈出的出身線開頭那一幕」：寫正文要知道門外有人，但相遇本身要等玩家出門、選了「接下來」才寫（0cn 另一份）。
 * 0e1（dev/adr/0101）：任務的這一步開出來的下一個任務點也放 next（草稿的 narration.next）；第一週 ④ 選「下去打」的正文先寫了 ④a 的潛下去、在子網裡走。
 * 說明句多「只寫到這一步本身為止、收尾停在這一步做完的那一刻、不寫主角朝它動身」（0e3 O1 同一個毛病：人走到門邊、手搭門把）。只說事實與正面的寫法。
 */
export const NEXT_RULE = '<report> 的 next（有才有）是主角下一步才會遇到、還沒發生的事（例：出門時才會遇到的那一幕、任務的下一個任務點）：這一段只寫到這一步本身為止，收尾停在這一步做完的那一刻；next 的事不寫它發生，也不寫主角朝它動身，最多留下一點跡象（例如門外有人在等）。'
/**
 * 寫正文的 system 講 <report> 的 net 的一句（0cv；dev/adr/0098；一直都在：system 不隨請求變；這個鍵有才有）。
 * 待修 0cv（S10）：內海的正文被寫成實體世界（渡口寫成鐵皮棚屋與食堂、過礁寫成貼著水道冷壁下沉、深海寫成真的水），流竄 AI 的自稱被當成普通的字
 * （「鏘！」寫成碰杯聲、「神父不在」寫成教堂）。不列實體世界的反例片語（0bq：反例會被照抄），只說是什麼、怎麼寫。
 * 0e3（dev/adr/0102）：多 edge（跨過網內與現實的那一份：enter 從現實接進網內、leave 從網內回到現實；草稿套用前後一邊在網內、一邊不在）；
 * 包 <net> 的寫法搬到輸出格式（NET_WRAP_RULE，system 的最後），這裡只說網內的段落寫在 <net> 裡。
 */
export const NET_RULE = '<report> 的 net（有才有）：where 是主角所在的網內地點，外到內，一行「名字：是什麼」。有 where 表示這一段發生在網內（內海）：主角的意識在網路空間，身體躺在現實的接入點。內海、深海、牆、礁、渡口、淺灘、海流、潛、浮是網路空間的叫法，指的是資料與訊號，不是實體世界的水、船與建築；網內的段落寫網內的質感（訊號的顏色、聲音的形狀、壓力、粉色的雜訊、化身的觸感），寫在 <net> 標記裡（怎麼包照最後的輸出格式）；訊息裡若有現實的區與街區，那是身體躺著的地方，不寫進網內的段落。edge（有才有）表示這一段跨過網內與現實的邊界：enter 是從現實接進網內，leave 是從網內回到現實；沒有 edge 時整段都在網內。beings 是網內的存在（流竄 AI）：不是人、沒有肉身，照 about 寫；name 是牠的自稱，就算聽起來像一句話、一個聲音或一個地方，也只當名字用；代名詞用「牠」。'
/**
 * 寫正文的輸出格式裡講 <net> 怎麼包的一句（0e3；dev/adr/0102；接在 COVERED_RULE 前面，引擎接在 system 的最後，提示詞組改不到；一直都在）。
 * 0cv 之後內海的正文仍有一成多沒包（colony.talk、colony.dive、deep.choice、dive.enter）：包的要求原本只在 NET_RULE 一長句的中間，
 * execution 那一句又說「layer 是 net 的節拍」（請求的 timeline 只有字、沒有 layer，模型看不到哪一拍是網內）。輸出格式離輸出最近，寫成一條明確的格式。
 */
export const NET_WRAP_RULE = '<report> 有 net 的 where 時，網內的正文寫在 <net> 與 </net> 之間：沒有 edge 時整段都包起來，正文的第一行寫 <net>，正文的最後（<covered> 那一行之前）寫 </net>；edge 是 enter 或 leave 時，只包網內的那幾段，現實的那幾段（身體、接入點）寫在標記外面。'
/**
 * 寫正文的 system 講 <report> 的 stay 的一句（0ds；dev/adr/0100；一直都在：system 不隨請求變；這個鍵有才有）。
 * 待修 0ds（0cr 真 AI 重驗）：玩家寫「我前往鯨落」、引擎判定去不了（位置沒變），正文卻寫成走過去、進了鯨落。
 * 只說事實與正面的寫法（0bq：反例會被照抄）：位置沒變，沒去成的地方只能是想去、望過去、停在原地。
 */
export const STAY_RULE = '<report> 的 stay（有才有）：not_reached 是玩家的話裡提到、但這一步沒有到的地方，主角的位置沒有變，人還在原來的地方。這一段只寫主角留在原地的樣子：想去、望向那裡、被什麼擋下或自己停下來；<results> 若寫了沒去成的原因，照那個原因寫。不寫成已經走到、進去或抵達。'
/**
 * 寫正文的 system 講主角摘要裡「出身的中間人」的一句（0e5；dev/adr/0105；一直都在：system 不隨請求變；那一行有才有）。
 * 待修 0e2（測試 session N5）：第一週的字只寫「中間人」，AI 替他編了名字（任大勇、加藤雅人）。任務的字換名字是 0e2 A 案；
 * 這一句配上注入配方 actor 的「出身的中間人：名字」（promptData.ts、people.ts 的 originFixerName），所有寫正文的請求都知道他叫什麼。只說事實與正面的寫法。
 */
export const FIXER_RULE = '<data> 的 actor 裡「出身的中間人」那一行（有才有）是主角的中間人的名字：<story>、<report> 或玩家的話寫到主角的中間人而沒有寫名字時，指的就是他，用這個名字稱呼他。沒有這一行時，沒寫名字的中間人就寫「中間人」，不另外替他取名字。'
/**
 * 寫正文的 system 講場景層 <person> 的「現在穿著」的一句（0ei；dev/adr/0108；一直都在：system 不隨請求變；那一欄有才有）。
 * 待修 0ei（使用者瀏覽器回報）：主角穿著水手服上衣與百褶裙，喝試劑的正文卻寫「工裝褲布料磨過大腿」——寫正文的主角描述只有身體，AI 自己編衣服。
 * 這一句配上外殼內建的 pc 描述的 wear 欄（people.ts 的 wearFor，核心 seenWear 的看得到的穿著）。只說事實與正面的寫法（0bq：反例會被照抄）。
 * 0ge（使用者 2026-12-11 裁決；0fz 重驗：全裸打「整理一下儀容，準備出門」，正文 3/6 讓主角從衣櫃拿衣服穿上，裝備沒變）：穿著只照裝備狀態，
 * 這一步的正文不會改變它；玩家要穿衣時，衣物只寫拿起、找到、拿在手上，穿上是玩家之後在裝備頁做的事。外套敞開或扣上在「現在穿著」後面（people.ts 的 WEAR_COAT_OPEN、WEAR_COAT_CLOSED）。
 */
export const WEAR_RULE = '<person> 的「現在穿著」（有才有）是這個人這一步做完時身上看得到的穿著，一件一個「名字（格位）」，後面接「沒穿……」的是看得到的地方沒穿的，「外套敞開」「外套已經扣上」是外套現在的樣子；被外套蓋住、穿在裡面看不到的不列。寫到他的衣著時照這一份寫，用這些衣物的名字與樣子。穿著只照裝備狀態，這一步的正文不會改變它：衣著的變化（換上、脫下、扣上或打開外套）只寫 <results>、<story> 與上一段的結尾裡有的；玩家要主角穿衣、整理衣著時，衣物只寫到拿起、找到、拿在手上為止，穿上要玩家自己到裝備頁操作。同一個人另有「穿著」之類的描述而和它不一樣時，以「現在穿著」為準。'
/**
 * 寫正文的 framework 講錢與東西進出的一句（0fp；dev/adr/0112；預設資料 narrate 的 framework 第 2 條同一句）。
 * 測試 session C11：「在販賣機買一罐熱咖啡」的正文寫「她付了錢」「把咖啡揣進口袋」，<results> 卻沒有扣錢、沒有咖啡——現金與背包都沒變。
 * 只說事實與正面的寫法：付錢、收下、帶走只寫 <results> 有的；當場吃喝用掉的小東西不算收下。
 */
export const GOODS_FLOW_RULE = '錢與東西的進出只照 <results> 寫：主角付出去的錢、收下或帶走的東西，都要是 <results> 裡有的那幾筆；<results> 沒有的，不寫成付了錢、收進口袋或帶走，當場吃掉、喝掉、用掉的小東西可以寫。價錢與金額也只照 <results> 寫：<report> 的 reason 與 twist 寫的金額和 <results> 不同時，以 <results> 為準；<results> 沒有付錢的，不寫價錢。'
/** 寫正文的 system 講 <direction> 的一句（一直都在；這一段有才有）。 */
export const DIRECTION_RULE = '<direction>（有才有）是玩家寫的寫法指令：照它寫經過與文風；它不改 <results> 的任何結果與數字。'

/** 寫正文與潤色的輸出格式那一句（引擎接在 system 的最後；PROMPTS 5.2 節的第 21 條）。 */
export const COVERED_RULE = '輸出只有兩部分：正文，和正文後面的最後一行 <covered>，列出寫到的 <results> 編號，用逗號隔開；<results> 沒有編號可列時，那一行寫成 <covered></covered>；這一行之後就結束。'
/** 寫正文與潤色的輸出格式（0e3）：<net> 怎麼包（NET_WRAP_RULE）接著 <covered>（COVERED_RULE）。 */
export const PROSE_OUTPUT = `${NET_WRAP_RULE}${COVERED_RULE}`

/**
 * 寫正文的提示詞宣告（段落 id：role、framework、direction、bystanders、硬規則、文風、execution、negative）。
 * direction、bystanders 兩段一直都在（M7-context-core：以前帶 when，有沒有導演意圖、身邊有沒有人會讓整份 system 重寫，快取讀不到）。
 */
export const NARRATE_PROMPT: TaskPromptSpec = {
  sections: ruleSections({
    role: '照報告與定案的結果寫這一段正文。',
    framework: `<results> 的每一行都要寫到，不寫 <results> 以外的收穫；${GOODS_FLOW_RULE}擲骰與數值不寫進文字。視角是第二人稱：<report> 的 protagonist 是玩家扮演的主角，寫成「你」，不寫他的名字；day 是遊戲的第幾天，第 1 天沒有「前幾天」。<results> 與 <report> 的 summary 是系統記下來的結果，不是要照抄的句子：寫成故事裡發生的事，不照抄記錄的句式（例：「某地開始有人在傳：……」要寫成誰在傳、怎麼傳進你耳裡，不原句搬進正文）。正文和對白全用{{language}}寫，不夾整句或片語的外語；專有名詞、招呼與口頭禪除外。`,
    extra: [
      { id: 'direction', text: DIRECTION_RULE },
      { id: 'bystanders', text: BYSTANDERS_RULE },
      { id: 'story', text: STORY_RULE },
      { id: 'next', text: NEXT_RULE },
      { id: 'net', text: NET_RULE },
      { id: 'stay', text: STAY_RULE },
      { id: 'fixer', text: FIXER_RULE },
      { id: 'wear', text: WEAR_RULE },
    ],
    style: true,
    execution: LANGUAGE_RULE,
  }),
  hard: hardList(HARD_ALL, ['H2', 'H3', 'H12'], HARD_WRITES), output: PROSE_OUTPUT, styles: ['narrate'], adult: ['adult_scene'], prose: true,
}

/** 非空才帶 bystanders 這個鍵。 */
export const bystandersPart = (list: Array<{ name: string; role?: string }>): { bystanders?: Array<{ name: string; role?: string }> } => (list.length > 0 ? { bystanders: list } : {})
/** 有非空的一段才帶 story 這個鍵（0cn）：空字串的段落略過，其餘原樣照抄。 */
export const storyPart = (list: readonly string[] | undefined): { story?: string[] } => {
  const lines = (list ?? []).filter((x) => typeof x === 'string' && x.trim() !== '')
  return lines.length > 0 ? { story: [...lines] } : {}
}
/**
 * 報告的 next（0e1；dev/adr/0101）：草稿的 narration.next（功能寫的、這一步之後才會發生的事，例：任務這一步開出來的下一個任務點）原樣照抄，
 * 放進寫正文的 <report> 的 next（NEXT_RULE：不寫它發生）。空字串的段落略過；沒有就沒有這個鍵（請求和以前逐位元組相同）。
 */
export const nextPart = (list: readonly string[] | undefined): { next?: string[] } => {
  const lines = (list ?? []).filter((x) => typeof x === 'string' && x.trim() !== '')
  return lines.length > 0 ? { next: [...lines] } : {}
}
export interface NarrateOutput {
  text?: string
  /** 正文漏寫的那幾行（<results> 的編號，1 起算） */
  uncovered: number[]
  /**
   * 沒過格式檢查（M7-engine-followups-3 第 6 項；M7-plan 9.28 EP (c)）：硬規則 H4、H10 試到最後都沒過，這是最後一次的原文；一句一條沒過的原因。
   * 過了的沒有這個鍵。寫進報告的 narration.unchecked
   */
  unchecked?: string[]
}

/** 正文寫進報告 narration 的那幾欄（text、uncovered、unchecked；沒有正文是空的）。每一條鏈的套用與寫回都用它，欄位才不會漏帶。 */
export function proseFields(t: Pick<NarrateOutput, 'text' | 'uncovered' | 'unchecked'> | undefined): { text?: string; uncovered?: number[]; unchecked?: string[] } {
  if (!t?.text) return {}
  return { text: t.text, ...(t.uncovered.length ? { uncovered: [...t.uncovered] } : {}), ...(t.unchecked?.length ? { unchecked: [...t.unchecked] } : {}) }
}

/**
 * 要寫正文的報告記下之後算不回來的兩樣（寫正文在套用之後才寫，所以每一條鏈套用時就記，重寫、續寫照它）：
 *   outside  留在內海外面的隊友（ReportNarration.outside；v0.1.8 R1、dev/adr/0148）：沒有隊友時沒有這個鍵
 *   net      網內的地點與跨界（ReportNarration.net；v0.1.8 F3、dev/adr/0149）：沒有網內的地點時沒有這個鍵
 * at 是這一份請求用的那兩樣。AI 或寫正文關著、記憶被抹掉（不寫正文）時兩個都沒有。
 */
export function recordFields(ctx: Pick<ChainCtx, 'state' | 'settings'>, draft: Pick<ReportDraft, 'outcome'>, at: { outside: () => readonly ActorId[]; net: () => NetFrame }): Pick<ReportNarration, 'outside' | 'net'> {
  const { state, settings } = ctx
  if (!settings.ai || !settings.narrate || draft.outcome.amnesia === true) return {}
  const net = netRecordOf(at.net())
  return { ...((state.party ?? []).some((id) => id !== state.pc) ? { outside: [...at.outside()] } : {}), ...(net ? { net } : {}) }
}

/** 自由行動、戰鬥的那兩樣：都照開始時的狀態（請求也是）。 */
export const recordNow = (ctx: Pick<ChainCtx, 'k' | 'state' | 'settings'>, draft: Pick<ReportDraft, 'outcome'>): Pick<ReportNarration, 'outside' | 'net'> =>
  recordFields(ctx, draft, { outside: () => leftOutside(ctx.k, ctx.state), net: () => narrateNetOf(ctx.k, ctx.state, { ids: null }) })

const json = (v: unknown) => JSON.stringify(v, null, 1)
/** <report> 的內容：摘要不帶守備縮減那一句（ruleNotes.ts）；party 是空的就不帶這個鍵（隊伍在 people）。 */
const reportJson = (report: Record<string, unknown>) => json(Object.fromEntries(Object.entries(report ?? {})
  .filter(([key, v]) => !(key === 'party' && Array.isArray(v) && v.length === 0))
  .map(([key, v]) => [key, key === 'summary' && typeof v === 'string' ? withoutCutNote(v) : v])))
const numbered = (lines: string[]) => (lines.length ? lines.map((l, i) => `${i + 1}. ${l}`).join('\n') : NO_RESULTS)

/**
 * <results> 沒有任何一筆時送的規則面事實（0bo）：不送空標籤或「（沒有）」，模型會把它讀成「請求缺東西」而回後設的說明。
 * 寫的是事實與寫法（只照報告寫、不補收穫），不含編號；<covered> 照樣可以空著。
 */
export const NO_RESULTS = '這一步沒有另外定案的結果（沒有數值變化）：只照 report 的經過與摘要寫，不自己補收穫、損失或狀態的變化。report 很簡短時，正文就寫那一刻的畫面（兩三句，視角是「你」）；report 沒交代的去向與後果不用補，也不用說明正文怎麼寫。'

/** 寫正文與潤色的 <input>：報告、結果、開場的指示那些都在自己的段落，不再重複一次；只剩散文槽的字數上限（max）沒有別的地方寫，有才帶。 */
const proseInputSection = (input: { max?: number }): Array<[string, string]> => (input.max !== undefined ? [['input', json({ max: input.max })]] : [])

/**
 * 取出正文結尾的 <covered>，拿掉它，回傳正文與寫到的編號。沒有交就是 null。
 * <covered> 在整段的最尾端時照舊（閉合的、或沒閉合到行尾；開頭就有標籤、結尾還有一個時從第一個標籤切起）。
 * 0gp：<covered> 後面還有字（約定的格式到那一行就結束，後面多出來的不是正文）時，原本整個不認、連編號都取不到；現在取最後一個 <covered>
 * （閉合到 </covered>、沒閉合就到那一行的結尾），後面的字接在正文後面，交給 cleanStrayTail 看形狀。前面沒有正文而後面有字（模型把 <covered> 寫在最前面）時照舊：只拿掉標籤、字都留著。
 */
export function splitCovered(raw: string): { text: string; covered: number[] | null } {
  const m = /<covered>([\s\S]*?)<\/covered>\s*$/.exec(raw) ?? /<covered>([^\n<]*)\s*$/.exec(raw)
  if (m) {
    const covered = (m[1]!.match(/\d+/g) ?? []).map(Number)
    return { text: raw.slice(0, m.index).replace(/<\/?covered>/g, '').trim(), covered }
  }
  const open = raw.lastIndexOf('<covered>')
  if (open < 0) return { text: raw.replace(/<\/?covered>/g, '').trim(), covered: null }
  const before = raw.slice(0, open)
  const rest = raw.slice(open + '<covered>'.length)
  const close = rest.indexOf('</covered>')
  const stop = close >= 0 ? close : Math.min(...[rest.indexOf('\n'), rest.indexOf('<')].filter((n) => n >= 0), rest.length)
  const after = rest.slice(stop + (close >= 0 ? '</covered>'.length : 0))
  if (before.trim() === '') return { text: raw.replace(/<\/?covered>/g, '').trim(), covered: null }
  const covered = (rest.slice(0, stop).match(/\d+/g) ?? []).map(Number)
  return { text: `${before.trimEnd()}\n${after.trim()}`.replace(/<\/?covered>/g, '').trim(), covered }
}

/**
 * 正文的硬規則（AI_TASKS 4.1 節「正文的硬規則」，PROMPTS H4、H10）。目的是沉浸：不寫戰報。只擋三類，一小組正規式，寧可漏擋也不誤殺：
 * 世界裡的數字（時間、人數、樓層、對白裡的錢）不擋。
 */
const STATUS_BAR = [
  /^\s{0,3}#{1,6}\s/m, // 標題
  /\b(?:HP|MP|AP|SP|XP|DC|LV)\s*[:：]?\s*[-−+]?\d/, // HP: 999/999、AP 3
  /(?:生命值?|感載|過載|護甲|行動點|餘韻|沉溺)\s*[:：]?\s*\d+\s*[/／]\s*\d+/, // 感載 0/52
]
const DICE_JARGON = [
  /(?:擲出|骰出|擲到|骰到|擲得)\s*\d/, // 擲出 17
  /\bDC\s*\d/, // DC 13
  /\b\d*d(?:4|6|8|10|12|20|100)\b/, // d20、2d6
  /\brolled\s+\d/i,
  /命中率/,
]
const MECHANIC_NUMBERS = [
  /\d[\d,]*\s*點\s*(?:的\s*)?(?:傷害|生命|血量|感載|護甲|行動點|HP)/, // 3 點傷害
  /(?:傷害|生命值?|血量|感載|護甲|行動點|HP)\s*[:：]?\s*[-−+＋－]\s*\d/, // 生命 −12
  /(?:造成|受到|承受|失去|損失)\s*\d[\d,]*\s*(?:傷害|生命|感載)/, // 造成 40 傷害
]
const anyOf = (list: RegExp[], text: string) => list.some((re) => re.test(text))

/** 硬規則沒過時存進報告的白話（unchecked；不寫規則編號，給玩家看）。 */
export const UNCHECKED_STATUS_BAR = '正文裡有標題、狀態欄或系統訊息。'
export const UNCHECKED_NUMBERS = '正文裡寫了擲骰、DC 或傷害、生命、感載的數字。'

/**
 * 寫正文與潤色共用的檢查：不能是空的；硬規則 H10（標題、狀態欄）與 H4（骰值、機制的數字）；對照 <covered>。max：散文槽的字數上限（超過不截斷，算不過）。
 * H4、H10 沒過時帶 salvage：試到最後都沒過，這一次的原文照樣存成正文、標 unchecked（EP (c)；runTask 只在 onExhausted 是 wait 的任務用它）。
 */
function checkProse(raw: unknown, results: string[], max?: number): { ok: true; value: NarrateOutput; marks: string[] } | { ok: false; errors: string[]; salvage?: NarrateOutput } {
  if (typeof raw !== 'string') return { ok: false, errors: ['正文要是文字'] }
  const split = splitCovered(raw)
  const { covered } = split
  // 正文結尾不是正文語言的行（0gp：模型在正文後面多寫的英文自言自語）：只看字的種類與行數，不看內容
  const stray = cleanStrayTail(split.text)
  // 請求用過的標籤（0bo）：殘留的拿掉；整段在講請求的格式（提到 <results> 之類）不是正文，這一次算失敗，走重試或退路，不寫進日誌
  const tags = cleanRequestTags(stray.text)
  if (tags.meta) return { ok: false, errors: [META_ERROR] }
  // HTML 的換行標籤（<br>、</br>）換成換行（0br；只看標籤的形狀）
  const text = cleanBreakTags(tags.text).text
  if (!text) return { ok: false, errors: ['正文是空的'] }
  if (max !== undefined && Array.from(text).length > max) return { ok: false, errors: [`正文 ${Array.from(text).length} 字，超過這一格的 ${max} 字`] }
  // 對照：少了哪一行，或沒有交 <covered>，標「沒寫到」。不算失敗、不改任何結果。<covered> 的編號是送出去的那幾行的，記下來的是原本結果的行號
  const uncovered = sentResults(results).filter((_, i) => !covered?.includes(i + 1)).map((r) => r.n)
  const bar = anyOf(STATUS_BAR, text)
  const nums = anyOf(DICE_JARGON, text) || anyOf(MECHANIC_NUMBERS, text)
  const errors = [...(bar ? ['H10：正文不寫標題、狀態欄、系統訊息'] : []), ...(nums ? ['H4：擲骰、DC、傷害與生命、感載的數字不寫進文字，用描寫呈現'] : [])]
  if (errors.length > 0) return { ok: false, errors: errors.slice(0, 1), salvage: { text, uncovered, unchecked: proseUnchecked(text) } }
  return { ok: true, value: { text, uncovered }, marks: uncovered.length ? ['uncovered'] : [] }
}

/** 正文提到請求的標籤時的失敗原因（會當 <previous_error> 回給模型重試）。 */
export const META_ERROR = '正文裡出現了請求用的標籤名（像 results、report 的角括號標籤）：只寫這一段的正文本身，不要說明或引用請求的格式；沒有可寫的收穫就只照 report 的經過寫。'

/** 一段正文沒過哪幾條硬規則（H10、H4），白話；過了是空的。潤色的退路（照用寫正文的那一段）也用它，沒過的記號才不會在潤色失敗時掉。 */
export function proseUnchecked(text: string): string[] {
  return [...(anyOf(STATUS_BAR, text) ? [UNCHECKED_STATUS_BAR] : []), ...(anyOf(DICE_JARGON, text) || anyOf(MECHANIC_NUMBERS, text) ? [UNCHECKED_NUMBERS] : [])]
}

/**
 * 算回報的驗證情境：這一批回報是一次行動的結算，判定已經花掉的時間算進總時間（合計後受行動種類的時間上限管），
 * 行動其餘的變更（時間、亂數的游標）當成 tail 一起驗，套用才不會失敗。
 */
function rewardEffectCtx(k: Kernel, input: RewardInput, clampAsked: boolean, source: EffectCtx['source']): EffectCtx {
  return makeEffectCtx(k, input.state, {
    source, clampAsked, actor: input.pending.actor, grade: input.pending.grade, playerInput: input.pending.input.text,
    action: { minutes: input.judgment.minutes, maxMinutes: input.pending.maxMinutes }, tail: actionTailChanges(input.judgment),
  })
}

/**
 * 算回報只照規則（reward 的退路；談判的鏈的 reward_by_rules 這一步直接用它；dev/adr/0029 第三節）：行動種類自己給的（ActionKindDef.fallback：規則表，照內建的來源驗，
 * 不受 AI 的上限管）；沒有就照參考範圍的一半，物品給模板的標準品（當成 AI 的來源夾）。參考範圍與規則表都是資料與程式寫的，照理一定合格；
 * 萬一套不上去（例：付不出來），退成什麼都不給。
 */
export function rulesReward(k: Kernel, input: RewardInput): ResolvedEffects {
  const own = kindFallback(k, input.state, input.pending, input.judgment, input.hint)
  const source = own ? 'builtin' : 'ai'
  const r = k.effects.resolve(own ?? fallbackReward(input.hint), rewardEffectCtx(k, input, true, source), 'reward.items')
  return r.errors.length ? k.effects.resolve([], rewardEffectCtx(k, input, true, source), 'reward.items') : r
}

/** 把自由行動用到的任務註冊進去。 */
export function registerFreeActionTasks(k: Kernel, tasks: TaskRegistry): void {
  const judge: TaskDef<JudgeInput, JudgeOutput> = {
    id: 'judge', owner: 'shell', name: '判定', group: 'turn', size: 'M', output: 'json', onExhausted: 'wait',
    prompt: {
      // places：<input> 的 places 的說明句（0ed；一直都在，那個鍵有才有）；wear：場景層「現在穿著」的說明句、pronoun：<input> 的 actor 的 pronoun 的說明句（0ge）
      sections: ruleSections({ role: '你是跑團的主持人。看骰值與情境，給出成功程度（是，而且／是／是，但是／不，但是／不，而且）與一句轉折。', extra: [{ id: 'places', text: JUDGE_PLACES_RULE }, { id: 'wear', text: JUDGE_WEAR_RULE }, { id: 'pronoun', text: JUDGE_PRONOUN_RULE }, { id: 'goods', text: JUDGE_GOODS_RULE }, { id: 'outcomes', text: JUDGE_OUTCOMES_RULE }], style: true, execution: LANGUAGE_RULE }),
      hard: hardList(HARD_ALL, ['H2', 'H12'], HARD_WRITES), output: '用 submit_judgment 的格式交出。', styles: ['judge'],
    },
    schema: { name: 'submit_judgment', schema: JUDGE_SCHEMA },
    build: ({ state, pending, pinned }) => {
      const pc = state.actors[pending.actor]!
      const data = {
        action: { kind: pending.input.kind, text: pending.input.text ?? '', ...giftPart(k, pending.input) },
        roll: { natural: pending.roll.natural, total: pending.roll.total, parts: pending.roll.parts, degree: pending.roll.degree, attr: pending.attr, skill: pending.skill ?? null },
        ref_dc: pending.refDc, dc_window: 3, minutes: pending.minutes, max_minutes: pending.maxMinutes,
        // 重擲：考的屬性、基本功與 DC 照上一次的，只換骰面（0i8）；第一次判定沒有這個鍵
        ...(pinned ? { fixed: { attr: pinned.attr, skill: pinned.skill ?? null, dc: pinned.dc } } : {}),
        // pronoun（0ge）：建角時選的人稱代名詞，有才有；判定的理由與轉折提到主角時用它
        actor: { name: pc.name, ...pronounPart(state, pending.actor), attrs: pc.attrs, skills: pc.skills, perks: pc.perks, afterglow: pc.afterglow, ...avatarPart(k, state, pending.actor) },
        // 對象的稱呼（M4-followups-2 第 2 項）：玩家怎麼叫他、他怎麼叫玩家；有對象才給
        ...(pending.input.target && state.actors[pending.input.target] ? { target: personFor(state, pending.input.target) } : {}),
        // 玩家的話提到的街區或區（0ed）：去不去得了由算回報與程式在之後決定，判定不寫已經到了；沒提到就沒有這個鍵（請求和以前相同）
        ...placesOf(placesSaid(k, state, pending.input.text)),
      }
      return {
        // goods（0gk）：玩家的話提到名字的物品與標價（rewardGoods 同一份）；沒有就不帶這一段
        sections: [['action', pending.input.text ?? ''], ['degrees', Object.entries(DEGREE_NAME).map(([id, n]) => `${id}：${n}`).join('\n')], ...goodsSection(rewardGoods(k, [pending.input.text], state)), ...outcomesSection(settledOutcomes(k, state, pending)), ['input', json(data)]],
        // 場景層的人（M7-context-core 第 8 項）：對象、做的人（不是主角時）
        who: [...actionWho(state, pending), ...saidPeople(k, state, pending)],
        ...saidPart(pending.input.text, noteOf(pending.input)),
      }
    },
    check: (rawIn, { state, pending, pinned }, ctx) => {
      // 重擲：屬性、基本功與 DC 固定照上一次的（AI 這次給了別的也不收）；成功程度仍照新的骰面
      const raw = pinned && isRecord(rawIn) ? { ...rawIn, attr: pinned.attr, skill: pinned.skill ?? null, dc: pinned.dc } : rawIn
      const r = sanitizeJudgment(k, state, pending, raw, { clampAsked: ctx.settings.clamp_asked })
      // 結果完全由規則表定的行動（殺價）：轉折是 AI 在不知道表的情況下編的後果（0hn：「價錢高了一截」，表是不變），不收；結果的那一行由程式寫
      const judgment = r.judgment && rewardByRules(k, pending.input.kind) ? { ...r.judgment, twist: '' } : r.judgment
      return judgment ? { ok: true, value: { judgment, clamps: r.clamps }, clamps: r.clamps } : { ok: false, errors: r.errors }
    },
    // 重擲（pinned）時照規則判的也照上一次的屬性、基本功與 DC（S2-4）
    fallback: ({ state, pending, pinned }) => {
      const base = fallbackJudgment(pending)
      const again = pinned ? sanitizeJudgment(k, state, pending, { degree: base.degree, attr: pinned.attr, skill: pinned.skill ?? null, dc: pinned.dc }, { clampAsked: true }).judgment : null
      return { judgment: again ?? base, clamps: [] }
    },
  }

  const effectCtx = (input: RewardInput, clampAsked: boolean, source: EffectCtx['source']): EffectCtx => rewardEffectCtx(k, input, clampAsked, source)

  const reward: TaskDef<RewardInput | SceneRewardInput, RewardResult> = {
    id: 'reward', owner: 'shell', name: '算回報', group: 'turn', size: 'S', output: 'json', onExhausted: 'fallback',
    // 場景收尾的形式（SceneRewardInput）用 scene 那一段，不用 role、framework（on: ['scene']；sceneTasks.ts 的 sceneRewardPrompt）
    prompt: {
      sections: ruleSections({
        // scene 是整條鏈固定的條件（成人場景的收尾整條鏈都是）：stable（M7-context-core）
        role: { text: '照判定的結果與參考範圍，交出這次具體拿到的東西。', unless: 'scene', stable: true },
        framework: { text: `每一筆都要有依據（from）：成功程度、判定裡的一段字、或玩家的原話。親密度由算關係那一步算，這裡不要寫親密度。${REWARD_SPOT_RULE}${REWARD_SPEND_RULE}${REWARD_TIME_RULE}`, unless: 'scene', stable: true },
        extra: [{ id: 'scene', text: SCENE_REWARD_RULE, when: 'scene', stable: true }],
      }),
      hard: hardList(HARD_ALL, HARD_RESULTS), output: REWARD_OUTPUT,
    },
    // 不送結構化輸出（0an；REWARD_OUTPUT 的說明）
    // 一般的鏈：<people> 是這一次會寫到的人（id：名字）；輸出那一句照這一局的登錄表列每一種效果的寫法（rewardFormat.ts；待修 #23）
    build: (input) => isSceneReward(input) ? sceneRewardPrompt(k, input) : ({
      sections: [
        ['judgment', `${DEGREE_NAME[input.judgment.degree]}。${input.judgment.reason}${input.judgment.twist ? ` 轉折：${input.judgment.twist}` : ''}`],
        ['player', input.pending.input.text ?? ''],
        ['people', peopleLines(rewardPeopleOf(k, input))],
        // 「前往」可以填的街區（0ec；dev/adr/0103）：玩家的話提到的、鄰街、這一區的，一行「id：名字」；沒有就不帶這一段。
        // 人在委託的現實副本裡時，街區、店與物價都是副本外的，三段都不帶（r55 A2）
        ...placesSection(inRun(k, input.state) ? [] : rewardPlaces(k, input.state, input.pending?.input?.text)),
        // 「前往」可以進的店與設施（0fp；dev/adr/0112）：這一區裡玩家的話提到的、現在這一塊的，一行「街區 id 標記：街區名的店名（種類）」；沒有就不帶這一段
        ...spotsSection(inRun(k, input.state) ? [] : rewardSpots(k, input.state, input.pending?.input?.text)),
        // 話裡提到名字的物品（0fp）：玩家的原話、判定的理由與轉折，一行「id：名字（標價 N 元）」；沒有就不帶這一段
        ...goodsSection(goodsOfReward(k, input)),
        // 沒有標價的東西的價位參考（0gk）：<goods> 裡沒有任何一件有標價時，列內容裡最便宜的幾樣日常食物的標價；有才帶
        ...pricesSection(goodsOfReward(k, input), inRun(k, input.state) ? [] : rewardStaples(k, input.state)),
        // <input> 只放別段沒有的（v0.1.8 甲 2：成功程度、理由、轉折在 <judgment>，玩家的話在 <player>）。minutes：判定花的分鐘（0fp：時間已經算進去，time 只給另外多花的）
        ['input', json({ minutes: input.judgment.minutes, hint: input.hint, grade: input.pending.grade, kinds: k.effects.aiKinds() })],
      ],
      output: rewardOutput(k, 'general'),
      who: [...actionWho(input.state, input.pending), ...saidPeople(k, input.state, input.pending)],
    }),
    check: (raw, input, ctx) => {
      // 成人場景的收尾：依據是這一場的摘要（sceneTasks.ts）
      if (isSceneReward(input)) return sceneRewardCheck(k, raw, input, ctx.settings.clamp_asked)
      // 驗證之前先正規化（rewardFormat.ts 的 normalizeReward：缺 from 補 degree、人的名字換成 id、數量換成整數……；換不了的照舊驗）
      const judgmentText = `${input.judgment.reason}\n${input.judgment.twist}`
      const playerText = input.pending.input.text ?? ''
      const norm = normalizeReward(k, raw, { form: 'general', judgment: judgmentText, player: playerText, people: rewardPeopleOf(k, input) })
      if (!isRecord(norm) || !Array.isArray(norm.items)) return { ok: false, errors: ['reward.items：要是一個陣列，交 { "items": [ … ] }'] }
      // 付的錢照標價（0gk）：交了標價的東西又交了一筆付款時，付款的金額換成標價 × 件數；買了當場分掉的，件數或總額對得上就照交的（H12）
      const spent = reconcileSpend(norm.items, goodsOfReward(k, input), playerText, { text: judgmentText, degree: input.judgment.degree })
      // 買東西失敗就是沒買成：AI 交的付款拿掉，錢不動（0i8；使用者 2026-12-11）
      const { items, dropped } = dropFailedPayments(spent, input.judgment.degree, playerText)
      const errors: string[] = []
      const effects: unknown[] = []
      items.forEach((it, i) => {
        const at = `reward.items[${i}]`
        if (!isRecord(it)) return void errors.push(`${at}：要是一個物件`)
        const { from, ...effect } = it
        effects.push(effect)
        // H14：依據的那段字要真的出現在它說的來源裡（只照成功程度給的不用引用；比對時不看空白與標點）
        if (!isRecord(from) || typeof from.source !== 'string') return void errors.push(`${at}.from：H14 每一筆都要有依據，寫 { "source": "degree" } 或 { "source": "judgment" 或 "player", "quote": "照抄的一段字" }`)
        if (from.source === 'degree') return
        const haystack = from.source === 'judgment' ? judgmentText : from.source === 'player' ? playerText : null
        if (haystack === null) errors.push(`${at}.from.source：「${String(from.source)}」不是合法的來源，只能是 degree、judgment、player`)
        else if (!quoteFound(from.quote, haystack, k.textFold)) errors.push(`${at}.from.quote：H14 依據的那段字（${typeof from.quote === 'string' ? `「${from.quote}」` : '沒有寫'}）沒有出現在${from.source === 'judgment' ? ' <judgment> ' : ' <player> '}裡。照抄裡面的一段字，或改成 { "source": "degree" }（不寫 quote）`)
      })
      if (errors.length) return { ok: false, errors }
      // 現金與帳戶直接互換不算數：要去洗錢（長局 L7-⑲）
      const { items: settled, blocked: exchange } = dropExchange(netItems(effects))
      // 去不了的移動（街區在，但現在進不去：內海要從潛入進、只有自己的甲板進得去……）不整批退回重試：那一筆拿掉，換成一行「沒去成」的結果（0ds）
      const { kept, stuck, unreached } = splitStuckMoves(k, withoutRefusedMeters(k, input.state, settled), effectCtx(input, ctx.settings.clamp_asked, 'player'))
      // 前往被擋下時，判定與這一批都是照「到得了」寫的（轉折「抵達鯨落時……」）：交的記憶不收，這一步的記憶改由報告的摘要記（摘要不帶轉折；0ed）
      const resolved = k.effects.resolve(unreached.length || exchange ? withoutMemories(kept) : kept, effectCtx(input, ctx.settings.clamp_asked, 'player'), 'reward.items')
      if (resolved.errors.length) return { ok: false, errors: resolved.errors }
      // 沒買成的那一行放在結果最前面，正文照它寫（錢沒有動）
      const unpaid = [...(dropped > 0 ? [NOT_BOUGHT_LINE] : []), ...(exchange ? [EXCHANGE_LINE] : [])]
      return { ok: true, value: stuck.length || unpaid.length ? { ...resolved, lines: [...unpaid, ...stuck, ...resolved.lines], ...(stuck.length ? { unreached } : {}), ...(exchange ? { exchange } : {}) } : resolved, clamps: resolved.clamps }
    },
    // 退路：行動種類自己給的（ActionKindDef.fallback：規則表，照內建的來源驗，不受 AI 的上限管）；沒有就照參考範圍的一半，物品給模板的標準品（當成 AI 的來源夾）。
    // 參考範圍與規則表都是資料與程式寫的，照理一定合格；萬一套不上去（例：付不出來），退成什麼都不給
    fallback: (input) => (isSceneReward(input) ? sceneRewardFallback(k, input) : rulesReward(k, input)),
  }

  // 算關係：自由行動與戰鬥結束的鏈在場上有具名的人時都會跑這一步（M7-ai-wiring 接上一般的鏈的 AI 那一半；relateCheck）。
  // 這一次沒有真的在場的人（relateCast 是空的）時不問 AI，直接走退路（什麼都不記）
  const relate: TaskDef<RelateInput | SceneRelateInput, RelateOutput> = {
    id: 'relate', owner: 'shell', name: '算關係', group: 'turn', size: 'S', output: 'json', onExhausted: 'fallback',
    prompt: {
      sections: ruleSections({
        role: { text: '你讀這一次的結果，判斷在場的具名 NPC 和主角的關係怎麼變。只算這一次真的有互動的人，每一筆要有依據。', unless: 'scene', stable: true },
        extra: [{ id: 'scene', text: SCENE_RELATE_RULE, when: 'scene', stable: true }, { id: 'general', text: RELATE_GENERAL_RULE, unless: 'scene', stable: true }],
        execution: LANGUAGE_RULE,
      }),
      hard: hardList(HARD_ALL, HARD_RESULTS), output: '用 submit_relationship 的格式交出。',
    },
    schema: { name: 'submit_relationship', schema: RELATE_SCHEMA },
    build: (input) => isSceneRelate(input) ? sceneRelatePrompt(input) : ({
      // 狀態不進請求：只送 cast 與 report，各自一段（不再另外包成 <input> 重複一次）
      sections: [['report', reportJson(input.report)], ['cast', input.cast.map((c) => `${c.id}：${c.name}`).join('\n') || '（沒有）']],
      who: input.cast.map((c) => c.id),
      ...saidPart(input.report.input, giftNoteOf(input.report)),
    }),
    // 成人場景的收尾（SceneRelateInput）：每個對象的親密度變化（夾在那一級的範圍裡）；一般的鏈：relateCheck（好感、關係標籤的提議、共同記憶）
    check: (raw, input) => (isSceneRelate(input) ? sceneRelateCheck(raw, input) : relateCheck(k, raw, input)),
    fallback: () => ({ changes: [], lines: [] }),
  }

  const narrate: TaskDef<NarrateInput, NarrateOutput> = {
    id: 'narrate', owner: 'shell', name: '寫正文', group: 'turn', size: 'L', output: 'text', onExhausted: 'wait',
    prompt: NARRATE_PROMPT,
    build: (input) => ({
      on: [...(input.direction ? ['direction'] : []), ...(input.bystanders?.length ? ['bystanders'] : []), ...(input.story?.length ? ['story'] : []), ...(input.written !== undefined ? ['written'] : [])],
      sections: [
        ['mode', modeLine(input.mode)], ['report', reportJson(input.report)], ...(input.story?.length ? [['story', input.story.join('\n')] as [string, string]] : []),
        ...(input.bystanders?.length ? [['bystanders', bystanderLines(input.bystanders)] as [string, string]] : []),
        ...(input.written !== undefined ? [['written', input.written] as [string, string]] : []),
        ['results', numbered(sentResults(input.results).map((r) => r.text))], ...(input.direction ? [['direction', input.direction] as [string, string]] : []), ...proseInputSection(input),
      ],
      // 匯入的酒館預設要的這一步的 user 與 {{char}}（M7-st-chat；匯入沒有生效時不用）
      chat: stChatOf(k, input),
      // 場景層的人（M7-context-core 第 8 項）：報告的對象、報告裡的人（people：主角、做的人、隊伍……）
      who: narrateWho(input),
      ...saidPart(input.report?.input, giftNoteOf(input.report)),
      ...(input.outside ? { outside: input.outside } : {}),
      ...(input.at !== undefined ? { at: input.at } : {}),
      ...(input.past ? { past: true as const } : {}),
      ...castPart(input),
      ...(input.line ? { line: input.line } : {}),
    }),
    // 報告在網內：模型沒包 <net> 的由引擎補（0e3；regex.ts 的 wrapNet）
    netWrap: (input) => netWrapOf(input.report),
    check: (raw, input) => checkProse(raw, input.results, input.max),
    // 不寫正文，只顯示報告的摘要
    fallback: () => ({ uncovered: [] }),
  }

  const polish: TaskDef<NarrateInput & { text: string }, NarrateOutput> = {
    id: 'polish', owner: 'shell', name: '潤色', group: 'turn', size: 'L', output: 'text', onExhausted: 'fallback', alwaysFallback: true,
    prompt: {
      sections: ruleSections({ role: '只改文字，不改任何結果。', framework: '<results> 的每一行照樣要在。', style: true, execution: LANGUAGE_RULE }),
      hard: hardList(HARD_ALL, ['H2', 'H3', 'H12'], HARD_WRITES), output: COVERED_RULE, styles: ['narrate'], adult: ['adult_scene'], prose: true,
    },
    build: (input) => {
      // 潤色不帶身邊的人（dev/adr/0023 P10）：寫正文的那一份輸入原樣傳過來時把它拿掉
      const { bystanders: _drop, outside, at: _at, past: _past, line: _line, ...rest } = input
      return {
        // 報告、前情、已經寫好的那一段（以前包在 <input> 裡）各自一段，和寫正文同一個寫法；原文與結果不再重複
        sections: [
          ['text', rest.text], ['report', reportJson(rest.report)], ...(rest.story?.length ? [['story', rest.story.join('\n')] as [string, string]] : []),
          ...(rest.written !== undefined ? [['written', rest.written] as [string, string]] : []),
          ['results', numbered(sentResults(rest.results).map((r) => r.text))], ...(rest.direction ? [['direction', rest.direction] as [string, string]] : []),
        ],
        who: narrateWho(rest),
        ...castPart(rest),
        ...(outside ? { outside } : {}),
        chat: stChatOf(k, rest),
      }
    },
    // 潤色的提示詞不講 <net>（收到的正文已經是〔網〕記號）；潤色把記號全拿掉時照寫正文那一份的報告補（0e3）
    netWrap: (input) => netWrapOf(input.report),
    check: (raw, input) => checkProse(raw, input.results),
    // 潤色沒成：照用寫正文的那一段（它沒過格式檢查的話，記號照帶；EP (c)）
    fallback: (input) => {
      const unchecked = proseUnchecked(input.text)
      return { text: input.text, uncovered: [], ...(unchecked.length ? { unchecked } : {}) }
    },
  }

  tasks.register(judge)
  tasks.register(reward)
  tasks.register(narrate)
  tasks.register(polish)
  tasks.register(relate)
}

/**
 * 算回報這一次會寫到的人（<people>；待修 #23）：行動的對象、做的人（不是主角時）、隊上的人，再接掛點 relate.cast 的回答（事件裡登場的人）。
 * 預覽的範例輸入可能缺欄位或掛鉤問不了：問不了的略過（算關係那一步照舊會問、照舊丟錯）。
 */
function rewardPeopleOf(k: Kernel, input: RewardInput): Array<{ id: string; name: string }> {
  const state = input?.state
  const pending = input?.pending
  let extra: string[] = []
  try {
    if (state && pending?.input) extra = relateCastAnswers(k, { state, action: pending.input.kind, input: clone(pending.input) })
  } catch { /* 預覽、範例輸入 */ }
  return rewardPeople(state, [pending?.input?.target, pending?.actor, ...saidPeople(k, state, pending), ...partyHere(k, state), ...extra])
}

/** 算回報的 <places>（0ec）：有街區才帶這一段。 */
const placesSection = (places: ReadonlyArray<{ id: string; name: string }>): Array<[string, string]> => (places.length > 0 ? [['places', placeLines(places)]] : [])
/** 算回報的 <facilities>（0fp）：有才帶。 */
const spotsSection = (spots: Parameters<typeof spotLines>[0]): Array<[string, string]> => (spots.length > 0 ? [['facilities', spotLines(spots)]] : [])
/** 算回報的 <goods>（0fp）：有才帶。 */
const goodsSection = (goods: Parameters<typeof goodsLines>[0]): Array<[string, string]> => (goods.length > 0 ? [['goods', goodsLines(goods)]] : [])

/** 判定的 <outcomes>（0hn）：有才帶。 */
const outcomesSection = (lines: readonly string[]): Array<[string, string]> => (lines.length > 0 ? [['outcomes', lines.join('\n')]] : [])

/**
 * 結果完全由規則表定的行動（ActionKindDef.rewardByRules，例：殺價）每一種成功程度的結果（0hn）：一行「大成功：……」。
 * 照行動種類自己給的退路（kindFallback）與內建的來源驗，寫成白話（和算回報定案後的 <results> 同一套字）；不是這種行動、查不到、驗不過是空的。純函式，不改狀態。
 */
export function settledOutcomes(k: Kernel, state: GameState, pending: ActionPending): string[] {
  try {
    if (!rewardByRules(k, pending.input.kind)) return []
    const out: string[] = []
    for (const degree of Object.keys(DEGREE_NAME) as Array<keyof typeof DEGREE_NAME>) {
      const effects = kindFallback(k, state, pending, { ...fallbackJudgment(pending), degree }, [])
      if (!effects) continue
      const r = k.effects.resolve(effects, makeEffectCtx(k, state, { source: 'builtin', actor: pending.actor, grade: pending.grade }), 'reward.items')
      if (r.errors.length === 0 && r.lines.length > 0) out.push(`${DEGREE_NAME[degree]}：${r.lines.join('；')}`)
    }
    return out
  } catch {
    return []
  }
}

/** 人在委託的現實副本裡（people.ts 的 inMeatRun）；預覽的範例輸入沒有狀態時不算。 */
const inRun = (k: Kernel, state: GameState | undefined): boolean => state !== undefined && inMeatRun(k, state)
/** 算回報這一次的 <goods>（0fp）：玩家的原話、判定的理由與轉折提到名字的物品。請求的組裝與驗證（付的錢照標價）用同一份。 */
const goodsOfReward = (k: Kernel, input: RewardInput): ReturnType<typeof rewardGoods> => rewardGoods(k, [input.pending?.input?.text, input.judgment?.reason, input.judgment?.twist], input.state)
/** 算回報的 <prices>（0gk）：<goods> 裡沒有任何一件有標價時才帶；一行一筆，格式和 <goods> 一樣。 */
const pricesSection = (goods: ReturnType<typeof rewardGoods>, staples: ReturnType<typeof rewardStaples>): Array<[string, string]> =>
  (goods.some((g) => g.price !== undefined) || staples.length === 0 ? [] : [['prices', goodsLines(staples)]])

/** 玩家的原話（TaskPrompt.said）：有字才有這個鍵。 */
const saidPart = (...texts: unknown[]): { said?: string } => {
  const said = texts.filter((t): t is string => typeof t === 'string' && t.trim() !== '')
  return said.length > 0 ? { said: said.join('\n') } : {}
}

/** 行動附的那一句話（送禮的附言；npcs 的 NpcActionInput.note）。沒寫是 undefined。 */
const noteOf = (input: unknown): string | undefined => (isRecord(input) && typeof input.note === 'string' && input.note.trim() !== '' ? input.note : undefined)
const giftNoteOf = (report: unknown): string | undefined => (isRecord(report) && isRecord(report.gift) ? noteOf(report.gift) : undefined)
/** 送出去的東西與附言（gift）：判定、算關係、寫正文三份請求都帶；玩家的字原樣放。不是送禮就沒有這個鍵。 */
export function giftPart(k: Kernel, input: ActionInput): { gift?: { item: string; note?: string } } {
  const id = (input as { item?: unknown }).item
  if (input.kind !== 'npc_gift' || typeof id !== 'string') return {}
  const note = noteOf(input)
  return { gift: { item: k.content.stackName(id), ...(note !== undefined ? { note } : {}) } }
}
/** 照現在的狀態，留在內海外面的隊友（NarrateInput.outside；自由行動與戰鬥）：有人才有這個鍵。 */
export function outsidePart(k: Kernel, state: GameState): { outside?: string[] } {
  const ids = leftOutside(k, state)
  return ids.length > 0 ? { outside: ids } : {}
}
/** 跟在主角身邊的隊伍（含主角）：主角在內海時不含留在艙外的隊友。預覽的範例輸入缺欄位時是空的。 */
function partyHere(k: Kernel, state: GameState | undefined): string[] {
  const outside = state ? leftOutside(k, state) : []
  return (state?.party ?? []).filter((id) => !outside.includes(id))
}

/** 自由行動的話裡提到、人就在這裡的人（people.ts 的 saidHere）：判定、算回報、算關係、寫正文用同一份。預覽的範例輸入缺欄位時是空的。 */
function saidPeople(k: Kernel, state: GameState | undefined, pending: ActionPending | undefined): string[] {
  try {
    return state && pending ? saidHere(k, state, pending.input?.text, [pending.input?.target, pending.actor]) : []
  } catch {
    return []
  }
}

/** 判定與算回報的場景層的人（M7-context-core）：對象放第一個，再來是做的人（不是主角時）。 */
function actionWho(state: GameState, pending: ActionPending): string[] {
  // 預覽的範例輸入可能缺欄位：缺的略過
  const out: string[] = []
  const target = pending?.input?.target
  if (typeof target === 'string' && state?.actors?.[target]) out.push(target)
  const actor = pending?.actor
  if (typeof actor === 'string' && actor !== '' && actor !== state?.pc && !out.includes(actor)) out.push(actor)
  return out
}

/** 寫正文的場景層的人（M7-context-core）：報告的對象（report.target.id）、報告裡的人（report.people 的 id，照順序）。主角由 pc 描述放在第一個，不在這裡。 */
export function narrateWho(input: Pick<NarrateInput, 'report'>): string[] {
  const out: string[] = []
  const add = (id: unknown): void => { if (typeof id === 'string' && id !== '' && !out.includes(id)) out.push(id) }
  const r = input?.report
  if (!isRecord(r)) return out
  if (isRecord(r.target)) add(r.target.id)
  if (Array.isArray(r.people)) for (const p of r.people) if (isRecord(p)) add(p.id)
  return out
}

/** 寫正文的對象（TaskPrompt.cast；v0.1.7 B1）：行動指定的人在前，再來是呼叫的人說的。沒有就沒有這個鍵。 */
function castPart(input: Pick<NarrateInput, 'report' | 'cast'>): { cast?: string[] } {
  const target = isRecord(input?.report) && isRecord(input.report.target) ? input.report.target.id : undefined
  const ids = [...new Set([...(typeof target === 'string' && target !== '' ? [target] : []), ...(input.cast ?? [])])]
  return ids.length > 0 ? { cast: ids } : {}
}

/**
 * 算關係這一步要不要問 AI（M7-ai-wiring 接上；dev/adr/0027 第四節）：總開關另外看。這一次沒有真的在場的人時不問（走退路，什麼都不記）。
 * 沒有獨立的設定開關（算關係是結果任務，和算回報一樣跟著總開關走）。
 */
export const relateEnabled = true

/** 角色資料裡的化身描述：只有在內海（進行中的活動是潛入、竄網或面對面的內海戰）才給，現實的正文不帶（M4-followups-2 第 2 項）。 */
function avatarPart(k: Kernel, state: GameState, id: string): { avatar?: string } {
  const text = inNetNow(k, state) ? avatarTextFor(state, id) : undefined
  return text !== undefined ? { avatar: text } : {}
}

/** 寫正文的 report.people（shell/ai/people.ts 的 peopleFor）：一個都沒有描述就不帶這個鍵。 */
function peoplePart(k: Kernel, state: GameState, ids: string[]): { people?: ReturnType<typeof peopleFor> } {
  const people = peopleFor(k, state, ids)
  return people.length > 0 ? { people } : {}
}

/** 新的人這一步的結果（掛點 action.new_person 的第一個回答；沒有人回答是 null）。 */
export type NewPersonResult = NewPersonAnswer | null

/**
 * 自由行動這一次真的在場的人：行動的對象、話裡提到而且人就在這裡的人、隊伍（主角在內海時不含沒有橋的隊友），再接掛點 relate.cast 的回答（事件裡登場的人；dev/adr/0029 第二節）（relateCast）。
 * 新的人不算（他還不在鏈開始時的狀態裡）。
 */
function freeCast(ctx: ChainCtx): RelateInput['cast'] {
  const pending = ctx.draft.roll as ActionPending
  const state = peopleState(ctx)
  return relateCast(state, [pending.input.target, ...saidPeople(ctx.k, state, pending), ...partyHere(ctx.k, state), ...relateCastAnswers(ctx.k, { state, action: pending.input.kind, input: clone(pending.input) })])
}

/**
 * 算關係與寫正文看「人」用的狀態（0lc-B）：行動的對象還不是角色時（不認識但就在這裡的人，生成的人認識之後才是角色），
 * 先套上行動的起手變更（ActionKindDef.prelude：互動先認識他）再看，算回報驗證用的也是這一份。
 * 不然對象不在 state.actors 裡，cast 與 report.target 都沒有他，AI 只看得到隊友，把親密度、記憶與正文都算到隊友身上。
 * 對象已經是角色（或沒有對象）時原樣用現在的狀態，請求和以前逐位元組相同。
 */
function peopleState(ctx: ChainCtx): GameState {
  const pending = ctx.draft.roll as ActionPending
  const target = pending.input.target
  if (typeof target !== 'string' || ctx.state.actors[target]) return ctx.state
  return actionPrelude(ctx.k, ctx.state, pending.input).after
}

/**
 * 判定用哪一個開關（AI_TASKS 3.13 節最後一段；dev/adr/0029 第四節；暫定）：事件或等著回應的戰敗進行中做的自由行動（「我要做別的」）看 judge_other，其餘看 judge_free。
 * 事件的活動 id 是 event（director 登記；defeat、work 也用這個字），等著回應的戰敗是核心的 defeat。
 */
export const OTHER_JUDGE_ACTIVITIES: readonly string[] = ['event', 'defeat']
export function judgeSettingOn(ctx: Pick<ChainCtx, 'k' | 'state' | 'settings'>): boolean {
  const other = ctx.k.activity.active(ctx.state).some((a) => OTHER_JUDGE_ACTIVITIES.includes(a.kind))
  return other ? ctx.settings.judge_other : ctx.settings.judge_free
}

/** 算關係交了親密度變化的人（量表 affinity 的變更的 key）。 */
function relatedPeople(rel: RelateOutput | undefined): Set<string> {
  const out = new Set<string>()
  for (const c of rel?.changes ?? []) {
    const m = c as { op?: unknown; kind?: unknown; key?: unknown }
    if (m.op === 'meter' && m.kind === 'affinity' && typeof m.key === 'string') out.add(m.key)
  }
  return out
}

/**
 * 同一件事、同一個人的親密度只算一次（0av；dev/adr/0088）：人和主角的關係怎麼變是算關係的事（AI_TASKS 第 1 節第 2 條「一個步驟只做一件事」、
 * 4.1 節 relate 交「每個人的好感變化」；PROMPTS 5.4 節），所以算關係交了某人的親密度變化時，算回報給同一個人的親密度不算（那一筆的變更與那一行都拿掉）。
 * 算關係沒交的人（沒問 AI、走退路、這個人沒給量）照算回報的：規則表的親密度（例：聊天成功 +2）在 AI 關著時和以前一樣。
 * 找那一筆的變更與那一行用 EffectRegistry.render（照現在的狀態寫）；找不到一模一樣的就整筆留著（寧可多記也不拆壞一半）。
 */
export function rewardAfterRelate(k: Kernel, state: GameState, reward: ResolvedEffects, rel: RelateOutput | undefined): ResolvedEffects {
  return rewardWithoutAffinity(k, state, reward, relatedPeople(rel))
}

/**
 * 算回報給這幾個人的親密度拿掉（變更與那一行一起；rewardAfterRelate 與成人場景的收尾共用：收尾段每一個對象的親密度由場景的結束算，dev/adr/0088 第五節）。
 * 沒有要拿的原樣回傳同一份。
 */
export function rewardWithoutAffinity(k: Kernel, state: GameState, reward: ResolvedEffects, who: ReadonlySet<string>): ResolvedEffects {
  if (who.size === 0) return reward
  return rewardWithout(k, state, reward, (e) => e.kind === 'affinity' && typeof e.key === 'string' && who.has(e.key))
}

/** 算關係替這一次寫了共同記憶時，算回報交的共同記憶不收：同一件事只記一筆（算關係的那一句知道是誰、寫的是整件事）。 */
export function rewardWithoutMemories(k: Kernel, state: GameState, reward: ResolvedEffects, rel: RelateOutput | undefined): ResolvedEffects {
  return rel?.changes.some((c) => c.op === 'npcs.memory.add') ? rewardWithout(k, state, reward, (e) => e.kind === 'memory') : reward
}

/** 回報裡的這幾筆拿掉（變更與那一行一起）。 */
function rewardWithout(k: Kernel, state: GameState, reward: ResolvedEffects, pick: (e: Effect) => boolean): ResolvedEffects {
  const drop = reward.effects.filter(pick)
  if (drop.length === 0) return reward
  const changes = [...reward.changes]
  const lines = [...reward.lines]
  const dropped: Effect[] = []
  const ctx = makeEffectCtx(k, state, { source: 'builtin' })
  for (const e of drop) {
    const r = k.effects.render(e, ctx)
    if (!r) continue
    const at = r.changes.map((c) => changes.findIndex((x) => JSON.stringify(x) === JSON.stringify(c)))
    const line = r.line ? lines.indexOf(r.line) : -1
    if (at.some((i) => i < 0) || (r.line && line < 0)) continue
    for (const i of [...at].sort((a, b) => b - a)) changes.splice(i, 1)
    if (line >= 0) lines.splice(line, 1)
    dropped.push(e)
  }
  if (dropped.length === 0) return reward
  return { ...reward, effects: reward.effects.filter((e) => !dropped.includes(e)), changes, lines }
}

/**
 * 這一次定案的回報：算回報交的，拿掉算關係已經算了的那幾個人的親密度（rewardAfterRelate；狀態和算回報驗證時一樣，先套上行動的起手變更），
 * 結果裡的時間寫成這一次總共花的（foldActionTime；0fp：判定的時間加上結算的 time，和時鐘走的一樣）。
 */
function finalReward(ctx: ChainCtx): ResolvedEffects {
  const reward = ctx.draft.reward as ResolvedEffects
  const rel = settledRelate(ctx)
  const after = actionPrelude(ctx.k, ctx.state, (ctx.draft.roll as ActionPending).input).after
  const settled = rewardWithoutMemories(ctx.k, after, relatedPeople(rel).size === 0 ? reward : rewardAfterRelate(ctx.k, after, reward, rel), rel)
  const floored = withAffinityFloor(ctx.k, after, ctx.draft.roll as ActionPending, (ctx.draft.judge as JudgeOutput).judgment, ctx.draft.hint as Effect[], settled, rel)
  return foldActionTime(ctx.k, ctx.state, floored, (ctx.draft.judge as JudgeOutput).judgment)
}

/**
 * 親密度的下限（0i2；測試 session 的真 AI：聊天大成功、誘惑成功親密度一直 +0）：AI 模式下親密度由算關係那一步給，AI 沒給數字（沒寫這個人、amount 是 0 或沒寫）
 * 結果就是 +0，而 AI 全關時同一件事走規則表（聊天成功 +2、大成功 +4，誘惑成功 +3、大成功 +5）。這裡仿打工（relateYieldsAffinity）的精神反過來：
 * 聊天與誘惑成功（成功或大成功）、而算關係與算回報都沒有給對象親密度時，補上規則表（tableEffects，內建的來源）的那一筆。
 * 算關係給了數字（不論多少）照 AI 的；規則表自己是 0 的（今天已經聊過了、別的情形）不補；失敗與大失敗不補（規則表的扣分是退路的事）。
 */
export const AFFINITY_FLOOR_KINDS: readonly string[] = ['npc_chat', 'npc_seduce']
export function withAffinityFloor(k: Kernel, state: GameState, pending: ActionPending, judgment: Judgment, hint: Effect[], settled: ResolvedEffects, rel: RelateOutput | undefined): ResolvedEffects {
  const kind = pending.input.kind
  const target = pending.input.target
  if (!AFFINITY_FLOOR_KINDS.includes(kind) || typeof target !== 'string') return settled
  if (judgment.degree !== 'success' && judgment.degree !== 'critical') return settled
  // 算關係給了他的親密度（任何數字）、算回報也寫了：照 AI 的
  const asked = (e: Effect): boolean => e.kind === 'affinity' && e.key === target && typeof e.amount === 'number' && e.amount !== 0
  const gave = relatedPeople(rel).has(target) || settled.effects.some(asked)
  if (gave) return settled
  const table = (kindFallback(k, state, pending, judgment, hint) ?? []).filter((e) => e.kind === 'affinity' && e.key === target && typeof e.amount === 'number' && e.amount > 0)
  if (table.length === 0) return settled
  const input: RewardInput = { state, pending, judgment, hint }
  const r = k.effects.resolve(table, rewardEffectCtx(k, input, true, 'builtin'), 'reward.items')
  if (r.errors.length > 0 || r.changes.length === 0) return settled
  return { ...settled, effects: [...settled.effects, ...r.effects], changes: [...settled.changes, ...r.changes], lines: [...settled.lines, ...r.lines] }
}

/**
 * 這一次定案的算關係：算回報交的前往、換錢被擋下時，算關係寫的共同記憶也不收（變更與那一行；r54 R1-4：0026 奈奈記得一筆沒發生的轉帳）——
 * 它和算回報同時跑，看到的判定是照「做成了」寫的（和 withoutMemories、settledJudgment 同一個理由）；這一步的記憶由報告的摘要記。
 * 好感與關係標籤照收。
 */
function settledRelate(ctx: ChainCtx): RelateOutput | undefined {
  const rel = ctx.draft.relate as RelateOutput | undefined
  const reward = ctx.draft.reward as RewardResult | undefined
  if (!rel || !(reward?.unreached?.length || reward?.exchange)) return rel
  const lines = [...rel.lines]
  const changes = rel.changes.filter((c) => {
    if (c.op !== 'npcs.memory.add') return true
    const line = ctx.k.effects.render({ kind: 'memory', text: c.text, weight: 1, who: c.who } as Effect, makeEffectCtx(ctx.k, ctx.state, { source: 'builtin' }))?.line
    const at = line ? lines.indexOf(line) : -1
    if (at >= 0) lines.splice(at, 1)
    return false
  })
  return { ...rel, changes, lines }
}

/** 回報之外的定案結果：新的人、算關係（照這個順序；寫正文的 <results> 與報告的結果都這樣排）。 */
function extraOf(ctx: ChainCtx): { changes: Change[]; lines: string[]; forms: ReportForm[] } {
  const person = ctx.draft.person as NewPersonResult | undefined
  const rel = settledRelate(ctx)
  return {
    changes: [...(person?.changes ?? []), ...(rel?.changes ?? [])],
    lines: [...(person?.lines ?? []), ...(rel?.lines ?? [])],
    forms: [...(person?.forms ?? [])],
  }
}

/**
 * 算回報交了的效果裡，「前往」一筆現在去不了的（街區存在，驗證不過：網內要從潛入的去處進、鯨落只有自己的甲板進得去、店現在沒開……）拿掉、換成一行結果（0ds）。
 * 不認得的街區 id、那塊街區版面上沒有的標記不算（那是 AI 寫錯，照舊退回重試；world 的 moveTarget）。其餘的效果原樣留著，進 resolve 一起驗。
 * unreached 是那幾個地方的名字（街區名；at 是一間店或設施時是店名；不重複；0ed、0fp）。
 */
export function splitStuckMoves(k: Kernel, effects: readonly unknown[], ctx: EffectCtx): { kept: unknown[]; stuck: string[]; unreached: string[] } {
  const kept: unknown[] = []
  const stuck: string[] = []
  const unreached: string[] = []
  // 先正規化（0ec；效果自己的 normalize：move 的 block 寫的是唯一一塊街區的名字時換成 id），之後照換好的 id 查街區
  for (const e of k.effects.normalize([...effects], ctx) as unknown[]) {
    const target = isRecord(e) && e.kind === 'move' && k.content.hasKind('block') ? moveTarget(k, e) : undefined
    const why = target ? k.effects.validate([e], ctx, 'move').map((p) => p.replace(/^move\[0\]：/, '')) : []
    if (target && why.length > 0) {
      const name = target.name
      stuck.push(`想前往${name}，但沒去成：${why[0]}。人還在原來的地方，沒有移動。`)
      if (!unreached.includes(name)) unreached.push(name)
    } else kept.push(e)
  }
  return { kept, stuck, unreached }
}

/** 量表的預設鍵；取不到（現在不在地圖、區上，或狀態不全）是 ''。 */
function defaultKeyOrEmpty(def: Parameters<typeof defaultMeterKey>[0], state: GameState): string {
  try { return defaultMeterKey(def, state) ?? '' } catch { return '' }
}

/**
 * 算回報交的量表效果裡，這個鍵現在「不收 AI 與玩家要的」（量表的 accepts：警戒只在委託副本裡有、忠誠只有名冊上的人有……）而且不是玩家明說要的（沒有 asked）的，靜靜拿掉（0gm）。
 * 0fp／0g8 重驗：「看看四周」的結果最後多一行「「警戒」這一筆沒有算：警戒只在委託副本裡有。」——是 AI 自己多交的一筆，玩家沒有做任何和警戒有關的事，這行字只會讓人困惑。
 * 玩家明說要的（有 asked）不在這裡拿：照舊由量表的 clamp 拿掉並提醒（玩家要知道為什麼沒算）。不是 AI 的錯誤格式：key 沒寫的、量表不存在的、沒有 accepts 的原樣留著，交給驗證。
 */
export function withoutRefusedMeters(k: Pick<Kernel, 'meters'>, state: GameState, effects: readonly unknown[]): unknown[] {
  return effects.filter((e) => {
    if (!isRecord(e) || typeof e.kind !== 'string' || e.asked !== undefined) return true
    const def = k.meters.get(e.kind)
    if (!def?.accepts) return true
    if (typeof e.key === 'string' && e.key.trim() === '') return true // 空白的 key 是格式錯誤，不是「這個鍵不收」：留著讓驗證退回重試
    if (typeof e.key !== 'string' && def.keyed !== 'map' && def.keyed !== 'district' && def.keyed !== 'none') return true
    try {
      // 沒寫 key 的，照量表的預設鍵問（map 是現在這張地圖、district 是現在這一區）；寫 '' 會讓「只收這一趟的網」之類依 key 判斷的量表一律拒收（追蹤度）
      return !def.accepts(state, typeof e.key === 'string' ? e.key : defaultKeyOrEmpty(def, state))
    } catch {
      return true
    }
  })
}

/** 拿掉「記憶」（memory）那幾筆（0ed：前往被擋下時，算回報交的記憶不收）。其餘原樣。 */
export function withoutMemories(effects: readonly unknown[]): unknown[] {
  return effects.filter((e) => !(isRecord(e) && e.kind === 'memory'))
}

/**
 * 這一次定案的判定（0ed；dev/adr/0106）：算回報交的前往被擋下（unreached）、現金與帳戶互換被擋下（exchange）時，判定是照「做成了」寫的，轉折不當成發生過——
 * 報告的摘要與 timeline 不帶它（摘要會被記成這一步的記憶，npcs 的 memoryChanges）。其餘照原樣；寫正文照舊拿得到轉折（stay 與「沒去成」那一行守住「沒到」）。
 */
export function settledJudgment(judgment: Judgment, reward: Pick<RewardResult, 'unreached' | 'exchange'> | undefined): Judgment {
  return (reward?.unreached?.length || reward?.exchange) && judgment.twist ? { ...judgment, twist: '' } : judgment
}

/**
 * 寫正文的 report.stay（0ds）：玩家的話裡提到某個街區或區的名字（0fp 起，這一區裡的店與設施的名字也算）、這一步的位置卻沒有變（算回報沒有 location 的變更）時，
 * 列出那幾個名字（not_reached；最多 3 個）。不猜意圖：只是「提到了、而且沒到」這個事實；沒提到、或位置變了就沒有這個鍵（請求和以前逐位元組相同）。
 * 現在站的街區與區的名字、現在站著的那一間店不算。
 */
export function stayPart(k: Kernel, state: GameState, text: string | undefined, changes: readonly Change[]): { stay?: { not_reached: string[] } } {
  if (!text || changes.some((c) => c.op === 'location')) return {}
  // 0fp：這一區裡的店與設施的名字也算（「去糖罐找一位熟客」沒交前往，人還在街上）；街區與區的先，不重複，合計最多 3 個
  const hit = [...new Set([...placesSaid(k, state, text), ...(state?.location ? spotNamesSaid(k, state, text) : [])])].slice(0, 3)
  return hit.length > 0 ? { stay: { not_reached: hit } } : {}
}

/**
 * 玩家的話提到的街區或區的名字（最多 3 個，不重複）：名字兩個字以上、現在站的街區與區的名字不算。只是字串比對，不猜意圖。
 * 寫正文的 stay（0ds）與判定的 places（0ed）共用。沒有話、沒有位置（預覽的範例輸入）是空的。
 */
export function placesSaid(k: Kernel, state: GameState, text: string | undefined): string[] {
  if (!text || !state?.location) return []
  const here = new Set<string>()
  const names: string[] = []
  for (const kind of ['block', 'district'] as const) {
    if (!k.content.hasKind(kind)) continue
    for (const e of k.content.list<{ id: string; name?: unknown }>(kind)) {
      if (typeof e.name !== 'string' || [...e.name].length < 2) continue
      if (e.id === state.location.block || e.id === state.location.district) here.add(e.name)
      else names.push(e.name)
    }
  }
  return [...new Set(names)].filter((n) => !here.has(n) && text.includes(n)).slice(0, 3)
}

function narrateInput(ctx: ChainCtx, mode: string): NarrateInput {
  const pending = ctx.draft.roll as ActionPending
  const { judgment } = ctx.draft.judge as JudgeOutput
  const reward = finalReward(ctx)
  const def = ctx.k.actions.get(pending.input.kind)!
  // 對象還不是角色時（0lc-B）：人物的描述、身邊的人都看套上起手變更之後的狀態（peopleState）
  const who = peopleState(ctx)
  // 話裡叫到、人就在這裡的人，與開著的任務點約在這裡的人（v0.1.7 決定 13）：都是這一份的對象
  const said = [...new Set([...saidPeople(ctx.k, who, pending), ...arrangedHere(ctx.k, who).filter((id) => id !== pending.input.target)])]
  return {
    mode,
    report: {
      kind: def.reportKind, action: def.name, actor: ctx.state.actors[pending.actor]!.name, ...(pending.input.text ? { input: pending.input.text } : {}), ...giftPart(ctx.k, pending.input),
      ...narrateFrame(ctx.state),
      ...avatarPart(ctx.k, ctx.state, pending.actor),
      ...(pending.input.target && who.actors[pending.input.target] ? { target: personFor(who, pending.input.target) } : {}),
      // minutes：這一次總共花的分鐘（0fp：判定的加上結算的 time，和結果的「時間：一共過了」與時鐘一樣）
      degree: DEGREE_NAME[judgment.degree], verdict: VERDICT_NAME[judgment.roll.verdict], reason: judgment.reason, twist: judgment.twist, minutes: actionMinutes(ctx.k, ctx.state, judgment, reward),
      // 人物的描述（M6 收尾）：做的人與對象；自由行動不走成人路由，外觀不含私處
      // 隊伍（0hm）：跟著主角的隊友也列進來（場景層才有他們的外觀、穿著與身上的武器；原本只有做的人與對象，隊友在請求裡沒有任何一處）
      ...peoplePart(ctx.k, who, [pending.actor, ...(pending.input.target ? [pending.input.target] : []), ...said, ...partyHere(ctx.k, ctx.state)]),
      // 網內的地點與存在（掛點 ai.net；0cv）：沒有人回答就沒有這個鍵
      ...netReportPart(narrateNetOf(ctx.k, ctx.state, { ids: [pending.actor, ...(pending.input.target ? [pending.input.target] : [])] })),
      // 玩家的話提到了某個地方、這一步的位置沒有變（0ds）：沒有到就是沒有到，不寫成走過去
      ...stayPart(ctx.k, ctx.state, pending.input.text, [...reward.changes, ...extraOf(ctx).changes]),
    },
    results: [...reward.lines, ...extraOf(ctx).lines],
    // 上面那兩種人給世界書當對象（隊友也是）
    ...(said.length > 0 ? { cast: said } : {}),
    ...outsidePart(ctx.k, ctx.state),
    // 身邊的人（dev/adr/0023 P10）：排除主角、隊伍、做的人與對象；潤色的 build 會拿掉
    ...bystandersPart(bystandersFor(ctx.k, who, [...(ctx.state.pc ? [ctx.state.pc] : []), ...ctx.state.party, pending.actor, ...(pending.input.target ? [pending.input.target] : []), ...said])),
  }
}

/** 自由行動的鏈。 */
export function freeActionChain(): ChainDef {
  return {
    template: FREE_ACTION_TEMPLATE,
    code: 'free',
    takes: 'action',
    hasText: true,
    rerollable: ['roll'],
    codeSteps: {
      roll_check: (ctx) => {
        // 重擲時把之前每一次的骰面帶著走
        let pending = prepareAction(ctx.k, ctx.state, ctx.input as ActionInput)
        for (let i = 0; i < (ctx.rerolls.roll ?? 0); i++) pending = prepareAction(ctx.k, ctx.state, ctx.input as ActionInput, i + 1, [...pending.history, pending.roll.natural])
        return pending
      },
      reward_hint: (ctx) => rewardHint(ctx.k, ctx.state, ctx.draft.roll as ActionPending, (ctx.draft.judge as JudgeOutput).judgment),
      new_person: (ctx) => newPersonStep(ctx),
    },
    whens: {
      // 新的人：判定說會帶出新的人，而且有功能回答掛點 action.new_person（npcs；dev/adr/0027 第五節）。沒有人回答時這一步略過，照常結算
      new_person: (ctx) => !!(ctx.draft.judge as JudgeOutput | undefined)?.judgment.newPerson && ctx.k.hooks.owners('action.new_person').length > 0,
      // 在場有具名的 NPC 才算關係；NPC 與場景在 M2
      cast_present: (ctx) => ctx.k.features.includes('npcs') && Object.values(peopleState(ctx).actors).some((a) => a.role === 'npc'),
    },
    aiEnabled: (step, ctx) => {
      switch (step.task) {
        case 'judge': return judgeSettingOn(ctx)
        case 'narrate': return ctx.settings.narrate
        case 'polish': return ctx.settings.narrate && !!(ctx.draft.text as NarrateOutput | undefined)?.text
        // 這種行動算回報只照規則（ActionKindDef.rewardByRules）：不問 AI，直接走退路
        case 'reward': return !rewardByRules(ctx.k, (ctx.draft.roll as ActionPending).input.kind)
        case 'relate': return relateEnabled && freeCast(ctx).length > 0
        default: return true
      }
    },
    aiInput: (step, ctx) => {
      const pending = ctx.draft.roll as ActionPending
      if (step.task === 'judge') {
        const before = (ctx.prior?.judge as JudgeOutput | undefined)?.judgment
        const pinned = (ctx.rerolls.roll ?? 0) > 0 && before ? { attr: before.attr, ...(before.skill ? { skill: before.skill } : {}), dc: before.dc } : undefined
        return { state: ctx.state, pending, ...(pinned ? { pinned } : {}) } satisfies JudgeInput
      }
      if (step.task === 'relate') return relateInputOf(ctx)
      const { judgment } = ctx.draft.judge as JudgeOutput
      // 算回報驗證用的狀態先套上行動的起手變更（ActionKindDef.prelude）
      if (step.task === 'reward') return { state: actionPrelude(ctx.k, ctx.state, pending.input).after, pending, judgment, hint: ctx.draft.hint as Effect[] } satisfies RewardInput
      if (step.task === 'narrate') return narrateInput(ctx, step.mode ?? 'new')
      if (step.task === 'polish') return { ...narrateInput(ctx, 'polish'), text: (ctx.draft.text as NarrateOutput).text ?? '' }
      throw new Error(`自由行動的鏈不認得 ${String(step.task)} 這個任務`)
    },
    apply: (ctx) => {
      const pending = ctx.draft.roll as ActionPending
      const judged = ctx.draft.judge as JudgeOutput
      const text = (ctx.draft.polish as NarrateOutput | undefined) ?? (ctx.draft.text as NarrateOutput | undefined)
      const extra = extraOf(ctx)
      // 前往被擋下時，報告不帶判定的轉折（0ed；settledJudgment）
      const draft = buildActionReport(ctx.k, ctx.state, {
        pending, judgment: settledJudgment(judged.judgment, ctx.draft.reward as RewardResult | undefined), reward: finalReward(ctx), judgeClamps: judged.clamps,
        ...(text?.text ? { text: text.text, uncovered: text.uncovered, ...(text.unchecked?.length ? { unchecked: text.unchecked } : {}) } : {}),
        ...(extra.changes.length ? { extraChanges: extra.changes } : {}), ...(extra.lines.length ? { extraLines: extra.lines } : {}),
      })
      draft.narration = { ...draft.narration, ...recordNow(ctx, draft) }
      return extra.forms.length ? { ...draft, forms: [...(draft.forms ?? []), ...extra.forms] } : draft
    },
  }
}

/** 自由行動的算關係收到的：在場的人、這一次的摘要（行動、玩家的原話、判定、回報的結果）、驗證用的狀態（不進請求）。 */
function relateInputOf(ctx: ChainCtx): RelateInput {
  const pending = ctx.draft.roll as ActionPending
  const { judgment } = ctx.draft.judge as JudgeOutput
  const reward = ctx.draft.reward as ResolvedEffects | undefined
  const state = peopleState(ctx)
  return {
    cast: freeCast(ctx),
    report: {
      action: ctx.k.actions.get(pending.input.kind)?.name ?? pending.input.kind, input: pending.input.text ?? '', ...giftPart(ctx.k, pending.input),
      // 這一次行動指向的人（0kx-A：小麥在隊上時請潘妮幫大忙，算關係把親密度與記憶算到隊友小麥身上；cast 只有名單，沒有說誰是對象）
      ...(pending.input.target && state.actors[pending.input.target] ? { target: personFor(state, pending.input.target) } : {}),
      degree: DEGREE_NAME[judgment.degree], reason: judgment.reason, ...(judgment.twist ? { twist: judgment.twist } : {}),
      ...(reward?.lines.length ? { results: reward.lines } : {}),
      // 這一次發生的時刻（0hm）：共同記憶裡的天數照它寫，不讓 AI 猜
      ...relateFrame(ctx.state),
    },
    state,
  }
}

/**
 * 新的人（dev/adr/0027 第五節）：問掛點 action.new_person，取第一個回答。回答要有 actor（字串）與 changes（陣列）；格式不對當沒有人回答（丟錯點名是誰）。
 * 處理函式只讀（嚴格模式替它把關）。回答的 changes、lines、forms 接在這一次行動的報告上（extraOf）。
 */
function newPersonStep(ctx: ChainCtx): NewPersonResult {
  const pending = ctx.draft.roll as ActionPending
  const { judgment } = ctx.draft.judge as JudgeOutput
  const changed = ctx.k.strict ? readGuard(ctx.state) : null
  const answers = ctx.k.hooks.run('action.new_person', {
    state: ctx.state, input: clone(pending.input), actor: pending.actor, degree: judgment.degree, reason: judgment.reason, twist: judgment.twist,
  })
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`action.new_person 的掛鉤直接改了狀態：${paths.join('、')}`)
  for (const { owner, result } of answers) {
    if (result === undefined || result === null) continue
    const ok = isRecord(result) && typeof result.actor === 'string' && result.actor !== '' && Array.isArray(result.changes)
      && (result.lines === undefined || (Array.isArray(result.lines) && result.lines.every((l) => typeof l === 'string')))
      && (result.forms === undefined || (Array.isArray(result.forms) && result.forms.every((f) => isRecord(f) && typeof f.form === 'string' && f.form !== '' && typeof f.ref === 'string' && f.ref !== '')))
    if (!ok) throw new Error(`action.new_person（${owner}）回的格式不對：要有 actor（字串）與 changes（陣列），lines、forms 選填`)
    return clone(result)
  }
  return null
}

/** 談判的鏈（AI_TASKS 3.16 節；dev/adr/0029 第三節）。 */
export const DEAL_CHAIN = 'deal'

/**
 * 談判：只有一輪（多輪談判不做；使用者 2026-12-04）。對方的選項是讀表 npc_act（玩家選之前問，不在鏈上）；選了之後擲骰、照成功程度給那個選項寫的結果，
 * 都由程式結算（判定與算回報是程式的兩步：不問 AI judge、reward），AI 只算關係與寫正文（deal：話裡的角力）。
 * 行動種類的資料寫 chain: deal 的走這一條（npc_ask_big；Game.act 照 ActionKindDef.chain 轉）。AI 關著時和自由行動的鏈結算出同一份報告（只差任務鏈的紀錄）。
 */
export const DEAL_TEMPLATE: ChainTemplate = {
  chain: DEAL_CHAIN,
  name: '談判',
  steps: [
    { id: 'roll', kind: 'code', run: 'roll_check' },
    { id: 'judge', kind: 'code', run: 'judge_by_rules', needs: ['roll'] },
    { id: 'hint', kind: 'code', run: 'reward_hint', needs: ['judge'] },
    { id: 'reward', kind: 'code', run: 'reward_by_rules', needs: ['judge', 'hint'] },
    { id: 'relate', kind: 'ai', task: 'relate', needs: ['judge'], when: 'cast_present' },
    { id: 'text', kind: 'ai', task: 'narrate', needs: ['judge', 'reward', 'relate'], mode: 'deal' },
    { id: 'apply', kind: 'apply' },
  ],
}

export function dealChain(): ChainDef {
  const free = freeActionChain()
  return {
    ...free,
    template: DEAL_TEMPLATE,
    code: DEAL_CHAIN,
    codeSteps: {
      ...free.codeSteps,
      // 判定照骰值與參考 DC（和 judge 的退路同一個）
      judge_by_rules: (ctx): JudgeOutput => ({ judgment: fallbackJudgment(ctx.draft.roll as ActionPending), clamps: [] }),
      // 結果照規則表（ActionKindDef.fallback；和算回報的退路同一個）
      reward_by_rules: (ctx): ResolvedEffects => {
        const pending = ctx.draft.roll as ActionPending
        return rulesReward(ctx.k, { state: actionPrelude(ctx.k, ctx.state, pending.input).after, pending, judgment: (ctx.draft.judge as JudgeOutput).judgment, hint: ctx.draft.hint as Effect[] })
      },
    },
  }
}
