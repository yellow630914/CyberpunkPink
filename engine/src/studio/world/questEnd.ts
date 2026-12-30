// studio：編輯器改任務點的清單時，最後一步的「走到結局」跟著最後一步（v0.1.9 E2c；指定的結局與選項 v0.1.9-hotfix I1）。
// 任務線要有一個結果寫 complete 才走得完（features/quest/check.ts）；接下一步時不移走，原本那一步一做完整條線就結束，新的一步玩不到。
// 移的只有「成功」那一條（true 或指定的結局都一樣）；失敗、過期、extra 直接結束的留在原地。選項各走各的結局時，移第一個不是失敗的結局（走同一個的選項一起），別的選項照舊在那裡結束。
// 所以玩家寫的結局不會因為加一步、換順序而不見；拿掉最後一步時，它的結局交給原本通往它的那幾步。純函式。

import { isRecord } from '../../core'
import type { Path } from './questPaths'
import { at, flagsIn, gateOf, needs, outlets, picks, put, words } from './questPaths'

/** 「做成了」寫在哪幾格：選擇是每一個選項（goes 是 alt 的看 alt），別的是 success。分版本的一步結局寫在版本裡，不管 */
function wins(n: unknown): Path[] {
  if (!isRecord(n) || n.kind === undefined || n.variants !== undefined) return []
  if (!picks(n)) return [['success']]
  return n.options.flatMap((o, i): Path[] => (isRecord(o) ? [['options', i, o.goes === 'alt' ? 'alt' : 'success']] : []))
}
const endAt = (n: unknown, p: Path): unknown => at(n, [...p, 'complete']) || undefined
const endIt = (n: unknown, paths: readonly Path[], end: unknown): unknown => paths.reduce((x, p) => put(x, [...p, 'complete'], end), n)
/** 拿掉走到結局；那一份結果因此空了就整份拿掉 */
function unend(n: unknown, paths: readonly Path[]): unknown {
  return paths.reduce((x, p) => (Object.keys(at(x, p) as object).length > 1 ? put(x, [...p, 'complete'], undefined) : put(x, p, undefined)), n)
}

/** 失敗的結局的 id */
export const failedEnds = (endings: unknown): Set<unknown> => new Set((Array.isArray(endings) ? endings : []).flatMap((e) => (isRecord(e) && e.failed === true ? [e.id] : [])))

/** before 是改之前的任務點，after 是加、拿掉、搬過或複製之後的；endings 是這條任務的結局。不用動就原樣回 after。 */
export function keepEnding(before: readonly unknown[], after: unknown[], endings?: unknown): unknown[] {
  const old = before[before.length - 1], last = after.length - 1
  if (last < 0 || after[last] === old) return after
  const failed = failedEnds(endings)
  const ends = wins(old).map((p) => endAt(old, p)).filter((e) => e !== undefined)
  const end = ends.find((e) => !failed.has(e)) ?? ends[0]
  // 只有失敗的結局、別的選項又還能往下走：那是選了就結束的一條，留在原地
  if (end === undefined || (failed.has(end) && after.includes(old) && ends.length < wins(old).length)) return after

  const from = after.indexOf(old)
  if (from >= 0) {
    // 加、複製、換順序：新的最後一步每一條都寫了結局的（複製出來的、玩家排好的）照它的
    const to = wins(after[last]), free = to.some((p) => endAt(after[last], p) === undefined), added = after.length > before.length
    const own = to.length > 0 && (added ? to.some((p) => endAt(after[last], p) !== undefined) : !free)
    if (to.length === 0 || (own && !added)) return after
    const open = own ? [] : outlets(after[last])
    const move = wins(old).filter((p) => endAt(old, p) === end)
    return after.map((n, i) => (i === from ? unend(n, move) : i === last ? endIt(n, open, end) : n))
  }

  // 拿掉了最後一步：只通往它的結果改成直接走到它的結局
  const { flags, flags_any: any } = gateOf(old)
  const waits = (any === undefined ? (Array.isArray(flags) && flags.length === 1 ? flags : []) : flags === undefined && Array.isArray(any) ? any : []) as unknown[]
  const read = new Set(after.flatMap((n) => [...words(needs(n))]))
  const feeds = (n: unknown): Path[] => outlets(n).filter((p) => flagsIn(at(n, p)).some((f) => waits.includes(f) && !read.has(f)))
  if (after.some((n) => feeds(n).length > 0)) return after.map((n) => endIt(n, feeds(n), end))
  // 看不出誰通往它：別的步驟都走不到結局時，交給新的最後一步
  if (after.some((n) => wins(n).some((p) => endAt(n, p) !== undefined))) return after
  const open = wins(after[last]).length > 0 ? outlets(after[last]) : []
  return open.length > 0 ? after.map((n, i) => (i === last ? endIt(n, open, end) : n)) : after
}
