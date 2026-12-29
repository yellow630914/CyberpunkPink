// studio：編輯器改任務點的清單時，「結束這條線」跟著最後一步（v0.1.9 E2c）。
// 任務線要有一個結果寫 complete 才走得完（features/quest/check.ts），新的一條線寫在唯一的那一步；接下一步時不移走，第一步做完整條線就結束了。
// 只認最單純的一種：整條線只有最後一步寫、寫在成功、值是 true。玩家或內容自己安排過的（好幾處結束、指定結局、選項各自結束）一概不動。純函式。

import { isRecord } from '../../core'

type Rec = Record<string, unknown>
const endsPlain = (n: unknown): n is Rec & { success: Rec } => isRecord(n) && isRecord(n.success) && n.success.complete === true
/** 裡面有幾個地方寫了 complete */
function endings(v: unknown): number {
  if (Array.isArray(v)) return v.reduce<number>((s, x) => s + endings(x), 0)
  if (!isRecord(v)) return 0
  return Object.entries(v).reduce((s, [k, x]) => s + (k === 'complete' ? 1 : endings(x)), 0)
}
function withoutEnd(n: Rec & { success: Rec }): Rec {
  const { complete: _complete, ...success } = n.success
  void _complete
  const { success: _success, ...rest } = n
  void _success
  return Object.keys(success).length > 0 ? { ...n, success } : rest
}

/** before 是改之前的任務點，after 是加、拿掉、搬過或複製之後的；不用動就原樣回 after。 */
export function keepEnding(before: readonly unknown[], after: unknown[]): unknown[] {
  if (!endsPlain(before[before.length - 1]) || endings(before) !== 1) return after
  const last = after[after.length - 1]
  if (!isRecord(last) || last.kind === 'choice' || last.kind === undefined) return after
  if (after.some((n) => endings(n) > (endsPlain(n) ? 1 : 0))) return after
  const next = after.map((n, i): unknown => {
    if (i < after.length - 1) return endsPlain(n) ? withoutEnd(n) : n
    return endsPlain(n) ? n : { ...(n as Rec), success: { ...(isRecord(last.success) ? last.success : {}), complete: true } }
  })
  return next.some((n, i) => n !== after[i]) ? next : after
}
