// L6 功能 guides：指南的內容種類與觸發的比對（0cs-4A；UI 3.6、dev/work/0cs-4-guides.md「二、格式」與「介面（0cs 第 0 波定）」）。
// 這一個檔不碰狀態：格式檢查（guideProblems）、一份報告符不符合一張指南的觸發（triggerHit）、收過的指南怎麼列（guidesView、guideOf）。
// 記在存檔裡的紀錄（收過、看過）在核心的 core/state/guides.ts，這裡只讀它。

import type { Condition, ConditionCtx, ContentEntry, GameState, Kernel, Report } from '../../core'
import { guideLog, isRecord, isSafeInt, tagsAllowed, toMinutes, GUIDE_ID_RE } from '../../core'

export const OWNER = 'guides'
export const KIND = 'guide'

/** UI 3.6 的九類，也是 guidesView 列的順序。 */
export const GUIDE_CATEGORIES = ['basic', 'character', 'commission', 'combat', 'net', 'media', 'daily', 'adult', 'system'] as const
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number]

export const PAGES_MIN = 1
export const PAGES_MAX = 4

/** 一頁：image 是「圖：」那一行（示意圖的說明），text 是兩三句。 */
export interface GuidePage {
  image: string
  text: string
}

/**
 * 變更的比對：只寫 op 的字串，或 { op, 欄位: 值 }（每一個寫了的欄位都要和變更的欄位一樣；寫 null 是「變更沒有這個欄位」）。
 * 例：{ op: 'meter', kind: 'insight' }（體悟的變更）、{ op: 'roster.join', fixed: null }（不是開局固定夥伴的加入）。
 */
export type ChangeMatch = string | ({ op: string } & Record<string, unknown>)

/**
 * 拍子的比對：只寫 tag 的字串，或 { tag, 欄位: 值 }（每一個寫了的欄位都要和拍子 data 的欄位一樣；值寫 null 是「data 沒有這個欄位」）。
 * 例：{ tag: 'battle.start', mode: 'net' }（內海的戰鬥開打）。
 */
export type BeatMatch = string | ({ tag: string } & Record<string, unknown>)

/** 觸發（至少寫一種；寫好幾種是「任一」）。 */
export interface GuideTrigger {
  /** 報告的 action 等於它或以它開頭 */
  action?: string | string[]
  /** true：報告裡有擲骰 */
  check?: true
  /** 報告裡有這個變更 */
  change?: ChangeMatch | ChangeMatch[]
  /** true：報告前後的時段不同 */
  slot?: true
  /** 報告的時間線（戰鬥的拍子也在裡面）有這個 tag 的拍子 */
  beat?: BeatMatch | BeatMatch[]
  /** 條件（核心條件）；每份報告之後檢查 */
  when?: Condition
  /** 介面的鍵：引擎不判斷，介面呼叫 Game.markGuideUi(key) */
  ui?: string | string[]
}

export const TRIGGER_KEYS = ['action', 'check', 'change', 'slot', 'beat', 'when', 'ui'] as const

export interface GuideEntry extends ContentEntry {
  category: GuideCategory
  title: string
  summary: string
  trigger: GuideTrigger
  pages: GuidePage[]
  tags?: string[]
  order?: number
}

export interface GuideView {
  id: string
  category: GuideCategory
  title: string
  summary: string
  pages: GuidePage[]
  seen: boolean
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : [v])
const categoryOk = (v: unknown): v is GuideCategory => (GUIDE_CATEGORIES as readonly unknown[]).includes(v)

// ---- 格式檢查 ----

function changeProblems(v: unknown, at: string): string[] {
  const p: string[] = []
  const list = Array.isArray(v) ? v : [v]
  if (Array.isArray(v) && v.length === 0) return [`${at}：不能是空的陣列`]
  list.forEach((m, i) => {
    const where = Array.isArray(v) ? `${at}[${i}]` : at
    if (isText(m)) return
    if (!isRecord(m) || !isText(m.op)) p.push(`${where}：要是變更的 op（字串），或 { op, 欄位: 值 }`)
  })
  return p
}

function beatProblems(v: unknown, at: string): string[] {
  if (Array.isArray(v) && v.length === 0) return [`${at}：不能是空的陣列`]
  const p: string[] = []
  const list = Array.isArray(v) ? v : [v]
  list.forEach((m, i) => {
    const where = Array.isArray(v) ? `${at}[${i}]` : at
    if (isText(m)) return
    if (!isRecord(m) || !isText(m.tag)) p.push(`${where}：要是拍子的 tag（字串），或 { tag, 欄位: 值 }`)
  })
  return p
}

const textListProblems = (v: unknown, at: string): string[] =>
  Array.isArray(v) ? (v.length > 0 && v.every(isText) ? [] : [`${at}：陣列要有至少一個、而且都是不空的字串`]) : isText(v) ? [] : [`${at}：要是不空的字串，或字串的陣列`]

export function triggerProblems(k: Pick<Kernel, 'conditions'>, t: unknown): string[] {
  if (!isRecord(t)) return ['trigger：要是物件（至少寫 action、check、change、slot、beat、when、ui 其中一種）']
  const p: string[] = []
  for (const key of Object.keys(t)) if (!(TRIGGER_KEYS as readonly string[]).includes(key)) p.push(`trigger.${key}：沒有這個欄位（只有 ${TRIGGER_KEYS.join('、')}）`)
  if (!TRIGGER_KEYS.some((key) => t[key] !== undefined)) p.push('trigger：至少要寫一種觸發（action、check、change、slot、beat、when、ui）')
  if (t.action !== undefined) p.push(...textListProblems(t.action, 'trigger.action'))
  if (t.beat !== undefined) p.push(...beatProblems(t.beat, 'trigger.beat'))
  if (t.ui !== undefined) p.push(...textListProblems(t.ui, 'trigger.ui'))
  if (t.check !== undefined && t.check !== true) p.push('trigger.check：只能寫 true')
  if (t.slot !== undefined && t.slot !== true) p.push('trigger.slot：只能寫 true')
  if (t.change !== undefined) p.push(...changeProblems(t.change, 'trigger.change'))
  if (t.when !== undefined) p.push(...k.conditions.validate(t.when, 'trigger.when'))
  return p
}

export function guideProblems(k: Pick<Kernel, 'conditions'>): (e: Record<string, unknown>) => string[] {
  return (e) => {
    const p: string[] = []
    const known = ['id', 'category', 'title', 'summary', 'trigger', 'pages', 'tags', 'order']
    for (const key of Object.keys(e)) if (!known.includes(key)) p.push(`${key}：沒有這個欄位`)
    if (typeof e.id !== 'string' || !e.id.startsWith('g_') || !GUIDE_ID_RE.test(e.id)) p.push('id 要以 g_ 開頭（小寫英數與底線，例：g_check）')
    if (e.name !== undefined && !isText(e.name)) p.push('name 要是不空的字串（編輯器清單裡看的名字），或不寫')
    if (!categoryOk(e.category)) p.push(`category 要是 ${GUIDE_CATEGORIES.join('、')} 其中一個`)
    if (!isText(e.title)) p.push('title 要是不空的字串（指南的名字）')
    if (!isText(e.summary)) p.push('summary 要是不空的字串（備忘錄列表上的一句說明）')
    if (!Array.isArray(e.pages) || e.pages.length < PAGES_MIN || e.pages.length > PAGES_MAX) p.push(`pages 要是 ${PAGES_MIN}～${PAGES_MAX} 頁的陣列（拿到 ${Array.isArray(e.pages) ? `${e.pages.length} 頁` : '不是陣列'}）`)
    else {
      e.pages.forEach((pg, i) => {
        if (!isRecord(pg)) return void p.push(`pages[${i}]：要是 { image, text }`)
        for (const key of Object.keys(pg)) if (key !== 'image' && key !== 'text') p.push(`pages[${i}].${key}：沒有這個欄位（只有 image、text）`)
        if (!isText(pg.image)) p.push(`pages[${i}].image 要是不空的字串（「圖：」那一行）`)
        if (!isText(pg.text)) p.push(`pages[${i}].text 要是不空的字串（兩三句）`)
      })
    }
    p.push(...triggerProblems(k, e.trigger))
    if (e.tags !== undefined && !(Array.isArray(e.tags) && e.tags.every(isText))) p.push('tags 要是字串的陣列（內容篩選的標籤），或不寫')
    if (e.order !== undefined && !isSafeInt(e.order)) p.push('order 要是整數（同一類裡的順序），或不寫')
    return p
  }
}

// ---- 觸發的比對 ----

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** 一筆變更符不符合一個比對。 */
export function changeMatches(c: { op: string; [f: string]: unknown }, m: ChangeMatch): boolean {
  if (typeof m === 'string') return c.op === m
  if (c.op !== m.op) return false
  return Object.entries(m).every(([key, want]) => key === 'op' || (want === null ? c[key] === undefined : same(c[key], want)))
}

/** 一拍符不符合一個比對（欄位看拍子的 data）。 */
export function beatMatches(b: { tag?: string; data?: Record<string, unknown> }, m: BeatMatch): boolean {
  if (typeof m === 'string') return b.tag === m
  if (b.tag !== m.tag) return false
  return Object.entries(m).every(([key, want]) => key === 'tag' || (want === null ? b.data?.[key] === undefined : same(b.data?.[key], want)))
}

/** 時段的流水號（跨天也不同）：報告前後的流水號不同就是過了時段。 */
const slotNo = (k: Pick<Kernel, 'timeRules'>, t: Report['time']['start']): number => Math.floor((toMinutes(t) - k.timeRules.dawnHour * 60) / 240)

/**
 * 這一份報告有沒有觸發這張指南（ui 與 when 以外的五種；任一）。
 * k 要有 timeRules；報告是剛提交的那一份（guide.mark 自己的報告呼叫的人先擋掉）。
 */
export function reportHits(k: Pick<Kernel, 'timeRules'>, t: GuideTrigger, report: Report): boolean {
  if (t.check === true && report.timeline.some((b) => b.roll !== undefined)) return true
  if (t.action !== undefined && typeof report.action === 'string' && listOf(t.action).some((a) => typeof a === 'string' && report.action!.startsWith(a))) return true
  if (t.change !== undefined && report.changes.some((c) => listOf(t.change).some((m) => changeMatches(c as never, m as ChangeMatch)))) return true
  if (t.slot === true && slotNo(k, report.time.start) !== slotNo(k, report.time.end)) return true
  if (t.beat !== undefined && report.timeline.some((b) => listOf(t.beat).some((m) => beatMatches(b, m as BeatMatch)))) return true
  return false
}

/** when 條件現在成不成立（查不到的條件、丟錯都當不成立：指南是輔助，不可以讓一份報告提交不了）。 */
export function whenHolds(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, when: Condition): boolean {
  try {
    return k.conditions.test(when, { state, stats: k.stats, timeRules: k.timeRules } as ConditionCtx)
  } catch {
    return false
  }
}

/** 這一份報告之後，哪幾張還沒收過、沒被內容篩選關掉的指南觸發了（照內容的順序）。 */
export function triggered(k: Kernel, state: GameState, report: Report): string[] {
  const got = new Set(guideLog(state).got)
  const out: string[] = []
  for (const g of k.content.list<GuideEntry>(KIND)) {
    if (got.has(g.id) || !tagsAllowed(state.rules, g.tags)) continue
    const t = g.trigger
    if (reportHits(k, t, report) || (t.when !== undefined && whenHolds(k, state, t.when))) out.push(g.id)
  }
  return out
}

// ---- 視圖 ----

const byOrder = (a: GuideEntry, b: GuideEntry): number => {
  const oa = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER
  const ob = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER
  return oa - ob || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** 查一張指南的資料；查不到是 null。 */
export function guideOf(k: Pick<Kernel, 'content'>, id: string): GuideEntry | null {
  return k.content.hasKind(KIND) ? (k.content.get<GuideEntry>(KIND, id) ?? null) : null
}

/**
 * 收過的指南照類分組（備忘錄的「指南」分頁）：類照 UI 3.6 的順序，沒有收過的類不列；同一類照 order 再照 id；
 * 內容篩選關掉的標籤不列；存檔裡記著、內容裡已經沒有的 id 略過。
 */
export function guidesView(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'guides' | 'rules'>): Array<{ category: GuideCategory; guides: GuideView[] }> {
  if (!k.content.hasKind(KIND)) return []
  const log = guideLog(state)
  const got = new Set(log.got)
  const rows = k.content.list<GuideEntry>(KIND).filter((g) => got.has(g.id) && tagsAllowed(state.rules, g.tags)).sort(byOrder)
  const out: Array<{ category: GuideCategory; guides: GuideView[] }> = []
  for (const category of GUIDE_CATEGORIES) {
    const guides = rows.filter((g) => g.category === category).map((g): GuideView => ({
      id: g.id, category, title: g.title, summary: g.summary, pages: g.pages.map((p) => ({ image: p.image, text: p.text })), seen: log.seen.includes(g.id),
    }))
    if (guides.length > 0) out.push({ category, guides })
  }
  return out
}
