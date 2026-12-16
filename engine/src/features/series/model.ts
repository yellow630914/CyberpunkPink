// L6 功能 series 的資料與純函式：內容種類 series 的格式、狀態（state.ext.series）、由任務線推出來的故事系列。
// 規格：dev/work/0cs-3-series.md（「二、格式」「介面（0cs 第 0 波定）」「3A 引擎」）；SERIES 第 1～4 節；DATA 14.1。
//
// 內容種類 series（owner series，不可蓋；一個系列一筆）：
//   { id, name, kind: story | legend | commission_series | life | contract, members: [{ type, id, issuer?, requires?, on_done?, on_fail?, ai_hook? }],
//     sections?: [{ title, members: [id] }], journal?: { title, summary, sections?: [一句] }, visible_when?, done_when?, tags?, bind?: { role } }
//   系列只是分組，不是邏輯（SERIES 第 1 節）：這個功能不讓任何內容出現或消失；成員自己的條件、旗標決定一切。
// 狀態 state.ext.series：{ bound: { 系列: 人物 id }, done: { 委託成員: done | failed }, seen: [事件 id] }，只經由 series.bind、series.done、series.seen 三種變更寫（state.ts）。

import type { Condition, ContentEntry, Effect, GameState, Kernel } from '../../core'
import { isRecord } from '../../core'

export const OWNER = 'series'
export const KIND = 'series'
export const EXT = 'series'

/** 報告的 action：NPC 話題接下一件系列的委託 */
export const TAKE_ACTION = 'series.take'
/** 話題 act 的前綴：`series.take:<系列>:<成員>` */
export const TAKE_ACT = 'series.take'
/** 板子上的 Offer.id 與話題 id 的前綴：`series:<系列>:<成員>` */
export const ID_PREFIX = 'series:'

export const KINDS = ['story', 'legend', 'commission_series', 'life', 'contract'] as const
export type SeriesKind = (typeof KINDS)[number]
export const MEMBER_TYPES = ['quest', 'commission', 'event', 'lead'] as const
export type MemberType = (typeof MEMBER_TYPES)[number]
export const MEMBER_STATUSES = ['active', 'waiting', 'done', 'failed', 'seen', 'known', 'gone'] as const
export type MemberStatus = (typeof MEMBER_STATUSES)[number]
export const SERIES_STATUSES = ['visible', 'done'] as const

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const isCond = (v: unknown): boolean => isRecord(v) && isText(v.kind)
const effectList = (v: unknown): boolean => Array.isArray(v) && v.length > 0 && v.every((x) => isRecord(x) && isText(x.kind))

// ---- 內容 ----

export interface Issuer {
  fixer?: string
  npc?: string
}

export interface Member {
  type: MemberType
  id: string
  issuer?: Issuer
  requires?: Condition
  on_done?: Effect[]
  on_fail?: Effect[]
  /** 只是標記（Agent 模式的 AI 指引在 roadmap，這一版不讀） */
  ai_hook?: string
}

export interface Section {
  title: string
  members: string[]
}

export interface Journal {
  title: string
  summary: string
  sections?: string[]
}

export interface SeriesEntry extends ContentEntry {
  name?: string
  kind: SeriesKind
  members: Member[]
  sections?: Section[]
  journal?: Journal
  visible_when?: Condition
  done_when?: Condition
  tags?: string[]
  bind?: { role: string }
}

const SERIES_KEYS = ['id', 'name', 'kind', 'members', 'sections', 'journal', 'visible_when', 'done_when', 'tags', 'bind']
const MEMBER_KEYS = ['type', 'id', 'issuer', 'requires', 'on_done', 'on_fail', 'ai_hook']
const ROLE = /^[a-z][a-z0-9_]{0,15}$/

function memberProblems(m: unknown, at: string): string[] {
  if (!isRecord(m)) return [`${at} 要是 { type, id, … }`]
  const p: string[] = []
  for (const key of Object.keys(m)) if (!MEMBER_KEYS.includes(key)) p.push(`${at}.${key}：沒有這個欄位（可以寫：${MEMBER_KEYS.join('、')}）`)
  if (!(MEMBER_TYPES as readonly unknown[]).includes(m.type)) p.push(`${at}.type 要是 ${MEMBER_TYPES.join('、')} 其中一個`)
  if (!isText(m.id)) p.push(`${at}.id 要是成員（任務線、委託、事件或線索）的 id`)
  if (m.issuer !== undefined) {
    const i = m.issuer
    if (m.type !== 'commission') p.push(`${at}.issuer 只給委託成員寫`)
    else if (!isRecord(i)) p.push(`${at}.issuer 要是 { fixer } 或 { npc }`)
    else {
      for (const key of Object.keys(i)) if (key !== 'fixer' && key !== 'npc') p.push(`${at}.issuer.${key}：沒有這個欄位（只有 fixer、npc）`)
      const n = ['fixer', 'npc'].filter((key) => i[key] !== undefined)
      if (n.length !== 1) p.push(`${at}.issuer 要寫 fixer（中間人的 id）或 npc（NPC 的 id）其中一個`)
      else if (!isText(i[n[0]!])) p.push(`${at}.issuer.${n[0]} 要是 id`)
    }
  }
  if (m.requires !== undefined && !isCond(m.requires)) p.push(`${at}.requires 要是條件（{ kind, … }）`)
  for (const key of ['on_done', 'on_fail'] as const) {
    if (m[key] === undefined) continue
    if (m.type !== 'commission') p.push(`${at}.${key} 只給委託成員寫（做完、失敗時套的效果）`)
    else if (!effectList(m[key])) p.push(`${at}.${key} 要是至少一筆的效果陣列（每一筆 { kind, … }）`)
  }
  if (m.ai_hook !== undefined && !isText(m.ai_hook)) p.push(`${at}.ai_hook 要是文字（只是標記）`)
  return p
}

/** series 一筆的格式（欄位、型別；引用的 id、效果與條件的內容由 refs、ready 查）。 */
export function seriesProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(e)) if (!SERIES_KEYS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫：${SERIES_KEYS.filter((x) => x !== 'id').join('、')}）`)
  if (!(KINDS as readonly unknown[]).includes(e.kind)) p.push(`kind 要是 ${KINDS.join('、')} 其中一個（story 故事、legend 傳奇、commission_series 委託系列、life 生活、contract 契約）`)
  const ids = new Set<string>()
  if (!Array.isArray(e.members) || e.members.length === 0) p.push('members 要是至少一個成員的陣列')
  else {
    e.members.forEach((m, i) => {
      p.push(...memberProblems(m, `members[${i}]`))
      if (isRecord(m) && isText(m.id)) {
        if (ids.has(m.id)) p.push(`members[${i}].id：${m.id} 重複`)
        ids.add(m.id)
      }
    })
  }
  if (e.sections !== undefined) {
    if (!Array.isArray(e.sections)) p.push('sections 要是 [{ title, members: [成員 id] }]')
    else {
      e.sections.forEach((s, i) => {
        if (!isRecord(s)) return void p.push(`sections[${i}] 要是 { title, members }`)
        for (const key of Object.keys(s)) if (key !== 'title' && key !== 'members') p.push(`sections[${i}].${key}：沒有這個欄位（只有 title、members）`)
        if (!isText(s.title)) p.push(`sections[${i}].title 要是這一段的標題`)
        if (!isTextList(s.members)) p.push(`sections[${i}].members 要是成員 id 的陣列`)
        else for (const id of s.members) if (ids.size > 0 && !ids.has(id)) p.push(`sections[${i}].members：${id} 不是這個系列的成員`)
      })
    }
  }
  if (e.journal !== undefined) {
    const j = e.journal
    if (!isRecord(j)) p.push('journal 要是 { title, summary, sections? }')
    else {
      for (const key of Object.keys(j)) if (!['title', 'summary', 'sections'].includes(key)) p.push(`journal.${key}：沒有這個欄位（只有 title、summary、sections）`)
      if (!isText(j.title)) p.push('journal.title 要是備忘錄的標題')
      if (!isText(j.summary)) p.push('journal.summary 要是備忘錄的一段簡介')
      if (j.sections !== undefined && !isTextList(j.sections)) p.push('journal.sections 要是一句話的陣列（對應 sections，一段一句）')
    }
  }
  for (const key of ['visible_when', 'done_when'] as const) if (e[key] !== undefined && !isCond(e[key])) p.push(`${key} 要是條件（{ kind, … }）`)
  if (e.tags !== undefined && !isTextList(e.tags)) p.push('tags 要是題材標籤 id 的陣列')
  if (e.bind !== undefined) {
    const b = e.bind
    if (!isRecord(b)) p.push('bind 要是 { role }')
    else {
      for (const key of Object.keys(b)) if (key !== 'role') p.push(`bind.${key}：沒有這個欄位（只有 role）`)
      if (!(typeof b.role === 'string' && ROLE.test(b.role))) p.push('bind.role 要是事件裡的角色代號（小寫英數與底線，例：a）')
    }
  }
  return p
}

// ---- 讀內容 ----

const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** 資料寫的系列（格式合格的），照 id 排序。 */
export function dataSeries(k: Pick<Kernel, 'content'>): SeriesEntry[] {
  if (!k.content.hasKind(KIND)) return []
  return k.content.list<SeriesEntry>(KIND).filter((e) => seriesProblems(e).length === 0).sort(byId)
}

interface QuestLike extends ContentEntry {
  title?: string
  summary?: string
  line?: string
}

/** 每條任務線自動是一個故事系列（line 是 legend 的是傳奇）：成員是那條線與 series 等於它的委託；資料裡寫了同 id 的系列以資料為準。 */
function derivedSeries(k: Pick<Kernel, 'content'>, taken: ReadonlySet<string>): SeriesEntry[] {
  if (!k.content.hasKind('quest')) return []
  const commissions = k.content.hasKind('commission') ? k.content.list<ContentEntry & { series?: unknown }>('commission') : []
  const out: SeriesEntry[] = []
  for (const q of k.content.list<QuestLike>('quest')) {
    if (taken.has(q.id)) continue
    const members: Member[] = [{ type: 'quest', id: q.id }]
    for (const c of commissions) if (c.series === q.id) members.push({ type: 'commission', id: c.id })
    out.push({
      id: q.id, name: isText(q.title) ? q.title : q.id, kind: q.line === 'legend' ? 'legend' : 'story', members,
      ...(isText(q.summary) ? { journal: { title: isText(q.title) ? q.title : q.id, summary: q.summary } } : {}),
    })
  }
  return out.sort(byId)
}

/** 全部的系列定義：資料寫的，加上由任務線推出來的 story／legend；同 id 以資料為準。 */
export function seriesDefs(k: Pick<Kernel, 'content'>): SeriesEntry[] {
  const data = dataSeries(k)
  const taken = new Set(data.map((s) => s.id))
  return [...data, ...derivedSeries(k, taken)].sort(byId)
}

export const seriesOf = (k: Pick<Kernel, 'content'>, id: string): SeriesEntry | undefined => seriesDefs(k).find((s) => s.id === id)

/** `series:<系列>:<成員>` 拆開（系列 id 與成員 id 都不含冒號以外的限制：系列 id 取第一個冒號之前，其餘是成員）。不是這個格式是 null。 */
export function parseOfferId(id: unknown): { series: string; member: string } | null {
  if (typeof id !== 'string' || !id.startsWith(ID_PREFIX)) return null
  const rest = id.slice(ID_PREFIX.length)
  const i = rest.indexOf(':')
  return i > 0 && i < rest.length - 1 ? { series: rest.slice(0, i), member: rest.slice(i + 1) } : null
}

export const offerIdOf = (series: string, member: string): string => `${ID_PREFIX}${series}:${member}`

// ---- 狀態 ----

export interface SeriesState {
  bound: Record<string, string>
  done: Record<string, 'done' | 'failed'>
  seen: string[]
}

export const blankSeries = (): SeriesState => ({ bound: {}, done: {}, seen: [] })

/** 讀 state.ext.series：沒有、或形狀不對的部分當成空的（回傳的是複製品）。 */
export function readSeries(state: Pick<GameState, 'ext'>): SeriesState {
  const raw = state.ext?.[EXT]
  const r = isRecord(raw) ? raw : {}
  const out = blankSeries()
  if (isRecord(r.bound)) for (const [id, v] of Object.entries(r.bound)) if (isText(v)) out.bound[id] = v
  if (isRecord(r.done)) for (const [id, v] of Object.entries(r.done)) if (v === 'done' || v === 'failed') out.done[id] = v
  if (Array.isArray(r.seen)) for (const id of r.seen) if (isText(id) && !out.seen.includes(id)) out.seen.push(id)
  return out
}
