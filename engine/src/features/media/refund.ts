// 回到快照時退回素材的使用次數（M7-media-gaps 第二節；OPINION 第 3 節；暫定）。
// 掛點 media.refund（唯讀）：回到快照（rewind.keep）時，media 問 { current, restored }——誰要退料誰回答（opinion 的「重來這一場」），
// 回答 string[]：要各退回一次使用次數的料（素材 ft… 或片 cl…）。多個回答合併、同一件只退一次；沒有人回答就是不退（現況）。
// 退的是「回去之後那份素材庫」裡那件料的次數 +1，不超過快照那一刻那件的次數（快照裡沒有它就不超過 20 的格式上限）；查不到的略過。
// 寫回走 record.ts 的 onRewind（同一個 ext 變更，沒有和別的 rewind.keep 掛鉤排序的問題）。

import type { GameState, Kernel } from '../../core'
import { isText } from './model'

declare module '../../core' {
  interface HookMap {
    /** 回到快照時要退回一次使用次數的料（media 問、別的功能答）：素材 ft… 或片 cl…。 */
    'media.refund': [{ current: GameState; restored: GameState }, string[] | void]
  }
}

/** 格式上的次數上限（model.ts 讀檔時夾 0～20）。 */
export const USES_CAP = 20

/** 問掛點 media.refund：合併回答、去重、略過不是字串的。 */
export function refundsOf(k: Kernel, current: GameState, restored: GameState): string[] {
  const out = new Set<string>()
  for (const { result } of k.hooks.run('media.refund', { current, restored })) {
    if (!Array.isArray(result)) continue
    for (const ref of result) if (isText(ref)) out.add(ref)
  }
  return [...out]
}

/** 一件料退一次之後的次數：+1，不超過上限 cap；本來就已經不小於上限的不動（不往下扣）。 */
export const refundedUses = (uses: number, cap: number): number => Math.max(uses, Math.min(uses + 1, cap))
