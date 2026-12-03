// L6 打工的制服（M6-dress；DOWNTIME 4.1c）。job 多一個 uniform：
//   { mode: 'own' | 'issue', require?: wearing 子句（或子句的陣列、{ any }）, items?: [{ item, slot? }], text?: 一句話 }
//   own    自己準備：上班前 require 要成立（條件 wearing），不成立時那一份灰掉，原因是 text 或條件自己的那一句（例：「要穿櫻町系的衣服。」）
//   issue  店裡發：上班那一份報告開頭 dress { id: 'work:<打工>', by: 雇主, until: 'shift', after: 'return', items }，這一班的觸發點 work 帶出來的事件全部走完才換回
// work 不 import gear：只認效果 dress、undress 與條件 wearing 的名字（沒有人登記就當沒有制服這回事）。
//
// 換回的時機（報告 work.shift_end）：事件導演在回合結束（turn.end）才開事件（開的報告帶 launch，整個回合結束之後才一個一個開）。
//   所以 work 在 turn.end 接一份標記報告 work.shift_end（排在導演的後面）；標記報告提交時：這一班到現在的報告裡有人還要開活動（launch）就先等，
//   沒有就當場換回；等的那一種，之後每一份報告提交完，沒有活動進行中、也沒有接著要開的，就換回。
//   （工單寫「沒有事件就在同一份報告的最後換回、相抵不留鎖」：報告的當下不知道導演會不會開事件，所以只有沒人登記事件這一種活動時才相抵；其餘是同一個回合內的第三份報告換回。）

import type { ActorId, Change, Condition, Effect, GameState, Kernel, Report, ReportDraft } from '../../core'
import { clone, effectCtx, isRecord } from '../../core'
import type { JobEntry } from './model'
import { SHIFT_ACTION } from './model'

export const SHIFT_END_ACTION = 'work.shift_end'
export const UNIFORM_OFF_ACTION = 'work.uniform_off'
const EVENT_ACTIVITY = 'event'
const LOCK_PREFIX = 'work:'

export interface UniformDef {
  mode: 'own' | 'issue'
  require?: unknown
  items?: Array<{ item: string; slot?: string }>
  text?: string
}

export const uniformOf = (job: JobEntry): UniformDef | undefined => ((job as unknown as { uniform?: UniformDef }).uniform)

/** 設計書的寫法轉成條件 wearing（工作的 require 與契約的規矩共用同一種寫法）。 */
export function requireCondition(raw: unknown, actor?: ActorId): Condition {
  const withActor = (c: Record<string, unknown>): Record<string, unknown> => (actor !== undefined && c.actor === undefined && c.all === undefined && c.any === undefined ? { ...c, actor } : c)
  if (Array.isArray(raw)) return { kind: 'wearing', all: raw.map((c) => withActor(c as Record<string, unknown>)) }
  const r = raw as Record<string, unknown>
  return { kind: 'wearing', ...withActor(r), ...(Array.isArray(r.all) && actor !== undefined ? { all: (r.all as Array<Record<string, unknown>>).map(withActor) } : {}) } as Condition
}

const hasWearing = (k: Pick<Kernel, 'conditions'>): boolean => k.conditions.kinds().includes('wearing')

/** own 的制服現在不符合：回傳原因（一句話）；符合、不是 own、或沒有人登記 wearing 是 null。 */
export function uniformBlock(k: Kernel, state: GameState, job: JobEntry): string | null {
  const u = uniformOf(job)
  if (!u || u.mode !== 'own' || u.require === undefined || !hasWearing(k)) return null
  const cond = requireCondition(u.require)
  const ctx = { state, actor: state.pc ?? undefined, stats: k.stats, timeRules: k.timeRules }
  if (k.conditions.test(cond, ctx)) return null
  const why = u.text ?? k.conditions.explain(cond, ctx) ?? '要穿著工作的服裝'
  return /[。！？]$/.test(why) ? why : `${why}。`
}

/** issue 的制服：這一班開頭要發的 dress 效果。不是 issue、沒有人登記 dress 就是 null。 */
export function issueEffect(k: Kernel, job: JobEntry): Effect | null {
  const u = uniformOf(job)
  if (!u || u.mode !== 'issue' || !u.items || !k.effects.has('dress')) return null
  return { kind: 'dress', id: `${LOCK_PREFIX}${job.id}`, by: job.employer ?? 'shift', until: 'shift', after: 'return', items: clone(u.items) }
}

/**
 * 上班那一份報告開頭要接的換上制服（變更與句子）。
 * 沒有人登記事件這一種活動（沒有導演就不會有事件接著來）時換上又當場換回，同一份報告裡相抵：什麼都不做。
 */
export function issueDress(k: Kernel, state: GameState, job: JobEntry): { changes: Change[]; lines: string[] } {
  const none = { changes: [] as Change[], lines: [] as string[] }
  const e = issueEffect(k, job)
  if (!e || !k.activity.get(EVENT_ACTIVITY)) return none
  const res = k.effects.resolve([e], effectCtx(k, state, { source: 'builtin' }))
  return res.errors.length > 0 ? none : { changes: res.changes, lines: res.lines.map((l) => l.replace(/。$/, '')) }
}

/** 載入檢查：uniform 的 require 條件格式、issue 的 dress 效果格式（衣物查得到）。 */
export function uniformReady(k: Kernel, job: JobEntry, ctx: Parameters<Kernel['effects']['validate']>[1]): string[] {
  const u = uniformOf(job)
  if (!u) return []
  const at = `job/${job.id}：uniform`
  const p: string[] = []
  if (u.require !== undefined && hasWearing(k)) p.push(...k.conditions.validate(requireCondition(u.require), 'require').map((m) => `${at}.${m}`))
  if (u.mode === 'issue' && k.effects.has('dress')) {
    const e = issueEffect(k, job)
    if (e) p.push(...k.effects.validate([e], ctx, 'items').map((m) => `${at}：${m}`))
  }
  return p
}

// ---- 換回 ----

/** 身上（任何人）還鎖著的、這份制服的鎖：[角色, 鎖的 id]。只讀 ext.gear.locks 的 id（形狀見 gear 的 model；這裡不 import）。 */
function worklocks(state: GameState): Array<[ActorId, string]> {
  const out: Array<[ActorId, string]> = []
  for (const [id, a] of Object.entries(state.actors)) {
    const g = a.ext.gear
    const locks = isRecord(g) && Array.isArray(g.locks) ? g.locks : []
    for (const l of locks) if (isRecord(l) && typeof l.id === 'string' && l.id.startsWith(LOCK_PREFIX)) out.push([id, l.id])
  }
  return out
}

const draftOf = (state: GameState, action: string, changes: Change[], lines: string[], result: string): ReportDraft => ({
  kind: 'downtime', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
  timeline: lines.map((text) => ({ layer: 'meat' as const, ...(state.pc ? { actor: state.pc } : {}), text })),
  changes, outcome: { result, summary: lines.join('') },
})

/** 回合結束：這一回合有上班的報告、而且身上有這份制服的鎖，接一份標記報告（排在導演開的事件後面）。 */
export function shiftEndMarker(state: GameState, reports: readonly Report[]): ReportDraft[] | undefined {
  if (!reports.some((r) => r.action === SHIFT_ACTION)) return undefined
  if (worklocks(state).length === 0) return undefined
  return [draftOf(state, SHIFT_END_ACTION, [], [], 'marker')]
}

/** 每份報告提交之後：該不該換回制服了。 */
export function uniformOff(k: Kernel, state: GameState, report: Report): ReportDraft[] | undefined {
  if (report.action === SHIFT_ACTION || !k.effects.has('undress')) return undefined
  const locks = worklocks(state)
  if (locks.length === 0) return undefined
  // 標記報告之後才算這一班收尾了（上班的那一份與導演開事件之前的報告不動）
  let armed = false
  let from = -1
  for (let i = state.reports.length - 1; i >= 0; i--) {
    const a = state.reports[i]!.action
    if (a === SHIFT_ACTION) {
      from = i
      break
    }
    if (a === SHIFT_END_ACTION) armed = true
  }
  if (!armed) return undefined
  // 標記報告當下：這一班到現在還有報告要開活動（launch）就先等；之後的報告看自己有沒有接著要開的
  const pending = report.action === SHIFT_END_ACTION ? state.reports.slice(Math.max(from, 0)).some((r) => (r.launch?.length ?? 0) > 0) : (report.launch?.length ?? 0) > 0
  if (pending) return undefined
  if (k.activity.active(state).length > 0) return undefined
  const changes: Change[] = []
  const lines: string[] = []
  const ctx = effectCtx(k, state, { source: 'builtin' })
  for (const [actor, id] of locks) {
    const res = k.effects.resolve([{ kind: 'undress', id, actor }], { ...ctx, actor })
    if (res.errors.length > 0) continue
    changes.push(...res.changes)
    lines.push(...res.lines)
  }
  return changes.length > 0 ? [draftOf(state, UNIFORM_OFF_ACTION, changes, lines, 'ok')] : undefined
}
