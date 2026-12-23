// L6 功能 world：讀檔修復——人在街區上、卻不在任何格子地圖上（0ft）。
// 舊版的委託做完時沒有把人放回街上（副本的地圖都關了，maps.at 是 null，location 還寫著那塊街區）：左邊沒有格子、出口與任務都動不了。
// 讀檔時補回：沒有活動、沒有戰鬥在擋著，location 寫的街區是這份內容裡有的，就照「到這塊街區」的規矩站回它的入口（有實例就沿用，看過的格子留著）。

import type { Change, GameState, Kernel } from '../../core'
import { gridHere } from '../../core'
import { planArrive } from './arrive'
import { BLOCK_KIND, DISTRICT_KIND, blockEntry, isNetDistrict, worldOf, type BlockEntry, type DistrictEntry } from './model'

/**
 * 要補的變更；不用補是 undefined。
 * location 寫的街區還在：站回它的入口。去過的街區這份內容裡沒有了（拿掉了世界包；S1-1）：回到最後去過、還在的街區，都不在就找內容裡第一塊到得了的。
 * 不補：還沒到過任何街區（location.block 沒寫，或寫的是沒去過、內容裡也沒有的地方）、正在戰鬥、有活動在進行（副本兩個階段之間、內海面、事件視窗……人本來就可以不在格子地圖上）、
 * 已經站在一張格子地圖上。
 */
export function repairStreetPosition(k: Kernel, state: GameState): Change[] | undefined {
  const blockId = state.location.block
  if (!blockId || state.battle || k.activity.active(state).length > 0) return undefined
  try {
    // 站的那張地圖這份內容裡沒有（換了包、少了功能）的，讀檔時外殼已經先從圖上下來（Game.reloadState）；直接呼叫到這裡還丟錯的當作不修
    if (gridHere(k, state)) return undefined
  } catch {
    return undefined
  }
  const gone = !blockEntry(k, blockId)
  if (gone && !worldOf(state).visited.includes(blockId)) return undefined
  for (const id of gone ? safeBlocks(k, state) : [blockId]) {
    try {
      return planArrive(k, state, id).changes
    } catch {
      // 那塊街區的版面站不上去、地圖查不到之類：換下一塊；都不行就不修，也不讓讀檔失敗
    }
  }
  return undefined
}

/** 可以把人放回去的街區：最近去過的在前，再來是內容裡的每一塊；橋接區與網內的區不放。 */
function safeBlocks(k: Kernel, state: GameState): string[] {
  const all = k.content.list<BlockEntry>(BLOCK_KIND).map((b) => b.id)
  return [...new Set([...[...worldOf(state).visited].reverse(), ...all])].filter((id) => {
    const b = blockEntry(k, id)
    return !!b && b.kind !== 'bridge' && !isNetDistrict(k.content.get<DistrictEntry>(DISTRICT_KIND, b.district))
  })
}
