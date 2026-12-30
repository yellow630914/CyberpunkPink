// L6 功能 series 的成員狀態（純函式，只讀；算給視圖與條件用）。
//   quest       條件 quest { quest, status }：active 進行中、done 完成、closed（錯過）算 failed
//   commission  state.ext.series.done（done、failed）；進行中（手上的委託 job 還在進行、或副本活動就是它）是 active；
//               有發出人、requires 成立而且還沒做過是 waiting（在發出人那裡等著）；其餘還沒開始不列
//   event       state.ext.series.seen 有它是 seen
//   lead        條件 lead { id, status }：過期 gone、做完 done、已知 known
// 系列自己：可見＝綁了人、或 visible_when 成立、或（沒寫 visible_when）有任何成員開始了（不是 waiting）；完成＝done_when 成立。
// 這個檔不 import 別的功能：別的功能的狀態只經登錄表的條件、活動登錄表，與 fixer 存在 state.ext.fixer.jobs 的手上委託（只讀 id 與 status，照格式讀）。

import type { Condition, GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import type { Member, MemberStatus, SeriesEntry } from './model'
import { dataSeries, isText, offerIdOf, readSeries } from './model'

/** 問登錄表一個條件；沒這種條件、或丟錯當作不成立。 */
export function testCond(k: Kernel, state: GameState, cond: Condition | undefined): boolean {
  if (cond === undefined) return true
  try {
    return k.conditions.test(cond, { state, stats: k.stats, timeRules: k.timeRules })
  } catch {
    return false
  }
}

const hasCond = (k: Kernel, kind: string): boolean => k.conditions.kinds().includes(kind)

/** 手上有沒有一件進行中、id 是這個的中間人委託（照 state.ext.fixer.jobs 的格式讀；沒有中間人的功能就沒有）。 */
function jobActive(state: GameState, id: string): boolean {
  const raw = state.ext?.fixer
  const jobs = isRecord(raw) && Array.isArray(raw.jobs) ? raw.jobs : []
  return jobs.some((j) => isRecord(j) && j.id === id && j.status === 'active')
}

/** 這件委託現在在手上進行中：中間人的委託（id 是 series:<系列>:<成員>）還在進行，或正在副本裡。 */
export function commissionActive(k: Kernel, state: GameState, series: string, member: string): boolean {
  if (jobActive(state, offerIdOf(series, member))) return true
  return k.activity.active(state).some((a) => a.kind === 'commission' && a.id === member)
}

/** 一個成員現在的狀態；還沒開始（不列）是 null。 */
export function memberStatus(k: Kernel, state: GameState, def: SeriesEntry, m: Member): MemberStatus | null {
  switch (m.type) {
    case 'quest': {
      if (!hasCond(k, 'quest')) return null
      if (testCond(k, state, { kind: 'quest', quest: m.id, status: 'active' })) return 'active'
      if (testCond(k, state, { kind: 'quest', quest: m.id, status: 'done' })) return 'done'
      if (testCond(k, state, { kind: 'quest', quest: m.id, status: 'closed' })) return 'failed'
      return null
    }
    case 'commission': {
      const done = readSeries(state).done[m.id]
      if (done) return done
      if (commissionActive(k, state, def.id, m.id)) return 'active'
      if (m.issuer && testCond(k, state, m.requires)) return 'waiting'
      return null
    }
    case 'event':
      return readSeries(state).seen.includes(m.id) ? 'seen' : null
    default: {
      if (!hasCond(k, 'lead')) return null
      if (testCond(k, state, { kind: 'lead', id: m.id, status: 'gone' })) return 'gone'
      if (testCond(k, state, { kind: 'lead', id: m.id, status: 'done' })) return 'done'
      if (testCond(k, state, { kind: 'lead', id: m.id })) return 'known'
      return null
    }
  }
}

/** 系列現在看得到嗎（不劇透：還沒開始就不列）。 */
export function seriesVisible(k: Kernel, state: GameState, def: SeriesEntry, depth = 0): boolean {
  if (depth > 4) return false
  if (readSeries(state).bound[def.id] !== undefined) return true
  if (def.visible_when !== undefined) return testCond(k, state, def.visible_when)
  return def.members.some((m) => {
    const s = memberStatus(k, state, def, m)
    return s !== null && s !== 'waiting'
  })
}

/** 系列收進「已完成」了嗎：done_when 成立（故事系列：那條任務線完成或錯過）。 */
export function seriesDone(k: Kernel, state: GameState, def: SeriesEntry): boolean {
  if (def.done_when !== undefined) return testCond(k, state, def.done_when)
  if (def.kind === 'story' || def.kind === 'legend') {
    const q = def.members.find((m) => m.type === 'quest' && m.id === def.id)
    if (q) {
      const s = memberStatus(k, state, def, q)
      return s === 'done' || s === 'failed'
    }
  }
  return false
}

/** 一個條件裡（all、any 一層層往下，not 裡面的不算）有沒有要這條線索、或要它立的旗標。 */
function needsLead(cond: unknown, lead: string, flags: ReadonlySet<string>, depth = 0): boolean {
  if (depth > 12) return false
  if (Array.isArray(cond)) return cond.some((c) => needsLead(c, lead, flags, depth + 1))
  if (!isRecord(cond) || cond.kind === 'not') return false
  if (cond.kind === 'flag') return isText(cond.key) && flags.has(cond.key)
  if (cond.kind === 'lead') return cond.id === lead
  return cond.of !== undefined && needsLead(cond.of, lead, flags, depth + 1)
}

/**
 * 這條線索指的事辦得怎樣了（掛點 leads.follow 的回答；v0.1.9 H8）：
 * 系列收掉了，或同系列裡靠這條線索才接得到的委託（requires 要這條線索、或要它得知時立的旗標）全部做完或失敗 → done；
 * 那幾件有一件在手上 → active；其餘不回答。
 */
export function followOfLead(k: Kernel, state: GameState, lead: string): 'done' | 'active' | undefined {
  const def = dataSeries(k).find((s) => s.members.some((m) => m.type === 'lead' && m.id === lead))
  if (!def) return undefined
  if (seriesDone(k, state, def)) return 'done'
  const e = k.content.hasKind('lead') ? k.content.get<{ id: string; effects?: unknown; on_known?: unknown }>('lead', lead) : undefined
  const flags = new Set([e?.effects, e?.on_known].flatMap((v) => (Array.isArray(v) ? v : [])).flatMap((x) => (isRecord(x) && x.kind === 'flag' && isText(x.key) ? [x.key] : [])))
  const jobs = def.members.filter((m) => m.type === 'commission' && needsLead(m.requires, lead, flags))
  if (jobs.length === 0) return undefined
  if (jobs.some((m) => commissionActive(k, state, def.id, m.id))) return 'active'
  const done = readSeries(state).done
  return jobs.every((m) => done[m.id] !== undefined) ? 'done' : undefined
}

export const memberName = (k: Kernel, m: Member): string => {
  const kind = m.type
  if (!k.content.hasKind(kind)) return m.id
  const e = k.content.get<{ id: string; name?: unknown; title?: unknown; hint?: unknown }>(kind, m.id)
  if (!e) return m.id
  if (kind === 'quest') return isText(e.title) ? e.title : isText(e.name) ? e.name : m.id
  if (kind === 'lead') return isText(e.name) ? e.name : isText(e.hint) ? e.hint : m.id
  return isText(e.name) ? e.name : m.id
}
