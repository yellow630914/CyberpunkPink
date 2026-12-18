// 成人場景的掛載（0kn-S4）：角色卡「掛在身上的東西」用的資料。
// 規則與格式全是引擎的（features/scene 的 mountInfos、carriedMounts）；這裡只把畫面手上有的東西（狀態與內容查詢）轉給它，不自己判斷鎖、鑰匙、標籤。

import type { GameState, Kernel } from '@engine/src'
import { carriedMounts, isIntimatePart, mountInfos } from '@engine/src/features/scene'
import type { MountInfo } from '@engine/src/features/scene'

export type { MountInfo }

/** 一個人身上掛著的東西（沒有帶出場的紀錄的人不列）。 */
export interface MountRow { actor: string; name: string; mounts: MountInfo[] }

/** 內容的查詢只要 get：畫面的 store 給 entryOf（物品的整筆資料）。 */
export type EntryOf = (kind: string, id: string) => unknown

/** 每一個身上有掛著東西的人，主角排第一；場景進行中看場景裡的連接，沒有場景看帶出場的紀錄（引擎的 mountInfos）。 */
export function mountRows(state: GameState, entryOf: EntryOf): MountRow[] {
  const k = { content: { get: (kind: string, id: string) => entryOf(kind, id) ?? undefined } } as unknown as Pick<Kernel, 'content'>
  const ids = [...(state.pc ? [state.pc] : []), ...Object.keys(state.actors).filter((id) => id !== state.pc)]
  const out: MountRow[] = []
  for (const id of ids) {
    const a = state.actors[id]
    if (!a || carriedMounts(a).length === 0) continue
    const mounts = mountInfos(k, state, id)
    if (mounts.length > 0) out.push({ actor: id, name: id === state.pc ? '你' : a.name, mounts })
  }
  return out
}

/** 鎖的一句話：有鑰匙、只有鑰匙的鎖、DC（引擎的 MountInfo 給的欄位照字寫）。沒鎖是空字串。 */
export function lockText(m: MountInfo): string {
  if (!m.locked) return ''
  if (m.has_key) return `鎖著（你有「${m.key_name ?? m.key}」）`
  if (m.lock_dc === undefined) return `鎖著：要「${m.key_name ?? m.key}」才開得了`
  return m.key ? `鎖著：沒有「${m.key_name ?? m.key}」要過機械檢定（DC ${m.lock_dc}）` : `鎖著：要過機械檢定（DC ${m.lock_dc}）`
}

/** 部位名字：內容篩選關掉「身體的私密描寫」時，私密的部位換成中性的字。 */
export const mountPartText = (m: MountInfo, hide: boolean): string => (hide && isIntimatePart(m.part) ? '身上' : m.part_name)
