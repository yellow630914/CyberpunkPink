// L6 功能 away 的每週結算（FIXER 第 7 節；DOWNTIME 5.1；dev/work/M5-away.md「要做的」3；dev/adr/0020 V44、V45）。
// 結算沒有自己的報告：併在每週帳單那一份——
//   bill.collect  每個派出去的人回一筆收入（名字寫誰去做了什麼）；骰子是固定亂數，同一週問幾次都一樣。
//   bill.settled  同一組骰子再算一次，回變更：每個人拿掉 busy；超過 5 以上的帶回一樣東西；出事的三選一；清掉 out、記進 last。
// 出事的觸發點 away_trouble：bill.settled 只能回變更、不能加觸發點，所以帳單那一份結完之後（report.after）另接一份很短的報告（away.trouble）帶它。
// 人在委託副本裡跨過週一：帳單本來就延後，這裡跟著它，不自己聽 time.passed。

import type { Change, Effect, GameState, Kernel, Report, ReportDraft, TimelineBeat } from '../../core'
import { MINUTES_PER_DAY, clone, effectCtx, toMinutes } from '../../core'
import type { AwayRules, LastRow, OutEntry, Trouble } from './model'
import { LINE_PREFIX, OWNER, TROUBLES, TROUBLE_ACTION, TROUBLE_NAME, TROUBLE_TRIGGER, actorName, awayRules, readAway } from './model'
import { termsOf } from './jobs'
import { payoutOf, rollOf, rngOf } from './roll'
import type { AwayRoll, Payout } from './roll'

const own = (o: object | undefined, key: string): boolean => !!o && Object.hasOwn(o, key)

/** 掛點 bill.collect 回傳的一項（形狀跟 features/bills 的 BillLine 一樣；那邊檢查格式，這裡不 import）。 */
export interface IncomeLine {
  id: string
  owner: string
  name: string
  kind: 'income'
  amount: number
  order: number
  pay: 'cred' | 'cash'
}

interface Settled {
  who: string
  entry: OutEntry
  roll: AwayRoll
  pay: Payout
}

/** 這一週每個派出去的人的結果（照角色 id 排；角色不在了的略過）。 */
function settleAll(k: Kernel, state: GameState, week: number, rules: AwayRules): Settled[] {
  const a = readAway(state)
  return Object.keys(a.out).sort().filter((who) => own(state.actors, who)).map((who) => {
    const entry = a.out[who]!
    const roll = rollOf(k, state, week, who, entry, rules)
    return { who, entry, roll, pay: payoutOf(k, state, who, entry, roll.outcome, termsOf(k, state, who), rules) }
  })
}

const jobText = (e: OutEntry): string => `${e.name}${e.grade > 1 || e.pay > 0 ? `（${e.grade} 級）` : ''}`

/** bill.collect：每個派出去的人一筆收入。 */
export function collectIncome(k: Kernel, state: GameState, week: number): IncomeLine[] {
  const rules = awayRules(k)
  return settleAll(k, state, week, rules).map((s) => ({
    id: `${LINE_PREFIX}${s.who}`, owner: OWNER,
    name: `派工：${actorName(state, s.who)}去${jobText(s.entry)}${s.pay.label ? `（${s.pay.label}）` : ''}`,
    kind: 'income' as const, amount: s.pay.mine, order: rules.order, pay: rules.pool,
  }))
}

// ---- 效果（有人註冊、格式合格才給） ----

/** 把範本裡的 '$who' 換成那個人的 id（遞迴；其餘原樣）。 */
function fill(v: unknown, who: string): unknown {
  if (v === '$who') return who
  if (Array.isArray(v)) return v.map((x) => fill(x, who))
  if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, fill(x, who)]))
  return v
}

const usable = (k: Kernel, state: GameState, fx: Effect, actor: string): boolean => k.effects.has(fx.kind) && k.effects.validate([fx], effectCtx(k, state, { source: 'builtin', actor })).length === 0

/** 給得出東西的：合格，而且真的有變更或一句結果（例：手上沒有中間人的委託時 scout_reveal 什麼都不做，不列進去挑）。 */
function gives(k: Kernel, state: GameState, fx: Effect, actor: string): boolean {
  if (!usable(k, state, fx, actor)) return false
  const res = k.effects.resolve([fx], effectCtx(k, state, { source: 'builtin', actor }))
  return res.errors.length === 0 && (res.changes.length > 0 || res.lines.length > 0)
}

function resolveOne(k: Kernel, state: GameState, fx: Effect, actor: string): { changes: Change[]; line: string } | null {
  const res = k.effects.resolve([fx], effectCtx(k, state, { source: 'builtin', actor }))
  return res.errors.length > 0 ? null : { changes: res.changes, line: res.lines[0] ?? fx.kind }
}

/** 超過 5 以上帶回來的東西：那件事的 brings 裡有人註冊、格式合格的，照固定亂數挑一筆。 */
function bring(k: Kernel, state: GameState, week: number, s: Settled): { changes: Change[]; text: string } | null {
  const pool = (s.entry.brings ?? []).map((e) => fill(e, s.who) as Effect).filter((fx) => gives(k, state, fx, s.who))
  if (pool.length === 0) return null
  const fx = rngOf(state, 'away.brings', week, s.who).pick(pool)
  const r = resolveOne(k, state, fx, s.who)
  return r ? { changes: r.changes, text: r.line } : null
}

/** 出事三選一（V45）：受傷幾天、被捕、對象勢力的敵對值加多少（沒有勢力、沒有這個效果就只剩前兩種）。 */
function trouble(k: Kernel, state: GameState, week: number, s: Settled, rules: AwayRules): { kind: Trouble; changes: Change[] } {
  const hostility: Effect = { kind: 'hostility', key: s.entry.faction ?? '', amount: rules.trouble.hostility }
  const kinds = TROUBLES.filter((t) => t !== 'hostility' || (!!s.entry.faction && rules.trouble.hostility > 0 && usable(k, state, hostility, s.who)))
  const kind = rngOf(state, 'away.trouble', week, s.who).pick(kinds)
  if (kind === 'arrested') return { kind, changes: [{ op: 'actor.condition', id: s.who, condition: 'arrested' }] }
  if (kind === 'injured') {
    const until = toMinutes(state.time) + rules.trouble.injured_days * MINUTES_PER_DAY
    const had = state.actors[s.who]!.conditions.find((c) => c.id === 'injured')
    return { kind, changes: had && (had.until === undefined || had.until >= until) ? [] : [{ op: 'actor.condition', id: s.who, condition: 'injured', until }] }
  }
  return { kind, changes: resolveOne(k, state, hostility, s.who)?.changes ?? [] }
}

/** bill.settled：同一組骰子再算一次，回變更。 */
export function settledChanges(k: Kernel, state: GameState, week: number): Change[] {
  const a = readAway(state)
  if (Object.keys(a.out).length === 0 && Object.keys(a.recalled).length === 0) return []
  const rules = awayRules(k)
  const changes: Change[] = []
  const last: LastRow[] = []
  for (const s of settleAll(k, state, week, rules)) {
    changes.push({ op: 'actor.condition', id: s.who, condition: 'busy', remove: true })
    const row: LastRow = {
      who: s.who, name: actorName(state, s.who), job: s.entry.job, job_name: s.entry.name, week, roll: s.roll.natural, total: s.roll.total, dc: s.roll.dc,
      outcome: s.roll.outcome, money: s.pay.mine, fee: s.pay.fee,
    }
    if (s.roll.outcome === 'great') {
      const b = bring(k, state, week, s)
      if (b) {
        changes.push(...b.changes)
        row.brought = b.text
      }
    }
    if (s.roll.outcome === 'mishap') {
      const t = trouble(k, state, week, s, rules)
      changes.push(...t.changes)
      row.trouble = t.kind
    }
    last.push(row)
  }
  // 角色已經不在的人也要從 out 清掉（沒有變更可以給他）
  changes.push({ op: 'away.settle', week, last })
  return changes
}

// ---- 出事的觸發點 ----

/** 帳單那一份結完之後：這一週有人出事就另接一份很短的報告，帶觸發點 away_trouble（where：who、job、kind）。沒有人出事回傳 null。 */
export function troubleDraft(state: GameState, report: Pick<Report, 'changes' | 'action'>): ReportDraft | null {
  const settle = report.changes.find((c) => c.op === 'away.settle') as ({ op: string; last?: LastRow[] } | undefined)
  const rows = (settle?.last ?? []).filter((r) => r.outcome === 'mishap')
  if (rows.length === 0) return null
  const timeline: TimelineBeat[] = rows.map((r) => ({
    layer: 'meat', actor: r.who, tag: TROUBLE_ACTION,
    text: `${r.name}替你去${r.job_name}，出事了：${r.trouble ? TROUBLE_NAME[r.trouble] : '惹了麻煩'}。`,
    data: { who: r.who, job: r.job, kind: r.trouble ?? null },
  }))
  const text = timeline.map((b) => b.text).join('')
  return {
    kind: 'downtime', action: TROUBLE_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline, changes: [],
    outcome: { result: 'trouble', summary: text }, narration: { results: timeline.map((b) => b.text) },
    triggers: rows.map((r) => ({ point: TROUBLE_TRIGGER, where: { who: r.who, job: r.job, ...(r.trouble ? { kind: r.trouble } : {}) } })),
  }
}
