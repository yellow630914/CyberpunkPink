// L6 功能 away 的擲骰與錢（FIXER 第 7 節；COMMISSIONS 6.4；dev/adr/0020 V44、V45；dev/work/M5-away.md「要做的」3）。
//   1d20 ＋ 他在那件事的基本功裡最高的 ＋ 分量修正（他的路數在那個戰場是強、中、弱）＋ 隊上的人面階數（與派工網這類加值，看隊上合計最高的一個）　對　10 ＋ 等級 × 2
//   超過 5 以上（或自然 20）：全額的錢，另帶回一樣東西；成功：全額；失敗：一半；自然 1（可靠度低於 40 的人 1～2）：出事，沒有錢。
// 骰面是「存檔種子＋週次＋角色 id」的固定亂數：同一週問幾次都一樣，也不推進存檔的游標。純函式。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { Rng, computeDegree, hash32, isRecord, meterOf, pathTierOf } from '../../core'
import type { AwayRules, AwayTermsAnswer, Face, OutEntry, Outcome } from './model'
import { isText } from './model'

const own = (o: object | undefined, key: string): boolean => !!o && Object.hasOwn(o, key)

/** 骰面：同一局、同一週、同一個人永遠一樣。 */
export const naturalOf = (state: Pick<GameState, 'rng'>, week: number, who: string): number => new Rng(hash32(state.rng.seed, 'away', week, who)).int(1, 20)

/** 固定亂數的另一顆（出事選哪一種、帶回哪一樣）：用途不同、同一週同一個人永遠一樣。 */
export const rngOf = (state: Pick<GameState, 'rng'>, purpose: string, week: number, who: string): Rng => new Rng(hash32(state.rng.seed, purpose, week, who))

const LEVEL_OF: Record<string, keyof AwayRules['aux_bonus']> = { strong: 'strong', strong_support: 'strong', mid: 'mid', weak: 'weak', none: 'none' }

/** 這個人最強的一條路數在這個戰場的分量修正（沒有路數、路數查不到、格式不對都是 0）。 */
export function pathBonus(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors'>, who: string, face: Face, rules: Pick<AwayRules, 'aux_bonus'>): number {
  const raw = own(state.actors, who) ? state.actors[who]!.ext.paths : undefined
  if (!Array.isArray(raw)) return 0
  let best = 0
  for (const row of raw) {
    if (!isRecord(row) || !isText(row.path)) continue
    const domains = k.content.get<ContentEntry & { domains?: unknown }>('path', row.path)?.domains
    const level = isRecord(domains) && typeof domains[face] === 'string' ? LEVEL_OF[domains[face] as string] : undefined
    if (level !== undefined) best = Math.max(best, rules.aux_bonus[level])
  }
  return best
}

/** 這個人的人面階數（路數是 face.path，或那一條路數所屬的樹是 face.tree；衍生數值 face_tier 有人註冊也算，取大的）。沒有這個人是 0。 */
export function faceTierOf(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, who: string | null, rules: Pick<AwayRules, 'face'>): number {
  if (!who || !own(state.actors, who)) return 0
  let tier = pathTierOf(k, state, who, rules.face.path) // 主角學的也算
  const raw = state.actors[who]!.ext.paths
  if (Array.isArray(raw)) {
    for (const r of raw) {
      if (!isRecord(r) || !isText(r.path) || !Number.isSafeInteger(r.tier)) continue
      if (r.path === rules.face.path || k.content.get<ContentEntry & { tree?: unknown }>('path', r.path)?.tree === rules.face.tree) tier = Math.max(tier, r.tier as number)
    }
  }
  if (k.stats.hasStat('face_tier')) tier = Math.max(tier, k.stats.stat(state, who, 'face_tier'))
  return Math.max(0, tier)
}

/** 這個人的可靠度（衍生數值 roster_reliability，名冊定義；沒有人定義就是規則的預設）。 */
export function reliabilityOf(k: Pick<Kernel, 'stats'>, state: GameState, who: string, rules: Pick<AwayRules, 'reliability_default'>): number {
  return k.stats.hasStat('roster_reliability') && own(state.actors, who) ? k.stats.stat(state, who, 'roster_reliability') : rules.reliability_default
}

/** 他在這幾項基本功裡最高的（同級取先列的）。沒有一項有等級時回傳第一項、等級 0。 */
export function bestSkill(state: Pick<GameState, 'actors'>, who: string, skills: string[]): { skill: string; level: number } {
  const a = own(state.actors, who) ? state.actors[who] : undefined
  let best = { skill: skills[0] ?? '', level: 0 }
  for (const s of skills) {
    const level = a?.skills[s] ?? 0
    if (level > best.level) best = { skill: s, level }
  }
  return best
}

export const dcOf = (rules: AwayRules, grade: number): number => rules.dc_base + Math.max(1, grade) * rules.dc_per_grade

/** 擲出 natural 這個骰面的結果：自然 1（可靠度低的 1～2）出事；超過 5 以上或自然 20 是大成功；成功；其餘失敗。 */
export function outcomeOf(natural: number, total: number, dc: number, mishapUpTo: number): Outcome {
  if (natural <= mishapUpTo) return 'mishap'
  const degree = computeDegree(natural, total, dc)
  return degree === 'critical' ? 'great' : degree === 'success' ? 'success' : 'fail'
}

export interface AwaySum {
  skill: string
  skill_level: number
  path: number
  /** 隊上安排派工的那一個（deskOf）的人面階數 */
  face_tier: number
  /** 同一個人的衍生數值 away_roll（派工網的 +2、掮客共鳴 5 的 +2；M7-skill-keys K5），是 0 時不寫 */
  pc?: number
  /** 骰面以外的加值合計 */
  bonus: number
  dc: number
  reliability: number
  /** 自然幾以下算出事（1，可靠度低時 2） */
  mishap_up_to: number
}

/** 派工擲骰的加值（隊上的人的衍生數值，away 定義、基礎 0；技能、共鳴與裝備加 provider）。 */
export const AWAY_ROLL = 'away_roll'

/** 安排派工的人帶來的加值：人面階數與 away_roll。 */
export interface Desk { face: number; roll: number }

/**
 * 隊上安排派工的那一個：主角與現在隊伍裡的人，各自把人面階數與 away_roll 加起來，取合計最高的一個，不加總；一樣高看主角（使用者 2026-12-28；G13）。
 * 只看現在隊上有誰：派出去的人要先離隊，所以自己的不算；預覽與週一的結算都是問的那一刻。
 */
export function deskOf(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, rules: Pick<AwayRules, 'face'>): Desk {
  let best: Desk = { face: 0, roll: 0 }
  for (const id of new Set([...(state.pc ? [state.pc] : []), ...state.party])) {
    if (!own(state.actors, id)) continue
    const one = { face: faceTierOf(k, state, id, rules), roll: k.stats.hasStat(AWAY_ROLL) ? k.stats.stat(state, id, AWAY_ROLL) : 0 }
    if (one.face + one.roll > best.face + best.roll) best = one
  }
  return best
}

/** 這個人做這一件事的算式（不含骰面）。desk 是同一份狀態算好的 deskOf（畫面一次問很多件事），沒給就現算。 */
export function sumOf(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, who: string, e: Pick<OutEntry, 'skills' | 'face' | 'grade'>, rules: AwayRules, desk: Desk = deskOf(k, state, rules)): AwaySum {
  const s = bestSkill(state, who, e.skills)
  const path = pathBonus(k, state, who, e.face, rules)
  const reliability = reliabilityOf(k, state, who, rules)
  return {
    skill: s.skill, skill_level: s.level, path, face_tier: desk.face, ...(desk.roll ? { pc: desk.roll } : {}), bonus: s.level + path + desk.face + desk.roll, dc: dcOf(rules, e.grade),
    reliability, mishap_up_to: reliability < rules.reliability_low ? 2 : 1,
  }
}

export interface AwayRoll extends AwaySum {
  who: string
  natural: number
  total: number
  outcome: Outcome
}

/** 這一週這個人的結果（固定亂數；標成出事的一定是出事）。 */
export function rollOf(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, week: number, who: string, e: OutEntry, rules: AwayRules): AwayRoll {
  const sum = sumOf(k, state, who, e, rules)
  const natural = naturalOf(state, week, who)
  const total = natural + sum.bonus
  return { ...sum, who, natural, total, outcome: e.trouble ? 'mishap' : outcomeOf(natural, total, sum.dc, sum.mishap_up_to) }
}

export interface Payout {
  /** 整件事乘過結果之後的錢（還沒分） */
  gross: number
  /** 他拿走的（出場費，不夠扣到 0；或契約的分成） */
  fee: number
  /** 歸你的 */
  mine: number
  /** 契約那一邊的名目（收入的名字後面加它） */
  label?: string
}

/** 錢怎麼分：契約人（away.terms 回了 fee_share）他拿 fee_share 成、不扣出場費；自由的人扣出場費（free 的不扣、不夠扣到 0）。 */
export function payoutOf(k: Pick<Kernel, 'stats'>, state: GameState, who: string, e: { pay: number; free?: boolean }, outcome: Outcome, terms: AwayTermsAnswer | null, rules: AwayRules): Payout {
  const gross = Math.max(0, Math.floor(e.pay * rules.money[outcome]))
  if (terms?.fee_share !== undefined) {
    const mine = Math.floor(gross * (1 - terms.fee_share))
    return { gross, fee: gross - mine, mine, label: terms.label }
  }
  const fee = e.free || gross === 0 || !k.stats.hasStat('roster_fee') || !own(state.actors, who) ? 0 : Math.min(gross, Math.max(0, Math.floor(k.stats.stat(state, who, 'roster_fee'))))
  return { gross, fee, mine: gross - fee, ...(terms ? { label: terms.label } : {}) }
}

/** 他的出場費（預覽用：沒有 roster_fee 當 0）。 */
export const feeOfPerson = (k: Pick<Kernel, 'stats'>, state: GameState, who: string): number => (k.stats.hasStat('roster_fee') && own(state.actors, who) ? Math.max(0, Math.floor(k.stats.stat(state, who, 'roster_fee'))) : 0)

export const loyaltyOf = (k: Pick<Kernel, 'meters'>, state: GameState, who: string): number => (k.meters.has('loyalty') ? meterOf(k, state, 'loyalty', who) : 0)
