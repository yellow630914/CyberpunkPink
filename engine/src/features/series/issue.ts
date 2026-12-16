// L6 功能 series 的發出：委託成員怎麼交到玩家手上（不改 fixer、不改 npcs）。
//   issuer.fixer  回答掛點 fixer.offers（fixer 宣告）：這位中間人的板子上多一件手寫的委託，Offer.id 是 series:<系列>:<成員>
//   issuer.npc    回答掛點 npcs.topics（npcs 宣告）：那位 NPC 的互動選單多一項「接下：<委託名>」；act 是 series.take:<系列>:<成員>，
//                 takeSeriesDraft 把它變成一份帶 launch 的報告（開委託副本；origin { by: series, ext: { series, member } }）
// 成員出現的條件：requires 成立、還沒做過（done 沒有它）、手上還沒有（中間人的板子自己扣掉手上的）。系列不讓任何內容出現或消失，這裡只是把成員交出去。
// 報酬（中間人路）：沒有談判的委託照 commission_rule 的 quest_pay 公式（基準 × 規模 × 類型，四捨五入到十位；資料沒寫用同一組預設）。

import type { ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, isRecord } from '../../core'
import type { Member, SeriesEntry } from './model'
import { ID_PREFIX, TAKE_ACT, TAKE_ACTION, dataSeries, isText, offerIdOf, readSeries } from './model'
import { commissionActive, testCond } from './status'

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 }
const DEFAULT_BASE: Record<string, number> = { 1: 400, 2: 1200, 3: 4000, 4: 13000, 5: 40000 }
const DEFAULT_SCALE: Record<string, number> = { small: 0.6, medium: 1, large: 1.8 }

interface CommissionLike extends ContentEntry {
  name?: unknown
  brief?: unknown
  kind?: unknown
  scale?: unknown
  grade?: unknown
  stages?: unknown
  series?: unknown
  tags?: unknown
}

function gradeOf(c: CommissionLike): number {
  const g = c.grade
  if (typeof g === 'number' && Number.isInteger(g) && g >= 1 && g <= 5) return g
  return typeof g === 'string' && Object.hasOwn(ROMAN, g) ? ROMAN[g]! : 1
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)

/** 一件手寫的委託的報酬（C$）：commission_rule/default 的 quest_pay 公式；資料沒寫的欄位用內建的預設。 */
export function rewardOf(k: Kernel, c: CommissionLike): number {
  const rule = k.content.hasKind('commission_rule') ? k.content.get<ContentEntry & { quest_pay?: unknown }>('commission_rule', 'default') : undefined
  const q = isRecord(rule?.quest_pay) ? rule!.quest_pay : {}
  const pick = (table: unknown, key: unknown, fallback: Record<string, number> | undefined): number | undefined =>
    (isRecord(table) && typeof key === 'string' ? num(table[key]) : undefined) ?? (typeof key === 'string' ? fallback?.[key] : undefined)
  const base = pick(q.base, String(gradeOf(c)), DEFAULT_BASE) ?? 0
  const scale = pick(q.scale, c.scale, DEFAULT_SCALE) ?? 1
  const type = pick(q.type, c.kind, undefined) ?? 1
  return Math.max(0, Math.round((base * scale * type) / 10) * 10)
}

const commissionOf = (k: Kernel, id: string): CommissionLike | undefined => (k.content.hasKind('commission') ? k.content.get<CommissionLike>('commission', id) : undefined)

/** 系列或這件委託的標籤被內容篩選（contentOff）關掉了：不發出（系列自己不擋內容，但關掉的題材不該從這裡交到玩家手上）。 */
function tagsOff(state: GameState, def: SeriesEntry, c: CommissionLike): boolean {
  const off = state.rules.contentOff
  const tags = [...(def.tags ?? []), ...(Array.isArray(c.tags) ? (c.tags as unknown[]) : [])]
  return tags.some((t) => typeof t === 'string' && off.includes(t))
}

/** 這個委託成員現在可以發出（要有發出人在場的人才查；這裡只看成員自己：沒做過、沒在進行、requires 成立）。 */
function issuable(k: Kernel, state: GameState, def: SeriesEntry, m: Member): boolean {
  if (m.type !== 'commission' || !m.issuer) return false
  if (readSeries(state).done[m.id] !== undefined) return false
  if (commissionActive(k, state, def.id, m.id)) return false
  return testCond(k, state, m.requires)
}

// ---- 中間人 ----

/** 掛點 fixer.offers 的回答：這位中間人今天多出來的委託。 */
export function offersOf(k: Kernel, state: GameState, fixer: string) {
  const out: Array<Record<string, unknown>> = []
  for (const def of dataSeries(k)) {
    for (const m of def.members) {
      if (m.issuer?.fixer !== fixer || !issuable(k, state, def, m)) continue
      const c = commissionOf(k, m.id)
      if (!c || !Array.isArray(c.stages) || c.stages.length === 0 || tagsOff(state, def, c)) continue
      const title = isText(c.name) ? c.name : m.id
      const brief = isText(c.brief) ? c.brief : isText(def.journal?.summary) ? def.journal!.summary : title
      out.push({ id: offerIdOf(def.id, m.id), commission: clone(c), title, brief, reward: rewardOf(k, c), unknowns: [] })
    }
  }
  return out
}

// ---- NPC ----

/** 掛點 npcs.topics 的回答：這個人現在發出的系列委託（「接下：<委託名>」）。 */
export function topicsFor(k: Kernel, state: GameState, npc: string) {
  const out: Array<{ id: string; label: string; act: string }> = []
  for (const def of dataSeries(k)) {
    for (const m of def.members) {
      if (m.issuer?.npc !== npc || !issuable(k, state, def, m)) continue
      const c = commissionOf(k, m.id)
      if (!c || tagsOff(state, def, c)) continue
      out.push({ id: offerIdOf(def.id, m.id), label: `接下：${isText(c.name) ? c.name : m.id}`, act: `${TAKE_ACT}:${def.id}:${m.id}` })
    }
  }
  return out
}

/** 話題的 act（series.take:<系列>:<成員>）拆開；不是這個格式是 null。 */
function parseAct(act: unknown): { series: string; member: string } | null {
  if (typeof act !== 'string' || !act.startsWith(`${TAKE_ACT}:`)) return null
  const rest = act.slice(TAKE_ACT.length + 1)
  const i = rest.indexOf(':')
  return i > 0 && i < rest.length - 1 ? { series: rest.slice(0, i), member: rest.slice(i + 1) } : null
}

/**
 * NPC 話題的 act 交進來：回一份帶 launch 的報告草稿（開那件委託的副本）。
 * 找不到這一件、已經做過或在進行、requires 不成立、現在有別的活動擋著，丟 ActionBlocked（原因一句）。
 */
export function takeSeriesDraft(k: Kernel, state: GameState, act: string): ReportDraft {
  const at = parseAct(act)
  const def = at ? dataSeries(k).find((s) => s.id === at.series) : undefined
  const m = at && def ? def.members.find((x) => x.type === 'commission' && x.id === at.member) : undefined
  if (!at || !def || !m || !m.issuer?.npc) throw new ActionBlocked('沒有這件委託。')
  const c = commissionOf(k, m.id)
  if (!c) throw new ActionBlocked('沒有這件委託。')
  if (tagsOff(state, def, c)) throw new ActionBlocked('這一類內容被你的內容篩選關掉了。')
  if (readSeries(state).done[m.id] !== undefined) throw new ActionBlocked('這件委託你已經做過了。')
  if (commissionActive(k, state, def.id, m.id)) throw new ActionBlocked('這件委託正在進行。')
  if (!testCond(k, state, m.requires)) throw new ActionBlocked(m.requires ? (k.conditions.explain(m.requires, { state, stats: k.stats, timeRules: k.timeRules }) ?? '現在還接不到這件委託。') : '現在還接不到這件委託。')
  const why = k.activity.blockOf(state, `commit:${TAKE_ACTION}`)
  if (why) throw new ActionBlocked(why)
  const name = isText(c.name) ? c.name : m.id
  const text = `你接下了「${name}」。`
  return {
    kind: 'action', action: TAKE_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: TAKE_ACTION, data: { series: def.id, member: m.id } }],
    changes: [], outcome: { result: 'ok', summary: text }, narration: { results: [text] },
    launch: [{ kind: 'commission', setup: { def: m.id }, origin: { by: 'series', ref: m.id, ext: { series: def.id, member: m.id } } }],
  }
}

export { ID_PREFIX }
