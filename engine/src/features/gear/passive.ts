// L6 裝備的被動效果（來源 gear；dev/adr/0019 第二節；使用者 2026-11-26：gear 把穿戴物的 effects 交給被動效果來源）。
// 身上穿著的每一件護甲與服裝（設計圖的 effects、裝著的零件的 effects）、攜帶格裡的武器（同上；M7-engine-D：零件的 effects 每一種零件都讀）
// 和戴著的飾品（物品的 effects）一直生效；拿下來、只在背包裡的不算，被別的功能佔掉的攜帶格（摺起來背著的機甲）那一把也不算。
// 超重的加減（weight.ts 的 weightPassives）同一個來源，登記時併在一起。裝著的義體由 cyberware 給（來源 cyberware）。
// 零件的數值鍵（0em；dev/adr/0114）：穿著的護甲與攜帶格的武器，成品 stats 與 affinity 裡核心那張表認得的鍵（check_body、skill_*、conceal、
// initiative、load_max、carry……）照核心的 partStatEffects 換成被動效果，和義體同一張表；武器與護甲的戰鬥數字（damage、armor……）仍由 numbers.ts 讀。
// 不給的：成品帶著的怪癖（怪癖在武器與護甲上沒有 effects 的讀法；載入時有警告）。
// 每回合回復（ap_regen、ram_regen）的內容只能寫戰鬥的修正 { mod }，來源 gear 在 TEMPO_SOURCES 裡，全身的正值合計最多 +1（載入時 passiveProblems 擋 { stat }）。
// 「隨身錄影機」這類東西（MEDIA 1.1）要不要開是 M5 的事；這裡只讓寫在裝備上的效果生效。

import type { ActorId, GameState, ItemEntry, Kernel, PassiveEffect } from '../../core'
import { isRecord, partStatEffects } from '../../core'
import { gearOf, productOfStack, wornPieces } from './model'
import { carriedWeapons, slotsTaken } from './numbers'

const effectsOf = (raw: unknown, label: string): PassiveEffect[] =>
  Array.isArray(raw) ? raw.filter((e): e is PassiveEffect => isRecord(e)).map((e) => ({ label, ...e }) as PassiveEffect) : []

/** 身上穿著、帶著與戴著的東西給的被動效果（來源 gear）：穿著的護甲與服裝、攜帶格的武器（設計圖＋零件的 effects＋零件的數值鍵）、戴著的飾品。 */
export function wornPassives(k: Kernel, state: GameState, actor: ActorId): PassiveEffect[] {
  if (!state.actors[actor]?.ext.gear) return []
  const gear = gearOf(state, actor)
  const out: PassiveEffect[] = []
  const taken = new Set(slotsTaken(k, state, actor).map((t) => t.slot))
  const pieces = [...wornPieces(k, state, gear), ...carriedWeapons(k, state, gear).filter((w) => !taken.has(w.slot))]
  for (const p of pieces) {
    out.push(...effectsOf(p.bp.effects, p.bp.name))
    const info = productOfStack(k, p.stack)
    if (!info) continue
    for (const { part } of info.parts) out.push(...effectsOf(part.effects, part.name))
    // 零件的數值鍵（0em）：核心的對照表（檢定與先攻帶 best，好幾件只算最高的一件）
    out.push(...partStatEffects(info, { label: p.bp.name }))
  }
  for (const id of Object.values(gear.acc)) {
    const item = typeof id === 'string' ? k.content.get<ItemEntry>('item', id) : undefined
    if (item) out.push(...effectsOf(item.effects, item.name))
  }
  return out
}
