import type { BattleActionOption, BattleOptions } from '@engine/src'
import type { MechView } from '@engine/src/features/mech'

/**
 * 機體的面板（M6-ui-mech）：啟動、換檔、解除，內海的「啟動構裝體」。
 * 能不能啟動、為什麼不能、哪一檔換不到、回灌幾 %、剩幾回合，全部讀引擎（battleOptions 的行動、features/mech 的 mechView）；這裡只排版。
 */

/** 畫在機體面板的行動 id（圓環外那一列不重複列）：現實的機甲啟動、換檔、解除，內海的構裝體啟動。 */
export const MECH_PANEL_ACTIONS: readonly string[] = ['mech.activate', 'mech.shift', 'mech.release', 'net_body']

export interface MechPanelAction { action: BattleActionOption; reason: string | null }
export interface MechPanelGear { id: string; name: string; current: boolean; check: number; backlashPct: number | null; reason: string | null }
export interface MechPanelModel {
  /** 機甲的名字與級（準備好了才有；內海的構裝體沒有） */
  frame?: { name: string; grade: number }
  active: boolean
  /** 啟動鈕：現實是 mech.activate，內海是 net_body；灰掉時帶引擎的原因 */
  activate: MechPanelAction | null
  release: MechPanelAction | null
  /** 換檔：這一輪已經換過、淺檔的進階動作不能用……都是引擎給的說明 */
  shift: MechPanelAction | null
  gears: MechPanelGear[]
  /** 淺檔：機甲的進階動作灰掉的原因 */
  advancedBlock: string | null
}

export function mechPanel(options: BattleOptions, mv: MechView | null, reasonOf: (a: BattleActionOption) => string | null): MechPanelModel | null {
  const find = (id: string): MechPanelAction | null => {
    const a = options.actions.find((x) => x.id === id)
    return a ? { action: a, reason: reasonOf(a) } : null
  }
  const activate = find('mech.activate') ?? find('net_body')
  const release = find('mech.release')
  const shift = find('mech.shift')
  if (!activate && !release && !shift) return null
  return {
    ...(mv?.frame ? { frame: { name: mv.frame.name, grade: mv.frame.grade } } : {}),
    active: !!mv?.active,
    activate: mv?.active ? null : activate, release, shift,
    gears: (mv?.gears ?? []).map((g) => ({ id: g.id, name: g.name, current: g.current, check: g.check, backlashPct: g.backlash_pct, reason: g.blocks.length ? g.blocks.join('\n') : null })),
    advancedBlock: mv?.advanced_block ?? null,
  }
}

/**
 * 機體的拍子（核心一律記成 tag hull，data.mount 是啟動、data.end 是怎麼下來的，end 為 break 是損毀）：
 * 紀錄畫成機甲的圖示；啟動標亮、損毀標紅。不是機體的拍子回傳 null。
 */
export function hullBeat(b: { tag?: string; data?: Record<string, unknown> }): 'mount' | 'break' | 'end' | 'hit' | null {
  if (b.tag !== 'hull' && b.tag !== 'hull.break') return null
  if (b.data?.mount === true) return 'mount'
  if (b.tag === 'hull.break' || b.data?.end === 'break') return 'break'
  return typeof b.data?.end === 'string' ? 'end' : 'hit'
}
