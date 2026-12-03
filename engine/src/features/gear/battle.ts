// L6 裝備：帶進戰鬥（loadout）與戰鬥結束時用掉的快取格（onEnd）。EQUIPMENT 4.1 節：戰鬥中只能用快取格裡的道具。
// 護甲不在這裡回傳：它是衍生數值 armor，戰鬥的單位自己讀（回傳了會算兩次）。
// 內海（M6-data-seams 第 5 項）：槍械不帶；快取格只帶「這個戰場用得上」的消耗品（物品的 use.modes 含這個戰場，例：雜訊包），
//   沒有甲板的人也用得到（netcombat 的「腳本」動作讀單位的快取格）。腳本（標籤 script）不從這裡帶：腳本歸甲板（features/deck），兩邊都帶會算兩次。

import type { Change, ItemEntry, Kernel } from '../../core'
import { countItem, modeOf } from '../../core'
import { carriedBattleWeapons } from './numbers'
import { OWNER, fitQuick, gearOf, quickCapacity } from './model'

/** 腳本的標籤（ITEMS 5.2 節；腳本由甲板帶進內海，這裡不帶）。 */
const SCRIPT_TAG = 'script'

/** 快取格裡這個戰場用得上的那幾格（現實：整份；別的戰場：use.modes 含這個戰場、而且不是腳本的消耗品）。 */
export function quickFor(k: Pick<Kernel, 'content'>, quick: ReadonlyArray<{ item: string; qty: number }>, modeId: string): Array<{ item: string; qty: number }> {
  if (modeOf(k.content, modeId)?.layer === 'meat') return quick.map((q) => ({ ...q }))
  return quick.filter((q) => {
    const e = k.content.get<ItemEntry>('item', q.item)
    return !!e?.use?.modes?.includes(modeId) && !(e.tags ?? []).includes(SCRIPT_TAG)
  }).map((q) => ({ ...q }))
}

const totals = (list: ReadonlyArray<{ item: string; qty: number }>): Map<string, number> => {
  const m = new Map<string, number>()
  for (const q of list) m.set(q.item, (m.get(q.item) ?? 0) + q.qty)
  return m
}

export function installBattle(k: Kernel): void {
  k.battle.loadout(OWNER, (state, actor, mode) => {
    if (!state.actors[actor]) return
    // 槍械只帶進現實的戰鬥：內海的武器是構裝、腳本由甲板的功能給（M3）；快取格帶這個戰場用得上的消耗品（雜訊包；M6-data-seams）
    if (modeOf(k.content, mode)?.layer !== 'meat') return { weapons: [], quick: quickFor(k, gearOf(state, actor).quick, mode) }
    return { weapons: carriedBattleWeapons(k, state, actor), quick: gearOf(state, actor).quick }
  })

  k.battle.onEnd(OWNER, ({ state, battle }) => {
    // 戰後用掉的快取格：開打時帶進來的（現實是整份；內海只有那個戰場用得上的那幾格，quickFor）和單位現在的比。
    // 單位的快取格也有甲板帶的腳本：腳本不在這裡帶，拿來比的只有這裡帶的那幾種物品，不會把腳本算成這裡的
    const changes: Change[] = []
    const lines: string[] = []
    const seen = new Set<string>()
    for (const u of Object.values(battle.units)) {
      if (u.side !== 'ally' || !u.actor || seen.has(u.actor) || !state.actors[u.actor]) continue
      seen.add(u.actor)
      const gear = gearOf(state, u.actor)
      // 開打時帶進來的就是角色的快取格（這個戰場用得上的那幾格）；戰鬥中狀態不會變，所以拿現在的來比
      const start = totals(quickFor(k, gear.quick, battle.mode))
      const now = totals(u.quick)
      const used = new Map<string, number>()
      for (const [item, qty] of start) if ((now.get(item) ?? 0) < qty) used.set(item, qty - (now.get(item) ?? 0))
      if (!used.size) continue

      const gone = new Map<string, number>()
      for (const [item, qty] of used) {
        const take = Math.min(qty, countItem(state.inventory, item))
        if (take > 0) changes.push({ op: 'item', id: item, qty: -take })
        gone.set(item, take)
        lines.push(`用掉：${k.content.get<ItemEntry>('item', item)?.name ?? item} ×${qty}`)
      }
      // 快取格改成剩下的
      const left = new Map(used)
      const rest: Array<{ item: string; qty: number }> = []
      for (const e of gear.quick) {
        const cut = Math.min(left.get(e.item) ?? 0, e.qty)
        left.set(e.item, (left.get(e.item) ?? 0) - cut)
        if (e.qty - cut > 0) rest.push({ item: e.item, qty: e.qty - cut })
      }
      changes.push({ op: 'gear.quick', id: u.actor, items: fitQuick(rest, quickCapacity(k, state, gear), (item) => countItem(state.inventory, item) - (gone.get(item) ?? 0)) })
    }
    return changes.length ? { changes, lines } : undefined
  })
}
