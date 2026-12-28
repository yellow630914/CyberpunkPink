// L6 功能 home：住戶與家務的每週與每天、訪客離開、上門與曝光、在家待滿 3 小時（M5-home-people；DOWNTIME 7.8～7.10 節；dev/adr/0020 V50）。
// 掛在 time.passed（順序 15，接在名冊 14 後面；功能自己看 from 到 to 跨過了什麼，一次跨好幾個就一個一個算）：
//   每天 08:00：同居的人親密度 +1（每週最多 +3）；親密度低於 40 的搬走。
//   每週一 06:00：留宿的人忠誠低於 20（或不在名冊上了）自己走，其餘忠誠 +1，住客房的人親密度再 +1；曝光的勢力敵對值降到 30 以下解除（不是家的住處不留曝光）；
//                上門：機率 = 最高的那條敵對值 − 30 − 隱蔽 × 8 − 看門的 15（%，最低 0），曝光的 ×2，敵對值 80 以上再擲一次；中了報告帶觸發點 weekly（where 帶 visit: 勢力、base）；
//                討債（觸發點 weekly，where.debt: true）不在這裡：它看的是這個週一帳單結完「之後」的欠繳週數，由帳單那一份報告（bill.settle）的 report.before 補上（debtBefore）。
//   訪客到時間離開（親密度 +1～+3）。
//   在家待滿 3 小時（從進門起算，每 3 小時一次）：一份 home.stay，帶觸發點 home（where 帶住戶與家務）。
//
// 為什麼要 report.before：time.passed 的處理函式看到的是時間往前走之前的狀態（同一個週一的帳單在它之後才提交），而 state.ext.home 是整份換掉的；
// 如果這裡直接寫整份家園，會把帳單剛寫的欠繳與換鎖蓋回舊的。所以 time.passed 只決定「有沒有事、觸發點帶什麼」（上門與討債讀的是結算之前的狀態），
// 草稿的變更是空的；真正的變更在 report.before 用提交當下的新狀態重算（peopleChanges），接在那份報告後面。
// 報告：home.weekly（downtime；有事才出）、home.resident（social；只有每天的變化、沒有跨過週一時）、home.guest（social：訪客離開）、home.stay（downtime）。

import type { Change, ContentEntry, GameState, GameTime, Kernel, ReportDraft, ReportTrigger } from '../../core'
import { dailyCrossings, deriveRng, isRecord, meterOf, toMinutes, weeklyCrossings } from '../../core'
import { applyDropin, dropinText, hackText, leakFactions, pickDropin, rollHacks } from './crew'
import type { Drop } from './crew'
import { GUEST_ACTION, endChanges, endVisits } from './guests'
import { askCondition, nameOf, tagShift } from './lodge'
import type { Base } from './model'
import { EXT, GUARD_BILL, concealOf, homeRules, readHome, rentCreditor, staffJob, writeHome } from './model'
import { draftOf } from './draft'
import { jobValue, nightRoom, peopleWhere, weekOf } from './people'
import { roomsInfo } from './rooms'
import { ownShopHere, visitBonusOf } from './shop'

export const WEEKLY_ACTION = 'home.weekly'
export const DAILY_ACTION = 'home.resident'
export const STAY_ACTION = 'home.stay'
export const STAY_MINUTES = 180

const factionName = (k: Pick<Kernel, 'content'>, id: string): string => k.content.get<ContentEntry & { name?: string }>('faction', id)?.name ?? id

// ---- 上門的機率 ----

export interface VisitOdds {
  /** 黑診所（沒有執照的診所）時，市警的敵對值在這個式子裡視同加幾（M5-shop；hostility 是量表的真實數字） */
  shop_bonus: number
  base: string
  /** 來的勢力：敵對值最高的那一個 */
  faction: string
  hostility: number
  conceal: number
  /** 看門的減幾（%） */
  guard: number
  exposed: boolean
  /** 照式子算出來（還沒乘曝光、最低 0 之前） */
  raw: number
  /** 這一週上門的機率（%，0～100） */
  chance: number
  /** 擲幾次（敵對值 80 以上是 2 次） */
  rolls: 1 | 2
}

/**
 * 付著保護費（事件開的帳單「看門的保護費」；條件 bill_item，bills 登記，沒裝就沒有）：和請了看門的一樣減幾（staff_job guard 的效果值，15）。
 * 停付、帳單沒了就不減。家裡同時請了看門的不疊加（取大的）。使用者 2026-12-26 決定 19。
 */
function paidGuard(k: Kernel, state: GameState): number {
  if (!k.conditions.kinds().includes('bill_item')) return 0
  if (!k.conditions.test({ kind: 'bill_item', name: GUARD_BILL }, { state, stats: k.stats, timeRules: k.timeRules })) return 0
  const e = staffJob(k, 'guard')?.effect
  return e?.key === 'guard' ? e.value ?? 0 : 0
}

/** 這一處（家）這一週上門的機率與式子的每一項；不是家、沒有勢力或敵對值的量表是 null。 */
export function visitOddsFor(k: Kernel, state: GameState, b: Base): VisitOdds | null {
  if (!b.home || !k.meters.has('hostility') || !k.content.hasKind('faction')) return null
  const r = homeRules(k).people
  let best: { id: string; v: number; bonus: number } | null = null
  for (const f of k.content.list<{ id: string }>('faction').map((x) => x.id).sort()) {
    const bonus = visitBonusOf(k, state, b, f)
    const v = meterOf(k, state, 'hostility', f)
    if (!best || v + bonus > best.v + best.bonus) best = { id: f, v, bonus }
  }
  if (!best) return null
  const conceal = concealOf(k, b)
  const guard = Math.max(jobValue(k, state, b, 'guard'), paidGuard(k, state))
  const eff = best.v + best.bonus
  const raw = eff - r.visit_base - conceal * r.visit_conceal - guard
  const exposed = b.exposed_to.includes(best.id)
  // 耳目與被駭的機娘讓那個勢力視同知道你的家（M7-npc-gaps）；玩家看不到這一項，exposed 只反映真的曝光
  const leaked = !exposed && leakFactions(k, state, b).includes(best.id)
  const chance = Math.min(100, Math.max(0, raw) * (exposed || leaked ? r.visit_expose_mult : 1))
  return { base: b.id, faction: best.id, hostility: best.v, shop_bonus: best.bonus, conceal, guard, exposed, raw, chance, rolls: eff >= r.visit_double ? 2 : 1 }
}

/** 這一週上門的機率與式子的每一項（家）；沒有家、沒有勢力或敵對值的量表是 null。 */
export function visitChance(k: Kernel, state: GameState): VisitOdds | null {
  const h = readHome(state)
  const b = h.main ? h.bases[h.main] : undefined
  return b ? visitOddsFor(k, state, b) : null
}

// ---- 算這一段時間裡發生的事 ----

export interface Plan {
  changes: Change[]
  lines: string[]
  triggers: ReportTrigger[]
  /** 有沒有擲過骰（報告要讓亂數的游標往前） */
  rolled: boolean
  /** 有沒有事要出報告 */
  emit: boolean
  /** 這一段裡熟人主動上門的結果與被駭的家用機娘（M7-npc-gaps；rolls 才有，之後 report.before 照它套） */
  drops: Drop[]
  hacks: Array<{ at: number; row: string }>
  /** 擲中的勢力上門要說的那一句（觸發點在 triggers；討債或回收員來的那一週兩個都不上報告，visitBefore） */
  visits: string[]
  /** 給 B3 與事件的拍子（主動上門） */
  beats: Array<{ text: string; tag: string; data: Record<string, unknown> }>
}

/** report.before 重算變更時用的、time.passed 已經擲好的結果。 */
export interface Rolled {
  drops: Drop[]
  hacks: Array<{ at: number; row: string }>
}

const sum = (m: Map<string, number>, key: string, d: number): void => void m.set(key, (m.get(key) ?? 0) + d)

/** 這一段時間裡訪客離開（到時間的）：變更是完整的家園狀態加親密度。state 是算的那一刻的狀態。 */
export function planGuests(k: Kernel, state: GameState, to: GameTime): Plan {
  const h = readHome(state)
  const ends = endVisits(k, state, h, toMinutes(to))
  if (ends.length === 0) return { changes: [], lines: [], triggers: [], rolled: false, emit: false, drops: [], hacks: [], beats: [], visits: [] }
  const hasAff = k.meters.has('affinity')
  const lines = ends.map((e) => `${nameOf(state, e.npc)}回去了${hasAff && e.gain > 0 ? `，你們相處得不錯（親密度 +${e.gain}）` : ''}。`)
  return { changes: [writeHome(h), ...endChanges(k, ends)], lines, triggers: [], rolled: false, emit: true, drops: [], hacks: [], beats: [], visits: [] }
}

/** 同居的人親密度低於 40 搬走。 */
function coolOff(k: Kernel, state: GameState, b: Base, affOf: (npc: string) => number, lines: string[], left?: string[]): boolean {
  const r = homeRules(k).people
  let changed = false
  for (const res of [...b.residents]) {
    if (res.kind !== 'cohabit' || affOf(res.npc) >= r.cohabit_leave) continue
    b.residents = b.residents.filter((x) => x.npc !== res.npc)
    lines.push(`${nameOf(state, res.npc)}和你的感情冷了下來，搬走了。`)
    left?.push(res.npc)
    changed = true
  }
  return changed
}

interface Ev {
  at: number
  type: 'day' | 'week'
}

/**
 * 每天與每週的住戶變化、曝光、上門。rolls 是 true 才擲上門與討債（time.passed 決定觸發點時）；report.before 重算變更時不擲。
 * 一次跨好幾天、好幾週就一個一個照時間順序算（親密度與忠誠的門檻用「加上前面累計的量」比）。
 */
export function planPeople(k: Kernel, state: GameState, from: GameTime, to: GameTime, rolls: boolean, pre?: Rolled): Plan {
  const none: Plan = { changes: [], lines: [], triggers: [], rolled: false, emit: false, drops: [], hacks: [], beats: [], visits: [] }
  const h = readHome(state)
  const b = h.main ? h.bases[h.main] : undefined
  if (!b || toMinutes(to) <= toMinutes(from)) return none
  const r = homeRules(k).people
  const hasAff = k.meters.has('affinity')
  const hasLoy = k.meters.has('loyalty')
  const weeks = weeklyCrossings(from, to, k.timeRules).map(toMinutes)
  const days = dailyCrossings(from, to).map(toMinutes)
  const lines: string[] = []
  const triggers: ReportTrigger[] = []
  const dAff = new Map<string, number>()
  const dLoy = new Map<string, number>()
  /** 感情冷了搬走的同居的人（M6-npc-rel：他的關係標籤是伴侶就改前任，和請他搬走同一個規則） */
  const left: string[] = []
  const drops: Drop[] = []
  const hacks: Array<{ at: number; row: string }> = []
  const beats: Plan['beats'] = []
  const visits: string[] = []
  const affOf = (npc: string): number => meterOf(k, state, 'affinity', npc) + (dAff.get(npc) ?? 0)
  const loyOf = (npc: string): number => meterOf(k, state, 'loyalty', npc) + (dLoy.get(npc) ?? 0)
  let touched = false
  let rolled = false
  // 主角在自己的店裡：上門的觸發點 where 帶 at_shop（DOWNTIME 4.1b：上門事件直接找到店面來）
  const atShop = ownShopHere(k, state) !== null

  const events: Ev[] = [...days.map((at): Ev => ({ at, type: 'day' })), ...weeks.map((at): Ev => ({ at, type: 'week' }))].sort((a, c) => a.at - c.at)
  for (const ev of events) {
    if (ev.type === 'day') {
      if (!hasAff) continue
      // 先看搬不搬走，留下的才加（親密度掉到 39 的那一天就走，不會因為當天的 +1 又回到 40）
      if (coolOff(k, state, b, affOf, lines, left)) touched = true
      const wk = weekOf(k, ev.at)
      for (const res of b.residents) {
        if (res.kind !== 'cohabit') continue
        const g = res.gain && res.gain.week === wk ? res.gain : { week: wk, n: 0 }
        const add = Math.max(0, Math.min(r.cohabit_day, r.cohabit_week_max - g.n))
        if (add > 0) {
          res.gain = { week: wk, n: g.n + add }
          sum(dAff, res.npc, add)
          touched = true
        }
      }
      continue
    }
    // 每週一
    for (const res of [...b.residents]) {
      if (res.kind !== 'lodger') continue
      const name = nameOf(state, res.npc)
      if (askCondition(k, state, { kind: 'in_roster', who: res.npc }) === false) {
        b.residents = b.residents.filter((x) => x.npc !== res.npc)
        lines.push(`${name}已經不在你的名冊上，從你家搬走了。`)
        touched = true
        continue
      }
      if (!hasLoy) continue
      if (loyOf(res.npc) < r.lodge_leave) {
        b.residents = b.residents.filter((x) => x.npc !== res.npc)
        lines.push(`${name}對你已經沒有信任了，自己搬走了。`)
        touched = true
        continue
      }
      if (r.lodge_week !== 0) sum(dLoy, res.npc, r.lodge_week)
      const zone = nightRoom(k, state, b, res.npc)
      if (hasAff && zone && r.guest_affinity !== 0 && roomsInfo(k, state, b).find((x) => x.zone === zone)?.use?.id === 'guest') {
        sum(dAff, res.npc, r.guest_affinity)
        lines.push(`${name}住在客房，睡得安穩，對你多了一分好感。`)
      }
    }
    if (coolOff(k, state, b, affOf, lines, left)) touched = true
    // 曝光：敵對值降到 30 以下就解除；不是家的住處不留
    if (b.exposed_to.length > 0 && k.meters.has('hostility')) {
      const kept = b.exposed_to.filter((f) => meterOf(k, state, 'hostility', f) > r.visit_expose_clear)
      if (kept.length !== b.exposed_to.length) {
        const freed = b.exposed_to.filter((f) => !kept.includes(f))
        b.exposed_to = kept
        lines.push(`${freed.map((f) => factionName(k, f)).join('、')}對你的盯梢鬆了，家不再被他們盯著。`)
        touched = true
      }
    }
    for (const other of Object.values(h.bases)) {
      if (other.id !== b.id && other.exposed_to.length > 0) {
        other.exposed_to = []
        touched = true
      }
    }
    // 家用機娘被駭（M7-npc-gaps）：先於上門，被駭的機娘這一週就算外洩
    if (b.home) {
      const hit = rolls ? rollHacks(k, state, b, ev.at) : (pre?.hacks ?? []).filter((x) => x.at === ev.at).map((x) => x.row)
      for (const id of hit) {
        const row = b.staff.find((s) => s.id === id)
        if (!row || row.hacked === true) continue
        row.hacked = true
        touched = true
        if (rolls) {
          hacks.push({ at: ev.at, row: id })
          lines.push(hackText)
          triggers.push({ point: 'weekly', where: { hacked: row.job, base: b.id } })
        }
      }
    }
    // 上門與討債
    if (rolls) {
      const odds = visitOddsFor(k, state, b)
      if (odds && odds.chance > 0) {
        rolled = true
        let hit = false
        for (let i = 0; i < odds.rolls && !hit; i++) hit = deriveRng(state.rng, `home.visit/${ev.at}/${i}`).int(1, 100) <= odds.chance
        if (hit) {
          const spied = leakFactions(k, state, b).includes(odds.faction)
          triggers.push({ point: 'weekly', where: { visit: odds.faction, base: b.id, ...(atShop ? { at_shop: true } : {}), ...(spied ? { spied: true } : {}) } })
          visits.push(`${factionName(k, odds.faction)}的人找上門來了。`)
        }
      }
    }
    // 熟人主動上門（M7-npc-gaps；DOWNTIME 7.9）：擲骰與挑人只在 rolls，之後照記號套
    {
      const drop = rolls ? pickDropin(k, state, h, b, ev.at, affOf) : (pre?.drops ?? []).find((d) => d.at === ev.at)
      if (drop) {
        if (applyDropin(b, drop)) touched = true
        if (rolls) {
          drops.push(drop)
          const text = dropinText(state, drop)
          lines.push(text)
          beats.push({ text, tag: 'home.dropin', data: { npc: drop.npc, inside: drop.inside, ...(drop.hours !== undefined ? { hours: drop.hours } : {}), base: b.id } })
          triggers.push({ point: 'weekly', where: { dropin: drop.npc, base: b.id, inside: drop.inside } })
        }
      }
    }
  }
  const changes: Change[] = []
  if (touched) changes.push(writeHome(h))
  for (const [npc, d] of dAff) if (d !== 0 && hasAff) changes.push({ op: 'meter', kind: 'affinity', key: npc, delta: d })
  for (const [npc, d] of dLoy) if (d !== 0 && hasLoy) changes.push({ op: 'meter', kind: 'loyalty', key: npc, delta: d })
  for (const npc of left) changes.push(...tagShift(k, state, npc, 'partner', 'ex'))
  return { changes, lines, triggers, rolled, emit: changes.length > 0 || lines.length > 0 || triggers.length > 0, drops, hacks, beats, visits }
}

// ---- 討債：欠繳滿 2 週起，每個週一一件（DOWNTIME 7.10 表「第 2 週」；使用者 2026-12-02、2026-12-03） ----

/**
 * report.before：帳單結算那一份（bill.settle）接上討債的觸發點。看的是這個週一結完「之後」的欠繳週數（帳單變更裡最後一份家園狀態，沒有就看現在的）：
 * 欠繳週數 ≥ debt_arrears（預設 2）就帶 { point: 'weekly', where: { debt: true, base } }，報告補一句；補齊（欠繳歸零）就停。
 * 週數用帳單的那一個（觸發點 weekly 的 where.overdue；帳單那一句已經寫了幾週，這裡不再寫一次；v0.1.7 F26），房租自己欠得比較久時看房租的。
 * 欠 1 週再欠 1 週、結完剛好 2 週的那個週一就來，不用等到下一個週一。一次跨好幾個週一時每週的帳單各是一份報告，各自看自己那一週。
 */
export function debtBefore(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; triggers: ReportTrigger[]; lines: string[] } | undefined {
  if (draft.action !== 'bill.settle') return undefined
  // 這一週來的是要你簽契約的回收員（帳單排的）：一般的討債不再來一件（v0.1.7 F18）
  if ((draft.triggers ?? []).some((t) => t.point === 'bill_recovery')) return undefined
  const h = readHome(state)
  const home = h.main ? h.bases[h.main] : undefined
  if (!home) return undefined
  const overdue = (draft.triggers ?? []).find((t) => t.point === 'weekly')?.where?.overdue
  let arrears = home.arrears
  for (const c of draft.changes) {
    if (c.op !== 'ext' || c.key !== EXT || !isRecord(c.value)) continue
    arrears = readHome({ ext: { [EXT]: c.value } }).bases[home.id]?.arrears ?? arrears
  }
  if (Math.max(arrears, typeof overdue === 'number' ? overdue : 0) < homeRules(k).people.debt_arrears) return undefined
  const atShop = ownShopHere(k, state) !== null
  // 債權人（M7-engine-G BM9）：房租的債權人（home_rule 的 rent_creditor，沒寫是緋櫻銀行）；勢力查得到才帶，事件用 $creditor 指那一方
  const creditor = rentCreditor(k)
  return { changes: [], triggers: [{ point: 'weekly', where: { debt: true, base: home.id, ...(atShop ? { at_shop: true } : {}), ...(creditor ? { creditor } : {}) } }], lines: draft.outcome.summary.includes('討債人上門') ? [] : ['討債的人會上門。'] }
}

// ---- 在家待滿 3 小時 ----

/** 進門之後每 3 小時一次：落在 (from, to] 裡的個數。 */
export function stayCrossings(since: number, from: number, to: number): number {
  if (to <= from || to < since + STAY_MINUTES) return 0
  const lo = Math.max(from, since)
  return Math.floor((to - since) / STAY_MINUTES) - Math.floor((lo - since) / STAY_MINUTES)
}

// ---- 掛鉤 ----

/** 草稿的拍上帶的記號：這份報告的變更要在 report.before 用新狀態重算。 */
const MARK = 'home.people'

interface Mark {
  part: 'guests' | 'main'
  from: GameTime
  to: GameTime
  rolled: boolean
  /** time.passed 擲好的主動上門與被駭（M7-npc-gaps） */
  drops?: Drop[]
  hacks?: Array<{ at: number; row: string }>
  /** 擲中的勢力上門（v0.1.7 F20）：觸發點與句子，提交當下才決定上不上報告 */
  visits?: { triggers: ReportTrigger[]; lines: string[] }
}

const isVisit = (t: ReportTrigger): boolean => t.point === 'weekly' && t.where?.visit !== undefined

function marked(part: Mark['part'], from: GameTime, to: GameTime, rolled: boolean, rolls?: Rolled): Record<string, unknown> {
  return { [MARK]: { part, from, to, rolled, ...(rolls && rolls.drops.length > 0 ? { drops: rolls.drops } : {}), ...(rolls && rolls.hacks.length > 0 ? { hacks: rolls.hacks } : {}) } as Mark }
}

/** time.passed（順序 15）：回傳草稿（變更是空的，真正的變更在 report.before 補）。 */
export function peopleDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft[] {
  const out: ReportDraft[] = []
  const h = readHome(state)
  const b = h.main ? h.bases[h.main] : undefined
  const fromMin = toMinutes(from)
  const toMin = toMinutes(to)
  if (b) {
    const guests = planGuests(k, state, to)
    if (guests.emit) out.push(draftOf(state, GUEST_ACTION, [], 'left', guests.lines.join(''), { kind: 'social', data: marked('guests', from, to, false) }))
    const main = planPeople(k, state, from, to, true)
    if (main.emit) {
      const weekly = weeklyCrossings(from, to, k.timeRules).length > 0
      const triggers = main.triggers.filter((t) => !isVisit(t))
      const summary = main.lines.length > 0 ? main.lines.join('') : main.visits.length > 0 ? '家裡又過了一週。' : weekly ? '這一週家裡沒有什麼事。' : '家裡的人過了一天。'
      const data = marked('main', from, to, main.rolled, main)
      if (main.visits.length > 0) (data[MARK] as Mark).visits = { triggers: main.triggers.filter(isVisit), lines: main.visits }
      const d = draftOf(state, weekly ? WEEKLY_ACTION : DAILY_ACTION, [], weekly ? 'weekly' : 'daily', summary, {
        kind: weekly ? 'downtime' : 'social', ...(triggers.length > 0 ? { triggers } : {}), data,
      })
      // 主動上門的拍子（給 B3 與事件；tag home.dropin）接在總結那一拍後面
      for (const beat of main.beats) d.timeline.push({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: beat.text, tag: beat.tag, data: beat.data })
      out.push(d)
    }
  }
  // 在家待滿 3 小時（睡一覺的那一份自己帶 rest 與 home，不再多發）
  const last = state.reports[state.reports.length - 1]
  const inside = h.inside
  if (inside && inside.since !== undefined && state.maps.at?.map === inside.map && last && !(last.action ?? '').startsWith('rest.')) {
    const hb = h.bases[inside.base]
    if (hb && stayCrossings(inside.since, fromMin, toMin) > 0) {
      const loc = state.location
      const where = { ...(loc.district ? { district: loc.district } : {}), ...(loc.block ? { block: loc.block } : {}), ...(loc.facility ? { facility: loc.facility } : {}), ...peopleWhere(k, state, hb), stay: true }
      out.push(draftOf(state, STAY_ACTION, [], 'stay', '你在家待了好一陣子。', { triggers: [{ point: 'home', where }] }))
    }
  }
  return out
}

/**
 * report.before：擲中的勢力上門寫進家的週報告（觸發點與一句話；v0.1.7 F20）。帳單那一份（同一次提交、先於這一份）帶了討債或回收員的觸發點，
 * 這一週就不擲上門：什麼都不補（使用者 2026-12-26）。
 */
export function visitBefore(state: GameState, draft: ReportDraft): { changes: Change[]; triggers: ReportTrigger[]; lines: string[] } | undefined {
  const mark = draft.timeline[0]?.data?.[MARK] as Mark | undefined
  if (!mark?.visits) return undefined
  const at = toMinutes(mark.to)
  const collected = state.reports.some((r) => r.action === 'bill.settle' && toMinutes(r.time.end) === at && (r.triggers ?? []).some((t) => t.point === 'bill_recovery' || t.where?.debt === true))
  return collected ? undefined : { changes: [], ...mark.visits }
}

/** report.before：帶記號的草稿，用提交當下的狀態重算變更（和草稿的文字、觸發點是同一批事，只是不讀舊的狀態）。 */
export function peopleChanges(k: Kernel, state: GameState, draft: ReportDraft): Change[] | undefined {
  const mark = draft.timeline[0]?.data?.[MARK] as Mark | undefined
  if (!mark || (mark.part !== 'guests' && mark.part !== 'main')) return undefined
  const plan = mark.part === 'guests' ? planGuests(k, state, mark.to) : planPeople(k, state, mark.from, mark.to, false, { drops: mark.drops ?? [], hacks: mark.hacks ?? [] })
  const changes = [...plan.changes]
  if (mark.rolled) changes.push({ op: 'rng', advance: 1 })
  return changes.length > 0 ? changes : undefined
}
