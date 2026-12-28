// L6 功能 commission：載入警告（不擋載入；Feature.warnings）。一件一段一句。
//   - 最後一段的目標是動手的檢定、資料卻寫了遭遇：那個遭遇不會放（COMMISSIONS 2.3 節）。
//   - 遭遇指定的人（encounter_who）查不到：那一位照位階抽。
//   - 委託自己寫的入口，進圖那一格在守衛的視線裡（COMMISSIONS 第 9 節；SITES 12.5 節「被看到」）：照站崗的距離。進圖那一步照樣先跳遭遇卡，只是不挑它。
// 句子照 dev/adr/0111 第五節。

import type { Kernel, SheetDef } from '../../core'
import { Sheet, guardSight, sees } from '../../core'
import type { CommissionEntry, Rank } from './model'
import { KIND } from './model'
import { patrolsAt } from './guards'

/** 這一段的守衛站在哪些 G（靜態地看資料）：主遭遇的崗位、有巡邏路線的另一個 G（遭遇有兩個人以上）、詞條多出來的那一組站的第二個 G。 */
function holders(def: CommissionEntry, n: number, sheet: Sheet, post: string | undefined, encounter: Rank[], noMain: boolean): string[] {
  const gs = (sheet.def.cells ?? []).filter((c) => c.mark === 'G')
  const out: string[] = []
  const postG = post !== undefined ? gs.find((c) => c.id === post) : gs[0]
  const extra = (def.mod_fx ?? []).some((m) => m.extra_encounter && (m.stage === undefined || m.stage === n))
  const second = extra ? gs.find((c) => c.id !== postG?.id) : undefined
  if (!noMain && encounter.length > 0 && postG) {
    out.push(postG.id)
    const other = encounter.length >= 2 ? gs.find((c) => c.id !== postG.id && c.id !== second?.id && patrolsAt(sheet, c.id)) : undefined
    if (other) out.push(other.id)
  }
  if (second) out.push(second.id)
  return out
}

/** 面的 encounter_who 寫了查不到的敵人（那一位會照位階抽；v0.1.8 G2）；沒有敵人功能的世界不查。 */
function unknownWho(k: Kernel, def: CommissionEntry): string[] {
  if (!k.content.hasKind('enemy') || !Array.isArray(def.stages)) return []
  return def.stages.flatMap((st, i) => (['meat', 'net'] as const).flatMap((face) => {
    const who = st?.faces?.[face]?.encounter_who
    return (Array.isArray(who) ? who : []).filter((id) => typeof id === 'string' && !k.content.has('enemy', id))
      .map((id) => `${KIND}/${def.id}：第 ${i + 1} 段的遭遇指定的 ${id} 查不到，那一位會照位階抽`)
  }))
}

export function commissionWarnings(k: Kernel): string[] {
  const out: string[] = []
  for (const def of k.content.list<CommissionEntry>(KIND)) {
    const total = Array.isArray(def.stages) ? def.stages.length : 0
    out.push(...unknownWho(k, def))
    def.stages?.forEach((st, i) => {
      const face = st?.faces?.meat
      if (!face || typeof face.map !== 'string') return
      const n = i + 1
      const encounter = (Array.isArray(face.encounter) ? face.encounter : []) as Rank[]
      const noMain = n === total && face.goal?.kind === 'check'
      if (noMain && encounter.length > 0) out.push(`${KIND}/${def.id}：第 ${n} 段的目標是動手的檢定，寫了的遭遇不會放`)
      const map = k.content.get('special_map', face.map) as { sheets?: SheetDef[] } | undefined
      const sheetDef = map?.sheets?.find((s) => s.id === (face.sheet ?? map.sheets![0]!.id))
      if (!sheetDef) return
      let sheet: Sheet
      try { sheet = new Sheet(sheetDef) } catch { return }
      const seen = new Set<string>()
      for (const b of Array.isArray(face.branches) ? face.branches : []) {
        if (typeof b?.entry !== 'string' || seen.has(b.entry)) continue
        seen.add(b.entry)
        const e = sheet.marker(b.entry)
        if (!e) continue
        for (const g of holders(def, n, sheet, face.post, encounter, noMain)) {
          const at = sheet.marker(g)?.at
          if (at && sees(sheet, at, e.at, guardSight(k.content, { patrol: patrolsAt(sheet, g), dark: false }))) {
            out.push(`${KIND}/${def.id}：第 ${n} 段的入口 ${e.id} 在 ${g} 的視線裡`)
            break
          }
        }
      }
    })
  }
  return out
}
