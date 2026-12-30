// L6 功能 leads 的得知、做完、過期：五種變更（照現況合併，不整份覆蓋；同一輪好幾個功能各自算草稿也不會互相蓋掉）、得知的計畫、挑一條可揭的、過期的時刻。
//   lead.know { id, at, from }   得知（已經在 known、done、gone 的什麼都不做）
//   lead.done { id, at }         做完（走到那一格；known 留著，記得是從哪裡得知的）
//   lead.again { id, day }       事件還沒答過：拿掉做完的記號，記下是哪一天（那一天走到沒動靜，隔天再遇到；v0.1.9 H1）
//   lead.gone { id, at }         過期（從 known 拿掉）
//   lead.ask  { day }            今天打聽過了（asked）

import type { Change, Effect, GameState, Kernel, ReportDraft } from '../../core'
import { clone, effectCtx, hash32, isSafeInt, toMinutes, weekNumberOf, weekStartOf } from '../../core'
import type { LeadEntry, LeadSource } from './model'
import { EXPIRE_ACTION, EXT, OWNER, isText, leadOf, leadRules, readLeads } from './model'
import { nowWeek, poolLeads, sourceOf } from './pool'

export const KNOW_OP = 'lead.know'
export const DONE_OP = 'lead.done'
export const AGAIN_OP = 'lead.again'
export const GONE_OP = 'lead.gone'
export const ASK_OP = 'lead.ask'

const MINUTES_PER_DAY = 1440

function write(s: GameState, f: (cur: ReturnType<typeof readLeads>) => void): void {
  const cur = readLeads(s)
  f(cur)
  const out: Record<string, unknown> = { known: cur.known, done: cur.done, gone: cur.gone }
  if (cur.asked !== null) out.asked = cur.asked
  if (cur.again !== undefined) out.again = cur.again
  s.ext[EXT] = clone(out)
}

const idProblem = (c: { id?: unknown }): string[] => (isText(c.id) ? [] : ['id 要是線索的 id'])

export function registerOps(k: Kernel): void {
  k.changes.register<Change & { id: string; at: number; from: string }>({
    op: KNOW_OP, owner: OWNER,
    validate: (_s, c) => [...idProblem(c), ...(isSafeInt(c.at) ? [] : ['at 要是總分鐘（整數）']), ...(isText(c.from) ? [] : ['from 要是得知的管道'])],
    apply: (s, c) => write(s, (cur) => {
      if (cur.known[c.id] || cur.done[c.id] !== undefined || cur.gone[c.id] !== undefined) return
      cur.known[c.id] = { at: c.at, from: c.from }
    }),
    describe: () => null,
  })
  k.changes.register<Change & { id: string; at: number }>({
    op: DONE_OP, owner: OWNER,
    validate: (_s, c) => [...idProblem(c), ...(isSafeInt(c.at) ? [] : ['at 要是總分鐘（整數）'])],
    apply: (s, c) => write(s, (cur) => {
      if (cur.done[c.id] === undefined) cur.done[c.id] = c.at
    }),
    describe: () => null,
  })
  k.changes.register<Change & { id: string; day: number }>({
    op: AGAIN_OP, owner: OWNER,
    validate: (_s, c) => [...idProblem(c), ...(isSafeInt(c.day) ? [] : ['day 要是日子（整數）'])],
    apply: (s, c) => write(s, (cur) => {
      delete cur.done[c.id]
      cur.again = { ...cur.again, [c.id]: c.day }
    }),
    describe: () => null,
  })
  k.changes.register<Change & { id: string; at: number }>({
    op: GONE_OP, owner: OWNER,
    validate: (_s, c) => [...idProblem(c), ...(isSafeInt(c.at) ? [] : ['at 要是總分鐘（整數）'])],
    apply: (s, c) => write(s, (cur) => {
      if (cur.gone[c.id] === undefined) cur.gone[c.id] = c.at
      delete cur.known[c.id]
    }),
    describe: () => null,
  })
  k.changes.register<Change & { day: number }>({
    op: ASK_OP, owner: OWNER,
    validate: (_s, c) => (isSafeInt(c.day) ? [] : ['day 要是日子（整數）']),
    apply: (s, c) => write(s, (cur) => {
      cur.asked = c.day
    }),
    describe: () => null,
  })
}

// ---- 效果 ----

/** 用內建的來源結算一串效果；有一筆驗不過整串略過（回空的）。 */
export function runEffects(k: Kernel, state: GameState, list: readonly Effect[] | undefined): { changes: Change[]; lines: string[] } {
  if (!list || list.length === 0) return { changes: [], lines: [] }
  try {
    const res = k.effects.resolve(clone(list) as Effect[], effectCtx(k, state, { source: 'builtin' }))
    return res.errors.length > 0 ? { changes: [], lines: [] } : { changes: res.changes, lines: res.lines }
  } catch {
    return { changes: [], lines: [] }
  }
}

export interface KnowPlan {
  lead: LeadEntry
  changes: Change[]
  /** 得知時效果（info 的 effects 與 on_known）的白話幾行 */
  lines: string[]
}

/** 得知一條的計畫：得知的變更，加上 info 的 effects 與 on_known 的效果。已經知道、做完、過期的、查不到的回傳 null。 */
export function knowPlan(k: Kernel, state: GameState, id: string, from: string): KnowPlan | null {
  const lead = leadOf(k, id)
  if (!lead) return null
  const s = readLeads(state)
  if (s.known[id] || s.done[id] !== undefined || s.gone[id] !== undefined) return null
  const fx = runEffects(k, state, [...(lead.kind === 'info' ? lead.effects ?? [] : []), ...(lead.on_known ?? [])])
  return { lead, changes: [{ op: KNOW_OP, id, at: toMinutes(state.time), from }, ...fx.changes], lines: fx.lines }
}

// ---- 挑一條可揭的 ----

/**
 * 這一區這一批池裡還沒得知的一條（固定亂數：種子、區、週、報告流水號）。
 * prefer：優先挑這個來源的；exact 是只挑這個來源的（沒有就是 null），沒寫 exact 時沒有這個來源的就挑任何一條。
 */
export function pickUnknown(k: Kernel, state: GameState, district: string | null | undefined, prefer?: LeadSource, exact = false): LeadEntry | null {
  if (!district) return null
  const s = readLeads(state)
  const week = nowWeek(k, state)
  const seed = state.rng.seed
  const all = poolLeads(k, state, district, week).map((x) => x.lead).filter((e) => !s.known[e.id])
  let list = all
  if (prefer) {
    const sub = all.filter((e) => sourceOf(k, seed, e, week) === prefer)
    if (sub.length > 0 || exact) list = sub
  }
  if (list.length === 0) return null
  return list[(hash32(seed, 'lead_pick', district, week, state.seq.report) >>> 0) % list.length]!
}

// ---- 過期 ----

/** 一條已知的線索過期的時刻（總分鐘）：寫了 expires 是得知後那麼多天；隨機池的是得知那一週的下一個週一 06:00；其他（系列的）不過期（null）。 */
export function expiryOf(k: Kernel, id: string, knownAt: number): number | null {
  const lead = leadOf(k, id)
  if (!lead) return null
  if (lead.expires !== undefined) return knownAt + lead.expires * MINUTES_PER_DAY
  if (lead.random === true) return weekStartOf(weekNumberOf(knownAt, k.timeRules) + 1, k.timeRules)
  return null
}

/**
 * 系列的線索指的事辦得怎樣了（掛點 leads.follow，系列回答）：done 是辦完了（系列收掉了，或它指的委託都做完、失敗了），active 是它指的委託在手上；
 * 沒有系列的、沒有人回答的是 undefined（照過期的時刻算）。
 */
export function followOf(k: Kernel, state: GameState, id: string): 'done' | 'active' | undefined {
  if (!isText(leadOf(k, id)?.series)) return undefined
  const out = k.hooks.run('leads.follow', { state, lead: id }).map((h) => h.result)
  return out.includes('done') ? 'done' : out.includes('active') ? 'active' : undefined
}

/** 已知、還沒做完、指的事已經辦完的系列線索：記 done（備忘錄收進做完的那一頁，不再等它過期；v0.1.9 H8）。 */
export function followChanges(k: Kernel, state: GameState): Change[] {
  const s = readLeads(state)
  return Object.keys(s.known).filter((id) => s.done[id] === undefined && followOf(k, state, id) === 'done').map((id) => ({ op: DONE_OP, id, at: toMinutes(state.time) }))
}

declare module '../../core' {
  interface HookMap {
    /** 這一條系列線索指的事辦得怎樣了：done 辦完了、active 正在辦；沒開始或不知道就不回答。 */
    'leads.follow': [{ state: GameState; lead: string }, 'done' | 'active' | void]
  }
}

/** 時間到了該過期的已知線索（指的委託接下了、做完了的不算）：變 gone、套 on_expire；回一份報告（沒有就是空的）。time.passed 用。 */
export function expireDrafts(k: Kernel, state: GameState): ReportDraft[] {
  const s = readLeads(state)
  const now = toMinutes(state.time)
  const due: Array<{ id: string; at: number }> = []
  for (const [id, row] of Object.entries(s.known)) {
    if (s.done[id] !== undefined) continue
    const at = expiryOf(k, id, row.at)
    if (at !== null && at <= now && followOf(k, state, id) === undefined) due.push({ id, at })
  }
  if (due.length === 0) return []
  due.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const changes: Change[] = []
  const texts: string[] = []
  const note = leadRules(k).expire_note
  for (const d of due) {
    changes.push({ op: GONE_OP, id: d.id, at: d.at })
    const lead = leadOf(k, d.id)
    if (!lead) continue
    changes.push(...runEffects(k, state, lead.on_expire).changes)
    if (note) texts.push(`線索過期了：${lead.hint}`)
  }
  const summary = note ? texts.join('') : `${due.length} 條線索過期了。`
  return [{
    kind: 'system', action: EXPIRE_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: EXPIRE_ACTION, data: { leads: due.map((d) => d.id) } }],
    changes, outcome: { result: 'ok', summary }, narration: { results: note ? texts : [summary] },
  }]
}
