// L6 功能 bills 的入口：週一 06:00 的結算（time.passed）、週日 20:00 的提醒、玩家改設定。
// 改狀態的入口都是「匯出一個純函式，回傳報告草稿」，不成立丟 ActionBlocked（原因一句一條）：介面交給 Game.commit。
// 規格：DOWNTIME 第 5 節；dev/adr/0016 第六節與 G3；dev/work/M2-bills.md。

import type { Change, ContentEntry, GameState, GameTime, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, clone, crossings, effectCtx, formatAmount, fromMinutes, toMinutes, weeklyCrossings, weeklyRule } from '../../core'
import type { BillLine, Debt, PlanLine, Pool, SettledLine, SignedPart, WeekPlan } from './model'
import { RECOVERY_EVENT, RECOVERY_POINT, STEPS, STEP_TEXT, billPreview, billRules, collectLines, currentLines, owedTotal, planWeek, readBills, signedParts, weekOf, writeBills } from './model'

// ---- 掛點（兩邊不互相 import：型別用 declare module 補在核心的掛點表上；別的功能直接 hooks.on 這兩個名字） ----

declare module '../../core' {
  interface HookMap {
    /** 每週結算時問：這一週要收要付什麼（房租、義體訂閱、抑制劑、小隊的薪水……）。回傳項目的陣列；沒有就不回傳。 */
    'bill.collect': [{ state: GameState; week: number }, BillLine[] | void]
    /** 結算完問：哪幾筆沒付成。每一項帶 paid、unpaid（付了多少、欠多少）、skipped（玩家停掉的或寬限中的）。回傳的變更併進結算的那一份報告。 */
    'bill.settled': [{ state: GameState; week: number; lines: Array<BillLine & { paid: number; unpaid: number; skipped?: true; why?: 'stopped' | 'grace' }> }, Change[] | void]
    /**
     * 帳單欠的全部寫成一份債務契約時問（debt_contract）：各功能自己也記著的欠款（BillLine 的 behind、owed）裡，寫進契約的那幾週、那些錢清掉，
     * 因為它鎖住的一起解開。parts 只列真的寫進去的（signedParts）；回傳的變更併進同一份報告（v0.1.8 G4）。
     */
    'bill.signed': [{ state: GameState; parts: SignedPart[] }, Change[] | void]
  }
}

const draftOf = (state: GameState, action: string, changes: Change[], result: string, summary: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'downtime', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [], changes, outcome: { result, summary }, ...extra,
})

/** 掛點收到的那一份：把只有這個功能自己用的欄位拿掉。 */
const settledOf = (l: PlanLine): SettledLine => ({
  id: l.id, owner: l.owner, name: l.name, kind: l.kind, amount: l.amount, order: l.order, pay: l.pay, ...(l.detail ? { detail: l.detail } : {}), paid: l.paid, unpaid: l.unpaid, ...(l.skipped ? { skipped: true as const } : {}), ...(l.skipped && l.why ? { why: l.why } : {}),
})

/** 付出去的錢寫明從帳戶還是現金扣：只寫金額時，寫正文的 AI 會自己猜（r53 之後補） */
const POOL_NAME = { cred: '帳戶', cash: '現金' } as const

function lineText(l: PlanLine): string {
  if (l.kind === 'income') return `${l.name}：入帳 ${l.paid}。`
  if (l.skipped) return l.why === 'grace' ? `${l.name}：寬限中，這週不收。` : `${l.name}：你停掉了，不付也不算欠。`
  if (l.unpaid > 0) return `${l.name}：沒付成，欠 ${l.unpaid}。`
  return `${l.name}：付了 ${l.paid}${l.paid > 0 ? `（${POOL_NAME[l.pool]}）` : ''}。`
}

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

// ---- 付不出來的下坡路：鎖義體、回收員上門（DOWNTIME 5.2 節）----
// 效果是別的功能註冊的（cyber_lock 在 cyberware、contract_sign 在 contract、event_seed 在 director）：查得到才發，查不到就照舊只立旗標（bill_step）。
// 鎖義體：第 1 週（欠繳週數剛成為 1）發 cyber_lock { on: true, why: 'debt' }，不給選擇器，由 cyberware 挑「照槽順序第一件非橋的」；
// 補繳之後（這一週付清、之前有欠）發 cyber_lock { on: false, why: 'debt' }，解開所有因為債停著的。
// 回收員：第 4 週起（每一週）用 event_seed 排 RECOVERY_EVENT，報告帶觸發點 RECOVERY_POINT，那一次結帳後就放行（手上有事就延後，過了就等下一次回家或休息）；
// 不自動簽，簽不簽由玩家在事件裡選（v0.1.7 F18）。身上已經有管理級的契約就不排。簽字是效果 debt_contract（index.ts），走下面的 signDebt。
export const DEBT_LOCK_WHY = 'debt'

/** 身上有沒有管理級的契約（條件 contract 由 contract 註冊；沒裝就是沒有）。 */
export const bound = (k: Kernel, state: GameState): boolean => k.conditions.kinds().includes('contract')
  && k.conditions.test({ kind: 'contract', side: 'bound' }, { state, stats: k.stats, timeRules: k.timeRules, ...(state.pc ? { actor: state.pc } : {}) })

/**
 * 把帳單欠的全部簽成一份債務契約（債主照規則表 debt_faction，預設伊甸園；金額是現在真的欠款）。簽成了，帳單這一邊銷掉，
 * 不然契約與帳單各收一次（F16）：欠款與債清空、欠繳歸零、因為欠債鎖住的解開。別的功能自己也記著的（房租、授權費）經 bill.signed 一起清，
 * 不然簽完還要再補繳一次（v0.1.8 G4）。沒有欠、沒裝契約、簽不成是 null。
 */
export function signDebt(k: Kernel, state: GameState): { changes: Change[]; lines: string[] } | null {
  const b = readBills(state)
  const debt = owedTotal(b)
  if (debt <= 0 || !k.effects.has('contract_sign')) return null
  const res = k.effects.resolve([{ kind: 'contract_sign', holder: billRules(k).debt_faction, type: 'debt', debt }], effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length > 0 || res.changes.length === 0) return null
  const changes: Change[] = [...res.changes, writeBills({ ...b, arrears: 0, debts: [], overdue: 0 }), { op: 'flag', key: 'bill_overdue', value: null }, { op: 'flag', key: 'bill_step', value: null }]
  const lines = [...res.lines, `帳單欠的 ${debt} 都寫進了契約，帳單這一邊不再欠。`]
  const signed = clone(state)
  k.changes.applyAll(signed, changes)
  // 只有帳單自己記的欠款（還沒併的，與併進來的債）裡才有房租、授權費；事件給的債也寫進契約，但不能拿來抵它們
  const billed = b.arrears + b.debts.reduce((n, d) => n + (d.merged === true ? d.principal : 0), 0)
  const parts = signedParts(currentLines(k, state), state.rules.billMult, billed)
  if (parts.length > 0) {
    const cleared = k.hooks.run('bill.signed', { state: signed, parts }).flatMap((x) => clone(x.result ?? []) as Change[])
    k.changes.applyAll(signed, cleared)
    changes.push(...cleared)
    if (cleared.length > 0) lines.push(`${parts.map((x) => x.name).join('、')}也寫在裡面，不用再補繳。`)
  }
  if (k.effects.has('cyber_lock')) {
    const off = k.effects.resolve([{ kind: 'cyber_lock', on: false, why: DEBT_LOCK_WHY }], effectCtx(k, signed, { source: 'builtin' }))
    if (off.errors.length === 0 && off.changes.length > 0) { changes.push(...off.changes); lines.push(...off.lines) }
  }
  return { changes, lines }
}

function stepEffects(k: Kernel, state: GameState, plan: WeekPlan, after: GameState): { changes: Change[]; lines: string[]; recovery: boolean } {
  const wants: Array<Record<string, unknown>> = []
  const before = readBills(state).overdue
  if (plan.short && plan.overdue === 1 && k.effects.has('cyber_lock')) wants.push({ kind: 'cyber_lock', on: true, why: DEBT_LOCK_WHY })
  if (plan.overdue === 0 && before > 0 && k.effects.has('cyber_lock')) wants.push({ kind: 'cyber_lock', on: false, why: DEBT_LOCK_WHY })
  const recovery = plan.short && plan.overdue >= STEPS.length && owedTotal(plan.next) > 0 && k.effects.has('event_seed') && k.content.hasKind('event') && k.content.has('event', RECOVERY_EVENT) && !bound(k, after)
  if (recovery) wants.push({ kind: 'event_seed', id: RECOVERY_EVENT })
  const out: { changes: Change[]; lines: string[]; recovery: boolean } = { changes: [], lines: [], recovery }
  // 一筆一筆各自解：一筆格式不對不連累另一筆
  for (const want of wants) {
    // 效果照「這一週的變更都套上去之後」的狀態解：義體的變更是整份 ext 一起寫，照結算前的狀態解會把前面訂閱與保養記下的欠款蓋掉（0es）
    const res = k.effects.resolve([want as never], effectCtx(k, after, { source: 'builtin' }))
    if (res.errors.length > 0) continue
    out.changes.push(...res.changes)
    // 沒有東西可鎖、可解（身上沒有帶授權鎖的件）就不寫那一句（v0.1.7 F26）
    if (res.changes.length > 0) out.lines.push(...res.lines.filter((x) => x.length > 0))
  }
  return out
}

/** 一週的結算變成一份 downtime 報告（bill.settle）：每一項付了多少、欠多少；bill.settled 回傳的變更接在後面。 */
export function settleDraft(k: Kernel, state: GameState, plan: WeekPlan): ReportDraft {
  const changes: Change[] = [...plan.changes]
  for (const { owner, result } of k.hooks.run('bill.settled', { state, week: plan.week, lines: plan.lines.map(settledOf) })) {
    const list = result as unknown
    if (!Array.isArray(list) || list.some((c) => typeof c !== 'object' || c === null || typeof (c as Change).op !== 'string')) throw new Error(`bill.settled：${owner} 回傳的不是變更的陣列（每一筆要有 op）`)
    changes.push(...(clone(list) as Change[]))
  }
  const after = clone(state)
  k.changes.applyAll(after, changes)
  const step = stepEffects(k, state, plan, after)
  changes.push(...step.changes)
  const dues = plan.lines.filter((l) => l.kind === 'due')
  const incomeTotal = sum(plan.lines.filter((l) => l.kind === 'income').map((l) => l.paid))
  const lines = [...plan.lines.map(lineText), ...step.lines]
  const parts = [`第 ${plan.week} 週帳單：`]
  if (incomeTotal > 0) parts.push(`收入 ${incomeTotal}，`)
  const from = (['cred', 'cash'] as const).filter((p) => plan.paid[p] > 0).map((p) => `${POOL_NAME[p]} ${plan.paid[p]}`)
  parts.push(`付了 ${sum(dues.map((l) => l.paid))}${from.length > 0 ? `（${from.join('、')}）` : ''}`)
  if (plan.short) {
    const names = dues.filter((l) => l.unpaid > 0).map((l) => l.name)
    parts.push(`，${names.join('、')}沒付成（欠 ${sum(dues.map((l) => l.unpaid))}）。欠繳 ${plan.overdue} 週：${STEP_TEXT[STEPS[Math.min(plan.overdue, STEPS.length) - 1]!]}。`)
  } else {
    parts.push(plan.overdue > 0 ? `，寬限中的這週不收，還是欠繳 ${plan.overdue} 週。` : '。')
  }
  if (plan.merged) {
    const name = k.content.get<ContentEntry & { name?: string }>('faction', plan.merged.to)?.name ?? plan.merged.to
    const text = `你的欠款併成了一筆 ${plan.merged.principal} 的債，債主是${name}。`
    parts.push(text)
    lines.push(text)
  }
  const timeline: TimelineBeat[] = [
    ...plan.lines.map((l, i): TimelineBeat => ({
      layer: 'meat', text: lines[i]!, tag: 'bill.line',
      data: { id: l.id, owner: l.owner, name: l.name, kind: l.kind, amount: l.amount, order: l.order, pay: l.pay, paid: l.paid, unpaid: l.unpaid, ...(l.skipped ? { skipped: true } : {}) },
    })),
    ...step.lines.map((text): TimelineBeat => ({ layer: 'meat', text, tag: 'bill.step' })),
  ]
  return draftOf(state, 'bill.settle', changes, plan.short ? 'short' : 'paid', parts.join(''), {
    timeline, narration: { results: lines }, triggers: [{ point: 'weekly', where: { overdue: plan.overdue } }, ...(step.recovery ? [{ point: RECOVERY_POINT, where: { overdue: plan.overdue } }] : [])],
  })
}

/**
 * report.before：別的功能自己付清了欠款（bills.writeoff；補繳房租、授權費）。銷掉之後沒有還沒併債的欠款、也沒有別的項目還欠著，就是還清了：
 * 欠繳歸零、因為欠債鎖住的解開，不用等下一個週一（v0.1.7 F26）。玩家還清一筆債（bills.repay）也一樣，只是併進來的債要全部還掉才算。
 */
export function paidOff(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; lines?: string[] } | undefined {
  const repay = draft.changes.some((c) => c.op === 'bills.repay')
  if ((!repay && !draft.changes.some((c) => c.op === 'bills.writeoff')) || readBills(state).overdue === 0) return undefined
  const after = clone(state)
  k.changes.applyAll(after, draft.changes)
  const b = readBills(after)
  if (b.arrears > 0 || unpaidElsewhere(k, after).length > 0 || (repay && b.debts.some((d) => d.merged === true))) return undefined
  const changes: Change[] = [writeBills({ ...b, overdue: 0 }), { op: 'flag', key: 'bill_overdue', value: null }, { op: 'flag', key: 'bill_step', value: null }]
  if (!k.effects.has('cyber_lock')) return { changes }
  k.changes.applyAll(after, changes)
  const off = k.effects.resolve([{ kind: 'cyber_lock', on: false, why: DEBT_LOCK_WHY }], effectCtx(k, after, { source: 'builtin' }))
  return off.errors.length === 0 && off.changes.length > 0 ? { changes: [...changes, ...off.changes], lines: off.lines } : { changes }
}

/** 別的功能自己還記著欠款、要到它那邊補繳的項目（房租的 behind、授權費的 owed）。玩家停掉的項目以前欠的還是欠，只有週數不算。 */
function unpaidElsewhere(k: Asker, state: GameState): PlanLine[] {
  const { stopped } = readBills(state)
  return currentLines(k, state).filter((l) => l.kind === 'due' && ((l.owed ?? 0) > 0 || ((l.behind ?? 0) > 0 && !stopped.includes(l.id))))
}

/** 各功能的項目裡欠最久的是幾週（BillLine.behind；玩家停掉的不算欠）。 */
function behindWeeks(k: Kernel, state: GameState): number {
  const { stopped } = readBills(state)
  return Math.max(0, ...collectLines(k, state, weekOf(k, state.time)).filter((l) => l.kind === 'due' && !stopped.includes(l.id)).map((l) => l.behind ?? 0))
}

/** save.loaded：以前寬限的那一週會把欠繳週數歸零，和住處記的對不上（帳單 2 週、房租 4 週）；讀檔時對齊成欠得比較久的那個（v0.1.7 F26）。 */
export function repairOverdue(k: Kernel, state: GameState): Change[] | undefined {
  const b = readBills(state)
  const weeks = behindWeeks(k, state)
  if (weeks <= b.overdue) return undefined
  return [writeBills({ ...b, overdue: weeks }), { op: 'flag', key: 'bill_overdue', value: weeks }, { op: 'flag', key: 'bill_step', value: STEPS[Math.min(weeks, STEPS.length) - 1]! }]
}

const inCommission = (k: Pick<Kernel, 'activity'>, state: GameState): boolean => k.activity.active(state).some((a) => a.kind === 'commission')

/** 人在副本裡跨過週一：只記成到期（G3），出來之後的下一次 time.passed 才結。 */
const dueDraft = (state: GameState, due: number[], weeks: number): ReportDraft => {
  const b = readBills(state)
  b.due = due
  return draftOf(state, 'bill.due', [writeBills(b)], 'deferred', `人在副本裡，${weeks} 週的帳單先記著，出來之後再結。`)
}

/**
 * time.passed（順序 10）：每跨過一個週一 06:00 結一次，一次跨好幾週就一週一週結（每週一份報告）。
 * 人在副本裡（有 commission 這種活動在進行）時不結，記成到期；出來之後的下一次時間往前走才結。
 * 沒有項目、也沒有欠繳要清的週不出報告。週日 20:00 出一份提醒（bill.notice），一次睡過去就不出。
 */
export function weeklyDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft[] {
  const bills = readBills(state)
  const crossed = weeklyCrossings(from, to, k.timeRules).map(toMinutes)
  const queue = [...new Set([...bills.due, ...crossed])].sort((a, b) => a - b)
  const out: ReportDraft[] = []
  if (queue.length > 0) {
    if (inCommission(k, state)) {
      if (crossed.length > 0) out.push(dueDraft(state, queue, queue.length))
      return out
    }
    const rules = billRules(k)
    const run = queue.slice(-rules.max_catch_up)
    let sim = state
    run.forEach((m, i) => {
      const simBills = readBills(sim)
      const plan = planWeek(k, sim, fromMinutes(m))
      if (plan.lines.length === 0 && simBills.due.length === 0 && simBills.overdue === 0) return
      const draft = settleDraft(k, sim, plan)
      out.push(draft)
      if (i < run.length - 1) {
        sim = clone(sim)
        k.changes.applyAll(sim, draft.changes)
      }
    })
    return out
  }
  const notice = inCommission(k, state) ? null : noticeDraft(k, state, from, to)
  return notice ? [notice] : []
}

// ---- 週日晚上的提醒 ----

const NOTICE_BEFORE = 10 * 60

/** 週日 20:00（週一 06:00 的前 10 小時）走過、而週一還沒到：出一份提醒「明天（過了半夜是今天早上）要付多少、帳戶夠不夠」。沒有要付的就不出。 */
function noticeDraft(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft | null {
  const rule = weeklyRule(k.timeRules)
  const marks = crossings(from, to, { every: rule.every, offset: rule.offset - NOTICE_BEFORE })
  const last = marks[marks.length - 1]
  if (!last || toMinutes(to) >= toMinutes(last) + NOTICE_BEFORE) return null
  const p = billPreview(k, state)
  const dues = p.lines.filter((l) => l.kind === 'due' && !l.skipped && l.amount > 0)
  if (dues.length === 0) return null
  // 提醒出在睡醒的那一刻：睡過半夜，付款日已經是今天（v0.1.7 E-4a）
  const when = fromMinutes(toMinutes(last) + NOTICE_BEFORE).day === to.day ? '今天早上' : '明天'
  const parts: string[] = [`${when}（第 ${p.week} 週）要付：${dues.map((l) => `${l.name} ${l.amount}`).join('、')}，`]
  const need = (pool: 'cred' | 'cash', label: string): string | null => {
    const m = p.money[pool]
    if (m.due === 0) return null
    return m.enough ? `${label}有 ${m.have}${m.income > 0 ? `（收入 ${m.income} 入帳後）` : ''}，付得起` : `${label}不夠，差 ${m.short}`
  }
  parts.push([need('cred', '帳戶'), need('cash', '現金')].filter((x): x is string => x !== null).join('；'))
  if (p.stopsAt !== null) parts.push(`。會停在「${p.lines.find((l) => l.id === p.stopsAt)!.name}」`)
  parts.push('。')
  return draftOf(state, 'bill.notice', [], p.stopsAt === null ? 'enough' : 'short', parts.join(''))
}

// ---- 玩家還清一筆債（v0.1.7；使用者 2026-12-27） ----

export interface DebtRow {
  id: string
  /** 帳單上那一列利息的 id（debt:<id>） */
  line: string
  /** 債主的名字 */
  to: string
  principal: number
  pay: Pool
  /** 現在還不了的原因；還得了是 null */
  block: string | null
}

type Asker = Pick<Kernel, 'hooks' | 'content' | 'meters' | 'timeRules'>

/**
 * 還不了的原因。併進來的債（merged）裡可能有別的功能自己也記著的欠款（房租、義體的授權費）：要先在那邊補繳（補繳的錢從這筆本金扣），再還剩下的；
 * 先還債的話，之後補繳會把同一筆錢再付一次。
 */
function repayBlock(k: Asker, state: GameState, d: Debt): string | null {
  if (d.merged === true) {
    const behind = currentLines(k, state).filter((l) => (l.behind ?? 0) > 0 || (l.owed ?? 0) > 0)
    if (behind.length > 0) return `這筆債裡有${behind.map((l) => l.name).join('、')}：先補繳，補繳的錢會從本金扣掉，再還剩下的。`
  }
  const have = state.money[d.pay]
  return have < d.principal ? `還清要 ${formatAmount(d.principal)}（${POOL_NAME[d.pay]}），現在有 ${formatAmount(have)}。` : null
}

/** 現在欠的每一筆債：本金多少、從哪一種錢還、還不還得了。 */
export function debtRows(k: Asker, state: GameState): DebtRow[] {
  return readBills(state).debts.map((d) => ({
    id: d.id, line: `debt:${d.id}`, to: k.content.get<ContentEntry & { name?: string }>('faction', d.to)?.name ?? d.to, principal: d.principal, pay: d.pay, block: repayBlock(k, state, d),
  }))
}

/** 一次還清一筆債的本金：照那筆債收的錢種扣，之後沒有利息。查不到、還不起丟 ActionBlocked。 */
export function repayDebt(k: Asker, state: GameState, id: string): ReportDraft {
  const row = debtRows(k, state).find((x) => x.id === id)
  if (!row) throw new ActionBlocked('這筆債已經不在了。')
  if (row.block) throw new ActionBlocked(row.block)
  return draftOf(state, 'bill.repay', [{ op: row.pay, delta: -row.principal }, { op: 'bills.repay', debt: id }], 'paid',
    `你還清了欠${row.to}的 ${formatAmount(row.principal)}（${POOL_NAME[row.pay]}），之後不再收這筆的利息。`)
}

// ---- 玩家改設定 ----

export interface BillSetting {
  /** 用現金付（只有收現金的項目：pay 是 either） */
  cash?: boolean
  /** 這一項不付了：不付也不算欠 */
  stopped?: boolean
}

/** 玩家設一個項目：用現金付、或這一項不付了。查不到這一項、收入、不收現金的項目丟 ActionBlocked。 */
export function setBill(k: Pick<Kernel, 'hooks' | 'content' | 'meters' | 'timeRules'>, state: GameState, item: string, patch: BillSetting): ReportDraft {
  const line = currentLines(k, state).find((l) => l.id === item)
  if (!line) throw new ActionBlocked(`這一週沒有「${item}」這一項帳單。`)
  if (line.kind === 'income') throw new ActionBlocked(`${line.name}是收入，沒有什麼好設的。`)
  if (patch.cash === true && line.pay !== 'either') throw new ActionBlocked(`${line.name}不收現金，只能${line.pay === 'cash' ? '付現金' : '扣帳戶'}。`)
  const b = readBills(state)
  const texts: string[] = []
  if (patch.cash !== undefined) {
    b.cash = b.cash.filter((x) => x !== item)
    if (patch.cash) b.cash.push(item)
    texts.push(patch.cash ? `${line.name}改用現金付。` : `${line.name}改回扣帳戶。`)
  }
  if (patch.stopped !== undefined) {
    b.stopped = b.stopped.filter((x) => x !== item)
    if (patch.stopped) b.stopped.push(item)
    texts.push(patch.stopped ? `${line.name}不付了（不算欠款）。` : `${line.name}照常付。`)
  }
  if (texts.length === 0) throw new ActionBlocked('要設用現金付，或這一項不付了。')
  return draftOf(state, 'bill.set', [writeBills(b)], 'set', texts.join(''))
}
