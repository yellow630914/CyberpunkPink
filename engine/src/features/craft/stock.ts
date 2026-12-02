// L6 craft 的「背包之外拿得到的料」（M5-home-links 第 8 項；DOWNTIME 7.7「在家組裝時，整個住處的箱子算背包的延伸」；CRAFTING 10.1 節）。
// 掛點 craft.stock：craft 宣告並問，答的人（目前只有 home）回「現在拿得到的每一疊」。答案裡每一疊帶 data.uid（指名用）；
// 用掉其中一疊時不寫背包的 item 變更，改發效果 home_take { uid, qty }（k.effects.has 是真的才列這些疊——沒有人接得住這個效果就不列）。
// craft 不 import home：掛點與效果的名字是共用的慣例。沒有人回答就沒有這些疊，組裝與換零件照 M4 原樣只看背包。

import type { Change, GameState, ItemStack, Kernel } from '../../core'
import { ActionBlocked, clone, effectCtx, isRecord } from '../../core'

/** 掛點 craft.stock 的一個回答：這些疊現在拿得到（owner 是答的功能，label 是給玩家看的來源，例「在家裡的箱子」）。 */
export interface StockAnswer {
  owner: string
  stacks: ItemStack[]
  label?: string
}

declare module '../../core' {
  interface HookMap {
    /** 問：背包之外現在拿得到哪些疊（在家的工作間，整個住處的箱子算背包的延伸）。回傳 { owner, stacks }；沒有人回答就只有背包。 */
    'craft.stock': [{ state: GameState }, StockAnswer | void]
  }
}

export const STOCK_HOOK = 'craft.stock'
/** 用掉背包之外的一疊時發的效果（home 定義）。 */
export const TAKE_EFFECT = 'home_take'

/** 背包之外拿得到的一疊。 */
export interface StockStack {
  /** 指名用的編號（data.uid） */
  uid: string
  stack: ItemStack
  owner: string
  /** 給玩家看的來源 */
  label: string
}

/** 現在背包之外拿得到的每一疊（格式不對的略過；沒有人接得住 home_take 效果就不列）。 */
export function stockStacks(k: Kernel, state: GameState): StockStack[] {
  if (!k.effects.has(TAKE_EFFECT)) return []
  const out: StockStack[] = []
  const seen = new Set<string>()
  for (const { owner, result } of k.hooks.run(STOCK_HOOK, { state })) {
    const a = result as unknown
    if (!isRecord(a) || !Array.isArray(a.stacks)) continue
    const label = typeof a.label === 'string' && a.label ? a.label : '在家裡的箱子'
    for (const s of a.stacks as unknown[]) {
      if (!isRecord(s) || typeof s.id !== 'string' || typeof s.qty !== 'number' || !Number.isInteger(s.qty) || s.qty < 1 || !isRecord(s.data) || typeof s.data.uid !== 'string' || !s.data.uid) continue
      if (seen.has(s.data.uid)) continue
      seen.add(s.data.uid)
      out.push({ uid: s.data.uid, stack: clone(s) as unknown as ItemStack, owner: typeof a.owner === 'string' ? a.owner : owner, label })
    }
  }
  return out
}

/** 一組要用掉的疊（背包的與背包之外的）的變更：背包的疊拿掉（有 uid 的指名 uid），背包之外的疊發 home_take（同一疊用幾次就是幾個）。 */
export function stockTakeChanges(k: Kernel, state: GameState, uses: ReadonlyArray<{ uid: string; qty: number }>): Change[] {
  if (uses.length === 0) return []
  const merged = new Map<string, number>()
  for (const u of uses) merged.set(u.uid, (merged.get(u.uid) ?? 0) + u.qty)
  const effects = [...merged].map(([uid, qty]) => ({ kind: TAKE_EFFECT, uid, qty }))
  const res = k.effects.resolve(effects, effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length > 0) throw new ActionBlocked(`箱子裡的料拿不出來：${res.errors.join('；')}`)
  return res.changes
}
