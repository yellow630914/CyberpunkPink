// L6 功能 trade 的授權鎖（CYBERWARE 第 5 節；0es、0ie）。
// 買一件帶授權鎖的成品：一律照售價買下，買到的那一件帶授權鎖（data.lock）；沒有買斷、訂閱、契約的選擇（使用者 2026-12-11，0ie）。
// 哪些成品帶授權鎖、鎖的紀錄怎麼寫、每週的授權費怎麼算，都是別的功能的事（義體是 cyberware，規則表 cyber_rule）：
// 這裡只宣告掛點 trade.license，請它們回答「這一件買了要掛什麼鎖」，自己不認得「授權鎖」是什麼。沒有人回答就不掛鎖、照原價。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'

declare module '../../core' {
  interface HookMap {
    /** 買一件成品（設計圖的 id，原廠組合）時問：買到的那一件要掛什麼鎖。回傳 { lock, fee_weekly? }（lock 的格式由回答的功能定，trade 原樣放進成品資料的 lock；fee_weekly 是每週要付的授權費，貨架上只顯示、不算）；沒有授權鎖的不回傳。 */
    'trade.license': [{ state: GameState; item: string }, { lock: Record<string, unknown>; fee_weekly?: number } | void]
  }
}

/** 買了這件成品要掛的鎖（沒有人回答、格式不對是 undefined）。 */
export function licenseLock(k: Kernel, state: GameState, item: string): Record<string, unknown> | undefined {
  for (const { result } of k.hooks.run('trade.license', { state, item })) {
    if (isRecord(result) && isRecord(result.lock)) return JSON.parse(JSON.stringify(result.lock)) as Record<string, unknown>
  }
  return undefined
}

/** 買了這件成品每週要付的授權費（回答的功能給的 fee_weekly；沒有授權鎖、沒寫、不是正數是 undefined）。貨架上顯示用，不參與結帳。 */
export function licenseFee(k: Kernel, state: GameState, item: string): number | undefined {
  for (const { result } of k.hooks.run('trade.license', { state, item })) {
    if (isRecord(result) && isRecord(result.lock) && typeof result.fee_weekly === 'number' && Number.isFinite(result.fee_weekly) && result.fee_weekly > 0) return result.fee_weekly
  }
  return undefined
}
