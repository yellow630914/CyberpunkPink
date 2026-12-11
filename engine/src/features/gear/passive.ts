// L6 裝備的被動效果（來源 gear；dev/adr/0019 第二節；使用者 2026-11-26：gear 把穿戴物的 effects 交給被動效果來源）。
// 身上穿著的每一件護甲與服裝（設計圖的 effects、裝著的零件的 effects）、攜帶格裡的武器（同上；M7-engine-D：零件的 effects 每一種零件都讀）
// 和戴著的飾品（物品的 effects）一直生效；拿下來、只在背包裡的不算，被別的功能佔掉的攜帶格（摺起來背著的機甲）那一把也不算。
// 超重的加減（weight.ts 的 weightPassives）同一個來源，登記時併在一起。裝著的義體由 cyberware 給（來源 cyberware）。
// 零件的數值鍵（0em；dev/adr/0114）：穿著的護甲與攜帶格的武器，成品 stats 與 affinity 裡核心那張表認得的鍵（check_body、skill_*、conceal、
// initiative、load_max、carry……）照核心的 partStatEffects 換成被動效果，和義體同一張表；武器與護甲的戰鬥數字（damage、armor……）仍由 numbers.ts 讀。
// 不給的：成品帶著的怪癖（怪癖在武器與護甲上沒有 effects 的讀法；載入時有警告）。
// 每回合回復（ap_regen、ram_regen）的內容只能寫戰鬥的修正 { mod }，來源 gear 在 TEMPO_SOURCES 裡，全身的正值合計最多 +1（載入時 passiveProblems 擋 { stat }）。
// 背包裡的工具（0ic；ITEMS 第 6 節「工具放在背包，用的時候自動算」）：物品 category tool、寫了 effects 的，只要在背包裡（qty 大於 0）就給被動效果；
// 背包是隊伍共用的，隊上的人（state.party）每一個都吃得到，不在隊上的人沒有。同一類工具好幾件（醫療包 I～III）靠 effects 自己帶 best（tool:<名字>）只算最高的那一件。
// 工具不用戴，也不佔格。攝影臂（寫了 camera: arm）只在戴上去的時候給 arm_rec（見下面的飾品），不走這一條；跟拍蜂（camera: drone）放在背包裡就給 drone_rec。
// 「隨身錄影機」這類東西（MEDIA 1.1）要不要開是 M5 的事；這裡只讓寫在裝備上的效果生效。

import type { ActorId, GameState, ItemEntry, Kernel, PassiveEffect } from '../../core'
import { isRecord, partStatEffects } from '../../core'
import { gearOf, productOfStack, wornPieces } from './model'
import { carriedWeapons, slotsTaken } from './numbers'

const effectsOf = (raw: unknown, label: string): PassiveEffect[] =>
  Array.isArray(raw) ? raw.filter((e): e is PassiveEffect => isRecord(e)).map((e) => ({ label, ...e }) as PassiveEffect) : []

/** 身上穿著、帶著與戴著的東西給的被動效果（來源 gear）：穿著的護甲與服裝、攜帶格的武器（設計圖＋零件的 effects＋零件的數值鍵）、戴著的飾品。 */
export function wornPassives(k: Kernel, state: GameState, actor: ActorId): PassiveEffect[] {
  // 背包裡的工具（沒穿過東西、沒有 gear 資料的人也吃得到）
  const tools = state.actors[actor] && state.party.includes(actor) ? toolPassives(k, state) : []
  if (!state.actors[actor]?.ext.gear) return tools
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
    if (!item) continue
    out.push(...effectsOf(item.effects, item.name))
    // 攝影臂（物品寫 camera: arm）戴在通用格：隨身鏡頭，等級是物品的 grade（media 的 arm_rec；0ic，ITEMS 第 6 節、MEDIA 2.2 節）
    // 飾品寫了自己的 { stat: 'arm_rec' } effects 的不再加一次，只有工具類的攝影臂靠 camera 欄給
    const cam = item.category === 'tool' ? armGrade(item) : 0
    if (cam > 0) out.push({ label: item.name, stat: 'arm_rec', amount: cam })
  }
  return [...out, ...tools]
}

/** 攝影臂的等級（物品寫 camera: arm，等級用物品的 grade，最高 III）；不是攝影臂是 0。media 的 camItem 同一個讀法。 */
export function armGrade(item: Pick<ItemEntry, 'grade'> & { camera?: unknown }): number {
  return item.camera === 'arm' ? Math.min(3, Math.max(1, Math.floor(Number(item.grade) || 1))) : 0
}

/** 跟拍蜂的等級（物品寫 camera: drone；等級用物品的 grade，最高 V）；不是跟拍蜂是 0。 */
export function droneGrade(item: Pick<ItemEntry, 'grade'> & { camera?: unknown }): number {
  return item.camera === 'drone' ? Math.min(5, Math.max(1, Math.floor(Number(item.grade) || 1))) : 0
}

/** 背包裡的工具給的被動效果（隊上每個人都一樣；見檔頭）。 */
function toolPassives(k: Kernel, state: GameState): PassiveEffect[] {
  const out: PassiveEffect[] = []
  for (const s of state.inventory) {
    if (s.qty <= 0) continue
    const item = k.content.get<ItemEntry & { camera?: unknown }>('item', s.id)
    if (!item || item.category !== 'tool' || item.camera === 'arm') continue
    // 跟拍蜂（物品寫 camera: drone，等級是物品的 grade，最高 V）：放在背包裡就算，主角有一個空拍的鏡頭（media 的 drone_rec；MEDIA 1.2 節）。幾台只算最高的一台。
    // 媒體功能不讀背包、不加 provider（錄影是義體的事），所以由背包的工具這一條給，和攝影臂的 arm_rec 同一個做法
    const bee = droneGrade(item)
    if (bee > 0) out.push({ label: item.name, stat: 'drone_rec', amount: bee, best: 'tool:drone_rec' })
    if (Array.isArray(item.effects)) out.push(...effectsOf(item.effects, item.name))
  }
  return out
}
