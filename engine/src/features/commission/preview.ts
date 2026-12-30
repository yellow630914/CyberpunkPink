// L6 功能 commission：選路時的地圖預覽（UI 7.4.2 節；SITES 12.5 節「踩點看過的守衛」；dev/adr/0111 第五節）。純函式、唯讀。
//
// 階段對話框選好現實面之後，畫面在選路時就要畫出這一段會用的地圖：每一條路的入口在哪、踩點看過的守衛站哪裡、★ 在哪裡。
// 守衛的位置照 guards.ts 的分站（和開圖時是同一份）；要畫視線時畫面自己用核心的 sightCells 與 guardSight，不經過探索。

import type { GameState, Kernel } from '../../core'
import { Sheet, mapDef } from '../../core'
import { reopenDoors } from './doors'
import { skipStand, starOf } from './goal'
import { patrolsAt, planGuards } from './guards'
import type { Run } from './model'
import { effectsFor, faceOf, gradeOf } from './model'
import { resumePlace } from './resume'
import { listed } from './run'

export interface PreviewEntry {
  branch: string
  marker: string
  at: [number, number]
  /** 踩點開出來的路 */
  scouted: boolean
}

export interface PreviewGuard {
  post: string
  at: [number, number]
  patrol: boolean
  count: number
}

export interface PreviewView {
  map: string
  sheet: string
  /** 列得出來的每一條路（沒踩到的 scouted 不列），照 branches 的順序 */
  entries: PreviewEntry[]
  /** 踩點看過這一段的守衛才列（setup.scouted.guards 含這一段）：照分站，一個 G 一列；沒踩到是空的 */
  guards: PreviewGuard[]
  /** 前面的段在這一張圖頁上開過的門（'x,y'；doors.ts）：版面上是上鎖的門，進去時是開著的，畫面照開著的門畫。沒有開過的沒有這一欄 */
  doors?: string[]
  /** ★（地圖還沒開也照同一個算法算） */
  goal: { at: [number, number]; marker?: string } | null
  /**
   * 接著上一段走時人會站的那一格（0la-A；resume.ts）：上一段也是現實面、用同一張地圖才有。有這一欄時，選哪一條路都從這裡出發（入口照列，畫面可以改畫成起點）。
   * sheet 可能和上面的 sheet 不同（上一段停在別的樓層）。
   */
  from?: { sheet: string; at: [number, number] }
  /**
   * 代勞（連動 skip_explore）對這一段生效時出發站在哪（0lf-A；goal.ts 的 skipStand）：guard 是守衛旁邊（進圖跳「要先動手嗎」），
   * goal 是這一段沒有守衛、站在 ★ 旁邊。沒有代勞沒有這一欄（畫面寫代勞的提示時照它寫「直接到守衛那裡」或「直接到目標旁邊」）。
   */
  skip?: 'guard' | 'goal'
}

/** 選了現實面之後（選路時、玩的時候都有）；還沒選面、這一段選的不是現實面、或這一段沒有地圖是 null。 */
export function previewOf(k: Kernel, state: GameState, run: Run): PreviewView | null {
  if (run.step !== 'branch' && run.step !== 'play') return null
  const face = faceOf(run)
  if (run.face !== 'meat' || !face || typeof face.map !== 'string') return null
  const map = mapDef(k, face.map)
  const def = map.sheets.find((s) => s.id === (face.sheet ?? map.sheets[0]!.id)) ?? map.sheets[0]!
  const sheet = new Sheet(def)
  const entries: PreviewEntry[] = []
  for (const b of face.branches.filter((x) => listed(run, x))) {
    const m = typeof b.entry === 'string' ? sheet.marker(b.entry) : undefined
    if (m) entries.push({ branch: b.id, marker: m.id, at: [m.at[0], m.at[1]], scouted: b.kind === 'scouted' })
  }
  const guards: PreviewGuard[] = []
  if ((run.setup.scouted?.guards ?? []).includes(run.stage)) {
    for (const group of Object.values(planGuards(k, state, run, face, sheet, gradeOf(run.def.grade) ?? 1).guards)) {
      for (const m of group.members) {
        const at = sheet.marker(m.post)?.at
        if (at) guards.push({ post: m.post, at: [at[0], at[1]], patrol: patrolsAt(sheet, m.post), count: m.count })
      }
    }
  }
  // 進圖時寫回的是同一份（run.ts 的 planMeat）：這裡只取這一張圖頁的
  const doors = reopenDoors(k, run, face.map, '').changes.flatMap((c) => (c.op === 'map.sheet' && c.sheet === def.id ? Object.keys(c.cells ?? {}) : []))
  const star = starOf(k, run, { taken: false })
  // 代勞（連動 skip_explore）直接站到遭遇（沒有守衛時 ★）旁邊時不接著走（和 planMeat 一樣；goal.ts 的 skipStand）
  const skip = effectsFor(run, run.stage).skip ? skipStand(k, run, sheet, planGuards(k, state, run, face, sheet, gradeOf(run.def.grade) ?? 1)) : undefined
  const from = skip ? undefined : resumePlace(k, run, face, map)
  return { map: face.map, sheet: def.id, entries, guards, ...(doors.length ? { doors } : {}), goal: star ? { at: star.at, ...(star.marker ? { marker: star.marker } : {}) } : null, ...(from ? { from } : {}), ...(skip ? { skip: skip.to } : {}) }
}
