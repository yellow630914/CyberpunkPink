// L6 功能 trade 的預約（0ij；SITES 13.3 玻璃岸的網內藝廊：「訪客可以看，買要先預約（交涉 DC 13，失敗就等下週）」）。
// 預約是主動的一次交涉檢定（報告 trade.reserve，kind action）；成功這一週（週一 06:00 起算）買得了，失敗要等下週再約。買的那一側的擋法在 extras.ts 的 reserveBlock。

import type { Change, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, clone, dcFor, rollCheck } from '../../core'
import { shopBlock } from './checkout'
import { RESERVE_ACTION, RESERVE_ATTR, RESERVE_SKILL, reserveAskBlock, weekOf } from './extras'
import { shopEntry, tradeChange, tradeOf, tradeRules } from './model'

/** 現在能不能去約這間店：店沒開、不用預約、這週已經約過的原因（一句話）；能約是 null。 */
export function reserveBlockNow(k: Kernel, state: GameState, shop: string): string | null {
  const entry = shopEntry(k, shop)
  if (!entry) return `沒有 ${shop} 這間店。`
  return shopBlock(k, state, entry) ?? reserveAskBlock(k, state, entry)
}

/**
 * 預約（報告 trade.reserve）：一次交涉檢定（魅力＋交涉，DC 照 shop.reserve_dc 再經難度設定）；成功（含大成功）這一週買得了，失敗（含大失敗）要等下週。
 * 不成立（店沒開、這週已經約過）丟 ActionBlocked。骰子照 deriveRng（用途帶店的 id）；擲過骰的報告多一筆 rng 推進游標。
 */
export function reserveDraft(k: Kernel, state: GameState, shopId: string): ReportDraft {
  const why = reserveBlockNow(k, state, shopId)
  if (why) throw new ActionBlocked(why)
  const shop = shopEntry(k, shopId)!
  const actor = state.pc!
  const dc = dcFor(shop.reserve_dc!, state.rules)
  const roll = rollCheck(k.stats, state, { actor, attr: RESERVE_ATTR, skill: RESERVE_SKILL, dc, purpose: `${RESERVE_ACTION}/${shop.id}`, tags: ['trade', 'reserve'] })
  const ok = roll.degree === 'critical' || roll.degree === 'success'
  const name = state.actors[actor]!.name
  const trade = tradeOf(state)
  trade.reserve[shop.id] = { week: weekOf(k, state), ok }
  const summary = ok
    ? `${name}在${shop.name}談了預約，約上了：這一週可以來買。`
    : `${name}在${shop.name}談預約，沒談成：要等下週再約。`
  const beats: TimelineBeat[] = [
    { layer: 'meat', actor, text: summary, tag: RESERVE_ACTION, data: { shop: shop.id, ok, degree: roll.degree, dc } },
    { layer: 'meat', actor, text: `${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'trade.roll', data: { degree: roll.degree } },
  ]
  const changes: Change[] = [{ op: 'rng', advance: 1 }, tradeChange(state, trade, tradeRules(k).decay_recover)]
  return {
    kind: 'action', action: RESERVE_ACTION, location: clone(state.location), actor, party: [],
    timeline: beats, changes, outcome: { result: ok ? 'reserved' : 'failed', summary }, narration: { results: [summary] },
  }
}
