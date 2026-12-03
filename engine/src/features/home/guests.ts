// L6 功能 home：訪客（M5-home-people；DOWNTIME 7.9 節）：帶人回來、送走、過夜、到時間離開。
// 帶人回來：主動行動，魅力＋交涉或誘惑，DC = 16 − ⌊親密度 ÷ 10⌋，擺設的風格合他的偏好再 −2（呼叫的人說合不合：style），事先約好（invited）不用擲；
//   「人在外面、和那個人在同一處」由呼叫的人保證，這裡只擲 DC、查同時在場的上限（床位加訪客座）。零級的地方不經過這裡。
// 在家 2～4 小時（固定亂數）：到時間（time.passed）離開，親密度 +1～+3，舒適度到「精神飽滿」再 +1。
// 過夜：要有空床，或同床（shared）；報告帶觸發點 home_overnight（同床會不會走到成人場景不在這裡判定）。
// 報告 home.guest（social）。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, Rng, hash32, meterOf, toMinutes } from '../../core'
import { comfortOf } from './comfort'
import { NO_DATA, homeBlock, knownPerson, nameOf, passed, rollSocial, rolledDraft, socialOdds } from './lodge'
import type { SocialOdds } from './lodge'
import { homeRules, readHome, writeHome } from './model'
import type { Base, HomeState } from './model'
import { draftOf } from './draft'
import { bedsOf, residentsOf, seatsOf, sleepersOf, visitorCap } from './people'

export const GUEST_ACTION = 'home.guest'
export const OVERNIGHT_POINT = 'home_overnight'

const MORNING = 8 * 60

/** 下一個早上 8 點（總分鐘；過夜的訪客待到那時）。 */
export const nextMorning = (now: number): number => (Math.floor((now - MORNING) / 1440) + 1) * 1440 + MORNING

export interface BringOpts {
  /** 事先約好（事件）：不用擲 */
  invited?: boolean
  /** 擺設的風格合他的偏好：DC −2（偏好由內容決定，呼叫的人說） */
  style?: boolean
  skill?: string
}

/** 帶這個人回來的 DC 與機率；問不了是 null。 */
export function bringChance(k: Kernel, state: GameState, npc: string, o: BringOpts = {}): SocialOdds | null {
  if (!state.pc || !knownPerson(k, state, npc, ['affinity'])) return null
  const r = homeRules(k).people
  const dc = r.bring_dc - Math.floor(meterOf(k, state, 'affinity', npc) / r.bring_per) - (o.style ? r.bring_style : 0)
  return socialOdds(k, state, dc, o.skill)
}

/** 這一刻訪客的上限與現況。 */
export function visitorLoad(k: Kernel, base: Base, now: number): { now: number; cap: number; beds: number; seats: number } {
  return { now: base.visitors.filter((v) => v.until > now).length, cap: visitorCap(k, base), beds: bedsOf(k, base), seats: seatsOf(k, base) }
}

export function bringBlock(k: Kernel, state: GameState, npc: string, o: BringOpts = {}): string | null {
  const home = homeBlock(k, state, GUEST_ACTION)
  if ('why' in home) return home.why
  const b = home.base
  if (!o.invited && !knownPerson(k, state, npc, ['affinity'])) return NO_DATA
  if (!Object.hasOwn(state.actors, npc)) return NO_DATA
  const name = nameOf(state, npc)
  if (b.visitors.some((v) => v.npc === npc)) return `${name}已經在你家了。`
  if (residentsOf(k, state, b).some((p) => p.npc === npc && p.fits)) return `${name}本來就住在這裡。`
  const load = visitorLoad(k, b, toMinutes(state.time))
  if (load.now >= load.cap) return `家裡同時最多容納 ${load.cap} 位訪客（床位 ${load.beds} ＋ 訪客座 ${load.seats}），已經滿了。`
  return null
}

const hoursOf = (state: GameState, purpose: string, range: [number, number]): number => new Rng(hash32(state.rng.seed, state.rng.cursor, purpose)).int(range[0], range[1])

/** 帶人回來：擲一次（事先約好的不擲），成功就出現在家裡，待 2～4 小時。報告 home.guest。 */
export function bringDraft(k: Kernel, state: GameState, npc: string, o: BringOpts = {}): ReportDraft {
  const block = bringBlock(k, state, npc, o)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[h.main!]!
  const name = nameOf(state, npc)
  const r = homeRules(k).people
  const now = toMinutes(state.time)
  const hours = hoursOf(state, `${GUEST_ACTION}/${npc}/hours`, r.visit_hours)
  const add = (): void => {
    b.visitors.push({ npc, until: now + hours * 60 })
  }
  if (o.invited) {
    add()
    return draftOf(state, GUEST_ACTION, [writeHome(h), { op: 'rng', advance: 1 }], 'welcome', `${name}照約定來了，會待 ${hours} 小時。`, { kind: 'social', data: { npc, hours, invited: true } })
  }
  const odds = bringChance(k, state, npc, o)!
  const roll = rollSocial(k, state, odds.dc, `${GUEST_ACTION}/${npc}/${now}`, o.skill)
  if (passed(roll)) {
    add()
    return rolledDraft(state, GUEST_ACTION, [writeHome(h)], 'welcome', `${name}跟你回家了，會待 ${hours} 小時。`, roll, { npc, hours })
  }
  return rolledDraft(state, GUEST_ACTION, [], 'declined', `${name}沒有答應跟你回家。`, roll, { npc })
}

/** 送走一位訪客（還沒到時間；沒有到時間的親密度加成）。 */
export function seeOffBlock(k: Kernel, state: GameState, npc: string): string | null {
  const home = homeBlock(k, state, GUEST_ACTION)
  if ('why' in home) return home.why
  return home.base.visitors.some((v) => v.npc === npc) ? null : `${nameOf(state, npc)}不在你家。`
}

export function seeOffDraft(k: Kernel, state: GameState, npc: string): ReportDraft {
  const block = seeOffBlock(k, state, npc)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[h.main!]!
  b.visitors = b.visitors.filter((v) => v.npc !== npc)
  return draftOf(state, GUEST_ACTION, [writeHome(h)], 'seen_off', `你把${nameOf(state, npc)}送走了。`, { kind: 'social', data: { npc } })
}

export interface StayOpts {
  /** 同床：不佔床位 */
  shared?: boolean
}

/** 留他過夜現在行不行：要有空床，或同床。 */
export function stayOverBlock(k: Kernel, state: GameState, npc: string, o: StayOpts = {}): string | null {
  const home = homeBlock(k, state, GUEST_ACTION)
  if ('why' in home) return home.why
  const b = home.base
  const name = nameOf(state, npc)
  const v = b.visitors.find((x) => x.npc === npc)
  if (!v) return `${name}不在你家。`
  if (v.overnight) return `${name}已經說好要過夜了。`
  if (!o.shared && sleepersOf(k, state, b) + 1 > bedsOf(k, b)) return `沒有空床給${name}（床位 ${bedsOf(k, b)}，已經睡了 ${sleepersOf(k, state, b)} 個人），只能同床。`
  return null
}

/** 留他過夜：待到隔天早上；報告帶觸發點 home_overnight（where：對象）。 */
export function stayOverDraft(k: Kernel, state: GameState, npc: string, o: StayOpts = {}): ReportDraft {
  const block = stayOverBlock(k, state, npc, o)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[h.main!]!
  const v = b.visitors.find((x) => x.npc === npc)!
  v.overnight = true
  if (o.shared) v.shared = true
  v.until = Math.max(v.until, nextMorning(toMinutes(state.time)))
  const name = nameOf(state, npc)
  return draftOf(state, GUEST_ACTION, [writeHome(h)], 'overnight', `${name}留下來過夜${o.shared ? '，和你同床' : ''}。`, {
    kind: 'social', data: { npc, shared: o.shared === true }, triggers: [{ point: OVERNIGHT_POINT, where: { npc, base: b.id, shared: o.shared === true } }],
  })
}

// ---- 到時間離開（time.passed 掛的處理函式用） ----

export interface VisitEnd {
  npc: string
  gain: number
  /** 舒適度到了門檻多加的 */
  comfort: number
}

/**
 * 到 now 為止該走的訪客：從 h 拿掉，回傳每個人的親密度加成（+1～+3，固定亂數；舒適度到「精神飽滿」再 +1）。
 * state 是這一刻的狀態（算舒適度）。呼叫的人負責把 h 寫回去、把 gain 變成 meter 變更。
 */
export function endVisits(k: Kernel, state: GameState, h: HomeState, now: number): VisitEnd[] {
  const b = h.main ? h.bases[h.main] : undefined
  if (!b) return []
  const gone = b.visitors.filter((v) => v.until <= now)
  if (gone.length === 0) return []
  b.visitors = b.visitors.filter((v) => v.until > now)
  const r = homeRules(k).people
  const tier = comfortOf(k, state, b).tier
  const bonus = tier && tier.index >= r.visit_comfort_tier ? r.visit_comfort_bonus : 0
  return gone.map((v) => ({
    npc: v.npc, gain: new Rng(hash32(state.rng.seed, 'home.visit.gain', v.until, v.npc)).int(r.visit_gain[0], r.visit_gain[1]) + bonus, comfort: bonus,
  }))
}

/** 離開的訪客變更：親密度（有人定義量表才加）。 */
export function endChanges(k: Kernel, ends: VisitEnd[]): Change[] {
  return k.meters.has('affinity') ? ends.filter((e) => e.gain !== 0).map((e): Change => ({ op: 'meter', kind: 'affinity', key: e.npc, delta: e.gain })) : []
}
