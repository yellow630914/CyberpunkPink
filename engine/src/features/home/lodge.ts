// L6 功能 home：住戶的入口（M5-home-people；DOWNTIME 7.8 節「住戶」）：請留宿的名冊成員、請同居、請他搬走。
// 改狀態的入口都是「匯出一個純函式，回傳報告草稿」，不成立丟 ActionBlocked（原因一句一條）。
// 契約人不由這裡加減（住處是契約面板設的：M4 的 Held.home），每次從掛點 home.people 問。
// 共用的小工具（取家、名字、問量表、擲一次社交檢定）也在這裡，staff.ts、guests.ts 用。

import type { Change, CheckRoll, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, checkParts, checkPassChance, effectCtx, meterOf, rollCheck, toMinutes } from '../../core'
import type { Base, Resident, ResidentKind } from './model'
import { homeRules, mainBase, readHome, writeHome } from './model'
import { activityBlock, draftOf } from './draft'
import { limitsOf, residentsOf, roomForResident, weekOf } from './people'

export const NO_DATA = '還沒有這個人的資料。'
export const RESIDENT_ACTION = 'home.resident'

/** 狀況的中文名（原因句用；不露代號） */
export const CONDITION_WORD: Readonly<Record<string, string>> = { injured: '受傷', lying_low: '躲風頭', arrested: '被抓', recovering: '手術後休養中' }

export const nameOf = (state: Pick<GameState, 'actors'>, npc: string): string => state.actors[npc]?.name ?? npc

/** 這個量表有沒有人定義（沒有的話，那一種入口就查不到這個人的資料）。 */
export const hasMeter = (k: Pick<Kernel, 'meters'>, kind: string): boolean => k.meters.has(kind)

/** 這個人查得到嗎：在 state.actors 裡，而且要用的量表都有人定義。 */
export function knownPerson(k: Pick<Kernel, 'meters'>, state: Pick<GameState, 'actors'>, npc: string, meters: string[]): boolean {
  return Object.hasOwn(state.actors, npc) && meters.every((m) => hasMeter(k, m))
}

/** 條件有沒有人註冊；有的話問它（沒有人註冊回 undefined）。 */
export function askCondition(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, cond: { kind: string; [key: string]: unknown }): boolean | undefined {
  if (!k.conditions.kinds().includes(cond.kind)) return undefined
  return k.conditions.test(cond as never, { state, stats: k.stats, timeRules: k.timeRules })
}

/**
 * 關係標籤跟著同居與搬走走（M6-npc-rel，W48）：他現在的標籤是 from 就換成 to（同居成立 lover → partner、搬走 partner → ex；其他標籤不動）。
 * 有人註冊效果 relation_tag 與條件 relation_tag 才發（npcs 沒裝就什麼都不做）。回傳要加進報告的變更。
 */
export function tagShift(k: Kernel, state: GameState, npc: string, from: 'lover' | 'partner', to: 'partner' | 'ex'): Change[] {
  if (!k.effects.has('relation_tag') || askCondition(k, state, { kind: 'relation_tag', npc, tag: from }) !== true) return []
  const ctx = effectCtx(k, state, { source: 'builtin' })
  const fx = [{ kind: 'relation_tag', npc, tag: to }]
  if (k.effects.validate(fx, ctx).length > 0) return []
  const res = k.effects.resolve(fx, ctx)
  return res.errors.length > 0 ? [] : res.changes
}

/** 家（main）；沒有或只是零級的地方是 null 加原因。 */
export function homeBlock(k: Kernel, state: GameState, action: string, o: { level?: number } = {}): { base: Base } | { why: string } {
  const b = mainBase(state)
  if (!b) return { why: '你沒有自己的家。' }
  const act = activityBlock(k, state, action)
  if (act) return { why: act }
  if (b.level < 1) return { why: '零級的地方不是家，沒有地方放人。' }
  if (o.level !== undefined && b.level < o.level) return { why: `要家在 ${o.level} 級以上才行（現在 ${b.level} 級）。` }
  return { base: b }
}

/** 主角的社交檢定選哪一項基本功：交涉與誘惑取高的（同級取交涉）。 */
export function socialSkill(state: Pick<GameState, 'actors' | 'pc'>, pick?: string): string {
  if (pick) return pick
  const a = state.pc ? state.actors[state.pc] : undefined
  return (a?.skills.seduce ?? 0) > (a?.skills.negotiate ?? 0) ? 'seduce' : 'negotiate'
}

export interface SocialOdds {
  dc: number
  /** 擲骰面以外的加值合計 */
  bonus: number
  /** 過關的機率（0～1） */
  chance: number
  skill: string
}

/** 主角（魅力加交涉或誘惑）對 dc 的機率。沒有主角丟 ActionBlocked。 */
export function socialOdds(k: Kernel, state: GameState, dc: number, skill?: string): SocialOdds {
  if (!state.pc) throw new ActionBlocked('還沒有主角。')
  const s = socialSkill(state, skill)
  const bonus = checkParts(k.stats, state, state.pc, { attr: 'charm', skill: s, tags: ['social', 'home'] }).reduce((n, p) => n + p.value, 0)
  return { dc, bonus, chance: checkPassChance(bonus, dc), skill: s }
}

/** 擲一次社交檢定（骰面從存檔種子與用途導出，同一個狀態同一個用途永遠一樣）。 */
export function rollSocial(k: Kernel, state: GameState, dc: number, purpose: string, skill?: string): CheckRoll {
  if (!state.pc) throw new ActionBlocked('還沒有主角。')
  return rollCheck(k.stats, state, { actor: state.pc, attr: 'charm', skill: socialSkill(state, skill), dc, purpose, tags: ['social', 'home'] })
}

export const passed = (roll: CheckRoll): boolean => roll.degree === 'success' || roll.degree === 'critical'

/** 一份帶一次檢定的社交報告：那一拍帶 roll。 */
export function rolledDraft(
  state: GameState, action: string, changes: Change[], result: string, text: string, roll: CheckRoll, data: Record<string, unknown>, o: { kind?: 'social' | 'deal'; triggers?: ReportDraft['triggers'] } = {},
): ReportDraft {
  const beats: TimelineBeat[] = [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, roll, tag: action, data }]
  return draftOf(state, action, [...changes, { op: 'rng', advance: 1 }], result, text, { kind: o.kind ?? 'social', beats, data, ...(o.triggers ? { triggers: o.triggers } : {}) })
}

// ---- 留宿 ----



/** 同居的檢定 DC：18 − ⌊(親密度 − 80) ÷ 5⌋，已經是戀人再 −4（條件 lover，有人註冊才看）。 */
export function cohabitDc(k: Kernel, state: GameState, npc: string): number {
  const r = homeRules(k).people
  const aff = meterOf(k, state, 'affinity', npc)
  const lover = askCondition(k, state, { kind: 'lover', npc }) === true
  return r.cohabit_dc - Math.floor((aff - r.cohabit_affinity) / r.cohabit_step) - (lover ? r.cohabit_lover : 0)
}

/** 請這個人同居的機率（檢定的式子與機率）；現在問不了（沒有家、查不到這個人）是 null。 */
export function inviteChance(k: Kernel, state: GameState, npc: string, o: { skill?: string } = {}): SocialOdds | null {
  if (!state.pc || !knownPerson(k, state, npc, ['affinity'])) return null
  return socialOdds(k, state, cohabitDc(k, state, npc), o.skill)
}

const livesHere = (k: Kernel, state: GameState, b: Base, npc: string): boolean => residentsOf(k, state, b).some((p) => p.npc === npc && p.fits)

/** 請他留宿或同居現在行不行；行是 null。 */
export function inviteBlock(k: Kernel, state: GameState, npc: string, kind: ResidentKind): string | null {
  const r = homeRules(k).people
  const home = homeBlock(k, state, RESIDENT_ACTION, { level: kind === 'lodger' ? r.lodge_level : r.cohabit_level })
  if ('why' in home) return home.why
  const b = home.base
  if (b.locked) return '家的門鎖被換掉了，付清欠的房租才住得進人。'
  if (!knownPerson(k, state, npc, kind === 'lodger' ? ['loyalty'] : ['affinity'])) return NO_DATA
  const name = nameOf(state, npc)
  if (livesHere(k, state, b, npc)) return `${name}已經住在這裡了。`
  if (kind === 'lodger') {
    if (askCondition(k, state, { kind: 'in_roster', who: npc }) !== true) return `${name}不在你的名冊上，只有名冊上的人能留宿。`
    const loyalty = meterOf(k, state, 'loyalty', npc)
    if (loyalty < r.lodge_loyalty) return `${name}對你的信任還不夠（忠誠 ${loyalty}，要 ${r.lodge_loyalty} 以上）。`
  } else {
    const aff = meterOf(k, state, 'affinity', npc)
    if (aff < r.cohabit_affinity) return `${name}還不想搬來和你住（親密度 ${aff}，要 ${r.cohabit_affinity} 以上）。`
    if (b.asked[npc] === weekOf(k, toMinutes(state.time))) return `你這一週已經問過${name}了，下週再說。`
  }
  if (!roomForResident(k, state, b, { shareBed: kind === 'cohabit' })) {
    const lim = limitsOf(k, state, b)
    const fit = residentsOf(k, state, b).filter((p) => p.fits)
    return fit.length >= lim.residents ? `${b.level} 級的家最多住 ${lim.residents} 位，已經住滿了。` : `沒有空床給${name}：床位不夠。`
  }
  return null
}

/**
 * 請他留宿（名冊成員，不擲）或同居（擲魅力＋交涉或誘惑，失敗這一週不能再問）。成功時加進住戶；留宿與同居都不花時間。
 * 報告 home.resident（social）。
 */
export function inviteDraft(k: Kernel, state: GameState, npc: string, kind: ResidentKind, o: { skill?: string } = {}): ReportDraft {
  const block = inviteBlock(k, state, npc, kind)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[h.main!]!
  const name = nameOf(state, npc)
  const now = toMinutes(state.time)
  const row: Resident = { npc, kind, since: now }
  if (kind === 'lodger') {
    b.residents.push(row)
    delete b.asked[npc]
    return draftOf(state, RESIDENT_ACTION, [writeHome(h)], 'lodger', `${name}搬進來留宿了。`, { kind: 'social', data: { npc, kind } })
  }
  const week = weekOf(k, now)
  const roll = rollSocial(k, state, cohabitDc(k, state, npc), `${RESIDENT_ACTION}/${npc}/${week}`, o.skill)
  if (passed(roll)) {
    b.residents.push(row)
    delete b.asked[npc]
    return rolledDraft(state, RESIDENT_ACTION, [writeHome(h), ...tagShift(k, state, npc, 'lover', 'partner')], 'cohabit', `${name}答應搬來和你同居了。`, roll, { npc, kind, week })
  }
  b.asked[npc] = week
  return rolledDraft(state, RESIDENT_ACTION, [writeHome(h)], 'refused', `${name}沒有答應同居，這一週不能再問了。`, roll, { npc, kind, week })
}

// ---- 請他搬走 ----

export function askLeaveBlock(k: Kernel, state: GameState, npc: string): string | null {
  const home = homeBlock(k, state, RESIDENT_ACTION)
  if ('why' in home) return home.why
  const name = nameOf(state, npc)
  if (home.base.residents.some((r) => r.npc === npc)) return null
  if (residentsOf(k, state, home.base).some((p) => p.npc === npc && p.kind === 'contract')) return `${name}是契約人，住處是契約面板設的，要在契約那邊改。`
  return `${name}沒有住在這裡。`
}

/** 請他搬走（隨時；同居的人親密度 −15）。契約人不能在這裡請走。 */
export function askLeaveDraft(k: Kernel, state: GameState, npc: string): ReportDraft {
  const block = askLeaveBlock(k, state, npc)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[h.main!]!
  const row = b.residents.find((r) => r.npc === npc)!
  b.residents = b.residents.filter((r) => r.npc !== npc)
  const name = nameOf(state, npc)
  const off = row.kind === 'cohabit' && hasMeter(k, 'affinity') ? homeRules(k).people.cohabit_ask_off : 0
  const changes: Change[] = [writeHome(h), ...(off > 0 ? [{ op: 'meter', kind: 'affinity', key: npc, delta: -off } as Change] : []), ...tagShift(k, state, npc, 'partner', 'ex')]
  const text = row.kind === 'cohabit' ? `你請${name}搬走了，兩個人都不太好受。` : `${name}搬出去了。`
  return draftOf(state, RESIDENT_ACTION, changes, 'left', text, { kind: 'social', data: { npc, kind: row.kind, ...(off > 0 ? { affinity: -off } : {}) } })
}


