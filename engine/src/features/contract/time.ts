// L6 功能 contract 隨時間與別的報告發生的事（dev/work/M4-contract.md 第 2、6、7、8、9 點；EVENTS 4.5 節；DOWNTIME 4.2 節；dev/adr/0019 P27～P30）。
//   time.passed     這一刻（或這份報告開始的那一刻：結束活動的同一份報告推進的時間也算）玩家處在任何活動裡（委託副本、潛入、簾後館的一趟與網內的行程、拍賣、成人場景、事件……人走不開）：每一條還沒了結的指令的期限往後挪經過的時間（報告 contract.pause）；沒在活動裡才計時：
//                   期滿 → 解約（contract.end）；強制的過了期限 → overdue、滿意 −10、抽一種處置（鎖義體、感載、報位置），沒有效果可用的那一種不抽；
//                   送達或作廢的過了期限 → 作廢、滿意 −5（contract.overdue）；
//                   每天 08:00：每週回報那一天排一條 report（不擲）、佇列不到 queue_max 就擲要不要下指令、下哪一種（contract.order）；
//                   債務契約每 30 天加一期月息（contract.pay）；
//                   每天 05:00：有宵禁就查人在不在住處（條件 at_home；沒有人註冊就不查），不在記一次違規（contract.rule）。
//                   觸發點（M7-engine-H BN16，where 都帶持約人 holderWhere）：逾期與作廢帶 overdue（where.penalty：lock／load／expose／none／lapsed）；
//                   宵禁違反帶 rule { rule: curfew, at: broken }；宵禁前一小時人不在住處、不在活動裡，接一份提醒（contract.warn，不扣滿意）帶 rule { rule: curfew, at: warn }；
//                   每天 08:00 身上的穿著不合規矩的要求（wearing），接一份提醒（contract.warn）帶 rule { rule: dress, at: warn }。提醒只看最近的一次（跨很多天不補）。
//   report.before   指令裡有照做中或被強制的工作，而且這份報告是打工結算（action 以 work. 開頭、一班）：這一班在期限內打完就自動照做（那一條工作 done：滿意 +5、照做次數 +1，
//                   每 docility_every 次馴化 +1），往上的錢 (1 − income_keep) 改成不給（抽成只算這一班；之後的班照拿），債務契約把那些記成還債；債還完就解約。
//                   結果的那一句話走掛點的 { changes, lines }（核心接到報告的結果與摘要，掛點不自己改草稿）。
//   report.after    把記著的通知（簽下、解約、事件塞進來的指令）寫成報告（contract.sign、contract.end、contract.order）；
//                   一份讓主角走進禁區的報告之後接一份違規（contract.rule、滿意 −5；帶觸發點 rule { rule: zone, at: broken, zone }）。
// 骰子一律 deriveRng（用途帶時間或 id）；一次跨很多天，每一種最多補最近三次。

import type { ActorId, Change, Effect, GameState, GameTime, Kernel, Report, ReportBeforeAnswer, ReportDraft } from '../../core'
import { MINUTES_PER_DAY, clone, compareNatural, crossings, dailyCrossings, deriveRng, toMinutes, weekdayOf } from '../../core'
import { draftOf } from './draft'
import type { Contract, ContractExt, Order } from './model'
import {
  DEBT_PERIOD_DAYS, END_ACTION, HOLD_ACTION, RELEASE_ACTION, LOAD_CAP_STAT, METER_KEY, ORDER_ACTION, ORDER_NAME, OVERDUE_ACTION, OVERDUE_POINT, PAUSE_ACTION, PAY_ACTION, RULE_ACTION, RULE_POINT,
  SATISFACTION, SIGN_ACTION, WARN_ACTION, activeCount, contractOf, contractRules, curfewMinute, dailyChance, extAfter, extChange, extOf, isActive, kindWeights, meterNow, nowOf, pcOf, scopeData,
  trimRecords,
} from './model'
import { holderWhere } from './bind'
import { ruleWearingMet } from './dress'
import { builtinFx, completePlan, endPlan, makeOrder, orderText } from './plans'
import { holderDrafts, releasedTrigger } from './held'

/** 一次跨過很多天，每一種最多補最近幾次。 */
const MAX_CATCH_UP = 3
const CURFEW_RULE = { every: 1440, offset: 5 * 60 }

/** 玩家現在處在任何一段活動裡（委託副本、潛入、簾後館的一趟、網內的行程、拍賣、成人場景、事件……）：人走不開，指令的期限暫停（使用者 2026-11-26 裁決 2）。 */
const inActivity = (k: Kernel, state: GameState): boolean => k.activity.active(state).length > 0

// ---- 逾期的處置 ----

export type OverdueId = 'lock' | 'load' | 'expose'

export interface OverdueOption {
  id: OverdueId
  name: string
  weight: number
  /** 現在查得到效果、驗得過 */
  available: boolean
  effects: Effect[]
  changes: Change[]
  lines: string[]
  text: string
}

/** 三種處置現在各自能不能用（鎖義體要有 cyber_lock、感載要有橋、報位置要持約人有勢力；效果查不到或驗不過的不算）。 */
export function overdueOptions(k: Kernel, state: GameState, pc: ActorId, c: Contract): OverdueOption[] {
  const r = contractRules(k).overdue
  const a = state.actors[pc]
  const cap = k.stats.hasStat(LOAD_CAP_STAT) ? k.stats.stat(state, pc, LOAD_CAP_STAT) : 20
  const loadAmount = a ? Math.ceil(cap * r.load.share) - a.load : 0
  const specs: Array<{ id: OverdueId; name: string; weight: number; ok: boolean; effects: Effect[]; text: string }> = [
    { id: 'lock', name: '鎖住一件義體', weight: r.lock.weight, ok: true, effects: [{ kind: 'cyber_lock', on: true, hours: r.lock.hours, why: 'contract' }], text: '橋自己動手，鎖住了你身上的一件義體。' },
    { id: 'load', name: '一陣感載', weight: r.load.weight, ok: !!a && a.ext.bridge !== null && loadAmount > 0, effects: [{ kind: 'load', amount: loadAmount }], text: '橋猛地一拉，你的感載一下子衝了上去。' },
    {
      id: 'expose', name: '把位置報出去', weight: r.expose.weight, ok: c.holder.faction !== undefined,
      effects: c.holder.faction !== undefined ? [{ kind: 'hostility', key: c.holder.faction, amount: r.expose.hostility }] : [], text: `橋把你的位置報給了${c.holder.name}，那邊的人開始盯著你。`,
    },
  ]
  return specs.map((s) => {
    const fx = s.ok && s.weight > 0 ? builtinFx(k, state, pc, s.effects) : { ok: false, changes: [] as Change[], lines: [] as string[] }
    return { id: s.id, name: s.name, weight: s.weight, available: fx.ok, effects: s.effects, changes: fx.changes, lines: fx.lines, text: s.text }
  })
}

/** 一條強制的指令過了期限：橋自己動手。回傳這一份報告的草稿（已經照 sim 的狀態算好）。 */
function overdueDraft(k: Kernel, sim: GameState, pc: ActorId, orderId: string): ReportDraft | null {
  const ext = extOf(sim)
  const c = ext.mine
  const o = c?.queue.find((x) => x.id === orderId)
  if (!c || !o) return null
  const rules = contractRules(k)
  const forced = o.state === 'forced'
  o.state = 'overdue'
  o.closed = nowOf(sim)
  if (!forced) o.lapsed = true
  trimRecords(c, rules.keep_records)
  const satisfaction: Change = { op: 'meter', kind: SATISFACTION, key: METER_KEY, delta: forced ? rules.satisfaction.overdue : rules.satisfaction.expire }
  const name = ORDER_NAME[o.kind]
  // 報告帶這一條的編號與種類（畫面不用比對正文）；了結的這一條也記著處置（OrderView.outcome）
  const data = { order: o.id, kind: o.kind }
  // 觸發點 overdue（M7-engine-H BN16）：處置由引擎套完，事件只接敘事與選項
  const trigger = (penalty: string): NonNullable<ReportDraft['triggers']> => [{ point: OVERDUE_POINT, where: { penalty, order: o.kind, ...holderWhere(k, sim, c) } }]
  if (!forced) {
    const text = `${c.holder.name}交代的${name}過了期限，沒有人理它，指令作廢了，${c.holder.name}的滿意掉了一點。`
    o.outcome = { result: 'lapsed', text }
    return draftOf(sim, 'downtime', OVERDUE_ACTION, [extChange(ext), satisfaction], [text], 'lapsed', { data, triggers: trigger('lapsed') })
  }
  const avail = overdueOptions(k, sim, pc, c).filter((x) => x.available)
  const lines = [`${c.holder.name}交代的${name}過了期限，你還是沒有做，滿意掉了一大截。`]
  let result = 'overdue'
  let penalty = 'none'
  const extra: Change[] = []
  if (avail.length > 0) {
    const pick = deriveRng(sim.rng, `${OVERDUE_ACTION}/${o.id}`).weighted(avail, (x) => x.weight)
    extra.push({ op: 'rng', advance: 1 }, ...pick.changes)
    lines.push(pick.text)
    result = `overdue_${pick.id}`
    penalty = pick.id
  }
  o.outcome = { result, text: lines.join('') }
  return draftOf(sim, 'downtime', OVERDUE_ACTION, [extChange(ext), satisfaction, ...extra], lines, result, { data: { ...data, penalty: result }, triggers: trigger(penalty) })
}

// ---- time.passed ----

/** 沒事回 []。每一份草稿都接在前一份之後（sim 是一路套下去的複製）。 */
export function timeDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime, before?: GameState): ReportDraft[] {
  const pc = pcOf(state)
  if (!pc || (!contractOf(state) && Object.keys(extOf(state).held).length === 0)) return []
  const sim = clone(state)
  const out: ReportDraft[] = []
  const emit = (d: ReportDraft): void => {
    out.push(d)
    k.changes.applyAll(sim, d.changes)
  }
  // 兩個方向共用一份 ext：先做主角是契約人的（有契約才做），再做主角是持約人的（M4-contract-holder）
  if (contractOf(sim)) mineDrafts(k, sim, emit, pc, from, to, before)
  holderDrafts(k, sim, emit, from, to)
  return out
}

/** 主角是契約人那一面隨時間發生的事。 */
function mineDrafts(k: Kernel, sim: GameState, emit: (d: ReportDraft) => void, pc: ActorId, from: GameTime, to: GameTime, before?: GameState): void {
  const state = sim
  const nowTo = toMinutes(to)
  const span = nowTo - toMinutes(from)
  // 這段時間開始的那一刻在活動裡也算：結束活動的同一份報告（拍賣離場、成人場景結算……）推進的時間是在活動裡過的（B040）
  const paused = inActivity(k, state) || (before !== undefined && inActivity(k, before))
  const rules = contractRules(k)

  // 活動裡不計時：期限往後挪經過的時間
  if (paused && span > 0 && extOf(sim).mine!.queue.some(isActive)) {
    const ext = extOf(sim)
    for (const o of ext.mine!.queue) {
      if (!isActive(o)) continue
      o.deadline += span
      // 走到之後一路在活動裡過掉的時間（指令的事件、它帶出的戰鬥與場景）：記在這一條上，做完時不再多算；中間在活動外過了時間就接不上，不再記
      if (o.arrived_at !== undefined && toMinutes(from) === o.arrived_at + (o.spent ?? 0)) o.spent = (o.spent ?? 0) + span
    }
    emit(draftOf(sim, 'system', PAUSE_ACTION, [extChange(ext)], [], 'paused'))
  }

  // 期滿
  const c0 = contractOf(sim)
  if (c0?.until !== undefined && nowTo >= c0.until) {
    const end = endPlan(sim, pc, 'expired', { silent: true })!
    emit(draftOf(sim, 'downtime', END_ACTION, end.changes, [end.text], 'expired'))
    return
  }

  // 逾期（活動裡不計）
  if (!paused) {
    const due = contractOf(sim)!.queue.filter((o) => isActive(o) && o.deadline <= nowTo).sort((a, b) => a.deadline - b.deadline || compareNatural(a.id, b.id))
    for (const o of due) {
      const d = overdueDraft(k, sim, pc, o.id)
      if (d) emit(d)
    }
  }

  // 每天 08:00：每週回報、擲要不要下指令
  for (const t of dailyCrossings(from, to).slice(-MAX_CATCH_UP)) {
    const tm = toMinutes(t)
    const credit = paused ? nowTo - tm : 0
    const live = (o: Order): boolean => o.deadline + credit > nowTo
    // 每週回報：那一天自動排一條，不擲、不佔機率
    let c = contractOf(sim)
    if (c && c.report_weekday !== undefined && weekdayOf(t, k.timeRules) === c.report_weekday && !c.queue.some((o) => isActive(o) && o.kind === 'report')) {
      const ext = extOf(sim)
      const order = makeOrder(k, sim, ext, { kind: 'report', now: tm })
      order.deadline += credit
      if (live(order)) {
        ext.mine!.queue.push(order)
        emit(draftOf(sim, 'downtime', ORDER_ACTION, [extChange(ext)], [orderText(ext.mine!, order, k)], 'weekly'))
      }
    }
    c = contractOf(sim)
    if (!c || activeCount(c) >= scopeData(k).queue_max) continue
    const rng = deriveRng(sim.rng, `contract/roll/${tm}`)
    if (!(rng.next() < dailyChance(k, c, meterNow(k, sim)))) continue
    const kinds = kindWeights(k, sim, c)
    if (kinds.length === 0) continue
    const kind = rng.weighted(kinds, (x) => x[1])[0]
    const ext = extOf(sim)
    const order = makeOrder(k, sim, ext, { kind, now: tm })
    order.deadline += credit
    if (!live(order)) continue
    ext.mine!.queue.push(order)
    emit(draftOf(sim, 'downtime', ORDER_ACTION, [extChange(ext)], [orderText(ext.mine!, order, k)], 'sent'))
  }

  // 債務的月息
  const c2 = contractOf(sim)
  if (c2 && c2.type === 'debt' && c2.interest_at !== undefined && (c2.debt ?? 0) > 0 && nowTo >= c2.interest_at && rules.debt_monthly > 0) {
    const period = DEBT_PERIOD_DAYS * MINUTES_PER_DAY
    const n = Math.min(12, Math.floor((nowTo - c2.interest_at) / period) + 1)
    const ext = extOf(sim)
    for (let i = 0; i < n; i++) ext.mine!.debt = ext.mine!.debt! + Math.round(ext.mine!.debt! * rules.debt_monthly)
    ext.mine!.interest_at = c2.interest_at + Math.floor((nowTo - c2.interest_at) / period + 1) * period
    emit(draftOf(sim, 'downtime', PAY_ACTION, [extChange(ext)], [`你欠${c2.holder.name}的債又滾了一期月息。`], 'interest'))
  }

  // 宵禁：每天 05:00 查人在不在住處
  const cur = contractOf(sim)
  const atHome = (): boolean => k.conditions.test({ kind: 'at_home' }, { state: sim, actor: pc, stats: k.stats, timeRules: k.timeRules })
  const homeKnown = k.conditions.kinds().includes('at_home')
  if (cur?.rules.some((r) => r.kind === 'curfew') && homeKnown) {
    for (const _t of crossings(from, to, CURFEW_RULE).slice(-MAX_CATCH_UP)) {
      void _t
      if (atHome()) continue
      emit(draftOf(sim, 'downtime', RULE_ACTION, [{ op: 'meter', kind: SATISFACTION, key: METER_KEY, delta: rules.satisfaction.rule }], [`${cur.holder.name}設的宵禁到了，你不在住處，橋把這一次記了下來。`], 'curfew', {
        triggers: [{ point: RULE_POINT, where: { rule: 'curfew', at: 'broken', ...holderWhere(k, sim, cur) } }],
      }))
    }
  }

  // 規矩快到了的提醒（M7-engine-H BN16）：不扣滿意，只發觸發點 rule { at: warn }；活動裡不提醒；只看最近的一次
  const warnC = contractOf(sim)
  if (!warnC || paused) return
  const curfew = warnC.rules.find((r) => r.kind === 'curfew')
  if (curfew && homeKnown) {
    const offset = (curfewMinute(curfew) - 60 + MINUTES_PER_DAY) % MINUTES_PER_DAY
    const last = crossings(from, to, { every: MINUTES_PER_DAY, offset }).slice(-1)[0]
    // 跨過了提醒的時間、但現在還沒到宵禁（再過一小時之內）才提醒
    if (last && nowTo - toMinutes(last) < 60 && !atHome()) {
      emit(draftOf(sim, 'downtime', WARN_ACTION, [], [`${warnC.holder.name}設的宵禁再一個小時就到了，你還不在住處。`], 'curfew', {
        triggers: [{ point: RULE_POINT, where: { rule: 'curfew', at: 'warn', ...holderWhere(k, sim, warnC) } }],
      }))
    }
  }
  const unmet = warnC.rules.find((r) => r.kind === 'dress' && r.wearing !== undefined && !ruleWearingMet(k, sim, r, pc))
  const morning = unmet ? dailyCrossings(from, to).slice(-1)[0] : undefined
  if (unmet && morning && morning.day === to.day) {
    emit(draftOf(sim, 'downtime', WARN_ACTION, [], [`${warnC.holder.name}規定的穿著，你今天身上的不合。`], 'dress', {
      triggers: [{ point: RULE_POINT, where: { rule: 'dress', at: 'warn', ...holderWhere(k, sim, warnC) } }],
    }))
  }
}

// ---- report.before：收入歸屬 ----

/** 這份報告是打工的結算：action 以 work. 開頭（features/work 的是 work.shift；升職 work.promote 不算）。 */
export const isWorkSettle = (draft: Pick<ReportDraft, 'action'>): boolean => typeof draft.action === 'string' && draft.action.startsWith('work.') && draft.action !== 'work.promote'

/** 這份報告自己讓時間走了幾分鐘（一班的時間）。 */
const spanOf = (draft: Pick<ReportDraft, 'changes'>): number => draft.changes.reduce((s, c) => (c.op === 'time' && typeof c.minutes === 'number' ? s + c.minutes : s), 0)

/**
 * 打一班（使用者 2026-11-26 裁決 3）：期限內打完一班就自動照做那一條工作（滿意 +5、照做次數 +1，每 docility_every 次馴化 +1）；抽成只算這一班（往上的錢 (1 − income_keep) 歸持約人，
 * 債務契約記成還債）；之後的班照拿。指令的期限在這一班結束之前就過了（或這一班打完之後才過）的不算：不抽成、不自動照做，留給逾期去處理。
 * 同時有好幾條工作時，一班只收期限最近的那一條。結果的句子回傳 lines，不自己改草稿。
 */
export function incomeBefore(k: Kernel, state: GameState, draft: ReportDraft): ReportBeforeAnswer | undefined {
  if (!isWorkSettle(draft)) return undefined
  const pc = pcOf(state)
  const ext: ContractExt = extAfter(state, draft.changes)
  const c = ext.mine
  if (!pc || !c) return undefined
  const end = nowOf(state) + spanOf(draft)
  const order = c.queue
    .filter((o) => o.kind === 'work' && (o.state === 'doing' || o.state === 'forced') && o.deadline >= end)
    .sort((a, b) => a.deadline - b.deadline || compareNatural(a.id, b.id))[0]
  if (!order) return undefined
  const keep = contractRules(k).income_keep
  const cuts: Change[] = []
  let taken = 0
  let paid = 0
  for (const ch of draft.changes) {
    if ((ch.op !== 'cash' && ch.op !== 'cred') || typeof ch.delta !== 'number' || ch.delta <= 0) continue
    paid += ch.delta
    const cut = Math.floor(ch.delta * (1 - keep) + 1e-9)
    if (cut <= 0) continue
    taken += cut
    cuts.push({ op: ch.op, delta: -cut })
  }
  // 沒有錢進帳的報告不是打完一班：不動
  if (paid <= 0) return undefined
  const lines: string[] = []
  if (taken > 0) {
    if (c.type === 'debt') {
      c.debt = Math.max(0, (c.debt ?? 0) - taken)
      lines.push('工作的收入大部分直接抵了債，只有一點零用錢到了你手上。')
    } else lines.push('工作的收入大部分歸了持約人，你只拿到一點零頭。')
  }
  // 債還完：解約（沒有契約了，也就沒有指令要收）
  if (c.type === 'debt' && c.debt === 0 && taken > 0) return { changes: [...cuts, ...endPlan(state, pc, 'paid_off', { base: ext })!.changes], lines }
  // 這一班就是照做：收成 done（滿意、照做次數、馴化）
  const done = completePlan(k, state, pc, order.id, ext)!
  lines.push(`這一班在期限之內打完了，算你照做了${c.holder.name}交代的這一條工作。`, ...done.lines)
  return { changes: [...cuts, ...done.changes], lines }
}

// ---- report.after：通知與禁區 ----

const NOTE_ACTION = { sign: SIGN_ACTION, order: ORDER_ACTION, end: END_ACTION, hold: HOLD_ACTION, release: RELEASE_ACTION } as const
const NOTE_RESULT = { sign: 'signed', order: 'sent', end: 'ended', hold: 'held', release: 'released' } as const

export function afterDrafts(k: Kernel, state: GameState, report: Report): ReportDraft[] {
  if (report.rewind || report.retracted) return []
  const pc = pcOf(state)
  if (!pc) return []
  const out: ReportDraft[] = []
  const ext = extOf(state)
  // 記著的通知：第一份把全部清掉（接著提交的每一份報告又會問一次這個掛鉤，不能留著重發）
  ext.notes.forEach((n, i) => {
    const triggers = n.kind === 'release' && !n.stay && n.npc ? releasedTrigger(n.npc, n.relation ?? 'formal') : undefined
    out.push(draftOf(state, 'downtime', NOTE_ACTION[n.kind], i === 0 ? [extChange({ ...ext, notes: [] })] : [], [n.text], n.result ?? NOTE_RESULT[n.kind], triggers ? { triggers } : {}))
  })
  // 走進禁區
  const c = ext.mine
  if (c && !(ext.notes.some((n) => n.kind === 'end'))) {
    const zones = c.rules.filter((r) => r.kind === 'zone' && typeof r.value === 'string').map((r) => r.value as string)
    const moved = [...report.changes].reverse().find((ch) => ch.op === 'location') as { to?: { district?: string; block?: string } } | undefined
    if (zones.length > 0 && moved?.to) {
      const into = (loc: { district?: string; block?: string }): string[] => zones.filter((z) => loc.district === z || loc.block === z)
      const was = new Set(into(report.location))
      const entered = into(moved.to).filter((z) => !was.has(z))
      if (entered.length > 0) {
        const delta = contractRules(k).satisfaction.rule
        out.push(draftOf(state, 'downtime', RULE_ACTION, [{ op: 'meter', kind: SATISFACTION, key: METER_KEY, delta }], [`你走進了${c.holder.name}劃給你的禁區，橋把這一次記了下來。`], 'zone', {
          triggers: [{ point: RULE_POINT, where: { rule: 'zone', at: 'broken', zone: entered[0]!, ...holderWhere(k, state, c) } }],
        }))
      }
    }
  }
  return out
}
