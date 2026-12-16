// L6 功能 bodywork 的資料與純函式：規則表（內建的預設加資料蓋掉）、主角身上的記錄怎麼讀、這一個功能共用的名字與句子。
// 規格：CHARACTER 1.4 節；DATA 第 8 節末「身體療程與生殖器手術」；DECISIONS「M7 第四批裁決」Q30～Q38；dev/work/M7-ts-bodywork.md。
//
// 不碰登錄表（登記在 index.ts）。

import type { BodyField, ContentEntry, GameState, Kernel } from '../../core'
import { GENDER_IDS, clone, isBodyField, isRecord, isSafeInt, meterOf, toMinutes } from '../../core'

export const OWNER = 'bodywork'
export const BODYWORK_RULE_KIND = 'bodywork_rule'
export const FACILITY_TYPE_KIND = 'facility_type'
/** 觸發點。 */
export const BODY_CHANGE_POINT = 'body_change'
export const BODYWORK_DAY_POINT = 'bodywork_day'
/** actor.ext 的鍵。 */
export const EXT_KEY = 'bodywork'
/** 狀況（只給描寫用，沒有數值）。 */
export const GROWING = 'bodywork_growing'
export const RECOVERY = 'bodywork_recovery'
/** 報告的 action。 */
export const COURSE_ACTION = 'bodywork.course'
export const GROW_ACTION = 'bodywork.grow'
export const DAY_ACTION = 'bodywork.day'
export const STOP_ACTION = 'bodywork.stop'
export const RECEPTOR_ACTION = 'bodywork.receptor'
export const SURGERY_ACTION = 'bodywork.surgery'
export const MINUTES_PER_DAY = 1440
/** 每日事件一次最多補幾個（同導演的 MAX_CATCH_UP）。 */
export const MAX_DAY_CATCH_UP = 3

export type Pool = 'cred' | 'cash'
/** 夥伴的親密度（npcs 的量表；bodywork 不 import npcs，只經由核心的量表讀）。 */
export const AFFINITY_KIND = 'affinity'

export const POOL_NAME: Record<Pool, string> = { cred: '帳戶', cash: '現金' }

/** 付一筆錢用哪一種：指定的就用指定的（不夠回 null）；沒指定先帳戶、不夠再現金。 */
export function payPool(money: GameState['money'], cost: number, want?: Pool): Pool | null {
  if (cost <= 0) return want ?? 'cred'
  return (want ? [want] : (['cred', 'cash'] as Pool[])).find((p) => money[p] >= cost) ?? null
}

// ---- 規則表 ----

export interface BodyworkRule {
  /** 看好感與敵對值的勢力 */
  faction: string
  favor: { course: number; surgery: number }
  /** 敵對值到這裡一律不接 */
  refuse_hostility: number
  course: {
    max_cells: number
    days_per_step: number
    minutes: number
    price: { graded: number; face_gender: number; shape: number }
    /** 照好感由低到高；取 favor 不超過現在好感的最後一條 */
    discounts: Array<{ favor: number; mult: number }>
  }
  surgery: {
    minutes: number
    price: { add: number; remove: number; swap: number }
    recovery_days: number
    /** 任一個在玩家關掉的內容篩選裡，手術就不提供 */
    requires_tags: string[]
  }
  receptor: { genders: string[]; price: number; minutes: number }
  /** 夥伴（同行或名冊上的人）做療程與手術的「同意」：他對主角的親密度要到門檻（沒寫這一段就用預設） */
  companion: { affinity: { course: number; surgery: number } }
  /** 車庫生技（同人眾的社團；CRAFTING 8.2）：便宜、快、可能變異；只做療程，不驗受體、不看蜜腺的好感（沒寫這一段就用預設） */
  garage: {
    /** 看敵對值的勢力（同人眾） */
    faction: string
    refuse_hostility: number
    /** 價錢是蜜腺價的百分之幾（捨去到整數；不打折） */
    price_pct: number
    days_per_step: number
    minutes: number
    /** 一個療程變異的機率（百分比）：做完時多長（或縮）一級 */
    mutation_pct: number
  }
}

/** CHARACTER 1.4 節的數字（暫定）。沒載入規則表時用它；載入了就整筆照資料。 */
export const DEFAULT_BODYWORK_RULE: BodyworkRule = {
  faction: 'nectar',
  favor: { course: 40, surgery: 80 },
  refuse_hostility: 40,
  course: {
    max_cells: 3, days_per_step: 7, minutes: 240,
    price: { graded: 1200, face_gender: 2400, shape: 1800 },
    discounts: [{ favor: 60, mult: 0.9 }, { favor: 80, mult: 0.85 }],
  },
  surgery: { minutes: 480, price: { add: 12000, remove: 12000, swap: 18000 }, recovery_days: 7, requires_tags: ['intimate_body'] },
  receptor: { genders: ['male'], price: 300, minutes: 60 },
  companion: { affinity: { course: 40, surgery: 60 } },
  garage: { faction: 'doujin', refuse_hostility: 40, price_pct: 40, days_per_step: 3, minutes: 90, mutation_pct: 30 },
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isCount = (v: unknown): v is number => isSafeInt(v) && v >= 0 && v <= 1_000_000_000
const isPositive = (v: unknown): v is number => isSafeInt(v) && v >= 1 && v <= 1_000_000_000
const isPct = (v: unknown): v is number => isSafeInt(v) && v >= 0 && v <= 100

/** 規則表一筆的格式檢查（載入時擋下；每個欄位都要寫）。 */
export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.faction)) p.push('faction 要是勢力的 id（非空文字）')
  if (!isRecord(e.favor)) p.push('favor 要是 { course, surgery }')
  else {
    if (!isPct(e.favor.course)) p.push('favor.course 要是 0～100 的整數')
    if (!isPct(e.favor.surgery)) p.push('favor.surgery 要是 0～100 的整數')
  }
  if (!isPct(e.refuse_hostility)) p.push('refuse_hostility 要是 0～100 的整數')
  const c = e.course
  if (!isRecord(c)) p.push('course 要是 { max_cells, days_per_step, minutes, price, discounts }')
  else {
    if (!(isSafeInt(c.max_cells) && c.max_cells >= 1 && c.max_cells <= 14)) p.push('course.max_cells 要是 1～14 的整數')
    if (!isPositive(c.days_per_step)) p.push('course.days_per_step 要是正整數')
    if (!isPositive(c.minutes)) p.push('course.minutes 要是正整數')
    if (!isRecord(c.price)) p.push('course.price 要是 { graded, face_gender, shape }')
    else for (const key of ['graded', 'face_gender', 'shape']) if (!isCount(c.price[key])) p.push(`course.price.${key} 要是 0 以上的整數`)
    if (!Array.isArray(c.discounts)) p.push('course.discounts 要是 [{ favor, mult }] 的陣列')
    else {
      let last = -1
      c.discounts.forEach((d, i) => {
        if (!isRecord(d) || !isPct(d.favor) || typeof d.mult !== 'number' || !(d.mult > 0 && d.mult <= 1)) p.push(`course.discounts[${i}] 要是 { favor（0～100 的整數）, mult（大於 0、最多 1） }`)
        else {
          if (d.favor < last) p.push(`course.discounts[${i}] 要照 favor 由低到高排`)
          last = d.favor
        }
      })
    }
  }
  const s = e.surgery
  if (!isRecord(s)) p.push('surgery 要是 { minutes, price, recovery_days, requires_tags }')
  else {
    if (!isPositive(s.minutes)) p.push('surgery.minutes 要是正整數')
    if (!isRecord(s.price)) p.push('surgery.price 要是 { add, remove, swap }')
    else for (const key of ['add', 'remove', 'swap']) if (!isCount(s.price[key])) p.push(`surgery.price.${key} 要是 0 以上的整數`)
    if (!isPositive(s.recovery_days)) p.push('surgery.recovery_days 要是正整數')
    if (!(Array.isArray(s.requires_tags) && s.requires_tags.every((t) => typeof t === 'string'))) p.push('surgery.requires_tags 要是字串的陣列')
  }
  const r = e.receptor
  if (!isRecord(r)) p.push('receptor 要是 { genders, price, minutes }')
  else {
    if (!(Array.isArray(r.genders) && r.genders.every((g) => (GENDER_IDS as readonly unknown[]).includes(g)))) p.push(`receptor.genders 要是性別 id（${GENDER_IDS.join('、')}）的陣列`)
    if (!isCount(r.price)) p.push('receptor.price 要是 0 以上的整數')
    if (!isCount(r.minutes)) p.push('receptor.minutes 要是 0 以上的整數')
  }
  if (e.companion !== undefined) {
    const c = e.companion
    if (!isRecord(c) || !isRecord(c.affinity)) p.push('companion 要是 { affinity: { course, surgery } }')
    else for (const key of ['course', 'surgery']) if (!isPct(c.affinity[key])) p.push(`companion.affinity.${key} 要是 0～100 的整數`)
  }
  if (e.garage !== undefined) {
    const g = e.garage
    if (!isRecord(g)) p.push('garage 要是 { faction, refuse_hostility, price_pct, days_per_step, minutes, mutation_pct }')
    else {
      if (!isText(g.faction)) p.push('garage.faction 要是勢力的 id（非空文字）')
      if (!isPct(g.refuse_hostility)) p.push('garage.refuse_hostility 要是 0～100 的整數')
      if (!isPct(g.price_pct)) p.push('garage.price_pct 要是 0～100 的整數')
      if (!isPositive(g.days_per_step)) p.push('garage.days_per_step 要是正整數')
      if (!isPositive(g.minutes)) p.push('garage.minutes 要是正整數')
      if (!isPct(g.mutation_pct)) p.push('garage.mutation_pct 要是 0～100 的整數')
    }
  }
  return p
}

/** 現在生效的規則：有載入規則表就整筆照資料（載入時已檢查過格式），沒有就用內建的預設。 */
export function bodyworkRule(k: Pick<Kernel, 'content'>): BodyworkRule {
  const e = k.content.hasKind(BODYWORK_RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(BODYWORK_RULE_KIND, 'default') : undefined
  if (!e || ruleProblems(e).length > 0) return clone(DEFAULT_BODYWORK_RULE)
  const { id: _id, ...rest } = e
  // 夥伴與車庫兩段是後來加的、選填：沒寫的用預設
  return clone({ companion: DEFAULT_BODYWORK_RULE.companion, garage: DEFAULT_BODYWORK_RULE.garage, ...rest } as unknown as BodyworkRule)
}

/** 勢力的名字（原因句用）：short、name、id 依序。 */
export function factionName(k: Pick<Kernel, 'content'>, id: string): string {
  if (!k.content.hasKind('faction')) return id
  const f = k.content.get<ContentEntry & { short?: unknown; name?: unknown }>('faction', id)
  if (f && isText(f.short)) return f.short
  if (f && isText(f.name)) return f.name
  return id
}

/** 蜜腺（規則表的 faction）對主角的好感與敵對值；沒有登記量表當 0。 */
export function standing(k: Pick<Kernel, 'meters'>, state: GameState, faction: string): { favor: number; hostility: number } {
  const of = (kind: string): number => (k.meters.has(kind) ? meterOf(k, state, kind, faction) : 0)
  return { favor: of('favor'), hostility: of('hostility') }
}

// ---- 主角身上的記錄 ----

export interface CourseCellRec {
  field: BodyField
  /** 開始時存的值（沒存是 null） */
  from: string | null
  to: string
  steps: number
}

export interface CourseRec {
  /** 開始長的時刻（遊戲分鐘） */
  start: number
  cells: CourseCellRec[]
  /** 已經長了幾次 */
  grown: number
  price: number
  /** 每幾天長一級（車庫的比蜜腺快；沒寫就照規則表 course.days_per_step） */
  days?: number
  /** 車庫生技的變異（開始時就擲好；做完的那一次多改這一格）：沒變異就沒有 */
  mutate?: { field: BodyField; to: string }
}

export interface BodyworkExt {
  course?: CourseRec
  receptor?: true
}

/** 這個人（沒寫是主角）的 ext.bodywork；沒有（或壞掉的）是 {}。夥伴的療程也記在他自己的 actor.ext。 */
export function readBodywork(state: Pick<GameState, 'actors' | 'pc'>, who?: string): BodyworkExt {
  const id = who ?? state.pc
  const raw = id ? state.actors[id]?.ext[EXT_KEY] : undefined
  const out: BodyworkExt = {}
  if (!isRecord(raw)) return out
  if (raw.receptor === true) out.receptor = true
  const c = raw.course
  if (isRecord(c) && isSafeInt(c.start) && isSafeInt(c.grown) && c.grown >= 0 && isSafeInt(c.price) && Array.isArray(c.cells)) {
    const cells = c.cells
      .filter((x): x is Record<string, unknown> => isRecord(x) && isBodyField(x.field) && typeof x.to === 'string' && isSafeInt(x.steps) && x.steps >= 0)
      .map((x): CourseCellRec => ({ field: x.field as BodyField, from: typeof x.from === 'string' ? x.from : null, to: x.to as string, steps: x.steps as number }))
    if (cells.length > 0) {
      const m = c.mutate
      out.course = {
        start: c.start, cells, grown: c.grown, price: c.price,
        ...(isSafeInt(c.days) && c.days >= 1 ? { days: c.days } : {}),
        ...(isRecord(m) && isBodyField(m.field) && typeof m.to === 'string' ? { mutate: { field: m.field as BodyField, to: m.to } } : {}),
      }
    }
  }
  return out
}

/** 寫回 ext.bodywork 的變更；全空就整個拿掉。 */
export function writeBodywork(state: Pick<GameState, 'pc'>, ext: BodyworkExt, who?: string): { op: 'actor.ext'; id: string; key: string; value: unknown } {
  const empty = ext.course === undefined && ext.receptor === undefined
  return { op: 'actor.ext', id: who ?? state.pc ?? '', key: EXT_KEY, value: empty ? null : clone(ext) }
}

/** 這個療程每幾天長一級：車庫的療程自己記了天數，其餘照規則表。 */
export const stepDays = (rule: BodyworkRule, course: CourseRec): number => course.days ?? rule.course.days_per_step

/** 對象是不是主角自己（沒指定就是）。 */
export const isSelf = (state: Pick<GameState, 'pc'>, who?: string): boolean => who === undefined || who === state.pc

/** 對象的名字（原因句與報告用）。 */
export const nameOf = (state: Pick<GameState, 'actors'>, who: string): string => state.actors[who]?.name ?? who

/** 一個療程總共要長幾次：最多的那一格的級數（至少 1）。 */
export const totalOf = (course: CourseRec): number => Math.max(1, ...course.cells.map((c) => c.steps))

export const nowOf = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)

/** 時間的白話：整小時寫「4 小時」，其餘寫分鐘。 */
export const stayText = (minutes: number): string => (minutes % 60 === 0 ? `${minutes / 60} 小時` : `${minutes} 分鐘`)
