// L6 功能 home：住處版面的資料檢查（dev/adr/0020 V47；DOWNTIME 7.1、7.4 節）。
// 每一級的版面要存在、種類是 home、每張有一個大門（E）、高一級的版面包含低一級的（左上角對齊，低一級的每一格在高一級是同一種格子）。
// 純函式，載入之後（ready）呼叫；也匯出給測試與之後的編輯器用。

import type { Kernel, SpecialMapEntry } from '../../core'
import { Sheet, isHomeMapKind, isRecord, pointKey } from '../../core'
import { roomsProblems } from './furn'
import type { ResidenceEntry } from './model'
import { MAP_KIND, isText, maxLevelOf } from './model'

type Cx = Pick<Kernel, 'content'>

/**
 * 一張版面（special_map）自己的問題：要有一個大門（E）、rooms 的格式、rooms 列的字母在 zones 裡真的有、每間房從大門與連接格走得到。
 * prefix 是每一句的開頭（例：`residence/r_x：2 級的版面 smk_home_l2`）；回傳問題的清單。
 */
function mapProblems(map: SpecialMapEntry, prefix: string): string[] {
  const p: string[] = []
  const def = map.sheets[0]
  if (def) {
    const doors = (def.cells ?? []).filter((m) => m.mark === 'E').length
    if (doors !== 1) p.push(`${prefix} 要有一個大門（E），現在有 ${doors} 個`)
  }
  for (const m of roomsProblems(map.rooms)) p.push(`${prefix}：${m}`)
  if (isRecord(map.rooms)) {
    // 房間是版面 zones 的區塊（小寫字母）：rooms 列的每一個字母在版面上都要真的有這個區塊
    const letters = new Set<string>()
    for (const sh of map.sheets) for (let y = 0; y < sh.size[1]; y++) for (let x = 0; x < sh.size[0]; x++) { const z = sh.zones?.[y]?.[x]; if (z && /[a-z]/.test(z)) letters.add(z) }
    for (const z of Object.keys(map.rooms)) if (!letters.has(z)) p.push(`${prefix}：rooms.${z} 在版面的 zones 裡找不到這個區塊`)
    // 每間房從大門（E）、連接格走得到（一條一句）：房間是 zones 的區塊，區塊裡至少一格能走的地板要從入口走得進去
    const reached = new Set<string>()
    for (const sh of map.sheets) {
      const s = new Sheet(sh)
      const starts: Array<{ x: number; y: number }> = []
      for (const m of sh.cells ?? []) if (m.mark === 'E') starts.push({ x: m.at[0], y: m.at[1] })
      for (const l of sh.links ?? []) for (const [x, y] of l.at ?? []) starts.push({ x, y })
      for (const other of map.sheets) for (const l of other.links ?? []) if (l.to === sh.id && l.land) starts.push({ x: l.land[0], y: l.land[1] })
      const pass = (x: number, y: number): boolean => s.walkable(x, y) || !!s.traitsAt(x, y).locked
      const ok = new Set<string>()
      for (const st of starts) for (const key of s.reachable(st, pass)) ok.add(key)
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const z = s.zoneAt(x, y)
        if (z && s.walkable(x, y) && ok.has(pointKey(x, y))) reached.add(z)
      }
    }
    for (const z of Object.keys(map.rooms)) if (!reached.has(z)) p.push(`${prefix}：${(map.rooms as Record<string, { name?: string }>)[z]?.name ?? z}（${z}）這間房從大門走不到`)
  }
  return p
}

/**
 * 版面的問題。給一個住處（k 與住處）：那個住處自己寫的每一級版面（沒有 layouts 的住處用內建的版面，不檢查）；
 * 只給一張版面（special_map 的定義，例：內建的 DEFAULT_HOME_LAYOUTS 的一張）：kind 要是 home，加上這一張自己的問題。
 */
export function layoutProblems(map: SpecialMapEntry): string[]
export function layoutProblems(k: Cx, r: ResidenceEntry): string[]
export function layoutProblems(a: Cx | SpecialMapEntry, r?: ResidenceEntry): string[] {
  if (r === undefined) {
    const map = a as SpecialMapEntry
    return [...(isHomeMapKind(map.kind) ? [] : [`special_map/${map.id}：kind 是 ${String(map.kind)}，家的版面要是 home`]), ...mapProblems(map, `special_map/${map.id}`)]
  }
  return residenceProblems(a as Cx, r)
}

function residenceProblems(k: Cx, r: ResidenceEntry): string[] {
  if (r.layouts === undefined) return []
  const p: string[] = []
  const at = `residence/${r.id}`
  const lo = Math.max(1, r.level)
  const hi = maxLevelOf(r)
  const sheets = new Map<number, Sheet>()
  for (let lv = lo; lv <= hi; lv++) {
    const id = r.layouts[String(lv) as '1']
    if (!isText(id)) continue
    const map = k.content.get<SpecialMapEntry>(MAP_KIND, id)
    if (!map) {
      p.push(`${at}：${lv} 級的版面 ${id} 不存在（special_map）`)
      continue
    }
    if (!isHomeMapKind(map.kind)) {
      p.push(`${at}：${lv} 級的版面 ${id} 的 kind 是 ${String(map.kind)}，家的版面要是 home`)
      continue
    }
    const def = map.sheets[0]
    if (!def) continue
    p.push(...mapProblems(map, `${at}：${lv} 級的版面 ${id}`))
    sheets.set(lv, new Sheet(def))
  }
  for (let lv = lo; lv < hi; lv++) {
    const low = sheets.get(lv)
    const up = sheets.get(lv + 1)
    if (!low || !up) continue
    if (low.w > up.w || low.h > up.h) {
      p.push(`${at}：${lv + 1} 級的版面（${up.w}×${up.h}）比 ${lv} 級的（${low.w}×${low.h}）小，高一級的版面要包含低一級的`)
      continue
    }
    const bad: string[] = []
    for (let y = 0; y < low.h; y++) {
      for (let x = 0; x < low.w; x++) {
        if (low.kindAt(x, y) !== up.kindAt(x, y)) bad.push(`${x},${y}（${lv} 級是 ${low.kindAt(x, y)}、${lv + 1} 級是 ${up.kindAt(x, y)}）`)
        else if (low.zoneAt(x, y) !== up.zoneAt(x, y)) bad.push(`${x},${y}（區塊 ${lv} 級是 ${low.zoneAt(x, y) ?? '無'}、${lv + 1} 級是 ${up.zoneAt(x, y) ?? '無'}：家具屬於哪一間房不能變）`)
      }
    }
    if (bad.length) p.push(`${at}：${lv + 1} 級的版面沒有包含 ${lv} 級的（左上角對齊，每一格要是同一種格子）：${bad.slice(0, 3).join('、')}${bad.length > 3 ? `……共 ${bad.length} 格` : ''}`)
  }
  return p
}
