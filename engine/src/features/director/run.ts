// L6 功能：事件視窗的執行器（活動 event；EVENTS 2.1、2.3、2.4、3.6、第 5 節；dev/adr/0016 第一、四節；dev/work/M2-event-run.md）。
//
// 一件事件（資料裡的，或別的功能當場給的內嵌整筆）開起來、列出選項、擲檢定、照成功程度結算效果、多段的走到下一段、做完交回給發起的人。
// 導演（index.ts）放行擋住型的事件時用 k.activity.start(k, state, 'event', { event: id }, { by: 'director', ... }) 開它；
// 別的功能（掃橋、俘虜、戰敗、打工、升階）用 { inline: 一件事件 } 或 launch 開它，做完從 activity.end 拿到 { event, option, degree, flags, stage }。
//
// 對外的純函式（不改狀態，回傳報告草稿，由介面交給 Game.commit 或 commitNarrated）：
//   eventView(k, state)               畫面要的全部：正文、每個選項（看不看得到、選不了的原因、檢定與成功率、誰擲）、登場角色
//   chooseOption(k, state, id)        選一個選項：擲檢定、結算效果、換段或收尾（回傳 event.choose 或 event.close）
// 開始（event.open）在活動的 start；自由回應（玩家在事件開著時直接做自由行動）在 report.after：那一份自由行動套用之後，事件以 option 'free' 收尾。
//
// 接上核心的地方：
//   活動  event（order 30；放行 commit:event.、chain:free_action；別的功能要在事件開著時照常做的事用 k.activity.allow('event', 前綴, 自己的 id) 加進來）
//   內容  事件的內文檢查（addEventBodyCheck；body.ts）：效果的種類要有人註冊、指示只能是 fight、chain、start、move（site／area／net，沒有 block）、inherit 指得到、版本至少有 default、chain 只連一層
//   掛點  director.cast（這個功能宣告）：開的時候對每個 cast 問一次，npcs 之類的功能回答是誰；沒有人答的用一個只有名字的臨時角色（ext.event_temp: true）
//   版本  沒給 setup.version 時照主角的性別抽（核心 pickVersion；登場角色的性別全被篩選關掉的版本、版本物件的 requires 不成立的版本不抽），版本先定再問 director.cast
//         （M7-engine-A 第 2 節；cast.ts）。版本物件寫的 cast 照 role 合併（M7-engine-I IM5；dev/adr/0056 第一節）
//   chain 帶出來的下一件（M7-engine-I BP3、BP13；dev/adr/0056 第三、四節）：同名的登場角色沿用（setup.cast；那一位寫 carry: false 的照自己的寫法重抽）、
//         版本盡量照前一件（setup.prefer_version）；下一件的 requires 先照選了之後的狀態驗、內容篩選開不了也先看，不成立就不開，寫一句原因（timeline 的 event.chain_skip）
//   場景做完再接續（M7-small-5；dev/adr/0060 第二節）：同一個選項寫了 adult_scene 與 chain、場景開得成時，只開場景，chain 放進場景的 origin.then
//         （核心在場景的 activity.end 接著開）。帶出來的那一件（setup.chained）開的那一刻再驗一次條件（chainBlockOf），不成立回一份 event.chain_skip 報告，不丟錯
//   chain 的對象（chainTarget.ts）：資料裡沒有那一件時問掛點 director.chain_target（戰敗把同一次戰敗裡的另一件戰敗事件組成內嵌的事件交回來）
//   屬性代號 $a.faction（M7-engine-I BP8；roles.ts）：換代號的表多問掛點 director.role
//   狀態  state.ext.director.open（OpenEvent）：和導演的狀態在同一個 ext 鍵，導演改寫自己的部分時原樣帶著（flow.ts 的 takeOpen）
// 報告：event.open、event.choose、event.close（kind 都是 event）；activity.end 的 result：{ event, option, degree?, flags, stage, version }。
//
// AI（M7-ai-wiring-a；ai.ts）：event.open 宣告散文槽 event_open（setup.ai_open === false 的不宣告）。
// 這一張刻意不收的（見完成回報）：adult_soft、deadline（契約指令與鉤子）。

import type { Actor, ActivityDef, AssistPick, BattleSetup, Change, CheckRoll, Condition, Degree, Feature, GameState, GenderId, Grade, Kernel, Launch, Origin, ReportDraft, RollPart, TimelineBeat, UnitRef, VersionId } from '../../core'
import {
  ATTR_IDS, assistFrom, ActionBlocked, REPORT_SELF, DEGREE_NAME, NET_TAG, checkParts, clone, computeDegree, contentAllowed, dcFor, deriveRng, effectCtx, endActivity, fillPlaceholders, isRecord, joinSentences, pickVersion,
  rollCheck, tagsAllowed, attachActivityEnd, areaGrade, isSafeInt,
} from '../../core'
import type { CheckSpec, EventBodyFields, OptionDef, ResolvedBody, ResolvedStage, SceneSpec } from './body'
import { askMove, eventBodyProblems, hasChain, isDirective, normalCheck, outcomeList, resolveBody, sceneWhenMatches, substitute } from './body'
import { allowedGenders, castForVersion, castSpecFor } from './cast'
import type { ChainTarget } from './chainTarget'
import type { OptionPay } from './pay'
import { stagePays } from './pay'
import { chainTargetOf } from './chainTarget'
import type { EventEntry, ScopeEntry } from './model'
import { answerFlags, castPresent, requiresOk, versionsOpen } from './model'
import { withRoleAttrs } from './roles'
import { DIRECTOR_OPS } from './seed'
import { dropIdleSeams, fillNames, fillPronounsIn, fillSeam, inheritTags, isSeam, pronounKey, pronounOfGender, seamEffects } from './seams'
import { effectTokens, readTokens, settleTokens, tokenNames } from './tokens'
import { ON_WIN_KEY } from './win'
import { EVENT_OPEN_SLOT } from './ai'
import { EVENT_KIND, EXT, SCOPE_KIND, addEventBodyCheck, directorOf, fightRanksFor, startableActivities } from './model'

export const EVENT_RUN_OWNER = 'event_run'
export const EVENT_ACTIVITY = 'event'
/** 選了「我要做別的」收尾時，activity.end 的 result.option。 */
export const FREE_OPTION = 'free'
/** 自由回應的那條任務鏈（核心的 free_action）。 */
const FREE_CHAIN = 'free_action'
/** 登場角色的代號 pc 指主角。 */
const PC_ROLE = 'pc'
/** 沒有人回答、也沒寫名字的登場角色叫什麼。 */
const NAMELESS = '路人'
/** 擲檢定時帶的標籤，特質與狀態的修正看得到。 */
const EVENT_TAG = 'event'
/** 觸發點的標籤加這個前綴（M7-engine-A 第 6 節：委託的觸發點 stage 不撞特質的 stage）。 */
export const TRIGGER_TAG_PREFIX = 'trigger:'

// ---- 掛點：登場角色 ----

declare module '../../core' {
  interface HookMap {
    /**
     * 事件開的時候，對每個 cast 問一次：這個登場角色是誰。回傳角色的 id 與要先套的變更（例：新生成的人的 actor.add）；沒有人回答的用臨時角色。
     * spec 是那一筆 cast 去掉 role 的樣子（{ npc? } 指定的固定 NPC、{ known? } 主角認識的人、{ gen? } 依當下的區新生成的人）。
     * tokens 是這件事的觸發點帶來的代號（setup.tokens；{ trigger: 'with' } 的登場角色讀它）；事件不是從帶代號的觸發點來的、或不是導演開的（簾後館）沒有這個欄位。
     */
    'director.cast': [{ state: GameState; event: string; role: string; spec: Record<string, unknown>; tokens?: Record<string, string> }, { actor: string; changes?: Change[] } | void]
    /**
     * 事件的 fight 指示要開戰時，問一次：這一場在現在的地方怎麼開（dev/adr/0022 F5）。預設是現實戰（mode: 'meat'、我方是隊上的人、敵方是事件寫的、遮蔽照事件）。
     * 人在網內（潛入、固定子網、永晝園）時 netrun 回答 mode: 'net' 與 origin.ext.net；回傳的 setup 照回答的順序疊在預設上：頂層的鍵整個換掉，
     * 只有 origin（連 origin.ext）與 field 往下一層合併（回答的鍵蓋掉預設的同名鍵）。處理函式只讀，不改狀態。
     */
    'director.fight': [{ state: GameState; event: string; setup: BattleSetup }, { setup: Partial<BattleSetup> } | void]
    /**
     * 簡寫的戰鬥指示（沒寫 foes、沒寫 grade；M7-engine-G BL7）要定敵人的等級時問一次：這裡的等級是多少。回答 { grade }（1～5），取最高的；
     * 委託副本在副本的地圖上回答委託的等級。沒有人回答、director.fight 的回答也沒給 grade（netrun 給這一趟的等級）時用區的等級。處理函式只讀，不改狀態。
     */
    'director.grade': [{ state: GameState; event: string }, { grade: number } | void]
    /**
     * 篩候選事件時，每一件過了範圍、觸發點、where、when 的事件問一次：這件事的代號綁誰（M7-engine-H BN14；dev/adr/0054 第三節）。
     * 回答幾組候選（陣列，每一組 { a: 角色的 id, faction: 勢力的 id }）：管那個範圍的功能答（contract 答範圍 contract）；
     * 或回答一組底子（一個物件）：發那個觸發點的功能答，疊在每一組候選底下（world 在 enter_block、enter_bridge、walk、enter_facility 答那一區的主要勢力 { faction }；BO7）。
     * 導演照順序試，換進 requires 過得了的第一組就是這件事的代號，跟著事件走（排隊、開事件視窗）；疊法：底子 → 候選 → 觸發點 where 的代號（後面的蓋掉前面同名的）。
     * $a～$d 綁到在場的角色時，事件開的時候當成那個登場角色（cast 沒寫、或寫的是 gen 而且性別對得上）。scope 是事件的範圍；event 唯讀。處理函式只讀，不改狀態。
     */
    'director.bind': [{ state: GameState; scope: string; point: string; where?: Record<string, unknown>; event: Readonly<EventEntry> }, Record<string, string> | Array<Record<string, string>> | void]
  }
}

// ---- 狀態 ----

/** 開著的那一件事件（存在 state.ext.director.open，跟著存檔走）。 */
export interface OpenEvent {
  /** 這一段活動的 id（ev12） */
  id: string
  /** 事件的 id（資料裡的，或內嵌的那一筆自己的 id） */
  event: string
  /** 內嵌的整筆事件；資料裡的沒有這個欄位 */
  inline?: Record<string, unknown>
  /** 走哪一個版本（沒有分版本的是 default） */
  version: string
  /** 第幾段（從 0 起算） */
  stage: number
  /** 登場角色：代號 → 角色 id */
  cast: Record<string, string>
  /** 誰發起的（做完原樣交回） */
  origin: Origin
  /** 這件是 chain 帶出來的：不能再帶 */
  chained?: boolean
  /**
   * 觸發點帶來的代號（setup.tokens；導演放行時給的是觸發點 where 的字串值，例：{ faction: 'starbelle' }；M6-data-seams，見 tokens.ts）。
   * （chain 帶出來的下一件另外帶 setup.cast：前一件的登場角色，開的時候同名的沿用；不存進 open。）
   * 效果與指示裡的 $faction 這類代號在結算時換成它；登場角色同名時角色優先。沒有是沒有這個欄位。chain 帶出來的下一件照樣帶著。
   */
  tokens?: Record<string, string>
  /** 前面幾段的選項開了成人場景（4502）：已經換到下一段，場景做完之前視窗收著（director.resume 放開），做完就是下一段。沒有是沒有這個欄位 */
  after_scene?: true
}

export function readOpen(raw: unknown): OpenEvent | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.event !== 'string' || typeof raw.version !== 'string') return null
  if (typeof raw.stage !== 'number' || !isRecord(raw.cast) || !isRecord(raw.origin) || typeof raw.origin.by !== 'string') return null
  if (raw.tokens === undefined) return raw as unknown as OpenEvent
  // 代號只留字串值（形狀不對當沒有）
  const { tokens: _raw, ...rest } = raw
  const tokens = readTokens(raw.tokens)
  return { ...(rest as unknown as OpenEvent), ...(tokens ? { tokens } : {}) }
}

/** 現在開著的事件；沒有是 null。選項開的成人場景還在演的時候也是 null（場景做完接下一段；4502）。 */
export function openEventOf(state: Pick<GameState, 'ext'>): OpenEvent | null {
  const open = readOpen(directorOf(state).open)
  return open?.after_scene === true ? null : open
}

/** 把 state.ext.director 改成帶（或不帶）open 的樣子：整份是一個 ext 變更，導演自己的部分原樣帶著。 */
export function openChange(state: Pick<GameState, 'ext'>, open: OpenEvent | null): Change {
  const d: Record<string, unknown> = { ...clone(directorOf(state)) }
  if (open) d.open = clone(open)
  else delete d.open
  return { op: 'ext', key: EXT, value: d }
}

// ---- 讀進來：這件事件、版本、第幾段、範圍 ----

interface Loaded {
  open: OpenEvent
  entry: EventBodyFields
  body: ResolvedBody
  stage: ResolvedStage
  scope: ScopeEntry | undefined
}

function entryOf(k: Pick<Kernel, 'content'>, open: OpenEvent): EventBodyFields | undefined {
  return open.inline ? (open.inline as EventBodyFields) : k.content.get<EventBodyFields>(EVENT_KIND, open.event)
}

function load(k: Kernel, state: GameState): Loaded {
  const open = openEventOf(state)
  if (!open) throw new ActionBlocked('現在沒有開著的事件。')
  const entry = entryOf(k, open)
  if (!entry) throw new ActionBlocked(`開著的事件 ${open.event} 在內容裡找不到了（存檔之後內容換過）。`)
  const body = resolveBody(entry, open.version)
  if (typeof body === 'string') throw new ActionBlocked(`開著的事件 ${open.event} 的內文解不開：${body}。`)
  const stage = body.stages[open.stage]
  if (!stage) throw new ActionBlocked(`開著的事件 ${open.event} 沒有第 ${open.stage + 1} 段。`)
  return { open, entry, body, stage, scope: typeof entry.scope === 'string' ? k.content.get<ScopeEntry>(SCOPE_KIND, entry.scope) : undefined }
}

// ---- 選項：看不看得到、檢定、誰擲 ----

const NOT_YET = '現在還不符合這個選項的條件。'

/**
 * 選項的條件：登場角色、$pc 與觸發點的代號先換成 id（整個或結尾的 _$鍵；M7-engine-A 第 5 節），
 * 所以 `{ kind: flag, key: ntr_kuga_accept_$a }` 讀得到「她自己的」旗標。
 */
function needOk(k: Kernel, state: GameState, need: OptionDef['need'], ids: Record<string, string>): boolean {
  if (need === undefined) return true
  const list: Condition[] = fillPlaceholders(Array.isArray(need) ? need : [need], ids)
  return list.every((c) => k.conditions.test(c, { state, stats: k.stats, timeRules: k.timeRules }))
}

/** 換代號用的表：觸發點的代號、登場角色、$pc（同名時登場角色優先），加上屬性代號 $a.faction（M7-engine-I BP8；問 director.role）。 */
function idsOf(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, open: OpenEvent): Record<string, string> {
  return withRoleAttrs(k, state, { ...effectTokens(k, open.tokens), ...open.cast, [PC_ROLE]: state.pc ?? 'pc' })
}

/** 戰鬥指示用的代號表：$faction 照觸發點帶來的原樣（館方的標籤不是勢力，但挑得到館方的敵人；見 effectTokens）。 */
const fightIds = (open: OpenEvent, ids: Record<string, string>): Record<string, string> => (open.tokens?.faction !== undefined && ids.faction === undefined ? { ...ids, faction: open.tokens.faction } : ids)

/**
 * 代號 → 給句子用的名字（換代號用的表 ids 的每一個鍵都有）：觸發點的代號照 tokenNames（勢力名、區名……）、屬性代號（a.faction、a.quest）照 tokenNames、
 * 登場角色與 $pc 用角色的名字（同名時登場角色優先）。選項的結算（效果、feed、later 的句子）與 eventView（正文、選項的字；M7-tuning-engine Q1）共用。
 */
function namesOf(k: Pick<Kernel, 'content'>, state: GameState, open: OpenEvent, ids: Record<string, string>): Record<string, string> {
  const cast: Record<string, string> = { ...open.cast, [PC_ROLE]: state.pc ?? 'pc' }
  const attrs = Object.fromEntries(Object.entries(ids).filter(([key]) => key.includes('.')))
  // 文字裡的 {他}、{b.他}（0h7）：登場角色（不含 $pc）照實際的性別，沒有性別的不放（fillPronouns 換成「對方」）
  const pronouns = Object.fromEntries(Object.entries(open.cast).flatMap(([role, id]) => {
    const g = state.actors[id]?.gender
    return g !== undefined ? [[pronounKey(role), pronounOfGender(g)]] : []
  }))
  return { ...tokenNames(k, open.tokens ?? {}, state), ...tokenNames(k, attrs), ...Object.fromEntries(Object.entries(cast).map(([role, id]) => [role, state.actors[id]?.name ?? id])), ...pronouns }
}

/**
 * 玩家的內容篩選擋掉這個選項的成人場景嗎（0ch：「公開場合」關掉時，明寫 place_kind: public 的場景選項不出現）。
 * 問 scene 宣告的掛點 scene.start_block（字串名字、型別這裡自己寫；沒有裝 scene 或沒有人回答就不擋）；判斷在回答的功能（lure 的題材表），導演只管「被擋的選項不列」。
 */
function sceneBlocked(k: Pick<Kernel, 'hooks'>, state: GameState, o: OptionDef): boolean {
  if (!isRecord(o.adult_scene)) return false
  const run = k.hooks.run as unknown as (name: string, payload: { state: GameState; setup: Record<string, unknown> }) => Array<{ result?: unknown }>
  return run.call(k.hooks, 'scene.start_block', { state, setup: o.adult_scene as Record<string, unknown> }).some((a) => typeof a.result === 'string' && a.result.trim() !== '')
}

/** 別的條件都成立、只差錢的選項：差哪個錢包的一句話；不是只差錢回 null。這種選項照樣列出來、灰掉（使用者 2026-12-25「錢不夠就不能選」）。 */
function moneyShort(k: Kernel, state: GameState, need: OptionDef['need'], ids: Record<string, string>): string | null {
  const list = need === undefined ? [] : Array.isArray(need) ? need : [need]
  const isMoney = (c: Condition): boolean => c.kind === 'money' && typeof c.min === 'number' && c.max === undefined
  if (!list.some(isMoney) || !needOk(k, state, list.filter((c) => !isMoney(c)), ids)) return null
  const c = list.find((x) => isMoney(x) && !needOk(k, state, x, ids)) as (Condition & { wallet: 'cash' | 'cred' | 'total'; min: number }) | undefined
  if (!c) return null
  const [name, have] = c.wallet === 'cash' ? ['現金', state.money.cash] : c.wallet === 'cred' ? ['帳戶', state.money.cred] : ['帳戶加現金', state.money.cred + state.money.cash]
  return `${name}不夠（要 ${c.min}，現在 ${have}）。`
}

/** 這個選項現在：看不看得到，看得到的話選不選得了、不能選的原因。 */
function availability(k: Kernel, state: GameState, o: OptionDef, ids: Record<string, string>): { visible: boolean; reason: string | null; short?: true } {
  if (sceneBlocked(k, state, o)) return { visible: false, reason: null }
  if (needOk(k, state, o.need, ids)) return { visible: true, reason: null }
  if (o.show_locked === undefined) {
    const short = moneyShort(k, state, o.need, ids)
    if (short !== null) return { visible: true, reason: short, short: true }
  }
  if (o.show_locked === undefined || o.show_locked === false) return { visible: false, reason: null }
  return { visible: true, reason: typeof o.show_locked === 'string' ? o.show_locked : NOT_YET }
}

/** 檢定用的屬性：寫了就用，沒寫看基本功的預設屬性（沒有基本功的內容就是智識）。 */
function attrOf(k: Pick<Kernel, 'content'>, c: CheckSpec): (typeof ATTR_IDS)[number] {
  const a = c.attr ?? (k.content.get('skill', c.skill)?.attr as string | undefined)
  return ((ATTR_IDS as readonly string[]).includes(a ?? '') ? a : 'intellect') as (typeof ATTR_IDS)[number]
}

interface Plan {
  check: CheckSpec
  attr: (typeof ATTR_IDS)[number]
  dc: number
  roller: string
  /** 另一位隊友有同一項 2 級以上，協力 +2 */
  assist: boolean
  situation: RollPart[]
  tags: string[]
}

/**
 * 事件檢定帶的標籤（特質、狀態的修正照標籤吃）：event、事件的 tags、事件的 category（原字）、觸發點 trigger:<點>（導演放行的才有；
 * M7-engine-A 第 6 節、AUDIT-skills AQ13）。
 */
export function checkTags(loaded: Pick<Loaded, 'entry' | 'open'>): string[] {
  const tags = [EVENT_TAG, ...(Array.isArray(loaded.entry.tags) ? loaded.entry.tags : [])]
  const category = (loaded.entry as { category?: unknown }).category
  if (typeof category === 'string' && category) tags.push(category)
  const ext = loaded.open.origin.by === 'director' && isRecord(loaded.open.origin.ext) ? loaded.open.origin.ext : undefined
  if (typeof ext?.trigger === 'string' && ext.trigger) tags.push(`${TRIGGER_TAG_PREFIX}${ext.trigger}`)
  return [...new Set(tags)]
}

/**
 * 這一次檢定誰擲、難度多少：範圍的 roller 是 pc 就主角擲；best 是隊上這一項最好的人擲（一樣好的照隊伍的順序），
 * 另一位有同一項 2 級以上時協力 +2（挑加值最高的一位：assist_vs.<擲的人> 另加）。DC ＝ 難度的階梯（或寫的數字）＋存檔規則的難度偏移＋範圍的 dc_plus。
 */
function planCheck(k: Kernel, state: GameState, loaded: Loaded, spec: CheckSpec): Plan {
  const attr = attrOf(k, spec)
  const tags = checkTags(loaded)
  const total = (actor: string): number => checkParts(k.stats, state, actor, { attr, skill: spec.skill, tags }).reduce((s, p) => s + p.value, 0)
  const pc = state.pc ?? 'pc'
  let roller = pc
  let help: AssistPick | null = null
  if (loaded.scope?.roller === 'best') {
    // 主角在內海時只算也在內海的人（檢定標籤 net；netrun、dive 發的）：沒有橋、留在艙外的隊友不擲也不協助
    const inNet = (id: string): boolean => k.stats.checkTags(state, id, { attr, skill: spec.skill, tags }).includes(NET_TAG)
    const team = state.party.filter((id) => state.actors[id] && (!inNet(pc) || inNet(id)))
    let best = -Infinity
    for (const id of team) {
      const t = total(id)
      if (t > best) { best = t; roller = id }
    }
    // 協力挑加值最高的一位（一般 +2；assist_vs.<擲的人> 再加，調校「忠犬」；M7-tuning-engine E5；core/rules/vs.ts）
    help = assistFrom(k.stats, state, roller, team, spec.skill)
  }
  const assist = help !== null
  const dc = dcFor(spec.dc, state.rules) + (loaded.scope?.dc_plus ?? 0)
  return { check: spec, attr, dc, roller, assist, situation: help ? [{ label: '協力', value: help.value, source: 'situation' }] : [], tags }
}

/** 成功率（%）：骰面 1～20 各算一次，成功或大成功的比例（自然 1 與自然 20 照核心的規則）。 */
function chanceOf(k: Kernel, state: GameState, plan: Plan): number {
  const bonus = checkParts(k.stats, state, plan.roller, { attr: plan.attr, skill: plan.check.skill, tags: plan.tags }, plan.situation).reduce((s, p) => s + p.value, 0)
  let ok = 0
  for (let n = 1; n <= 20; n++) {
    const d = computeDegree(n, n + bonus, plan.dc)
    if (d === 'success' || d === 'critical') ok += 1
  }
  return Math.round((ok / 20) * 100)
}

// ---- 檢視 ----

export interface OptionView {
  id: string
  text: string
  /** 選不了的原因（完整的句子）；選得了是 null。看不到的選項不在清單裡 */
  locked: string | null
  /** 這個選項有檢定才有 */
  check?: {
    skill: string
    skill_name: string
    attr: string
    attr_name: string
    dc: number
    /** 難度寫成階梯的名字才有 */
    tier?: string
    roller: string
    roller_name: string
    /** 有隊友協力 +2 */
    assist: boolean
    /** 擲的人這一項的所有加值合計 */
    bonus: number
    /** 成功率（%，成功與大成功） */
    chance: number
  }
  /** 選了一定會扣的錢（每一種結果都扣才算；只有某些結果才扣的不寫）；沒有金額門檻的標 loss，這一段每個選項都一定扣的不寫（pay.ts）；沒有就沒有這一欄 */
  pay?: OptionPay[]
  /** 選了會結束這件事件（最後一段、寫了 ends，或結果裡有指示） */
  ends: boolean
  /** 結果可能開成人場景，或選了之後的下一段、接著的下一件（chain）一定是成人場景（nextIsScene；v0.1.7 決定 5）。只給畫面標 🔞，不擋 */
  scene: boolean
}

export interface EventView {
  /** 這一段活動的 id */
  id: string
  event: string
  version: string
  /** 正文：第一段是開頭加這一段的字，之後只有這一段的字 */
  text: string
  stage: { index: number; count: number }
  cast: Array<{ role: string; actor: string; name: string }>
  options: OptionView[]
  /** 永遠有：「我要做別的」，走自由行動 */
  free: boolean
  origin: Origin
}

/** 畫面要的全部。沒有開著的事件是 null。 */
export function eventView(k: Kernel, state: GameState): EventView | null {
  if (!openEventOf(state)) return null
  const l = load(k, state)
  const options: OptionView[] = []
  const shown: OptionDef[] = []
  const ids = idsOf(k, state, l.open)
  // 正文、選項的字、鎖著的原因裡的代號換成名字（M7-tuning-engine Q1：AI 關著時畫面看到的就是這份）
  const names = namesOf(k, state, l.open, ids)
  const short = new Set<OptionDef>()
  for (const o of l.stage.options) {
    const a = availability(k, state, o, ids)
    if (!a.visible) continue
    const spec = o.check !== undefined ? normalCheck(o.check) : null
    const view: OptionView = { id: o.id, text: fillNames(o.text, names), locked: a.reason === null ? null : fillNames(a.reason, names), ends: willEnd(l, o), scene: o.adult_scene !== undefined || nextIsScene(k, state, l, o, ids) }
    if (spec) {
      const plan = planCheck(k, state, l, spec)
      view.check = {
        skill: spec.skill, skill_name: k.stats.skillName(spec.skill), attr: plan.attr, attr_name: k.stats.attrName(plan.attr), dc: plan.dc,
        ...(typeof spec.dc === 'string' ? { tier: spec.dc } : {}), roller: plan.roller, roller_name: state.actors[plan.roller]?.name ?? plan.roller, assist: plan.assist,
        bonus: checkParts(k.stats, state, plan.roller, { attr: plan.attr, skill: spec.skill, tags: plan.tags }, plan.situation).reduce((s, p) => s + p.value, 0), chance: chanceOf(k, state, plan),
      }
    }
    options.push(view)
    shown.push(o)
    if (a.short) short.add(o)
  }
  // 錢不夠的已經在原因裡寫了要多少，不再寫一次
  stagePays(shown).forEach((pay, i) => { if (pay.length > 0 && !short.has(shown[i]!)) options[i]!.pay = pay })
  const stageText = l.stage.text ?? ''
  const text = fillNames(l.open.stage === 0 ? [l.body.text, stageText].filter((t) => t.length > 0).join('\n') : stageText || l.body.text, names)
  return {
    id: l.open.id, event: l.open.event, version: l.body.version, text, stage: { index: l.open.stage, count: l.body.stages.length },
    cast: Object.entries(l.open.cast).map(([role, actor]) => ({ role, actor, name: state.actors[actor]?.name ?? actor })),
    options, free: true, origin: clone(l.open.origin),
  }
}

/** 選了這個選項就結束嗎（最後一段、寫了 ends，或任何一組結果裡有指示；成人場景要看成功程度，所以不算在這裡）。 */
function willEnd(l: Loaded, o: OptionDef): boolean {
  return l.open.stage >= l.body.stages.length - 1 || o.ends === true || Object.values(o.outcomes ?? {}).some((list) => (list ?? []).some(isDirective))
}

/** 這一段的選項現在是不是只能走進成人場景：看得到的至少一個，而且全部帶場景。 */
function allScenes(k: Kernel, state: GameState, stage: ResolvedStage, ids: Record<string, string>): boolean {
  const seen = stage.options.filter((o) => availability(k, state, o, ids).visible)
  return seen.length > 0 && seen.every((o) => o.adult_scene !== undefined)
}

/**
 * 選了這個選項（有檢定的照成功），下一步是不是一定是成人場景（v0.1.7 決定 5；verify-v017-D 的 D18）：照現在的狀態看下一段看得到的選項，或 chain 指到的那一件的第一段。
 * 蠱惑第一次的下一段只有擁抱（看得到的選項沒有場景）不算；選了就結束、開戰、去別的地方的不算；接的那一件現在開不了的不算。
 */
function nextIsScene(k: Kernel, state: GameState, l: Loaded, o: OptionDef, ids: Record<string, string>): boolean {
  const degree: Degree | null = o.check !== undefined ? 'success' : null
  const todo = outcomeList(o, degree).filter(isDirective)
  if (todo.length > 0) {
    const d = todo[0]!
    if (todo.length > 1 || d.kind !== 'chain' || l.open.chained || typeof d.event !== 'string') return false
    const target = chainTargetOf(k, state, d.event, l.open.version)
    if (!target || chainBlockOf(k, state, target.entry, { ...(l.open.tokens ? { tokens: l.open.tokens } : {}), ids }) !== null) return false
    const pick = chooseEntry(k, state, target.entry, undefined, { ...(l.open.tokens ? { tokens: l.open.tokens } : {}), ids, prefer: l.open.version })
    const body = resolveBody(pick.entry, pick.version)
    return typeof body !== 'string' && allScenes(k, state, body.stages[0]!, ids)
  }
  if (o.ends === true || (degree !== null && o.ends_on?.includes(degree) === true)) return false
  const next = l.body.stages[l.open.stage + 1]
  return next !== undefined && allScenes(k, state, next, ids)
}

// ---- 開始 ----

function castName(k: Pick<Kernel, 'content'>, spec: Record<string, unknown>): string {
  const named = (v: unknown): string | undefined => (isRecord(v) && typeof v.name === 'string' && v.name.trim() ? v.name : undefined)
  if (typeof spec.npc === 'string') return (k.content.get('npc', spec.npc)?.name as string | undefined) ?? spec.npc
  return named(spec.gen) ?? named(spec.known) ?? NAMELESS
}

/** 沒有人回答的登場角色：一個只有名字的臨時角色（留在 state.actors，ext.event_temp 標著；npcs 之類的功能之後可以接手或清掉）。 */
function tempActor(k: Pick<Kernel, 'content'>, uid: number, role: string, spec: Record<string, unknown>): Actor {
  return {
    id: `tmp_${uid}_${role}`, name: castName(k, spec), role: 'npc', age: 25,
    attrs: Object.fromEntries(ATTR_IDS.map((a) => [a, 10])) as Actor['attrs'], skills: {}, perks: [], hp: 20, load: 0, afterglow: 0, sink: 0, conditions: [], ext: { event_temp: true },
  }
}

/**
 * 對每個 cast 問 director.cast，沒有人答的（或答的人查不到）用臨時角色。版本已經定了：gen.gender 換成這一版、
 * 拿掉被篩選關掉之後的性別陣列（castSpecFor；M7-engine-A 第 3 節）；版本物件寫的 cast 照 role 合併（castForVersion；M7-engine-I IM5）。
 * carried 是 chain 帶過來的前一件的登場角色（M7-engine-I BP3）：同名而且沿用得了的（carryable）直接用；cast 沒寫的 role 也帶著（$a 照樣換得到）。
 */
function resolveCast(k: Kernel, state: GameState, entry: EventBodyFields, version: string, uid: number, tokens: Record<string, string> | undefined, carried?: Record<string, string>): { cast: Record<string, string>; changes: Change[] } {
  const cast: Record<string, string> = {}
  const changes: Change[] = []
  for (const c of castForVersion(entry, version)) {
    const { role, carry, ...raw } = c as unknown as Record<string, unknown> & { role: string }
    const spec = castSpecFor(raw, version, state.rules)
    // chain 帶過來的同一個人（BP3）：寫 carry: false 的、指定的固定 NPC 不是他、性別對不上這一版的，照自己的寫法重抽
    const kept = carry === false ? undefined : carryable(state, carried?.[role], spec)
    if (kept) {
      cast[role] = kept
      continue
    }
    // 代號綁到的人（director.bind，M7-engine-H BN14）：cast 寫的是 gen（「某個人」）而且性別對得上時，就是他
    const bound = boundActor(state, tokens, role, spec)
    if (bound) {
      cast[role] = bound
      continue
    }
    let found: { actor: string; changes: Change[] } | null = null
    const asked = namedSpec(state, tokens, role, spec)
    for (const { result } of k.hooks.run('director.cast', { state, event: entry.id, role, spec: clone(asked), ...(tokens ? { tokens: clone(tokens) } : {}) })) {
      const r = result as { actor?: unknown; changes?: Change[] }
      const made = (r.changes ?? []).some((ch) => ch.op === 'actor.add' && isRecord(ch.actor) && ch.actor.id === r.actor)
      if (typeof r.actor === 'string' && (state.actors[r.actor] || made)) {
        found = { actor: r.actor, changes: clone(r.changes ?? []) }
        break
      }
    }
    if (found) {
      cast[role] = found.actor
      changes.push(...found.changes)
    } else {
      const a = tempActor(k, uid, role, asked)
      cast[role] = a.id
      changes.push({ op: 'actor.add', actor: a })
    }
  }
  // chain 帶過來、這一件的 cast 沒寫的 role：照樣是那個人（BP3；他還在場才算）
  for (const [role, id] of Object.entries(carried ?? {})) {
    if (cast[role] === undefined && role !== PC_ROLE && Object.hasOwn(state.actors, id)) cast[role] = id
  }
  // cast 沒寫、但代號綁到在場角色的 $a～$d：當成登場角色（名字、畫面上的人；M7-engine-H BN14）
  for (const role of BIND_ROLES) {
    const id = tokens?.[role]
    if (id !== undefined && cast[role] === undefined && state.actors[id]) cast[role] = id
  }
  return { cast, changes }
}

/** 代號綁到登場角色的那幾個（dev/adr/0054 第三節）。 */
const BIND_ROLES = ['a', 'b', 'c', 'd'] as const

/** 代號 role 綁到一個在場的角色，而且 cast 的這一筆是 gen（沒寫 npc、known、trigger）、性別（寫了的話）對得上：回傳他的 id。 */
function boundActor(state: GameState, tokens: Record<string, string> | undefined, role: string, spec: Record<string, unknown>): string | undefined {
  const id = tokens?.[role]
  if (id === undefined || !state.actors[id] || spec.npc !== undefined || spec.known !== undefined || spec.trigger !== undefined) return undefined
  const want = isRecord(spec.gen) ? spec.gen.gender : undefined
  if (want === undefined) return id
  const list = Array.isArray(want) ? want : [want]
  const g = state.actors[id]!.gender
  return g !== undefined && list.includes(g) ? id : undefined
}

/**
 * 觸發點帶來、還不是角色的那個人（0lz；剛打倒的敵人、擂台的對手、直播的對象）：代號 <role>_name（可加 <role>_gender、<role>_faction）。
 * cast 的這一筆是 gen 而且性別不衝突時，照他的名字、性別、勢力生（資料自己寫了的不蓋）；其餘原樣。
 */
function namedSpec(state: GameState, tokens: Record<string, string> | undefined, role: string, spec: Record<string, unknown>): Record<string, unknown> {
  const name = tokens?.[`${role}_name`]
  if (name === undefined || !isRecord(spec.gen) || !acceptsPerson(state, tokens, role, spec)) return spec
  const gender = tokens![`${role}_gender`]
  const faction = tokens![`${role}_faction`]
  return {
    ...spec,
    gen: {
      ...spec.gen,
      name: spec.gen.name ?? name,
      ...(gender !== undefined && allowedGenders(state.rules, [gender as GenderId]).length > 0 ? { gender: [gender] } : {}),
      ...(faction !== undefined && spec.gen.faction === undefined ? { faction } : {}),
    },
  }
}

/** 代號帶來的那個人的性別，cast 的這一筆收不收（沒寫性別、或不知道他的性別都算收）。 */
function acceptsPerson(state: GameState, tokens: Record<string, string> | undefined, role: string, spec: Record<string, unknown>): boolean {
  const want = isRecord(spec.gen) ? spec.gen.gender : undefined
  const id = tokens?.[role]
  const g = (id !== undefined ? state.actors[id]?.gender : undefined) ?? tokens?.[`${role}_gender`]
  if (want === undefined || g === undefined) return true
  return (Array.isArray(want) ? want : [want]).includes(g)
}

/** 這一版的 cast 裝不裝得下代號帶來的每一個人。 */
function versionFits(state: GameState, entry: EventBodyFields, version: string, tokens: Record<string, string> | undefined): boolean {
  return castForVersion(entry, version).every((c) => {
    const { role, ...raw } = c as unknown as Record<string, unknown> & { role: string }
    return acceptsPerson(state, tokens, role, castSpecFor(raw, version, state.rules))
  })
}

/**
 * chain 帶過來的那個人能不能直接當這一位（M7-engine-I BP3）：他還在場；cast 指定了固定 NPC（npc）的要是同一個；
 * 寫了 gen 性別的，他的性別要在這一版的陣列裡；trigger（觸發點帶的人）照觸發點，不沿用。known、pick 不重挑（同一個人接下去）。
 */
function carryable(state: GameState, id: string | undefined, spec: Record<string, unknown>): string | undefined {
  if (id === undefined || !Object.hasOwn(state.actors, id)) return undefined
  if (spec.trigger !== undefined) return undefined
  if (typeof spec.npc === 'string') return spec.npc === id ? id : undefined
  const want = isRecord(spec.gen) ? spec.gen.gender : undefined
  if (want === undefined) return id
  const list = Array.isArray(want) ? want : [want]
  const g = state.actors[id]!.gender
  return g !== undefined && list.includes(g) ? id : undefined
}

/** 開不成的原因寫成一句話。 */
const refuse = (why: string): never => {
  throw new ActionBlocked(why)
}

/**
 * 照主角的性別抽版本（核心 pickVersion：男只走 masc、女七成 default 三成 yuri、其餘三種各三分之一），只從開得了的版本裡抽；
 * 女性對象被關掉時 yuri 不成立。骰值從存檔的亂數導出（不推進）：同一個狀態抽到同一版。
 */
export function eventVersion(state: GameState, entry: EventBodyFields, open: readonly string[]): string {
  const gender = state.pc ? state.actors[state.pc]?.gender : undefined
  const roll = deriveRng(state.rng, `event/version/${entry.id}`).next()
  return pickVersion(gender, roll, { available: open as VersionId[], hasWomen: contentAllowed(state.rules, 'female_partner') })
}

/**
 * 這一次開哪一件、哪一版（M7-engine-A 第 2 節）：用到被關掉的標籤、或沒有一個版本開得了（登場角色的性別全被關掉）時沿著 fallback 找，
 * 每一件重抽；找不到（或繞圈）就開不成。呼叫的人給了版本（setup.version）只看標籤、版本照給的（那一版的性別全被關掉時，問人時不帶 gender：放寬）。
 */
function chooseEntry(k: Kernel, state: GameState, entry: EventBodyFields, given: string | undefined, o: { tokens?: Record<string, string>; ids?: Record<string, string>; prefer?: string } = {}): { entry: EventBodyFields; version: string } {
  let cur = entry
  for (let depth = 0; ; depth++) {
    if (tagsAllowed(state.rules, cur.tags as string[] | undefined)) {
      if (given !== undefined) return { entry: cur, version: given }
      // 開得了的版本：內容篩選 ＋ 版本物件的 requires（M7-engine-I IM5）；chain 帶過來的前一件的版本開得了就照它（BP3）
      const open = versionsOpen(k, state, cur, o.tokens, o.ids)
      if (o.prefer !== undefined && open.includes(o.prefer)) return { entry: cur, version: o.prefer }
      // 要認識的人找得到的版本優先（0lz）；都找不到（指名開的、chain 帶出來的）照舊
      let here = open.filter((v) => castPresent(k, state, cur, v))
      // 代號帶了人的（戀人、擂台對手……）：裝得下他的版本優先（0lz）
      const fit = (here.length > 0 ? here : open).filter((v) => versionFits(state, cur, v, o.tokens))
      if (fit.length > 0) here = fit
      if (open.length > 0) return { entry: cur, version: eventVersion(state, cur, here.length > 0 ? here : open) }
    }
    const next = typeof cur.fallback === 'string' && depth < 8 ? k.content.get<EventBodyFields>(EVENT_KIND, cur.fallback) : undefined
    if (!next) return refuse('這件事用到被關掉的內容標籤，也沒有可以改走的版本，不會發生。')
    cur = next
  }
}

function startEvent(k: Kernel, state: GameState, setup: unknown, origin: Origin): ReportDraft[] {
  if (openEventOf(state)) return refuse('已經有一件事件開著，先回應它。')
  const s = isRecord(setup) ? setup : {}
  if (s.event !== undefined && s.inline !== undefined) return refuse('事件視窗要開哪一件：給資料裡的 id（event）或內嵌的整筆（inline），不能兩個都給。')
  let entry: EventBodyFields
  let inline: Record<string, unknown> | undefined
  const chained = s.chained === true
  if (typeof s.event === 'string') {
    // chain 帶出來的：資料裡查不到時問掛點 director.chain_target（戰敗事件 chain 到另一件戰敗事件；M7-small-5、dev/adr/0060 第三節）
    const plain = (id: string): ChainTarget | undefined => {
      const e = k.content.get<EventBodyFields>(EVENT_KIND, id)
      return e ? { entry: e } : undefined
    }
    const found = chained ? chainTargetOf(k, state, s.event, typeof s.prefer_version === 'string' ? s.prefer_version : undefined) : plain(s.event)
    if (!found) {
      if (chained) return [chainSkipDraft(state, origin, s.event, s.event, '那件事查不到了')]
      return refuse(`沒有「${s.event}」這件事件，開不起來。`)
    }
    entry = found.entry
    if (found.inline) {
      // 掛點交回來的內嵌整筆照內嵌的驗；不合格當開不成（chain 的下一件不讓前一步整個不成立）
      const problems = eventBodyProblems(k, found.inline as EventBodyFields, 'inline', state)
      if (problems.length > 0) return [chainSkipDraft(state, origin, s.event, (entry.name as string | undefined) ?? s.event, `內文的格式不對（${problems[0]}）`)]
      inline = found.inline
    }
  } else if (isRecord(s.inline)) {
    if (typeof s.inline.id !== 'string' || !s.inline.id) return refuse('內嵌的事件要有自己的 id。')
    const problems = eventBodyProblems(k, s.inline as EventBodyFields, 'inline', state)
    if (problems.length > 0) return refuse(`這件內嵌的事件格式不對：${problems.join('；')}。`)
    entry = s.inline as EventBodyFields
    inline = clone(s.inline)
  } else return refuse('事件視窗要開哪一件：給資料裡的 id（event）或內嵌的整筆（inline）。')
  if (entry.blocking === false) return refuse(`事件 ${entry.id} 是不擋的通知，不開事件視窗。`)
  if (chained && hasChain(entry)) return refuse('被 chain 帶出來的事件不能再帶下一件（事件只能連一層）。')
  const tokens = readTokens(s.tokens)
  // chain 帶過來的前一件的登場角色（M7-engine-I BP3）：{ 代號: 角色 id }，字串以外的不收
  const carried = readTokens(s.cast)
  const preIds = { ...(tokens ?? {}), ...(carried ?? {}), [PC_ROLE]: state.pc ?? 'pc' }
  // chain 帶出來的下一件在開的那一刻再驗一次（M7-small-5；dev/adr/0060 第二節）：場景做完才接續的那一件，條件照場景結束之後的狀態；
  // requires 不成立、內容篩選開不了就不開，改成一份只寫原因的報告（event.chain_skip），不讓結束場景的那一步整個不成立
  if (chained) {
    const why = chainBlockOf(k, state, entry, { tokens, ids: preIds })
    if (why !== null) return [chainSkipDraft(state, origin, entry.id, (entry.name as string | undefined) ?? entry.id, why)]
  }
  const used = chooseEntry(k, state, entry, typeof s.version === 'string' ? s.version : undefined, { ...(tokens ? { tokens } : {}), ids: preIds, ...(typeof s.prefer_version === 'string' ? { prefer: s.prefer_version } : {}) })
  if (used.entry !== entry) {
    // 改走 fallback：整件換成那一件（內嵌的整筆不會有 fallback 指到內容之外）
    entry = used.entry
    inline = undefined
  }
  const body = resolveBody(entry, used.version)
  if (typeof body === 'string') return refuse(`事件 ${entry.id} 的內文解不開：${body}。`)
  const uid = state.seq.uid + 1
  // 版本先定，再生人（gen.gender 照這一版）
  const { cast, changes } = resolveCast(k, state, entry, body.version, uid, tokens, carried)
  const open: OpenEvent = {
    id: `ev${uid}`, event: entry.id, ...(inline ? { inline } : {}), version: body.version, stage: 0, cast, origin: clone(origin), ...(chained ? { chained: true } : {}), ...(tokens ? { tokens } : {}),
  }
  // 開頭的字（報告、AI 的 event_open）：代號換成名字、{他} 換成人稱，和 eventView 同一套；登場的人在這批變更套上去之後才查得到（0h7：以前這裡是模板原字，$a 與「他」原樣進了報告）
  const sim = stateAfter(k, state, changes)
  // 戰敗事件（ai_open: false）的開頭已經寫在戰敗那一份報告：這裡只寫第一段的字（第一段沒有字的寫事件的名字），紀錄不重複同一段（r53 甲 10）；事件視窗照舊兩段都看得到
  const opening = s.ai_open === false ? [body.stages[0]!.text || `「${typeof entry.name === 'string' && entry.name ? entry.name : '戰敗'}」`] : [body.text, body.stages[0]!.text]
  const text = fillNames(opening.filter((t): t is string => !!t).join('\n'), namesOf(k, sim, open, idsOf(k, sim, open)))
  return [{
    kind: 'event', action: 'event.open', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', text, tag: 'event.open', data: { event: entry.id, version: body.version, cast } }],
    changes: [{ op: 'uid', advance: 1 }, ...changes, openChange(state, open)],
    outcome: { result: 'open', summary: text },
    ...(entry.adult === true ? { adult: true } : {}),
    // 開頭由 AI 改寫（散文槽 event_open）；setup.ai_open === false 的不寫（戰敗事件：戰敗的開頭已經由 defeat_cliffhanger 寫了）
    ...(s.ai_open === false ? {} : { texts: [{ slot: EVENT_OPEN_SLOT, ref: REPORT_SELF }] }),
  }]
}

// ---- 選一個選項 ----

const touchesDirector = (changes: Change[]): boolean => changes.some((c) => (c.op === 'ext' && c.key === EXT) || DIRECTOR_OPS.includes(c.op))

/** 這批變更套上去之後的狀態（只拿來讀導演的 ext；不改傳進來的）。 */
function stateAfter(k: Kernel, state: GameState, changes: Change[]): GameState {
  const sim = clone(state)
  k.changes.applyAll(sim, changes)
  return sim
}

/** 結果裡的指示 ＋ 場景，變成報告的 launch（一個選項最多開一段活動：格式檢查擋了同時寫）。 */
function launchesOf(k: Kernel, state: GameState, l: Loaded, o: OptionDef, list: Array<Record<string, unknown>>, degree: Degree | null, ids: Record<string, string>, names: Record<string, string>): Launch[] {
  const from: Origin = { by: 'director', ref: l.open.event, ext: { event: l.open.event, caller: l.open.origin.by, ...(l.open.origin.ref !== undefined ? { caller_ref: l.open.origin.ref } : {}) } }
  const out: Launch[] = []
  for (const d of list.filter(isDirective)) {
    // chain 帶出來的那一件不能再帶（載入時已經擋了；這裡是最後一道）
    if (d.kind === 'chain' && l.open.chained) continue
    if (d.kind === 'fight') {
      const base: BattleSetup = {
        mode: 'meat',
        allies: state.party.map((id) => ({ from: 'actor', id })),
        foes: d.foes === undefined ? [] : (clone(d.foes) as BattleSetup['foes']),
        ...(d.cover !== undefined ? { cover: clone(d.cover) as BattleSetup['cover'] } : {}),
        ...(d.ambush === 'ally' || d.ambush === 'foe' ? { ambush: d.ambush } : {}),
        origin: {
          escapable: true, ...(typeof d.faction === 'string' ? { faction: d.faction } : {}),
          ext: { event: l.open.event, ...(Array.isArray(d[ON_WIN_KEY]) && d[ON_WIN_KEY].length > 0 ? { [ON_WIN_KEY]: clone(d[ON_WIN_KEY]) } : {}) },
        },
      }
      const setup = fightSetupOf(k, state, l.open.event, base)
      out.push({ kind: 'battle', setup: d.foes === undefined ? defaultFoes(k, state, l.open.event, d, setup) : setup, origin: from })
    } else if (d.kind === 'move') {
      // 沒有 block 的 move（W101）：問掛點 director.move 要開哪一種活動；沒有人答（之後才拿掉的功能）或答的是原因就略過，照 start 的做法
      const ans = askMove(k, state, d, 'run')
      if (ans !== null && typeof ans !== 'string' && k.activity.get(ans.kind)) out.push({ kind: ans.kind, setup: clone(ans.setup), origin: from })
    } else if (d.kind === 'start') {
      // 開一種登記過、而且列在 event_rule.startable 的活動（載入時已經擋了；這裡再看一次，之後才被改掉的當沒有）
      const kind = String(d.activity)
      if (k.activity.get(kind) && startableActivities(k).includes(kind)) out.push({ kind, setup: clone(isRecord(d.setup) ? d.setup : {}), origin: from })
    } else {
      // chain（M7-engine-I BP3）：代號、登場角色、版本一起帶過去（下一件同名的登場角色沿用；版本開得了就照這一版）
      out.push({
        kind: EVENT_ACTIVITY,
        setup: { event: d.event, chained: true, ...(l.open.tokens ? { tokens: clone(l.open.tokens) } : {}), ...(Object.keys(l.open.cast).length > 0 ? { cast: clone(l.open.cast) } : {}), prefer_version: l.open.version },
        origin: { ...from, ext: { ...from.ext, chain: true } },
      })
    }
  }
  // 成人場景：成功程度對得上 when，而且有人登記了 scene 這種活動才開（沒有就當沒有，不丟錯）。
  // 同一組結果也有 chain（M7-small-5；dev/adr/0060 第二節）：先開場景，chain 放進場景的 origin.then，場景結束時才開（條件在那一刻驗）；
  // 場景沒開（when 對不上、沒有人登記 scene）時 chain 照常馬上開
  const scene = o.adult_scene as SceneSpec | undefined
  const chains = out.filter(isChainLaunch)
  if (scene && out.length === chains.length && sceneWhenMatches(scene.when, degree) && k.activity.get('scene')) {
    // 起因（0o 後續）：玩家選的那個選項的文字（代號換成名字）放進場景的 origin.ext.cause，開場的交代照它寫；選項沒有字就不帶
    const cause = fillNames(o.text, names).trim()
    const origin: Origin = { ...from, ext: { ...from.ext, ...(cause !== '' ? { cause } : {}) }, ...(chains.length > 0 ? { then: chains } : {}) }
    return [{ kind: 'scene', setup: substitute(clone(scene), ids), origin }]
  }
  return out
}

/** 這一段 launch 是不是 chain 帶出來的下一件。 */
const isChainLaunch = (x: Launch): boolean => x.kind === EVENT_ACTIVITY && isRecord(x.setup) && x.setup.chained === true

/**
 * chain 的下一件現在開不開得成（M7-engine-I BP13；M7-small-5 抽出來給開的那一刻也用）：requires（代號照 ids：觸發點的代號、帶過去的登場角色、$pc；
 * 屬性代號照 withRoleAttrs）、內容篩選（標籤被關掉而且沒有 fallback 開得了、沒有一個版本開得了）。開得成是 null，否則是一句原因（條件有說明句的用它）。
 */
function chainBlockOf(k: Kernel, state: GameState, target: EventBodyFields & Pick<EventEntry, 'requires'>, o: { tokens?: Record<string, string>; ids: Record<string, string> }): string | null {
  if (!requiresOk(k, state, target.requires, undefined, o.ids)) {
    const list = Array.isArray(target.requires) ? target.requires : target.requires ? [target.requires] : []
    const filled = fillPlaceholders(list, withRoleAttrs(k, state, o.ids))
    const ctx = { state, stats: k.stats, timeRules: k.timeRules }
    const bad = filled.find((c) => !k.conditions.test(c, ctx))
    return (bad ? k.conditions.explain(bad, ctx) : null) ?? '條件不成立'
  }
  try {
    chooseEntry(k, state, target, undefined, { ...(o.tokens ? { tokens: o.tokens } : {}), ids: o.ids })
  } catch (err) {
    if (err instanceof ActionBlocked) return err.message.replace(/[。.]$/, '')
    throw err
  }
  return null
}

/** chain 帶出來的下一件開不成（開的那一刻才知道）：一份只寫原因的報告；時間軸一拍 event.chain_skip（data 同選項那一刻的：event 是前一件）。 */
function chainSkipDraft(state: GameState, origin: Origin, id: string, name: string, reason: string): ReportDraft {
  const line = `（${name}沒有發生：${reason}）`
  const before = origin.by === 'director' && typeof origin.ext?.event === 'string' ? origin.ext.event : (origin.ref ?? '')
  return {
    kind: 'event', action: 'event.chain_skip', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', text: line, tag: 'event.chain_skip', data: { event: before, chain: id, reason } }],
    changes: [], outcome: { result: 'skipped', summary: line },
  }
}

/** chain 沒開成的一件（M7-engine-I BP13）。 */
interface SkippedChain {
  event: string
  reason: string
  line: string
}

/**
 * chain 的下一件開不開得成（M7-engine-I BP13；dev/adr/0056 第四節）：照這個選項的效果套上去之後的狀態（只在有 chain 時才算一次），
 * 看下一件的 requires（代號照它會拿到的：觸發點的代號、帶過去的登場角色、$pc）、內容篩選（標籤被關掉而且沒有 fallback 開得了、沒有一個版本開得了）。
 * 開不成的從 launch 拿掉、回傳一句原因（條件有說明句的用它）；以前這種情形整份報告丟錯、選項選不了。
 */
function gateChains(k: Kernel, state: GameState, changes: Change[], launch: Launch[]): { launch: Launch[]; skipped: SkippedChain[] } {
  const chains = launch.filter((x) => x.kind === EVENT_ACTIVITY && isRecord(x.setup) && x.setup.chained === true)
  if (chains.length === 0) return { launch, skipped: [] }
  const sim = stateAfter(k, state, changes)
  const skipped: SkippedChain[] = []
  const keep = launch.filter((x) => {
    if (!chains.includes(x)) return true
    const s = x.setup as Record<string, unknown>
    const id = String(s.event)
    // 資料裡的事件，或掛點 director.chain_target 回答的內嵌整筆（戰敗事件；M7-small-5）
    const target = chainTargetOf(k, sim, id, typeof s.prefer_version === 'string' ? s.prefer_version : undefined)?.entry as (EventBodyFields & Pick<EventEntry, 'requires'>) | undefined
    const name = (target?.name as string | undefined) ?? id
    const skip = (reason: string): false => {
      skipped.push({ event: id, reason, line: `（${name}沒有發生：${reason}）` })
      return false
    }
    if (!target) return skip('那件事查不到了')
    const tokens = readTokens(s.tokens)
    const why = chainBlockOf(k, sim, target, { ...(tokens ? { tokens } : {}), ids: { ...(tokens ?? {}), ...(readTokens(s.cast) ?? {}), [PC_ROLE]: sim.pc ?? 'pc' } })
    return why === null ? true : skip(why)
  })
  return { launch: keep, skipped }
}

/** 戰鬥指示帶 on_win：指示本身照常換代號，on_win 裡每一筆各自換（換不到的略過、指示不收）；一筆都不剩就拿掉 on_win。 */
function fightWithWin(e: Record<string, unknown>, prep: (e: Record<string, unknown>) => Record<string, unknown>, fight: Record<string, string>): Record<string, unknown> {
  const { [ON_WIN_KEY]: raw, ...rest } = e
  const win = settleTokens((raw as unknown[]).filter(isRecord).map(prep), isDirective, isSeam).filter((x) => !isDirective(x))
  return { ...substitute(rest, fight), ...(win.length > 0 ? { [ON_WIN_KEY]: win } : {}) }
}

/** 問掛點 director.fight，回答照順序疊在預設的開戰設定上（疊法見掛點的說明）。沒有人回答就是預設。 */
function fightSetupOf(k: Kernel, state: GameState, event: string, base: BattleSetup): BattleSetup {
  let out: BattleSetup = base
  for (const h of k.hooks.run('director.fight', { state, event, setup: clone(base) })) {
    const part = isRecord(h.result) && isRecord(h.result.setup) ? (clone(h.result.setup) as Partial<BattleSetup>) : null
    if (!part) continue
    const { origin, field, ...rest } = part
    out = {
      ...out, ...rest,
      ...(field !== undefined ? { field: { ...(out.field ?? {}), ...field } } : {}),
      ...(origin !== undefined ? { origin: { ...(out.origin ?? {}), ...origin, ext: { ...(out.origin?.ext ?? {}), ...(origin.ext ?? {}) } } } : {}),
    }
  }
  return out
}

/**
 * 預設抽來的敵人不能全部都不攻擊（現實的護盾無人機、小天使、狗仔；網內的機位程式：誰也打不了誰；fix-v014 L3，和子網的 E5 同一個做法）：
 * 第一個帶著同場其他人的 UnitRef（mates），挑兵種時發現整場都不攻擊就把他換成會攻擊的。
 */
const sureAttacker = (foes: UnitRef[]): UnitRef[] => foes.map((f, i) => (i === 0 ? { ...f, mates: clone(foes.slice(1)) } : f))

/**
 * 簡寫的戰鬥指示（沒寫 foes；M7-engine-G BL7，dev/adr/0052 第五節）：敵人照預設組，接在 director.fight 的回答之後（網內戰的 mode 與等級先定）。
 *   等級：指示的 grade → director.fight 的回答給的 grade（netrun：這一趟的等級）→ director.grade 的回答取最高（委託副本的地圖：委託的等級）→ 區的等級
 *   位階：指示的 ranks → 這件事件的範圍（event_scope）的 fight.ranks → event_rule 的 fight.ranks → 2 雜兵＋1 精英
 *   勢力：指示的 faction（$faction 換不到的已經拿掉）→ none；那個勢力挑不到這個位階的兵種時整場退成 none
 *   每一個是 enemy_pick，seed 是 event/<事件 id>/r<報告序號>/<第幾個>。setup.grade 也寫成這個等級（遮蔽的耐久照它）。
 */
export function defaultFoes(k: Kernel, state: GameState, event: string, d: Record<string, unknown>, setup: BattleSetup): BattleSetup {
  const asked = k.hooks.run('director.grade', { state, event }).flatMap(({ result }) => (isRecord(result) && isSafeInt(result.grade) && result.grade >= 1 && result.grade <= 5 ? [result.grade] : []))
  const grade = (isSafeInt(d.grade) ? d.grade : setup.grade ?? (asked.length > 0 ? Math.max(...asked) : areaGrade(k, state))) as Grade
  const entry = k.content.get<{ id: string; scope?: unknown }>('event', event)
  const ranks = Array.isArray(d.ranks) ? (d.ranks as string[]) : fightRanksFor(k, typeof entry?.scope === 'string' ? entry.scope : undefined)
  const wanted = typeof d.faction === 'string' ? d.faction : 'none'
  const seq = state.seq.report + 1
  // 網內的事件（director.fight 的回答帶 origin.ext.net）：敵人帶著這一趟的區，只在某一區出現的兵種（深海的生物）在自己的區才挑得到
  const net = setup.origin?.ext?.net
  const region = isRecord(net) && typeof net.region === 'string' && net.region ? { region: net.region } : {}
  const refs = (faction: string): UnitRef[] => ranks.map((rank: string, i: number) => ({ from: 'enemy_pick', faction, grade, rank, seed: `event/${event}/r${seq}/${i + 1}`, ...region }))
  const source = k.battle.getUnitSource('enemy_pick')
  const pickable = (faction: string): boolean => {
    if (!source) return false
    try {
      for (const ref of refs(faction)) source(ref as Record<string, unknown>, { k: k.battle as never, state, side: 'foe', mode: setup.mode ?? 'meat', grade, allyCount: ranks.length })
      return true
    } catch {
      return false
    }
  }
  const faction = wanted !== 'none' && !pickable(wanted) && pickable('none') ? 'none' : wanted
  return { ...setup, grade, foes: sureAttacker(refs(faction)) }
}

/** 結果與收尾共用：把結算的草稿組起來（終止時發 activity.end 並併進去）。 */
interface Finish {
  option: string
  degree: Degree | null
  flags: string[]
  /** 選的那個選項什麼都不做（「先不要」） */
  blank?: boolean
}

/** 這件事件記得「答過了沒有」（answerFlags）而且還沒答過。 */
const unanswered = (state: Pick<GameState, 'flags'>, entry: EventBodyFields): boolean => {
  const flags = answerFlags(entry as unknown as EventEntry)
  return flags.length > 0 && !flags.some((key) => state.flags[key] === true)
}

/** 這個選項什麼都不做：每一種成功程度都沒有結果，也沒有場景、旗標與之後才發生的事。 */
const isBlank = (o: OptionDef): boolean =>
  Object.values(o.outcomes ?? {}).every((list) => !list?.length) && ['adult_scene', 'feed', 'later'].every((key) => (o as unknown as Record<string, unknown>)[key] === undefined) && !o.flags?.length

interface CloseBase {
  timeline: TimelineBeat[]
  changes: Change[]
  actor?: string
  lines: string[]
  summary: string
  launch?: Launch[]
  /** 這一份結果的效果結算時夾值、「整筆拿掉並提醒」的那幾則（EVENTS 2.4；0iz-A：原本沒帶進報告，玩家看不到）；沒有就不給 */
  clamps?: ReportDraft['clamps']
  /** 這一份結果的效果套上去之後的導演狀態（event_seed 會改 state.ext.director；沒有改就不給，用 state）。收尾時清 open 以它為底，才不會把剛長出來的事件蓋掉 */
  after?: Pick<GameState, 'ext'>
}

function closeDraft(k: Kernel, state: GameState, l: Loaded, base: CloseBase, fin: Finish): ReportDraft {
  // launch：這件事結束之後接著開的活動種類（場景、戰鬥、下一件事件）。臨時的登場角色要留到那段活動做完（npcs 看這個決定要不要現在清）
  const launched = (base.launch ?? []).map((x) => x.kind)
  const result: Record<string, unknown> = {
    event: l.open.event, option: fin.option, flags: fin.flags, stage: l.open.stage, version: l.open.version, ...(fin.degree ? { degree: fin.degree } : {}),
    ...(launched.length > 0 ? { launch: launched } : {}),
    // 還沒答過就收掉（「先不要」「做別的」）：之後還會遇到，帶著當初的觸發點（代號）；線索看 lead 知道是哪一條（v0.1.9 H1）
    ...((fin.blank || fin.option === FREE_OPTION) && unanswered(state, l.entry) ? { later: { ...l.open.tokens } } : {}),
  }
  const end = endActivity(k, { state, kind: EVENT_ACTIVITY, id: l.open.id, origin: l.open.origin, outcome: fin.degree ?? (fin.option === FREE_OPTION ? FREE_OPTION : 'done'), result })
  const lines = [...base.lines, ...end.lines]
  // 接著開的那件事有名字（臨檢……）就寫進 narration.next：正文只寫到選完為止，不先寫它的結果（4410）。場景、戰鬥、下一件事件各有自己的開場，不寫
  const upcoming = (end.rewind ? [] : (base.launch ?? [])).filter((x) => !['scene', 'battle', EVENT_ACTIVITY].includes(x.kind) && isRecord(x.setup) && typeof x.setup.name === 'string' && x.setup.name.trim() !== '')
    .map((x) => `${String((x.setup as Record<string, unknown>).name)}：才要開始，結果還沒有定`)
  const draft: ReportDraft = {
    kind: 'event', action: 'event.close', location: clone(state.location), ...(base.actor ? { actor: base.actor } : {}), party: [],
    timeline: base.timeline,
    changes: [...base.changes, openChange(base.after ?? state, null), ...end.changes],
    outcome: { result: fin.degree ?? fin.option, summary: joinSentences([base.summary, ...end.lines]) },
    ...(lines.length > 0 || upcoming.length > 0 ? { narration: { ...(lines.length > 0 ? { results: lines } : {}), ...(upcoming.length > 0 ? { next: upcoming } : {}) } } : {}),
    ...(base.clamps?.length ? { clamps: base.clamps } : {}),
    ...(l.entry.adult === true || (base.launch ?? []).some((x) => x.kind === 'scene') ? { adult: true } : {}),
  }
  // 發起的人要回到快照（rewind）時，我們自己開的活動就不開了：launch 與 rewind 不能放在同一份報告
  const own = end.rewind ? [] : (base.launch ?? [])
  if (own.length > 0) draft.launch = own
  return attachActivityEnd(draft, end)
}

/**
 * 選一個選項：回傳報告草稿（純函式）。有檢定的先擲（誰擲、DC 見 planCheck；骰面從存檔的亂數導出，同一個狀態一定一樣），
 * 照成功程度結算那一組效果（內建的事件：照寫的算；結算不成立丟 ActionBlocked 並寫出原因；錢不夠不算不成立，扣到 0 為止、報告帶提醒）。
 * 還有下一段就換段（event.choose）；最後一段、選項寫了 ends、ends_on 列了這次的成功程度、或結果裡有指示（只開成人場景的不算：場景做完接下一段，4502），就收尾（event.close）：發 activity.end、清掉 open、
 * 把指示變成報告的 launch（fight 開戰鬥、chain 開另一件、start 開登記過而且在 startable 裡的活動、adult_scene 在成功程度對得上 when 而且有人登記 scene 時開場景）。
 */
/** 失敗那一格寫的是不是損失：扣錢、扣血、扣關係（負的量），或帳單、被拿東西、狀態、被鎖、耗時間、敵對值上升。 */
const LOSS_KINDS = new Set(['bill', 'gear_take', 'home_burgle', 'home_expose', 'condition', 'cyber_lock', 'time'])
const isLoss = (e: Record<string, unknown>): boolean =>
  LOSS_KINDS.has(String(e.kind)) || (typeof e.amount === 'number' && (e.kind === 'hostility' ? e.amount > 0 : e.amount < 0)) || (e.kind === 'item' && typeof e.qty === 'number' && e.qty < 0)

/** 檢定過了、這一格卻什麼都沒寫，而失敗會有損失：結果寫這一句（v0.1.7 E-6c；原本整份報告沒有結果，玩家看不出檢定過了換到什麼）。 */
export const NO_LOSS = '沒有損失。'
const spared = (o: OptionDef, degree: Degree | null): boolean =>
  (degree === 'success' || degree === 'critical') && outcomeList(o, degree).length === 0 && outcomeList(o, 'fail').some(isLoss)

export function chooseOption(k: Kernel, state: GameState, id: string): ReportDraft {
  const l = load(k, state)
  const o = l.stage.options.find((x) => x.id === id)
  if (!o) throw new ActionBlocked('現在沒有這個選項。')
  const ids = idsOf(k, state, l.open)
  const a = availability(k, state, o, ids)
  if (!a.visible) throw new ActionBlocked('現在沒有這個選項。')
  if (a.reason) throw new ActionBlocked(a.reason)

  // 檢定
  const spec = o.check !== undefined ? normalCheck(o.check) : null
  let roll: CheckRoll | null = null
  let roller: string | undefined
  if (spec) {
    const plan = planCheck(k, state, l, spec)
    roller = plan.roller
    roll = rollCheck(k.stats, state, {
      actor: plan.roller, attr: plan.attr, skill: spec.skill, dc: plan.dc, purpose: `event/${l.open.id}/${l.open.stage}/${o.id}`, situation: plan.situation, tags: plan.tags,
    })
  }
  const degree = roll ? roll.degree : null

  // 結果：登場角色的代號換成 id，指示拆出來，效果交給 k.effects 結算
  // 觸發點帶來的代號（$faction 等，見 tokens.ts）一起換；登場角色同名時角色優先。換不到的效果整筆略過、戰鬥的敵人退成沒有勢力
  const names = namesOf(k, state, l.open, ids)
  // feed、later 繼承事件的內容標籤（結果裡直接寫的、選項寫的、事件本身寫的都一樣）
  const eventTags = Array.isArray(l.entry.tags) ? l.entry.tags : undefined
  const prep = (e: Record<string, unknown>): Record<string, unknown> => (isSeam(e) ? inheritTags(fillSeam(e, ids, names), eventTags) : fillPronounsIn(substitute(e, e.kind === 'fight' ? fightIds(l.open, ids) : ids), names))
  // 戰鬥指示的 on_win（BO8；win.ts）：裡面的效果也在這一刻換代號，換不到的那一筆略過
  const list = settleTokens(outcomeList(o, degree).map((e) => (e.kind === 'fight' && Array.isArray(e[ON_WIN_KEY]) ? fightWithWin(e, prep, fightIds(l.open, ids)) : prep(e))), isDirective, isSeam)
  const launch = launchesOf(k, state, l, o, list, degree, ids, names)
  const closing = l.open.stage >= l.body.stages.length - 1 || o.ends === true || (degree !== null && o.ends_on?.includes(degree) === true) || launch.some((x) => x.kind !== 'scene' || (x.origin?.then?.length ?? 0) > 0)
  // feed、later（DATA 第 4 節）：玩家實際走過才排。選項寫的接在這一組結果後面；事件本身寫的在收尾時接在最後。沒有人註冊那個效果就略過
  const seams = [...seamEffects(k, o, ids, names, eventTags), ...(closing ? seamEffects(k, l.entry, ids, names, eventTags) : [])]
  const res = k.effects.resolve([...dropIdleSeams(k, list.filter((e) => !isDirective(e))), ...seams], effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length > 0) throw new ActionBlocked(`這個選項現在做不成：${res.errors.join('；')}。`)
  const lines = res.lines.filter((x) => x.length > 0)
  if (lines.length === 0 && spared(o, degree)) lines.push(NO_LOSS)
  const after = touchesDirector(res.changes) ? stateAfter(k, state, res.changes) : undefined
  // chain 的下一件先照選了之後的狀態驗（M7-engine-I BP13）：requires 不成立、內容篩選開不了的不開，寫一句原因；這件事照樣收尾
  const gated = gateChains(k, state, res.changes, launch)
  launch.splice(0, launch.length, ...gated.launch)
  // 沒開成的那一句（0hu）只寫進 timeline 的 event.chain_skip（開發紀錄），不進報告的摘要與正文，玩家的日誌就不會有「（…沒有發生）」

  const who = roller ?? state.pc
  const timeline: TimelineBeat[] = [{ layer: 'meat', ...(who ? { actor: who } : {}), text: fillNames(o.text, names), tag: 'event.choose', data: { event: l.open.event, option: o.id, stage: l.open.stage } }]
  if (roll) timeline.push({ layer: 'meat', ...(roller ? { actor: roller } : {}), text: `${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'event.roll', data: { event: l.open.event, option: o.id, degree: roll.degree } })
  for (const sk of gated.skipped) timeline.push({ layer: 'meat', text: sk.line, tag: 'event.chain_skip', data: { event: l.open.event, chain: sk.event, reason: sk.reason } })
  // 選項的字和時間軸那一拍同一個換法（$a、{他}）；成功程度寫在句號前面，不多一個句號（r53 甲 10）
  const chosen = fillNames(o.text, names)
  const summary = roll ? `${chosen.trim().replace(/。+$/, '')}（${DEGREE_NAME[roll.degree]}）` : chosen
  const clamps = res.clamps.length > 0 ? { clamps: res.clamps } : {}
  const base = { timeline, changes: [...res.changes, ...(roll ? [{ op: 'rng', advance: 1 } as Change] : [])], lines, summary: joinSentences([summary, ...lines]), ...(who ? { actor: who } : {}), launch, ...clamps, ...(after ? { after } : {}) }

  if (closing) {
    return closeDraft(k, state, l, base, { option: o.id, degree, flags: [...(o.flags ?? [])], ...(isBlank(o) ? { blank: true } : {}) })
  }
  // 換下一段
  // 這個選項開了成人場景（4502）：下一段等場景做完；臨時的登場角色留給下一段（npcs 收場景時看 origin.ext.event_open）
  const { after_scene: _was, ...open } = l.open
  const next: OpenEvent = { ...open, stage: l.open.stage + 1, ...(launch.length > 0 ? { after_scene: true as const } : {}) }
  const scenes = launch.map((x): Launch => ({ ...x, origin: { ...x.origin!, ext: { ...x.origin!.ext, event_open: true } } }))
  return {
    kind: 'event', action: 'event.choose', location: clone(state.location), ...(who ? { actor: who } : {}), party: [],
    timeline, changes: [...base.changes, openChange(after ?? state, next)],
    outcome: { result: degree ?? 'chosen', summary: base.summary },
    ...(lines.length > 0 ? { narration: { results: lines } } : {}),
    ...clamps,
    ...(scenes.length > 0 ? { adult: true, launch: scenes } : {}),
  }
}

/**
 * 換到下一段之後接著的那一份（B9；長局 L9）：下一段的文字進紀錄，之後的請求（continuity 的「之後：」）才看得到玩家在視窗裡讀過的這一段。
 * 自己一份、排在選完的那一份（或場景收尾）後面：選完那一份的正文只寫到選完為止，不提前帶到這一段（4730）。
 * 動作沿用 event.open（只是把這一段打開：日誌照開頭那一層顯示、不進 NPC 的記憶），拍的標籤是 event.stage、不宣告 event_open，AI 不另寫。
 * 下一段沒有文字的（視窗沿用開頭的字）不寫。
 */
function stageDraft(k: Kernel, state: GameState): ReportDraft[] {
  const open = openEventOf(state)
  if (!open || open.stage === 0) return []
  const l = load(k, state)
  const text = fillNames(l.stage.text ?? '', namesOf(k, state, l.open, idsOf(k, state, l.open)))
  if (text.trim() === '') return []
  return [{
    kind: 'event', action: 'event.open', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', text, tag: 'event.stage', data: { event: l.open.event, version: l.open.version, stage: l.open.stage } }],
    changes: [], outcome: { result: 'stage', summary: text },
    ...(l.entry.adult === true ? { adult: true } : {}),
  }]
}

// ---- 自由回應 ----

/** 這一份報告是不是自由行動那條鏈做出來的（核心的 free_action；寫正文的 narrated 不算）。 */
function isFreeActionReport(state: GameState, chain: string | undefined): boolean {
  if (!chain) return false
  const slot = state.chains.find((c) => c.id === chain)
  return isRecord(slot?.detail) && slot.detail.chain === FREE_CHAIN
}

/**
 * 這一份草稿是不是自由行動那條鏈套用的那一份（report.before 用；0ll-F）：鏈的格子這時多半還在草稿自己的 chain 變更裡（新的一條鏈），
 * 草稿裡沒有就看狀態裡已經有的那一格（isFreeActionReport）。
 */
function isFreeActionDraft(state: GameState, draft: ReportDraft): boolean {
  if (!draft.chain) return false
  const own = draft.changes.find((c) => c.op === 'chain' && isRecord(c.slot) && c.slot.id === draft.chain)
  if (own && isRecord(own.slot)) return isRecord(own.slot.detail) && own.slot.detail.chain === FREE_CHAIN
  return isFreeActionReport(state, draft.chain)
}

/** 事件開著時改做自由行動的那一句：放在自由行動那一則的摘要最前面（report.before 的 lead；0ll-F），玩家先讀到它再讀到結果。 */
export const FREE_LEAD = '你沒有照選項做，直接去做了別的事。'

function freeClose(k: Kernel, state: GameState, degree: string | undefined): ReportDraft {
  const l = load(k, state)
  const known: Degree[] = ['critical', 'success', 'fail', 'fumble']
  const d = known.find((x) => x === degree) ?? null
  // 那一句已經在自由行動那一則的最前面（0ll-F）：收尾這一份的摘要只剩別的功能收尾時說的話（activity.end 的 lines），沒有就是空的（介面不畫這一則）
  return closeDraft(k, state, l, {
    timeline: [{ layer: 'meat', text: FREE_LEAD, tag: 'event.free', data: { event: l.open.event, stage: l.open.stage } }],
    changes: [], lines: [], summary: '', ...(state.pc ? { actor: state.pc } : {}),
  }, { option: FREE_OPTION, degree: d, flags: [] })
}

// ---- 活動與功能 ----

/** 變更：放開等場景做完的事件（沒有在等就什麼都不做）。 */
const RESUME = 'director.resume'

const REASON_OPEN = '眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。'

export const eventActivity: ActivityDef = {
  kind: EVENT_ACTIVITY, owner: EVENT_RUN_OWNER, order: 30,
  active: (s) => {
    const o = openEventOf(s)
    return o ? { id: o.id, label: '事件視窗' } : null
  },
  // commit:text.fill：散文槽的字回來時事件視窗還開著（event_open）；text.fill 不能動數字（外殼前後比對），放行安全
  allow: ['commit:event.', `chain:${FREE_CHAIN}`, 'commit:text.fill'],
  reason: (_s, doing) => (doing.startsWith(`${EVENT_ACTIVITY}.start`) ? '已經有一件事件開著，先回應它。' : REASON_OPEN),
  start: startEvent,
}

export const eventRunFeature: Feature = {
  id: EVENT_RUN_OWNER,
  install(k: Kernel) {
    k.activity.define(eventActivity)
    addEventBodyCheck(k, (kernel, e, phase) => eventBodyProblems(kernel, e as unknown as EventBodyFields, phase))
    // 前面幾段的選項開了成人場景（4502）：場景做完，收著的事件放開、接下一段
    k.changes.register<Change>({
      op: RESUME, owner: EVENT_RUN_OWNER, validate: () => [],
      apply(state) {
        const d = state.ext[EXT] // directorOf 回的是複本，這裡要改狀態裡的那一份
        const open = isRecord(d) ? d.open : undefined
        if (isRecord(open)) delete open.after_scene
      },
    })
    k.hooks.on('activity.end', EVENT_RUN_OWNER, ({ kind, origin }) => (kind === 'scene' && origin.ext?.event_open === true ? { changes: [{ op: RESUME }] } : undefined))
    // 問過 scene_gate 決定不進場景（launch 被拿掉）：沒有場景要等，直接接下一段
    k.hooks.on('report.before', EVENT_RUN_OWNER, ({ draft }) => (draft.action === 'event.choose' && !draft.launch?.some((x) => x.kind === 'scene') ? [{ op: RESUME }] : undefined))
    // 換到下一段了（選完沒有場景、或場景做完放開；兩條都帶 RESUME）：下一段的文字接著寫進紀錄（B9）
    k.hooks.on('report.after', EVENT_RUN_OWNER, ({ state, report }) => (report.changes.some((c) => c.op === RESUME) ? stageDraft(k, state) : undefined))
    // 事件開著時玩家直接做了自由行動：那一份自由行動的摘要最前面先交代「你沒有照選項做」（0ll-F；r46 錯 15：以前是收尾那一份才說，排在擲骰結果後面）
    k.hooks.on('report.before', EVENT_RUN_OWNER, ({ state, draft }) => {
      if (!openEventOf(state) || !isFreeActionDraft(state, draft)) return
      return { changes: [], lead: [FREE_LEAD] }
    })
    // 那一份自由行動套用之後，這件事件以 option free 收尾
    k.hooks.on('report.after', EVENT_RUN_OWNER, ({ state, report }) => {
      if (!openEventOf(state) || !isFreeActionReport(state, report.chain)) return
      return [freeClose(k, state, report.outcome.result)]
    })
  },
}
