// L6 功能 home：站在家具旁邊能做的事（M5-home-furnish；工單要做的第 7 項）。
// 只列入口的 id，讓介面與別的功能接：sleep（睡一覺，rest）、stash（開箱子）、channel（開頻道，M5-ui-channel）、craft（組裝，M4）、surgery（自己動刀，M4）、dive（潛入，M4）。
// 這一張不做那些事。條件：人在這一處的地圖裡、站在那件家具的四鄰格（暗格在大門以外的任何一格）。唯讀。

import type { GameState, Kernel } from '../../core'
import { insideOf } from './enter'
import { defOfRow, layoutAt } from './furn'
import { homeRules, readHome } from './model'
import { ownShopHere } from './shop'
import { adjacentTo, hiddenCapacity } from './stash'

/** 家具的功能 → 入口的 id（一件家具可能有好幾個）。 */
export const FUNC_USES: Readonly<Record<string, string>> = {
  bed: 'sleep', storage: 'stash', safe: 'stash', stream: 'channel', workbench: 'craft', mechrack: 'craft', surgery: 'surgery', netpod: 'dive',
}

export interface HereUse {
  /** 入口的 id：sleep、stash、channel、craft、surgery、dive、shop（站在一樓的店面圖上：在自己的店工作） */
  id: string
  /** 是哪一件家具的（uid）；暗格沒有家具是 null */
  furniture: string | null
  item: string | null
  name: string
}

/** 站在家具旁邊能做的事（每件家具每種入口一筆）；不在家的地圖裡是空的。 */
export function hereUses(k: Kernel, state: GameState): HereUse[] {
  const inside = insideOf(state)
  const at = state.maps.at
  if (!inside || !at || at.map !== inside.map) return []
  const b = readHome(state).bases[inside.base]
  if (!b) return []
  const out: HereUse[] = []
  for (const row of b.furniture) {
    if (!adjacentTo(k, row, { sheet: at.sheet, x: at.x, y: at.y })) continue
    const def = defOfRow(k, row)
    for (const id of new Set(def.funcs.map((f) => FUNC_USES[f]).filter((x): x is string => !!x))) out.push({ id, furniture: row.uid, item: row.item, name: def.name })
  }
  // 站在一樓的店面圖上（自己的店）：在自己的店工作（shop，M5-shop；做是 workShift）
  if (ownShopHere(k, state, undefined, b.id)) out.push({ id: 'shop', furniture: null, item: null, name: '店面' })
  if (hiddenCapacity(k, b) !== null) {
    const layout = layoutAt(k, b, b.level, homeRules(k).slots_default)
    if (layout?.sheets[at.sheet]?.markerAt(at.x, at.y)?.mark !== 'E') out.push({ id: 'stash', furniture: null, item: null, name: '暗格' })
  }
  return out
}
