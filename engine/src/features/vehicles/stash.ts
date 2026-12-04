// L6 功能 vehicles：後車廂（臨時的倉庫；以「種」算：物品 id 加實例資料不一樣就算不同種，數量不限；照 home 的儲物各寫各的，不 import home）。
// 規格：dev/work/M7-vehicles.md「要做的」第 11 項。打爛的車照樣能放能拿；資料不見的車只能拿、不能放。錢不能放（背包裡沒有錢）。

import type { Change, GameState, ItemStack, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, findByUid } from '../../core'
import { NO_SUCH, activityBlock, draftOf, storeOf } from './shop'
import { itemName, ownedByUid, specOf, vehicleEntry, writeVehicles } from './model'

export interface StashInput {
  uid: string
  put?: { item: string; stack?: string; qty: number }
  take?: { key: string; qty: number }
}

const canon = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((key) => `${JSON.stringify(key)}:${canon((v as Record<string, unknown>)[key])}`).join(',')}}`
  return JSON.stringify(v) ?? 'null'
}

/** 「一種」的鍵：物品 id 加實例資料（沒有資料就只有 id；和 home 的 kindKey 同一個寫法）。 */
export const kindKey = (s: Pick<ItemStack, 'id' | 'data'>): string => (s.data ? `${s.id}#${canon(s.data)}` : s.id)

/** 背包裡要放的那一疊：指名了就那一疊；沒指名先拿沒有實例資料的，再拿第一疊有的。 */
function pickStack(inv: readonly ItemStack[], item: string, stack?: string): ItemStack | undefined {
  if (stack !== undefined) return findByUid(inv, item, stack)
  return inv.find((s) => s.id === item && !s.data) ?? inv.find((s) => s.id === item)
}

const qtyOk = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1

export function stashBlock(k: Kernel, state: GameState, input: StashInput): string | null {
  const act = activityBlock(k, state, 'vehicle.stash')
  if (act) return act
  const o = ownedByUid(storeOf(k, state), input.uid)
  if (!o) return NO_SUCH
  if ((input.put === undefined) === (input.take === undefined)) return '一次只能放或拿一件。'
  if (input.take) {
    if (!qtyOk(input.take.qty)) return '數量要是 1 以上的整數。'
    return o.cargo.some((s) => kindKey(s) === input.take!.key) ? null : '後車廂裡沒有這種東西。'
  }
  const put = input.put!
  if (!vehicleEntry(k, o.id)) return '這台車的資料不見了，只能拿東西出來，不能放。'
  if (!qtyOk(put.qty)) return '數量要是 1 以上的整數。'
  const stack = pickStack(state.inventory, put.item, put.stack)
  if (!stack) return `背包裡沒有${itemName(k, put.item)}。`
  if (stack.data && typeof stack.data.uid !== 'string') return `這一疊${itemName(k, put.item)}沒有編號，放不進後車廂。`
  const key = kindKey(stack)
  if (!o.cargo.some((s) => kindKey(s) === key)) {
    const max = specOf(k, o).cargo
    if (o.cargo.length + 1 > max) return `後車廂滿了（${o.cargo.length}／${max} 種）。`
  }
  return null
}

export function stashDraft(k: Kernel, state: GameState, input: StashInput): ReportDraft {
  const why = stashBlock(k, state, input)
  if (why) throw new ActionBlocked(why)
  const s = storeOf(k, state)
  const o = ownedByUid(s, input.uid)!
  const name = vehicleEntry(k, o.id)?.name ?? o.id
  const changes: Change[] = []
  let text: string
  let data: Record<string, unknown>
  if (input.put) {
    const stack = pickStack(state.inventory, input.put.item, input.put.stack)!
    const qty = Math.min(input.put.qty, stack.qty)
    const key = kindKey(stack)
    const into = o.cargo.find((x) => kindKey(x) === key)
    if (into) into.qty += qty
    else o.cargo.push({ id: stack.id, qty, ...(stack.data ? { data: clone(stack.data) } : {}) })
    changes.push(typeof stack.data?.uid === 'string' ? { op: 'item', id: stack.id, qty: -qty, data: { uid: stack.data.uid } } : { op: 'item', id: stack.id, qty: -qty })
    text = `你把${itemName(k, stack.id)} ×${qty} 放進${name}的後車廂。`
    data = { uid: o.uid, item: stack.id, qty, put: true }
  } else {
    const take = input.take!
    const got = o.cargo.find((x) => kindKey(x) === take.key)!
    const qty = Math.min(take.qty, got.qty)
    const stackData = got.data ? clone(got.data) : undefined
    got.qty -= qty
    if (got.qty <= 0) o.cargo = o.cargo.filter((x) => x !== got)
    changes.push({ op: 'item', id: got.id, qty, ...(stackData ? { data: stackData } : {}) })
    text = `你從${name}的後車廂拿出${itemName(k, got.id)} ×${qty}。`
    data = { uid: o.uid, item: got.id, qty, put: false }
  }
  changes.push(writeVehicles(s))
  return draftOf(state, 'vehicle.stash', changes, input.put ? 'put' : 'take', text, { kind: 'system', data })
}

/** 後車廂裡每一種（key 是拿出來時指名用的）；沒有這一台是 null。 */
export function stashView(k: Kernel, state: GameState, uid: string): Array<{ key: string; name: string; qty: number }> | null {
  const o = ownedByUid(storeOf(k, state), uid)
  return o ? o.cargo.map((s) => ({ key: kindKey(s), name: itemName(k, s.id), qty: s.qty })) : null
}
