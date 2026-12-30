// studio/world：後來才替一步補寫「失敗」、多加一個選項，任務會不會卡死（v0.1.9-hotfix I1）。
// 沒寫失敗的一步失敗了還開著、可以再試；寫了就是做完了（quest/run.ts 的 settleNode），原本等它成功的步驟就等不到。
// 後面只接一步的由 editStep 補；這裡管分岔、選項各接各的、還等別的步驟的、最後一步。只在照現在的寫法真的走不完時補，補得到才補；純函式。

import { isRecord } from '../../core'
import type { Path, Rec } from './questPaths'
import { at, bare, flagsIn, lower, needs, outlets, picks, put, raise, waitedFlags, words, written } from './questPaths'

/** 裡面有沒有走到結局的寫法（complete、版本的 ending） */
const ends = (v: unknown): boolean => (Array.isArray(v) ? v.some(ends) : isRecord(v) && Object.entries(v).some(([k, x]) => ((k === 'complete' || k === 'ending') && !!x) || ends(x)))
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** 條件有沒有可能成立：只看這條任務自己立的旗標，別的一律當作可能 */
function opens(n: unknown, own: ReadonlySet<string>, have: ReadonlySet<string>): boolean {
  const ok = (f: unknown): boolean => typeof f !== 'string' || !own.has(f) || have.has(f)
  const cond = (c: unknown): boolean => {
    if (!isRecord(c)) return true
    if (c.kind === 'all') return list(c.of).every(cond)
    if (c.kind === 'any') return list(c.of).some(cond)
    return c.kind !== 'flag' || typeof c.key !== 'string' || !c.key.startsWith('story:') || ok(bare(c.key))
  }
  const r = needs(n)
  return list(r.flags).every(ok) && (r.flags_any === undefined || list(r.flags_any).some(ok)) && list(r.all).every(cond) && (r.any === undefined || list(r.any).some(cond))
}

/** 第 i 步照 path 這個結果做完之後，這條任務還有沒有可能走到結局。做得到第 i 步之前一定做過的步驟不算（它們的結局沒有走到）。 */
function stuck(nodes: readonly unknown[], i: number, path: Path): boolean {
  const n = nodes[i], own = written(nodes)
  const extra = [at(n, ['extra']), path[0] === 'options' ? at(n, [...path.slice(0, 2), 'extra']) : undefined]
  if (ends(at(n, path)) || ends(extra)) return false
  const have = new Set([...flagsIn(at(n, path)), ...written(extra)]), past = new Set([i]), seen = new Set([i])
  for (let grew = true; grew;) {
    grew = false
    const need = new Set([...past].flatMap((j) => [...words(needs(nodes[j]))]).map(bare))
    nodes.forEach((x, j) => {
      if (past.has(j) || ![...written(x)].some((f) => need.has(f))) return
      past.add(j); seen.add(j); grew = true
      for (const f of written(x)) have.add(f)
    })
  }
  for (let grew = true; grew;) {
    grew = false
    for (const [j, x] of nodes.entries()) {
      if (seen.has(j) || !opens(x, own, have)) continue
      if (ends(x)) return false
      seen.add(j); grew = true
      for (const f of written(x)) have.add(f)
    }
  }
  return true
}

/** 改了第 i 步之後：新寫的失敗會卡死的，照同一格「成功」接下去（別的步驟等著的旗標；都沒有就走到同一個結局）；又改成可以再試、又清空的，補的跟著拿掉。選擇多了一個還沒寫去處的選項也一樣，照別的選項共同的去處。 */
export function followNew(before: readonly unknown[], after: unknown[], i: number): unknown[] {
  const waited = waitedFlags(after, i)
  const swap = (n: unknown): unknown[] => after.map((x, j) => (j === i ? n : x))
  const holders: Path[] = [[], ...list(at(after[i], ['options'])).map((_, j): Path => ['options', j])]
  let n = after[i]
  for (const h of holders) {
    const path = [...h, 'fail'], fail = at(n, path), was = at(before[i], path)
    const win = at(n, [...h, at(n, [...h, 'goes']) === 'alt' ? 'alt' : 'success'])
    if (!isRecord(fail) || !isRecord(win) || at(before[i], h) === undefined) continue
    const flags = flagsIn(win).filter((f) => waited.has(f)), end = win.complete
    const drop = (x: unknown): unknown => { const y = flags.reduce((z, f) => lower(z, path, f), x); return end && at(y, [...path, 'complete']) === end ? put(y, [...path, 'complete'], undefined) : y }
    const fresh = !isRecord(was) || was.retry === true
    if (fail.retry === true) { if (isRecord(was) && was.retry !== true) n = drop(n) }
    else if (fresh && outlets(n).some((p) => p.join('.') === path.join('.')) && stuck(swap(n), i, path)) {
      const linked = flags.reduce((x, f) => raise(x, path, f), n)
      const tries = [linked, ...(end ? [put(n, [...path, 'complete'], end)] : [])]
      n = tries.find((x) => !stuck(swap(x), i, path)) ?? n
    } else if (isRecord(was) && Object.keys(was).length > Object.keys(fail).length && Object.keys(fail).every((k) => k === 'set_flags' || k === 'complete') && Object.keys((at(drop(n), path) ?? {}) as Rec).length === 0) n = put(n, path, undefined)
  }
  const options = picks(n) ? n.options : []
  options.forEach((o, j) => {
    const path = ['options', j, 'success']
    if (at(before[i], ['options', j]) !== undefined || !isRecord(o) || o.goes !== undefined || (o.success !== undefined && !(isRecord(o.success) && Object.keys(o.success).length === 0)) || !stuck(swap(n), i, path)) return
    const others = options.flatMap((x, k) => (k === j || !isRecord(x) ? [] : [x.goes === 'alt' ? x.alt : x.success])), first = others[0]
    const flags = flagsIn(first).filter((f) => waited.has(f) && others.every((x) => flagsIn(x).includes(f)))
    const end = isRecord(first) && first.complete && others.every((x) => isRecord(x) && x.complete === first.complete) ? first.complete : undefined
    const tries = [flags.reduce((x, f) => raise(x, path, f), n), ...(end ? [put(n, [...path, 'complete'], end)] : [])]
    n = tries.find((x) => !stuck(swap(x), i, path)) ?? n
  })
  return n === after[i] ? after : swap(n)
}
