// L6 功能 work 的帶夥伴一起打工（M6-partner-work；DOWNTIME 4.1c、4.1d；dev/adr/0021 第九節、W55、W92）。
// 設計書沒有的部分（W55）照暫定讀法：同意 = 親密度到 work_rule.partner_affinity（40）而且那一階段的 tags 沒被他資料的 refuse_tags 擋。
//
// 入口：shift 的最後一個參數 with（NPC 的 id）。條件一條一個原因（partnerBlocks）：
//   名冊上（條件 in_roster）、在隊上或和主角同一處（隊伍或條件 npc_here）、沒有在忙（核心 busyBy，原因用它的 note）、同意、那份工作他符合（own 的制服問 wearing { actor: 他 }）。
// 一班：他自己擲一次（他的屬性與基本功、同一個 DC，另一個固定亂數的 purpose），錢照他的成功程度另算一份給他：
//   不進主角的帳（報告裡錢的那一筆 op cash／cred 仍然只有主角的）；記在他自己的 actor.ext.work（PartnerRecord：累計與這一週）。
//   那一班他 busy（by: work、note: 一起打工，到這一班結束）；親密度每天第一班 +1；issue 的制服對他也 dress（uniform.ts）。
// 階段與累計時數只算主角自己的；大失敗的雇主親密度與每一班的附帶效果也只有主角的。
//
// 不碰登錄表（登記在 index.ts）。work 不 import 別的功能：名冊、親密度只問條件與量表。

import type { ActorId, Change, CheckRoll, Condition, ContentEntry, Degree, GameState, Kernel, TimelineBeat } from '../../core'
import { DEGREE_NAME, busyBy, clone, effectCtx, endSentence, formatAmount, isRecord, isSafeInt, meterOf, rollCheck, toMinutes, weeklyRule } from '../../core'
import type { CheckPlan } from './shift'
import type { JobEntry, Pool, StageDef } from './model'
import { POOL_NAME, workRules } from './model'
import { PARTNER_BY, partnerUniformBlock } from './uniform'

/** 夥伴的 actor.ext 的鍵（和 state.ext.work 同名，不同的地方：這是他自己身上的一份） */
export const PARTNER_EXT = 'work'
export const PARTNER_NOTE = '一起打工'
export const PARTNER_TAG = 'work.partner'
export const PARTNER_ROLL_TAG = 'work.partner_roll'

export interface Money {
  cash: number
  cred: number
}

/** 夥伴自己身上記的一起打工的帳（actor.ext.work）。 */
export interface PartnerRecord {
  /** 一起上過幾班、累計幾分鐘 */
  shifts: number
  minutes: number
  /** 最近一次加親密度是第幾天（每天第一班 +1）；沒有是 null */
  day: number | null
  /** 這一週是第幾週（週一 06:00 換週）、這一週一起打工領的錢 */
  week: number
  week_earned: Money
  /** 累計領的錢 */
  earned: Money
  /** 上一班 */
  last: { job: string; hours: number; degree: Degree | null; amount: number; pay: Pool; at: number } | null
}

export const blankPartner = (): PartnerRecord => ({ shifts: 0, minutes: 0, day: null, week: 0, week_earned: { cash: 0, cred: 0 }, earned: { cash: 0, cred: 0 }, last: null })

const nat = (v: unknown): number => (isSafeInt(v) && v > 0 ? v : 0)
const money = (v: unknown): Money => (isRecord(v) ? { cash: nat(v.cash), cred: nat(v.cred) } : { cash: 0, cred: 0 })

/** 讀夥伴身上的一起打工的帳（沒有、形狀不對的部分當成空的；回傳複製品）。 */
export function readPartner(state: Pick<GameState, 'actors'>, id: ActorId): PartnerRecord {
  const raw = Object.hasOwn(state.actors, id) ? state.actors[id]!.ext[PARTNER_EXT] : undefined
  if (!isRecord(raw)) return blankPartner()
  const l = raw.last
  const last = isRecord(l) && typeof l.job === 'string' && isSafeInt(l.hours) && isSafeInt(l.amount) && isSafeInt(l.at) && (l.pay === 'cash' || l.pay === 'cred')
    ? { job: l.job, hours: l.hours, degree: (l.degree === null ? null : (l.degree as Degree)), amount: l.amount, pay: l.pay as Pool, at: l.at }
    : null
  return {
    shifts: nat(raw.shifts), minutes: nat(raw.minutes), day: isSafeInt(raw.day) ? raw.day : null, week: isSafeInt(raw.week) ? raw.week : 0,
    week_earned: money(raw.week_earned), earned: money(raw.earned), last,
  }
}

/** 現在是第幾週（週一 06:00 換週；和派工的週次同一個算法）。 */
export function weekOf(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): number {
  const rule = weeklyRule(k.timeRules)
  return Math.floor((toMinutes(state.time) - rule.offset) / rule.every)
}

/** 這一週他一起打工領了多少（換週了就是 0）。 */
export function partnerWeekEarned(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'actors' | 'time'>, id: ActorId): Money {
  const r = readPartner(state, id)
  return r.week === weekOf(k, state) ? r.week_earned : { cash: 0, cred: 0 }
}

// ---- 能不能帶 ----

const ctxOf = (k: Pick<Kernel, 'stats' | 'timeRules'>, state: GameState, actor?: ActorId) => ({ state, stats: k.stats, timeRules: k.timeRules, ...(actor !== undefined ? { actor } : {}) })
const hasCond = (k: Pick<Kernel, 'conditions'>, kind: string): boolean => k.conditions.kinds().includes(kind)

/** 名冊上的人（條件 in_roster；沒有人登記名冊就是沒有人）。 */
export function rosterMembers(k: Kernel, state: GameState): ActorId[] {
  if (!hasCond(k, 'in_roster')) return []
  return Object.keys(state.actors).filter((id) => id !== state.pc && k.conditions.test({ kind: 'in_roster', who: id } as Condition, ctxOf(k, state)))
}

/** 他的資料寫的不接的題材（npc 內容的 refuse_tags；沒寫、不是固定 NPC 就是沒有）。 */
function refuseTags(k: Pick<Kernel, 'content'>, id: ActorId): string[] {
  const e = k.content.get<ContentEntry & Record<string, unknown>>('npc', id)
  return e && Array.isArray(e.refuse_tags) ? e.refuse_tags.filter((t): t is string => typeof t === 'string') : []
}

/** 有這些狀況的人帶不了（句子照名冊的寫法） */
const UNFIT: ReadonlyArray<readonly [string, (name: string) => string]> = [
  ['injured', (n) => `${n}受傷了，現在沒空。`],
  ['lying_low', (n) => `${n}正在躲風頭，現在沒空。`],
  ['arrested', (n) => `${n}被抓了，現在沒空。`],
  ['recovering', (n) => `${n}剛動完手術在休養，現在沒空。`],
]

/**
 * 這份工作（這一階段）現在能不能帶他：一條一個原因（完整的句子），空的就是能帶。順序：名冊、同處、忙、同意、題材、制服。
 * stage 是這一班主角在的階段（階段的 tags 看它）。
 */
export function partnerBlocks(k: Kernel, state: GameState, job: JobEntry, partner: ActorId, stage: StageDef): string[] {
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
  const rules = workRules(k)
  if (meterOf(k, state, 'affinity', partner) < rules.partner_affinity) out.push(`${name}不想去。`)
  const refused = refuseTags(k, partner)
  if ((stage.tags ?? []).some((t) => refused.includes(t))) out.push(`${name}不想做這份工作。`)
  const uniform = partnerUniformBlock(k, state, job, partner, name)
  if (uniform) out.push(uniform)
  return out
}

// ---- 一班 ----

export interface PartnerShift {
  /** 接在這一班變更裡的（忙、親密度、帳；制服另外由 issueDress 給） */
  changes: Change[]
  /** 報告的拍子（他拿了多少、他的檢定） */
  beats: TimelineBeat[]
  /** 他那一份的結算句（接在結果句後面） */
  lines: string[]
  /** 他的檢定與錢（報告的資料用；沒有檢定的 degree 是 null） */
  data: { id: ActorId; degree: Degree | null; amount: number; pay: Pool; affinity: number }
  /** 他擲了骰子（亂數要多前進一次） */
  rolled: boolean
}

export interface PartnerShiftInput {
  job: JobEntry
  hours: number
  /** 他擲的檢定（同一個 DC、他自己的加值；shift.ts 的 checkPlan 照他算好；不擲的工作是 null） */
  plan: CheckPlan | null
  /** 照他的成功程度算他那一份的錢（shift.ts 的 wageOf：主角現在的階段、這一班的時薪） */
  amountOf: (degree: Degree) => number
  /** 主角這一班前的班數（亂數的 purpose 用） */
  shifts: number
}

/**
 * 他這一班的結算：他自己擲一次（同一個 DC、他的加值）、錢照他的成功程度另算、busy 到下班、每天第一班親密度 +1、記進他自己的帳。
 * 呼叫前要先過 partnerBlocks。
 */
export function partnerShift(k: Kernel, state: GameState, partner: ActorId, i: PartnerShiftInput): PartnerShift {
  const name = state.actors[partner]!.name
  const minutes = i.hours * 60
  const now = toMinutes(state.time)
  const plan = i.plan
  const roll: CheckRoll | null = plan
    ? rollCheck(k.stats, state, { actor: partner, attr: plan.attr, ...(plan.skill ? { skill: plan.skill } : {}), dc: plan.dc, tags: plan.tags, purpose: `work/${i.job.id}/${now}/${i.shifts}/with/${partner}` })
    : null
  const degree: Degree = roll ? roll.degree : 'success'
  const amount = i.amountOf(degree)

  const changes: Change[] = [{ op: 'actor.condition', id: partner, condition: 'busy', until: now + minutes, by: PARTNER_BY, note: PARTNER_NOTE }]
  const lines: string[] = []

  // 每天第一班親密度 +1（沒有人定義親密度就略過；同一天他陪的第二班起不再加）
  const rec = readPartner(state, partner)
  let affinity = 0
  const gain = partnerGain(k, state, partner)
  if (gain > 0) {
    const res = k.effects.resolve([{ kind: 'affinity', key: partner, amount: gain }], effectCtx(k, state, { source: 'builtin' }))
    if (res.errors.length === 0) {
      changes.push(...res.changes)
      lines.push(...res.lines)
      affinity = gain
    }
  }

  // 記進他自己的帳：這一週與累計（換週了從 0 起算）
  const week = weekOf(k, state)
  const next: PartnerRecord = {
    shifts: rec.shifts + 1, minutes: rec.minutes + minutes, day: affinity > 0 || rec.day === state.time.day ? state.time.day : rec.day, week,
    week_earned: { ...(rec.week === week ? rec.week_earned : { cash: 0, cred: 0 }) }, earned: { ...rec.earned },
    last: { job: i.job.id, hours: i.hours, degree: roll ? degree : null, amount, pay: i.job.pay, at: now + minutes },
  }
  next.week_earned[i.job.pay] += amount
  next.earned[i.job.pay] += amount
  changes.push({ op: 'actor.ext', id: partner, key: PARTNER_EXT, value: clone(next) as unknown as Record<string, unknown> })

  const got = amount > 0 ? `領了 ${formatAmount(amount)}（${POOL_NAME[i.job.pay]}，他自己的）` : '一毛錢也沒領到'
  const text = `${name}陪你上了這一班${roll ? `（${DEGREE_NAME[degree]}）` : ''}，${got}。`
  const beats: TimelineBeat[] = [{ layer: 'meat', actor: partner, text, tag: PARTNER_TAG, data: { job: i.job.id, with: partner, hours: i.hours, degree: roll ? degree : null, amount, pay: i.job.pay } }]
  if (roll) beats.push({ layer: 'meat', actor: partner, text: `${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: PARTNER_ROLL_TAG, data: { job: i.job.id, with: partner, degree: roll.degree } })
  return { changes, beats, lines: [text, ...lines].map(endSentence).filter((l) => l.length > 0), data: { id: partner, degree: roll ? degree : null, amount, pay: i.job.pay, affinity }, rolled: roll !== null }
}

// ---- 畫面 ----

/** 每天第一班陪你上工，親密度加這麼多（M7-engine-followups 第二輪第 7 項：介面的「親密度 +1」由引擎給）。 */
export const PARTNER_AFFINITY_GAIN = 1

/** 他現在陪你上一班，親密度會加多少：今天還沒陪過、而且有人定義親密度是 PARTNER_AFFINITY_GAIN，否則 0。不管帶不帶得了（看 partnerBlocks）。 */
export function partnerGain(k: Kernel, state: GameState, partner: ActorId): number {
  return readPartner(state, partner).day !== state.time.day && k.effects.has('affinity') ? PARTNER_AFFINITY_GAIN : 0
}

export interface PartnerView {
  id: string
  name: string
  /** 這份工作現在帶得了他 */
  ok: boolean
  /** 帶不了的第一個原因（完整的句子） */
  reason?: string
  /** 現在的親密度（量表 affinity；沒有人定義是起始值） */
  affinity: number
  /** 這一班陪你上工親密度會加多少（partnerGain） */
  gain: number
}

/** 這份工作現在可以帶誰：名冊上的人各一列，帶不了的寫第一個原因；帶著現在的親密度與這一班會加多少。 */
export function partnersFor(k: Kernel, state: GameState, job: JobEntry, stage: StageDef): PartnerView[] {
  if (!state.pc || !state.actors[state.pc]) return []
  return rosterMembers(k, state).map((id) => {
    const blocks = partnerBlocks(k, state, job, id, stage)
    return {
      id, name: state.actors[id]!.name, ok: blocks.length === 0, ...(blocks.length > 0 ? { reason: blocks[0]! } : {}),
      affinity: meterOf(k, state, 'affinity', id), gain: partnerGain(k, state, id),
    }
  })
}
