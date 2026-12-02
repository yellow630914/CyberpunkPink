// L6 功能 home：住處版面的資料檢查（dev/adr/0020 V47；DOWNTIME 7.1、7.4 節）。
// 每一級的版面要存在、種類是 home、每張有一個大門（E）、高一級的版面包含低一級的（左上角對齊，低一級的每一格在高一級是同一種格子）。
// 純函式，載入之後（ready）呼叫；也匯出給測試與之後的編輯器用。

import type { Kernel, SpecialMapEntry } from '../../core'
import { Sheet, isHomeMapKind } from '../../core'
import type { ResidenceEntry } from './model'
import { MAP_KIND, isText, maxLevelOf } from './model'

type Cx = Pick<Kernel, 'content'>

/** 一個住處的版面問題；沒有 layouts 的住處（還沒畫版面）不檢查。 */
export function layoutProblems(k: Cx, r: ResidenceEntry): string[] {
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
    const doors = (def.cells ?? []).filter((m) => m.mark === 'E').length
    if (doors !== 1) p.push(`${at}：${lv} 級的版面 ${id} 要有一個大門（E），現在有 ${doors} 個`)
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
      }
    }
    if (bad.length) p.push(`${at}：${lv + 1} 級的版面沒有包含 ${lv} 級的（左上角對齊，每一格要是同一種格子）：${bad.slice(0, 3).join('、')}${bad.length > 3 ? `……共 ${bad.length} 格` : ''}`)
  }
  return p
}
