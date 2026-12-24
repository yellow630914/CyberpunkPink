// L6 功能 home：家園人手的後果與熟人主動上門（M7-npc-gaps；DOWNTIME 7.8 家務表、7.9 主動上門；dev/work/M7-npc-gaps.md 第一、二節）。
//   主動上門  每個週一擲一次：親密度夠的熟人來找主角（在家就坐下來，不在家就留話）；擲骰與挑人只在 time.passed，結果進草稿的記號，report.before 照記號套變更。
//   帳房      每週帳單多一個收入項「帳房從保險箱墊付」，結算時從保險箱扣同樣的錢。
//   看門的    付成了的那一週，雇的時候指定的勢力好感 +guard_favor。
//   耳目      雇的時候擲出的 spy 旗標：在職期間讓職位指定的勢力視同「知道你的家」（上門機率的曝光倍率）；不告訴玩家。
//   機娘被駭  每個週一擲 hack_pct：中了就外洩給敵對值最高的勢力、看家失靈；換同人韌體（reflash）才清得掉。
// 擲骰一律「存檔種子＋用途」的雜湊，不動亂數游標（草稿與 report.before 各算一次也一樣）。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, Rng, busyBy, formatAmount, hash32, meterOf } from '../../core'
import { visitorLoad } from './guests'
import { nameOf } from './lodge'
import type { Base, HomeState, StaffRow } from './model'
import { homeRules, readHome, staffJob, writeHome } from './model'
import { draftOf } from './draft'
import { hasJobEffect, residentsOf } from './people'

// ---- 主動上門 ----

export interface Drop {
  /** 這個週一的總分鐘 */
  at: number
  npc: string
  /** 主角這時在家裡（在家就坐下來，不在就留話） */
  inside: boolean
  /** 待幾小時（在家才有） */
  hours?: number
}

/** 主角現在在這個家裡（家的圖上）。 */
export function insideHere(h: HomeState, state: GameState, b: Pick<Base, 'id'>): boolean {
  return !!h.inside && h.inside.base === b.id && state.maps.at?.map === h.inside.map
}

/**
 * 這個週一誰來找主角（沒有人來是 null）：候選＝親密度 ≥ dropin_affinity、查得到、不是主角與隊友、沒有 busy、沒在躲風頭或被抓、不是住戶或訪客；
 * 先擲 dropin_pct（%），中了從候選裡雜湊取最小。門鎖被換掉或不是家的處不來。affOf 讓呼叫的人加上這一段時間裡還沒寫進狀態的親密度變化。
 */
export function pickDropin(k: Kernel, state: GameState, h: HomeState, b: Base, at: number, affOf: (npc: string) => number): Drop | null {
  const r = homeRules(k).people
  if (!b.home || b.locked || !k.meters.has('affinity') || r.dropin_pct <= 0) return null
  const here = new Set([...b.visitors.map((v) => v.npc), ...residentsOf(k, state, b).map((p) => p.npc)])
  const gone = (id: string): boolean => state.actors[id]!.conditions.some((c) => (c.id === 'lying_low' || c.id === 'arrested') && (c.until === undefined || c.until > at))
  const ids = Object.keys(state.meters.affinity ?? {}).sort().filter((id) => (
    id !== state.pc && !state.party.includes(id) && Object.hasOwn(state.actors, id) && !here.has(id) && !busyBy(state, id, at) && !gone(id) && affOf(id) >= r.dropin_affinity
  ))
  if (ids.length === 0) return null
  if (new Rng(hash32(state.rng.seed, 'home.dropin', at)).int(1, 100) > r.dropin_pct) return null
  let best = ids[0]!
  let bestHash = hash32(state.rng.seed, 'home.dropin.who', at, best)
  for (const id of ids.slice(1)) {
    const v = hash32(state.rng.seed, 'home.dropin.who', at, id)
    if (v < bestHash) {
      best = id
      bestHash = v
    }
  }
  const inside = insideHere(h, state, b)
  if (!inside || visitorLoad(k, b, at).now >= visitorLoad(k, b, at).cap) return { at, npc: best, inside: false }
  return { at, npc: best, inside: true, hours: new Rng(hash32(state.rng.seed, 'home.dropin.hours', at, best)).int(r.visit_hours[0], r.visit_hours[1]) }
}

/** 套用一次主動上門：在家的加進訪客（待 hours 小時，從這個週一算起）。回傳有沒有改家園狀態。 */
export function applyDropin(b: Base, d: Drop): boolean {
  if (!d.inside || d.hours === undefined || b.visitors.some((v) => v.npc === d.npc)) return false
  b.visitors.push({ npc: d.npc, until: d.at + d.hours * 60 })
  return true
}

/** 主動上門的固定句子（AI 關著時就是這一句；B3 可以拿拍子 tag home.dropin 的 data 去寫別的）。 */
export const dropinText = (state: Pick<GameState, 'actors'>, d: Drop): string => (
  d.inside ? `${nameOf(state, d.npc)}順路來找你，在客廳坐下了，會待 ${d.hours} 小時。` : `${nameOf(state, d.npc)}來敲過你家的門，你不在，留了話就走了。`
)

// ---- 耳目與被駭：外洩給誰 ----

/** 敵對值最高的勢力（要大於 0；同值取 id 小的）；沒有量表或勢力就沒有。 */
function topHostile(k: Kernel, state: GameState): string | null {
  if (!k.meters.has('hostility')) return null
  let best: { id: string; v: number } | null = null
  for (const id of Object.keys(state.meters.hostility ?? {}).sort()) {
    const v = meterOf(k, state, 'hostility', id)
    if (v > 0 && (!best || v > best.v)) best = { id, v }
  }
  return best?.id ?? null
}

/**
 * 這個家現在有哪些勢力透過家務知道你的家：耳目（spy 旗標、沒換過同人韌體，職位指定的 spy_for）、被駭的機娘（敵對值最高的勢力）。
 * 上門機率的式子把它們視同曝光；玩家看不到這份名單（visitChance 的 exposed 只反映真的曝光）。
 */
export function leakFactions(k: Kernel, state: GameState, b: Base): string[] {
  const out = new Set<string>()
  let top: string | null | undefined
  for (const row of b.staff) {
    if (row.firmware === 'doujin') continue
    const job = staffJob(k, row.job)
    if (row.spy === true && job?.spy_for) out.add(job.spy_for)
    if (row.hacked === true) {
      top ??= topHostile(k, state)
      if (top) out.add(top)
    }
  }
  return [...out].sort()
}

/** 這個週一哪些家用機娘被駭（回傳那幾筆家務的 id）：在職、可被駭（職位 hackable）、沒換過同人韌體、還沒被駭，各擲 hack_pct %。 */
export function rollHacks(k: Kernel, state: GameState, b: Base, at: number): string[] {
  const pct = homeRules(k).people.hack_pct
  if (pct <= 0) return []
  return b.staff.filter((row) => staffJob(k, row.job)?.hackable === true && row.hacked !== true && row.firmware !== 'doujin'
    && new Rng(hash32(state.rng.seed, 'home.hack', at, row.id)).int(1, 100) <= pct).map((row) => row.id)
}

export const hackText = '家用機娘的韌體紀錄裡多了一筆你沒做過的更新。'

// ---- 換同人韌體 ----

export const REFLASH_ACTION = 'home.staff'

const hackableRow = (k: Kernel, b: Base, id: string): StaffRow | undefined => {
  const row = b.staff.find((s) => s.id === id) ?? b.staff.find((s) => s.job === id)
  return row && staffJob(k, row.job)?.hackable === true ? row : undefined
}

/** 換同人韌體現在行不行；行是 null。id 是那一筆家務的編號，或職位的 id。 */
export function reflashBlock(k: Kernel, state: GameState, id: string): string | null {
  const h = readHome(state)
  const b = h.main ? h.bases[h.main] : undefined
  if (!b || b.level < 1) return '你沒有自己的家。'
  const act = k.activity.blockOf(state, `commit:${REFLASH_ACTION}`)
  if (act) return act
  const row = hackableRow(k, b, id)
  if (!row) return `你沒有請可以換韌體的家務（「${id}」）。`
  if (row.firmware === 'doujin') return '已經換成同人韌體了。'
  const cost = homeRules(k).people.reflash_cost
  if (state.money.cred + state.money.cash < cost) return `換同人韌體要 ${formatAmount(cost)}，你的錢不夠。`
  return null
}

/** 換同人韌體：花 reflash_cost（先扣帳戶，不夠扣現金）；之後不再被駭、被駭與耳目的旗標清掉。報告 home.staff（deal，result reflashed）。 */
export function reflashDraft(k: Kernel, state: GameState, id: string): ReportDraft {
  const block = reflashBlock(k, state, id)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[h.main!]!
  const row = hackableRow(k, b, id)!
  const wasHacked = row.hacked === true
  row.firmware = 'doujin'
  delete row.hacked
  delete row.spy
  const cost = homeRules(k).people.reflash_cost
  const fromCred = Math.min(state.money.cred, cost)
  const changes: Change[] = [writeHome(h)]
  if (fromCred > 0) changes.push({ op: 'cred', delta: -fromCred })
  if (cost - fromCred > 0) changes.push({ op: 'cash', delta: -(cost - fromCred) })
  const name = staffJob(k, row.job)?.name ?? row.job
  return draftOf(state, REFLASH_ACTION, changes, 'reflashed', `你替${name}換上同人韌體，花了 ${formatAmount(cost)}（${[fromCred > 0 ? `帳戶 ${formatAmount(fromCred)}` : '', cost > fromCred ? `現金 ${formatAmount(cost - fromCred)}` : ''].filter((x) => x !== '').join('、')}）${wasHacked ? '，那筆來路不明的更新被清掉了' : ''}；以後不會再往外回報。`, { kind: 'deal', data: { id: row.id, job: row.job, cost, wasHacked } })
}

// ---- 帳房與看門的：每週帳單 ----

export const CLERK_LINE = 'home:clerk'

type DueLine = { kind: string; amount: number; pay: string }

/**
 * 帳房從保險箱墊付（M7-npc-gaps）：有帳房在任而且保險箱裡有現金晶片時，帳戶不夠付家的帳單（房租與家務工錢，乘帳單倍率）的那一段，從保險箱補進來。
 * 回傳一個收入項（金額是 0 就沒有）。lines 是家這一週的所有項目。
 */
export function clerkLine(k: Kernel, state: GameState, lines: readonly DueLine[]): { id: string; owner: string; name: string; kind: 'income'; amount: number; order: number; pay: 'cred' } | null {
  const h = readHome(state)
  const b = h.main ? h.bases[h.main] : undefined
  if (!b || b.safe_cash <= 0 || !hasJobEffect(k, state, b, 'chores')) return null
  const mult = state.rules.billMult
  const due = lines.filter((l) => l.kind === 'due' && (l.pay === 'cred' || l.pay === 'either')).reduce((n, l) => n + Math.round(l.amount * mult), 0)
  const amount = Math.min(b.safe_cash, Math.max(0, due - state.money.cred))
  return amount > 0 ? { id: CLERK_LINE, owner: 'home', name: '帳房從保險箱墊付', kind: 'income', amount, order: 1, pay: 'cred' } : null
}

type Settled = { id: string; owner: string; paid: number; unpaid: number; skipped?: true }

/** 結算完：墊付入帳了就從保險箱扣同樣的錢（寫在呼叫的人給的那一份家園狀態上）。回傳有沒有改。 */
export function clerkSettled(h: HomeState, lines: readonly Settled[]): boolean {
  const b = h.main ? h.bases[h.main] : undefined
  const line = lines.find((l) => l.owner === 'home' && l.id === CLERK_LINE)
  if (!b || !line || line.paid <= 0) return false
  b.safe_cash = Math.max(0, b.safe_cash - line.paid)
  return true
}

/** 看門的那一項付成了：雇的時候指定（或職位資料）的勢力好感 +guard_favor。 */
export function guardSettled(k: Kernel, state: GameState, lines: readonly Settled[]): Change[] {
  const h = readHome(state)
  const b = h.main ? h.bases[h.main] : undefined
  const favor = homeRules(k).people.guard_favor
  if (!b || favor === 0 || !k.meters.has('favor')) return []
  const out: Change[] = []
  for (const row of b.staff) {
    const job = staffJob(k, row.job)
    if (!job || (job.effect.key !== 'guard' && job.alt?.key !== 'guard')) continue
    const line = lines.find((l) => l.owner === 'home' && l.id === `staff:${row.id}`)
    const faction = row.faction ?? job.faction
    if (!line || line.skipped || line.paid <= 0 || !faction || !k.content.has('faction', faction)) continue
    out.push({ op: 'meter', kind: 'favor', key: faction, delta: favor })
  }
  return out
}
