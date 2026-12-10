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
import { busyBy, clone, effectCtx, joinSentences, meterOf, toMinutes } from '../../core'
import type { JobEntry } from './model'
import { SHIFT_ACTION, workRules } from './model'

export const SHIFT_END_ACTION = 'work.shift_end'
export const UNIFORM_OFF_ACTION = 'work.uniform_off'
/** 一起打工的夥伴身上 busy 的 by 與 note（M6-partner-work；別的功能的原因句會引用 note） */
export const PARTNER_BY = 'work'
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

/**
 * own 的制服，夥伴現在不符合：回傳原因（一句話）；符合、不是 own、或沒有人登記 wearing 是 null（M6-partner-work；DOWNTIME 4.1c「帶夥伴一起打工」）。
 * 照 `wearing { actor: 夥伴 }` 問他自己的穿著；他沒有穿著格位時 wearing 不成立，那就帶不了他。
 */
export function partnerUniformBlock(k: Kernel, state: GameState, job: JobEntry, partner: ActorId, name: string): string | null {
  const u = uniformOf(job)
  if (!u || u.mode !== 'own' || u.require === undefined || !hasWearing(k)) return null
  const cond = requireCondition(u.require, partner)
  const ctx = { state, actor: partner, stats: k.stats, timeRules: k.timeRules }
  if (k.conditions.test(cond, ctx)) return null
  const why = (u.text ?? k.conditions.explain(cond, ctx) ?? '要穿著工作的服裝').replace(/[。！？]$/, '')
  return `${name}沒有穿著符合的衣服（${why}）。`
}

/** issue 的制服：這一班開頭要發的 dress 效果。不是 issue、沒有人登記 dress 就是 null。夥伴（M6-partner-work）的鎖 id 多接他的 id，對象是他。 */
export function issueEffect(k: Kernel, job: JobEntry, partner?: ActorId): Effect | null {
  const u = uniformOf(job)
  if (!u || u.mode !== 'issue' || !u.items || !k.effects.has('dress')) return null
  return { kind: 'dress', id: `${LOCK_PREFIX}${job.id}${partner ? `:${partner}` : ''}`, ...(partner ? { actor: partner } : {}), by: job.employer ?? 'shift', until: 'shift', after: 'return', items: clone(u.items) }
}

/**
 * 上班那一份報告開頭要接的換上制服（變更與句子）。
 * 沒有人登記事件這一種活動（沒有導演就不會有事件接著來）時換上又當場換回，同一份報告裡相抵：什麼都不做。
 */
export function issueDress(k: Kernel, state: GameState, job: JobEntry, partner?: ActorId): { changes: Change[]; lines: string[] } {
  const none = { changes: [] as Change[], lines: [] as string[] }
  const e = issueEffect(k, job, partner)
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

/**
 * 身上還鎖著這份制服的角色（任何人）：問 gear 的條件 dress_locked { actor, prefix: 'work:' }，不讀別的功能的存檔（ADR 0021 第十三節「共用的資料慣例」）。
 * 沒有人登記 dress_locked（沒有穿著鎖這個功能）就沒有人。
 */
function lockedActors(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState): ActorId[] {
  if (!k.conditions.kinds().includes('dress_locked')) return []
  return Object.keys(state.actors).filter((actor) => k.conditions.test({ kind: 'dress_locked', actor, prefix: LOCK_PREFIX } as Condition, { state, actor, stats: k.stats, timeRules: k.timeRules }))
}

const draftOf = (state: GameState, action: string, changes: Change[], lines: string[], result: string): ReportDraft => ({
  kind: 'downtime', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
  timeline: lines.map((text) => ({ layer: 'meat' as const, ...(state.pc ? { actor: state.pc } : {}), text })),
  changes, outcome: { result, summary: joinSentences(lines) },
})

/** 回合結束：這一回合有上班的報告、而且身上有這份制服的鎖，接一份標記報告（排在導演開的事件後面）。 */
export function shiftEndMarker(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, reports: readonly Report[]): ReportDraft[] | undefined {
  if (!reports.some((r) => r.action === SHIFT_ACTION)) return undefined
  if (lockedActors(k, state).length === 0) return undefined
  return [draftOf(state, SHIFT_END_ACTION, [], [], 'marker')]
}

/**
 * 夥伴這一班提早走了嗎（M6-partner-work；DOWNTIME 4.1c）：不在名冊上了（離隊）、親密度掉到不同意、或有別的功能放了 busy（有事）。
 * 一起打工自己放的 busy 到下班就過期，看不到；他人在不在身邊不看（下班之後出沒表會把他帶走，那不算提早走）。
 */
export function partnerGone(k: Kernel, state: GameState, id: ActorId): boolean {
  if (!Object.hasOwn(state.actors, id)) return true
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  if (!k.conditions.kinds().includes('in_roster') || !k.conditions.test({ kind: 'in_roster', who: id }, ctx)) return true
  if (k.meters.get('affinity') && meterOf(k, state, 'affinity', id) < workRules(k).partner_affinity) return true
  const busy = busyBy(state, id, toMinutes(state.time))
  return busy !== null && busy.by !== PARTNER_BY
}

/**
 * 每份報告提交之後：該不該換回制服了。
 * 這一班收尾了（標記報告之後、沒有活動也沒有接著要開的）全部換回；沒收尾以前，已經提早走的夥伴（partnerGone）那一道當場換回。
 */
export function uniformOff(k: Kernel, state: GameState, report: Report): ReportDraft[] | undefined {
  if (report.action === SHIFT_ACTION || !k.effects.has('undress')) return undefined
  const locked = lockedActors(k, state)
  if (locked.length === 0) return undefined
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
  // 標記報告當下：這一班到現在還有報告要開活動（launch）就先等；之後的報告看自己有沒有接著要開的
  const pending = report.action === SHIFT_END_ACTION ? state.reports.slice(Math.max(from, 0)).some((r) => (r.launch?.length ?? 0) > 0) : (report.launch?.length ?? 0) > 0
  const ended = armed && !pending && k.activity.active(state).length === 0
  const off = ended ? locked : locked.filter((actor) => actor !== state.pc && partnerGone(k, state, actor))
  if (off.length === 0) return undefined
  const changes: Change[] = []
  const lines: string[] = []
  const ctx = effectCtx(k, state, { source: 'builtin' })
  for (const actor of off) {
    // 這個人身上這份工的制服全部換回（鎖 id 是 work:<打工>[:<夥伴>]，同一個人可能有不只一把）
    const res = k.effects.resolve([{ kind: 'undress', prefix: LOCK_PREFIX, actor }], { ...ctx, actor })
    if (res.errors.length > 0) continue
    changes.push(...res.changes)
    lines.push(...res.lines)
  }
  return changes.length > 0 ? [draftOf(state, UNIFORM_OFF_ACTION, changes, lines, 'ok')] : undefined
}
