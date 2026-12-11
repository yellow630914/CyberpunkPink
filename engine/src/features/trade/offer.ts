// L6 功能 trade：「這裡買這樣東西要多少」（待修 0hn；使用者 2026-12-11 裁決：錢、物品與正文對不上，引擎先定價錢，正文照結果寫）。
//
// 自由行動（AI 判定、算回報、寫正文）談到買東西時，價錢的唯一來源：
//   - 人站在一間店的設施上、這間店今天上架這樣東西：照這間店的報價（quote，含店家倍率、區倍率、行情、區域狀態、折扣、今天的殺價；今天有優惠的照優惠價），並帶今天還剩幾個；
//   - 其餘（街上的販賣機、攤子，或這間店不賣）：目錄價乘這一區這個貿易類別的行情（街邊價；沒有店家倍率與折扣）。
// 貨架上標 6（食物行情 ×1.10）的咖啡，自由行動也是 6，不再各算各的（0hk：貨架 6、自由行動 5）。
// 只讀內容與狀態，不改狀態、不碰亂數。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import { dealPrice, itemOf, marketMult, priced, quote, round, shopsAt, stockOf, tradeCategoryOf } from './model'
import { shopBlock } from './checkout'

export interface LocalOffer {
  /** 買一個的價錢 */
  price: number
  /** 站在一間店裡、這間店今天上架時：店名與今天還剩幾個（0 是賣完了）；街邊價沒有 */
  shop?: { id: string; name: string; left: number }
}

/** 現在站的位置（區、街區、設施標記）；缺的是 undefined。 */
function placeOf(state: GameState): { district?: string; block?: string; facility?: string } {
  const l = isRecord(state.location) ? state.location : {}
  const s = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)
  return { district: s(l.district), block: s(l.block), facility: s(l.facility) }
}

/**
 * 在現在站的地方買一個這樣東西的價錢；東西沒有定價（查不到、不能買）是 undefined。
 * 站在店裡、而且這間店今天上架這樣東西時回店價與剩幾個；否則是街邊價。
 */
export function localOffer(k: Kernel, state: GameState, id: string): LocalOffer | undefined {
  const it = itemOf(k, id)
  if (!priced(it)) return undefined
  const at = placeOf(state)
  if (at.block && at.facility) {
    for (const shop of shopsAt(k, at.block, at.facility)) {
      if (shopBlock(k, state, shop) !== null) continue
      const row = stockOf(k, state, shop).find((r) => r.item === id)
      if (!row) continue
      const price = dealPrice(k, state, shop, id) ?? quote(k, state, shop, id, 'buy').price
      return { price, shop: { id: shop.id, name: shop.name, left: row.left } }
    }
  }
  return { price: round(it.price * marketMult(k, at.district, tradeCategoryOf(k, it))) }
}
