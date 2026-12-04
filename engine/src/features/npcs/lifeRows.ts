// L6 功能 npcs：NPC 自己的日子的「列」（M6-npc-life；NPC_SYSTEM 9.1、9.2 節；DATA 第 4 節；dev/adr/0021 第六節、W41、W50）。
// 內容種類 npc_life：一列一筆 { id: 'nl_…', who?, p, requires?, tags?, intimate?, cooldown_days?, result }。
//   who         NPC 的 id 清單、或 'runner'／'citizen'／'staff'（或兩種混寫的陣列）；沒寫是「誰」裡的所有人
//   p           每次的機率：0～1 的數字，或 { base, per, step, of }（base 加上「of 的值每 step 點加 per」；of 是 rival_hostility、sink、affinity）
//   requires    條件（格式同事件：一個條件或一串條件；也收 { flags, flags_any, flags_none } 的簡寫）；字串 '$self' 換成那個人的 id
//   tags        內容篩選的題材標籤；有任何一個被玩家關掉，這一列不擲
//   intimate    和別人發展關係的事：受專情的門檻管（同一個人同一次擲最多生效一列）
//   cooldown_days  這個人這一列生效之後，幾天內不再擲
//   result      news（近況的一句話）、feed（貼文，格式照 DATA 第 4 節；who 的 $self 換成那個人）、state（{ name, hours }）、effects（EVENTS 2.4 的封閉清單）、
//               spawn（{ event, p? }：長出一件事件）、flag（只能 nl: 開頭）；另有內建列用的封閉鍵 job、promote、condition、sink、near_sink、implant、leave（行為照 M2）
// 日子的列不寫任務旗標、不動計數器、不推進任務：flag 與 effects 裡的旗標只能 nl: 開頭，effects 不能放 counters、start_quest。
// 內建的列（DEFAULT_LIFE_ROWS）的數字讀規則表 npc_life_rule（內容蓋得掉）；內容的同 id 蓋掉內建的、新的 id 加在後面。

import type { Kernel } from '../../core'
import { blankState, clone, isRecord, isSafeInt } from '../../core'
import type { LifeRoll } from './lifeRules'
import { DEFAULT_LIFE_RULES, lifeRules } from './lifeRules'

export const LIFE_ROW_KIND = 'npc_life'
/** 旗標前綴：日子的列只能記自己「發生過」的旗標，任務不讀（NPC_SYSTEM 9.2 節） */
export const LIFE_FLAG_PREFIX = 'nl:'
/** 專情的門檻預設（9.1 節）：親密度 60 */
export const DEFAULT_INTIMATE_AT = 60
/** 幾天擲一次的範圍（9.1 節；0 是關）、補擲的範圍、專情門檻的範圍 */
export const LIFE_EVERY_RANGE = [1, 14] as const
export const LIFE_CATCHUP_RANGE = [0, 30] as const
export const LIFE_INTIMATE_RANGE = [0, 100] as const

export const WHO_KINDS = ['runner', 'citizen', 'staff'] as const

/** who 比對時看的樣子：id、身分類（NPC 資料的 kind；沒有資料的角色沒有）、是不是行者（資料是 runner，或沒有資料但走路數的角色）。 */
export interface WhoSubject {
  id: string
  kind?: string
  runner: boolean
}

/**
 * who 的哪幾個值對上這個人（照 who 的順序）：寫了這個人的 id，或寫了身分類而他是那一類（runner 看 runner，citizen、staff 看資料的 kind）。
 * 沒寫 who 回空陣列（「所有人」由呼叫端自己判斷）；不是字串的值略過。執行時（life.ts）與世界編輯器的「誰會擲」（reach.ts）共用這一條。
 */
export function whoHits(who: unknown, s: WhoSubject): string[] {
  const list = typeof who === 'string' ? [who] : Array.isArray(who) ? who.filter((w): w is string => typeof w === 'string') : []
  return list.filter((w) => w === s.id || ((WHO_KINDS as readonly string[]).includes(w) && (w === 'runner' ? s.runner : s.kind === w)))
}
/** p 的式子可以看的值：他勢力的對頭的最高敵對值、沉溺、對主角的親密度 */
export const P_SOURCES = ['rival_hostility', 'sink', 'affinity'] as const
export type PSource = (typeof P_SOURCES)[number]
/** 狀況（actor.conditions）：內建列用 */
export const CONDITION_IDS = ['injured', 'arrested', 'debt'] as const
/** effects 裡不能放的種類（日子不動計數器、不推進任務） */
export const BANNED_EFFECTS = ['counters', 'start_quest'] as const

type Range = [number, number]
export type PFormula = { base: number; per: number; step: number; of: PSource }

export interface LifeResult {
  news?: string
  feed?: Array<Record<string, unknown>>
  state?: { name: string; hours: number }
  effects?: Array<Record<string, unknown>>
  spawn?: { event: string; p?: number }
  flag?: string
  /** 內建的封閉鍵 */
  job?: { cash: Range }
  promote?: { p: number; max_tier: number }
  condition?: { id: (typeof CONDITION_IDS)[number]; days?: Range; wealth_max?: number }
  sink?: { min: number; gain: Range; max: number }
  near_sink?: { at: number }
  implant?: { attr_max: number }
  leave?: true
}

export interface LifeRow {
  id: string
  who?: string | string[]
  p: number | PFormula
  requires?: unknown
  tags?: string[]
  intimate?: boolean
  cooldown_days?: number
  result: LifeResult
}

// ---- 內建的列 ----

/** 內建的列（照規則表的數字；9.1 節「擲什麼」裡 M2 做得到的六列，順序就是擲的順序）。被挖走、有了一段關係要名冊的忠誠與傾向的內容，沒有在這裡（見工單回報）。 */
export function defaultRows(L: LifeRoll): LifeRow[] {
  return [
    { id: 'nl_job', who: 'runner', p: L.job.chance, result: { job: { cash: [...L.job.cash] }, promote: { p: L.job.promote_chance, max_tier: L.job.max_tier } } },
    { id: 'nl_injured', p: L.injured.chance, result: { condition: { id: 'injured', days: [...L.injured.days] } } },
    { id: 'nl_arrested', p: { base: L.arrest.base, per: L.arrest.per, step: L.arrest.step, of: 'rival_hostility' }, result: { condition: { id: 'arrested' } } },
    { id: 'nl_debt', p: L.debt.chance, result: { condition: { id: 'debt', wealth_max: L.debt.poor_max } } },
    { id: 'nl_sink', p: L.sink.chance, result: { sink: { min: L.sink.min, gain: [...L.sink.gain], max: L.sink.max }, near_sink: { at: L.sink.edge } } },
    { id: 'nl_implant', p: L.implant.chance, result: { implant: { attr_max: L.implant.attr_max } } },
  ]
}

/** 內建的列（預設的規則數字）。 */
export const DEFAULT_LIFE_ROWS: readonly LifeRow[] = defaultRows(DEFAULT_LIFE_RULES.life)

/** 這一刻有的列：內建的（數字照規則表）加上內容的（同 id 蓋掉內建的，新的接在後面）。回傳複製。 */
export function lifeRowsOf(k: Pick<Kernel, 'content'>): LifeRow[] {
  const rows = defaultRows(lifeRules(k).life)
  if (!k.content.hasKind(LIFE_ROW_KIND)) return rows
  for (const e of k.content.list(LIFE_ROW_KIND) as unknown as LifeRow[]) {
    const i = rows.findIndex((r) => r.id === e.id)
    if (i >= 0) rows[i] = clone(e)
    else rows.push(clone(e))
  }
  return rows
}

// ---- 條件 ----

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const FLAG_KEYS = ['flags', 'flags_any', 'flags_none'] as const
const isFlagNeed = (v: unknown): v is { flags?: string[]; flags_any?: string[]; flags_none?: string[] } =>
  isRecord(v) && typeof v.kind !== 'string' && Object.keys(v).length > 0 && Object.keys(v).every((f) => (FLAG_KEYS as readonly string[]).includes(f))
type Cond = { kind: string; [key: string]: unknown }

/** requires 展開成一串條件（簡寫的 flags／flags_any／flags_none 換成核心的 flag 條件；沒寫是空的）。格式不對的略過（載入時已經擋過）。 */
export function conditionsOf(requires: unknown): Cond[] {
  if (requires === undefined || requires === null) return []
  const list = Array.isArray(requires) ? requires : [requires]
  const out: Cond[] = []
  for (const r of list) {
    if (isFlagNeed(r)) {
      for (const f of r.flags ?? []) out.push({ kind: 'flag', key: f })
      if (r.flags_any && r.flags_any.length > 0) out.push({ kind: 'any', of: r.flags_any.map((f) => ({ kind: 'flag', key: f })) })
      for (const f of r.flags_none ?? []) out.push({ kind: 'not', of: { kind: 'flag', key: f } })
    } else if (isRecord(r) && typeof r.kind === 'string') out.push(r as Cond)
  }
  return out
}

const SELF = '$self'

/** 把 '$self'（整個字串）換成那個人的 id（深層；不改傳進來的）。 */
export function withSelf<T>(v: T, id: string): T {
  if (v === SELF) return id as unknown as T
  if (Array.isArray(v)) return v.map((x) => withSelf(x, id)) as unknown as T
  if (isRecord(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, withSelf(x, id)])) as unknown as T
  return v
}

export const usesSelf = (v: unknown): boolean => JSON.stringify(v ?? null).includes(`"${SELF}"`)

// ---- 格式 ----

const range = (v: unknown, lo: number): v is Range => Array.isArray(v) && v.length === 2 && v.every((n) => isSafeInt(n) && n >= lo) && (v[0] as number) <= (v[1] as number)
const TOP_KEYS = ['id', 'who', 'p', 'requires', 'tags', 'intimate', 'cooldown_days', 'result']
const RESULT_KEYS = ['news', 'feed', 'state', 'effects', 'spawn', 'flag', 'job', 'promote', 'condition', 'sink', 'near_sink', 'implant', 'leave']

function feedProblems(feed: unknown, at: string): string[] {
  if (!Array.isArray(feed)) return [`${at} 要是貼文的陣列`]
  return feed.flatMap((f, i) => {
    const w = `${at}[${i}]`
    if (!isRecord(f)) return [`${w} 要是一則貼文 { who, as, text, delay_hours? }`]
    return [
      ...(isText(f.who) ? [] : [`${w}.who 要是發文的人（角色 id、$self 或 passerby）`]),
      ...(f.as === 'party' || f.as === 'witness' ? [] : [`${w}.as 要是 party 或 witness`]),
      ...(isText(f.text) ? [] : [`${w}.text 要是字串`]),
      ...(f.delay_hours === undefined || (isNum(f.delay_hours) && f.delay_hours >= 0) ? [] : [`${w}.delay_hours 要是 0 以上的數字`]),
    ]
  })
}

function resultProblems(r: unknown): string[] {
  if (!isRecord(r)) return ['result 要是物件']
  const p: string[] = []
  for (const key of Object.keys(r)) {
    if (key === 'counters') p.push('result.counters：日子的列不動計數器、不推進任務')
    else if (!RESULT_KEYS.includes(key)) p.push(`result.${key}：沒有這個欄位（可以寫：${RESULT_KEYS.join('、')}）`)
  }
  if (r.news !== undefined && !(isText(r.news) && r.news.length <= 200)) p.push('result.news 要是 200 字以內的字串')
  if (r.feed !== undefined) p.push(...feedProblems(r.feed, 'result.feed'))
  if (r.state !== undefined) {
    const s = r.state
    if (!isRecord(s) || !isText(s.name) || !(isNum(s.hours) && s.hours > 0)) p.push('result.state 要是 { name, hours }，hours 大於 0')
  }
  if (r.effects !== undefined) {
    if (!Array.isArray(r.effects)) p.push('result.effects 要是效果的陣列')
    else {
      r.effects.forEach((e, i) => {
        const at = `result.effects[${i}]`
        if (!isRecord(e) || !isText(e.kind)) return void p.push(`${at} 要是一個效果 { kind, ... }`)
        if ((BANNED_EFFECTS as readonly string[]).includes(e.kind)) p.push(`${at}：日子的列不動計數器、不推進任務（不能用 ${e.kind}）`)
        if (e.kind === 'flag' && !(isText(e.key) && e.key.startsWith(LIFE_FLAG_PREFIX))) p.push(`${at}：日子的列只能記 ${LIFE_FLAG_PREFIX} 開頭的旗標（任務不讀）`)
      })
    }
  }
  if (r.spawn !== undefined) {
    const s = r.spawn
    if (!isRecord(s) || !isText(s.event) || !(s.p === undefined || (isNum(s.p) && s.p >= 0 && s.p <= 1))) p.push('result.spawn 要是 { event, p? }，p 是 0～1')
  }
  if (r.flag !== undefined && !(isText(r.flag) && r.flag.startsWith(LIFE_FLAG_PREFIX) && r.flag.length > LIFE_FLAG_PREFIX.length)) p.push(`result.flag 要是 ${LIFE_FLAG_PREFIX} 開頭的旗標：日子的列不寫任務旗標`)
  if (r.job !== undefined && !(isRecord(r.job) && range(r.job.cash, 0))) p.push('result.job 要是 { cash: [下限, 上限] }')
  if (r.promote !== undefined) {
    if (!(isRecord(r.promote) && isNum(r.promote.p) && r.promote.p >= 0 && r.promote.p <= 1 && isSafeInt(r.promote.max_tier) && r.promote.max_tier >= 1)) p.push('result.promote 要是 { p: 0～1, max_tier: 1 以上的整數 }')
    if (r.job === undefined) p.push('result.promote 要和 job 一起寫')
  }
  if (r.condition !== undefined) {
    const c = r.condition
    if (!isRecord(c) || !(CONDITION_IDS as readonly unknown[]).includes(c.id)) p.push(`result.condition.id 要是 ${CONDITION_IDS.join('、')}`)
    else {
      if (c.id === 'injured' && !range(c.days, 1)) p.push('result.condition（injured）要寫 days: [下限, 上限]')
      if (c.wealth_max !== undefined && !(isSafeInt(c.wealth_max) && c.wealth_max >= 0)) p.push('result.condition.wealth_max 要是 0 以上的整數')
    }
  }
  if (r.sink !== undefined) {
    const s = r.sink
    if (!(isRecord(s) && isSafeInt(s.min) && s.min >= 0 && range(s.gain, 1) && isSafeInt(s.max) && s.max >= 1)) p.push('result.sink 要是 { min, gain: [下限, 上限], max }')
  }
  if (r.near_sink !== undefined) {
    if (!(isRecord(r.near_sink) && isSafeInt(r.near_sink.at) && r.near_sink.at >= 1)) p.push('result.near_sink 要是 { at }')
    if (r.sink === undefined) p.push('result.near_sink 要和 sink 一起寫')
  }
  if (r.implant !== undefined && !(isRecord(r.implant) && isSafeInt(r.implant.attr_max) && r.implant.attr_max >= 1)) p.push('result.implant 要是 { attr_max }')
  if (r.leave !== undefined && r.leave !== true) p.push('result.leave 只能寫 true')
  return p
}

/** 內容種類 npc_life 的格式檢查（不碰登錄表；條件與效果的引用在 lifeRowCrossProblems）。 */
export function lifeRowProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(e)) {
    if (key === 'counters') p.push('counters：日子的列不動計數器、不推進任務')
    else if (!TOP_KEYS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫：${TOP_KEYS.join('、')}）`)
  }
  if (!(isText(e.id) && e.id.startsWith('nl_'))) p.push('id 要是 nl_ 開頭的字串')
  if (e.who !== undefined) {
    const ok = isText(e.who) || isStrings(e.who)
    if (!ok) p.push(`who 要是 NPC 的 id 清單，或 ${WHO_KINDS.join('、')} 這類的種類`)
  }
  const pv = e.p
  if (isNum(pv)) {
    if (pv < 0 || pv > 1) p.push('p 要是 0～1 的數字，或 { base, per, step, of }')
  } else if (isRecord(pv)) {
    const keys = Object.keys(pv).filter((x) => !['base', 'per', 'step', 'of'].includes(x))
    if (keys.length > 0) p.push(`p.${keys[0]}：沒有這個欄位（base、per、step、of）`)
    if (!(isNum(pv.base) && pv.base >= 0)) p.push('p.base 要是 0 以上的數字')
    if (!(isNum(pv.per) && pv.per >= 0)) p.push('p.per 要是 0 以上的數字')
    if (!(isSafeInt(pv.step) && pv.step >= 1)) p.push('p.step 要是 1 以上的整數')
    if (!(P_SOURCES as readonly unknown[]).includes(pv.of)) p.push(`p.of 要是 ${P_SOURCES.join('、')}`)
  } else p.push('p 要是 0～1 的數字，或 { base, per, step, of }')
  if (e.requires !== undefined) {
    const list = Array.isArray(e.requires) ? e.requires : [e.requires]
    if (!list.every((r) => isFlagNeed(r) ? FLAG_KEYS.every((f) => (r as Record<string, unknown>)[f] === undefined || isStrings((r as Record<string, unknown>)[f])) : isRecord(r) && typeof r.kind === 'string')) p.push('requires 要是條件（{ kind, ... }）、一串條件，或 { flags, flags_any, flags_none }')
  }
  if (e.tags !== undefined && !isStrings(e.tags)) p.push('tags 要是字串的陣列')
  if (e.intimate !== undefined && typeof e.intimate !== 'boolean') p.push('intimate 要是 true 或 false')
  if (e.cooldown_days !== undefined && !(isSafeInt(e.cooldown_days) && e.cooldown_days >= 1)) p.push('cooldown_days 要是 1 以上的整數')
  p.push(...resultProblems(e.result))
  return p
}

/**
 * 載入完之後的跨欄檢查：requires 的條件看得懂、effects 在封閉清單裡（含格式）、有人註冊 feed 時貼文照它的格式、spawn 的事件在有導演時查得到。
 * 字串 $self 的地方（要換成那個人的 id）只查種類，不查引用。
 */
export function lifeRowCrossProblems(k: Pick<Kernel, 'conditions' | 'effects' | 'content'>, rows: readonly LifeRow[]): string[] {
  const p: string[] = []
  const ctx = { state: blankState(0), actor: 'pc', grade: 1, source: 'builtin', clampAsked: true, content: k.content } as unknown as Parameters<Kernel['effects']['validate']>[1]
  for (const row of rows) {
    const at = `npc_life/${row.id}`
    conditionsOf(row.requires).forEach((c, i) => p.push(...k.conditions.validate(c, `${at}.requires[${i}]`)))
    const r = row.result
    if (r.spawn && k.content.hasKind('event') && !k.content.has('event', r.spawn.event)) p.push(`${at}.result.spawn：查不到事件 ${r.spawn.event}`)
    const fx: Array<{ path: string; e: Record<string, unknown> }> = []
    for (const [i, e] of (r.effects ?? []).entries()) fx.push({ path: `${at}.result.effects[${i}]`, e })
    if (k.effects.has('feed')) for (const [i, f] of (r.feed ?? []).entries()) fx.push({ path: `${at}.result.feed[${i}]`, e: { kind: 'feed', ...f } })
    for (const { path, e } of fx) {
      const kind = String(e.kind)
      if (usesSelf(e)) {
        if (!k.effects.has(kind)) p.push(`${path}.kind：${JSON.stringify(kind)} 不在封閉清單裡`)
      } else p.push(...k.effects.validate([e], ctx, path))
    }
  }
  return p
}
