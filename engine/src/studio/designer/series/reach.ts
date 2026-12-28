// 系列接起來之後走不走得下去（v0.1.8 F1；dev/work/triage-r55.md A1、A2）：某一件失敗（或成功）之後，後面全都走不到；好感的門檻比系列裡拿得到的還高。
// 都只是提醒：玩家本來就可以這樣設計，好感也可以在系列以外的地方增加。看組好的那幾筆算，不看文字。純函式。

import type { ContentEntry } from '../../../core'
import { isRecord } from '../../../core'
import type { SeriesPlanItem } from '../../../shell/ai/seriesDesigner'
import { deadAfter } from '../../../shell/ai/seriesDesigner'
import { canFail, deadFails, recs } from '../../world/endings'
import type { WorldView } from '../../world/types'
import { findEntry, winnerOf } from '../../world/view'
import { isReady, itemOf, itemsOf, linkOf } from './common'
import type { SeriesDesign, SeriesIds, SeriesPackEntry, SeriesProblem } from './types'

type Side = 'good' | 'bad'
type Rec = Record<string, unknown>
/** 每一種結果最多拿到多少主要人物的好感；沒有這一格是走不到那種結果。 */
type Gains = Partial<Record<Side, number>>

const SIDES: readonly Side[] = ['good', 'bad']
const SIDE_NAME: Readonly<Record<Side, string>> = { good: '成功', bad: '失敗' }
/** 成敗的組合一件兩種，超過這麼多件就不算好感（系列的上限是 9 件，玩家可以再加）。 */
const COUNT_MAX = 12

const gainOf = (effects: unknown, who: string): number => recs(effects).reduce((n, e) => n + (e.kind === 'affinity' && e.key === who && typeof e.amount === 'number' ? e.amount : 0), 0)

function eventGains(e: Rec, who: string): Gains {
  const out: Gains = {}
  for (const o of recs(e.options)) {
    const res = isRecord(o.outcomes) ? o.outcomes : {}
    // 「先不要」什麼都沒有寫，不算一種結果
    for (const [side, list] of [['good', res.success ?? res.any], ['bad', res.fail]] as const) if (recs(list).length > 0) out[side] = Math.max(out[side] ?? -Infinity, gainOf(list, who))
  }
  return out
}

/** 一條任務：每一點取最多的那一種結果（只能走其中一條的只算一條），加上那一種結局裡最多的報酬。 */
function questGains(q: ContentEntry, who: string): Gains {
  const nodes = recs(q.nodes)
  const best = nodes.map((n) => {
    const options = recs(n.options)
    return Math.max(0, ...(options.length > 0 ? options : [n]).flatMap((x) => [x.success, ...(canFail(x) ? [x.fail] : [])]).map((r) => (isRecord(r) ? gainOf(r.effects, who) : 0)))
  })
  // 任一的幾條：互相會收掉的兩點不會都做到
  const raised = (n: Rec): unknown[] => (recs(n.options).length > 0 ? recs(n.options) : [n]).flatMap((x) => [x.success, x.fail]).flatMap((r) => (isRecord(r) && Array.isArray(r.set_flags) ? r.set_flags : []))
  const shuts = (a: Rec, b: Rec): boolean => recs(q.missable).some((m) => m.node === b.id && Array.isArray(m.closed_by) && m.closed_by.some((f) => raised(a).includes(f)))
  const most = (i: number, taken: readonly Rec[]): number => {
    if (i === nodes.length) return 0
    const n = nodes[i]!, skip = most(i + 1, taken)
    return best[i] === 0 || taken.some((t) => shuts(t, n) && shuts(n, t)) ? skip : Math.max(skip, best[i]! + most(i + 1, [...taken, n]))
  }
  // 已經有的任務線可能很長：不分哪一條，全部加起來
  const sum = nodes.length > COUNT_MAX ? best.reduce((a, b) => a + b, 0) : most(0, [])
  const out: Gains = {}, dead = new Set(deadFails(q))
  for (const e of recs(q.endings)) {
    if (dead.has(e)) continue
    const side: Side = e.failed === true ? 'bad' : 'good', reward = isRecord(e.reward) ? gainOf(e.reward.effects, who) : 0
    out[side] = Math.max(out[side] ?? -Infinity, sum + reward)
  }
  return recs(q.endings).length > 0 ? out : { good: sum, bad: sum }
}

/** 走到 target 之前最多多少好感：每一件的成敗都試過，照先後一件一件開。前面那幾件自己的門檻（在系列外面補的）過了就至少有那麼多。走不到是 null。 */
function mostBefore(items: readonly SeriesPlanItem[], gains: ReadonlyMap<string, Gains>, target: SeriesPlanItem): number | null {
  const needed = new Set<string>()
  const walk = (x: SeriesPlanItem): void => { for (const k of x.after) { const p = items.find((y) => y.key === k); if (p && !needed.has(k)) { needed.add(k); walk(p) } } }
  walk(target)
  const others = items.filter((x) => x.key !== target.key && gains.has(x.key))
  let best: number | null = null
  for (let mask = 0; mask < 2 ** others.length; mask++) {
    const result = new Map(others.map((x, i): [string, Side] => [x.key, (mask >> i) & 1 ? 'bad' : 'good']))
    if (others.some((x) => gains.get(x.key)![result.get(x.key)!] === undefined)) continue
    const done = new Set<string>()
    const ready = (x: SeriesPlanItem): boolean => x.after.every((k) => !items.some((y) => y.key === k) || (done.has(k) && (x.on === 'any' || x.on === result.get(k))))
    let have = 0
    for (;;) {
      const open = others.filter((x) => !done.has(x.key) && ready(x))
      const next = open.find((x) => x.affinity <= have) ?? open.filter((x) => needed.has(x.key)).sort((a, b) => a.affinity - b.affinity)[0]
      if (!next) break
      have = Math.max(have, next.affinity) + Math.max(0, gains.get(next.key)![result.get(next.key)!]!)
      done.add(next.key)
    }
    if (ready(target)) best = Math.max(best ?? 0, have)
  }
  return best
}

/** 接不下去的、好感不夠的，一件一句。 */
export function reachNotes(view: WorldView, d: SeriesDesign, ids: SeriesIds, entries: readonly SeriesPackEntry[], packId: string): SeriesProblem[] {
  const items = itemsOf(d).filter((x) => isReady(d, x))
  const who = ids.person ?? d.settings.person
  const gains = new Map<string, Gains>()
  for (const x of items) {
    const link = linkOf(d, x), found = link !== undefined ? findEntry(view, 'quest', link) : undefined
    const entry = link !== undefined ? (found && winnerOf(found).entry) : entries.find((e) => e.key === x.key && e.kind === x.kind)?.entry
    if (entry) gains.set(x.key, x.kind === 'quest' ? questGains(entry, who) : eventGains(entry, who))
  }
  const title = (key: string): string => `「${itemOf(d, key)!.title}」`
  const note = (x: SeriesPlanItem, line: string, shown: string): SeriesProblem => ({
    problem: { level: 'warning', source: 'warning', path: '', msg: shown, kind: x.kind, id: ids.items[x.key]!, pack: packId }, key: x.key, line, shown,
  })
  return items.flatMap((x) => {
    const out: SeriesProblem[] = []
    for (const side of SIDES) {
      if (gains.get(x.key)?.[side] === undefined) continue
      const dead = deadAfter(items, x.key, side)
      if (dead.length > 0) out.push(note(x, `${x.key} ${SIDE_NAME[side]}之後，後面的 ${dead.join('、')} 都走不到。`, `${title(x.key)}${SIDE_NAME[side]}之後，後面的${dead.map(title).join('')}都走不到。`))
    }
    if (x.affinity > 0 && who !== '' && items.length <= COUNT_MAX) {
      const most = mostBefore(items, gains, x)
      if (most !== null && most < x.affinity) out.push(note(x, `${x.key} 要好感 ${x.affinity}，照系列走到這裡最多 ${most}。`, `${title(x.key)}要好感 ${x.affinity}，照系列走到這裡最多 ${most}。`))
    }
    return out
  })
}
