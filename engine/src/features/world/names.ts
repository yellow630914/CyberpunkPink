// L6 功能 world：自由行動「前往」要填的街區（0ec；dev/adr/0103；待修 0ec，測試 session 0ds 重驗 M1）。
//
// 原本算回報（reward）的請求裡沒有任何街區 id，模型交 move 一律寫名字（「鯨落」「中城段・南」），被當成不認得的 id 整批退回重試，第二次就把 move 拿掉。
// 使用者 2026-12-10：「給 AI 足夠的提示就好，如果 AI 填錯就算了，用主動行動移動本來就算邊界案例，不用強求」。所以只做兩件事：
//   1. movePlaces：算回報的請求附一份短清單 <places>（外殼的 rewardFormat.ts 組），一行「id：名字」：玩家的話提到名字的街區、鄰街、現在這一區的街區。
//   2. 保底的 normalizeMove（核心 EffectDef.normalize；來源不是 builtin 時驗證之前做）：block 寫的名字和**唯一一塊**街區的名字完全相同時換成它的 id。
//      不去空白、不管全形半形、不分遠近；重名或對不到的照原樣交給驗證（不認得的 id 照舊退回重試）。
// 純函式，不改狀態。

import type { EffectCtx, GameState, Kernel } from '../../core'
import type { BlockEntry } from './model'
import { BLOCK_KIND, blockEntry, exitsOf } from './model'

type Cx = Pick<Kernel, 'content'>

/** <places> 最多幾筆。 */
export const MOVE_PLACES_MAX = 20
/** 玩家的話提到的街區最多列幾塊（和寫正文的 stay 一樣）。 */
export const MOVE_PLACES_SAID = 3

const blocksOf = (k: Cx): BlockEntry[] => (k.content.hasKind(BLOCK_KIND) ? k.content.list<BlockEntry>(BLOCK_KIND) : [])

/** 名字和寫的字完全相同的街區只有一塊時，回它的 id；沒有、或兩塊以上同名，回 undefined。 */
export function blockByName(k: Cx, name: string): string | undefined {
  const hit = blocksOf(k).filter((b) => b.name === name)
  return hit.length === 1 ? hit[0]!.id : undefined
}

/**
 * 效果 move 的 normalize（0ec）：block 寫的不是現有的街區 id、而是唯一一塊街區的名字時，換成那個 id；其餘原樣回（驗證照舊報「沒有這塊街區」）。回傳新的物件。
 */
export function normalizeMove(k: Cx, raw: Record<string, unknown>, _ctx?: Pick<EffectCtx, 'state'>): Record<string, unknown> {
  if (typeof raw.block !== 'string' || blockEntry(k, raw.block)) return raw
  const id = blockByName(k, raw.block)
  return id ? { ...raw, block: id } : raw
}

/**
 * 算回報的 <places>（0ec）：自由行動「前往」可以填的街區，每筆 { id, name }，照這個順序、不重複、最多 MOVE_PLACES_MAX 筆：
 * 玩家的話裡提到名字的街區（名字兩個字以上，最多 MOVE_PLACES_SAID 塊；網內的也算，去不去得了由驗證決定）、鄰街（現在這一塊的出口通到的）、現在這一區的其他街區。
 * 不含現在站的這一塊。沒有街區的內容回空的。
 */
export function movePlaces(k: Cx, state: Pick<GameState, 'location'>, text?: string): Array<{ id: string; name: string }> {
  const all = blocksOf(k)
  const here = blockEntry(k, state.location.block)
  const district = here?.district ?? state.location.district
  const said = text ? all.filter((b) => b.id !== here?.id && typeof b.name === 'string' && [...b.name].length >= 2 && text.includes(b.name)).slice(0, MOVE_PLACES_SAID) : []
  const near = here ? Object.values(exitsOf(here)).map((x) => blockEntry(k, x.to)) : []
  const same = district ? all.filter((b) => b.district === district) : []
  const out: Array<{ id: string; name: string }> = []
  for (const b of [...said, ...near, ...same]) {
    if (!b || b.id === here?.id || out.some((p) => p.id === b.id)) continue
    out.push({ id: b.id, name: typeof b.name === 'string' ? b.name : b.id })
  }
  return out.slice(0, MOVE_PLACES_MAX)
}
