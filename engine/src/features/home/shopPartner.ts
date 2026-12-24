// L6 功能 home 的帶夥伴一起顧店（M7-economy-gaps；DOWNTIME 4.1c 的店面版）。
// 在自己的店工作（workShift）的最後一個選項 with（NPC 的 id）。條件一條一個原因（shopPartnerBlocks）：
//   名冊上（條件 in_roster）、在隊上或和主角同一處（隊伍或條件 npc_here）、沒有在忙（核心 busyBy）、親密度到 home_rule.shop.partner_affinity（暫定 40）。
// 一班：他那段時間 busy（by: home、note: 一起顧店，到這一班結束）；親密度每天第一班 +1；記在他自己的 actor.ext.shop_shift（班數、累計分鐘、最近一次加親密度的日子）。
// 店的營收、獎勵、檢定都還是主角的（店長 busy 的那一套不動；夥伴不領薪，暫定）。
// home 不 import 別的功能：名冊、親密度只問條件與量表（同 work/partner.ts 的作法，各自一份）。

import type { ActorId, Change, Condition, GameState, Kernel, TimelineBeat } from '../../core'
import { busyBy, clone, effectCtx, endSentence, isRecord, isSafeInt, meterOf, toMinutes } from '../../core'
import { shopRules } from './shopModel'

export const PARTNER_EXT = 'shop_shift'
export const PARTNER_BY = 'home'
export const PARTNER_NOTE = '一起顧店'
export const PARTNER_TAG = 'shop.partner'

export interface ShopPartnerRecord {
  shifts: number
  minutes: number
  /** 最近一次加親密度是第幾天（每天第一班 +1）；沒有是 null */
  day: number | null
}

const nat = (v: unknown): number => (isSafeInt(v) && v > 0 ? v : 0)

/** 讀夥伴身上一起顧店的帳（沒有、形狀不對的部分當成空的）。 */
export function readShopPartner(state: Pick<GameState, 'actors'>, id: ActorId): ShopPartnerRecord {
  const raw = Object.hasOwn(state.actors, id) ? state.actors[id]!.ext[PARTNER_EXT] : undefined
  if (!isRecord(raw)) return { shifts: 0, minutes: 0, day: null }
  return { shifts: nat(raw.shifts), minutes: nat(raw.minutes), day: isSafeInt(raw.day) ? raw.day : null }
}

const ctxOf = (k: Pick<Kernel, 'stats' | 'timeRules'>, state: GameState, actor?: ActorId) => ({ state, stats: k.stats, timeRules: k.timeRules, ...(actor !== undefined ? { actor } : {}) })
const hasCond = (k: Pick<Kernel, 'conditions'>, kind: string): boolean => k.conditions.kinds().includes(kind)

/** 名冊上的人（條件 in_roster；沒有人登記名冊就是沒有人）。 */
export function shopRosterMembers(k: Kernel, state: GameState): ActorId[] {
  if (!hasCond(k, 'in_roster')) return []
  return Object.keys(state.actors).filter((id) => id !== state.pc && k.conditions.test({ kind: 'in_roster', who: id } as Condition, ctxOf(k, state)))
}

/** 有這些狀況的人帶不了（句子照名冊的寫法） */
const UNFIT: ReadonlyArray<readonly [string, (name: string) => string]> = [
  ['injured', (n) => `${n}受傷了，現在沒空。`],
  ['lying_low', (n) => `${n}正在躲風頭，現在沒空。`],
  ['arrested', (n) => `${n}被抓了，現在沒空。`],
  ['recovering', (n) => `${n}剛動完手術在休養，現在沒空。`],
]

/** 現在能不能帶他一起顧店：一條一個原因（完整的句子），空的就是能。 */
export function shopPartnerBlocks(k: Kernel, state: GameState, partner: ActorId): string[] {
  if (!Object.hasOwn(state.actors, partner)) return ['找不到這個人。']
  if (partner === state.pc) return ['你自己不用被帶。']
  const name = state.actors[partner]!.name
  const out: string[] = []
  const ctx = ctxOf(k, state, state.pc ?? undefined)
  if (!hasCond(k, 'in_roster') || !k.conditions.test({ kind: 'in_roster', who: partner } as Condition, ctx)) out.push(`${name}不在你的名冊上。`)
  const near = state.party.includes(partner) || (hasCond(k, 'npc_here') && k.conditions.test({ kind: 'npc_here', npc: partner } as Condition, ctx))
  if (!near) out.push(`${name}不在你身邊，帶不了。`)
  const busy = busyBy(state, partner, toMinutes(state.time))
  if (busy) out.push(busy.note ? `${name}已經在${busy.note}忙了。` : `${name}正在忙別的事，現在沒空。`)
  for (const [id, why] of UNFIT) if (state.actors[partner]!.conditions.some((c) => c.id === id && (c.until === undefined || c.until > toMinutes(state.time)))) out.push(why(name))
  if (meterOf(k, state, 'affinity', partner) < shopRules(k).partner_affinity) out.push(`${name}不想去。`)
  return out
}

export interface ShopPartnerShift {
  changes: Change[]
  beats: TimelineBeat[]
  lines: string[]
  data: { id: ActorId; affinity: number }
}

/** 他這一班的結算：busy 到下班、每天第一班親密度 +1、記進他自己的帳。呼叫前要先過 shopPartnerBlocks。 */
export function shopPartnerShift(k: Kernel, state: GameState, partner: ActorId, hours: number, shopKind: string): ShopPartnerShift {
  const name = state.actors[partner]!.name
  const minutes = hours * 60
  const now = toMinutes(state.time)
  const changes: Change[] = [{ op: 'actor.condition', id: partner, condition: 'busy', until: now + minutes, by: PARTNER_BY, note: PARTNER_NOTE }]
  const lines: string[] = []
  const rec = readShopPartner(state, partner)
  let affinity = 0
  const gain = shopPartnerGain(k, state, partner)
  if (gain > 0) {
    const res = k.effects.resolve([{ kind: 'affinity', key: partner, amount: gain }], effectCtx(k, state, { source: 'builtin' }))
    if (res.errors.length === 0) {
      changes.push(...res.changes)
      lines.push(...res.lines)
      affinity = gain
    }
  }
  const next: ShopPartnerRecord = { shifts: rec.shifts + 1, minutes: rec.minutes + minutes, day: affinity > 0 || rec.day === state.time.day ? state.time.day : rec.day }
  changes.push({ op: 'actor.ext', id: partner, key: PARTNER_EXT, value: clone(next) as unknown as Record<string, unknown> })
  const text = `${name}陪你顧了這一班店。`
  const beats: TimelineBeat[] = [{ layer: 'meat', actor: partner, text, tag: PARTNER_TAG, data: { with: partner, hours, kind: shopKind, affinity } }]
  return { changes, beats, lines: [text, ...lines].map(endSentence).filter((l) => l.length > 0), data: { id: partner, affinity } }
}

/** 每天第一班陪你顧店，親密度加這麼多（M7-engine-followups 第二輪第 7 項：介面的「親密度 +1」由引擎給）。 */
export const SHOP_PARTNER_AFFINITY_GAIN = 1

/** 他現在陪你顧一班，親密度會加多少：今天還沒陪過、而且有人定義親密度是 SHOP_PARTNER_AFFINITY_GAIN，否則 0。不管帶不帶得了（看 shopPartnerBlocks）。 */
export function shopPartnerGain(k: Kernel, state: GameState, partner: ActorId): number {
  return readShopPartner(state, partner).day !== state.time.day && k.effects.has('affinity') ? SHOP_PARTNER_AFFINITY_GAIN : 0
}

/** 畫面用：名冊上的人逐個列出（帶不帶得了、第一個原因、現在的親密度、這一班會加多少）。 */
export interface ShopPartnerView {
  id: string
  name: string
  ok: boolean
  reason: string | null
  /** 現在的親密度（量表 affinity；沒有人定義是起始值） */
  affinity: number
  /** 這一班陪你顧店親密度會加多少（shopPartnerGain） */
  gain: number
}

export function shopPartnerViews(k: Kernel, state: GameState): ShopPartnerView[] {
  return shopRosterMembers(k, state).map((id) => {
    const why = shopPartnerBlocks(k, state, id)
    return { id, name: state.actors[id]!.name, ok: why.length === 0, reason: why[0] ?? null, affinity: meterOf(k, state, 'affinity', id), gain: shopPartnerGain(k, state, id) }
  })
}
