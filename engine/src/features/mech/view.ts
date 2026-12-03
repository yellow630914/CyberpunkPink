// L6 功能 mech：給畫面的視圖 mechView(run, unitId)——這一具的檔位、可以換的檔、充能的格、部位的狀態、灰掉的原因。
// 純函式、唯讀；畫面照它畫機體條旁邊的按鈕與標記（M6-ui-mech），不必認得規則。

import type { BattleSide, BattleUnit, BattleView, SyncGear } from '../../core'
import { SYNC_GEARS, syncRuleOf } from '../../core'
import { activateBlocks } from './actions'
import { advancedBlock, backlashOf, frameOf, gearBlocks, gearOf, isMech, mechExt, mechRules, readyOf } from './model'

export interface MechGearView {
  id: SyncGear
  /** 「淺」「標準」「深」「全」 */
  name: string
  current: boolean
  /** 這一檔的檢定加減 */
  check: number
  /** 這一檔的回灌（%）；這具機甲開不了這一檔是 null */
  backlash_pct: number | null
  /** 現在換不到的原因（一條一個條件）；空的就是換得到 */
  blocks: string[]
}

export interface MechView {
  unit: string
  /** 有準備好的機甲嗎（沒有就沒有啟動鈕） */
  ready: boolean
  /** 啟動中嗎 */
  active: boolean
  /** 這一場啟動過了 */
  used: boolean
  frame?: { id: string; name: string; grade: number }
  /** 啟動的條件：不成立的每一條原因 */
  activate: { ok: boolean; blocks: string[] }
  /** 現在的檔位（啟動中才有） */
  gear?: SyncGear
  /** 回灌現在是幾 %（啟動中才有） */
  backlash_pct?: number
  /** 四個檔位（啟動中才有）；這一輪已經換過檔就每一檔都灰掉 */
  gears: MechGearView[]
  shift: { used: boolean; blocks: string[] }
  /** 淺檔：機甲的進階動作灰掉的原因（不在淺檔是 null） */
  advanced_block: string | null
  /** 主砲的充能：標出的格、第幾輪充的、現在能不能開火 */
  charge: { side: BattleSide; cells: [number, number]; round: number; ready: boolean } | null
  /** 部位：被打掉的武器 id、腿（下一個回合沒有行動點加值）、感測頭（命中減值）、同步鏈路（這一輪被干擾） */
  parts: { arm: string[]; leg: boolean; sensor: boolean; link: boolean }
  stalled: boolean
  open: boolean
  /** 下來的時候剩的機體耐久（寫回存檔用；損毀是 0）；沒下來過沒有 */
  left?: number
  /** 損毀時壞掉的武器 */
  broke?: string
}

/** 這一具機甲現在的樣子；單位不存在回傳 null。 */
export function mechView(view: BattleView, unitId: string): MechView | null {
  const u: BattleUnit | undefined = view.battle.units[unitId]
  if (!u) return null
  const ready = readyOf(u)
  const ext = mechExt(u)
  const active = isMech(u)
  const blocks = activateBlocks(view, u)
  const frame = ready ? frameOf(view.k, ready.frame) : undefined
  const rule = syncRuleOf(view.k.content)
  const shifted = !!ext && ext.shifted_round === view.battle.round
  const out: MechView = {
    unit: u.id, ready: !!ready, active, used: !!ext?.used,
    ...(frame && ready ? { frame: { id: frame.id, name: frame.name, grade: ready.grade } } : {}),
    activate: { ok: !!ready && blocks.length === 0, blocks: ready ? blocks : [] },
    gears: [], shift: { used: shifted, blocks: shifted ? ['這個回合已經換過檔了。'] : [] },
    advanced_block: advancedBlock(view, u, mechRules(view.k).advanced[0] ?? ''),
    charge: null,
    parts: { arm: active ? [...(u.hull!.off ?? [])] : [], leg: !!ext?.parts.leg, sensor: !!ext?.parts.sensor, link: ext?.parts.link !== undefined },
    stalled: !!u.hull?.stalled, open: !!u.hull?.open,
    ...(ext?.left !== undefined ? { left: ext.left } : {}),
    ...(ext?.broke !== undefined ? { broke: ext.broke } : {}),
  }
  if (active && ext) {
    const fid = String(u.hull!.ext?.frame ?? '')
    const f = frameOf(view.k, fid)
    out.gear = gearOf(u)
    out.backlash_pct = Math.round(u.hull!.backlash * 100)
    out.gears = SYNC_GEARS.map((g) => ({
      id: g, name: rule.gears[g].name, current: g === out.gear, check: rule.gears[g].check,
      backlash_pct: f ? (f.backlash[SYNC_GEARS.indexOf(g)] === null ? null : Math.round(backlashOf(view, u, f, g, false) * 100)) : null,
      blocks: [...gearBlocks(view, u, g), ...(shifted && g !== out.gear ? ['這個回合已經換過檔了。'] : [])],
    }))
    if (ext.charge) out.charge = { side: ext.charge.side, cells: ext.charge.cells, round: ext.charge.round, ready: ext.charge.round < view.battle.round }
  }
  return out
}
