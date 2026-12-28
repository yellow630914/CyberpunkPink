// L6 功能 mech：整備與備援路線共用的小東西——名字、週與週一、錢從哪裡付、檢定的 DC 與擲法、站在哪種修理的地方。
// CRAFTING 15.2、15.3；ITEMS 14.6；工單 M6-mech-garage。純函式（不改狀態）。

import type { ActorId, AttrId, CheckRoll, GameState, Kernel } from '../../core'
import { checkParts, checkPassChance, dcFor, formatAmount, rollCheck, syncRuleOf, toMinutes, weeklyRule } from '../../core'
import type { Service } from './garage_rules'
import { SERVICES } from './garage_rules'
import { serviceHere } from './carry'
import { frameOf, mechRules } from './model'
import type { MechUnit } from './own'
import { framePrice, repairCoef } from './parts'
import { traitIds } from './traits'

export const nameOf = (state: Pick<GameState, 'actors'>, id: string): string => state.actors[id]?.name ?? id

const round = (n: number): number => Math.round(n + 1e-9)
/** 級（1～5）換成表的位置。 */
export const gradeIndex = (grade: number, len = 5): number => Math.max(0, Math.min(len - 1, Math.floor(grade) - 1))

// ---- 週與週一 ----

/** 現在是遊戲的第幾週（第 1 個週一 06:00 起算第 1 週；第一個週一之前是 0）。 */
export function weekOf(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): number {
  const rule = weeklyRule(k.timeRules)
  return Math.max(0, Math.floor((toMinutes(state.time) - rule.offset) / rule.every) + 1)
}

/** 第 week 週的週一（總分鐘；和 bills 的 week 同一個算法）。 */
export function mondayOf(k: Pick<Kernel, 'timeRules'>, week: number): number {
  const rule = weeklyRule(k.timeRules)
  return rule.offset + (week - 1) * rule.every
}

/** 這一刻（總分鐘）之後的第一個週一（總分鐘；剛好站在週一上的不算，同 crossings 的規矩）。 */
export function firstMondayAfter(k: Pick<Kernel, 'timeRules'>, minutes: number): number {
  const rule = weeklyRule(k.timeRules)
  return (Math.floor((minutes - rule.offset) / rule.every) + 1) * rule.every + rule.offset
}

// ---- 錢 ----

export type Pool = 'cred' | 'cash'

/** 付哪一種錢：指定了就用那一種，沒指定先帳戶、不夠再現金；都不夠回傳 null。 */
export function payPool(money: GameState['money'], amount: number, pool?: Pool): Pool | null {
  if (amount <= 0) return pool ?? 'cred'
  if (pool) return money[pool] >= amount ? pool : null
  return money.cred >= amount ? 'cred' : money.cash >= amount ? 'cash' : null
}

/** 錢不夠的句子；夠是 null。 */
export function moneyBlock(state: Pick<GameState, 'money'>, amount: number, pool?: Pool, what = '費用'): string | null {
  if (amount <= 0 || payPool(state.money, amount, pool)) return null
  return pool
    ? `${what}要 C$${formatAmount(amount)}，${pool === 'cred' ? '帳戶' : '現金'}只有 C$${formatAmount(state.money[pool])}。`
    : `${what}要 C$${formatAmount(amount)}，帳戶有 C$${formatAmount(state.money.cred)}、現金有 C$${formatAmount(state.money.cash)}，都不夠。`
}

// ---- 每週的整備費 ----

/** 一具機甲每週的整備費：那一級每週的固定開銷 × upkeep_rate × 修理係數（LIFE 1.3；CRAFTING 15.2），四捨五入到整數。 */
export function upkeepAmount(k: Pick<Kernel, 'content'>, m: Pick<MechUnit, 'frame' | 'grade'>): number {
  const rules = mechRules(k)
  return round(rules.upkeep_base[gradeIndex(m.grade)]! * rules.upkeep_rate * repairCoef(frameOf(k, m.frame)))
}

/**
 * 這一具這個週一要不要收帳（整備費與器靈訂閱共用；W84、W85）：機師不在存檔、被扣押、取得之後的第一個週一、夥伴離隊（不在名冊上）都不收。
 */
export function billableAt(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, m: Pick<MechUnit, 'pilot' | 'where' | 'since'>, monday: number): boolean {
  if (!state.actors[m.pilot]) return false
  if (m.where === 'seized') return false
  if (monday <= firstMondayAfter(k, m.since)) return false
  return inRoster(k, state, m.pilot)
}

// ---- 器靈訂閱 ----

/** 這具有沒有器靈訂閱：骨架是有器靈訂閱的牌子（規則表 spirit_brands；崑崙），而且帶器靈招牌（spirit）。沒有器靈的型號不收（使用者裁決 2026-12-04）。 */
export function spiritBranded(k: Pick<Kernel, 'content'>, m: Pick<MechUnit, 'frame'>): boolean {
  const frame = frameOf(k, m.frame)
  const brand = frame?.brand
  return !!brand && mechRules(k).spirit_brands.includes(brand) && traitIds(frame?.traits).includes('spirit')
}

/** 一具機甲每週的器靈訂閱：骨架價 × spirit_rate，四捨五入到整數（義體訂閱同一個取法）；沒有這個牌子是 0。 */
export function spiritAmount(k: Pick<Kernel, 'content'>, m: Pick<MechUnit, 'frame'>): number {
  if (!spiritBranded(k, m)) return 0
  return Math.max(0, round(framePrice(frameOf(k, m.frame)) * mechRules(k).spirit_rate))
}

/** 器靈現在不說話：有器靈訂閱的牌子、而且欠著或被玩家停掉。 */
export const spiritLapsed = (k: Pick<Kernel, 'content'>, m: Pick<MechUnit, 'frame' | 'spirit_owed' | 'spirit_stopped'>): boolean =>
  spiritBranded(k, m) && ((m.spirit_owed ?? 0) > 0 || m.spirit_stopped === true)

// ---- 檢定 ----

/** 檢定的 DC：check_dc.base ＋ 級 × per_grade，再照存檔的難度規則調（dcFor）。 */
export function checkDc(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>, grade: number): number {
  const r = mechRules(k).check_dc
  return dcFor(r.base + r.per_grade * grade, state.rules)
}

/** 基本功對的屬性：內容的 skill 寫的，沒有就用這幾個的預設（機械 tech、同步 resolve、交涉 charm）。 */
export function attrOfSkill(k: Pick<Kernel, 'content'>, skill: string): AttrId {
  const fromContent = k.content.hasKind('skill') ? (k.content.get('skill', skill) as { attr?: unknown } | undefined)?.attr : undefined
  const fallback: Record<string, AttrId> = { mechanics: 'tech', sync: 'resolve', negotiate: 'charm' }
  return (typeof fromContent === 'string' ? fromContent : (fallback[skill] ?? 'tech')) as AttrId
}

export interface CheckPlan {
  by: ActorId
  skill: string
  dc: number
  bonus: number
  /** 過關（成功與大成功）的機率，0～1 */
  chance: number
}

/** 預覽一次檢定：加值與機率（不擲）。 */
export function planCheck(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, by: ActorId, skill: string, dc: number, tags: string[]): CheckPlan | null {
  if (!state.actors[by]) return null
  const parts = checkParts(k.stats, state, by, { attr: attrOfSkill(k, skill), skill, tags })
  const bonus = parts.reduce((s, p) => s + p.value, 0)
  return { by, skill, dc, bonus, chance: checkPassChance(bonus, dc) }
}

/** 擲一次（骰面從存檔的亂數導出；purpose 不同骰面就不同；報告要多一筆 rng 變更）。 */
export function rollOnce(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, by: ActorId, skill: string, dc: number, purpose: string, tags: string[], reroll = 0): CheckRoll {
  return rollCheck(k.stats, state, { actor: by, attr: attrOfSkill(k, skill), skill, dc, purpose, tags, reroll })
}
/** 同步檢定（W6、W15）：主角用基本功 sync；夥伴與名冊成員的同步是機師路數的階，把基本功的差補上。 */
export function planSync(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, by: ActorId, dc: number, tags: string[], sync: number): CheckPlan | null {
  const a = state.actors[by]
  if (!a) return null
  const skill = syncRuleOf(k.content).skill
  const parts = checkParts(k.stats, state, by, { attr: attrOfSkill(k, skill), skill, tags }, [{ label: '機師路數', value: sync - (a.skills[skill] ?? 0), source: 'situation' }])
  const bonus = parts.reduce((s, p) => s + p.value, 0)
  return { by, skill, dc, bonus, chance: checkPassChance(bonus, dc) }
}

/** 擲同步（骰面照 purpose 導出）。 */
export function rollSync(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, by: ActorId, dc: number, purpose: string, sync: number, tags: string[] = ['sync']): CheckRoll {
  const a = state.actors[by]
  const skill = syncRuleOf(k.content).skill
  return rollCheck(k.stats, state, { actor: by, attr: attrOfSkill(k, skill), skill, dc, purpose, tags, situation: [{ label: '機師路數', value: sync - (a?.skills[skill] ?? 0), source: 'situation' }] })
}
export const passed = (r: CheckRoll): boolean => r.degree === 'critical' || r.degree === 'success'

// ---- 站在哪種修理的地方 ----

const ctxOf = (k: Pick<Kernel, 'stats' | 'timeRules'>, state: GameState) => ({ state, stats: k.stats, timeRules: k.timeRules })

/** 家園有裝（有人註冊 home_use）。 */
export const homeInstalled = (k: Pick<Kernel, 'conditions'>): boolean => k.conditions.kinds().includes('home_use')

/** 人在住處、而且那一處有一間房現在的用途是車庫（擺了整備架）。 */
export function rackHere(k: Kernel, state: GameState): boolean {
  if (!homeInstalled(k) || !k.conditions.kinds().includes('at_home')) return false
  return k.conditions.test({ kind: 'at_home', use: 'garage' }, ctxOf(k, state))
}

/** 自己的任何一處住處（家或另外租的）有沒有車庫（home_use；不問人在不在）：沒有家園的功能就沒有。只看家的話，另外租的車庫擺了整備架也放不進去（fix-v017 F14）。 */
export function hasGarage(k: Kernel, state: GameState): boolean {
  return homeInstalled(k) && k.conditions.test({ kind: 'home_use', use: 'garage', base: 'any' }, ctxOf(k, state))
}

/**
 * 機甲停在車庫裡，但自己的住處已經沒有車庫了（退租、搬走整備架）：現在站的地方拿不拿得出來。東西跟著搬到剩下的住處，所以站在任何一處自己的住處就拿得到；
 * 一處住處都沒有的時候在哪裡都拿得到（機甲不能卡在車庫出不來）。
 */
export function garageLostHere(k: Kernel, state: GameState): boolean {
  const ask = (kind: string): boolean => k.conditions.kinds().includes(kind) && k.conditions.test({ kind }, ctxOf(k, state))
  return !ask('has_home') || ask('at_home')
}

/** 修理的地方：家裡的整備架（rack）與設施種類的 mech_service（修車廠 shop、整備坑 yard、原廠 factory）。 */
export function servicesHere(k: Kernel, state: GameState): Array<{ service: Service; name: string }> {
  const out: Array<{ service: Service; name: string }> = []
  if (rackHere(k, state)) out.push({ service: 'rack', name: '自己的整備架' })
  for (const s of SERVICES) {
    if (s === 'rack') continue
    const name = serviceHere(k, state, s)
    if (name) out.push({ service: s, name })
  }
  return out
}

/** 這個機師現在算不算在名冊上（條件 in_roster 有人註冊才問；沒有人註冊就當作在）。主角永遠算。 */
export function inRoster(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, who: string): boolean {
  if (who === state.pc) return true
  if (!k.conditions.kinds().includes('in_roster')) return true
  return k.conditions.test({ kind: 'in_roster', who }, ctxOf(k, state))
}
