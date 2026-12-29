// L6 功能 leads 的資料與純函式：內容種類 lead、lead_rule 的格式、狀態（state.ext.leads）、規則（內建預設加資料蓋掉）。
// 規格：dev/work/0cs-2-leads.md（「二、格式」「介面（0cs 第 0 波定）」）；SERIES 第 5 節；DATA 1.2.1。
//
// 內容種類 lead（owner leads，不可蓋；一條線索一筆）：
//   { id（l_ 開頭）, name?（編輯器清單用）, hint（≤ 60 字）, kind: event | stash | info, event?（kind event 必填：事件 id）, effects?（stash、info 必填）,
//     where?: { district?, block?, cell?: [x, y] }, truth?, source?, expires?（得知後幾天）, series?, random?, weight?, requires?, on_known?, on_found?, on_expire?, tags? }
//   random: true 進隨機池（要寫 where.district）；沒寫 random 的（含系列的）不佔格；series 與 random 不能同時寫。
// 規則表 lead_rule（owner leads，可蓋，id default）：cells、empty_pct、board_pct、fixer_price、ask_per_day、informant_pct、bridge_pct、expire_note。
// 狀態 state.ext.leads：{ known: { [id]: { at, from } }, done: { [id]: at }, gone: { [id]: at }, asked?: 日, again?: { [id]: 日 } }；線索池不存（pool.ts 是純函式）。

import type { Condition, ContentEntry, Effect, GameState, Kernel } from '../../core'
import { isRecord, isSafeInt } from '../../core'

export const OWNER = 'leads'
export const KIND = 'lead'
export const RULE_KIND = 'lead_rule'
export const EXT = 'leads'

/** 報告的 action */
export const READ_ACTION = 'lead.read'
export const BUY_ACTION = 'lead.buy'
export const KNOWN_ACTION = 'lead.known'
export const EXPIRE_ACTION = 'lead.expire'
export const FOUND_ACTION = 'lead.found'
/** 觸發點：where 帶 lead、district、block */
export const POINT = 'lead'
/** 格子上的用途 id（站在 functions 有 info 的設施上） */
export const BUY_USE = 'lead.buy'
/** 設施種類的 functions 有這個才賣線索 */
export const INFO_FUNCTION = 'info'

export const KINDS = ['event', 'stash', 'info'] as const
export type LeadKind = (typeof KINDS)[number]
export const SOURCES = ['board', 'fixer', 'ask', 'informant', 'bridge', 'scout', 'event'] as const
export type LeadSource = (typeof SOURCES)[number]
export const STATUSES = ['known', 'done', 'gone', 'active'] as const
export type LeadStatus = (typeof STATUSES)[number]

export const HINT_MAX = 60
export const TRUTH_MAX = 200
export const MAX_CELLS = 12

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

// ---- 內容 ----

export interface LeadWhere {
  district?: string
  block?: string
  cell?: [number, number]
}

export interface LeadEntry extends ContentEntry {
  hint: string
  kind: LeadKind
  event?: string
  effects?: Effect[]
  where?: LeadWhere
  truth?: string
  source?: LeadSource
  expires?: number
  series?: string
  random?: boolean
  weight?: number
  requires?: Condition
  on_known?: Effect[]
  on_found?: Effect[]
  on_expire?: Effect[]
  tags?: string[]
}

const WHERE_KEYS = ['district', 'block', 'cell']
const LEAD_KEYS = ['id', 'name', 'hint', 'kind', 'event', 'effects', 'where', 'truth', 'source', 'expires', 'series', 'random', 'weight', 'requires', 'on_known', 'on_found', 'on_expire', 'tags']
const EFFECT_LISTS = ['effects', 'on_known', 'on_found', 'on_expire'] as const

const effectList = (v: unknown): boolean => Array.isArray(v) && v.every((x) => isRecord(x) && isText(x.kind))

/** lead 一筆的格式（欄位、型別、範圍；引用的 id、效果與條件的內容由 refs、ready 查）。 */
export function leadProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(e)) if (!LEAD_KEYS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫：${LEAD_KEYS.filter((x) => x !== 'id').join('、')}）`)
  if (typeof e.id !== 'string' || !e.id.startsWith('l_')) p.push('id 要以 l_ 開頭')
  if (!isText(e.hint)) p.push('hint 要是一句話（得知時玩家看到的）')
  else if ([...e.hint].length > HINT_MAX) p.push(`hint 最多 ${HINT_MAX} 字`)
  if (!(KINDS as readonly unknown[]).includes(e.kind)) p.push(`kind 要是 ${KINDS.join('、')} 其中一個（event 線索事件、stash 藏東西、info 只是知道）`)
  if (e.kind === 'event') {
    if (!isText(e.event)) p.push('event 要是事件的 id（kind 是 event 時必填）')
    if (e.effects !== undefined) p.push('effects 只給 stash 與 info 的線索寫（event 的線索由那件事件自己結算）')
  } else {
    if (e.event !== undefined) p.push('event 只給 kind 是 event 的線索寫')
    if ((e.kind === 'stash' || e.kind === 'info') && !(Array.isArray(e.effects) && e.effects.length > 0)) p.push('effects 要是至少一筆的效果清單（stash 走到時套、info 得知時套）')
  }
  for (const key of EFFECT_LISTS) if (e[key] !== undefined && !effectList(e[key])) p.push(`${key} 要是效果的陣列（每一筆 { kind, … }）`)
  const w = e.where
  if (w !== undefined) {
    if (!isRecord(w)) p.push('where 要是 { district?, block?, cell?: [x, y] }')
    else {
      for (const key of Object.keys(w)) if (!WHERE_KEYS.includes(key)) p.push(`where.${key}：沒有這個欄位（可以寫：${WHERE_KEYS.join('、')}）`)
      if (w.district !== undefined && !isText(w.district)) p.push('where.district 要是區的 id')
      if (w.block !== undefined && !isText(w.block)) p.push('where.block 要是街區的 id')
      if (w.cell !== undefined && !(Array.isArray(w.cell) && w.cell.length === 2 && w.cell.every((n) => isSafeInt(n) && n >= 0))) p.push('where.cell 要是 [x, y]（0 以上的整數）')
    }
  }
  if (e.truth !== undefined && !(isText(e.truth) && [...e.truth].length <= TRUTH_MAX)) p.push(`truth 要是一句話（最多 ${TRUTH_MAX} 字；給系列與檢查工具看的真相，玩家看不到）`)
  if (e.source !== undefined && !(SOURCES as readonly unknown[]).includes(e.source)) p.push(`source 要是 ${SOURCES.join('、')} 其中一個`)
  if (e.expires !== undefined && !(isSafeInt(e.expires) && e.expires >= 1 && e.expires <= 3650)) p.push('expires 要是 1～3650 的整數（得知後幾天過期）')
  if (e.series !== undefined && !isText(e.series)) p.push('series 要是系列的 id')
  if (e.random !== undefined && typeof e.random !== 'boolean') p.push('random 要是 true 或 false')
  if (e.random === true) {
    if (!isRecord(w) || !isText(w.district)) p.push('random 的線索要寫 where.district（進哪一區的池）')
    if (e.series !== undefined) p.push('series 的線索不進隨機池（random 與 series 不能同時寫）')
  }
  if (e.weight !== undefined && !(isNum(e.weight) && e.weight > 0 && e.weight <= 1000)) p.push('weight 要是大於 0、最多 1000 的數字（隨機池的權重，預設 1）')
  if (e.requires !== undefined && !(isRecord(e.requires) && isText(e.requires.kind))) p.push('requires 要是條件（{ kind, … }）')
  if (e.tags !== undefined && !isTextList(e.tags)) p.push('tags 要是題材標籤 id 的陣列')
  return p
}

// ---- 規則 ----

export interface LeadRules {
  /** 每一區每一批的格數 */
  cells: number
  /** 空格的比例（％） */
  empty_pct: number
  /** 沒寫 source 的線索，貼在牆報上（公開）的比例（％） */
  board_pct: number
  /** 中間人一條的價錢 */
  fixer_price: number
  /** 打聽每天幾次（0 是不給線索，1 是一天一次） */
  ask_per_day: number
  /** 線人帶素材時，順便給一條的機率（％） */
  informant_pct: number
  /** 現實戰打贏有橋的人之後，拿到一條的機率（％） */
  bridge_pct: number
  /** 過期時寫不寫一句近況 */
  expire_note: boolean
}

export const DEFAULT_LEAD_RULES: LeadRules = {
  cells: 6, empty_pct: 30, board_pct: 40, fixer_price: 150, ask_per_day: 1, informant_pct: 30, bridge_pct: 20, expire_note: false,
}

const RULE_KEYS = Object.keys(DEFAULT_LEAD_RULES)
const PCT_KEYS = ['empty_pct', 'board_pct', 'informant_pct', 'bridge_pct'] as const

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(e)) if (key !== 'id' && !RULE_KEYS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫：${RULE_KEYS.join('、')}）`)
  if (e.cells !== undefined && !(isSafeInt(e.cells) && e.cells >= 1 && e.cells <= MAX_CELLS)) p.push(`cells 要是 1～${MAX_CELLS} 的整數（每一區每一批幾格）`)
  for (const key of PCT_KEYS) if (e[key] !== undefined && !(isSafeInt(e[key]) && (e[key] as number) >= 0 && (e[key] as number) <= 100)) p.push(`${key} 要是 0～100 的整數（％）`)
  if (e.fixer_price !== undefined && !(isSafeInt(e.fixer_price) && e.fixer_price >= 0)) p.push('fixer_price 要是 0 以上的整數')
  if (e.ask_per_day !== undefined && !(isSafeInt(e.ask_per_day) && e.ask_per_day >= 0 && e.ask_per_day <= 1)) p.push('ask_per_day 要是 0 或 1（打聽每天一次；0 是打聽不給線索）')
  if (e.expire_note !== undefined && typeof e.expire_note !== 'boolean') p.push('expire_note 要是 true 或 false')
  return p
}

/** 現在生效的規則：資料 lead_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function leadRules(k: Pick<Kernel, 'content'>): LeadRules {
  const out: LeadRules = { ...DEFAULT_LEAD_RULES }
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e || ruleProblems(e).length > 0) return out
  if (isSafeInt(e.cells)) out.cells = e.cells
  for (const key of PCT_KEYS) if (isSafeInt(e[key])) out[key] = e[key] as number
  if (isSafeInt(e.fixer_price)) out.fixer_price = e.fixer_price
  if (isSafeInt(e.ask_per_day)) out.ask_per_day = e.ask_per_day
  if (typeof e.expire_note === 'boolean') out.expire_note = e.expire_note
  return out
}

// ---- 讀內容 ----

const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** 格式合格的線索，照 id 排序。 */
export function allLeads(k: Pick<Kernel, 'content'>): LeadEntry[] {
  if (!k.content.hasKind(KIND)) return []
  return k.content.list<LeadEntry>(KIND).filter((e) => leadProblems(e).length === 0).sort(byId)
}

export const leadOf = (k: Pick<Kernel, 'content'>, id: string): LeadEntry | undefined => {
  if (!k.content.hasKind(KIND)) return undefined
  const e = k.content.get<LeadEntry>(KIND, id)
  return e && leadProblems(e).length === 0 ? e : undefined
}

export const districtOf = (e: LeadEntry): string | undefined => (isRecord(e.where) && isText(e.where.district) ? e.where.district : undefined)

// ---- 狀態 ----

export interface LeadsState {
  known: Record<string, { at: number; from: string }>
  done: Record<string, number>
  gone: Record<string, number>
  asked: number | null
  /** 走到過、那件事件還沒答過的（選了「先不要」「做別的」）：上一次是哪一天（日子照作息算）；隔一天走到才再遇到。沒有的時候沒有這個欄位 */
  again?: Record<string, number>
}

export const blankLeads = (): LeadsState => ({ known: {}, done: {}, gone: {}, asked: null })

/** 讀 state.ext.leads：沒有、或形狀不對的部分當成空的（回傳的是複製品）。 */
export function readLeads(state: Pick<GameState, 'ext'>): LeadsState {
  const raw = state.ext?.[EXT]
  const r = isRecord(raw) ? raw : {}
  const out = blankLeads()
  if (isRecord(r.known)) for (const [id, v] of Object.entries(r.known)) if (isRecord(v) && isSafeInt(v.at) && isText(v.from)) out.known[id] = { at: v.at, from: v.from }
  for (const key of ['done', 'gone'] as const) {
    const m = r[key]
    if (isRecord(m)) for (const [id, v] of Object.entries(m)) if (isSafeInt(v)) out[key][id] = v
  }
  if (isSafeInt(r.asked)) out.asked = r.asked
  const again = isRecord(r.again) ? Object.entries(r.again).filter((x): x is [string, number] => isSafeInt(x[1])) : []
  if (again.length > 0) out.again = Object.fromEntries(again)
  return out
}

/** 一條線索退場的時刻（做完或過期；沒有是 null）。 */
export function retiredAt(s: LeadsState, id: string): number | null {
  const d = s.done[id]
  const g = s.gone[id]
  if (d !== undefined && g !== undefined) return Math.min(d, g)
  return d ?? g ?? null
}
