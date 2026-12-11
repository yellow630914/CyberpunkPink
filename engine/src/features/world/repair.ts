// L6 功能 world：讀檔修復——人在街區上、卻不在任何格子地圖上（0ft）。
// 舊版的委託做完時沒有把人放回街上（副本的地圖都關了，maps.at 是 null，location 還寫著那塊街區）：左邊沒有格子、出口與任務都動不了。
// 讀檔時補回：沒有活動、沒有戰鬥在擋著，location 寫的街區是這份內容裡有的，就照「到這塊街區」的規矩站回它的入口（有實例就沿用，看過的格子留著）。

import type { Change, GameState, Kernel } from '../../core'
import { gridHere } from '../../core'
import { planArrive } from './arrive'
import { blockEntry } from './model'

/**
 * 要補的變更；不用補是 undefined。
 * 不補：還沒到過任何街區（location.block 沒寫）、這份內容裡沒有那塊街區、正在戰鬥、有活動在進行（副本兩個階段之間、內海面、事件視窗……人本來就可以不在格子地圖上）、
 * 已經站在一張格子地圖上。
 */
export function repairStreetPosition(k: Kernel, state: GameState): Change[] | undefined {
  const blockId = state.location.block
  if (!blockId || state.battle || k.activity.active(state).length > 0) return undefined
  try {
    // 存檔站的那張地圖這份內容裡沒有（換了包、少了功能）：gridHere 會丟錯。修復找不到東西是略過，不是讓整份存檔讀不進來
    if (gridHere(k, state)) return undefined
    if (!blockEntry(k, blockId)) return undefined
    return planArrive(k, state, blockId).changes
  } catch {
    // 那塊街區的版面站不上去、站的地圖查不到之類：不修，也不讓讀檔失敗
    return undefined
  }
}
