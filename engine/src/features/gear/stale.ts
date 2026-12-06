// L6 裝備：穿著格裡「已經不在背包」的服裝與飾品自動脫下（M7-small-18；dev/adr/0073 第三節）。
// 服裝與飾品的穿著格記的是物品 id（成品是 uid，uid 是獨一無二的、賣掉就不會再有）。賣掉、丟掉、被拿走穿著的那件之後，格子還記著那個 id：
// 讀的時候件數歸 0 等於沒穿，可是再買回同一件、件數回到 1，格子又讀得到，就「自己穿回去」了。
// 掛 report.after：每一份報告提交之後，看每個人穿著格與飾品格裡的物品 id，背包裡已經一件都沒有的，回一份報告把那一格清掉。
// 不動：成品（uid）、借來的衣物（lent#…，本來就不在背包）、被鎖借來的飾品（鎖的 lent 裡寫了 acc#格#id）。

import type { Change, GameState, ItemEntry, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { WEAR_SLOTS, clone, itemIsClothing } from '../../core'
import { ACCESSORY_SLOTS, LENT_ACC_PREFIX, gearOf, isLentUid, plainStack, stackOf } from './model'

export const STALE_ACTION = 'gear.stale'

/** 這一個物品 id 現在還在背包裡嗎（沒有實例資料的那一疊，件數 ≥ 1）。 */
const held = (state: Pick<GameState, 'inventory'>, id: string): boolean => plainStack(state, id) !== undefined

/**
 * 每個角色穿著格與飾品格裡，背包已經沒有的服裝與飾品物品 id，一格一筆 gear.slot 清掉。回一份報告（沒有就不回）。
 * 連身佔的兩格是同一個 id，一起清；句子每一件只說一次。
 */
export function staleWorn(k: Kernel, state: GameState): ReportDraft[] | void {
  const changes: Change[] = []
  const timeline: TimelineBeat[] = []
  for (const actor of Object.keys(state.actors)) {
    const g = gearOf(state, actor)
    const said = new Set<string>()
    const clear = (group: 'worn' | 'acc', slot: string, id: string, item: ItemEntry): void => {
      changes.push({ op: 'gear.slot', id: actor, group, slot, item: null })
      if (said.has(id)) return
      said.add(id)
      timeline.push({ layer: 'meat', actor, text: `${actor === state.pc ? '你' : (state.actors[actor]?.name ?? actor)}身上的${item.name}已經不在背包裡了，脫下來了。` })
    }
    for (const slot of WEAR_SLOTS) {
      const id = g.worn[slot]
      if (!id || isLentUid(id) || stackOf(state, id) || held(state, id)) continue
      const item = k.content.get<ItemEntry>('item', id)
      if (item && itemIsClothing(item)) clear('worn', slot, id, item)
    }
    for (const slot of ACCESSORY_SLOTS) {
      const id = g.acc[slot]
      if (!id || held(state, id)) continue
      if ((g.locks ?? []).some((l) => l.lent.includes(`${LENT_ACC_PREFIX}${slot}#${id}`))) continue
      const item = k.content.get<ItemEntry>('item', id)
      if (item) clear('acc', slot, id, item)
    }
  }
  if (changes.length === 0) return
  return [{
    kind: 'action', action: STALE_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline, changes,
    outcome: { result: 'ok', summary: timeline.map((t) => t.text).join('') },
  }]
}
