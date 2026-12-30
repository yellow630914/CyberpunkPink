// studio/world：世界編輯器裡一步接一步的任務點（v0.1.9 H9）。
// 引擎只看條件決定一步開不開（DATA 14.5），清單的順序只用來展示；先後照內容最普遍的寫法接：前一步的結果立旗標（set_flags），後一步的條件讀它（requires.flags）。
// 加、複製一步預設接在上一步後面；拿掉、換順序時跟著改接。只認「一步接一步」的寫法（linkOf），分岔與別的寫法一概不動。純函式。

import { isRecord } from '../../core'
import { keepEnding } from './questEnd'
import { uniqueId } from './view'

type Rec = Record<string, unknown>
type Path = Array<string | number>
const GATE = ['flags', 'flags_any'] as const

/** 「做完這一步」的旗標名（任務設計師組任務時用同一個）。 */
export const stepFlag = (quest: string, node: string): string => `${quest}_${node}`.toLowerCase().replace(/[^a-z0-9_]+/g, '_')

const flagsIn = (v: unknown): string[] => (isRecord(v) && Array.isArray(v.set_flags) ? v.set_flags.filter((f): f is string => typeof f === 'string') : [])
function written(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => written(x, out))
  else if (isRecord(v)) { for (const f of flagsIn(v)) out.add(f); for (const x of Object.values(v)) written(x, out) }
  return out
}
/** 裡面寫了哪些字；skip 那個鍵底下的不算 */
function words(v: unknown, skip = '', out = new Set<string>()): Set<string> {
  if (typeof v === 'string') out.add(v)
  else if (Array.isArray(v)) v.forEach((x) => words(x, skip, out))
  else if (isRecord(v)) for (const [k, x] of Object.entries(v)) if (k !== skip) words(x, skip, out)
  return out
}
const at = (v: unknown, path: Path): unknown => path.reduce<unknown>((x, k) => (Array.isArray(x) || isRecord(x) ? (x as Rec)[k as string] : undefined), v)
function put(v: unknown, path: Path, x: unknown): unknown {
  if (path.length === 0) return x
  const [k, ...rest] = path as [string | number, ...Path]
  if (Array.isArray(v)) return v.map((y, i) => (i === k ? put(y, rest, x) : y))
  const next = { ...(isRecord(v) ? v : {}) }
  const inner = put(next[k], rest, x)
  if (inner === undefined) delete next[k]; else next[k] = inner
  return next
}

/**
 * 這一步做完、線還沒結束的每一種結果寫在哪裡。沒寫失敗、或失敗寫了可以再試的，失敗時這一步還開著，不算；寫了別的失敗就是做完了（quest/run.ts 的 settleNode），要算，不然失敗之後沒有下一步。
 */
function outlets(n: unknown): Path[] {
  if (!isRecord(n)) return []
  const out: Path[] = []
  const sides = (o: unknown, path: Path): void => {
    if (!isRecord(o)) return
    if (o.goes !== 'alt') out.push([...path, 'success'])
    for (const side of ['fail', 'alt']) if (isRecord(o[side]) && !(side === 'fail' && (o.fail as Rec).retry === true)) out.push([...path, side])
  }
  if (n.kind === 'choice') (Array.isArray(n.options) ? n.options : []).forEach((o, i) => sides(o, ['options', i]))
  else sides(n, [])
  const expire = at(n, ['deadline', 'on_expire'])
  if (isRecord(expire) && expire.close === true) out.push(['deadline', 'on_expire'])
  return out.filter((p) => !(at(n, p) as Rec | undefined)?.complete)
}
const raise = (n: unknown, path: Path, f: string): unknown => (flagsIn(at(n, path)).includes(f) ? n : put(n, [...path, 'set_flags'], [...flagsIn(at(n, path)), f]))
function lower(n: unknown, path: Path, f: string): unknown {
  const left = flagsIn(at(n, path)).filter((x) => x !== f)
  return flagsIn(at(n, path)).includes(f) ? put(n, [...path, 'set_flags'], left.length > 0 ? left : undefined) : n
}
/** 整步裡面都不立這個旗標 */
function without(v: unknown, f: string): unknown {
  if (Array.isArray(v)) return v.map((x) => without(x, f))
  if (!isRecord(v)) return v
  return Object.fromEntries(Object.entries(v).flatMap(([k, x]) => {
    if (k !== 'set_flags' || !Array.isArray(x)) return [[k, without(x, f)]]
    const left = x.filter((y) => y !== f)
    return left.length > 0 ? [[k, left]] : []
  }))
}
/** 不論怎麼做完都立的旗標，而且只有這一步立 */
function doneFlags(nodes: readonly unknown[], i: number): string[] {
  const others = written(nodes.filter((_, j) => j !== i)), ways = outlets(nodes[i])
  return [...written(nodes[i])].filter((f) => !others.has(f) && ways.every((p) => flagsIn(at(nodes[i], p)).includes(f)))
}

type Gate = Partial<Record<(typeof GATE)[number], unknown>>
const needs = (n: unknown): Rec => (isRecord(n) && isRecord(n.requires) ? n.requires : {})
const gateOf = (n: unknown): Gate => Object.fromEntries(GATE.filter((k) => needs(n)[k] !== undefined).map((k) => [k, needs(n)[k]]))
/** 換掉「前面做完了什麼」那一格，別的條件原樣 */
function gated(n: unknown, gate: Gate): unknown {
  if (!isRecord(n)) return n
  const kept = Object.entries(needs(n)).filter(([k]) => !(GATE as readonly string[]).includes(k))
  const requires = { ...gate, ...Object.fromEntries(kept) }
  const { requires: _old, ...rest } = n
  void _old
  return Object.keys(requires).length > 0 ? put(n, ['requires'], requires) : rest
}

/** 第 i 步後面接著哪一步、用哪個旗標：那一步的條件只等這一個旗標，而且沒有別的步驟讀它。分岔與別的寫法是 null。 */
function linkOf(nodes: readonly unknown[], i: number): { to: number; flag: string } | null {
  for (const flag of doneFlags(nodes, i)) {
    const readers = nodes.flatMap((n, j) => (j !== i && words(needs(n)).has(flag) ? [j] : []))
    const gate = gateOf(nodes[readers[0]!])
    if (readers.length === 1 && gate.flags_any === undefined && Array.isArray(gate.flags) && gate.flags.length === 1 && gate.flags[0] === flag) return { to: readers[0]!, flag }
  }
  return null
}

/** 第 i 步做完就立一個旗標；已經有接續用的就用它。做完線就結束的回 null。 */
function finishFlag(quest: string, nodes: unknown[], i: number, known?: string): string | null {
  const ways = outlets(nodes[i])
  if (ways.length === 0) return null
  const base = stepFlag(quest, String((nodes[i] as Rec).id ?? i + 1))
  const have = doneFlags(nodes, i)
  const flag = known !== undefined && have.includes(known) ? known : have.find((f) => f === base || f.startsWith(`${base}_`)) ?? uniqueId(base, words(nodes))
  nodes[i] = ways.reduce((n, p) => raise(n, p, flag), nodes[i])
  return flag
}

/** 加一步或複製一步（新的在第 i 個）：接在上一步後面，原本接著上一步的改接在它後面。 */
function linkNew(quest: string, before: readonly unknown[], after: unknown[], i: number): unknown[] {
  if (i === 0) return after
  const link = linkOf(before, i - 1), mine = written(before[i - 1])
  // 上一步後面分岔了：複製的留著原樣，只有加在最後面的空白一步照接
  const forked = !link && before.some((n, j) => j !== i - 1 && [...words(needs(n))].some((w) => mine.has(w)))
  if (forked && [...written(after[i])].some((f) => mine.has(f))) return after
  const next = [...after]
  next[i] = doneFlags(before, i - 1).reduce(without, next[i])
  const flag = finishFlag(quest, next, i - 1, link?.flag)
  if (flag === null) return after
  next[i] = gated(next[i], { flags: [flag] })
  if (link) {
    const to = link.to + (link.to >= i ? 1 : 0), mineNow = finishFlag(quest, next, i)
    if (mineNow !== null) next[to] = gated(next[to], { flags: [mineNow] })
  }
  return next
}

/** 換了順序：連著的一段（清單上相鄰、一步接一步）在新的順序裡還是連著的，就照新的順序重接。order：新的第 j 個是原本的第幾個。 */
function relink(quest: string, before: readonly unknown[], after: unknown[], order: readonly number[]): unknown[] {
  let next = after
  for (let head = 0; head < before.length; head++) {
    let tail = head
    const flags: Array<string | undefined> = []
    for (let l = linkOf(before, tail); l?.to === tail + 1; l = linkOf(before, tail)) { flags[tail] = l.flag; tail++ }
    const run = order.flatMap((was, j) => (was >= head && was <= tail ? [j] : []))
    const moved = run.some((j, n) => order[j] !== head + n), together = run[run.length - 1]! - run[0]! === run.length - 1
    if (moved && together && run.slice(0, -1).every((j) => outlets(next[j]).length > 0)) {
      next = [...next]
      next[run[0]!] = gated(next[run[0]!], gateOf(before[head]))
      for (const j of run.slice(1)) next[j] = gated(next[j], { flags: [finishFlag(quest, next, j - 1, flags[order[j - 1]!])!] })
    }
    head = tail
  }
  return next
}

/** 這條任務的某一步自動取的接續旗標（自己取的名字不算）。 */
export function isAutoFlag(quest: unknown, flag: string): boolean {
  if (!isRecord(quest) || !Array.isArray(quest.nodes)) return false
  return quest.nodes.some((n) => isRecord(n) && written(n).has(flag) && [flag, flag.replace(/_\d+$/, '')].includes(stepFlag(String(quest.id), String(n.id))))
}

/** 改接之後沒有人等的接續旗標拿掉（只拿自動取的名字，免得檢查提醒沒有人讀）。 */
function tidy(quest: string, before: readonly unknown[], after: unknown[]): unknown[] {
  const read = words(after, 'set_flags')
  return before.reduce<unknown[]>((list, n, i) => {
    const flag = linkOf(before, i)?.flag, id = isRecord(n) ? n.id : undefined, own = stepFlag(quest, String(id))
    if (flag === undefined || read.has(flag) || (flag !== own && flag.replace(/_\d+$/, '') !== own)) return list
    return list.map((x) => (isRecord(x) && x.id === id ? without(x, flag) : x))
  }, after)
}

/** 任務點的清單變了（加、複製、拿掉、換順序一次一步）：結束跟著最後一步（keepEnding），先後跟著改接。看不出是哪一種的只管結束。 */
export function changeSteps(quest: string, before: readonly unknown[], after: unknown[]): unknown[] {
  return tidy(quest, before, rewire(quest, before, after))
}
function rewire(quest: string, before: readonly unknown[], after: unknown[]): unknown[] {
  const order = after.map((n) => before.indexOf(n))
  const ended = keepEnding(before, after)
  const added = order.flatMap((was, j) => (was < 0 ? [j] : []))
  const inOrder = order.filter((was) => was >= 0).every((was, j, l) => j === 0 || was > l[j - 1]!)
  if (after.length === before.length + 1 && added.length === 1 && inOrder) return linkNew(quest, before, ended, added[0]!)
  if (added.length > 0) return ended
  if (after.length === before.length) return relink(quest, before, ended, order)
  if (after.length !== before.length - 1 || !inOrder) return ended
  const gone = before.findIndex((n) => !after.includes(n)), link = linkOf(before, gone)
  if (!link) return ended
  const to = link.to - (link.to > gone ? 1 : 0)
  return ended.map((n, j) => (j === to ? gated(n, gateOf(before[gone])) : n))
}

/**
 * 改了第 i 步裡面的東西：後面接著一步時，新長出來的做完的結果（多一個選項、寫了失敗）也立接續的旗標，不然走到那裡就沒有下一步；
 * 失敗改成可以再試的拿掉它，失敗又清空的整份拿掉（回到可以再試）。原本就在的結果不補。
 */
export function editStep(before: readonly unknown[], after: unknown[], i: number): unknown[] {
  const link = linkOf(before, i)
  if (!link || before.length !== after.length) return after
  const old = new Set(outlets(before[i]).map((p) => p.join('.')))
  const holders = (n: unknown): Path[] => [[], ...(isRecord(n) && Array.isArray(n.options) ? n.options.map((_, j): Path => ['options', j]) : [])]
  let n = after[i]
  for (const p of outlets(n)) if (!old.has(p.join('.'))) n = raise(n, p, link.flag)
  for (const h of holders(n)) {
    const path = [...h, 'fail'], fail = at(n, path), was = at(before[i], path)
    if (!isRecord(fail)) continue
    if (fail.retry === true) n = lower(n, path, link.flag)
    else if (Object.keys(fail).join() === 'set_flags' && flagsIn(fail).join() === link.flag && isRecord(was) && Object.keys(was).length > 1) n = put(n, path, undefined)
  }
  return n === after[i] ? after : after.map((x, j) => (j === i ? n : x))
}

/** 表單上「做完這一步」的旗標寫成一句話：不論怎麼做完都立、只有那一步立的才算；標題一樣的加上第幾步。 */
export function stepFlagNames(nodes: unknown): Array<{ id: string; name: string }> {
  const list = Array.isArray(nodes) ? nodes : []
  const titles = list.map((n) => (isRecord(n) && typeof n.title === 'string' ? n.title.trim() : ''))
  return list.flatMap((n, i) => {
    const t = titles[i]!
    const name = t === '' ? `做完第 ${i + 1} 步` : `做完『${t}』${titles.indexOf(t) !== titles.lastIndexOf(t) ? `（第 ${i + 1} 步）` : ''}`
    return outlets(n).length > 0 ? doneFlags(list, i).map((id) => ({ id, name })) : []
  })
}
