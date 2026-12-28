// L6 功能 defeat 的資料與純函式：戰敗事件的格式、等待中的戰敗（state.ext.defeat）的形狀、存檔規則換算出來的上限。
// 規格：COMBAT_SYSTEM 8.3～8.5 節；ENEMIES 第 6 節；DATA 第 5 節；dev/work/M2-defeat.md。

import type { Change, ContentEntry, Effect, GameState, Origin, RulesKernel, VersionId } from '../../core'

export const OWNER = 'defeat'
export const KIND = 'defeat_event'
export const EXT = 'defeat'

/**
 * 這個 id 不是勢力（fix-v014 L3）：none 是「沒有勢力」；館方的標籤（迷宮館的 maze：查不到這個勢力，敵人的 culture 寫它）只拿來挑敵人。
 * 其餘照寫的（世界包自己加的勢力、別人寫的名字都認）。
 */
export const notFaction = (k: Pick<RulesKernel, 'content'>, id: string): boolean => id === 'none'
  || (k.content.hasKind('faction') && k.content.get('faction', id) === undefined && k.content.hasKind('enemy') && k.content.list<{ id: string; culture?: unknown }>('enemy').some((e) => e.culture === id))

export const VERSION_KEYS: readonly VersionId[] = ['default', 'masc', 'yuri']
/** 戰敗事件開在事件視窗的那一種活動。 */
export const EVENT_ACTIVITY = 'event'
/** 戰敗的入口（不從戰鬥來；dev/work/M5-defeat-entry.md）：別的功能在報告上帶 launch { kind: 'defeat.entry', setup, origin } 就開，不必 import 戰敗。 */
export const ENTRY_ACTIVITY = 'defeat.entry'
/** 簾後館落幕的戰敗事件的種類（CYBERSPACE 8.8 節；M4-curtain-fall）：不開事件視窗，主線場景由簾後館的補演接手。 */
export const STAGE_KIND = 'stage'

export type Raw = Record<string, unknown>

/**
 * 接受戰敗時摘要尾巴的「委託」那一句（0kg）：只有發起這一場的是委託（origin.by 是 commission，或 origin.ext.commission 有 id）才說；
 * 任務（quest）、事件、街上的戰鬥沒有委託可失敗，不說（以前一律說「這一趟的委託算失敗」，任務戰鬥輸了手上沒有委託也這樣寫）。
 * 回傳含前面空格以外的完整一句；不說時回傳空字串。
 */
export function commissionNote(origin: Pick<Origin, 'by' | 'ext'> | undefined, fails: boolean): string {
  const inCommission = !!origin && (origin.by === 'commission' || typeof origin.ext?.commission === 'string')
  return inCommission ? (fails ? '這一趟的委託算失敗。' : '這一趟的委託還在。') : ''
}

/**
 * 一個版本：text 加 stages（事件的格式，寫法同 M2-event-run），或舊的寫法 effects（M1：只有一段、一個選項）。
 * 也收 options（只有一段的簡寫，同事件）。三種至多寫一種。
 *
 * ADR 0056 第一節（M7-defeat-versions）：default 一定要有 text 與三種段落寫法之一；masc、yuri 都可以不寫（沒寫的 text、整份段落照 default），
 * 只換登場角色時只寫 cast。段落可以 inherit 之後用 patch、more 改（寫法同事件）。
 * 戰敗事件的版本**不收 requires**（GI-7）：抽版本只照主角的性別與內容篩選（choose.ts 的 pick），不看條件；格式檢查擋掉。
 * requires 的欄位留在型別裡只因為 inlineEvent 對別人寫的資料照樣原樣帶過去。
 */
export interface DefeatVersion {
  text?: string
  effects?: Effect[]
  stages?: Raw[]
  options?: Raw[]
  /** 這一版的登場角色：照 role 蓋事件本身的 cast（core 的 castForVersion） */
  cast?: Raw[]
  /** 戰敗事件不收（GI-7）；只是讓 inlineEvent 的原樣帶過有型別 */
  requires?: unknown
}

export interface DefeatEventEntry extends ContentEntry {
  name: string
  /** 種類的 id（ENEMIES 第 6 節那張表的 id，或 generic）：只是標籤，引擎不替任何一種寫專屬的程式 */
  kind: string
  factions: string[]
  fails_commission: boolean
  versions: Partial<Record<VersionId, DefeatVersion>>
  default?: boolean
  tags?: string[]
  fallback?: string
  adult?: boolean
  /** 天使急救的那一件：有會員資格（旗標 angel_member）時優先選它 */
  angel?: boolean
  /** 登場角色（同事件的 cast），原樣交給事件視窗 */
  cast?: Raw[]
  /** 指名哪些敵人贏了才優先選這一件（同種類有好幾件時；空陣列：只用 id 指名的入口才選得到；0ma） */
  foes?: string[]
  /** 只在內海的戰鬥裡由勢力層挑到（事件本身寫的是網內的場面；0ma） */
  net?: boolean
  /** 內容寫的是主角的橋：主角沒有橋時不挑它（v0.1.7） */
  bridge?: boolean
}

/** 戰敗時多出來的一個選項（別的功能經 defeat.options 掛點給）。選了就套 changes、不進戰敗事件的內容。 */
export interface DefeatOption {
  id: string
  name: string
  /** 給玩家看的說明（完整的句子：會發生什麼） */
  desc: string
  /** 現在選不了的原因（完整的句子，一條一個條件）；空的就是選得了。選不了的照樣列出來：灰掉但看得到 */
  blocks: string[]
  /** 選了之後要套的變更（付錢……）；結算時再加上清掉等待中的戰敗與開打前的快照 */
  changes: Change[]
  /** 結算的敘述，一行一筆 */
  lines: string[]
  /** 報告的摘要 */
  summary: string
}

/** 用哪一條規則選到這一件（見 choose.ts 的順序）。 */
export type PickTier = 'angel' | 'origin' | 'enemy' | 'faction' | 'generic'

/** 等待的步驟：ask 先問（要不要看、或別的選項）、playing 事件正在演、played 事件做完（或不演），可以三選一。 */
export type DefeatStage = 'ask' | 'playing' | 'played'

/** 事件做完的結果（事件視窗的 activity.end）。 */
export interface PlayedResult {
  /** 最後做的那個選項（自由回應是 free） */
  option: string
  /** 每個選項帶的旗標（照順序；chain 帶出來的第二件接在後面） */
  flags: string[]
  degree?: string
  /** chain 帶出來的第二件的選項 */
  chained?: string
}

/** 等待中的戰敗是從入口進來的（不是戰鬥打輸）：誰、為什麼、在哪裡，與「重來」要回到哪一種快照。 */
export interface DefeatEntryInfo {
  /** 為什麼進戰敗（呼叫的人給的標籤，例：opinion_captured） */
  reason: string
  /** 被帶走的人 */
  who: string
  where?: string
  /** 「重來這一場」回到哪一種快照；沒有就沒有「重來」 */
  retry?: string
}

export interface PendingDefeat {
  /** 戰敗事件的 id */
  event: string
  version: 'default' | 'masc' | 'yuri'
  /** 贏的那一方的勢力 */
  faction?: string
  outcome: 'lose' | 'surrender'
  /** 算不算委託失敗：事件預設的，被選項的旗標（no_fail、fail）蓋掉之後是現在的 */
  fails_commission: boolean
  /** 接受的話會發生什麼（不演版），一行一筆（白話） */
  lines: string[]
  choices: ['accept', 'retry', 'stage']
  /** 存檔規則當時的設定 */
  view: 'always' | 'skippable' | 'never'
  /** 走不演版：沒有事件視窗可用、設定是不看、選了不看，或事件開不起來。事件真的演了是 false */
  skipped: boolean
  /** 那一場戰鬥的 id */
  battle: string
  /** 現在在哪一步；M1 存的沒有這個欄位，當成 played */
  stage?: DefeatStage
  /** 怎麼選到的 */
  tier?: PickTier
  /** 那一場戰鬥的發起人（activity.end 的 origin） */
  origin?: Origin
  /** 事件做完的結果 */
  played?: PlayedResult
  /** 這一場是內海的戰鬥（舊的存檔沒有這個欄位，當成不是） */
  net?: boolean
  /** 內海的戰鬥：被扣線了（意識留在網內，netcombat 在戰後標的）；只有 net 才會是 true */
  tethered?: boolean
  /** 內海的戰鬥：是被定位而結束的（選事件時走「被定位」的順序） */
  located?: boolean
  /** 從入口進來的（沒有戰鬥）：battle 是合成的 id，沒有開打前的快照 */
  entry?: DefeatEntryInfo
  /** 斷線（M7-engine-followups-5 U11；敵人的 defeat 寫 disconnect）：沒有戰敗事件（event 是 'disconnect'），接受時沉溺照 sink 加、交回 disconnect 與 deposit */
  disconnect?: { sink?: number | [number, number]; deposit?: boolean }
  /** 兩段的第二段（事件或種類的 id）：接受之後開戰敗入口演它 */
  then?: string
  /** 輸掉那一刻身上的現金（事件演的時候選項立刻生效，已經被拿走的要從「最多拿」扣掉；舊存檔沒有就照現在的現金算） */
  cash0?: number
  /** 事件的開頭還沒寫出來：還有別的路可以選（被贖回……），選了那條路這件事就沒發生過，所以等真的要演（defeat.view）或接受（defeat.accept）才寫 */
  held?: true
}

/** 斷線那一種等待中的戰敗的 event（沒有這一件事件）。 */
export const DISCONNECT_EVENT = 'disconnect'

export const isRec = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * 內文裡每一筆沒寫 days 的 hostility_floor（EVENTS 2.4 節：戰敗與契約事件的下限「必須寫持續天數」，沒寫的算格式錯誤）。
 * 不管包在 versions、stages、options、outcomes 的哪一層，一路找下去；回傳每一筆的位置（給訊息用）。
 */
export function floorWithoutDays(v: unknown, at = ''): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => floorWithoutDays(x, `${at}[${i}]`))
  if (!isRec(v)) return []
  const here = v.kind === 'hostility_floor' && v.days === undefined ? [at || '(根)'] : []
  return [...here, ...Object.entries(v).flatMap(([key, x]) => floorWithoutDays(x, at ? `${at}.${key}` : key))]
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 一段的 patch、more（ADR 0056 1.2）：只看形狀（物件、物件的陣列、要和 inherit 一起寫、不和 options 一起寫）；細的（指到沒有的選項、id 撞到、超過上限）在事件視窗開之前解 inherit 時查。 */
function stageProblems(st: Raw, at: string): string[] {
  const p: string[] = []
  for (const key of ['patch', 'more'] as const) {
    if (st[key] === undefined) continue
    if (typeof st.inherit !== 'string') p.push(`${at}.${key} 只能和 inherit 一起寫（它改的是繼承來的選項）。`)
    else if (st.options !== undefined) p.push(`${at}.${key} 不能和 options 一起寫（options 是整份換掉）。`)
  }
  if (st.patch !== undefined && !(isRec(st.patch) && Object.values(st.patch).every(isRec))) p.push(`${at}.patch 要是 { 選項 id: 改法（物件） }。`)
  if (st.more !== undefined && !(Array.isArray(st.more) && st.more.length > 0 && st.more.every(isRec))) p.push(`${at}.more 要是選項（物件）的陣列，至少一個。`)
  return p
}

export function defeatOf(state: Pick<GameState, 'ext'>): PendingDefeat | null {
  const d = state.ext[EXT]
  return isRec(d) && typeof d.event === 'string' ? (d as unknown as PendingDefeat) : null
}

export const stageOf = (p: PendingDefeat): DefeatStage => p.stage ?? 'played'

// ---- 內容的格式 ----

export function entryProblems(e: Raw): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.kind)) p.push('kind 要是種類的 id（字串）')
  if (!(Array.isArray(e.factions) && e.factions.every(isText))) p.push('factions 要是勢力 id 的陣列（可以是空的）')
  if (typeof e.fails_commission !== 'boolean') p.push('fails_commission 要是 true 或 false')
  const v = e.versions
  if (!isRec(v)) p.push('versions 要是物件，鍵只能是 default、masc、yuri')
  else {
    const keys = Object.keys(v)
    if (keys.length === 0) p.push('versions 至少要寫一個版本（default、masc、yuri）')
    for (const key of keys) {
      const at = `versions.${key}`
      if (!(VERSION_KEYS as readonly string[]).includes(key)) { p.push(`versions 的鍵只能是 default、masc、yuri（拿到 ${key}）`); continue }
      const one = v[key]
      const hasDefault = isRec(v.default)
      if (!isRec(one)) { p.push(`${at} 要是 { text, stages }（事件的寫法）、{ text, effects }（舊寫法），default 以外也可以只寫 cast`); continue }
      // default（或沒有 default 時的每一版）一定要有 text 與段落；有 default 時 masc、yuri 沒寫的照 default
      const own = key === 'default' || !hasDefault
      if (one.text !== undefined || own) { if (!isText(one.text)) p.push(`${at}.text 要是一段敘事${own ? '' : '（不寫就照 default 的開頭）'}`) }
      if (one.requires !== undefined) p.push(`${at}.requires：戰敗事件的版本不收 requires，抽版本只看主角的性別與內容篩選；要看條件的內容請改寫成一般事件（導演的事件）。`)
      if (one.cast !== undefined && !(Array.isArray(one.cast) && one.cast.every(isRec))) p.push(`${at}.cast 要是登場角色（物件）的陣列`)
      const shapes = ['effects', 'stages', 'options'].filter((f) => one[f] !== undefined)
      if (shapes.length > 1) p.push(`${at}：effects（舊寫法）、stages、options 只能寫一種`)
      else if (one.stages !== undefined) {
        if (!(Array.isArray(one.stages) && one.stages.length > 0 && one.stages.every(isRec))) p.push(`${at}.stages 要是一段一段（物件）的陣列，至少一段`)
        else (one.stages as Raw[]).forEach((st, i) => p.push(...stageProblems(st, `${at}.stages[${i}]`)))
      } else if (one.options !== undefined) {
        if (!(Array.isArray(one.options) && one.options.length > 0 && one.options.every(isRec))) p.push(`${at}.options 要是選項（物件）的陣列，至少一個`)
      } else if (one.effects !== undefined) {
        if (!(Array.isArray(one.effects) && one.effects.every(isRec))) p.push(`${at}.effects 要是效果（物件）的陣列（或改寫成事件的 stages）`)
      } else if (own) p.push(`${at}.effects 要是效果（物件）的陣列（或改寫成事件的 stages）`)
    }
  }
  for (const where of floorWithoutDays(e.versions)) p.push(`versions.${where}：敵對值的下限（hostility_floor）在戰敗事件裡一定要寫 days（持續幾天，到期解除）`)
  if (e.default !== undefined && typeof e.default !== 'boolean') p.push('default 要是 true 或 false')
  if (e.tags !== undefined && !(Array.isArray(e.tags) && e.tags.every(isText))) p.push('tags 要是字串的陣列')
  if (e.fallback !== undefined && !isText(e.fallback)) p.push('fallback 要是戰敗事件的 id')
  if (e.adult !== undefined && typeof e.adult !== 'boolean') p.push('adult 要是 true 或 false')
  if (e.angel !== undefined && typeof e.angel !== 'boolean') p.push('angel 要是 true 或 false')
  if (e.cast !== undefined && !(Array.isArray(e.cast) && e.cast.every(isRec))) p.push('cast 要是登場角色（物件）的陣列')
  if (e.foes !== undefined && !(Array.isArray(e.foes) && e.foes.every(isText))) p.push('foes 要是敵人 id 的陣列（可以是空的）')
  if (e.net !== undefined && typeof e.net !== 'boolean') p.push('net 要是 true 或 false')
  if (e.bridge !== undefined && typeof e.bridge !== 'boolean') p.push('bridge 要是 true 或 false')
  return p
}

// ---- 存檔規則換算出來的上限 ----

/** 戰敗扣錢最多扣多少（COMBAT_SYSTEM 8.3 節第三個設定）：min(floor(身上現金 × 比例), 金額上限)。 */
export function moneyLimit(state: Pick<GameState, 'money' | 'rules'>): number {
  return Math.max(0, Math.min(Math.floor(state.money.cash * state.rules.defeatMoneyLoss), state.rules.defeatMoneyCap ?? Infinity))
}
