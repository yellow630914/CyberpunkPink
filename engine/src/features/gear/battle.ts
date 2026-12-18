// L6 裝備：帶進戰鬥（loadout）與戰鬥結束時用掉的快取格（onEnd）。EQUIPMENT 4.1 節：戰鬥中只能用快取格裡的道具。
// 護甲不在這裡回傳：它是衍生數值 armor，戰鬥的單位自己讀（回傳了會算兩次）。
// 內海（M6-data-seams 第 5 項）：槍械不帶；快取格只帶「這個戰場用得上」的消耗品（明寫給這個戰場的：use.modes 含這個戰場，或 use.net 那一層有寫；0km-FU2-net；例：雜訊包），
//   沒有甲板的人也用得到（netcombat 的「腳本」動作讀單位的快取格）。腳本（標籤 script）不從這裡帶：腳本歸甲板（features/deck），兩邊都帶會算兩次。

import type { ActorId, Change, GameState, ItemEntry, Kernel } from '../../core'
import { countItem, isRecord, itemUseFor, modeOf } from '../../core'
import { carriedBattleWeapons } from './numbers'
import { OWNER, fitQuick, gearOf, quickCapacity } from './model'

/** 腳本的標籤（ITEMS 5.2 節；腳本由甲板帶進內海，這裡不帶）。 */
const SCRIPT_TAG = 'script'
/** 戰鬥中一包可以用幾次的道具，單位的 uses 計數鍵前綴（features/combat 的物品動作寫、這裡讀；約定的字串，不 import 別的功能）。 */
const DOSE = 'dose:'

/** 快取格裡這個戰場用得上的那幾格（現實：整份；別的戰場：這個戰場用得了（itemUseFor）而且是明寫給這個戰場的——use.net 那一層有寫，或 use.modes 含這個戰場——、不是腳本的消耗品，加上內海的守衛程式 drone.net）。 */
export function quickFor(k: Pick<Kernel, 'content'>, quick: ReadonlyArray<{ item: string; qty: number }>, modeId: string): Array<{ item: string; qty: number }> {
  if (modeOf(k.content, modeId)?.layer === 'meat') return quick.map((q) => ({ ...q }))
  return quick.filter((q) => {
    const e = k.content.get<ItemEntry>('item', q.item)
    // 內海的守衛程式（drone.net）也帶進去（M7-engine-D；summons 在 unit.ready 把它變成一個）
    if (e?.drone?.net === true) return true
    if (!e || (e.tags ?? []).includes(SCRIPT_TAG) || !itemUseFor(k.content, e, modeId)) return false
    // 沒寫 modes 的一般道具照舊不帶：要明寫給這個戰場（use 的這一層，或 use.modes）
    const layer = modeOf(k.content, modeId)?.layer
    const raw = e.use as unknown as Record<string, unknown>
    return (!!layer && isRecord(raw[layer])) || !!e.use?.modes?.includes(modeId)
  }).map((q) => ({ ...q }))
}

const totals = (list: ReadonlyArray<{ item: string; qty: number }>): Map<string, number> => {
  const m = new Map<string, number>()
  for (const q of list) m.set(q.item, (m.get(q.item) ?? 0) + q.qty)
  return m
}

/**
 * 這一場每個人實際帶進去的快取格（B078，ADR 0022 F8）：快取格是指向背包的「預留」，兩個人可以預留同一件。
 * 開打時照隊伍順序（主角在前，再來是 state.party；不在隊伍裡的排最後）分配：每個人每種東西最多帶「背包數量 − 前面的人帶走的」，
 * 帶不到的那幾格這一場是空的（不改他存檔裡的快取格）。loadout 與 onEnd 都走這個函式，所以戰後比的就是開打時帶的。
 */
export function quickTaken(k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId, modeId: string): Array<{ item: string; qty: number }> {
  const order = [...new Set([...(state.pc ? [state.pc] : []), ...state.party])].filter((id) => !!state.actors[id])
  const ahead = order.indexOf(actor) >= 0 ? order.slice(0, order.indexOf(actor)) : order
  const taken = new Map<string, number>()
  for (const id of ahead) for (const [item, qty] of totals(quickFor(k, gearOf(state, id).quick, modeId))) taken.set(item, (taken.get(item) ?? 0) + Math.min(qty, Math.max(0, countItem(state.inventory, item) - (taken.get(item) ?? 0))))
  const out: Array<{ item: string; qty: number }> = []
  const mine = new Map<string, number>()
  for (const e of quickFor(k, gearOf(state, actor).quick, modeId)) {
    const room = Math.max(0, countItem(state.inventory, e.item) - (taken.get(e.item) ?? 0) - (mine.get(e.item) ?? 0))
    const q = Math.min(e.qty, room)
    if (q <= 0) continue
    mine.set(e.item, (mine.get(e.item) ?? 0) + q)
    out.push({ item: e.item, qty: q })
  }
  return out
}

export function installBattle(k: Kernel): void {
  k.battle.loadout(OWNER, (state, actor, mode) => {
    if (!state.actors[actor]) return
    // 槍械只帶進現實的戰鬥：內海的武器是構裝、腳本由甲板的功能給（M3）；快取格帶這個戰場用得上的消耗品（雜訊包；M6-data-seams）
    if (modeOf(k.content, mode)?.layer !== 'meat') return { weapons: [], quick: quickTaken(k, state, actor, mode) }
    return { weapons: carriedBattleWeapons(k, state, actor), quick: quickTaken(k, state, actor, mode) }
  })

  k.battle.onEnd(OWNER, ({ state, battle }) => {
    // 戰後用掉的快取格：開打時帶進來的（現實是整份；內海只有那個戰場用得上的那幾格，quickFor）和單位現在的比。
    // 單位的快取格也有甲板帶的腳本：腳本不在這裡帶，拿來比的只有這裡帶的那幾種物品，不會把腳本算成這裡的
    const changes: Change[] = []
    const lines: string[] = []
    const seen = new Set<string>()
    // 全隊共用：戰後各人的扣除累計在這裡，後面的人只扣背包剩下的（B078）
    const gone = new Map<string, number>()
    for (const u of Object.values(battle.units)) {
      if (u.side !== 'ally' || !u.actor || seen.has(u.actor) || !state.actors[u.actor]) continue
      seen.add(u.actor)
      const gear = gearOf(state, u.actor)
      // 開打時帶進來的（quickTaken：照隊伍順序分配過的）；戰鬥中狀態不會變，所以重算一次就是開打時的
      const start = totals(quickTaken(k, state, u.actor, battle.mode))
      const now = totals(u.quick)
      const used = new Map<string, number>()
      for (const [item, qty] of start) if ((now.get(item) ?? 0) < qty) used.set(item, qty - (now.get(item) ?? 0))
      if (!used.size) continue

      for (const [item, qty] of used) {
        const take = Math.min(qty, Math.max(0, countItem(state.inventory, item) - (gone.get(item) ?? 0)))
        if (take > 0) changes.push({ op: 'item', id: item, qty: -take })
        gone.set(item, (gone.get(item) ?? 0) + take)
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
    // 一包可以用幾次的道具（item.uses；0km-W12）：這一場全隊用掉的劑數加進背包的計數器（整除一包的次數的那幾包，上面的快取格差額已經扣掉了）。
    // 計數器的鍵：醫療包（標籤 medkit）是 kit_use:<物品>（和 features/medical 的急救共用），其餘 use:<物品>（和成人道具的次數同一個）。
    const doses = new Map<string, number>()
    for (const u of Object.values(battle.units)) {
      if (u.side !== 'ally') continue
      for (const [key, n] of Object.entries(u.uses ?? {})) if (key.startsWith(DOSE) && n > 0) doses.set(key.slice(DOSE.length), (doses.get(key.slice(DOSE.length)) ?? 0) + n)
    }
    for (const [id, n] of doses) {
      const e = k.content.get<ItemEntry & { uses?: unknown }>('item', id)
      const total = typeof e?.uses === 'number' && Number.isInteger(e.uses) && e.uses >= 2 && e.uses <= 99 ? e.uses : 0
      if (!e || !total) continue
      const key = `${(e.tags ?? []).includes('medkit') ? 'kit_use:' : 'use:'}${id}`
      const base = state.counters[key] ?? 0
      const delta = ((base + n) % total) - base
      if (delta !== 0) changes.push({ op: 'counter', key, delta })
    }
    return changes.length ? { changes, lines } : undefined
  })
}
