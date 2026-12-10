// L6 功能 netrun：沉溺區裡事件與海況給的沉溺，單一來源一次最多 hit_cap（B092；dev/adr/0022 F6；使用者 2026-12-04 裁決 2）。
// 規格：CYBERSPACE 8.1「每一項夾住」（任何單一來源對同一個人、同一次結算最多 +hit_cap）；DATA 深海的 sink_plus（每筆多 +N，先加再夾 hit_cap）。
//
// 做法：沉溺區的一趟進行中，kind 是 event 的報告（事件的效果與選項寫的 sink 增量）在 report.before 算每個人在這一份報告裡的沉溺增量合計，
// 再問掛點 netrun.event_sink（海況，例：深海的漲潮；每一筆正的增量多 +N）加上去，合計夾在這一區的 hit_cap：
// 多的那一段補一筆負的 actor.track 拿掉；沒到上限的（加了海況的加量）補一筆往上的（走 sinkUpChanges，調校的 sink_resist 照算）。
// 戰敗的結算（activity.end 的 defeat accept）不是 event 報告，不受這裡的夾值管（8.1：戰敗結算不受單次上限）；戰鬥裡的快感傷害走 sink.before。

import type { ActorId, Change, GameState, Kernel, ReportDraft } from '../../core'
import { sinkUpChanges, entryWho } from '../../core'
import type { NetRun } from './model'
import { readRun } from './model'
import { runSinkRule } from './sink'

/** 掛點 netrun.event_sink 的回答：每一筆正的增量多加幾點（plus）與給玩家看的名字（label，例：漲潮）。 */
export interface EventSinkAnswer {
  plus: number
  label: string
}

declare module '../../core' {
  interface HookMap {
    /**
     * 沉溺區的一趟進行中，一份事件報告給 actor 的沉溺要結算之前（deep 的漲潮回答）：回答每一筆正的增量多加幾點。
     * 多個回答加起來；plus 不是正整數的略過。處理函式只讀，不改狀態。結果夾在這一區的 hit_cap（eventsink.ts）。
     */
    'netrun.event_sink': [{ state: GameState; run: NetRun; draft: ReportDraft; actor: ActorId }, EventSinkAnswer | void]
  }
}

/** 這份報告給每個人的沉溺：合計與筆數（只算正的 actor.track sink）。 */
function givenBy(draft: ReportDraft): Map<ActorId, { sum: number; n: number }> {
  const out = new Map<ActorId, { sum: number; n: number }>()
  for (const c of draft.changes) {
    if (c.op !== 'actor.track' || c.track !== 'sink' || typeof c.delta !== 'number' || !(c.delta > 0) || typeof c.id !== 'string') continue
    const row = out.get(c.id) ?? { sum: 0, n: 0 }
    row.sum += c.delta
    row.n += 1
    out.set(c.id, row)
  }
  return out
}

/** 掛點 report.before（netrun 的）：事件報告給的沉溺夾在 hit_cap。不是沉溺區、不是事件、沒有給沉溺的沒有變更。 */
export function eventSinkCap(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; lines: string[] } | undefined {
  if (draft.kind !== 'event') return undefined
  // 戰敗的結算（defeat.accept，與戰敗事件開著時的選項）不夾：8.1「戰敗結算不受單次上限」（使用者 2026-12-04 裁決 2）
  if (draft.action?.startsWith('defeat.') || k.activity.active(state).some((a) => a.kind === 'defeat')) return undefined
  const run = readRun(state)
  const rule = run ? runSinkRule(k, run) : null
  if (!run || !rule) return undefined
  const changes: Change[] = []
  const lines: string[] = []
  const cap = rule.hit_cap
  for (const [id, row] of givenBy(draft)) {
    if (!state.actors[id]) continue
    let plus = 0
    const labels: string[] = []
    for (const h of k.hooks.run('netrun.event_sink', { state, run, draft, actor: id })) {
      const r = h.result as EventSinkAnswer | undefined
      if (r && Number.isInteger(r.plus) && r.plus > 0) {
        plus += r.plus
        if (typeof r.label === 'string' && r.label) labels.push(r.label)
      }
    }
    const total = row.sum + plus * row.n
    const target = Math.min(total, cap)
    if (target > row.sum) {
      changes.push(...sinkUpChanges(k, state, id, target - row.sum))
      lines.push(`${labels.join('、') || '海況'}：${entryWho(state, id)}的沉溺多 +${target - row.sum}。`)
    } else if (target < row.sum) {
      changes.push({ op: 'actor.track', id, track: 'sink', delta: target - row.sum })
    }
    if (total > cap) lines.push(`單一來源一次最多沉溺 +${cap}，${entryWho(state, id)}多的 ${total - cap} 點不算。`)
  }
  return changes.length || lines.length ? { changes, lines } : undefined
}
