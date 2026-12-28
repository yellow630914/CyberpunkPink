// studio/world：任務線走不到的失敗結局（v0.1.8 S4、S5）。編輯器的檢查與任務設計師的稿（studio/designer/problems.ts）用同一個判斷。純函式，只看資料。

import type { ContentEntry } from '../../core'
import { isRecord } from '../../core'
import type { WorldProblem } from './types'

type Rec = Record<string, unknown>
export const recs = (v: unknown): Rec[] => (Array.isArray(v) ? v.filter(isRecord) : [])

/** 會失敗的動作（DATA 14.4）：沒有這些的任務點，寫了 fail 也走不到。 */
const RISKS = ['check', 'combat', 'netfight', 'opinion', 'commission'] as const
export const canFail = (at: Rec): boolean => RISKS.some((k) => at[k] !== undefined)

/** 玩家會結算的每一處：有選項的任務點是它的每個選項，沒有的是任務點自己。 */
export function questSites(quest: ContentEntry): Array<{ path: string; at: Rec; option: boolean }> {
  return recs(quest.nodes).flatMap((n, i): Array<{ path: string; at: Rec; option: boolean }> => {
    const options = recs(n.options)
    return options.length > 0 ? options.map((at, j) => ({ path: `nodes[${i}].options[${j}]`, at, option: true })) : [{ path: `nodes[${i}]`, at: n, option: false }]
  })
}

/** 結果裡（任何深度：extra、期限……）寫了走到哪個結局；分版本的任務點寫在版本的 ending。true 是預設的結局。 */
function endsIn(v: unknown, out: Set<unknown>): void {
  if (Array.isArray(v)) v.forEach((x) => endsIn(x, out))
  else if (isRecord(v)) for (const [k, x] of Object.entries(v)) { if (k === 'complete' || k === 'ending') out.add(x); else endsIn(x, out) }
}

/** 沒有任何任務點走得到的失敗結局。 */
export function deadFails(quest: ContentEntry): Rec[] {
  const reached = new Set<unknown>()
  const take = (at: Rec, skip: readonly string[]): void => { for (const [k, v] of Object.entries(at)) if (!skip.includes(k)) endsIn(v, reached) }
  for (const { at } of questSites(quest)) take(at, canFail(at) ? [] : ['fail'])
  // 有選項的任務點：自己的 success、fail 不會結算，其他的（extra、期限）會
  for (const n of recs(quest.nodes)) if (recs(n.options).length > 0) take(n, ['options', 'success', 'fail'])
  const endings = recs(quest.endings)
  if (reached.has(true)) reached.add(endings.some((e) => e.id === 'done') ? 'done' : endings[0]?.id)
  return endings.filter((e) => e.failed === true && !reached.has(e.id))
}

/** 編輯器的提醒：不算錯、不擋存。 */
export const deadFailWarnings = (quest: ContentEntry): WorldProblem[] => deadFails(quest).map((e) => ({
  level: 'warning', source: 'warning', code: 'dead_fail', path: `endings[${recs(quest.endings).indexOf(e)}]`,
  msg: `失敗的結局「${String(e.title ?? '') || String(e.id)}」沒有任何任務點走得到。`,
}))
